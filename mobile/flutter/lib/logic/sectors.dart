// Azantix 5-sector taxonomy for the Flutter app: Events & Activities, Restaurants & Lounges,
// Services, Shops, Churches & Faith. Mirrors web/src/lib/sectors.ts (web PR #159). Keep them in step.
library;

import 'market.dart';

class SectorSubcategory {
  const SectorSubcategory(this.slug, this.label);
  final String slug;
  final String label;
}

class Sector {
  const Sector(this.slug, this.label, this.shortLabel, this.icon, this.cta, this.subcategories);
  final String slug;
  final String label;

  /// Short label for pills and card tags.
  final String shortLabel;
  final String icon;

  /// The one tailored action shown on cards in this sector.
  final String cta;
  final List<SectorSubcategory> subcategories;
}

const sectors = <Sector>[
  Sector('events', 'Events & Activities', 'Events', 'calendar', 'Get tickets', [
    SectorSubcategory('concerts-live', 'Concerts & Live'),
    SectorSubcategory('parties-nightlife', 'Parties & Nightlife'),
    SectorSubcategory('weddings-private', 'Weddings & Private'),
    SectorSubcategory('activities-hangouts', 'Activities & Hangouts'),
    SectorSubcategory('sports-fitness', 'Sports & Fitness'),
  ]),
  Sector('restaurants', 'Restaurants & Lounges', 'Restaurants', 'utensils', 'Reserve a table', [
    SectorSubcategory('fine-dining', 'Fine Dining'),
    SectorSubcategory('lounges-bars', 'Lounges & Bars'),
    SectorSubcategory('shisanyama', 'Shisanyama'),
    SectorSubcategory('cafes-bakeries', 'Cafés & Bakeries'),
    SectorSubcategory('fast-casual', 'Fast Casual'),
  ]),
  Sector('services', 'Services', 'Services', 'scissors', 'Request a quote', [
    SectorSubcategory('events-media', 'Events & Media'),
    SectorSubcategory('catering-decor', 'Catering & Decor'),
    SectorSubcategory('beauty-hair', 'Beauty & Hair'),
    SectorSubcategory('home-everyday', 'Home & Everyday'),
    SectorSubcategory('transport-logistics', 'Transport & Logistics'),
  ]),
  Sector('shops', 'Shops', 'Shops', 'store', 'Browse & save', [
    SectorSubcategory('fashion-streetwear', 'Fashion & Streetwear'),
    SectorSubcategory('beauty-hair', 'Beauty & Hair'),
    SectorSubcategory('food-treats', 'Food & Treats'),
    SectorSubcategory('tech-phones', 'Tech & Phones'),
    SectorSubcategory('home-decor', 'Home & Decor'),
    SectorSubcategory('event-supplies', 'Event Supplies'),
  ]),
  Sector('churches', 'Churches & Faith', 'Churches', 'church', 'RSVP / Follow', [
    SectorSubcategory('sunday-services', 'Sunday Services'),
    SectorSubcategory('worship-nights', 'Worship Nights'),
    SectorSubcategory('conferences-crusades', 'Conferences & Crusades'),
    SectorSubcategory('youth-young-adults', 'Youth & Young Adults'),
    SectorSubcategory('community-outreach', 'Community Outreach'),
  ]),
];

bool isSector(String? value) => sectors.any((s) => s.slug == value);

Sector? sectorBySlug(String? slug) {
  for (final s in sectors) {
    if (s.slug == slug) return s;
  }
  return null;
}

SectorSubcategory? sectorSubcategory(String? sector, String? sub) {
  final s = sectorBySlug(sector);
  if (s == null || sub == null || sub.isEmpty) return null;
  for (final x in s.subcategories) {
    if (x.slug == sub) return x;
  }
  return null;
}

class SectorPlacement {
  const SectorPlacement(this.sector, this.subCategory);
  final String sector;
  final String? subCategory;

  @override
  bool operator ==(Object other) =>
      other is SectorPlacement && other.sector == sector && other.subCategory == subCategory;

  @override
  int get hashCode => Object.hash(sector, subCategory);

  @override
  String toString() => 'SectorPlacement($sector, $subCategory)';
}

String _norm(Object? v) => v is String ? v.toLowerCase().replaceAll(RegExp(r'\s+'), ' ').trim() : '';

bool _hasWord(String text, List<String> words) => words.any((w) => hasKeyword(text, w));

const _weddingWords = ['wedding', 'bridal', 'lobola', 'lobola celebration', 'umembeso', 'engagement party', 'anniversary', 'baby shower', 'private party', 'birthday'];
const _sportWords = ['sport', 'sports', 'rugby', 'soccer', 'football', 'marathon', 'fitness', 'gym', 'yoga', 'bootcamp', 'pilates', 'padel', 'cycling', 'run club', 'running', 'hike', 'hiking', 'trail', 'parkrun', 'tournament', 'netball', 'cricket'];
const _partyWords = ['party', 'nightlife', 'club', 'rooftop', 'groove', 'day party', 'vip', 'amapiano night'];
const _restaurantWords = ['restaurant', 'lounge', 'bistro', 'fine dining', 'dining', 'café', 'cafe', 'coffee', 'bakery', 'bar ', ' bar', 'grill', 'steakhouse', 'eatery', 'diner', 'shisanyama', 'chisa nyama', 'reservations', 'reserve a table'];
const _transportWords = ['transport', 'shuttle', 'logistics', 'courier', 'delivery service', 'chauffeur', 'taxi'];
const _eventSupplyWords = ['event supplies', 'party supplies', 'party hire', 'decor hire', 'balloon', 'tableware'];
const _homeDecorWords = ['home decor', 'home décor', 'decor', 'décor', 'furniture', 'interior', 'cushion'];

/// Places an event (or fan resale ticket) in a sector and sub-category from its Market classification.
SectorPlacement placeEvent({
  required String category,
  String? subcategory,
  String? title,
  String? searchText,
  String? storedSector,
  String? storedSubCategory,
}) {
  if (isSector(storedSector)) {
    final sub = sectorSubcategory(storedSector, storedSubCategory);
    return SectorPlacement(storedSector!, sub?.slug);
  }
  final text = [title, searchText].map(_norm).join(' ');
  final sub = subcategory ?? '';
  if (category == 'churches') {
    var s = 'sunday-services';
    if (sub == 'gospel-concerts' || _hasWord(text, ['worship night', 'gospel', 'praise'])) s = 'worship-nights';
    if (sub == 'conferences-revivals' || _hasWord(text, ['conference', 'crusade', 'revival'])) s = 'conferences-crusades';
    if (_hasWord(text, ['youth', 'young adult', 'young adults', 'students'])) {
      s = 'youth-young-adults';
    } else if (_hasWord(text, ['outreach', 'charity', 'community'])) {
      s = 'community-outreach';
    }
    if (sub == 'sunday-worship' && s == 'sunday-services') s = 'sunday-services';
    return SectorPlacement('churches', s);
  }
  if (_hasWord(text, _weddingWords)) return const SectorPlacement('events', 'weddings-private');
  if (category == 'activities') {
    if (sub == 'outdoors-fitness' || _hasWord(text, _sportWords)) return const SectorPlacement('events', 'sports-fitness');
    return const SectorPlacement('events', 'activities-hangouts');
  }
  if (sub == 'sport-campus' || _hasWord(text, _sportWords)) return const SectorPlacement('events', 'sports-fitness');
  if (sub == 'nightlife-rooftops' || sub == 'vip-tables' || _hasWord(text, _partyWords)) {
    return const SectorPlacement('events', 'parties-nightlife');
  }
  return const SectorPlacement('events', 'concerts-live');
}

String _s(Object? v) => v == null ? '' : v.toString();

/// Places a shop/service profile in a sector and sub-category. A stored sector chosen by the owner wins.
SectorPlacement placeShop({
  required String category,
  String? subcategory,
  String? shopType,
  String? name,
  String? bio,
  String? searchText,
  String? storedSector,
  String? storedSubCategory,
}) {
  final text = [name, bio, searchText].map(_norm).join(' ');
  if (isSector(storedSector)) {
    final sub = sectorSubcategory(storedSector, storedSubCategory);
    return SectorPlacement(
      storedSector!,
      sub?.slug ?? inferShopSub(storedSector, category: category, subcategory: subcategory, shopType: shopType, text: text),
    );
  }
  final type = (shopType ?? '').toUpperCase();
  final cat = category;
  final sub = subcategory ?? '';

  if (type == 'SERVICES' || cat == 'services' || cat == 'beauty' || cat == 'catering') {
    if (!(type == 'PRODUCTS' && cat != 'services')) {
      return SectorPlacement('services', inferShopSub('services', category: cat, subcategory: sub, shopType: type, text: text));
    }
  }
  if (cat == 'food' || type == 'FOOD_MENU') {
    if (sub == 'shisanyama-braai' || _hasWord(text, ['shisanyama', 'chisa nyama'])) {
      return const SectorPlacement('restaurants', 'shisanyama');
    }
    if (_hasWord(text, _restaurantWords)) {
      return SectorPlacement('restaurants', inferShopSub('restaurants', category: cat, subcategory: sub, shopType: type, text: text));
    }
    return const SectorPlacement('shops', 'food-treats');
  }
  if (_hasWord(text, _restaurantWords) && type != 'PRODUCTS') {
    return SectorPlacement('restaurants', inferShopSub('restaurants', category: cat, subcategory: sub, shopType: type, text: text));
  }
  return SectorPlacement('shops', inferShopSub('shops', category: cat, subcategory: sub, shopType: type, text: text));
}

String? inferShopSub(
  String sector, {
  required String category,
  String? subcategory,
  String? shopType,
  required String text,
}) {
  final cat = category;
  final sub = subcategory ?? '';
  switch (sector) {
    case 'services':
      if (_hasWord(text, _transportWords)) return 'transport-logistics';
      if (cat == 'catering') return 'catering-decor';
      if (cat == 'beauty') return 'beauty-hair';
      if (['photography-video', 'djs-live-bands', 'mcs-event-crew', 'printing-design'].contains(sub)) return 'events-media';
      if (_hasWord(text, ['dj', 'photo', 'photograph', 'video', ' mc', 'master of ceremonies', 'sound'])) return 'events-media';
      if (_hasWord(text, ['catering', 'caterer', 'decor', 'décor'])) return 'catering-decor';
      if (_hasWord(text, ['barber', 'salon', 'braid', 'nail', 'lash', 'makeup', 'hair'])) return 'beauty-hair';
      return 'home-everyday';
    case 'restaurants':
      if (_hasWord(text, ['shisanyama', 'chisa nyama', 'braai'])) return 'shisanyama';
      if (_hasWord(text, ['lounge', 'bar ', ' bar', 'cocktail', 'pub'])) return 'lounges-bars';
      if (_hasWord(text, ['café', 'cafe', 'coffee', 'bakery', 'cake', 'pastry'])) return 'cafes-bakeries';
      if (_hasWord(text, ['fine dining', 'bistro', 'steakhouse'])) return 'fine-dining';
      return 'fast-casual';
    case 'shops':
      if (cat == 'fashion') return 'fashion-streetwear';
      if (_hasWord(text, _eventSupplyWords)) return 'event-supplies';
      if (sub == 'beauty-products' || _hasWord(text, ['beauty product', 'skincare', 'cosmetic', 'perfume', 'hair product'])) return 'beauty-hair';
      if (sub == 'tech-accessories' || _hasWord(text, ['tech', 'phone', 'laptop', 'gadget', 'electronic'])) return 'tech-phones';
      if (cat == 'food' || sub == 'pantry-spices' || _hasWord(text, ['cake', 'kota', 'snack', 'treat', 'bake'])) return 'food-treats';
      if (_hasWord(text, _homeDecorWords) || sub == 'gifts-hampers') return 'home-decor';
      if (_hasWord(text, ['fashion', 'streetwear', 'clothing', 'sneaker', 'thrift'])) return 'fashion-streetwear';
      return 'home-decor';
    case 'churches':
      return 'sunday-services';
    case 'events':
      return 'activities-hangouts';
  }
  return null;
}

/// Older Market category values map onto a sector.
String sectorForLegacyCategory(String? cat) {
  switch ((cat ?? '').toLowerCase()) {
    case 'tickets':
    case 'activities':
      return 'events';
    case 'churches':
      return 'churches';
    case 'services':
    case 'beauty':
    case 'catering':
      return 'services';
    case 'food':
    case 'fashion':
    case 'goods':
      return 'shops';
    default:
      return '';
  }
}

/// Card pill text, e.g. "Restaurants · Shisanyama".
String sectorPillLabel(SectorPlacement p) {
  final s = sectorBySlug(p.sector);
  if (s == null) return '';
  final sub = sectorSubcategory(p.sector, p.subCategory);
  return sub != null ? '${s.shortLabel} · ${sub.label}' : s.label;
}

String sectorCta(String sector) => sectorBySlug(sector)?.cta ?? 'View';

class SectorCreateOption {
  const SectorCreateOption(this.sector, this.label, this.hint, this.path, this.icon);
  final String sector;
  final String label;
  final String hint;
  final String path;
  final String icon;
}

/// The 5 one-tap choices shown when someone taps Sell / List, same as the website Create sheet.
const sectorCreateOptions = <SectorCreateOption>[
  SectorCreateOption('events', 'Event or RSVP', 'Parties, weddings, concerts & hangouts', '/rsvp/new?sector=events', 'calendar'),
  SectorCreateOption('restaurants', 'Restaurant or Lounge', 'Menus & table reservations', '/shops/manage?sector=restaurants', 'utensils'),
  SectorCreateOption('services', 'Service', 'DJs, photo, beauty, catering & quotes', '/services/manage?sector=services', 'scissors'),
  SectorCreateOption('shops', 'Shop', 'Fashion, food, tech & products', '/shops/manage?sector=shops', 'store'),
  SectorCreateOption('churches', 'Church or Ministry', 'Sunday services & recurring gatherings', '/rsvp/new?sector=churches', 'church'),
];

/// RSVP & Table Seating entry points (web PR #158).
const rsvpNewPath = '/rsvp/new';
const rsvpBrowsePath = '/rsvp';

/// Compact Rich Gold rating badge text, e.g. "★ 4.8 (12)". Null when there are no ratings yet,
/// so cards never show "0.0 (0)".
String? ratingBadgeLabel(num? average, int? count) {
  if (count == null || count <= 0 || average == null) return null;
  return '★ ${average.toStringAsFixed(1)} ($count)';
}

/// Shop placement from a raw /api/v1/shops row, using the same Market classification as the web.
SectorPlacement placeShopRow(Map<String, dynamic> s) {
  final c = classifyShop(s);
  final stored = _s(s['sector']);
  return placeShop(
    category: c.category,
    subcategory: c.subcategory,
    shopType: _s(s['shopType']),
    name: _s(s['name']),
    bio: _s(s['bio']),
    searchText: _s(s['tagline']),
    storedSector: stored,
    storedSubCategory: _s(s['subCategory']),
  );
}

/// Keeps listings in [sector] (and [subCategory] when chosen). Empty sector = everything.
List<MarketListing> filterMarketBySector(
  List<MarketListing> all, {
  String sector = '',
  String subCategory = '',
}) {
  if (sector.isEmpty) return all;
  return all.where((l) {
    if (l.sector != sector) return false;
    return subCategory.isEmpty || l.subCategory == subCategory;
  }).toList();
}
