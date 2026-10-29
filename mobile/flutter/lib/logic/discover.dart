import '../location/geo_fix.dart';
import 'browse.dart';

// Discovery chips (tonight, this weekend, free, students, campus, price, dates). The API does the filtering,
// so the phone only downloads one small page. Same query names as the website's /explore page.

const discoverPriceMax = 1000;

class DiscoverFilters {
  const DiscoverFilters({
    this.when = '',
    this.from,
    this.to,
    this.free = false,
    this.students = false,
    this.myCampus = false,
    this.minPrice,
    this.maxPrice,
  });

  /// '' | 'tonight' | 'weekend'. Custom dates use [from]/[to] instead.
  final String when;
  final DateTime? from;
  final DateTime? to;
  final bool free;
  final bool students;
  final bool myCampus;
  final int? minPrice;
  final int? maxPrice;

  bool get priceOn => (minPrice ?? 0) > 0 || (maxPrice != null && maxPrice! < discoverPriceMax);
  bool get datesOn => from != null || to != null;

  int get count => [when.isNotEmpty || datesOn, free, students, myCampus, priceOn].where((on) => on).length;

  DiscoverFilters copy({String? when, DateTime? from, DateTime? to, bool clearDates = false, bool? free, bool? students, bool? myCampus, int? minPrice, int? maxPrice, bool clearPrice = false}) =>
      DiscoverFilters(
        when: when ?? this.when,
        from: clearDates ? null : from ?? this.from,
        to: clearDates ? null : to ?? this.to,
        free: free ?? this.free,
        students: students ?? this.students,
        myCampus: myCampus ?? this.myCampus,
        minPrice: clearPrice ? null : minPrice ?? this.minPrice,
        maxPrice: clearPrice ? null : maxPrice ?? this.maxPrice,
      );

  /// Tapping Tonight or This weekend again turns it off; either one replaces custom dates.
  DiscoverFilters tapWhen(String value) => when == value ? copy(when: '') : copy(when: value, clearDates: true);

  /// Free means R0, so it clears the price range (and a price range clears Free).
  DiscoverFilters toggleFree() => free ? copy(free: false) : copy(free: true, clearPrice: true);

  DiscoverFilters withPrice(int lo, int hi) {
    final a = lo <= hi ? lo : hi;
    final b = lo <= hi ? hi : lo;
    return DiscoverFilters(
      when: when, from: from, to: to, free: false, students: students, myCampus: myCampus,
      minPrice: a > 0 ? a : null, maxPrice: b < discoverPriceMax ? b : null,
    );
  }

  DiscoverFilters withDates(DateTime start, DateTime end) => copy(when: '', from: start, to: end);
}

String _day(DateTime d) => '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

String priceChipLabel(DiscoverFilters f) {
  final lo = f.minPrice ?? 0;
  final hi = f.maxPrice;
  if (lo == 0 && hi == null) return 'Any price';
  if (hi == null) return 'R$lo+';
  return 'R$lo – R$hi';
}

String datesChipLabel(DiscoverFilters f) => f.datesOn ? '${f.from == null ? '…' : _day(f.from!)} → ${f.to == null ? '…' : _day(f.to!)}' : 'Pick dates';

/// The /api/v1/events/browse query. Near me uses the live position, else the chosen city, else the saved city.
String discoverQuery(DiscoverFilters f, {String place = 'all', String category = 'all', int? radiusKm, GeoFix? here, String savedCity = '', int page = 0, int size = 24}) {
  final q = <String, String>{};
  if (f.when == 'tonight' || f.when == 'weekend') q['when'] = f.when;
  if (f.from != null) q['from'] = _day(f.from!);
  if (f.to != null) q['to'] = _day(f.to!);
  if (f.free) q['free'] = 'true';
  if (f.students) q['students'] = 'true';
  if (f.myCampus) q['campus'] = 'mine';
  if ((f.minPrice ?? 0) > 0) q['minPrice'] = '${f.minPrice}';
  if (f.maxPrice != null && f.maxPrice! < discoverPriceMax) q['maxPrice'] = '${f.maxPrice}';
  if (category != 'all') q['category'] = category;
  if (place != 'all') q['city'] = place;
  if (radiusKm != null) {
    final fallback = place != 'all' ? place : savedCity;
    final centre = here ?? (browsePlaces.any((p) => p.$1 == fallback && fallback != 'all') ? radiusCentre(null, fallback) : pretoriaCentre);
    q['lat'] = centre.lat.toStringAsFixed(4);
    q['lng'] = centre.lng.toStringAsFixed(4);
    q['radiusKm'] = '$radiusKm';
  }
  if (page > 0) q['page'] = '$page';
  q['size'] = '$size';
  return Uri(queryParameters: q).query;
}
