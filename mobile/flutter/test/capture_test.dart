import 'dart:io';
import 'dart:ui' as ui;

import 'package:evtix_buyer/logic/pay.dart';
import 'package:evtix_buyer/screens/checkout_screen.dart';
import 'package:evtix_buyer/screens/event_screen.dart';
import 'package:evtix_buyer/screens/nearby_screen.dart';
import 'package:evtix_buyer/screens/pay_screen.dart';
import 'package:evtix_buyer/screens/sign_in_screen.dart';
import 'package:evtix_buyer/screens/ticket_screen.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fake_api.dart';
import 'support/samples.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('capture buyer screens', (tester) async {
    await loadBrandFonts();
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final api = FakeApi(held: sampleOrder());
    Future<void> show(Widget child) async {
      await tester.pumpWidget(EvtixScope(
        api: api,
        session: Session(MemorySessionStore()),
        readLocation: () async => null,
        openUrl: (_) async => true,
        child: MaterialApp(
          debugShowCheckedModeBanner: false,
          theme: evtixTheme(),
          home: RepaintBoundary(key: const Key('shot'), child: child),
        ),
      ));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 50));
    }

    await show(const SignInScreen());
    await shoot(tester, 'sign-in');

    await tester.enterText(find.byType(TextField).first, '0712345678');
    await tester.tap(find.text('Send code'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 50));
    FocusManager.instance.primaryFocus?.unfocus();
    await tester.pump();
    await shoot(tester, 'sign-in-code');

    await show(EventScreen(slug: 'kasi-soul', initial: sampleEvent()));
    await shoot(tester, 'event');

    await show(CheckoutScreen(orderId: 'o1', initial: sampleOrder(), tick: false));
    for (var i = 0; i < 6 && find.text('Capitec Pay').evaluate().isEmpty; i++) {
      await tester.drag(find.byType(ListView).first, const Offset(0, -280));
      await tester.pump();
    }
    await shoot(tester, 'checkout');

    await show(const PayScreen(orderId: 'o1', next: PayNext.unconfigured, poll: false));
    await tester.pump();
    await shoot(tester, 'payment-not-configured');

    await show(const PayScreen(orderId: 'o1', next: PayNext.pendingStk, methodLabel: 'M-Pesa', poll: false));
    await tester.pump();
    await shoot(tester, 'payment-pending');

    await show(TicketScreen(ticketId: 't1', initial: sampleTicket(), rotate: false));
    await shoot(tester, 'ticket-qr');

    await show(NearbyScreen(
      loadTiles: false,
      now: DateTime.parse('2026-10-10T08:00:00+02:00'),
      preview: NearbyPreview(
        city: 'Cape Town',
        events: [
          capeEvent(),
          capeEvent(interested: 4, slug: 'harbour-jazz', title: 'Harbour Jazz'),
        ],
      ),
    ));
    await shoot(tester, 'nearby-map');
  });
}

Future<void> loadBrandFonts() async {
  Future<void> family(String name, String file) async {
    final data = File('assets/fonts/$file').readAsBytesSync();
    final loader = FontLoader(name)..addFont(Future<ByteData>.value(data.buffer.asByteData(data.offsetInBytes, data.length)));
    await loader.load();
  }

  await family('Outfit', 'Outfit.ttf');
  await family('Fraunces', 'Fraunces.ttf');
}

Future<void> shoot(WidgetTester tester, String name) async {
  final boundary = tester.renderObject(find.byKey(const Key('shot'))) as RenderRepaintBoundary;
  final image = boundary.toImageSync(pixelRatio: 1);
  final data = await tester.runAsync(() => image.toByteData(format: ui.ImageByteFormat.png));
  image.dispose();
  final file = File('/tmp/evtix-shots/$name.png');
  file.parent.createSync(recursive: true);
  file.writeAsBytesSync(data!.buffer.asUint8List());
  expect(file.lengthSync(), greaterThan(8000));
}
