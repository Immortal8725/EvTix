import 'dart:io';
import 'dart:ui' as ui;

import 'package:evtix_buyer/api/attendance_models.dart';
import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/logic/attendance.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/screens/checkin_screen.dart';
import 'package:evtix_buyer/screens/lost_phone_screen.dart';
import 'package:evtix_buyer/screens/student_profile_screen.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:evtix_buyer/theme/theme_mode.dart';
import 'package:evtix_buyer/widgets/hero_carousel.dart';
import 'package:evtix_buyer/widgets/photos.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';

import 'capture_test.dart' show loadBrandFonts;
import 'gallery_test.dart' show sampleImage;
import 'support/fake_api.dart';

EvtixEvent heroEvent(String id, {bool featured = false, bool free = false}) => EvtixEvent.fromJson({
      'id': id,
      'slug': 'ev-$id',
      'title': 'Event $id',
      'startDateTime': '2026-11-06T19:00:00+02:00',
      'venueName': 'Great Hall',
      'city': 'Johannesburg',
      'bannerImageUrl': 'https://img.test/banner/$id.jpg',
      'featured': featured,
      'posterVersion': 3,
      'ticketTypes': [
        {'id': 't', 'name': 'GA', 'price': free ? 0 : 120, 'quantityAvailable': 10, 'maxPerOrder': 4},
      ],
    });

Future<void> snap(WidgetTester tester, String name) async {
  final boundary = tester.renderObject(find.byKey(const Key('shot'))) as RenderRepaintBoundary;
  final image = boundary.toImageSync(pixelRatio: 1);
  final data = await tester.runAsync(() => image.toByteData(format: ui.ImageByteFormat.png));
  image.dispose();
  final file = File('/workspace/mobile-builds/screens/$name.png');
  file.parent.createSync(recursive: true);
  file.writeAsBytesSync(data!.buffer.asUint8List());
}

void main() {
  group('logic', () {
    test('SA ID Luhn', () {
      expect(validSaId('8001015009087'), isTrue);
      expect(validSaId('8001015009086'), isFalse);
      expect(validSaId('800101500908'), isFalse);
      expect(validSaId('800101 5009 087'), isTrue);
    });
    test('passport', () {
      expect(validPassport('A1234567'), isTrue);
      expect(validPassport('12'), isFalse);
      expect(validPassport('A123-45!67'), isFalse);
    });
    test('check-in links', () {
      final q = parseCheckInLink('https://azantix.co.za/checkin/abc?c=123456');
      expect(q?.eventId, 'abc');
      expect(q?.code, '123456');
      expect(parseCheckInLink('/checkin/abc?t=TAG')?.tag, 'TAG');
      expect(parseCheckInLink('https://evil.example/checkin/abc?c=1'), isNull);
      expect(parseCheckInLink('https://azantix.co.za/checkin/abc'), isNull);
      expect(parseCheckInLink('https://azantix.co.za/events/abc'), isNull);
    });
    test('claim gate', () {
      expect(claimGate(signedIn: false, studentsOnly: false, studentReady: false), ClaimGate.signIn);
      expect(claimGate(signedIn: true, studentsOnly: false, studentReady: false), ClaimGate.none);
      expect(claimGate(signedIn: true, studentsOnly: true, studentReady: false), ClaimGate.studentProfile);
      expect(claimGate(signedIn: true, studentsOnly: true, studentReady: true), ClaimGate.none);
    });
    test('slides wrap', () {
      expect(nextSlide(0, 3), 1);
      expect(nextSlide(2, 3), 0);
      expect(nextSlide(0, 0), 0);
    });
    test('models parse', () {
      final e = heroEvent('a', featured: true, free: true);
      expect(e.featured, isTrue);
      expect(e.isFree, isTrue);
      expect(e.posterUrl, contains('v=3'));
      final s = EventSession.fromJson({'id': 's', 'startsAt': '2026-11-01T08:00:00Z', 'status': 'cancelled'});
      expect(s.cancelled, isTrue);
      expect(StudentProfile.fromJson({'saved': true, 'studentNumber': '1', 'emailVerified': true}).readyForStudentsOnly, isTrue);
      expect(checkInMessage(selfCheckInOff), selfCheckInOff);
    });
  });

  group('screens', () {
    late ImageProvider Function(String) original;
    setUp(() {
      original = netImage;
      netImage = sampleImage;
    });
    tearDown(() => netImage = original);

    Future<FakeApi> pump(WidgetTester tester, Widget child, {FakeApi? api, bool signedIn = true, Brightness b = Brightness.dark}) async {
      await loadBrandFonts();
      tester.view.physicalSize = const Size(1080, 2400);
      tester.view.devicePixelRatio = 3;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final fake = api ?? FakeApi();
      final session = Session(MemorySessionStore());
      if (signedIn) await session.adopt('t', const UserProfile(id: 'u', phone: '0', name: 'Lindiwe', role: 'buyer'));
      await tester.pumpWidget(EvtixScope(
        api: fake,
        session: session,
        readLocation: () async => null,
        openUrl: (_) async => true,
        child: ThemeScope(
          controller: ThemeController(b == Brightness.light ? ThemeMode.light : ThemeMode.dark),
          child: MaterialApp(
            debugShowCheckedModeBanner: false,
            theme: evtixTheme(b),
            home: RepaintBoundary(key: const Key('shot'), child: child),
          ),
        ),
      ));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 100));
      return fake;
    }

    testWidgets('hero carousel hidden when empty', (tester) async {
      await pump(tester, const Scaffold(body: HeroCarousel()));
      expect(find.byKey(const Key('hero-dot-0')), findsNothing);
      await tester.pumpWidget(const SizedBox());
    });

    testWidgets('hero carousel shows featured label, dots and advances', (tester) async {
      final api = FakeApi()..hero = [heroEvent('a', featured: true), heroEvent('b', free: true), heroEvent('c')];
      await pump(tester, Scaffold(body: ListView(children: const [HeroCarousel()])), api: api);
      expect(find.byKey(const Key('hero-dot-2')), findsOneWidget);
      expect(find.text('Featured'), findsOneWidget);
      expect(find.text('Event a'), findsOneWidget);
      await snap(tester, 'hero-carousel-dark');
      await tester.pump(const Duration(seconds: 6));
      await tester.pumpAndSettle();
      expect(find.text('Event b'), findsOneWidget);
      await tester.pumpWidget(const SizedBox());
    });

    testWidgets('self check-in off shows the door message', (tester) async {
      final api = FakeApi()..checkInError = Exception(selfCheckInOff);
      await pump(tester, CheckInScreen(link: const CheckInLink('e1', code: '123456')), api: api);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Skip'));
      await tester.pumpAndSettle();
      expect(find.textContaining('Show your ticket at the door'), findsOneWidget);
      await snap(tester, 'checkin-off');
    });

    testWidgets('self check-in marks present', (tester) async {
      final api = await pump(tester, CheckInScreen(link: const CheckInLink('e1', tag: 'TAG')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Skip'));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('checkin-done')), findsOneWidget);
      expect(api.checkIns.single['tag'], 'TAG');
      await snap(tester, 'checkin-done');
    });

    testWidgets('lost phone: Luhn check, code shown once', (tester) async {
      await pump(tester, const LostPhoneScreen());
      await tester.pumpAndSettle();
      await tester.enterText(find.byKey(const Key('id-number')), '8001015009086');
      await tester.tap(find.byKey(const Key('id-consent')));
      await tester.tap(find.byKey(const Key('id-save')));
      await tester.pumpAndSettle();
      expect(find.textContaining("isn't a valid SA ID"), findsOneWidget);
      await tester.enterText(find.byKey(const Key('id-number')), '8001015009087');
      await tester.tap(find.byKey(const Key('id-save')));
      await tester.pumpAndSettle();
      expect(find.text('K7P2QX'), findsOneWidget);
      expect(find.textContaining('ending in 9087'), findsOneWidget);
      await snap(tester, 'lost-phone-code');
    });

    testWidgets('student profile form', (tester) async {
      await pump(tester, const StudentProfileScreen(), b: Brightness.light);
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('student-number')), findsOneWidget);
      await snap(tester, 'student-details-light');
    });
  });
}
