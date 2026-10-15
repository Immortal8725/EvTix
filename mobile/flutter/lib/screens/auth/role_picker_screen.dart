import 'package:flutter/material.dart';

import '../../api/models.dart';
import '../../logic/safety.dart';
import '../../routes.dart';
import '../../scope.dart';
import '../../theme/brand.dart';
import '../../theme/controls.dart';

const _roleIcons = {
  'buyer': Icons.local_activity_outlined,
  'organizer': Icons.event_available_outlined,
  'crew': Icons.engineering_outlined,
  'vendor': Icons.storefront_outlined,
  'staff': Icons.qr_code_scanner,
  'scanner': Icons.qr_code_scanner,
  'supervisor': Icons.shield_outlined,
  'admin': Icons.admin_panel_settings_outlined,
  'super_admin': Icons.verified_user_outlined,
};

const _roleNotes = {
  'buyer': 'Find events and keep your tickets',
  'organizer': 'Create events, sell tickets, see sales',
  'crew': 'Your shifts and hire requests',
  'vendor': 'Quote on event briefs',
  'admin': 'Applications, reports and lookups',
  'super_admin': 'Payouts, settings, admins and roles',
};

/// Shows only the roles a super admin has granted to this number. The server
/// re-checks the choice and issues a token for that role only.
class RolePickerScreen extends StatefulWidget {
  const RolePickerScreen({super.key, this.afterSignIn = false});
  final bool afterSignIn;

  @override
  State<RolePickerScreen> createState() => _RolePickerScreenState();
}

class _RolePickerScreenState extends State<RolePickerScreen> {
  String? _busy;
  var _note = '';

  Future<void> _pick(String role) async {
    final scope = EvtixScope.of(context);
    setState(() => _busy = role);
    try {
      final r = await scope.api.switchRole(role);
      await scope.session.adoptResult(r);
      if (mounted) Navigator.of(context).popUntil((route) => route.isFirst);
    } catch (e) {
      if (mounted) setState(() => _note = scrubCode(e.toString()));
    } finally {
      if (mounted) setState(() => _busy = null);
    }
  }

  Future<void> _ask(List<String> held) async {
    final options = roleLabels.keys.where((r) => r != 'buyer' && !held.contains(r)).toList();
    final role = await showModalBottomSheet<String>(
      context: context,
      builder: (ctx) => SafeArea(
        child: ListView(shrinkWrap: true, children: [
          const ListTile(title: Text('Ask for a role'), subtitle: Text('A super admin reviews every request.')),
          for (final r in options) ListTile(title: Text(roleLabel(r)), onTap: () => Navigator.pop(ctx, r)),
        ]),
      ),
    );
    if (role == null || !mounted) return;
    try {
      await EvtixScope.of(context).api.requestRole(role);
      if (mounted) setState(() => _note = 'Request sent. A super admin will review it. Track it under My applications.');
    } catch (e) {
      if (mounted) setState(() => _note = scrubCode(e.toString()));
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = EvtixScope.of(context).session.user;
    final roles = user?.roles ?? const ['buyer'];
    final active = user?.role ?? 'buyer';
    final first = (user?.firstName.isNotEmpty ?? false) ? user!.firstName : (user?.name ?? '');
    return Scaffold(
      appBar: AppBar(title: Text(widget.afterSignIn ? 'Choose a role' : 'Switch role')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            Display(first.isEmpty ? 'How are you using Azantix today?' : 'Hi $first, how are you using Azantix today?', size: 28),
            const SizedBox(height: 8),
            Text('One number, ${roles.length} roles. You can switch any time from your account.',
                style: TextStyle(color: EvtixColors.paperMuted)),
            const SizedBox(height: 18),
            for (final r in roles)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Material(
                  color: EvtixColors.card,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(14),
                    side: BorderSide(color: r == active ? EvtixColors.gold : EvtixColors.line, width: r == active ? 2 : 1),
                  ),
                  child: ListTile(
                    key: Key('role-$r'),
                    contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
                    leading: Icon(_roleIcons[r] ?? Icons.badge_outlined, color: EvtixColors.gold),
                    title: Text(roleLabel(r), style: TextStyle(color: EvtixColors.paper, fontWeight: FontWeight.w700)),
                    subtitle: Text(_roleNotes[r] ?? '', style: TextStyle(color: EvtixColors.paperMuted)),
                    trailing: _busy == r
                        ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                        : r == active
                            ? Text('CURRENT', style: TextStyle(color: EvtixColors.gold, fontSize: 11, fontWeight: FontWeight.w800))
                            : Icon(Icons.chevron_right, color: EvtixColors.paperMuted),
                    onTap: _busy == null ? () => _pick(r) : null,
                  ),
                ),
              ),
            const SizedBox(height: 6),
            TextButton.icon(
              key: const Key('role-ask'),
              onPressed: () => _ask(roles),
              icon: Icon(Icons.add, color: EvtixColors.gold),
              label: Text('Ask for another role', style: TextStyle(color: EvtixColors.gold, fontWeight: FontWeight.w600)),
            ),
            TextButton.icon(
              key: const Key('role-applications'),
              onPressed: () => Navigator.of(context).pushNamed(Routes.applications),
              icon: Icon(Icons.fact_check_outlined, color: EvtixColors.gold),
              label: Text('My applications', style: TextStyle(color: EvtixColors.gold, fontWeight: FontWeight.w600)),
            ),
            NoteText(_note),
          ],
        ),
      ),
    );
  }
}
