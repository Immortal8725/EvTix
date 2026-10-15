/// Vendor trades. Mirrors VendorRules on the API, which is the only judge.
const vendorTrades = <String, String>{
  'sound': 'Sound and PA',
  'lighting': 'Lighting',
  'staging': 'Staging and rigging',
  'screens': 'Screens and AV',
  'security': 'Security company',
  'bar': 'Bar service',
  'catering': 'Catering',
  'decor': 'Décor and draping',
  'tents': 'Tents and marquees',
  'toilets': 'Mobile toilets',
  'power': 'Generators and power',
  'transport': 'Transport and shuttles',
  'cleaning': 'Cleaning and waste',
  'medical': 'Medical standby',
  'media': 'Photo and video studio',
};

String tradeLabel(String id) => vendorTrades[id] ?? id;

/// Counts only: vendors never see each other's names or prices.
String quotesLabel(int n) => n == 0 ? 'No quotes yet' : '$n quote${n == 1 ? '' : 's'} in';

String bidStatusLabel(String s) => switch (s) {
      'rejected' => 'not chosen',
      'pending' => 'held',
      'released' => 'released to you',
      _ => s,
    };

/// Client hint for a quote; the API re-checks.
String? quoteProblem(String raw) {
  final v = num.tryParse(raw.replaceAll(RegExp(r'[R\s,]'), ''));
  if (v == null) return 'Enter your price in rand';
  if (v <= 0 || v > 10000000) return 'Your quote must be between R1 and R10 000 000';
  return null;
}
