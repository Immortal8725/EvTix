import 'package:evtix_buyer/location/geo_fix.dart';
import 'package:evtix_buyer/logic/pay.dart';
import 'package:evtix_buyer/screens/checkout_screen.dart';
import 'package:evtix_buyer/screens/nearby_screen.dart';
import 'package:evtix_buyer/screens/pay_screen.dart';
import 'package:evtix_buyer/screens/sign_in_screen.dart';
import 'package:evtix_buyer/screens/ticket_screen.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:evtix_buyer/theme/controls.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:qr_flutter/qr_flutter.dart';

import 'support/fake_api.dart';
import 'support/samples.dart';

Widget host(Widget child, {FakeApi? api, Session? session, LocationReader? readLocation}) {
  return EvtixScope(
    api: api ?? FakeApi(),
    session: session ?? Session(MemorySessionStore()),
    readLocation: readLocation ?? () async => null,
    openUrl: (_) async => true,
    child: MaterialApp(theme: evtixTheme(), home: child),
  );
}

void main() {
  testWidgets('sign-in never shows a code', (tester) async {
    final api = FakeApi();
    await tester.pumpWidget(host(const SignInScreen(), api: api));
    expect(find.textContaining('never shown'), findsWidgets);
    expect(find.textContaining('082'), findsNothing);
    await tester.enterText(find.byType(TextField).first, '0712345678');
    await tester.tap(find.text('Send code'));
    await tester.pumpAndSettle();
    expect(api.calls, ['otp:0712345678']);
    expect(find.text('One-time code'), findsOneWidget);
    for (final field in tester.widgetList<TextField>(find.byType(TextField))) {
      expect(RegExp(r'^\d{6}$').hasMatch(field.controller?.text ?? ''), isFalse);
    }
  });

  testWidgets('checkout shows ZA rails and a free order is a claim', (tester) async {
    await tester.pumpWidget(host(CheckoutScreen(orderId: 'o1', initial: sampleOrder(), tick: false)));
    await reveal(tester, find.text('Capitec Pay'));
    expect(find.text('Capitec Pay'), findsOneWidget);
    expect(find.text('1Voucher'), findsOneWidget);
    expect(find.text('Paystack'), findsNothing);
    expect(find.text('M-Pesa'), findsNothing);
    expect(find.textContaining('Mark'), findsNothing);

    await tester.pumpWidget(host(CheckoutScreen(key: const Key('free'), orderId: 'o1', initial: sampleOrder(free: true), tick: false)));
    expect(find.text('Claim tickets'), findsOneWidget);
    expect(find.text('Capitec Pay'), findsNothing);
  });

  testWidgets('payment screens wait and do not mark an order paid', (tester) async {
    final api = FakeApi(held: sampleOrder());
    await tester.pumpWidget(host(const PayScreen(orderId: 'o1', next: PayNext.unconfigured, poll: false), api: api));
    await tester.pumpAndSettle();
    expect(find.text('Payment is not configured'), findsOneWidget);
    expect(find.textContaining('cannot mark'), findsWidgets);
    expect(find.textContaining('demo'), findsNothing);

    await tester.pumpWidget(host(const PayScreen(orderId: 'o1', next: PayNext.pendingStk, methodLabel: 'M-Pesa', poll: false), api: api));
    await tester.pumpAndSettle();
    expect(find.text('Check your phone'), findsOneWidget);
    expect(find.text('Order status: held'), findsOneWidget);
  });

  testWidgets('a valid ticket shows the rotating QR payload', (tester) async {
    await tester.pumpWidget(host(TicketScreen(ticketId: 't1', initial: sampleTicket(), rotate: false)));
    expect(find.byType(QrImageView), findsOneWidget);
    expect(find.text('EVT-7K2M'), findsOneWidget);
    expect(find.textContaining('rotates'), findsOneWidget);
  });

  testWidgets('phoneless: SMS ticket and named guest call the API; bad ID is caught first', (tester) async {
    final api = FakeApi(staffData: {
      '/api/v1/tickets/t1/sms': {'message': 'SMS is not switched on yet, so we logged it instead.', 'sentTo': '••• ••• 4567', 'demoCode': 'K7QM-4XTB'},
      '/api/v1/tickets/t1/guest': {'message': 'Done. Thandi M. can get in with an ID that matches this name.'},
    });
    await tester.pumpWidget(host(TicketScreen(ticketId: 't1', initial: sampleTicket(), rotate: false), api: api));
    await tester.scrollUntilVisible(find.byKey(const Key('send-sms')), 200, scrollable: find.byType(Scrollable).first);
    expect(find.byKey(const Key('print-pdf')), findsOneWidget);
    await tester.enterText(find.byKey(const Key('sms-phone')), '0821234567');
    await tester.tap(find.byKey(const Key('send-sms')));
    await tester.pumpAndSettle();
    expect(api.calls, contains('staff:POST:/api/v1/tickets/t1/sms'));
    expect(find.textContaining('test code K7QM-4XTB'), findsOneWidget);
    await tester.scrollUntilVisible(find.byKey(const Key('save-guest')), 200, scrollable: find.byType(Scrollable).first);
    await tester.enterText(find.byKey(const Key('guest-name')), 'Thandi Mokoena');
    await tester.enterText(find.byKey(const Key('guest-id')), '8001015009088');
    await tester.tap(find.byKey(const Key('save-guest')));
    await tester.pumpAndSettle();
    expect(find.textContaining('does not look right'), findsOneWidget);
    expect(api.calls.where((c) => c.contains('/guest')), isEmpty);
    await tester.enterText(find.byKey(const Key('guest-id')), '8001015009087');
    await tester.pump();
    expect(find.textContaining('(9087)'), findsOneWidget);
    await tester.tap(find.byKey(const Key('save-guest')));
    await tester.pumpAndSettle();
    expect(api.calls, contains('staff:PUT:/api/v1/tickets/t1/guest'));
  });

  testWidgets('nearby uses the saved city until location is allowed, and heat can turn off', (tester) async {
    final store = MemorySessionStore();
    var reads = 0;
    await tester.pumpWidget(host(
      NearbyScreen(
        loadTiles: false,
        now: DateTime.parse('2026-10-10T08:00:00+02:00'),
        preview: NearbyPreview(city: 'Cape Town', events: [capeEvent(), capeEvent(interested: 3, slug: 'second', title: 'Second Show')]),
      ),
      session: Session(store),
      readLocation: () async {
        reads += 1;
        return const GeoFix(-26.2041, 28.0473);
      },
    ));
    await tester.pumpAndSettle();
    expect(reads, 0);
    // The map opens on every location. Venue pins show once you zoom in or pick a city.
    expect(find.text('Events across South Africa'), findsOneWidget);
    expect(find.byKey(const Key('heat-kasi-soul')), findsOneWidget);
    expect(find.byKey(const Key('pin-kasi-soul')), findsNothing);
    await tester.tap(find.text('Use my saved city'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('pin-kasi-soul')), findsOneWidget);
    expect(find.byKey(const Key('heat-kasi-soul')), findsOneWidget);
    expect(find.text('12'), findsWidgets);

    await tester.tap(find.text('Heat on'));
    await tester.pumpAndSettle();
    expect(find.text('Heat off'), findsOneWidget);
    expect(find.byKey(const Key('heat-kasi-soul')), findsNothing);

    await tester.tap(find.text('Allow location'));
    await tester.pumpAndSettle();
    expect(reads, 1);
    expect(store.token, isNull);
    expect(store.userJson, isNull);
    expect(find.textContaining('not saved'), findsOneWidget);
    expect(find.byKey(const Key('pin-kasi-soul')), findsNothing);

    await tester.tap(find.text('Use my saved city'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('pin-kasi-soul')), findsOneWidget);
    await reveal(tester, find.textContaining('12 interested'));
    expect(find.textContaining('12 interested'), findsWidgets);
  });

  testWidgets('ember and gold buttons use ink labels', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: Scaffold(body: EvtixButton(label: 'Heat on', ember: true, onPressed: _noop))));
    expect(tester.widget<Text>(find.text('Heat on')).style?.color, EvtixColors.ink);
    await tester.pumpWidget(const MaterialApp(home: Scaffold(body: EvtixButton(label: 'Send code', onPressed: _noop))));
    expect(tester.widget<Text>(find.text('Send code')).style?.color, EvtixColors.ink);
  });
}

void _noop() {}

Future<void> reveal(WidgetTester tester, Finder target) async {
  for (var i = 0; i < 8 && target.evaluate().isEmpty; i++) {
    await tester.drag(find.byType(ListView).first, const Offset(0, -280));
    await tester.pump();
  }
}
