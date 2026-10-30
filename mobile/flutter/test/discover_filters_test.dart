import 'package:evtix_buyer/location/geo_fix.dart';
import 'package:evtix_buyer/logic/discover.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('chips build the shared browse API query', () {
    final f = const DiscoverFilters().tapWhen('weekend').toggleFree().copy(students: true, myCampus: true);
    final q = Uri.splitQueryString(discoverQuery(f, place: 'Pretoria', category: 'music'));
    expect(q['when'], 'weekend');
    expect(q['free'], 'true');
    expect(q['students'], 'true');
    expect(q['campus'], 'mine');
    expect(q['city'], 'Pretoria');
    expect(q['category'], 'music');
    expect(q['size'], '24');
    expect(f.count, 4);
  });

  test('tonight toggles off and replaces custom dates', () {
    final dated = const DiscoverFilters().withDates(DateTime(2026, 11, 6), DateTime(2026, 11, 7));
    expect(Uri.splitQueryString(discoverQuery(dated))['from'], '2026-11-06');
    final tonight = dated.tapWhen('tonight');
    expect(tonight.datesOn, isFalse);
    expect(tonight.tapWhen('tonight').when, '');
  });

  test('price range swaps, caps at "and up" and clears Free', () {
    final f = const DiscoverFilters().toggleFree().withPrice(400, 100);
    expect(f.free, isFalse);
    expect([f.minPrice, f.maxPrice], [100, 400]);
    expect(priceChipLabel(const DiscoverFilters().withPrice(150, discoverPriceMax)), 'R150+');
    expect(priceChipLabel(const DiscoverFilters()), 'Any price');
    expect(const DiscoverFilters().withPrice(100, 200).toggleFree().priceOn, isFalse);
  });

  test('near me sends the live fix, else the chosen city', () {
    const here = GeoFix(-25.75, 28.23);
    final live = Uri.splitQueryString(discoverQuery(const DiscoverFilters(free: true), radiusKm: 10, here: here));
    expect([live['lat'], live['lng'], live['radiusKm']], ['-25.7500', '28.2300', '10']);
    final city = Uri.splitQueryString(discoverQuery(const DiscoverFilters(free: true), radiusKm: 25, place: 'Durban'));
    expect(double.parse(city['lat']!), closeTo(-29.86, 0.01));
  });
}
