import 'package:flutter/material.dart';

import '../api/models.dart' show roleLabel;
import '../routes.dart';
import '../scope.dart';
import '../theme/brand.dart';

/// "Using: Role" with a clear Switch role button. Shown at the top of Account
/// and of every staff home so switching is never hidden behind a small icon.
/// The picker it opens lists only roles held on this number; the server re-checks.
class RoleSwitchBar extends StatelessWidget {
  const RoleSwitchBar({super.key});

  @override
  Widget build(BuildContext context) {
    final user = EvtixScope.of(context).session.user;
    if (user == null) return const SizedBox.shrink();
    final many = user.hasManyRoles;
    return Container(
      key: const Key('role-switch-bar'),
      padding: const EdgeInsets.fromLTRB(12, 6, 6, 6),
      decoration: BoxDecoration(
        color: EvtixColors.card,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: EvtixColors.gold.withValues(alpha: 0.6)),
      ),
      child: Row(children: [
        Icon(Icons.badge_outlined, color: EvtixColors.gold, size: 20),
        const SizedBox(width: 8),
        Expanded(
          child: Column(key: const Key('role-using'), crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
            Text('Using:', style: TextStyle(color: EvtixColors.paperMuted, fontSize: 12)),
            Text(roleLabel(user.role),
                maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(color: EvtixColors.paper, fontWeight: FontWeight.w800, fontSize: 15)),
          ]),
        ),
        FilledButton.icon(
          key: const Key('role-switch-button'),
          style: FilledButton.styleFrom(
            backgroundColor: EvtixColors.goldFill,
            foregroundColor: EvtixColors.ink,
            padding: const EdgeInsets.symmetric(horizontal: 10),
            visualDensity: VisualDensity.compact,
          ),
          onPressed: () => Navigator.of(context).pushNamed(Routes.roles),
          icon: const Icon(Icons.swap_horiz, size: 16),
          label: Text(many ? 'Switch role' : 'Roles', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
        ),
      ]),
    );
  }
}
