import 'dart:io';

import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/screens/auth/biometric_screen.dart';
import 'package:evtix_buyer/screens/auth/passcode_setup_screen.dart';
import 'package:evtix_buyer/screens/auth/register_screen.dart';
import 'package:evtix_buyer/screens/auth/role_picker_screen.dart';
import 'package:evtix_buyer/screens/sign_in_screen.dart';
import 'package:evtix_buyer/screens/staff/roles_admin.dart';
import 'package:evtix_buyer/session/device_unlock.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'capture_test.dart' show loadBrandFonts, shoot;
import 'support/fake_api.dart';

/// Illustration of the phone's own fingerprint sheet (drawn by Android, not by Azantix).
class _SystemPrompt extends StatelessWidget {
  const _SystemPrompt();
  @override
  Widget build(BuildContext context) {
    return Stack(children: [
      const BiometricScreen(),
      Positioned.fill(child: Container(color: Colors.black54)),
      Align(
        alignment: Alignment.bottomCenter,
        child: Material(
          color: const Color(0xFF2B2B2F),
          borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
          child: SizedBox(
            width: double.infinity,
            height: 300,
            child: Column(mainAxisAlignment: MainAxisAlignment.center, children: const [
              Text('Unlock Azantix', style: TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w600)),
              SizedBox(height: 8),
              Text('Confirm it’s you to turn on fingerprint or face unlock', style: TextStyle(color: Colors.white70)),
              SizedBox(height: 28),
              Icon(Icons.fingerprint, size: 64, color: Color(0xFF8AB4F8)),
              SizedBox(height: 12),
              Text('Touch the fingerprint sensor', style: TextStyle(color: Colors.white70)),
              SizedBox(height: 18),
              Text('Cancel', style: TextStyle(color: Color(0xFF8AB4F8), fontWeight: FontWeight.w600)),
            ]),
          ),
        ),
      ),
    ]);
  }
}

void main() {
  testWidgets('capture registration, passcode, biometric and role screens', (tester) async {
    await loadBrandFonts();
    final iconFile = File('/workspace/evtix-tools/flutter/bin/cache/artifacts/material_fonts/MaterialIcons-Regular.otf');
    if (iconFile.existsSync()) {
      final bytes = iconFile.readAsBytesSync();
      await (FontLoader('MaterialIcons')..addFont(Future.value(ByteData.view(bytes.buffer)))).load();
    }
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final api = FakeApi(staffData: {
      '/api/v1/super/roles/requests': {
        'requests': [
          {'id': 'r1', 'role': 'organizer', 'note': 'I run Soweto Jazz Sundays', 'phone': '0839990001', 'firstName': 'Sipho', 'lastName': 'Mabaso'},
          {'id': 'r2', 'role': 'crew', 'note': 'Sound engineer, 8 years', 'phone': '0721234567', 'firstName': 'Thandiwe', 'lastName': 'Zulu'},
        ],
      },
    });
    const nomsa = UserProfile(
      id: 'n', phone: '0821111111', name: 'Nomsa Khumalo', firstName: 'Nomsa', role: 'organizer', roles: ['buyer', 'organizer', 'crew']);
    const lookup = {
      'id': 'n', 'name': 'Nomsa Khumalo', 'phone': '0821111111', 'activeRole': 'organizer',
      'roles': ['buyer', 'organizer'],
      'grantable': ['organizer', 'crew', 'vendor', 'staff', 'scanner', 'supervisor', 'admin', 'super_admin'],
    };

    for (final b in [Brightness.dark, Brightness.light]) {
      final tag = b == Brightness.dark ? 'dark' : 'light';
      Future<void> show(Widget child, {UserProfile? user}) async {
        final session = Session(MemorySessionStore(), unlock: MemoryDeviceUnlock()..phone = '0821111111'..token = 'x');
        if (user != null) await session.adopt('t', user);
        await tester.pumpWidget(EvtixScope(
          api: api,
          session: session,
          readLocation: () async => null,
          openUrl: (_) async => true,
          child: MaterialApp(
            key: ValueKey('$tag-${child.runtimeType}'),
            debugShowCheckedModeBanner: false,
            theme: evtixTheme(b),
            home: RepaintBoundary(key: const Key('shot'), child: child),
          ),
        ));
        await tester.pump();
        await tester.pump(const Duration(milliseconds: 150));
        await tester.pump(const Duration(milliseconds: 150));
      }

      await show(const SignInScreen());
      await tester.tap(find.text('Passcode'));
      await tester.pumpAndSettle();
      await shoot(tester, 'auth-1-sign-in-$tag');

      await show(const RegisterScreen(), user: const UserProfile(id: 'u', phone: '0839990001', name: '', registered: false));
      await tester.enterText(find.byKey(const Key('reg-name')), 'Sandile Munyadziwa');
      await tester.enterText(find.byKey(const Key('reg-email')), 'sandile@example.co.za');
      FocusManager.instance.primaryFocus?.unfocus();
      await tester.pumpAndSettle();
      await shoot(tester, 'auth-2-register-$tag');

      await show(const PasscodeSetupScreen(onboarding: true), user: nomsa);
      await tester.enterText(find.byKey(const Key('pc-a')), '482913');
      FocusManager.instance.primaryFocus?.unfocus();
      await tester.pumpAndSettle();
      await shoot(tester, 'auth-3-passcode-$tag');

      await show(const BiometricScreen(), user: nomsa);
      await shoot(tester, 'auth-4-biometric-$tag');
      await show(const _SystemPrompt(), user: nomsa);
      await shoot(tester, 'auth-5-biometric-prompt-$tag');

      await show(const RolePickerScreen(afterSignIn: true), user: nomsa);
      await shoot(tester, 'auth-6-role-picker-$tag');

      await show(const Scaffold(body: SafeArea(child: RolesAdmin(lookupPreview: lookup))),
          user: const UserProfile(id: 's', phone: '0820000000', name: 'Lerato Dlamini', role: 'super_admin', roles: ['buyer', 'super_admin']));
      await tester.pump(const Duration(milliseconds: 300));
      await shoot(tester, 'auth-7-super-admin-roles-$tag');
    }
  });
}
