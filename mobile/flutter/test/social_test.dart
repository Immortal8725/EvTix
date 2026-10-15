import 'dart:typed_data';

import 'package:evtix_buyer/logic/links.dart';
import 'package:evtix_buyer/logic/nearby.dart';
import 'package:evtix_buyer/logic/story_card.dart';
import 'package:evtix_buyer/routes.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/screens/event_screen.dart';
import 'package:evtix_buyer/screens/sign_in_screen.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fake_api.dart';
import 'support/samples.dart';

void main() {
  test('app links accept this site and the evtix scheme only', () {
    expect(parseAppLink('https://azantix.co.za/events/kasi-soul')?.id, 'kasi-soul');
    expect(parseAppLink('https://azantix.co.za/events/kasi-soul')?.kind, 'event');
    expect(parseAppLink('/events/kasi-soul')?.id, 'kasi-soul');
    expect(parseAppLink('evtix://events/kasi-soul')?.id, 'kasi-soul');
    expect(parseAppLink('azantix://events/kasi-soul')?.id, 'kasi-soul');
    expect(parseAppLink('https://evil.example/events/kasi-soul'), isNull);
    expect(parseAppLink('https://azantix.co.za/split/abc')?.kind, 'split');
    expect(parseAppLink('https://azantix.co.za/claim/tok')?.kind, 'claim');
    expect(whatsAppShare('Hello night').toString(), startsWith('https://wa.me/?text='));
  });

  test('story card is a 1080x1920 png', () async {
    final bytes = await storyPng(title: 'Kasi Soul', whenLabel: 'Fri 16 Oct', venue: 'The Lyric, Johannesburg', url: eventPage('kasi-soul'));
    expect(bytes.length, greaterThan(500));
    expect(bytes.length, lessThan(600 * 1024));
    final size = _pngSize(bytes);
    expect(size.$1, 1080);
    expect(size.$2, 1920);
  });

  test('heat uses the gold to ember ramp', () {
    expect(heatColor(0), EvtixColors.gold2);
    expect(heatColor(4), EvtixColors.ember);
    expect(heatColor(12), EvtixColors.emberDeep);
    expect(heatColor(20), EvtixColors.heatHot);
  });

  testWidgets('a signed-out interest tap continues after sign-in', (tester) async {
    final api = FakeApi();
    final session = Session(MemorySessionStore());
    await tester.pumpWidget(EvtixScope(
      api: api,
      session: session,
      readLocation: () async => null,
      openUrl: (_) async => true,
      child: MaterialApp(
        theme: evtixTheme(),
        home: EventScreen(slug: 'kasi-soul', initial: sampleEvent()),
        onGenerateRoute: (settings) {
          if (settings.name == Routes.signIn) {
            return MaterialPageRoute<void>(builder: (_) => const SignInScreen());
          }
          return null;
        },
      ),
    ));
    await tester.tap(find.textContaining('Mark interested'));
    await tester.pumpAndSettle();
    expect(find.text('Sign in or register with your phone'), findsOneWidget);
    await tester.enterText(find.byType(TextField).first, '0712345678');
    await tester.tap(find.text('Send code'));
    await tester.pumpAndSettle();
    await tester.enterText(find.widgetWithText(TextField, 'One-time code'), '123456');
    await tester.tap(find.text('Verify and continue'));
    await tester.pumpAndSettle();
    expect(session.signedIn, isTrue);
    expect(find.textContaining('Interested · 2'), findsOneWidget);
  });

  testWidgets('the event screen offers WhatsApp, share, and a story image', (tester) async {
    await tester.pumpWidget(EvtixScope(
      api: FakeApi(),
      session: Session(MemorySessionStore()),
      readLocation: () async => null,
      openUrl: (_) async => true,
      child: MaterialApp(theme: evtixTheme(), home: EventScreen(slug: 'kasi-soul', initial: sampleEvent())),
    ));
    expect(find.text('Send on WhatsApp'), findsOneWidget);
    expect(find.text('Share…'), findsOneWidget);
    expect(find.text('Story image'), findsOneWidget);
    expect(tester.widget<Text>(find.text('Send on WhatsApp')).style?.color, EvtixColors.onWhatsapp);
  });
}

(int, int) _pngSize(Uint8List bytes) {
  expect(bytes[0], 137);
  final data = ByteData.sublistView(bytes);
  return (data.getUint32(16), data.getUint32(20));
}
