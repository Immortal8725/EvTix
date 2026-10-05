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
            Text('Your referral code · ${user.referralCode}', style: const TextStyle(color: EvtixColors.gold)),
          ],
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
