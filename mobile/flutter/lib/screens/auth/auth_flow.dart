import 'package:flutter/material.dart';

import '../../api/models.dart';
import '../../scope.dart';
import 'biometric_screen.dart';
import 'passcode_setup_screen.dart';
import 'register_screen.dart';
import 'role_picker_screen.dart';

/// After any successful sign-in: register once, then pick a role if the number holds more than one.
Future<void> continueAfterSignIn(BuildContext context, AuthResult result) async {
  final session = EvtixScope.of(context).session;
  await session.adoptResult(result);
  if (!context.mounted) return;
  final nav = Navigator.of(context);
  if (result.needsRegistration || !result.user.registered) {
    await nav.pushReplacement(MaterialPageRoute<void>(builder: (_) => const RegisterScreen()));
    return;
  }
  await finishSignIn(context);
}

/// Last step of every route: the role picker for many roles, otherwise straight home.
Future<void> finishSignIn(BuildContext context) async {
  final user = EvtixScope.of(context).session.user;
  final nav = Navigator.of(context);
  if (user != null && user.hasManyRoles) {
    await nav.pushReplacement(MaterialPageRoute<void>(builder: (_) => const RolePickerScreen(afterSignIn: true)));
    return;
  }
  // Sign-in and each onboarding step replace one another, so a single pop
  // returns to wherever sign-in was opened from (for example an event page).
  if (nav.canPop()) nav.pop();
}

/// Onboarding after registration: passcode, then the biometric offer, then finish.
Future<void> afterRegistration(BuildContext context) async {
  await Navigator.of(context).pushReplacement(MaterialPageRoute<void>(builder: (_) => const PasscodeSetupScreen(onboarding: true)));
}

Future<void> afterPasscode(BuildContext context) async {
  final unlock = EvtixScope.of(context).session.unlock;
  final can = await unlock.available();
  if (!context.mounted) return;
  if (can) {
    await Navigator.of(context).pushReplacement(MaterialPageRoute<void>(builder: (_) => const BiometricScreen()));
  } else {
    await finishSignIn(context);
  }
}
