/// Nearby alerts: when you travel somewhere new, one message about upcoming events there that match what you follow.
/// Opt-in only. The phone rounds the position to a ~5 km square before sending, and the server keeps only that rough
/// area and when it changed (never a trail).
library;

import 'dart:math' as math;

import 'follow.dart' show JsonCall;

const cellDeg = 0.05;
const moveKm = 20.0;
const soldElsewhere = 'Tickets sold elsewhere';
const digestTemplate = 'nearby_digest';
const radiusChoices = [10, 30, 50, 100];

const categoryChoices = <(String, String)>[
  ('music', 'Music'),
  ('nightlife', 'Nightlife'),
  ('religious', 'Church & gospel'),
  ('community', 'Community'),
  ('sports', 'Sport'),
  ('festival', 'Festivals'),
  ('comedy', 'Comedy'),
];

double _round2(double v) => (v * 100).roundToDouble() / 100;

/// Snap to the 0.05 degree grid. The exact spot never leaves the phone.
({double lat, double lng}) coarsen(double lat, double lng) =>
    (lat: _round2((lat / cellDeg).roundToDouble() * cellDeg), lng: _round2((lng / cellDeg).roundToDouble() * cellDeg));

double kmBetween(double lat1, double lng1, double lat2, double lng2) {
  const r = 6371.0088;
  double rad(double d) => d * math.pi / 180;
  final dLat = rad(lat2 - lat1), dLng = rad(lng2 - lng1);
  final h = math.pow(math.sin(dLat / 2), 2) + math.cos(rad(lat1)) * math.cos(rad(lat2)) * math.pow(math.sin(dLng / 2), 2);
  return 2 * r * math.asin(math.min(1, math.sqrt(h)));
}

/// First report after switching on: yes (the server keeps it as a baseline, no message). Then only after a 20 km move.
/// The server checks again, adds the new-town rule and the limits.
bool shouldReport(({double lat, double lng})? last, ({double lat, double lng}) now) =>
    last == null || kmBetween(last.lat, last.lng, now.lat, now.lng) >= moveKm;

String _s(Object? v) => v == null ? '' : '$v';

class NearbySettings {
  const NearbySettings({
    required this.enabled,
    required this.radiusKm,
    required this.categories,
    this.areaLabel = '',
    this.areaChangedAt = '',
    this.pushReady = false,
    this.consentText = '',
    this.perDay = 3,
  });
  final bool enabled;
  final int radiusKm;
  final List<String> categories;
  final String areaLabel, areaChangedAt, consentText;
  final bool pushReady;
  final int perDay;

  factory NearbySettings.fromJson(Map<String, dynamic> j) {
    final area = j['area'];
    final limits = j['limits'];
    return NearbySettings(
      enabled: j['enabled'] == true,
      radiusKm: (j['radiusKm'] as num?)?.toInt() ?? 30,
      categories: (j['categories'] as List? ?? const []).map((e) => '$e').toList(),
      areaLabel: area is Map ? _s(area['label']) : '',
      areaChangedAt: area is Map ? _s(area['changedAt']) : '',
      pushReady: j['pushReady'] == true,
      consentText: _s(j['consentText']),
      perDay: limits is Map ? (limits['perDay'] as num?)?.toInt() ?? 3 : 3,
    );
  }

  NearbySettings copyWith({bool? enabled, int? radiusKm, List<String>? categories}) => NearbySettings(
        enabled: enabled ?? this.enabled,
        radiusKm: radiusKm ?? this.radiusKm,
        categories: categories ?? this.categories,
        areaLabel: areaLabel,
        areaChangedAt: areaChangedAt,
        pushReady: pushReady,
        consentText: consentText,
        perDay: perDay,
      );
}

class PositionOutcome {
  const PositionOutcome({required this.enabled, this.area = '', this.sent = false, this.reason = '', this.title = '', this.count = 0});
  final bool enabled, sent;
  final String area, reason, title;
  final int count;

  factory PositionOutcome.fromJson(Map<String, dynamic> j) {
    final d = j['digest'];
    return PositionOutcome(
      enabled: j['enabled'] == true,
      area: _s(j['area']),
      sent: d is Map && d['sent'] == true,
      reason: d is Map ? _s(d['reason']) : '',
      title: d is Map ? _s(d['title']) : '',
      count: d is Map ? (d['count'] as num?)?.toInt() ?? 0 : 0,
    );
  }

  /// Short text for a snackbar; empty when there is nothing worth saying.
  String get message {
    if (!enabled) return '';
    if (sent) return '${title.isEmpty ? 'New events near you' : title}. See Messages.';
    if (reason == 'first_area') return "Nearby alerts are on. We'll tell you when you're somewhere new.";
    return '';
  }
}

class DigestItem {
  const DigestItem({required this.title, required this.details, required this.slug, required this.seller});
  final String title, details, slug;

  /// "Tickets sold elsewhere (Tickets on Webtickets)" for external listings, else empty.
  final String seller;
  bool get soldElsewhere => seller.isNotEmpty;
}

class Digest {
  const Digest({required this.title, required this.intro, required this.items});
  final String title, intro;
  final List<DigestItem> items;

  factory Digest.parse(String body) {
    final lines = body.split('\n').map((l) => l.trim()).where((l) => l.isNotEmpty).toList();
    final items = <DigestItem>[];
    for (final l in lines.skip(2)) {
      if (!l.startsWith('•')) continue;
      var text = l.substring(1).trim();
      var slug = '';
      final m = RegExp(r'\s/events/(\S+)$').firstMatch(text);
      if (m != null) {
        slug = m.group(1)!;
        text = text.substring(0, m.start);
      }
      final parts = text.split(' · ');
      final seller = parts.firstWhere((p) => p.startsWith(soldElsewhere), orElse: () => '');
      items.add(DigestItem(
        title: parts.first,
        details: parts.skip(1).where((p) => !p.startsWith(soldElsewhere)).join(' · '),
        slug: slug,
        seller: seller,
      ));
    }
    return Digest(title: lines.isNotEmpty ? lines[0] : '', intro: lines.length > 1 ? lines[1] : '', items: items);
  }
}

/// Signed-in calls. The server checks who you are; nothing here is trusted for matching.
class NearbyAlertsApi {
  NearbyAlertsApi(this.call);
  final JsonCall call;

  Future<NearbySettings> settings() async => NearbySettings.fromJson(await call('GET', '/api/v1/me/nearby-alerts'));

  Future<NearbySettings> save(NearbySettings s) async => NearbySettings.fromJson(await call('PUT', '/api/v1/me/nearby-alerts',
      body: {'enabled': s.enabled, 'radiusKm': s.radiusKm, 'categories': s.categories}));

  Future<void> deleteAll() => call('DELETE', '/api/v1/me/nearby-alerts');

  /// Only the rounded cell is sent.
  Future<PositionOutcome> report(double lat, double lng) async {
    final c = coarsen(lat, lng);
    return PositionOutcome.fromJson(await call('POST', '/api/v1/me/nearby-alerts/position', body: {'lat': c.lat, 'lng': c.lng}));
  }

  Future<List<Digest>> digests() async {
    final data = await call('GET', '/api/v1/notifications/my');
    final rows = data['notifications'];
    if (rows is! List) return const [];
    return [
      for (final r in rows.whereType<Map>())
        if (_s(r['template']) == digestTemplate && _s(r['body']).isNotEmpty) Digest.parse(_s(r['body'])),
    ];
  }
}
