import 'package:flutter/material.dart';

import '../../logic/safety.dart';
import '../../routes.dart';
import '../../scope.dart';
import '../../theme/brand.dart';
import '../../theme/controls.dart';
import 'auth_flow.dart';

/// One-time registration after the first SMS code. The full name is then linked to this number for good.
class RegisterScreen extends StatefulWidget {
  const RegisterScreen({super.key});

  @override
  State<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends State<RegisterScreen> {
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _id = TextEditingController();
  var _busy = false;
  var _note = '';

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _id.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final name = _name.text.trim();
    if (!name.contains(' ')) {
      setState(() => _note = 'Enter your full name: first name and surname.');
      return;
    }
    setState(() => _busy = true);
    try {
      final scope = EvtixScope.of(context);
      final r = await scope.api.register(fullName: name, email: _email.text, idNumber: _id.text);
      await scope.session.adoptResult(r);
      if (!mounted) return;
      await afterRegistration(context);
    } catch (e) {
      if (mounted) setState(() => _note = scrubCode(e.toString()));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final phone = EvtixScope.of(context).session.user?.phone ?? '';
    return Scaffold(
      appBar: AppBar(title: const Text('Register')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            const Kicker('Step 1 of 3'),
            const SizedBox(height: 8),
            const Display('Welcome to Azantix', size: 34),
            const SizedBox(height: 10),
            Text(phone.isEmpty
                ? 'Your number is verified. Tell us who you are.'
                : 'Your number $phone is verified. Tell us who you are. Your full name stays linked to this number.'),
            const SizedBox(height: 18),
            TextField(
              key: const Key('reg-name'),
              controller: _name,
              textCapitalization: TextCapitalization.words,
              autofillHints: const [AutofillHints.name],
              style: TextStyle(color: EvtixColors.paper),
              decoration: const InputDecoration(labelText: 'Full name (required)', hintText: 'First name and surname'),
            ),
            const SizedBox(height: 12),
            TextField(
              key: const Key('reg-email'),
              controller: _email,
              keyboardType: TextInputType.emailAddress,
              autofillHints: const [AutofillHints.email],
              style: TextStyle(color: EvtixColors.paper),
              decoration: const InputDecoration(labelText: 'Email (optional)', hintText: 'For tickets and receipts'),
            ),
            const SizedBox(height: 12),
            TextField(
              key: const Key('reg-id'),
              controller: _id,
              textCapitalization: TextCapitalization.characters,
              style: TextStyle(color: EvtixColors.paper),
              decoration: const InputDecoration(labelText: 'SA ID or passport number (optional)'),
            ),
            const SizedBox(height: 8),
            Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Icon(Icons.lock_outline, size: 16, color: EvtixColors.gold),
              const SizedBox(width: 6),
              Expanded(
                child: Text(
                  'Stored encrypted under POPIA. Only used to verify age-restricted tickets and disputes. We only ever show the last 3 characters.',
                  style: TextStyle(color: EvtixColors.paperMuted, fontSize: 13),
                ),
              ),
            ]),
            const SizedBox(height: 18),
            EvtixButton(key: const Key('reg-save'), label: 'Create my account', busy: _busy, onPressed: _save),
            const SizedBox(height: 12),
            NoteText(_note),
            TextButton(
              onPressed: () => Navigator.of(context).pushNamed(Routes.privacy),
              child: Text('Privacy notice', style: TextStyle(color: EvtixColors.gold, fontWeight: FontWeight.w600)),
            ),
          ],
        ),
      ),
    );
  }
}
