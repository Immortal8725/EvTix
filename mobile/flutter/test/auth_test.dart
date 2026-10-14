import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/screens/auth/passcode_setup_screen.dart';
import 'package:evtix_buyer/screens/auth/role_picker_screen.dart';
import 'package:evtix_buyer/screens/sign_in_screen.dart';
import 'package:evtix_buyer/session/device_unlock.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:evtix_buyer/theme/controls.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fake_api.dart';

void main() {
  Future<(FakeApi, Session, MemoryDeviceUnlock)> pump(WidgetTester tester, {UserProfile? user, bool newNumber = false, Widget? home}) async {
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final api = FakeApi()
      ..nextUser = user
      ..newNumber = newNumber;
    final unlock = MemoryDeviceUnlock();
    final session = Session(MemorySessionStore(), unlock: unlock);
    await tester.pumpWidget(EvtixScope(
      api: api,
      session: session,
      readLocation: () async => null,
      openUrl: (_) async => true,
      child: MaterialApp(
        theme: evtixTheme(),
        home: Builder(
          builder: (c) => Scaffold(
            body: Center(
              child: TextButton(
                onPressed: () => Navigator.of(c).push(MaterialPageRoute<void>(builder: (_) => home ?? const SignInScreen())),
                child: const Text('open'),
              ),
            ),
          ),
        ),
      ),
    ));
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    return (api, session, unlock);
  }

  Future<void> smsSignIn(WidgetTester tester) async {
    await tester.enterText(find.byType(TextField).first, '0820000001');
    await tester.tap(find.text('Send code'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).at(1), '123456');
    await tester.tap(find.text('Verify and continue'));
    await tester.pumpAndSettle();
  }

  testWidgets('a new number registers, sets a passcode, turns on biometrics', (tester) async {
    final (api, session, unlock) = await pump(tester, newNumber: true);
    await smsSignIn(tester);
    expect(find.text('Welcome to Azantix'), findsOneWidget);

    await tester.enterText(find.byKey(const Key('reg-name')), 'Sandile');
    await tester.tap(find.byKey(const Key('reg-save')));
    await tester.pumpAndSettle();
    expect(find.textContaining('full name'), findsWidgets);
    expect(api.calls.where((c) => c.startsWith('register')), isEmpty);

    await tester.enterText(find.byKey(const Key('reg-name')), 'Sandile Munyadziwa');
    await tester.enterText(find.byKey(const Key('reg-id')), '8001015009087');
    await tester.tap(find.byKey(const Key('reg-save')));
    await tester.pumpAndSettle();
    expect(api.calls, contains('register:Sandile Munyadziwa'));
    expect(find.text('Set a 6-digit passcode'), findsOneWidget);

    await tester.enterText(find.byKey(const Key('pc-a')), '482913');
    await tester.enterText(find.byKey(const Key('pc-b')), '482913');
    await tester.tap(find.byKey(const Key('pc-save')));
    await tester.pumpAndSettle();
    expect(api.calls, contains('passcode-set'));
    expect(find.text('Unlock with your fingerprint or face'), findsOneWidget);

    await tester.tap(find.byKey(const Key('bio-on')));
    await tester.pumpAndSettle();
    expect(unlock.token, 'refresh2');
    expect(session.signedIn, isTrue);
    expect(find.text('open'), findsOneWidget);
  });

  testWidgets('existing single-role user goes straight home', (tester) async {
    final (_, session, _) = await pump(tester);
    await smsSignIn(tester);
    expect(find.text('Welcome to Azantix'), findsNothing);
    expect(session.user?.role, 'buyer');
    expect(find.text('open'), findsOneWidget);
  });

  testWidgets('many roles show the picker with only granted roles; the server switch is used', (tester) async {
    const nomsa = UserProfile(id: 'n', phone: '0821111111', name: 'Nomsa Khumalo', firstName: 'Nomsa', role: 'organizer', roles: ['buyer', 'organizer']);
    final (api, session, _) = await pump(tester, user: nomsa);
    await smsSignIn(tester);
    expect(find.text('Choose a role'), findsOneWidget);
    expect(find.byKey(const Key('role-buyer')), findsOneWidget);
    expect(find.byKey(const Key('role-organizer')), findsOneWidget);
    expect(find.byKey(const Key('role-admin')), findsNothing);
    await tester.tap(find.byKey(const Key('role-buyer')));
    await tester.pumpAndSettle();
    expect(api.calls, contains('role:buyer'));
    expect(session.user?.role, 'buyer');
    expect(session.token, 'token-buyer');
  });

  testWidgets('passcode sign-in and wrong passcode message', (tester) async {
    final (api, session, _) = await pump(tester);
    await tester.tap(find.text('Passcode'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).first, '0820000001');
    await tester.enterText(find.byKey(const Key('sign-in-passcode')), '000001');
    await tester.tap(find.widgetWithText(EvtixButton, 'Sign in'));
    await tester.pumpAndSettle();
    expect(session.signedIn, isFalse);
    await tester.enterText(find.byKey(const Key('sign-in-passcode')), '482913');
    await tester.tap(find.widgetWithText(EvtixButton, 'Sign in'));
    await tester.pumpAndSettle();
    expect(api.calls, contains('passcode-login:0820000001'));
    expect(session.signedIn, isTrue);
  });

  testWidgets('biometric unlock exchanges the stored refresh token', (tester) async {
    tester.view.physicalSize = const Size(1080, 2400);
    final (api, session, unlock) = await pump(tester);
    await unlock.enrol('0820000001', 'stored-refresh');
    // Re-open sign-in so it sees the enrolment.
    Navigator.of(tester.element(find.byType(SignInScreen))).pop();
    await tester.pumpAndSettle();
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    expect(find.text('Unlock as 0820000001'), findsOneWidget);
    await tester.tap(find.byKey(const Key('sign-in-bio')));
    await tester.pumpAndSettle();
    expect(api.calls, contains('refresh'));
    expect(session.signedIn, isTrue);
    expect(unlock.token, 'refresh3', reason: 'refresh token rotates');
  });

  testWidgets('asking for a role sends a request for super admin review', (tester) async {
    final (api, _, _) = await pump(tester, home: const RolePickerScreen());
    await tester.tap(find.byKey(const Key('role-ask')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Organiser'));
    await tester.pumpAndSettle();
    expect(api.calls, contains('request:organizer'));
    expect(find.textContaining('super admin will review'), findsOneWidget);
  });

  test('passcode rules match the server', () {
    expect(passcodeProblem('48291', '48291'), isNotNull);
    expect(passcodeProblem('111111', '111111'), contains('easy'));
    expect(passcodeProblem(['1', '2', '3', '4', '5', '6'].join(), ['1', '2', '3', '4', '5', '6'].join()), contains('easy'));
    expect(passcodeProblem('987654', '987654'), contains('easy'));
    expect(passcodeProblem('482913', '482914'), contains('match'));
    expect(passcodeProblem('482913', '482913'), isNull);
  });
}
