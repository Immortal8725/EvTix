import 'package:evtix_buyer/logic/money.dart';
import 'package:evtix_buyer/logic/nearby.dart';
import 'package:evtix_buyer/logic/pay.dart';
import 'package:evtix_buyer/logic/safety.dart';
import 'package:flutter_test/flutter_test.dart';

MapEvent pin({
  DateTime? endsAt,
  String id = 'e1',
  String slug = 'show',
  String city = 'Cape Town',
  double? lat = -33.92,
  double? lng = 18.42,
  bool campusOnly = false,
  String campus = '',
  String activity = '',
  int interested = 0,
}) {
  return MapEvent(
    id: id,
    slug: slug,
    title: slug,
    city: city,
    lat: lat,
    lng: lng,
    campusOnly: campusOnly,
    campus: campus,
    activity: activity,
    venueName: 'Hall',
    interestedCount: interested,
    interested: false,
    admission: Admission.paid,
    endsAt: endsAt,
  );
}

void main() {
  test('money formats rand, naira, and shillings', () {
    expect(money(350, 'ZAR'), 'R350');
    expect(money(14, 'ZAR'), 'R14');
    expect(money(3.5, 'ZAR'), 'R3.50');
    expect(money(12500, 'NGN'), '₦12 500');
    expect(money(800, 'KES'), 'KSh 800');
  });

  test('hold clock stays two digits', () {
    expect(holdClock(540), '09:00');
    expect(holdClock(5), '00:05');
    expect(holdClock(-4), '00:00');
  });

  test('country rails stay on the event country', () {
    const za = ['capitec', 'payshap', 'eft', 'card', 'snapscan', 'voucher'];
    expect(railsForCountry('ZA').toList(), za, reason: 'bank payments first, PayShap on');
    expect(railsForCountry('NG'), za, reason: 'South Africa only in the app');
    expect(railsForCountry(null), za);
    expect(railCatalog.containsKey('paystack'), isFalse);
    expect(railCatalog.containsKey('mpesa'), isFalse);
    expect(railCatalog['eft']!.label, 'Instant EFT (Ozow)');
    expect(payHeading('ZA'), 'Pay in rand');
  });

  test('an unconfigured or unpaid response never becomes a local paid state', () {
    expect(clientMayMarkPaid(), isFalse);
    expect(
      interpretPay(const PayResult(configured: false, paid: true, message: 'Payment is not configured', status: 'unpaid', checkoutUrl: '/pay/1?unconfigured=1')),
      PayNext.unconfigured,
    );
    expect(
      interpretPay(const PayResult(configured: true, paid: false, message: '', status: 'unpaid', stkPush: true, checkoutUrl: '/pay/1?method=mpesa&pending=1')),
      PayNext.pendingStk,
    );
    expect(
      interpretPay(const PayResult(configured: true, paid: false, message: '', status: 'unpaid', checkoutUrl: 'https://pay.example/checkout')),
      PayNext.external,
    );
    expect(
      interpretPay(const PayResult(configured: true, paid: false, message: '', status: 'unpaid')),
      PayNext.pending,
    );
  });

  test('codes are scrubbed and the demo pay path is refused', () {
    expect(scrubCode('Your code is 123456'), 'Your code is ••••••');
    expect(scrubCode('Wait 60 seconds'), 'Wait 60 seconds');
    expect(() => assertSafePath('/api/v1/payments/demo/complete'), throwsStateError);
    expect(() => assertSafePath('/api/v1/orders/1/pay'), returnsNormally);
  });

  test('saved city is the fallback and a live position is not a trail', () {
    expect(keepsTrail(), isFalse);
    expect(notifiesFromLivePosition(), isFalse);
    expect(namesPeople(), isFalse);
    final events = [
      pin(city: 'Cape Town', lat: -33.92, lng: 18.42),
      pin(id: 'lagos', slug: 'lagos', city: 'Lagos', lat: 6.45, lng: 3.4),
      pin(id: 'campus', slug: 'campus', city: 'Cape Town', campusOnly: true, campus: 'Wits', activity: 'soccer'),
      pin(id: 'none', slug: 'none', city: 'Cape Town', lat: null, lng: null),
    ];
    final byCity = visiblePins(events: events, here: false, savedCity: 'cape town', verified: false, viewerCampus: '', affiliations: '');
    expect(byCity.map((event) => event.id), ['e1']);
    final here = visiblePins(
      events: events,
      here: true,
      hereLat: -33.93,
      hereLng: 18.42,
      savedCity: 'Lagos',
      verified: true,
      viewerCampus: 'Wits',
      affiliations: 'soccer',
    );
    expect(here.map((event) => event.id), containsAll(['e1', 'campus']));
    expect(here.map((event) => event.id), isNot(contains('lagos')));
    expect(heatWeight(0), 1);
    expect(heatWeight(4), 5);
    final back = unproject(project(-33.9249, 18.4241, 13), 13);
    expect(back.lat, closeTo(-33.9249, 0.0001));
    expect(back.lng, closeTo(18.4241, 0.0001));
  });

  test('all locations covers every city, with the city centre as a heat-only fallback', () {
    final now = DateTime.parse('2026-12-02T10:00:00+02:00');
    final events = [
      pin(id: 'cpt', slug: 'cpt', city: 'Cape Town', lat: -33.92, lng: 18.42, endsAt: now.add(const Duration(days: 3))),
      pin(id: 'jhb', slug: 'jhb', city: 'Johannesburg', lat: -26.2, lng: 28.04),
      pin(id: 'pta', slug: 'pta', city: 'Pretoria', lat: null, lng: null, endsAt: now.add(const Duration(days: 1))),
      pin(id: 'tshwane', slug: 'tshwane', city: 'Tshwane', lat: null, lng: null),
      pin(id: 'ended', slug: 'ended', city: 'Durban', lat: -29.8, lng: 31.0, endsAt: now.subtract(const Duration(days: 1))),
      pin(id: 'nowhere', slug: 'nowhere', city: 'Nowhereville', lat: null, lng: null),
      pin(id: 'far', slug: 'far', city: 'Durban', lat: 51.5, lng: -0.12),
      pin(id: 'campus', slug: 'campus', city: 'Soweto', campusOnly: true, campus: 'Wits', activity: 'soccer'),
    ];
    final all = allLocationPins(events: events, now: now, verified: false, viewerCampus: '', affiliations: '');
    expect(all.map((event) => event.id), ['cpt', 'jhb', 'pta', 'tshwane', 'far']);
    final pta = all.firstWhere((event) => event.id == 'pta');
    expect(pta.approximate, isTrue);
    expect(pta.lat, closeTo(-25.7479, 0.0001));
    expect(all.firstWhere((event) => event.id == 'tshwane').lat, pta.lat);
    // A point far outside South Africa is not trusted. The event sits at its city centre instead.
    final far = all.firstWhere((event) => event.id == 'far');
    expect(far.approximate, isTrue);
    expect(far.lat, closeTo(-29.8587, 0.0001));
    expect(all.firstWhere((event) => event.id == 'cpt').approximate, isFalse);
    expect(coverageLine(all), '5 upcoming events. 2 at the venue, 3 at the city centre (heat only).');
    expect(knownCityCenter('Lagos'), isNull);
    expect(knownCityCenter(null), isNull);
    final verified = allLocationPins(events: events, now: now, verified: true, viewerCampus: 'Wits', affiliations: 'soccer');
    expect(verified.map((event) => event.id), contains('campus'));
    // city and near-me views also leave out ended events once a clock is given
    final cityOnly = visiblePins(events: events, here: false, savedCity: 'Durban', verified: false, viewerCampus: '', affiliations: '', now: now);
    expect(cityOnly.map((event) => event.id), ['far']);
  });
}
