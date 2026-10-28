import '../api/models.dart';
import 'money.dart';

/// What the main buy button says for an event, and whether it works.
/// Mirrors the web ticket bar: cancelled and past events cannot be bought.
class SaleState {
  const SaleState(this.label, {this.enabled = true, this.waitlist = false});
  final String label;
  final bool enabled;
  final bool waitlist;
}

SaleState saleState(EvtixEvent e, {DateTime? now}) {
  final at = now ?? DateTime.now();
  if (e.status == 'cancelled') return const SaleState('Event cancelled', enabled: false);
  final end = DateTime.tryParse(e.endDateTime.isNotEmpty ? e.endDateTime : e.startDateTime);
  if (end != null && end.isBefore(at)) return const SaleState('Event ended', enabled: false);
  if (e.soldOut) return const SaleState('Sold out · join the waiting list', enabled: false, waitlist: true);
  return const SaleState('Hold tickets · 10 min');
}

const refundReasons = ["I can't make it any more", 'The date or venue changed', 'I bought by mistake', 'Something else'];

/// Plain-words refund text from the server's quote. allowed=false once doors open.
({bool allowed, String text}) refundSummary(Order o) {
  final c = o.currency;
  switch (o.cpaBand) {
    case 'full_cash':
      return (allowed: true, text: 'More than 2 days before doors: ${money(o.cpaCash, c)} back to you in full.');
    case 'half_credit':
      return (allowed: true, text: '1 to 2 days before doors: ${money(o.cpaCash, c)} back in money and ${money(o.cpaCredit, c)} as Azantix credit.');
    case 'credit_only':
      return (allowed: true, text: 'Less than 1 day before doors: ${money(o.cpaCredit, c)} as Azantix credit, no money back.');
    case 'too_late':
      return (allowed: false, text: 'Doors have opened, so this order can no longer be refunded. You can still resell at face value.');
    default:
      return (allowed: true, text: "We'll work out your refund under the refund rules.");
  }
}

/// Uber link that opens with the venue as the drop-off.
Uri uberLink(EvtixEvent e) {
  final q = <String, String>{
    'action': 'setPickup',
    'pickup': 'my_location',
    'dropoff[nickname]': e.venueName,
    'dropoff[formatted_address]': [e.venueAddress, e.city].where((s) => s.isNotEmpty).join(', '),
    if (e.lat != null) 'dropoff[latitude]': '${e.lat}',
    if (e.lng != null) 'dropoff[longitude]': '${e.lng}',
  };
  return Uri.https('m.uber.com', '/ul/', q);
}
