// Google Maps GPS helpers for the Azantix Flutter app. No API key needed: these are Google's
// official universal links, which open the Google Maps app on Android. Mirrors web/src/lib/maps.ts
// (web PR #160).
library;

double? _toNum(Object? v) {
  if (v == null) return null;
  if (v is num) return v.toDouble().isFinite ? v.toDouble() : null;
  final t = v.toString().trim();
  if (t.isEmpty) return null;
  final n = double.tryParse(t);
  return n != null && n.isFinite ? n : null;
}

bool isValidLatLng(Object? lat, Object? lng) {
  final a = _toNum(lat);
  final b = _toNum(lng);
  return a != null && b != null && a >= -90 && a <= 90 && b >= -180 && b <= 180;
}

/// Prints a coordinate the way JavaScript does (no trailing ".0").
String _coord(double n) {
  if (n == n.roundToDouble() && n.abs() < 1e15) return n.toInt().toString();
  return n.toString();
}

const _mapsHosts = {'maps.google.com', 'maps.app.goo.gl', 'g.page'};

/// Returns the link when it is a safe https:// Google Maps URL, otherwise null.
String? sanitizeGoogleMapsUrl(Object? url) {
  if (url == null) return null;
  final raw = url.toString().trim();
  if (raw.isEmpty || raw.length > 2000 || RegExp(r'''[\s<>"'`]''').hasMatch(raw)) return null;
  final u = Uri.tryParse(raw);
  if (u == null || !u.hasScheme) return null;
  if (u.scheme.toLowerCase() != 'https') return null;
  if (u.userInfo.isNotEmpty) return null;
  final host = u.host.toLowerCase();
  final path = u.path;
  if (_mapsHosts.contains(host)) return raw;
  if ((host == 'www.google.com' || host == 'google.com') && (path == '/maps' || path.startsWith('/maps/'))) return raw;
  if (host == 'goo.gl' && (path == '/maps' || path.startsWith('/maps/'))) return raw;
  return null;
}

String _searchText(String? venue, String? city) =>
    [venue, city].map((s) => (s ?? '').trim()).where((s) => s.isNotEmpty).join(', ');

/// Turn-by-turn directions link, or the best fallback. Null when there is nothing to point at.
String? buildDirectionsUrl({
  Object? latitude,
  Object? longitude,
  Object? mapsUrl,
  String? venue,
  String? city,
}) {
  if (isValidLatLng(latitude, longitude)) {
    return 'https://www.google.com/maps/dir/?api=1&destination=${_coord(_toNum(latitude)!)},${_coord(_toNum(longitude)!)}';
  }
  final safe = sanitizeGoogleMapsUrl(mapsUrl);
  if (safe != null) return safe;
  final q = _searchText(venue, city);
  if (q.isNotEmpty) return 'https://www.google.com/maps/search/?api=1&query=${Uri.encodeComponent(q)}';
  return null;
}

/// Link that drops a pin at the place, or the best fallback.
String? buildMapPinUrl({
  Object? latitude,
  Object? longitude,
  Object? mapsUrl,
  String? venue,
  String? city,
}) {
  if (isValidLatLng(latitude, longitude)) {
    return 'https://www.google.com/maps/search/?api=1&query=${_coord(_toNum(latitude)!)},${_coord(_toNum(longitude)!)}';
  }
  final safe = sanitizeGoogleMapsUrl(mapsUrl);
  if (safe != null) return safe;
  final q = _searchText(venue, city);
  if (q.isNotEmpty) return 'https://www.google.com/maps/search/?api=1&query=${Uri.encodeComponent(q)}';
  return null;
}
