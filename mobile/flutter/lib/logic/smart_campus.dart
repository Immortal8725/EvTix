/// Campus hub and organiser assistant helpers. The API enforces every rule; these only drive the screens.
library;

const societyKinds = {'society': 'Society', 'church': 'Church or fellowship', 'organisation': 'Organisation', 'sport': 'Sport club'};

String hubSlug(String campus) => campus.trim().toLowerCase();

String priceLabel(num? min) => (min == null || min == 0) ? 'Free' : 'From R${min.round()}';

/// Mirrors SocietyProfile.clean on the server.
String? profileProblem({required String kind, String? whatsappUrl, String? instagram, String? website}) {
  if (!societyKinds.containsKey(kind)) return 'Pick society, church, organisation or sport.';
  if (website != null && website.isNotEmpty && !website.startsWith('https://')) return 'Links must start with https://';
  if (whatsappUrl != null && whatsappUrl.isNotEmpty && !RegExp(r'^https://(chat\.whatsapp\.com|wa\.me)/').hasMatch(whatsappUrl)) {
    return 'Use a WhatsApp group or wa.me link.';
  }
  if (instagram != null && instagram.isNotEmpty && !RegExp(r'^@?[A-Za-z0-9._]{1,30}$').hasMatch(instagram)) {
    return "That Instagram handle doesn't look right.";
  }
  return null;
}

/// (soldFraction, projectedExtraFraction) for a forecast bar, both 0..1.
(double, double) forecastBar(int sold, int projected, int capacity) {
  if (capacity <= 0) return (0, 0);
  final s = (sold / capacity).clamp(0.0, 1.0);
  final p = (projected / capacity).clamp(0.0, 1.0);
  return (s, (p - s).clamp(0.0, 1.0));
}
