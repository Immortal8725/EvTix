/// Affiliate helpers shared by the dashboard and the super admin screen. The server decides everything.
library;

import 'staff_mode.dart' show asNum;

String affiliateLink(String site, String code, {String? slug}) {
  final base = site.replaceAll(RegExp(r'/+$'), '');
  final c = Uri.encodeQueryComponent(code);
  return slug == null ? '$base/?ref=$c' : '$base/events/$slug?ref=$c';
}

String conversion(Object? orders, Object? clicks) {
  final c = asNum(clicks);
  if (c <= 0) return '–';
  return '${((asNum(orders) / c) * 1000).round() / 10}%';
}

/// Why the payout button is off, or null when a payout can be requested.
String? payoutBlocker(Map<String, dynamic> d) {
  final bank = (d['bank'] as Map?)?['status']?.toString() ?? 'missing';
  if (d['status'] != 'active') return 'Your affiliate account is paused.';
  if (asNum(d['inPayout']) > 0) return 'A payout is already on its way.';
  if (bank != 'verified') return bank == 'pending_check' ? 'We’re checking your bank account.' : 'Add your bank account first.';
  if (asNum(d['available']) < asNum(d['minPayout'])) return 'Payouts open once R${asNum(d['minPayout']).toStringAsFixed(0)} is available.';
  return null;
}

String payoutStatusText(String s) => switch (s) {
      'requested' => 'Requested',
      'approved' => 'Approved',
      'held' => 'On hold',
      'paid' => 'Paid',
      'rejected' => 'Rejected',
      _ => s,
    };

String bankStatusText(String s) => switch (s) {
      'missing' => 'Not added',
      'pending_check' => 'Being checked',
      'verified' => 'Verified',
      'rejected' => 'Rejected',
      _ => s,
    };

/// Super admin actions offered for a payout in this status (mirrors the API's allowed moves).
List<String> payoutActions(String status) => switch (status) {
      'requested' => const ['approve', 'hold', 'reject'],
      'approved' => const ['paid', 'hold', 'reject'],
      'held' => const ['release', 'reject'],
      _ => const [],
    };

const affiliateBanks = [
  'Absa', 'African Bank', 'Bidvest Bank', 'Capitec', 'Capitec Business', 'Discovery Bank', 'FNB', 'Investec', 'Nedbank',
  'Old Mutual', 'Standard Bank', 'TymeBank',
];

/// The API stores bank names in lower case; show them the way the bank writes them.
String bankLabel(Object? name) {
  final n = '${name ?? ''}';
  return affiliateBanks.firstWhere((b) => b.toLowerCase() == n.toLowerCase(), orElse: () => n);
}
