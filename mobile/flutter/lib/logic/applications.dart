/// Helpers for "My applications": organiser, crew, vendor and other role requests.
library;

const askableRoles = ['organizer', 'crew', 'vendor'];

String applicationStatusText(String status) => switch (status) {
      'approved' => 'Approved',
      'declined' => 'Declined',
      _ => 'In review',
    };

enum AppAction { none, switchRole, resendOrganiser, askAgain }

AppAction applicationAction(Map<String, dynamic> a) {
  final status = '${a['status']}';
  if (status == 'approved') return AppAction.switchRole;
  if (status == 'declined' && a['canReapply'] == true) {
    return a['role'] == 'organizer' ? AppAction.resendOrganiser : AppAction.askAgain;
  }
  return AppAction.none;
}

/// Roles still worth offering: not held and with no application card (a declined card has its own "Ask again").
List<String> stillAskable(List<Map<String, dynamic>> apps, List<String> held) {
  final open = apps.map((a) => '${a['role']}').toSet();
  return askableRoles.where((r) => !held.contains(r) && !open.contains(r)).toList();
}

/// "15 Oct 2026" from an ISO timestamp, or ''.
String dayLabel(Object? iso) {
  final d = DateTime.tryParse('${iso ?? ''}')?.toLocal();
  if (d == null) return '';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return '${d.day} ${months[d.month - 1]} ${d.year}';
}

/// A decline reason the reviewer typed must be usable by the applicant (mirrors the API rule).
String? declineReasonProblem(String? reason) {
  final r = (reason ?? '').trim();
  if (r.length < 5) return 'Give the applicant a reason (at least 5 characters)';
  if (r.length > 300) return 'Keep the reason under 300 characters';
  return null;
}
