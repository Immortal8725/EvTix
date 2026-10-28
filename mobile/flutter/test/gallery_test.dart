import 'dart:io';

import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/logic/event_draft.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/screens/event_screen.dart';
import 'package:evtix_buyer/screens/staff/create_event.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:evtix_buyer/theme/theme_mode.dart';
import 'package:evtix_buyer/widgets/photos.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'capture_test.dart' show loadBrandFonts, shoot;
import 'staff_ux_test.dart' show filledDraft;
import 'support/fake_api.dart';
import 'support/samples.dart';

Uint8List photo(int i) => File('test/support/photos/p$i.jpg').readAsBytesSync();

Map<String, dynamic> gallery({bool canUpload = false, bool canRemove = false, bool open = true, int count = 6}) => {
      'open': open,
      'canUpload': canUpload,
      'canRemove': canRemove,
      'max': 300,
      'photos': [
        for (var i = 1; i <= count; i++)
          {
            'id': 'ph$i',
            'url': 'https://media.example/gallery/e1/p$i.jpg',
            'thumbUrl': 'https://media.example/gallery/e1/p${i}_t.jpg',
            'caption': i == 1 ? 'Doors open at the Lyric' : '',
            'by': i.isEven ? 'Photographer · Lerato K.' : 'Organiser · Nomsa D.',
            'at': '2026-10-16T21:0$i:00+02:00',
          },
      ],
    };

ImageProvider sampleImage(String url) {
  final m = RegExp(r'p(\d)').allMatches(url).map((e) => int.parse(e.group(1)!)).lastOrNull;
  if (url.contains('/banner/')) return MemoryImage(photo(0));
  return MemoryImage(photo(((m ?? 1) - 1) % 6 + 1));
}

void main() {
  test('photo checks mirror the server', () {
    expect(photoProblem(null), 'Choose a photo to upload');
    expect(photoProblem(PickedPhoto(photo(1), 'a.jpg')), isNull);
    expect(photoProblem(PickedPhoto(Uint8List.fromList('<svg>'.codeUnits), 'a.svg')), contains('JPG or PNG'));
    expect(photoProblem(PickedPhoto(Uint8List(maxPhotoBytes + 1)..[0] = 0xFF, 'big.jpg')), contains('10 MB'));
  });

  test('poster checks allow WebP and cap at 5 MB', () {
    final webp = Uint8List.fromList('RIFF\x00\x00\x00\x00WEBPVP8 '.codeUnits);
    expect(posterProblem(PickedPhoto(webp, 'p.webp')), isNull);
    expect(posterProblem(PickedPhoto(photo(1), 'p.jpg')), isNull);
    expect(posterProblem(PickedPhoto(Uint8List.fromList('<svg>'.codeUnits), 'a.svg')), contains('JPG, PNG or WebP'));
    expect(posterProblem(PickedPhoto(Uint8List(maxPosterBytes + 1)..[0] = 0xFF, 'big.jpg')), contains('5 MB'));
    expect(posterProblem(null), 'Choose a poster to upload');
  });

  group('screens', () {
    late PhotoPicker original;
    late ImageProvider Function(String) originalNet;
    setUp(() {
      original = pickPhoto;
      originalNet = netImage;
      netImage = sampleImage;
    });
    tearDown(() {
      pickPhoto = original;
      netImage = originalNet;
    });

    Future<FakeApi> pump(WidgetTester tester, Widget home, {Map<String, Map<String, dynamic>> data = const {}, String role = 'buyer'}) async {
      tester.view.physicalSize = const Size(1080, 4000);
      tester.view.devicePixelRatio = 2;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final api = FakeApi(staffData: Map.of(data));
      final session = Session(MemorySessionStore());
      await session.adopt('t', UserProfile(id: 'u', phone: '0', name: 'Nomsa', role: role));
      await tester.pumpWidget(EvtixScope(
        api: api,
        session: session,
        readLocation: () async => null,
        openUrl: (_) async => true,
        child: MaterialApp(theme: evtixTheme(), home: home),
      ));
      await tester.pump();
      return api;
    }

    testWidgets('banner upload from the phone fills the banner link', (tester) async {
      pickPhoto = ({bool camera = false}) async => PickedPhoto(photo(0), 'banner.jpg');
      final draft = filledDraft()..bannerUrl = '';
      final api = await pump(tester, CreateEventScreen(draft: draft, initialStep: CreateStep.banner), role: 'organizer');
      await tester.tap(find.byKey(const Key('banner-upload')));
      await tester.pump();
      await tester.pump();
      expect(api.uploads, ['/api/v1/organizer/media/banner']);
      expect(draft.bannerUrl, startsWith('https://media.example/banner/'));
      expect(find.text('Change poster'), findsOneWidget);
    });

    testWidgets('buyers see the gallery but cannot add or remove', (tester) async {
      await pump(tester, EventScreen(slug: 'kasi-soul', initial: sampleEvent()),
          data: {'/api/v1/events/e1/gallery': gallery()});
      await tester.pump();
      expect(find.text('Event gallery'), findsOneWidget);
      expect(find.byKey(const Key('gallery-add')), findsNothing);
      await tester.tap(find.byKey(const Key('gallery-ph1')));
      await tester.pumpAndSettle();
      expect(find.byKey(const Key('gallery-remove')), findsNothing);
    });

    testWidgets('an empty gallery is hidden from buyers', (tester) async {
      await pump(tester, EventScreen(slug: 'kasi-soul', initial: sampleEvent()),
          data: {'/api/v1/events/e1/gallery': gallery(count: 0)});
      await tester.pump();
      expect(find.text('Event gallery'), findsNothing);
    });

    testWidgets('hired photographers upload; organisers can remove', (tester) async {
      pickPhoto = ({bool camera = false}) async => PickedPhoto(photo(3), 'shot.jpg');
      final api = await pump(tester, EventScreen(slug: 'kasi-soul', initial: sampleEvent()),
          data: {'/api/v1/events/e1/gallery': gallery(canUpload: true, canRemove: true, count: 2)});
      api.staffData['UPLOAD /api/v1/events/e1/gallery'] = gallery(canUpload: true, canRemove: true, count: 3);
      await tester.pump();
      await tester.ensureVisible(find.byKey(const Key('gallery-add')));
      await tester.tap(find.byKey(const Key('gallery-add')));
      await tester.pump();
      await tester.pump();
      expect(api.uploads, ['/api/v1/events/e1/gallery']);
      expect(find.text('3 photos'), findsOneWidget);
      await tester.ensureVisible(find.byKey(const Key('gallery-ph1')));
      await tester.tap(find.byKey(const Key('gallery-ph1')), warnIfMissed: false);
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const Key('gallery-remove')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Remove').last);
      await tester.pumpAndSettle();
      expect(api.calls, contains('staff:DELETE:/api/v1/events/e1/gallery/ph1'));
    });

    testWidgets('the gallery waits for the event to start', (tester) async {
      await pump(tester, EventScreen(slug: 'kasi-soul', initial: sampleEvent()),
          data: {'/api/v1/events/e1/gallery': gallery(canUpload: true, open: false, count: 0)});
      await tester.pump();
      expect(find.text('You can add photos once the event starts.'), findsOneWidget);
      expect(find.byKey(const Key('gallery-add')), findsNothing);
    });
  });

  testWidgets('capture banner upload and gallery screens', (tester) async {
    await loadBrandFonts();
    final iconFile = File('/workspace/evtix-tools/flutter/bin/cache/artifacts/material_fonts/MaterialIcons-Regular.otf');
    if (iconFile.existsSync()) {
      final bytes = iconFile.readAsBytesSync();
      await (FontLoader('MaterialIcons')..addFont(Future.value(ByteData.view(bytes.buffer)))).load();
    }
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final originalNet = netImage, originalPick = pickPhoto;
    addTearDown(() {
      netImage = originalNet;
      pickPhoto = originalPick;
    });
    netImage = sampleImage;

    Future<FakeApi> show(Widget child, Map<String, Map<String, dynamic>> data, String role, {Brightness b = Brightness.dark}) async {
      final api = FakeApi(staffData: Map.of(data));
      final session = Session(MemorySessionStore());
      await session.adopt('t', UserProfile(id: 'u', phone: '0', name: 'Lerato', role: role));
      await tester.pumpWidget(EvtixScope(
        api: api,
        session: session,
        readLocation: () async => null,
        openUrl: (_) async => true,
        child: ThemeScope(
          controller: ThemeController(b == Brightness.light ? ThemeMode.light : ThemeMode.dark),
          child: MaterialApp(
            key: UniqueKey(),
            debugShowCheckedModeBanner: false,
            theme: evtixTheme(b),
            builder: (_, nav) => RepaintBoundary(key: const Key('shot'), child: nav),
            home: child,
          ),
        ),
      ));
      await settleImages(tester);
      return api;
    }

    // 1. Banner upload in the create-event flow, after picking a photo.
    EvtixColors.use(Brightness.dark);
    pickPhoto = ({bool camera = false}) async => PickedPhoto(photo(0), 'banner.jpg');
    final draft = filledDraft()..bannerUrl = '';
    await show(CreateEventScreen(draft: draft, initialStep: CreateStep.banner), {}, 'organizer');
    await tester.tap(find.byKey(const Key('banner-upload')));
    await settleImages(tester);
    await shoot(tester, 'media-banner-upload');

    // 2. The gallery on the event page, as a buyer sees it.
    await show(EventScreen(slug: 'kasi-soul', initial: sampleEvent()), {'/api/v1/events/e1/gallery': gallery()}, 'buyer');
    await tester.ensureVisible(find.text('Event gallery'));
    await tester.drag(find.byType(ListView).first, const Offset(0, 120));
    await settleImages(tester);
    await shoot(tester, 'media-gallery-event-page');

    // 3. A hired photographer adding photos.
    pickPhoto = ({bool camera = false}) async => PickedPhoto(photo(5), 'shot.jpg');
    final api = await show(EventScreen(slug: 'kasi-soul', initial: sampleEvent()),
        {'/api/v1/events/e1/gallery': gallery(canUpload: true, count: 3)}, 'crew');
    api.staffData['UPLOAD /api/v1/events/e1/gallery'] = gallery(canUpload: true, count: 4);
    await tester.ensureVisible(find.byKey(const Key('gallery-add')));
    await tester.drag(find.byType(ListView).first, const Offset(0, 160));
    await tester.pump();
    await tester.tap(find.byKey(const Key('gallery-add')));
    await settleImages(tester);
    await shoot(tester, 'media-gallery-upload');

    // 4. The organiser viewing a photo, with Remove.
    await show(EventScreen(slug: 'kasi-soul', initial: sampleEvent()),
        {'/api/v1/events/e1/gallery': gallery(canUpload: true, canRemove: true)}, 'organizer');
    await tester.ensureVisible(find.byKey(const Key('gallery-ph2')));
    await tester.drag(find.byType(ListView).first, const Offset(0, 200));
    await tester.pump();
    await tester.tap(find.byKey(const Key('gallery-ph2')), warnIfMissed: false);
    await settleImages(tester);
    await shoot(tester, 'media-gallery-organiser-remove');
  });
}

/// Lets MemoryImage decode for real inside the fake-async test zone.
Future<void> settleImages(WidgetTester t) async {
  for (var i = 0; i < 4; i++) {
    await t.runAsync(() => Future<void>.delayed(const Duration(milliseconds: 120)));
    await t.pump(const Duration(milliseconds: 100));
  }
}
