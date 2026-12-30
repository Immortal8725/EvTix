import 'package:evtix_buyer/app.dart';
import 'package:evtix_buyer/logic/home_parity.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'support/fake_api.dart';
import 'package:evtix_buyer/api/models.dart';

EvtixEvent ev(String id, String title, {String category = '', String city = 'Pretoria', String repeat = 'none', String listingType = '', double? price = 150}) =>
    EvtixEvent(
      id: id,
      slug: id,
      title: title,
      category: category,
      city: city,
      repeatRule: repeat,
      listingType: listingType,
      ticketTypes: price == null ? const [] : [TicketType(id: 't$id', name: 'GA', price: price, quantityAvailable: 10, maxPerOrder: 4)],
    );

void main() {
  setUp(() => SharedPreferences.setMockInitialValues({}));

  group('Stories helpers', () {
    final feed = {
      'stories': [
        {
          'id': 's1',
          'userId': 'u1',
          'imageUrl': 'https://cdn.example/1.jpg',
          'caption': 'Tonight!',
          'handle': 'thabo',
          'displayName': 'Thabo M',
          'isRecurring': false,
          'recurrenceRule': 'NONE',
          'expiresAt': '2026-12-27T05:00:00Z',
          'createdAt': '2026-12-26T05:00:00Z',
        },
        {
          'id': 's2',
          'userId': 'u2',
          'caption': 'Sunday worship',
          'handle': '',
          'displayName': 'Grace Chapel',
          'isRecurring': true,
          'recurrenceRule': 'WEEKLY',
          'recurrenceDays': 'SUN',
          'createdAt': '2026-12-20T05:00:00Z',
        },
        {
          'id': 's0',
          'userId': 'u1',
          'caption': 'Earlier',
          'handle': 'thabo',
          'displayName': 'Thabo M',
          'isRecurring': false,
          'recurrenceRule': 'NONE',
          'createdAt': '2026-12-26T01:00:00Z',
        },
      ],
    };

    test('parses the /api/v1/stories feed and groups by author, oldest first', () {
      final stories = parseHomeStories(feed);
      expect(stories, hasLength(3));
      final groups = groupStoriesByAuthor(stories);
      expect(groups.map((g) => g.userId), ['u1', 'u2']);
      expect(groups.first.stories.map((s) => s.id), ['s0', 's1']);
      expect(groups.first.first.authorLabel, '@thabo');
      expect(groups.last.first.authorLabel, 'Grace Chapel');
      expect(groups.last.isRecurring, isTrue);
      expect(parseHomeStories({}), isEmpty);
    });

    test('shows expiry for 24h stories and a recurring badge for Tier 3 stories', () {
      final stories = parseHomeStories(feed);
      final now = DateTime.utc(2026, 12, 26, 23, 30);
      expect(storyBadge(stories[0], now: now), 'Expires in 5h');
      expect(storyBadge(stories[1], now: now), 'Repeats every Sun');
      expect(recurrenceLabel('DAILY', ''), 'Repeats daily');
      expect(recurrenceLabel('WEEKLY', 'MON,WED,FRI'), 'Repeats every Mon, Wed & Fri');
      expect(recurrenceLabel('WEEKLY', ''), 'Repeats weekly');
      expect(storyAge('2026-12-26T20:30:00Z', now: now), '3h');
      expect(storyAge('2026-12-26T23:15:00Z', now: now), '15m');
    });
  });

  group('Unified feed helpers', () {
    test('never prints the handle twice and words comment links like the website', () {
      expect(postAuthorLines('@member_10deb5', 'member_10deb5'), (primary: '@member_10deb5', showHandle: false, handle: 'member_10deb5'));
      expect(postAuthorLines('', 'zan'), (primary: '@zan', showHandle: false, handle: 'zan'));
      expect(postAuthorLines('Zan Eli', 'zan_eli'), (primary: 'Zan Eli', showHandle: true, handle: 'zan_eli'));
      expect(commentLinkLabel(0), 'Add a comment');
      expect(commentLinkLabel(1), 'View 1 comment');
      expect(commentLinkLabel(4), 'View all 4 comments');
    });

    test('parses posts and mixes them into events, one post then two events', () {
      final posts = parseFeedPosts({
        'posts': [
          {'id': 'p1', 'authorHandle': 'zan', 'authorName': 'zan dile', 'caption': 'Hi', 'totalReactions': 2, 'commentCount': 1},
          {'id': 'p2', 'authorHandle': 'lerato', 'videoUrl': 'https://cdn.example/v.mp4'},
        ],
      });
      expect(posts.map((p) => p.id), ['p1', 'p2']);
      expect(posts.first.likeCount, 2);
      final mixed = mixHomeFeed(5, posts);
      expect(mixed.map((i) => i.isPost ? i.post!.id : 'e${i.eventIndex}'), ['p1', 'e0', 'e1', 'p2', 'e2', 'e3', 'e4']);
      expect(mixHomeFeed(2, const []).map((i) => i.eventIndex), [0, 1]);
      expect(mixHomeFeed(0, posts).every((i) => i.isPost), isTrue);
    });

    test('reads event engagement counts', () {
      final e = parseEngagements({
        'events': [
          {'eventId': 'e1', 'likeCount': 3, 'saveCount': 1, 'commentCount': 2, 'liked': true, 'saved': false},
        ],
      });
      expect(e['e1']!.likeCount, 3);
      expect(e['e1']!.liked, isTrue);
    });
  });

  group('Services & Shops separation', () {
    test('tells Services profiles from Shops and links the separated pages', () {
      expect(isServiceProfile({'shopType': 'SERVICES'}), isTrue);
      expect(isServiceProfile({'shopType': 'services'}), isTrue);
      expect(isServiceProfile({'shopType': 'FOOD_MENU'}), isFalse);
      expect(marketSellOptions.map((o) => o.label).take(2), ['Offer a service', 'Sell from a shop']);
      expect(marketSellOptions[0].path, '/services/manage');
      expect(marketSellOptions[1].path, '/shops/manage');
      final labels = menuDrawerLinks.map((l) => l.label).toList();
      expect(labels, containsAll(['My Services', 'My Shop']));
      expect(menuDrawerLinks.firstWhere((l) => l.label == 'My Services').path, '/services/manage');
      expect(menuDrawerLinks.firstWhere((l) => l.label == 'My Shop').path, '/shops/manage');
      expect(siteUrl('/services'), 'https://www.azantix.co.za/services');
    });
  });

  testWidgets('Home shows the Stories strip, opens the viewer, and uses unified feed cards', (tester) async {
    tester.view.physicalSize = const Size(420, 2400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final api = FakeApi(catalog: [ev('gig', 'Amapiano After Dark', price: 380)])
      ..staffData = {
        '/api/v1/stories': {
          'stories': [
            {
              'id': 's1',
              'userId': 'u1',
              'caption': 'Doors open at 8',
              'handle': 'thabo',
              'displayName': 'Thabo M',
              'isRecurring': true,
              'recurrenceRule': 'DAILY',
              'createdAt': '2026-12-26T05:00:00Z',
            },
          ],
        },
        '/api/v1/posts/feed': {
          'posts': [
            {'id': 'p1', 'authorHandle': 'member_10deb5', 'authorName': '@member_10deb5', 'caption': 'Awesome day', 'commentCount': 2},
          ],
        },
      };
    await tester.pumpWidget(EvtixApp(api: api, session: Session(MemorySessionStore()), readLocation: () async => null, openUrl: (_) async => true));
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('home-stories-strip')), findsOneWidget);
    await tester.tap(find.byKey(const Key('home-story-u1')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('story-viewer')), findsOneWidget);
    expect(find.text('@thabo'), findsOneWidget);
    expect(find.text('Repeats daily'), findsOneWidget);
    expect(find.text('Doors open at 8'), findsOneWidget);
    await tester.tap(find.byKey(const Key('story-viewer-close')));
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('post-author-p1')), findsOneWidget);
    expect(find.text('@member_10deb5'), findsOneWidget);
    for (final action in ['like', 'comment', 'repost', 'send', 'save']) {
      expect(find.byKey(Key('post-p1-$action')), findsOneWidget);
    }
    final eventCard = find.byWidgetPredicate((w) => w.key is ValueKey<String> && (w.key! as ValueKey<String>).value.startsWith('feed-event-'));
    expect(eventCard, findsOneWidget);
    for (final action in ['like', 'comment', 'repost', 'send', 'save']) {
      expect(find.byTooltip(action == 'send' ? 'Send to' : action[0].toUpperCase() + action.substring(1)), findsNWidgets(2));
    }
    expect(find.text('View all 2 comments'), findsOneWidget);
  });

  testWidgets('Market Sell sheet and Menu drawer separate Services from Shops', (tester) async {
    final opened = <String>[];
    final api = FakeApi(catalog: [ev('gig', 'Amapiano After Dark', price: 380)]);
    await tester.pumpWidget(EvtixApp(
      api: api,
      session: Session(MemorySessionStore()),
      readLocation: () async => null,
      openUrl: (u) async {
        opened.add(u.toString());
        return true;
      },
    ));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Market'));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('market-sell')));
    await tester.pumpAndSettle();
    for (final sector in ['events', 'restaurants', 'services', 'shops', 'churches']) {
      expect(find.byKey(Key('market-sector-$sector')), findsOneWidget);
    }
    expect(find.text('Event or RSVP'), findsOneWidget);
    expect(find.text('Church or Ministry'), findsOneWidget);
    // Older options are folded under "More ways to list".
    expect(find.text('Offer a service'), findsNothing);
    await tester.ensureVisible(find.byKey(const Key('market-more-ways')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('market-more-ways')));
    await tester.pumpAndSettle();
    expect(find.text('Offer a service'), findsOneWidget);
    expect(find.text('Sell from a shop'), findsOneWidget);
    expect(find.byKey(const Key('market-sell-rsvp')), findsOneWidget);
    await tester.ensureVisible(find.byKey(const Key('market-sell-service')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('market-sell-service')));
    await tester.pumpAndSettle();
    expect(opened.last, 'https://www.azantix.co.za/services/manage');

    await tester.tap(find.byKey(const Key('market-shops')));
    await tester.pumpAndSettle();
    expect(opened.last, 'https://www.azantix.co.za/shops');

    await tester.tap(find.byTooltip('Open navigation menu'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('menu-drawer')), findsOneWidget);
    expect(find.byKey(const Key('menu-my-services')), findsOneWidget);
    expect(find.byKey(const Key('menu-my-shop')), findsOneWidget);
    await tester.tap(find.byKey(const Key('menu-my-shop')));
    await tester.pumpAndSettle();
    expect(opened.last, 'https://www.azantix.co.za/shops/manage');
  });
}
