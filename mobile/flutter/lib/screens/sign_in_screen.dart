import 'package:flutter/material.dart';

import '../logic/safety.dart';
import '../routes.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';

class SignInScreen extends StatefulWidget {
  const SignInScreen({super.key});

  @override
  State<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends State<SignInScreen> {
  final _phone = TextEditingController();
  final _otp = TextEditingController();
  final _first = TextEditingController();
  final _last = TextEditingController();
  var _step = 'phone';
  var _busy = false;
  var _note = 'We text a one-time code. It expires in 5 minutes and is never shown here.';

  @override
  void dispose() {
    _phone.dispose();
    _otp.dispose();
    _first.dispose();
    _last.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    setState(() => _busy = true);
    try {
      await EvtixScope.of(context).api.requestOtp(_phone.text.trim());
      if (!mounted) return;
      setState(() {
        _step = 'otp';
        _note = 'If this number can take SMS, a code is on the way. It expires in 5 minutes and is never shown here.';
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _verify() async {
    setState(() => _busy = true);
    try {
      final scope = EvtixScope.of(context);
      final result = await scope.api.verifyOtp(
        phone: _phone.text.trim(),
        otp: _otp.text.trim(),
        firstName: _first.text,
        lastName: _last.text,
      );
      await scope.session.adopt(result.accessToken, result.user);
      if (!mounted) return;
      if (Navigator.of(context).canPop()) Navigator.of(context).pop();
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Sign in')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            const Kicker('Azantix'),
            const SizedBox(height: 8),
            const Display('Sign in with your phone', size: 36),
            const SizedBox(height: 12),
            const Text('South African, Nigerian, and Kenyan mobile numbers. The code is sent by SMS. This screen never shows it.'),
            const SizedBox(height: 18),
            TextField(
              controller: _phone,
              keyboardType: TextInputType.phone,
              autofillHints: const [AutofillHints.telephoneNumber],
              style: const TextStyle(color: EvtixColors.paper),
              decoration: const InputDecoration(labelText: 'Mobile number', hintText: '08X XXX XXXX'),
            ),
            if (_step == 'otp') ...[
              const SizedBox(height: 12),
              TextField(
                controller: _otp,
                keyboardType: TextInputType.number,
                autofillHints: const [AutofillHints.oneTimeCode],
                style: const TextStyle(color: EvtixColors.paper),
                decoration: const InputDecoration(labelText: 'One-time code'),
              ),
              const SizedBox(height: 12),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _first,
                      textCapitalization: TextCapitalization.words,
                      style: const TextStyle(color: EvtixColors.paper),
                      decoration: const InputDecoration(labelText: 'First name'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: TextField(
                      controller: _last,
                      textCapitalization: TextCapitalization.words,
                      style: const TextStyle(color: EvtixColors.paper),
                      decoration: const InputDecoration(labelText: 'Last name'),
                    ),
                  ),
                ],
              ),
            ],
            const SizedBox(height: 16),
            EvtixButton(label: _step == 'phone' ? 'Send code' : 'Verify and enter', busy: _busy, onPressed: _step == 'phone' ? _send : _verify),
            const SizedBox(height: 14),
            NoteText(_note),
            const SizedBox(height: 12),
            TextButton(
              onPressed: () => Navigator.of(context).pushNamed(Routes.privacy),
              child: const Text('Privacy notice', style: TextStyle(color: EvtixColors.gold, fontWeight: FontWeight.w600)),
            ),
          ],
        ),
      ),
    );
  }
}
