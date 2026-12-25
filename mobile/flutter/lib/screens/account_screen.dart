import 'auth/biometric_screen.dart';
import 'auth/passcode_setup_screen.dart';
import 'package:flutter/material.dart';

import '../routes.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';
import '../theme/theme_mode.dart';
import '../logic/capabilities.dart';
import 'tool_screen.dart';
import '../l10n/lang.dart';

class AccountScreen extends StatelessWidget {
  const AccountScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final session = EvtixScope.of(context).session;
    final user = session.user;
    return Scaffold(
      appBar: AppBar(title: Text(context.tr.accountTitle)),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          const LanguagePicker(),
          const SizedBox(height: 16),
          Display(user?.name ?? 'Explorer', size: 34),
          const SizedBox(height: 8),
          if (user != null) Text(user.phone),
          if (user != null && user.referralCode.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text('Your referral code · ${user.referralCode}', style: TextStyle(color: EvtixColors.gold)),
          ],
          const SizedBox(height: 20),
          if (user != null) ...[
            if (toolActionsFor(user).isNotEmpty) ...[
              const Kicker('Your tools'),
              const SizedBox(height: 8),
              for (final tool in toolActionsFor(user)) ...[
                GhostButton(
                  key: Key('account-tool-${tool.mode.name}'),
                  label: tool.label,
                  onPressed: () => openTool(context, tool),
                ),
                const SizedBox(height: 8),
              ],
            ] else ...[
              const Kicker('Hosting'),
              const SizedBox(height: 8),
              GhostButton(
                key: const Key('account-host'),
                label: 'Host an event',
                onPressed: () => Navigator.of(context).pushNamed(Routes.applications),
              ),
              const SizedBox(height: 8),
            ],
          ],
          const Kicker('Sign-in and security'),
          const SizedBox(height: 8),
          GhostButton(
            key: const Key('account-applications'),
            label: 'My applications',
            onPressed: () => Navigator.of(context).pushNamed(Routes.applications),
          ),
          const SizedBox(height: 8),
          GhostButton(
            label: (user?.hasPasscode ?? false) ? 'Change passcode' : 'Set a passcode',
            onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const PasscodeSetupScreen())),
          ),
          const SizedBox(height: 8),
          GhostButton(
            label: 'Fingerprint or face unlock',
            onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const BiometricScreen(onboarding: false))),
          ),
          const SizedBox(height: 20),
          const Kicker('Messages'),
          const SizedBox(height: 8),
          GhostButton(
            key: const Key('account-nearby-alerts'),
            label: 'Nearby alerts when I travel',
            onPressed: () => Navigator.of(context).pushNamed(Routes.nearbyAlerts),
          ),
          const SizedBox(height: 20),
          const Kicker('Registers and entry'),
          const SizedBox(height: 8),
          GhostButton(
            key: const Key('account-student'),
            label: 'My student details',
            onPressed: () => Navigator.of(context).pushNamed(Routes.studentProfile),
          ),
          const SizedBox(height: 8),
          GhostButton(
            key: const Key('account-lost-phone'),
            label: 'Lost phone entry (ID + backup code)',
            onPressed: () => Navigator.of(context).pushNamed(Routes.lostPhone),
          ),
          const SizedBox(height: 8),
          GhostButton(
            key: const Key('account-scan-register'),
            label: 'Scan to sign a register',
            onPressed: () => Navigator.of(context).pushNamed(Routes.checkIn),
          ),
          const SizedBox(height: 20),
          const Kicker('Appearance'),
          const SizedBox(height: 8),
          const AppearanceSwitch(),
          const SizedBox(height: 20),
          EvtixButton(label: 'Stokvels', onPressed: () => Navigator.of(context).pushNamed(Routes.stokvels)),
          const SizedBox(height: 8),
          GhostButton(label: 'Privacy notice', onPressed: () => Navigator.of(context).pushNamed(Routes.privacy)),
          const SizedBox(height: 8),
          GhostButton(label: 'Terms of use', onPressed: () => Navigator.of(context).pushNamed(Routes.terms)),
          const SizedBox(height: 8),
          GhostButton(
            key: const Key('account-delete-data'),
            label: 'Delete my account and data',
            onPressed: () => Navigator.of(context).pushNamed(Routes.deleteData),
          ),
          const SizedBox(height: 8),
          GhostButton(
            label: 'Sign out',
            onPressed: () async {
              await session.signOut();
              if (context.mounted) Navigator.of(context).popUntil((route) => route.isFirst);
            },
          ),
        ],
      ),
    );
  }
}
