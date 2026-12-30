// Azantix Market taxonomy for the buyer app: the same 9 top-level categories and
// deterministic classification as web/src/lib/market-categories.ts. Keep them in step.
library;

import '../api/models.dart';
import 'sectors.dart';

class MarketSubcategory {
  const MarketSubcategory(this.slug, this.label, this.keywords);
  final String slug;
  final String label;
  final List<String> keywords;
}

class MarketCategory {
  const MarketCategory(this.slug, this.label, this.shortLabel, this.subcategories);
  final String slug;
  final String label;

  /// Short label for the horizontal category cards.
  final String shortLabel;
  final List<MarketSubcategory> subcategories;
}

const marketCategories = <MarketCategory>[
  MarketCategory('tickets', 'Tickets & Events', 'Tickets', [
    MarketSubcategory('concerts-amapiano', 'Concerts & Amapiano', ['concert', 'amapiano', 'music', 'live band', 'album', 'gig', 'piano']),
    MarketSubcategory('festivals', 'Festivals', ['festival', 'fest', 'carnival']),
    MarketSubcategory('nightlife-rooftops', 'Nightlife & Rooftops', ['nightlife', 'rooftop', 'club', 'party', 'lounge', 'day party', 'groove']),
    MarketSubcategory('comedy-theatre', 'Comedy & Theatre', ['comedy', 'theatre', 'theater', 'stand-up', 'standup', 'show']),
    MarketSubcategory('sport-campus', 'Sport & Campus', ['sports', 'sport', 'campus', 'university', 'student', 'rugby', 'soccer', 'football', 'tournament', 'marathon']),
    MarketSubcategory('vip-tables', 'VIP Tables', ['vip', 'table', 'bottle service', 'booth']),
  ]),
  MarketCategory('churches', 'Churches', 'Churches', [
    MarketSubcategory('sunday-worship', 'Sunday & Worship Services', ['church', 'sunday service', 'worship', 'fellowship', 'sermon', 'ministry', 'pastor', 'chapel', 'parish', 'religious']),
    MarketSubcategory('gospel-concerts', 'Gospel Concerts & Praise', ['gospel', 'praise', 'choir', 'worship night', 'live recording', 'christian music']),
    MarketSubcategory('conferences-revivals', 'Conferences & Revivals', ['revival', 'crusade', 'conference', "women's conference", "men's conference", 'prayer', 'all night', 'retreat']),
    MarketSubcategory('youth-community', 'Youth & Church Community', ['youth service', 'youth camp', 'sunday school', 'outreach', 'charity', 'bible study', 'cell group']),
  ]),
  MarketCategory('activities', 'Activities', 'Activities', [
    MarketSubcategory('recurring-weekly', 'Recurring & Weekly Events', ['recurring', 'weekly', 'every sunday', 'every saturday', 'every friday', 'monthly', 'regular', 'club', 'meetup', 'run club', 'quiz night', 'open mic']),
    MarketSubcategory('outdoors-fitness', 'Outdoors, Hikes & Fitness', ['hike', 'hiking', 'trail', 'run', 'running', 'marathon', 'yoga', 'bootcamp', 'pilates', 'padel', 'cycling', 'fitness', 'wellness', 'gym']),
    MarketSubcategory('workshops-classes', 'Workshops & Creative Classes', ['workshop', 'paint and sip', 'paint & sip', 'pottery', 'cooking class', 'masterclass', 'class', 'seminar', 'networking']),
    MarketSubcategory('social-family', 'Game Nights & Family Outings', ['game night', 'board game', 'trivia', 'bowling', 'picnic', 'family', 'kids', 'market day', 'craft market', 'flea market', 'tour', 'experience']),
  ]),
  MarketCategory('food', 'Food & Drinks', 'Food', [
    MarketSubcategory('shisanyama-braai', 'Shisanyama & Braai', ['shisanyama', 'braai', 'flame-grilled', 'flame grilled', 'grill', 'chisa']),
    MarketSubcategory('kota-street-food', 'Kota & Street Food', ['kota', 'street food', 'bunny chow', 'vetkoek', 'sphatlo', 'magwinya']),
    MarketSubcategory('home-kitchens-meals', 'Home Kitchens & Meals', ['home kitchen', 'home-cooked', 'meal', 'lunch', 'dinner', 'pap', 'mogodu']),
    MarketSubcategory('cakes-bakery', 'Cakes & Bakery', ['cake', 'bakery', 'cupcake', 'pastry', 'baking', 'bakes']),
    MarketSubcategory('platters-drinks', 'Platters & Drinks', ['platter', 'drinks', 'juice', 'smoothie', 'cocktail', 'snacks']),
  ]),
  MarketCategory('catering', 'Catering & Event Backup', 'Catering', [
    MarketSubcategory('full-event-catering', 'Full Event Catering', ['catering', 'caterer', 'buffet', 'corporate']),
    MarketSubcategory('urgent-backup', 'Urgent Backup', ['urgent', 'backup', 'emergency', 'rescue', 'same-day', 'same day', '3-hour', '3h']),
    MarketSubcategory('mobile-bars', 'Mobile Bars', ['mobile bar', 'bar service', 'bartender', 'cocktail bar']),
    MarketSubcategory('decor', 'Decor', ['decor', 'décor', 'styling', 'balloons', 'flowers']),
    MarketSubcategory('tents-sound-hire', 'Tents & Sound Hire', ['tent', 'marquee', 'sound hire', 'pa system', 'staging', 'chairs', 'equipment hire']),
  ]),
  MarketCategory('beauty', 'Beauty & Grooming', 'Beauty', [
    MarketSubcategory('barbers', 'Barbers', ['barber', 'fade', 'haircut', 'beard', 'grooming']),
    MarketSubcategory('hair-salons-braiding', 'Hair Salons & Braiding', ['salon', 'braid', 'braiding', 'weave', 'wig', 'locs', 'hair']),
    MarketSubcategory('nails-lashes', 'Nails & Lashes', ['nail', 'lash', 'lashes', 'manicure', 'pedicure']),
    MarketSubcategory('event-bridal-makeup', 'Event & Bridal Makeup', ['makeup', 'make-up', 'bridal', 'mua', 'glam']),
  ]),
  MarketCategory('services', 'Skills & Services', 'Services', [
    MarketSubcategory('sewing-tailoring', 'Sewing & Tailoring', ['sew', 'tailor', 'alteration', 'hemming', 'dressmak']),
    MarketSubcategory('photography-video', 'Photography & Video', ['photo', 'photograph', 'videograph', 'video', 'drone']),
    MarketSubcategory('djs-live-bands', 'DJs & Live Bands', ['dj', 'disc jockey', 'live band', 'band hire']),
    MarketSubcategory('mcs-event-crew', 'MCs & Event Crew', ['mc', 'master of ceremonies', 'host', 'crew', 'usher', 'security']),
    MarketSubcategory('printing-design', 'Printing & Design', ['print', 'design', 'flyer', 'branding', 'graphic']),
    MarketSubcategory('general-trades', 'General Trades', ['plumb', 'electric', 'handyman', 'repair', 'cleaning', 'garden', 'trade']),
  ]),
  MarketCategory('fashion', 'Fashion & Merch', 'Fashion', [
    MarketSubcategory('event-merch-streetwear', 'Event Merch & Streetwear', ['merch', 'streetwear', 'hoodie', 't-shirt', 'tee', 'cap']),
    MarketSubcategory('custom-traditional-wear', 'Custom & Traditional Wear', ['traditional', 'custom wear', 'shweshwe', 'attire', 'outfit', 'dress']),
    MarketSubcategory('sneakers-accessories', 'Sneakers & Accessories', ['sneaker', 'shoe', 'kicks', 'bag', 'jewellery', 'jewelry', 'accessor']),
    MarketSubcategory('preloved-thrift', 'Preloved / Thrift', ['preloved', 'pre-loved', 'thrift', 'second hand', 'second-hand', 'vintage']),
  ]),
  MarketCategory('goods', 'Local Shops & Goods', 'Goods', [
    MarketSubcategory('gifts-hampers', 'Gifts & Hampers', ['gift', 'hamper', 'flowers', 'present']),
    MarketSubcategory('beauty-products', 'Beauty Products', ['beauty product', 'skincare', 'skin care', 'cosmetic', 'perfume', 'hair product', 'weave bundle']),
    MarketSubcategory('tech-accessories', 'Tech & Accessories', ['tech', 'phone', 'charger', 'earphone', 'laptop', 'gadget', 'electronic']),
    MarketSubcategory('pantry-spices', 'Pantry & Spices', ['pantry', 'spice', 'grocery', 'sauce', 'atchar', 'dried']),
    MarketSubcategory('campus-essentials', 'Campus Essentials', ['campus', 'stationery', 'student', 'textbook', 'nsfas']),
  ]),
];

const eventMarketCategories = ['tickets', 'churches', 'activities'];

/// City filter choices on the Market screen.
const marketCities = ['All SA', 'Pretoria', 'Johannesburg', 'Cape Town', 'Durban'];

MarketCategory? marketCategory(String? slug) {
  for (final c in marketCategories) {
    if (c.slug == slug) return c;
  }
  return null;
}

String _norm(Object? v) => v is String ? v.toLowerCase().replaceAll(RegExp(r'\s+'), ' ').trim() : '';

bool _alnum(int c) => (c >= 0x30 && c <= 0x39) || (c >= 0x61 && c <= 0x7a);

bool hasKeyword(String text, String keyword) {
  if (keyword.length > 3) return text.contains(keyword);
  // Short words such as "dj", "mc" or "tee" must match whole words only.
  var from = 0;
  while (true) {
    final i = text.indexOf(keyword, from);
    if (i < 0) return false;
    final beforeOk = i == 0 || !_alnum(text.codeUnitAt(i - 1));
    final end = i + keyword.length;
    final afterOk = end >= text.length || !_alnum(text.codeUnitAt(end));
    if (beforeOk && afterOk) return true;
    from = i + 1;
  }
}

List<String> _matchedSubs(MarketCategory cat, String text) =>
    cat.subcategories.where((s) => s.keywords.any((k) => hasKeyword(text, k))).map((s) => s.slug).toList();

const _churchEventWords = [
  'religious', 'church', 'gospel', 'worship', 'praise', 'revival', 'crusade', 'sermon', 'pastor', 'chapel', 'parish',
  'fellowship', 'ministry', 'choir', 'christian', 'bible', 'sunday service', 'sunday school', 'prayer', 'faith community',
];

const _activityEventWords = [
  'recurring', 'weekly', 'every sunday', 'every saturday', 'every friday', 'every week', 'monthly', 'meetup', 'meet-up',
  'run club', 'running club', 'book club', 'quiz night', 'open mic',
  'hike', 'hiking', 'trail', 'trail run', 'parkrun', 'yoga', 'bootcamp', 'boot camp', 'pilates', 'padel', 'cycling', 'fitness', 'wellness',
  'workshop', 'paint and sip', 'paint & sip', 'pottery', 'cooking class', 'masterclass', 'seminar', 'networking',
  'game night', 'board game', 'trivia', 'bowling', 'picnic', 'market day', 'craft market', 'flea market', 'family fun day', 'kids',
];

class MarketEventInput {
  const MarketEventInput({
    this.title = '',
    this.category = '',
    this.venueName = '',
    this.description = '',
    this.repeatRule = '',
    this.listingType = '',
    this.activity = '',
  });

  factory MarketEventInput.fromEvent(EvtixEvent e) => MarketEventInput(
        title: e.title,
        category: e.category,
        venueName: e.venueName,
        description: e.description,
        repeatRule: e.repeatRule,
        listingType: e.listingType,
        activity: e.activity,
      );

  final String title;
  final String category;
  final String venueName;
  final String description;
  final String repeatRule;
  final String listingType;
  final String activity;

  String get text => [title, category, venueName, description].map(_norm).join(' ');
}

bool isChurchEvent(MarketEventInput e) {
  if (_norm(e.category) == 'religious') return true;
  return _churchEventWords.any((k) => hasKeyword(e.text, k));
}

bool isRecurringEvent(MarketEventInput e) {
  final rule = _norm(e.repeatRule);
  return rule.isNotEmpty && rule != 'none';
}

bool isActivityEvent(MarketEventInput e) {
  if (isRecurringEvent(e) || _norm(e.listingType) == 'drop_in') return true;
  final text = [e.text, e.activity].map(_norm).join(' ');
  return _activityEventWords.any((k) => hasKeyword(text, k));
}

class MarketClassification {
  const MarketClassification(this.category, this.subcategory, this.tags);
  final String category;
  final String? subcategory;
  final List<String> tags;
}

/// Events are Tickets & Events, except church/gospel/religious events (Churches) and
/// recurring events, drop-in activities and activity listings (Activities).
MarketClassification classifyEvent(MarketEventInput e) {
  final cat = _norm(e.category);
  final text = e.text;
  if (isChurchEvent(e)) {
    final tags = _matchedSubs(marketCategory('churches')!, text);
    final specific = tags.where((t) => t != 'sunday-worship').toList();
    final primary = specific.isNotEmpty ? specific.first : (tags.isNotEmpty ? tags.first : 'sunday-worship');
    return MarketClassification('churches', primary, tags.isNotEmpty ? tags : [primary]);
  }
  if (isActivityEvent(e)) {
    final activityText = [text, e.activity].map(_norm).join(' ');
    var tags = _matchedSubs(marketCategory('activities')!, activityText);
    final recurring = isRecurringEvent(e) || _norm(e.listingType) == 'drop_in';
    if (recurring && !tags.contains('recurring-weekly')) tags = ['recurring-weekly', ...tags];
    final primary = recurring ? 'recurring-weekly' : (tags.isNotEmpty ? tags.first : 'recurring-weekly');
    if (!tags.contains(primary)) tags = [primary, ...tags];
    return MarketClassification('activities', primary, tags);
  }
  final tags = _matchedSubs(marketCategory('tickets')!, text);
  const byCategory = {'nightlife': 'nightlife-rooftops', 'music': 'concerts-amapiano', 'sports': 'sport-campus'};
  String? primary;
  if (tags.contains('vip-tables')) {
    primary = 'vip-tables';
  } else if (tags.contains('festivals')) {
    primary = 'festivals';
  } else if (byCategory[cat] != null) {
    primary = byCategory[cat];
  } else {
    final rest = tags.where((t) => t != 'vip-tables').toList();
    primary = rest.isNotEmpty ? rest.first : null;
  }
  final ordered = primary != null ? [primary, ...tags.where((t) => t != primary)] : tags;
  return MarketClassification('tickets', primary, ordered);
}

String _s(Object? v) => v == null ? '' : v.toString();

String _shopText(Map<String, dynamic> s) {
  final items = s['items'] is List ? (s['items'] as List).whereType<Map>() : const <Map>[];
  final parts = <Object?>[s['name'], s['bio'], s['tagline'], s['category']];
  for (final i in items) {
    parts.addAll([i['category'], i['name'], i['description']]);
  }
  return parts.map(_norm).join(' ');
}

bool _truthy(Object? v) => v == true;

/// Picks one primary Market category for a shop, plus matching subcategory tags.
MarketClassification classifyShop(Map<String, dynamic> s) {
  final type = _s(s['shopType']).toUpperCase();
  final text = _shopText(s);
  final urgent = _truthy(s['urgentAvailable']) || _truthy(s['urgentBackupAvailable']);

  final scores = <String, int>{};
  void add(String slug, int n) => scores[slug] = (scores[slug] ?? 0) + n;
  if (type == 'CATERING') add('catering', 3);
  if (type == 'FOOD_MENU') add('food', 3);
  if (type == 'SERVICES') add('services', 2);
  if (type == 'PRODUCTS') add('goods', 2);

  for (final c in marketCategories.where((c) => !eventMarketCategories.contains(c.slug))) {
    final hits = 2 * c.subcategories.where((sub) => sub.keywords.any((k) => hasKeyword(text, k))).length;
    if (hits > 0) add(c.slug, hits);
  }

  const order = ['catering', 'food', 'beauty', 'fashion', 'services', 'goods'];
  var best = type == 'CATERING'
      ? 'catering'
      : type == 'FOOD_MENU'
          ? 'food'
          : type == 'PRODUCTS'
              ? 'goods'
              : 'services';
  var bestScore = -1;
  for (final slug in order) {
    final score = scores[slug] ?? 0;
    if (score > bestScore && score > 0) {
      best = slug;
      bestScore = score;
    }
  }
  if (type == 'CATERING' && best != 'catering' && (scores['catering'] ?? 0) >= (scores[best] ?? 0)) best = 'catering';

  var tags = _matchedSubs(marketCategory(best)!, text);
  if (best == 'catering' && urgent && !tags.contains('urgent-backup')) tags = ['urgent-backup', ...tags];
  final subcategory = tags.isNotEmpty ? tags.first : (best == 'catering' ? 'full-event-catering' : null);
  if (subcategory != null && !tags.contains(subcategory)) tags = [subcategory, ...tags];
  return MarketClassification(best, subcategory, tags);
}

enum MarketKind { event, shop, resale }

class MarketListing {
  const MarketListing({
    required this.kind,
    required this.id,
    required this.title,
    required this.city,
    required this.category,
    this.imageUrl = '',
    this.priceZar,
    this.slug = '',
    this.href = '',
    this.subtitle = '',
    this.sector = 'events',
    this.subCategory,
    this.ratingAvg,
    this.ratingCount = 0,
    this.shop,
  });

  final MarketKind kind;
  final String id;
  final String title;
  final String city;
  final String category;
  final String imageUrl;

  /// Price in rand. Null when unknown (external listings sold on the organiser's own site).
  final double? priceZar;

  /// Event slug for events; shop slug for shops; resale id for resale.
  final String slug;
  final String href;
  final String subtitle;

  /// 5-sector placement (events, restaurants, services, shops, churches).
  final String sector;
  final String? subCategory;

  /// Star rating badge data. Badges only show when [ratingCount] > 0.
  final double? ratingAvg;
  final int ratingCount;

  /// Raw shop row for shop listings, used by the in-app storefront.
  final Map<String, dynamic>? shop;
}

double? _num(Object? v) {
  if (v is num) return v.toDouble();
  if (v is String) return double.tryParse(v);
  return null;
}

MarketListing eventToMarketListing(EvtixEvent e) {
  final open = e.ticketTypes.where((t) => !t.soldOut).toList();
  final pool = open.isNotEmpty ? open : e.ticketTypes;
  final price = pool.isEmpty ? null : pool.map((t) => t.price.toDouble()).reduce((a, b) => a < b ? a : b);
  final c = classifyEvent(MarketEventInput.fromEvent(e));
  final place = placeEvent(
    category: c.category,
    subcategory: c.subcategory,
    title: e.title,
    searchText: [e.venueName, e.description].join(' '),
  );
  return MarketListing(
    kind: MarketKind.event,
    id: 'event-${e.id}',
    title: e.title,
    city: e.city,
    category: classifyEvent(MarketEventInput.fromEvent(e)).category,
    imageUrl: e.posterUrl,
    priceZar: price,
    slug: e.slug,
    subtitle: e.venueName,
    sector: place.sector,
    subCategory: place.subCategory,
    ratingAvg: e.averageRating,
    ratingCount: e.ratingCount,
  );
}

MarketListing shopToMarketListing(Map<String, dynamic> s) {
  final cents = _num(s['minPriceCents']);
  final cover = _s(s['coverUrl']);
  final place = placeShopRow(s);
  return MarketListing(
    kind: MarketKind.shop,
    id: 'shop-${_s(s['id'])}',
    title: _s(s['name']),
    city: _s(s['city']),
    category: classifyShop(s).category,
    imageUrl: cover.isNotEmpty ? cover : _s(s['logoUrl']),
    priceZar: cents == null ? null : cents / 100,
    slug: _s(s['slug']),
    href: '/shops/${Uri.encodeComponent(_s(s['slug']))}',
    subtitle: _s(s['bio']),
    sector: place.sector,
    subCategory: place.subCategory,
    ratingAvg: _num(s['ratingAvg']),
    ratingCount: _num(s['ratingCount'])?.toInt() ?? 0,
    shop: s,
  );
}

/// A fan resale ticket follows its event: Churches or Activities when the event is classified there, otherwise Tickets.
MarketListing resaleToMarketListing(Map<String, dynamic> r) {
  final ev = r['event'] is Map ? Map<String, dynamic>.from(r['event'] as Map) : <String, dynamic>{};
  final c = classifyEvent(MarketEventInput(title: _s(ev['title']), venueName: _s(ev['venueName'])));
  final place = placeEvent(category: c.category, subcategory: c.subcategory, title: _s(ev['title']), searchText: _s(ev['venueName']));
  return MarketListing(
    kind: MarketKind.resale,
    id: 'resale-${_s(r['id'])}',
    title: _s(ev['title']),
    city: _s(ev['city']),
    category: c.category,
    imageUrl: _s(ev['bannerImageUrl']),
    priceZar: _num(r['askingPrice']),
    slug: _s(r['id']),
    href: '/resale/${Uri.encodeComponent(_s(r['id']))}',
    subtitle: [_s(r['ticketType']), _s(ev['venueName'])].where((x) => x.isNotEmpty).join(' · '),
    sector: place.sector,
    subCategory: place.subCategory,
  );
}

String _rand(double v) {
  final cents = (v * 100).round();
  final whole = cents ~/ 100;
  final frac = cents % 100;
  final digits = whole.toString();
  final buf = StringBuffer();
  for (var i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 == 0) buf.write(' ');
    buf.write(digits[i]);
  }
  return 'R ${buf.toString()}${frac == 0 ? '' : '.${frac.toString().padLeft(2, '0')}'}';
}

/// Price-first caption: "R 380", "From R 120", "Free", or "Tickets" / "View" when no price is known.
String marketPriceLabel(MarketListing l) {
  final p = l.priceZar;
  if (p == null || !p.isFinite) return l.kind == MarketKind.shop ? 'View' : 'Tickets';
  if (p == 0) return 'Free';
  return (l.kind == MarketKind.shop ? 'From ' : '') + _rand(p);
}

bool marketCityMatches(String listingCity, String selected) {
  if (selected.isEmpty || selected == 'All SA') return true;
  final a = _norm(listingCity);
  final b = _norm(selected);
  return a == b || a.contains(b);
}

/// Category + city filter, with priced listings (or Free) ahead of listings with no known price.
List<MarketListing> filterMarket(List<MarketListing> all, {String category = '', String city = 'All SA', String query = ''}) {
  final q = _norm(query);
  final out = all.where((l) {
    if (category.isNotEmpty && l.category != category) return false;
    if (!marketCityMatches(l.city, city)) return false;
    if (q.isNotEmpty && !_norm('${l.title} ${l.subtitle} ${l.city}').contains(q)) return false;
    return true;
  }).toList();
  final indexed = [for (var i = 0; i < out.length; i++) (l: out[i], i: i)];
  int priced(MarketListing l) => l.priceZar != null && l.priceZar!.isFinite ? 0 : 1;
  indexed.sort((a, b) {
    final c = priced(a.l) - priced(b.l);
    return c != 0 ? c : a.i - b.i;
  });
  return indexed.map((x) => x.l).toList();
}
