import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/screens/ticket_screen.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'support/fake_api.dart';

/// The exact shape the live server sends for /tickets/{id}/qr?rotating=true (no qrData; event is an object).
class RotatingApi extends FakeApi {
  @override
  Future<Ticket> ticketQr(String id) async => Ticket.fromJson({
        'id': 't1',
        'bookingReference': 'AZX-7K2M',
        'status': 'valid',
        'ticketType': 'Early Bird',
        'holderName': 'Thabo Mokoena',
        'qrFormat': 'rotating-v1',
        'rotatingKey': 'dGVzdC1rZXktbm90LWEtc2VjcmV0LTAxMjM0NTY3ODk=',
        'rotateSeconds': 30,
        'serverTime': DateTime.now().toUtc().toIso8601String(),
        'sealed': false,
        'event': {'id': '57b94d82-5de5-4a92-812b-0f9cda67f5aa', 'title': 'Amapiano After Dark', 'venueName': 'Braamfontein', 'city': 'Johannesburg', 'startDateTime': '2026-11-20T19:00:00+02:00'},
      });
}

void main() {
  testWidgets('a rotating ticket from the live server draws a QR code', (tester) async {
    SharedPreferences.setMockInitialValues({});
    tester.view.physicalSize = const Size(1080, 2200);
    tester.view.devicePixelRatio = 2.5;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(EvtixScope(
      api: RotatingApi(),
      session: Session(MemorySessionStore()),
      readLocation: () async => null,
      openUrl: (_) async => true,
      child: MaterialApp(theme: evtixTheme(), home: const TicketScreen(ticketId: 't1')),
    ));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));
    final qr = find.byType(QrImageView);
    expect(qr, findsOneWidget);
    expect(find.bySemanticsLabel(RegExp("Live ticket code")), findsOneWidget);
    expect(tester.getSize(qr).width, greaterThan(150));
    await expectLater(find.byType(TicketScreen), matchesGoldenFile('goldens/ticket_rotating_qr.png'));
    await tester.pumpWidget(const SizedBox()); // stop the 1 s timer
  });
}
