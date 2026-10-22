import '../location/geo_fix.dart';
import 'nearby.dart';

// Home filters for the buyer app. Public screens are South Africa only; the API still supports other countries.

const browsePlaces = [
  ('all', 'All of SA', <String>[]),
  ('Johannesburg', 'Johannesburg', ['johannesburg', 'joburg', 'soweto', 'sandton', 'braamfontein']),
  ('Pretoria', 'Pretoria', ['pretoria', 'tshwane', 'hatfield', 'soshanguve']),
  ('Cape Town', 'Cape Town', ['cape town', 'stellenbosch']),
  ('Durban', 'Durban', ['durban', 'ethekwini', 'umhlanga']),
];

bool shownInSa(String country) => country.isEmpty || country == 'ZA';

bool placeMatches(String place, String city) {
  if (place == 'all') return true;
  final spot = browsePlaces.firstWhere((p) => p.$1 == place, orElse: () => browsePlaces.first);
  final c = city.toLowerCase();
  return spot.$3.any(c.contains);
}

// ---- Radius filter: 5/10/25/50 km or any ----

const browseRadii = <int?>[5, 10, 25, 50, null];
const pretoriaCentre = GeoFix(-25.7479, 28.2293);

String radiusLabel(int? km) => km == null ? 'Any distance' : '$km km';

/// Live position (this visit only), else the chosen SA city, else Pretoria.
GeoFix radiusCentre(GeoFix? here, String place) {
  if (here != null) return here;
  if (place != 'all' && browsePlaces.any((p) => p.$1 == place)) return cityCenter(place);
  return pretoriaCentre;
}

/// Distance in km rounded to 0.1, or null when the venue has no pin or sits outside the radius.
double? distanceWithin(GeoFix centre, double? lat, double? lng, int? radiusKm) {
  if (lat == null || lng == null) return null;
  final d = (kmBetween(centre.lat, centre.lng, lat, lng) * 10).round() / 10;
  if (radiusKm != null && d > radiusKm) return null;
  return d;
}

String distanceLabel(double km) => km < 1 ? 'Under 1 km away' : '${km.toStringAsFixed(1)} km away';
