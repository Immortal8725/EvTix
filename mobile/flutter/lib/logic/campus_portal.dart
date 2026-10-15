/// Campus portal helpers. The server enforces every rule; these only shape the screens.
library;

String societyStatusText(String s) => switch (s) {
      'pending' => 'Waiting for review',
      'approved' => 'Approved',
      'rejected' => 'Not approved',
      'suspended' => 'Suspended',
      _ => s,
    };

/// Admin moves per status; mirrors CampusRules.next on the server.
List<String> societyActions(String status) => switch (status) {
      'pending' => const ['approve', 'reject'],
      'approved' => const ['suspend'],
      'suspended' => const ['restore'],
      _ => const [],
    };

bool societyNeedsReason(String action) => action == 'reject' || action == 'suspend';

const societyActionLabels = {'approve': 'Approve', 'reject': 'Reject', 'suspend': 'Suspend', 'restore': 'Restore'};

String? societyNameProblem(String raw) {
  final n = raw.trim().replaceAll(RegExp(r'\s+'), ' ');
  if (n.length < 3 || n.length > 80) return 'Society names are 3 to 80 characters.';
  if (!RegExp(r'\p{L}', unicode: true).hasMatch(n)) return 'Society names need letters.';
  return null;
}

String ambassadorLink(String site, String code, {String? slug}) {
  final base = site.replaceAll(RegExp(r'/+$'), '');
  final c = Uri.encodeComponent(code);
  return slug == null ? '$base/campus?ref=$c' : '$base/events/$slug?ref=$c';
}
