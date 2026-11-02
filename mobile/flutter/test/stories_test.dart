import 'package:evtix_buyer/logic/stories.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/screens/stories_screen.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fake_api.dart';

const _post = {
  'id': 'p1',
  'slug': 'amapiano-summer-guide',
  'title': 'Your Amapiano summer guide',
  'excerpt': 'The shows worth booking before December.',
  'body': '## Start in Soweto\nThe **Orbit** is the place.\n\n- Bring cash for the taxi\n- Arrive early\n\n> Sharp sharp!\n\n<script>alert(1)</script>',
  'coverUrl': 'javascript:alert(1)',
  'tags': ['amapiano', 'guides'],
  'publishedAt': '2026-11-01T22:30:00Z',
  'authorName': 'Thandi',
  'event': {'slug': 'amapiano-after-dark', 'title': 'Amapiano After Dark', 'venueName': 'The Orbit', 'startsAt': '2026-11-14T18:00:00Z'},
  'artist': {'slug': 'dj-lwazi', 'name': 'DJ Lwazi', 'verified': true},
};

final opened = <Uri>[];

Future<FakeApi> pump(WidgetTester tester, Widget child) async {
  final api = FakeApi(staffData: {
    '/api/v1/blog': {'posts': [_post], 'hasMore': false},
    '/api/v1/blog/posts/amapiano-summer-guide': _post,
  });
  await tester.pumpWidget(EvtixScope(
    api: api,
    session: Session(MemorySessionStore()),
    readLocation: () async => null,
    openUrl: (u) async {
      opened.add(u);
      return true;
    },
    child: MaterialApp(theme: evtixTheme(Brightness.dark), home: child),
  ));
  await tester.pumpAndSettle();
  return api;
}

void main() {
  test('parses a story and drops unsafe covers', () {
    final s = Story.fromJson(_post);
    expect(s.title, 'Your Amapiano summer guide');
    expect(s.safeCover, '');
    expect(s.event!.slug, 'amapiano-after-dark');
    expect(s.artist!.verified, isTrue);
  });

  test('dates read in South African time', () {
    expect(storyDate('2026-11-01T22:30:00Z'), '2 November 2026');
    expect(storyDate('nonsense'), '');
  });

  test('markdown becomes plain blocks', () {
    final b = storyBlocks(_post['body']! as String);
    expect(b.map((x) => x.kind).toList(), ['h', 'p', 'li', 'li', 'quote', 'p']);
    expect(b[1].text, 'The Orbit is the place.');
    expect(storyBlocks('[Tickets](https://azantix.co.za) now').single.text, 'Tickets now');
  });

  test('share text links to the website', () {
    expect(storyShareText('Hi', 'a b'), contains('/blog/a%20b'));
  });

  testWidgets('list shows stories and opens the reader', (tester) async {
    final api = await pump(tester, const StoriesScreen());
    expect(api.calls, contains('staff:GET:/api/v1/blog'));
    expect(find.text('Your Amapiano summer guide'), findsOneWidget);
    await tester.tap(find.text('Your Amapiano summer guide'));
    await tester.pumpAndSettle();
    expect(find.text('Start in Soweto'), findsOneWidget);
    expect(find.text('Thandi · 2 November 2026'), findsOneWidget);
    expect(find.byKey(const Key('story-event')), findsOneWidget);
  });

  testWidgets('reader shares on WhatsApp', (tester) async {
    await pump(tester, const StoryScreen(slug: 'amapiano-summer-guide'));
    await tester.scrollUntilVisible(find.byKey(const Key('story-artist')), 200);
    expect(find.text('DJ Lwazi ✓'), findsOneWidget);
    await tester.tap(find.byKey(const Key('story-share')));
    await tester.pump();
    expect(opened.last.host, 'wa.me');
  });
}
