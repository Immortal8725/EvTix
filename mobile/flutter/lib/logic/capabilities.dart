import '../api/models.dart';
import 'staff_mode.dart';

/// Tools an account can open, from every role granted to the number, not from a chosen "active" role.
/// Everyone uses one Azantix account; these only decide which extra actions appear on Account.
List<String> heldRoles(UserProfile? user) {
  if (user == null) return const [];
  final all = <String>{user.role.toLowerCase(), ...user.roles.map((r) => r.toLowerCase())}..removeWhere((r) => r.isEmpty);
  return all.toList();
}

bool _holds(UserProfile? user, List<String> wanted) => heldRoles(user).any(wanted.contains);

const _organiser = ['organizer', 'organiser'];
const _admin = ['admin', 'super_admin'];

bool hasOrganiserTools(UserProfile? user) => _holds(user, [..._organiser, ..._admin]);
bool hasAdminTools(UserProfile? user) => _holds(user, _admin);

/// One direct action on Account that opens a tool.
class ToolAction {
  const ToolAction(this.role, this.label, this.mode);
  /// Role the token is moved to (quietly) before the tool opens, because the server checks the token's role.
  final String role;
  final String label;
  final StaffMode mode;
}

/// Extra tools for this account, in a stable order. Empty for an everyday account.
List<ToolAction> toolActionsFor(UserProfile? user) {
  if (user == null) return const [];
  final held = heldRoles(user);
  final out = <ToolAction>[];
  if (held.contains('organizer') || held.contains('organiser')) {
    out.add(const ToolAction('organizer', 'Organiser Dashboard', StaffMode.organiser));
  } else if (hasAdminTools(user)) {
    out.add(const ToolAction('admin', 'Organiser Dashboard', StaffMode.organiser));
  }
  if (held.contains('super_admin')) {
    out.add(const ToolAction('super_admin', 'Admin & BI', StaffMode.superAdmin));
  } else if (held.contains('admin')) {
    out.add(const ToolAction('admin', 'Admin & BI', StaffMode.admin));
  }
  if (held.contains('crew')) out.add(const ToolAction('crew', 'Crew shifts', StaffMode.crew));
  if (held.contains('vendor')) out.add(const ToolAction('vendor', 'Vendor dashboard', StaffMode.vendor));
  if (held.contains('affiliate')) out.add(const ToolAction('affiliate', 'Affiliate dashboard', StaffMode.affiliate));
  if (held.contains('ambassador')) out.add(const ToolAction('ambassador', 'Ambassador dashboard', StaffMode.ambassador));
  return out;
}

/// The role to move the token to before opening [tool], or null if the current token already works.
String? roleToActivate(UserProfile? user, ToolAction tool) {
  if (user == null) return tool.role;
  final active = user.role.toLowerCase();
  if (tool.mode == StaffMode.organiser && [..._organiser, ..._admin].contains(active)) return null;
  if ((tool.mode == StaffMode.admin || tool.mode == StaffMode.superAdmin) && _admin.contains(active)) {
    // A plain admin token cannot use super admin endpoints; move up when the number holds super admin.
    if (tool.mode == StaffMode.superAdmin && active != 'super_admin') return 'super_admin';
    return null;
  }
  if (modeForRole(active) == tool.mode) return null;
  return tool.role;
}
