/// Crew skills, base areas and helpers. Mirrors the API's CrewRules and the website's lib/crew.ts.
const crewSkills = <String, String>{
  'sound': 'Sound',
  'security': 'Security',
  'bar': 'Bar',
  'lighting': 'Lighting',
  'doors': 'Doors',
  'photographer': 'Photographer',
  'videographer': 'Videographer',
  'camera': 'Camera operator',
  'dj': 'DJ',
  'mc': 'MC',
  'usher': 'Usher',
  'decor': 'Décor',
  'makeup': 'Make-up',
  'medic': 'Medic',
  'stage': 'Stagehand',
  'runner': 'Runner',
};

const crewShifts = <String, String>{'load-in': 'Load-in', 'doors': 'Doors', 'show': 'Show', 'strike': 'Strike'};

const portfolioSkills = {'photographer', 'videographer', 'camera', 'dj', 'decor', 'makeup'};

class CrewArea {
  const CrewArea(this.name, this.city, this.lat, this.lng);
  final String name;
  final String city;
  final double lat;
  final double lng;
}

/// Only the name is ever shown; the API rounds coordinates to about 1 km and never returns them.
const crewAreas = [
  CrewArea('Braamfontein', 'Johannesburg', -26.19, 28.03),
  CrewArea('Melville', 'Johannesburg', -26.18, 28.01),
  CrewArea('Rosebank', 'Johannesburg', -26.15, 28.04),
  CrewArea('Sandton', 'Johannesburg', -26.11, 28.06),
  CrewArea('Soweto', 'Johannesburg', -26.25, 27.86),
  CrewArea('Alexandra', 'Johannesburg', -26.10, 28.10),
  CrewArea('Fourways', 'Johannesburg', -26.02, 28.01),
  CrewArea('Midrand', 'Johannesburg', -25.99, 28.13),
  CrewArea('Tembisa', 'Johannesburg', -25.99, 28.23),
  CrewArea('Germiston', 'Ekurhuleni', -26.22, 28.17),
  CrewArea('Centurion', 'Pretoria', -25.86, 28.19),
  CrewArea('Hatfield', 'Pretoria', -25.75, 28.24),
  CrewArea('Pretoria Central', 'Pretoria', -25.75, 28.19),
  CrewArea('Mamelodi', 'Pretoria', -25.72, 28.39),
  CrewArea('Soshanguve', 'Pretoria', -25.52, 28.10),
  CrewArea('Cape Town CBD', 'Cape Town', -33.92, 18.42),
  CrewArea('Khayelitsha', 'Cape Town', -34.04, 18.68),
  CrewArea('Durban CBD', 'Durban', -29.86, 31.02),
  CrewArea('Umlazi', 'Durban', -29.97, 30.88),
  CrewArea('Gqeberha', 'Gqeberha', -33.96, 25.60),
  CrewArea('Bloemfontein', 'Bloemfontein', -29.12, 26.21),
  CrewArea('Polokwane', 'Polokwane', -23.90, 29.45),
];

String skillLabel(String id) => crewSkills[id] ?? crewShifts[id] ?? id;

List<String> stringList(Object? v) => v is List ? v.map((e) => '$e').toList() : const [];

/// "Company · team of 12 · Midrand · ~13 km away"
String crewSubtitle(Map<String, dynamic> c) {
  final parts = <String>[
    '${c['kind']}' == 'company' ? (c['teamSize'] != null ? 'Company · team of ${c['teamSize']}' : 'Company') : 'Individual',
    if (c['area'] != null) '${c['area']}',
    if (c['distanceKm'] != null) '~${c['distanceKm']} km away',
  ];
  return parts.join(' · ');
}

/// Client-side profile checks; the API re-checks everything.
String? crewProfileProblem({required List<String> skills, required String psira, required String kind, required String company}) {
  if (skills.isEmpty) return 'Pick at least one skill';
  if (skills.contains('security') && !RegExp(r'^\d{6,10}$').hasMatch(psira.replaceAll(' ', ''))) {
    return 'Security crew must give their PSIRA registration number';
  }
  if (kind == 'company' && company.trim().isEmpty) return 'Add the company name';
  return null;
}

bool isImageLink(String url) =>
    RegExp(r'^https://(picsum\.photos|images\.unsplash\.com|res\.cloudinary\.com)/').hasMatch(url) ||
    RegExp(r'\.(jpe?g|png|webp)(\?|$)', caseSensitive: false).hasMatch(url);
