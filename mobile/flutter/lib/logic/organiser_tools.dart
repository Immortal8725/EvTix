// Helpers for the organiser tools in the app. The API re-checks every rule.

String promoLabel(String type, Object? value) {
  final v = value is num ? value : num.tryParse('$value') ?? 0;
  final shown = v == v.roundToDouble() ? v.round().toString() : v.toStringAsFixed(2);
  return type == 'percent' ? '$shown% off' : 'R$shown off';
}

String promoUsage(Object? used, Object? max) {
  final u = used is num ? used.toInt() : int.tryParse('$used') ?? 0;
  final m = max is num ? max.toInt() : int.tryParse('${max ?? ''}');
  return m == null ? '$u used' : '$u of $m used';
}

/// Mirrors GrowthService: code of 3+ characters, percent up to 50, positive value.
String? promoProblem({required String code, required String type, required String value}) {
  final c = code.trim();
  if (c.length < 3) return 'Code must be at least 3 characters';
  if (!RegExp(r'^[A-Za-z0-9_-]+$').hasMatch(c)) return 'Use letters, numbers, - or _ only';
  final v = num.tryParse(value.trim());
  if (v == null || v <= 0) return 'Enter a discount above zero';
  if (type == 'percent' && v > 50) return 'Percent codes cap at 50%';
  return null;
}

/// 0..1 for the occupancy bar; never divides by zero.
double occupancy(Object? scanned, Object? capacity) {
  final s = scanned is num ? scanned : num.tryParse('$scanned') ?? 0;
  final c = capacity is num ? capacity : num.tryParse('$capacity') ?? 0;
  if (c <= 0) return 0;
  return (s / c).clamp(0, 1).toDouble();
}

/// One origin per line, https only, de-duplicated.
List<String> originsFrom(String text) {
  final out = <String>[];
  for (final line in text.split('\n')) {
    final o = line.trim().replaceAll(RegExp(r'/+$'), '');
    if (o.isEmpty || out.contains(o)) continue;
    out.add(o);
  }
  return out;
}

String? originsProblem(List<String> origins) {
  for (final o in origins) {
    if (!RegExp(r'^https://[A-Za-z0-9.-]+(:\d+)?$').hasMatch(o)) return '$o must be like https://yoursite.co.za';
  }
  return null;
}

const briefTrades = <String, String>{'sound': 'Sound', 'security': 'Security', 'lighting': 'Lighting', 'bar': 'Bar'};

String scanResultLabel(String r) => switch (r) {
      'valid' || 'ok' || 'admitted' => 'Admitted',
      'duplicate' => 'Already scanned',
      'invalid' => 'Invalid',
      _ => r,
    };
