import 'package:flutter/material.dart';

import '../../scope.dart';
import '../../theme/brand.dart';
import '../../theme/controls.dart';
import 'auth_flow.dart';

/// Offer fingerprint / face unlock. It unlocks a refresh token stored in secure storage on
/// this phone only; the server still checks the token and every role.
class BiometricScreen extends StatefulWidget {
  const BiometricScreen({super.key, this.onboarding = true});
  final bool onboarding;

  @override
  State<BiometricScreen> createState() => _BiometricScreenState();
}

class _BiometricScreenState extends State<BiometricScreen> {
  var _busy = false;
  var _note = '';

  Future<void> _turnOn() async {
    setState(() => _busy = true);
    final session = EvtixScope.of(context).session;
    final ok = await session.unlock.enrol(session.user?.phone ?? '', session.refreshToken);
    if (!mounted) return;
    setState(() => _busy = false);
    if (!ok) {
      setState(() => _note = 'Fingerprint or face wasn’t confirmed. You can turn this on later in Account.');
      return;
    }
    await _done();
  }

  Future<void> _done() async {
    if (widget.onboarding) {
      await finishSignIn(context);
    } else {
      Navigator.of(context).pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Fingerprint or face')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            if (widget.onboarding) const Kicker('Step 3 of 3'),
            const SizedBox(height: 8),
            const Display('Unlock with your fingerprint or face', size: 32),
            const SizedBox(height: 24),
            Center(
              child: Container(
                key: const Key('bio-icon'),
                width: 128,
                height: 128,
                decoration: BoxDecoration(shape: BoxShape.circle, color: EvtixColors.card, border: Border.all(color: EvtixColors.gold, width: 2)),
                child: Icon(Icons.fingerprint, size: 76, color: EvtixColors.gold),
              ),
            ),
            const SizedBox(height: 24),
            const Text('Next time, open Azantix with the fingerprint or face already set up on this phone. '
                'Azantix never sees your fingerprint or face; your phone checks it and unlocks your sign-in.'),
            const SizedBox(height: 20),
            EvtixButton(key: const Key('bio-on'), label: 'Turn on', busy: _busy, onPressed: _turnOn),
            TextButton(
              key: const Key('bio-skip'),
              onPressed: _done,
              child: Text('Not now', style: TextStyle(color: EvtixColors.gold, fontWeight: FontWeight.w600)),
            ),
            NoteText(_note),
          ],
        ),
      ),
    );
  }
}
