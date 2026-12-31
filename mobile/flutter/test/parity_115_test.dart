import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/app.dart';
import 'package:evtix_buyer/logic/maps.dart';
import 'package:evtix_buyer/logic/market.dart';
import 'package:evtix_buyer/logic/sectors.dart';
import 'package:evtix_buyer/screens/event_screen.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fake_api.dart';

void main() {
  group('5 sectors', () {
    test('labels, sub-categories and tailored actions match the website', () {
      expect(sectors.map((s) => s.slug).toList(), ['events', 'restaurants', 'services', 'shops', 'churches']);
      expect(sectors.map((s) => s.label).toList(),
          ['Events & Activities', 'Restaurants & Lounges', 'Services', 'Shops', 'Churches & Faith']);
      expect(sectors.map((s) => s.cta).toList(),
          ['Get tickets', 'Reserve a table', 'Request a quote', 'Browse & save', 'RSVP / Follow']);
      expect(sectorBySlug('shops')!.subcategories.map((x) => x.label).toList(),
          ['Fashion & Streetwear', 'Beauty & Hair', 'Food & Treats', 'Tech & Phones', 'Home & Decor', 'Event Supplies']);
      expect(sectorCreateOptions.map((o) => o.label).toList(),
          ['Event or RSVP', 'Restaurant or Lounge', 'Service', 'Shop', 'Church or Ministry']);
      expect(sectorCreateOptions.first.path, '/rsvp/new?sector=events');
      expect(sectorCreateOptions.last.path, '/rsvp/new?sector=churches');
    });

    test('existing listings slot into the right sector automatically', () {
      expect(placeEvent(category: 'tickets', subcategory: 'concerts-amapiano', title: 'Amapiano Live'),
          const SectorPlacement('events', 'concerts-live'));
      expect(placeEvent(category: 'tickets', subcategory: 'nightlife-rooftops', title: 'Rooftop'),
          const SectorPlacement('events', 'parties-nightlife'));
      expect(placeEvent(category: 'tickets', title: 'Thabo & Lerato Wedding Reception'),
          const SectorPlacement('events', 'weddings-private'));
      expect(placeEvent(category: 'activities', subcategory: 'outdoors-fitness', title: 'Saturday Hike'),
          const SectorPlacement('events', 'sports-fitness'));
      expect(placeEvent(category: 'activities', subcategory: 'social-family', title: 'Board Game Night'),
          const SectorPlacement('events', 'activities-hangouts'));
      expect(placeEvent(category: 'churches', subcategory: 'gospel-concerts', title: 'Gospel Praise Night').subCategory,
          'worship-nights');
      expect(placeEvent(category: 'churches', subcategory: 'sunday-worship', title: 'Sunday Service').sector, 'churches');

      expect(placeShop(category: 'services', subcategory: 'djs-live-bands', shopType: 'SERVICES', name: 'DJ Spin').subCategory,
          'events-media');
      expect(placeShop(category: 'catering', subcategory: 'decor', shopType: 'CATERING', name: 'Elegant Decor'),
          const SectorPlacement('services', 'catering-decor'));
      expect(placeShop(category: 'beauty', subcategory: 'barbers', shopType: 'SERVICES', name: 'Fresh Fades'),
          const SectorPlacement('services', 'beauty-hair'));
      expect(placeShop(category: 'food', subcategory: 'shisanyama-braai', shopType: 'FOOD_MENU', name: 'Kasi Shisanyama'),
          const SectorPlacement('restaurants', 'shisanyama'));
      expect(placeShop(category: 'food', shopType: 'FOOD_MENU', name: 'The Lounge Restaurant').sector, 'restaurants');
      expect(placeShop(category: 'food', subcategory: 'kota-street-food', shopType: 'FOOD_MENU', name: 'Kota Kings'),
          const SectorPlacement('shops', 'food-treats'));
      expect(placeShop(category: 'fashion', shopType: 'PRODUCTS', name: 'Street Drip'),
          const SectorPlacement('shops', 'fashion-streetwear'));
      expect(
        placeShop(category: 'food', shopType: 'FOOD_MENU', name: 'Kota Kings', storedSector: 'restaurants', storedSubCategory: 'fast-casual'),
        const SectorPlacement('restaurants', 'fast-casual'),
      );
      expect(sectorPillLabel(const SectorPlacement('restaurants', 'shisanyama')), 'Restaurants · Shisanyama');
      expect(sectorForLegacyCategory('catering'), 'services');
    });

    test('market listings carry their sector, and sector filters narrow them', () {
      final gig = eventToMarketListing(const EvtixEvent(id: 'g', slug: 'g', title: 'Amapiano After Dark'));
      final church = eventToMarketListing(const EvtixEvent(id: 'c', slug: 'c', title: 'Sunday Service', category: 'religious'));
      final kota = shopToMarketListing({'id': 's', 'slug': 'kota', 'name': 'Kota Kings', 'shopType': 'FOOD_MENU'});
      expect(gig.sector, 'events');
      expect(church.sector, 'churches');
      expect(kota.sector, 'shops');
      final all = [gig, church, kota];
      expect(filterMarketBySector(all, sector: 'churches').map((l) => l.id), ['event-c']);
      expect(filterMarketBySector(all, sector: 'shops', subCategory: 'food-treats').map((l) => l.id), ['shop-s']);
      expect(filterMarketBySector(all, sector: 'shops', subCategory: 'tech-phones'), isEmpty);
      expect(filterMarketBySector(all).length, 3);
    });
  });

  group('Google Maps directions', () {
    test('prefers the GPS pin, then a safe Maps link, then a venue + city search', () {
      expect(buildDirectionsUrl(latitude: -25.7, longitude: 28.2),
          'https://www.google.com/maps/dir/?api=1&destination=-25.7,28.2');
      expect(buildDirectionsUrl(latitude: '-25.7', longitude: '28.2', mapsUrl: 'https://maps.app.goo.gl/abc'),
          'https://www.google.com/maps/dir/?api=1&destination=-25.7,28.2');
      expect(buildDirectionsUrl(mapsUrl: 'https://maps.app.goo.gl/abc', venue: 'Loftus'), 'https://maps.app.goo.gl/abc');
      expect(buildDirectionsUrl(mapsUrl: 'javascript:alert(1)', venue: 'Loftus', city: 'Pretoria'),
          'https://www.google.com/maps/search/?api=1&query=Loftus%2C%20Pretoria');
      expect(buildDirectionsUrl(city: 'Pretoria'), 'https://www.google.com/maps/search/?api=1&query=Pretoria');
      expect(buildDirectionsUrl(), isNull);
      expect(buildDirectionsUrl(latitude: 120, longitude: 28.2), isNull);
      for (final bad in ['http://maps.google.com/?q=1,2', 'https://www.google.com/search?q=x', 'https://maps.google.com.evil.com/']) {
        expect(sanitizeGoogleMapsUrl(bad), isNull, reason: bad);
      }
      expect(sanitizeGoogleMapsUrl('https://www.google.com/maps/place/X'), 'https://www.google.com/maps/place/X');
    });
  });

  group('rating badges', () {
    test('only show once there is at least one rating', () {
      expect(ratingBadgeLabel(4.75, 12), '★ 4.8 (12)');
      expect(ratingBadgeLabel(0, 0), isNull);
      expect(ratingBadgeLabel(null, 3), isNull);
    });

    test('event JSON carries rating and Maps link fields', () {
      final e = EvtixEvent.fromJson({
        'id': 'e1',
        'slug': 'e1',
        'title': 'Gig',
        'averageRating': 4.5,
        'ratingCount': 4,
        'mapsUrl': 'https://maps.app.goo.gl/xyz',
        'lat': -25.75,
        'lng': 28.23,
      });
      expect(e.averageRating, 4.5);
      expect(e.ratingCount, 4);
      expect(e.mapsUrl, 'https://maps.app.goo.gl/xyz');
      expect(e.copyWith(interestedCount: 2).ratingCount, 4);
      final l = eventToMarketListing(e);
      expect(l.ratingAvg, 4.5);
      expect(l.ratingCount, 4);
    });
  });

  testWidgets('event page shows Get directions to Google Maps, rating badge and RSVP entry', (tester) async {
    tester.view.physicalSize = const Size(420, 2400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final opened = <String>[];
    final event = EvtixEvent.fromJson({
      'id': 'e1',
      'slug': 'gig',
      'title': 'Amapiano After Dark',
      'venueName': 'Loftus Versfeld',
      'city': 'Pretoria',
      'lat': -25.7533,
      'lng': 28.2229,
      'averageRating': 4.8,
      'ratingCount': 12,
    });
    final api = FakeApi(catalog: [event]);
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
    final ctx = tester.element(find.byType(Navigator).first);
    Navigator.of(ctx).push(MaterialPageRoute<void>(builder: (_) => const EventScreen(slug: 'gig')));
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('event-rating')), findsOneWidget);
    expect(find.text('★ 4.8 (12)'), findsOneWidget);
    expect(find.byKey(const Key('get-directions')), findsOneWidget);
    await tester.tap(find.byKey(const Key('get-directions')));
    await tester.pumpAndSettle();
    expect(opened.last, 'https://www.google.com/maps/dir/?api=1&destination=-25.7533,28.2229');

    await tester.scrollUntilVisible(find.byKey(const Key('event-rsvp-tables')), 200);
    await tester.tap(find.byKey(const Key('event-rsvp-tables')));
    await tester.pumpAndSettle();
    expect(opened.last, 'https://www.azantix.co.za/rsvp');
  });

  testWidgets('shop tile opens the in-app storefront with rating, sector action and directions', (tester) async {
    tester.view.physicalSize = const Size(420, 1800);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    final opened = <String>[];
    final api = FakeApi(catalog: const [])
      ..shops = [
        {
          'id': 's1',
          'slug': 'kasi-shisanyama',
          'name': 'Kasi Shisanyama',
          'shopType': 'FOOD_MENU',
          'city': 'Soweto',
          'active': true,
          'ratingAvg': 4.6,
          'ratingCount': 9,
          'latitude': -26.25,
          'longitude': 27.85,
        },
        {'id': 's2', 'slug': 'unrated', 'name': 'New Shop', 'shopType': 'PRODUCTS', 'city': 'Pretoria', 'active': true, 'ratingAvg': 0, 'ratingCount': 0},
      ];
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

    expect(find.byKey(const Key('market-rating-shop-s1')), findsOneWidget);
    expect(find.text('★ 4.6 (9)'), findsOneWidget);
    expect(find.byKey(const Key('market-rating-shop-s2')), findsNothing);
    expect(find.textContaining('0.0 (0)'), findsNothing);
    expect(find.text('Reserve a table'), findsOneWidget);

    await tester.tap(find.byKey(const Key('market-tile-shop-s1')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('storefront-screen')), findsOneWidget);
    expect(find.text('Restaurants · Shisanyama'), findsWidgets);
    await tester.tap(find.byKey(const Key('get-directions')));
    await tester.pumpAndSettle();
    expect(opened.last, 'https://www.google.com/maps/dir/?api=1&destination=-26.25,27.85');
    await tester.tap(find.byKey(const Key('storefront-cta')));
    await tester.pumpAndSettle();
    expect(opened.last, 'https://www.azantix.co.za/shops/kasi-shisanyama');
  });
}
