import 'package:flutter/material.dart';

import '../../logic/staff_mode.dart';
import '../../routes.dart';
import '../../scope.dart';
import '../../theme/brand.dart';
import 'admin_mode.dart';
import 'affiliate_mode.dart';
import 'ambassador_mode.dart';
import 'crew_mode.dart';
import 'vendor_mode.dart';
import 'organiser_mode.dart';

/// Organiser, admin, super admin, crew, vendor, affiliate and ambassador tools, opened
/// from Account as a direct action. Everyday users never see it, and it shows no role switcher.
class StaffShell extends StatelessWidget {
  const StaffShell({super.key, required this.mode, this.body});

  final StaffMode mode;

  /// Test hook: a prebuilt body (used for screenshots).
  final Widget? body;

  @override
  Widget build(BuildContext context) {
    final name = EvtixScope.of(context).session.user?.name ?? '';
    return Scaffold(
      appBar: AppBar(
        toolbarHeight: 52,
        titleSpacing: 16,
        title: const Text('Azantix', style: TextStyle(fontSize: 20), overflow: TextOverflow.ellipsis),
        actions: [
          IconButton(
            tooltip: name.isEmpty ? 'Account' : name,
            onPressed: () => Navigator.of(context).pushNamed(Routes.account),
            icon: const Icon(Icons.account_circle_outlined),
          ),
        ],
      ),
      body: Column(children: [
        Expanded(
          child: body ??
          switch (mode) {
            StaffMode.organiser => const OrganiserHome(),
            StaffMode.admin => const AdminHome(key: ValueKey('admin'), superAdmin: false),
            StaffMode.superAdmin => const AdminHome(key: ValueKey('super'), superAdmin: true),
            StaffMode.crew => const CrewHome(),
            StaffMode.vendor => const VendorHome(),
            StaffMode.affiliate => const AffiliateHome(),
            StaffMode.ambassador => const AmbassadorHome(),
            StaffMode.buyer => const SizedBox.shrink(),
          },
        ),
      ]),
    );
  }
}

/// Small pill naming the staff role. Gold fill with an ink label in both themes.
class RoleBadge extends StatelessWidget {
  const RoleBadge(this.mode, {super.key});
  final StaffMode mode;

  @override
  Widget build(BuildContext context) {
    return Container(
      key: const Key('role-badge'),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: mode == StaffMode.superAdmin ? EvtixColors.emberFill : EvtixColors.goldFill,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        modeLabel(mode).toUpperCase(),
        style: TextStyle(color: EvtixColors.ink, fontSize: 11, fontWeight: FontWeight.w800, letterSpacing: 1.1, fontFamily: 'Outfit'),
      ),
    );
  }
}
