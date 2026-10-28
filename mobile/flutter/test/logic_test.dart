import 'package:evtix_buyer/logic/money.dart';
import 'package:evtix_buyer/logic/nearby.dart';
import 'package:evtix_buyer/logic/pay.dart';
import 'package:evtix_buyer/logic/safety.dart';
import 'package:flutter_test/flutter_test.dart';

MapEvent pin({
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
}
