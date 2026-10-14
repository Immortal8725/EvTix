import 'package:flutter/material.dart';

import '../../logic/staff_mode.dart';
import '../../routes.dart';
import '../../scope.dart';
import '../../theme/brand.dart';
import 'admin_mode.dart';
import 'crew_mode.dart';
import 'organiser_mode.dart';

/// Home for signed-in organisers, admins, super admins and crew. Buyers never see it.
class StaffShell extends StatelessWidget {
  const StaffShell({super.key, required this.mode, required this.onBuyerView, this.body});

  final StaffMode mode;
  final VoidCallback onBuyerView;

  /// Test hook: a prebuilt body (used for screenshots).
  final Widget? body;

  @override
  Widget build(BuildContext context) {
    final name = EvtixScope.of(context).session.user?.name ?? '';
    return Scaffold(
      appBar: AppBar(
        title: Text('Azantix · ${modeLabel(mode)}'),
        actions: [
          IconButton(tooltip: 'Buyer app', onPressed: onBuyerView, icon: const Icon(Icons.local_activity_outlined)),
          TextButton(
            onPressed: () => Navigator.of(context).pushNamed(Routes.account),
            child: Text(name.isEmpty ? 'Account' : name, style: const TextStyle(color: EvtixColors.gold, fontWeight: FontWeight.w700)),
          ),
        ],
      ),
      body: body ??
          switch (mode) {
            StaffMode.organiser => const OrganiserHome(),
            StaffMode.admin => const AdminHome(superAdmin: false),
            StaffMode.superAdmin => const AdminHome(superAdmin: true),
            StaffMode.crew => const CrewHome(),
            StaffMode.buyer => const SizedBox.shrink(),
          },
    );
  }
}
