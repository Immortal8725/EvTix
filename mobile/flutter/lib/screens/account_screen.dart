import 'package:flutter/material.dart';

import '../routes.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';

class AccountScreen extends StatelessWidget {
  const AccountScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final session = EvtixScope.of(context).session;
    final user = session.user;
    return Scaffold(
      appBar: AppBar(title: const Text('Account')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Display(user?.name ?? 'Buyer', size: 34),
          const SizedBox(height: 8),
          if (user != null) Text(user.phone),
          if (user != null && user.referralCode.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text('Your referral code · ${user.referralCode}', style: TextStyle(color: EvtixColors.gold)),
          ],
          const SizedBox(height: 16),
          const Kicker('Appearance'),
          const SizedBox(height: 8),
          Text('Gold is the default. Navy is the blue and violet theme.', style: TextStyle(color: EvtixColors.paperMuted)),
          const SizedBox(height: 8),
          Row(
            children: [
              Expanded(child: _ThemePick(label: 'Gold', value: 'gold')),
              const SizedBox(width: 8),
              Expanded(child: _ThemePick(label: 'Navy', value: 'navy')),
            ],
          ),
          const SizedBox(height: 16),
          EvtixButton(label: 'Stokvels', onPressed: () => Navigator.of(context).pushNamed(Routes.stokvels)),
          const SizedBox(height: 8),
          GhostButton(label: 'Privacy notice', onPressed: () => Navigator.of(context).pushNamed(Routes.privacy)),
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

class _ThemePick extends StatelessWidget {
  const _ThemePick({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final scope = EvtixScope.of(context);
    final selected = scope.theme.value == value;
    Future<void> save() async {
      await scope.theme.select(value);
      if (!scope.session.signedIn) return;
      final me = await scope.api.updateProfile(theme: value);
      await scope.session.refreshUser(me);
    }
    if (selected) return EvtixButton(label: label, onPressed: save);
    return GhostButton(label: label, onPressed: save);
  }
}
