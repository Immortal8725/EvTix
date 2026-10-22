import 'package:evtix_buyer/location/geo_fix.dart';
import 'package:evtix_buyer/logic/browse.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('distance chips are 5/10/25/50 km and Any', () {
    expect(browseRadii, [5, 10, 25, 50, null]);
    expect(browseRadii.map(radiusLabel).toList(), ['5 km', '10 km', '25 km', '50 km', 'Any distance']);
  });

  test('centre is live position, else chosen city, else Pretoria', () {
    const here = GeoFix(-33.9, 18.4);
    expect(radiusCentre(here, 'Durban'), same(here));
    expect(radiusCentre(null, 'Durban').lat, closeTo(-29.86, 0.01));
    expect(radiusCentre(null, 'all'), same(pretoriaCentre));
    expect(radiusCentre(null, 'Nowhere'), same(pretoriaCentre));
  });

  test('haversine radius keeps pinned venues inside only', () {
    final hatfield = distanceWithin(pretoriaCentre, -25.7487, 28.2380, 5);
    expect(hatfield, isNotNull);
    expect(hatfield!, lessThan(2));
    expect(distanceWithin(pretoriaCentre, -26.1076, 28.0567, 25), isNull); // Sandton ~ 45 km
    expect(distanceWithin(pretoriaCentre, -26.1076, 28.0567, 50), isNotNull);
    expect(distanceWithin(pretoriaCentre, null, null, null), isNull);
  });

  test('distance copy', () {
    expect(distanceLabel(3.24), '3.2 km away');
    expect(distanceLabel(0.4), 'Under 1 km away');
  });
}
