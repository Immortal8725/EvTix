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
