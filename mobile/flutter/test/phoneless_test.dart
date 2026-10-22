import 'package:evtix_buyer/logic/phoneless.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('paths for print, SMS and guest', () {
    expect(ticketPdfPath('t1'), '/api/v1/tickets/t1/pdf');
    expect(ticketSmsPath('t1'), '/api/v1/tickets/t1/sms');
    expect(ticketGuestPath('t1'), '/api/v1/tickets/t1/guest');
  });

  test('guest form checks the name and SA ID', () {
    expect(guestProblem('Thandi Mokoena', ''), isNull);
    expect(guestProblem('Thandi Mokoena', '8001015009087'), isNull);
    expect(guestProblem('Thandi Mokoena', '9087'), isNull);
    expect(guestProblem('T', ''), contains('full name'));
    expect(guestProblem('Thandi', '8001015009088'), contains('does not look right'));
    expect(guestProblem('Thandi', '12'), contains('last 4'));
  });

  test('privacy line keeps only the last 4 digits', () {
    expect(idPrivacyLine('8001015009087'), contains('(9087)'));
    expect(idPrivacyLine(''), contains('name only'));
  });

  test('SMS note shows the test code only on test servers', () {
    expect(smsResultNote({'message': 'Ticket SMS sent.', 'sentTo': '••• ••• 4567'}), 'Ticket SMS sent. ••• ••• 4567');
    expect(smsResultNote({'message': 'Logged.', 'sentTo': 'x', 'demoCode': 'K7QM-4XTB'}), contains('test code K7QM-4XTB'));
  });
}
