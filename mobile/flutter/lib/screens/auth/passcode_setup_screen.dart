import 'package:flutter/material.dart';

import '../../logic/safety.dart';
import '../../scope.dart';
import '../../theme/brand.dart';
import '../../theme/controls.dart';
import 'auth_flow.dart';

/// Set (or change) a 6-digit passcode for quicker sign-in. The server hashes it with bcrypt.
class PasscodeSetupScreen extends StatefulWidget {
  const PasscodeSetupScreen({super.key, this.onboarding = false});
  final bool onboarding;

  @override
  State<PasscodeSetupScreen> createState() => _PasscodeSetupScreenState();
}

/// 1-2-3-4-5-6 style runs, up or down.
bool _isRun(String a) {
  final d = a.codeUnits;
  bool step(int k) => [for (var i = 1; i < d.length; i++) d[i] - d[i - 1] == k].every((x) => x);
  return step(1) || step(-1);
}

String? passcodeProblem(String a, String b) {
  if (!RegExp(r'^\d{6}$').hasMatch(a)) return 'Use exactly 6 digits.';
  if (a.split('').toSet().length == 1 || _isRun(a)) {
    return 'That passcode is too easy to guess. Choose another.';
  }
  if (a != b) return 'The two passcodes don’t match.';
  return null;
}

class _PasscodeSetupScreenState extends State<PasscodeSetupScreen> {
  final _a = TextEditingController();
  final _b = TextEditingController();
  var _busy = false;
  var _note = '';

  @override
  void dispose() {
    _a.dispose();
    _b.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final problem = passcodeProblem(_a.text.trim(), _b.text.trim());
    if (problem != null) {
      setState(() => _note = problem);
      return;
    }
    setState(() => _busy = true);
    try {
      final scope = EvtixScope.of(context);
      final me = await scope.api.setPasscode(_a.text.trim());
      await scope.session.refreshUser(me);
      if (!mounted) return;
      if (widget.onboarding) {
        await afterPasscode(context);
      } else {
        Navigator.of(context).pop();
      }
    } catch (e) {
      if (mounted) setState(() => _note = scrubCode(e.toString()));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Widget _field(Key key, TextEditingController c, String label) => TextField(
        key: key,
        controller: c,
        obscureText: true,
        maxLength: 6,
        keyboardType: TextInputType.number,
        textAlign: TextAlign.center,
        style: TextStyle(color: EvtixColors.paper, fontSize: 26, letterSpacing: 14),
        decoration: InputDecoration(labelText: label, counterText: ''),
      );

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Passcode')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            if (widget.onboarding) const Kicker('Step 2 of 3'),
            const SizedBox(height: 8),
            const Display('Set a 6-digit passcode', size: 32),
            const SizedBox(height: 10),
            const Text('Sign in with this passcode instead of waiting for an SMS. Five wrong tries locks it for 30 minutes; the SMS code always works.'),
            const SizedBox(height: 18),
            _field(const Key('pc-a'), _a, 'Passcode'),
            const SizedBox(height: 12),
            _field(const Key('pc-b'), _b, 'Type it again'),
            const SizedBox(height: 18),
            EvtixButton(key: const Key('pc-save'), label: 'Save passcode', busy: _busy, onPressed: _save),
            if (widget.onboarding)
              TextButton(
                key: const Key('pc-skip'),
                onPressed: () => afterPasscode(context),
                child: Text('Skip for now', style: TextStyle(color: EvtixColors.gold, fontWeight: FontWeight.w600)),
              ),
            NoteText(_note),
          ],
        ),
      ),
    );
  }
}
