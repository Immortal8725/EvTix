import 'package:flutter_test/flutter_test.dart';
import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/logic/ux.dart';

void main() {
  final now = DateTime.parse('2026-10-23T10:00:00Z');
  EvtixEvent ev({String status = 'published', String start = '2026-11-01T18:00:00Z', bool soldOut = false}) =>
      EvtixEvent(id: '1', slug: 's', title: 'Soweto Jazz', status: status, startDateTime: start, soldOut: soldOut, venueName: 'Soweto Theatre', lat: -26.2, lng: 27.9);

  test('buy button respects cancelled, past and sold-out events', () {
    expect(saleState(ev(status: 'cancelled'), now: now).enabled, isFalse);
    expect(saleState(ev(start: '2026-10-01T18:00:00Z'), now: now).label, 'Event ended');
    expect(saleState(ev(soldOut: true), now: now).waitlist, isTrue);
    expect(saleState(ev(), now: now).enabled, isTrue);
  });

  test('refund summary is plain words and blocked after doors', () {
    const paid = Order(id: 'o', status: 'paid', total: 200, cpaBand: 'full_cash', cpaCash: 200);
    expect(refundSummary(paid).text, contains('back to you in full'));
    const late = Order(id: 'o', status: 'paid', total: 200, cpaBand: 'too_late');
    expect(refundSummary(late).allowed, isFalse);
  });

  test('Uber link drops off at the venue', () {
    final u = uberLink(ev()).toString();
    expect(u, contains('dropoff%5Blatitude%5D=-26.2'));
    expect(u, contains('pickup=my_location'));
  });
}
