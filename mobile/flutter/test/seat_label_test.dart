import 'package:evtix_buyer/api/models.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('ticket keeps its table seat', () {
    final t = Ticket.fromJson({'id': 't1', 'bookingReference': 'AZ1', 'status': 'valid', 'ticketType': 'Gala', 'seatLabel': 'Table 7, seat 3'});
    expect(t.seated, isTrue);
    expect(t.seatLabel, 'Table 7, seat 3');
  });

  test('general admission has no seat', () {
    final t = Ticket.fromJson({'id': 't2', 'bookingReference': 'AZ2', 'status': 'valid', 'ticketType': 'GA'});
    expect(t.seated, isFalse);
  });
}
