import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/app.dart';
import 'package:evtix_buyer/logic/event_draft.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/screens/staff/create_event.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:evtix_buyer/theme/theme_mode.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fake_api.dart';
import 'support/staff_samples.dart';

EventDraft filledDraft() {
  final d = EventDraft()
    ..title = 'Soweto Jazz Picnic'
    ..description = 'Live jazz, food stalls and lawn seating.'
    ..category = 'music'
    ..start = DateTime(2026, 11, 21, 14)
    ..end = DateTime(2026, 11, 21, 21)
    ..venueName = 'Walter Sisulu Square'
    ..venueAddress = '8287 Union Ave, Kliptown'
    ..city = 'Johannesburg'
    ..lat = '-26.2761'
    ..lng = '27.8836'
    ..bannerUrl = 'https://images.example.org/jazz.jpg';
  d.tickets
    ..clear()
    ..add(TicketDraft(name: 'General', price: '150', quantity: '400', maxPerOrder: '6'))
    ..add(TicketDraft(name: 'Student', price: '80', quantity: '100', maxPerOrder: '2', studentOnly: true));
  return d;
}

void main() {
  group('event draft', () {
    test('each step names what is missing', () {
      final d = EventDraft();
      expect(d.problems(CreateStep.details), containsAll(['Add a title (at least 3 letters)', 'Add a short description']));
      expect(d.problems(CreateStep.when), contains('Pick a start date and time'));
      expect(d.problems(CreateStep.venue), containsAll(['Add the venue name', 'Add the venue address', 'Add the city']));
      expect(d.problems(CreateStep.tickets), containsAll(['Ticket 1 needs a price (0 for free)', 'Ticket 1 needs a quantity of at least 1']));
      d.lat = '-26.2';
      expect(d.problems(CreateStep.venue), contains('Drop one pin: add both latitude and longitude'));
      d
        ..start = DateTime(2026, 11, 21, 20)
        ..end = DateTime(2026, 11, 21, 18);
      expect(d.problems(CreateStep.when), ['The end must be after the start']);
      d.bannerUrl = 'ftp://x';
      expect(d.problems(CreateStep.banner), isNotEmpty);
    });

    test('a full draft passes and maps to the create-event body', () {
      final d = filledDraft();
      expect(d.problems(CreateStep.review), isEmpty);
      final j = d.toJson();
      expect(j['title'], 'Soweto Jazz Picnic');
      expect(j['venueName'], 'Walter Sisulu Square');
      expect(j['city'], 'Johannesburg');
      expect(j['lat'], -26.2761);
      expect(j['bannerImageUrl'], 'https://images.example.org/jazz.jpg');
      expect(j['startDateTime'], endsWith('Z'));
      expect(j['refundPolicy'], refundPolicies['standard']);
      final types = j['ticketTypes']! as List;
      expect(types, hasLength(2));
      expect(types[1], {'name': 'Student', 'price': 80, 'quantity': 100, 'description': '', 'maxPerOrder': 2, 'studentOnly': true});
    });

    test('a custom refund policy needs real text', () {
      final d = filledDraft()..refundPolicy = 'custom';
      expect(d.problems(CreateStep.refunds), isNotEmpty);
      d.customRefund = 'Credit only, valid for a year.';
      expect(d.problems(CreateStep.refunds), isEmpty);
      expect(d.toJson()['refundPolicy'], 'Credit only, valid for a year.');
    });
  });

  Future<FakeApi> pumpCreate(WidgetTester tester, {EventDraft? draft, CreateStep step = CreateStep.details}) async {
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final api = FakeApi(meRole: 'organizer');
    final session = Session(MemorySessionStore());
    await session.adopt('t', const UserProfile(id: 'u', phone: '0', name: 'Nomsa', role: 'organizer'));
    await tester.pumpWidget(EvtixScope(
      api: api,
      session: session,
      readLocation: () async => null,
      openUrl: (_) async => true,
      child: MaterialApp(theme: evtixTheme(), home: CreateEventScreen(draft: draft, initialStep: step)),
    ));
    return api;
  }

  testWidgets('Next is blocked until the step is complete', (tester) async {
    await pumpCreate(tester);
    expect(find.text('Step 1 of 7 · Details'), findsOneWidget);
    await tester.tap(find.byKey(const Key('step-next')));
    await tester.pump();
    expect(find.textContaining('Add a title'), findsOneWidget);
    await tester.enterText(find.byKey(const Key('f-title')), 'Soweto Jazz Picnic');
    await tester.enterText(find.byKey(const Key('f-description')), 'Live jazz on the lawn.');
    await tester.tap(find.byKey(const Key('step-next')));
    await tester.pump();
    expect(find.text('Step 2 of 7 · Date and time'), findsOneWidget);
  });

  testWidgets('publish creates the event then publishes it', (tester) async {
    final api = await pumpCreate(tester, draft: filledDraft(), step: CreateStep.review);
    expect(find.text('Step 7 of 7 · Review'), findsOneWidget);
    await tester.tap(find.text('Publish'));
    await tester.pump();
    expect(api.calls, ['staff:POST:/api/v1/events', 'staff:PUT:/api/v1/events/new-event/publish']);
    expect((api.bodies.first! as Map)['title'], 'Soweto Jazz Picnic');
  });

  testWidgets('save as draft does not publish', (tester) async {
    final api = await pumpCreate(tester, draft: filledDraft(), step: CreateStep.review);
    await tester.tap(find.text('Save draft'));
    await tester.pump();
    expect(api.calls, ['staff:POST:/api/v1/events']);
  });

  testWidgets('the server validation message is shown as is', (tester) async {
    final api = await pumpCreate(tester, draft: filledDraft(), step: CreateStep.review);
    api.staffError = Exception("Add the event's venue address");
    await tester.tap(find.text('Publish'));
    await tester.pump();
    expect(find.textContaining("Add the event's venue address"), findsOneWidget);
  });

  group('landing', () {
    Future<(Session, FakeApi)> pump(WidgetTester tester, String stored, String server) async {
      final session = Session(MemorySessionStore());
      await session.adopt('t', UserProfile(id: 'u', phone: '0', name: 'Lerato', role: stored));
      final api = FakeApi(staffData: staffSamples(), meRole: server);
      await tester.pumpWidget(EvtixApp(api: api, session: session, readLocation: () async => null, openUrl: (_) async => true));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 50));
      return (session, api);
    }

    testWidgets('a role changed on the server asks for a fresh sign-in', (tester) async {
      final (session, _) = await pump(tester, 'buyer', 'super_admin');
      expect(session.signedIn, isFalse);
      expect(find.textContaining('role changed'), findsOneWidget);
    });

    testWidgets('a matching role stays signed in on the one Azantix app', (tester) async {
      final (session, _) = await pump(tester, 'admin', 'admin');
      expect(session.signedIn, isTrue);
      expect(find.text('Nearby'), findsWidgets);
      expect(find.byKey(const Key('kpi-applications')), findsNothing);
    });

    testWidgets('an admin sees no role switcher in the app bar or on Account', (tester) async {
      await pump(tester, 'admin', 'admin');
      expect(find.byKey(const Key('switch-role')), findsNothing);
      expect(find.byKey(const Key('buyer-view')), findsNothing);
      await tester.tap(find.text('Account'));
      await tester.pumpAndSettle();
      expect(find.text('Switch role'), findsNothing);
      expect(find.byKey(const Key('role-switch-bar')), findsNothing);
      expect(find.textContaining('Roles on this number'), findsNothing);
    });
  });

  group('theme', () {
    test('light text colours pass WCAG AA on the light background', () {
      double ratio(Color a, Color b) {
        final la = a.computeLuminance(), lb = b.computeLuminance();
        final hi = la > lb ? la : lb, lo = la > lb ? lb : la;
        return (hi + 0.05) / (lo + 0.05);
      }

      for (final p in [EvtixPalette.light, EvtixPalette.dark]) {
        for (final c in [p.paper, p.paperMuted, p.gold, p.ember, p.error, p.success]) {
          expect(ratio(c, p.bg), greaterThanOrEqualTo(4.5), reason: '$c on ${p.bg}');
          expect(ratio(c, p.card), greaterThanOrEqualTo(4.5), reason: '$c on ${p.card}');
        }
        expect(ratio(p.line, p.bg), greaterThanOrEqualTo(3), reason: 'line');
        expect(ratio(p.line, p.card), greaterThanOrEqualTo(3), reason: 'card border');
      }
      // Primary fills take their ink label in both modes; WhatsApp green takes a dark label.
      for (final b in Brightness.values) {
        EvtixColors.use(b);
        expect(ratio(EvtixColors.ink, EvtixColors.goldFill), greaterThanOrEqualTo(4.5), reason: '$b');
      }
      EvtixColors.use(Brightness.dark);
      expect(ratio(EvtixColors.onWhatsapp, EvtixColors.whatsapp), greaterThanOrEqualTo(4.5));
    });

    test('the choice is parsed and saved', () async {
      String? saved;
      final c = ThemeController(ThemeController.parse('light'), (n) async => saved = n);
      expect(c.value, ThemeMode.light);
      expect(ThemeController.parse(null), ThemeMode.system);
      c.choose(ThemeMode.dark);
      expect(saved, 'dark');
    });

    testWidgets('the account switch changes the app theme', (tester) async {
      final session = Session(MemorySessionStore());
      await session.adopt('t', const UserProfile(id: 'u', phone: '0', name: 'Thabo'));
      final theme = ThemeController(ThemeMode.dark);
      await tester.pumpWidget(EvtixApp(
          api: FakeApi(), session: session, readLocation: () async => null, openUrl: (_) async => true, theme: theme));
      await tester.pump();
      expect(EvtixColors.palette.brightness, Brightness.dark);
      await tester.tap(find.text('Account'));
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(find.text('Light'), 200, scrollable: find.byType(Scrollable).last);
      await tester.ensureVisible(find.text('Light'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Light'));
      await tester.pumpAndSettle();
      expect(theme.value, ThemeMode.light);
      expect(EvtixColors.palette.brightness, Brightness.light);
      theme.choose(ThemeMode.dark);
      await tester.pumpAndSettle();
    });
  });
}
