import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/app.dart';
import 'package:evtix_buyer/logic/market.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fake_api.dart';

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
  test('dark palette is Obsidian, Charcoal, Cream, Rich Gold and Deep Emerald', () {
    const d = EvtixPalette.dark;
    expect(d.bg, const Color(0xFF121212));
    expect(d.card, const Color(0xFF1E1E1E));
    expect(d.paper, const Color(0xFFF5F2EB));
    expect(d.paperMuted, const Color(0xFFA3A098));
    expect(d.gold, const Color(0xFFC5A880));
    EvtixColors.use(Brightness.dark);
    expect(EvtixColors.goldFill, const Color(0xFF059669));
    expect(EvtixColors.ink, const Color(0xFF121212));
    final theme = evtixTheme(Brightness.dark);
    expect(theme.navigationBarTheme.backgroundColor, const Color(0xFF1E1E1E));
    // Light mode keeps its original near-black-on-grey look.
    EvtixColors.use(Brightness.light);
    expect(EvtixColors.bg, const Color(0xFFECEEEB));
    expect(EvtixColors.goldFill, const Color(0xFF1F261D));
    EvtixColors.use(Brightness.dark);
  });

  test('events classify into Tickets, Churches and Activities like the web Market', () {
    expect(classifyEvent(const MarketEventInput(title: 'Amapiano After Dark')).category, 'tickets');
    expect(classifyEvent(const MarketEventInput(title: 'Sunday Service', category: 'religious')).category, 'churches');
    expect(classifyEvent(const MarketEventInput(title: 'Gospel Praise Night')).category, 'churches');
    expect(classifyEvent(const MarketEventInput(title: 'Sunday Worship', repeatRule: 'weekly')).category, 'churches');
    expect(classifyEvent(const MarketEventInput(title: 'Parkrun Social', repeatRule: 'weekly')).category, 'activities');
    expect(classifyEvent(const MarketEventInput(title: 'Pottery evening', listingType: 'drop_in')).category, 'activities');
    expect(classifyEvent(const MarketEventInput(title: 'Sunrise Yoga in the Park')).category, 'activities');
    // "club" alone does not pull a club night out of Tickets.
    expect(classifyEvent(const MarketEventInput(title: 'Club Night', category: 'nightlife')).category, 'tickets');
    expect(marketCategories.map((c) => c.shortLabel).toList(),
        ['Tickets', 'Churches', 'Activities', 'Food', 'Catering', 'Beauty', 'Services', 'Fashion', 'Goods']);
  });

  test('shops classify by type and keywords', () {
    expect(classifyShop({'name': 'Kota kings', 'shopType': 'FOOD_MENU'}).category, 'food');
    expect(classifyShop({'name': 'Fade Kings Barbers', 'shopType': 'SERVICES'}).category, 'beauty');
    expect(classifyShop({'name': 'Event Catering Co', 'shopType': 'CATERING'}).category, 'catering');
  });

  test('price-first captions and city filter', () {
    final paid = eventToMarketListing(ev('1', 'Gig', price: 380));
    expect(marketPriceLabel(paid), 'R 380');
    expect(marketPriceLabel(eventToMarketListing(ev('2', 'Free gig', price: 0))), 'Free');
    expect(marketPriceLabel(eventToMarketListing(ev('3', 'External', price: null))), 'Tickets');
    final shop = shopToMarketListing({'id': 's', 'slug': 'kota', 'name': 'Kota', 'minPriceCents': 4500, 'shopType': 'FOOD_MENU'});
    expect(marketPriceLabel(shop), 'From R 45');
    expect(marketPriceLabel(shopToMarketListing({'id': 's2', 'slug': 'x', 'name': 'X'})), 'View');

    final all = [
      eventToMarketListing(ev('a', 'External', price: null)),
      eventToMarketListing(ev('b', 'Gospel Night', city: 'Cape Town')),
      eventToMarketListing(ev('c', 'Jazz', city: 'Durban')),
    ];
    expect(filterMarket(all).map((l) => l.slug).toList(), ['b', 'c', 'a']);
    expect(filterMarket(all, city: 'Cape Town').map((l) => l.slug).toList(), ['b']);
    expect(filterMarket(all, category: 'churches').map((l) => l.slug).toList(), ['b']);
  });

  testWidgets('Market tab shows 5 sector pills, sub-category pills, city filter and a 2-column grid', (tester) async {
    tester.view.physicalSize = const Size(1500, 1400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final api = FakeApi(catalog: [
      ev('gig', 'Amapiano After Dark', price: 380),
      ev('church', 'Grace Gospel Praise Night', price: 100),
      ev('yoga', 'Sunrise Yoga', repeat: 'weekly', price: 0),
    ])
      ..shops = [
        {'id': 's1', 'slug': 'kota-kings', 'name': 'Kota kings', 'shopType': 'FOOD_MENU', 'city': 'Makhado', 'active': true},
      ];
    final session = Session(MemorySessionStore());
    await tester.pumpWidget(EvtixApp(api: api, session: session, readLocation: () async => null, openUrl: (_) async => true));
    await tester.pumpAndSettle();

    expect(find.text('Market'), findsOneWidget);
    await tester.tap(find.text('Market'));
    await tester.pumpAndSettle();

    final sectorScroll = find.descendant(of: find.byKey(const Key('market-sectors')), matching: find.byType(Scrollable));
    for (final slug in ['all', 'events', 'restaurants', 'services', 'shops', 'churches']) {
      final pill = find.byKey(Key('market-sector-pill-$slug'));
      await tester.scrollUntilVisible(pill, 80, scrollable: sectorScroll);
      expect(pill, findsOneWidget);
    }
    expect(find.byKey(const Key('market-subcategories')), findsNothing);
    for (final city in ['All SA', 'Pretoria', 'Johannesburg', 'Cape Town', 'Durban']) {
      final chip = find.byKey(Key('market-city-${city.replaceAll(' ', '-')}'));
      await tester.scrollUntilVisible(chip, 80, scrollable: find.descendant(of: find.byKey(const Key('market-cities')), matching: find.byType(Scrollable)));
      expect(chip, findsOneWidget);
    }
    await tester.drag(find.byKey(const Key('market-cities')), const Offset(400, 0));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('market-tile-event-gig')), findsOneWidget);
    expect(find.textContaining('R 380 · Amapiano After Dark'), findsOneWidget);

    Future<void> tapSector(String slug) async {
      // Scroll the Market page back to the top so the sector pills are on screen.
      await tester.drag(find.byKey(const Key('market-scroll')), const Offset(0, 800));
      await tester.pumpAndSettle();
      final pill = find.byKey(Key('market-sector-pill-$slug'));
      await tester.tap(pill);
      await tester.pumpAndSettle();
    }

    await tapSector('churches');
    expect(find.byKey(const Key('market-subcategories')), findsOneWidget);
    expect(find.byKey(const Key('market-tile-event-church')), findsOneWidget);
    expect(find.byKey(const Key('market-tile-event-gig')), findsNothing);

    await tapSector('events');
    expect(find.byKey(const Key('market-tile-event-gig')), findsOneWidget);
    expect(find.byKey(const Key('market-tile-event-yoga')), findsOneWidget);
    expect(find.textContaining('Free · Sunrise Yoga'), findsOneWidget);
    final subScroll = find.descendant(of: find.byKey(const Key('market-subcategories')), matching: find.byType(Scrollable));
    await tester.scrollUntilVisible(find.byKey(const Key('market-sub-sports-fitness')), 80, scrollable: subScroll);
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('market-sub-sports-fitness')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('market-tile-event-yoga')), findsOneWidget);
    expect(find.byKey(const Key('market-tile-event-gig')), findsNothing);

    await tapSector('shops');
    expect(find.byKey(const Key('market-tile-shop-s1')), findsOneWidget);

    await tapSector('all');
    expect(find.byKey(const Key('market-subcategories')), findsNothing);
    await tester.scrollUntilVisible(find.byKey(const Key('market-city-Durban')), 80, scrollable: find.descendant(of: find.byKey(const Key('market-cities')), matching: find.byType(Scrollable)));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('market-city-Durban')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('market-empty')), findsOneWidget);
  });
}
