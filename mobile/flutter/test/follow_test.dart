import 'dart:io';

import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/logic/follow.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/screens/following_screen.dart';
import 'package:evtix_buyer/screens/profile_screen.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'capture_test.dart' show loadBrandFonts, shoot;
import 'support/fake_api.dart';

Map<String, Map<String, dynamic>> followSamples() => {
      '/api/v1/following': {
        'profiles': [
          {'kind': 'artist', 'id': 'a1', 'name': 'DJ Lwazi', 'slug': 'dj-lwazi'},
          {'kind': 'venue', 'id': 'v1', 'name': 'The Orbit', 'slug': 'the-orbit'},
          {'kind': 'organiser', 'id': 'o1', 'name': 'Kasi Nights', 'slug': 'kasi-nights'},
        ],
        'events': [
          {'id': 'e1', 'slug': 'amapiano-after-dark', 'title': 'Amapiano After Dark', 'startDateTime': '2026-11-14T20:00:00+02:00', 'venueName': 'The Orbit', 'city': 'Johannesburg'},
        ],
      },
      '/api/v1/profiles/artist/dj-lwazi': {
        'kind': 'artist', 'id': 'a1', 'slug': 'dj-lwazi', 'name': 'DJ Lwazi', 'city': 'Soweto', 'verified': true,
        'bio': 'Amapiano and deep house, Soweto to the world.', 'genres': ['Amapiano', 'Deep house'],
        'followerCount': 1204, 'following': false,
        'events': [
          {'id': 'e1', 'slug': 'amapiano-after-dark', 'title': 'Amapiano After Dark', 'startDateTime': '2026-11-14T20:00:00+02:00', 'venueName': 'The Orbit', 'city': 'Johannesburg'},
        ],
        'wall': [
          {'id': 'w1', 'source': 'youtube', 'watchUrl': 'https://www.youtube.com/watch?v=abc123', 'caption': 'Sound check for Saturday', 'event': {'slug': 'amapiano-after-dark', 'title': 'Amapiano After Dark'}},
          {'id': 'w2', 'source': 'upload', 'videoUrl': 'https://x.supabase.co/storage/v1/object/public/azantix-media/wall/artist/a1/w2.mp4', 'caption': 'See you there'},
        ],
      },
    };

final opened = <Uri>[];

Future<FakeApi> pump(WidgetTester tester, Widget child, {bool signedIn = true}) async {
  final api = FakeApi(staffData: followSamples());
  final session = Session(MemorySessionStore());
  if (signedIn) await session.adopt('t', UserProfile(id: 'u', phone: '0', name: 'Thandi', role: 'buyer'));
  await tester.pumpWidget(EvtixScope(
    api: api,
    session: session,
    readLocation: () async => null,
    openUrl: (u) async {
      opened.add(u);
      return true;
    },
    child: MaterialApp(theme: evtixTheme(Brightness.dark), debugShowCheckedModeBanner: false, home: RepaintBoundary(key: const Key('shot'), child: Scaffold(body: SafeArea(child: child)))),
  ));
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 100));
  return api;
}

void main() {
  test('labels, links and parsing', () {
    expect(followersLabel(1), '1 follower');
    expect(followersLabel(3), '3 followers');
    expect(profilePage('organiser', 'kasi nights'), endsWith('/organiser/kasi%20nights'));
    expect(kindLabel('venue'), 'Venue');
    final p = FollowProfile.fromJson(followSamples()['/api/v1/profiles/artist/dj-lwazi']!);
    expect(p.verified, isTrue);
    expect(p.wall.first.openUri.toString(), contains('youtube.com'));
    expect(p.wall.last.openUri.toString(), contains('azantix-media'));
    expect(const WallPost(id: 'x', source: 'upload', videoUrl: 'javascript:alert(1)').openUri, isNull);
    expect(const WallPost(id: 'x', source: 'youtube', watchUrl: 'http://insecure').openUri, isNull);
  });

  testWidgets('Following tab lists events and followed profiles', (tester) async {
    await pump(tester, const FollowingScreen());
    expect(find.text('Amapiano After Dark'), findsOneWidget);
    expect(find.text('DJ Lwazi'), findsOneWidget);
    expect(find.text('Venue'), findsOneWidget);
  });

  testWidgets('signed out sees a sign-in prompt, not an API call', (tester) async {
    final api = await pump(tester, const FollowingScreen(), signedIn: false);
    expect(find.text('Sign in'), findsOneWidget);
    expect(api.calls.where((c) => c.contains('/following')), isEmpty);
  });

  testWidgets('profile: follow, wall shows posts with report and share, no comments', (tester) async {
    tester.view.physicalSize = const Size(1170, 2532);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final api = await pump(tester, const ProfileScreen(kind: 'artist', slug: 'dj-lwazi'));
    expect(find.byKey(const Key('verified-badge')), findsOneWidget);
    expect(find.text('1204 followers'), findsOneWidget);
    await tester.tap(find.byKey(const Key('follow-toggle')));
    await tester.pump();
    expect(api.calls, contains('staff:POST:/api/v1/profiles/artist/a1/follow'));
    expect(find.text('Following'), findsOneWidget);
    expect(find.text('1205 followers'), findsOneWidget);

    await tester.scrollUntilVisible(find.byKey(const Key('report-w1')), 200);
    expect(find.text('Sound check for Saturday'), findsOneWidget);
    expect(find.textContaining('omment', findRichText: true), findsOneWidget); // only the "No comments" note
    await tester.tap(find.text('Sound check for Saturday'));
    expect(opened.last.host, 'www.youtube.com');
    await tester.tap(find.byKey(const Key('report-w1')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('report-reason')), 'Not this artist');
    await tester.tap(find.widgetWithText(FilledButton, 'Report'));
    await tester.pumpAndSettle();
    expect(api.calls, contains('staff:POST:/api/v1/wall/w1/report'));
  });

  testWidgets('capture following and profile at 390x844 dark', (tester) async {
    await loadBrandFonts();
    final iconFile = File('/workspace/evtix-tools/flutter/bin/cache/artifacts/material_fonts/MaterialIcons-Regular.otf');
    if (iconFile.existsSync()) {
      final bytes = iconFile.readAsBytesSync();
      await (FontLoader('MaterialIcons')..addFont(Future.value(ByteData.view(bytes.buffer)))).load();
    }
    tester.view.physicalSize = const Size(1170, 2532);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    EvtixColors.use(Brightness.dark);
    await pump(tester, FollowingScreen(key: UniqueKey()));
    await shoot(tester, 'follow-following-dark');
    await pump(tester, ProfileScreen(key: UniqueKey(), kind: 'artist', slug: 'dj-lwazi'));
    await shoot(tester, 'follow-profile-dark');
  });
}
