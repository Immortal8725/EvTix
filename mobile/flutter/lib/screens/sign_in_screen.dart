import 'package:flutter/material.dart';

import '../logic/safety.dart';
import '../routes.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';
import 'auth/auth_flow.dart';

/// Sign in with the SMS code (also how a new number registers), a 6-digit passcode,
/// or this phone's fingerprint / face when it was turned on.
class SignInScreen extends StatefulWidget {
  const SignInScreen({super.key});

  @override
  State<SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends State<SignInScreen> {
  final _phone = TextEditingController();
  final _otp = TextEditingController();
  final _passcode = TextEditingController();
  var _method = 'sms';
  var _step = 'phone';
  var _busy = false;
  String? _bioPhone;
  var _note = 'We text a one-time code. It expires in 5 minutes and is never shown here.';

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    EvtixScope.of(context).session.unlock.enrolledPhone().then((p) {
      if (mounted && p != null) setState(() => _bioPhone = p);
    });
  }

  @override
  void dispose() {
    _phone.dispose();
    _otp.dispose();
    _passcode.dispose();
    super.dispose();
  }

  Future<void> _run(Future<void> Function() work) async {
    setState(() => _busy = true);
    try {
      await work();
    } catch (error) {
      if (mounted) setState(() => _note = scrubCode(error.toString()));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _send() => _run(() async {
        await EvtixScope.of(context).api.requestOtp(_phone.text.trim());
        if (!mounted) return;
        setState(() {
          _step = 'otp';
          _note = 'If this number can take SMS, a code is on the way. It expires in 5 minutes and is never shown here.';
        });
      });

  Future<void> _verify() => _run(() async {
        final r = await EvtixScope.of(context).api.verifyOtp(phone: _phone.text.trim(), otp: _otp.text.trim());
        if (mounted) await continueAfterSignIn(context, r);
      });

  Future<void> _withPasscode() => _run(() async {
        final r = await EvtixScope.of(context).api.passcodeLogin(_phone.text.trim(), _passcode.text.trim());
        if (mounted) await continueAfterSignIn(context, r);
      });

  Future<void> _withBiometrics() => _run(() async {
        final scope = EvtixScope.of(context);
        final token = await scope.session.unlock.unlock();
        if (token == null) {
          if (mounted) setState(() => _note = 'Not unlocked. Use the SMS code or your passcode.');
          return;
        }
        final r = await scope.api.refresh(token);
        if (mounted) await continueAfterSignIn(context, r);
      });

  @override
  Widget build(BuildContext context) {
    final sms = _method == 'sms';
    return Scaffold(
      appBar: AppBar(title: const Text('Sign in')),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: [
            const Kicker('Azantix'),
            const SizedBox(height: 8),
            const Display('Sign in or register with your phone', size: 34),
            const SizedBox(height: 12),
            const Text('New here? Your number and an SMS code create your account. One number holds all your roles.'),
            if (_bioPhone != null) ...[
              const SizedBox(height: 16),
              OutlinedButton.icon(
                key: const Key('sign-in-bio'),
                style: OutlinedButton.styleFrom(
                  minimumSize: const Size.fromHeight(52),
                  side: BorderSide(color: EvtixColors.gold),
                ),
                onPressed: _busy ? null : _withBiometrics,
                icon: Icon(Icons.fingerprint, color: EvtixColors.gold),
                label: Text('Unlock as $_bioPhone', style: TextStyle(color: EvtixColors.gold, fontWeight: FontWeight.w700)),
              ),
            ],
            const SizedBox(height: 16),
            SegmentedButton<String>(
              key: const Key('sign-in-method'),
              style: SegmentedButton.styleFrom(
                selectedBackgroundColor: EvtixColors.goldFill,
                selectedForegroundColor: EvtixColors.ink,
                foregroundColor: EvtixColors.paper,
                side: BorderSide(color: EvtixColors.line),
              ),
              segments: const [
                ButtonSegment(value: 'sms', label: Text('SMS code'), icon: Icon(Icons.sms_outlined)),
                ButtonSegment(value: 'passcode', label: Text('Passcode'), icon: Icon(Icons.pin_outlined)),
              ],
              selected: {_method},
              onSelectionChanged: (s) => setState(() {
                _method = s.first;
                _note = sms
                    ? 'Use the 6-digit passcode you set after registering.'
                    : 'We text a one-time code. It expires in 5 minutes and is never shown here.';
              }),
            ),
            const SizedBox(height: 14),
            TextField(
              controller: _phone,
              keyboardType: TextInputType.phone,
              autofillHints: const [AutofillHints.telephoneNumber],
              style: TextStyle(color: EvtixColors.paper),
              decoration: const InputDecoration(labelText: 'Mobile number', hintText: '08X XXX XXXX'),
            ),
            if (sms && _step == 'otp') ...[
              const SizedBox(height: 12),
              TextField(
                controller: _otp,
                keyboardType: TextInputType.number,
                autofillHints: const [AutofillHints.oneTimeCode],
                style: TextStyle(color: EvtixColors.paper),
                decoration: const InputDecoration(labelText: 'One-time code'),
              ),
            ],
            if (!sms) ...[
              const SizedBox(height: 12),
              TextField(
                key: const Key('sign-in-passcode'),
                controller: _passcode,
                obscureText: true,
                maxLength: 6,
                keyboardType: TextInputType.number,
                style: TextStyle(color: EvtixColors.paper, letterSpacing: 8),
                decoration: const InputDecoration(labelText: '6-digit passcode', counterText: ''),
              ),
            ],
            const SizedBox(height: 16),
            EvtixButton(
              label: !sms ? 'Sign in' : (_step == 'phone' ? 'Send code' : 'Verify and continue'),
              busy: _busy,
              onPressed: !sms ? _withPasscode : (_step == 'phone' ? _send : _verify),
            ),
            const SizedBox(height: 14),
            NoteText(_note),
            const SizedBox(height: 12),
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
