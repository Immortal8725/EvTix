import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/logic/applications.dart';
import 'package:evtix_buyer/logic/staff_mode.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/screens/account_screen.dart';
import 'package:evtix_buyer/routes.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:evtix_buyer/theme/theme_mode.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fake_api.dart';

void main() {
  test('admin list reads applications, falls back to organisers', () {
    expect(applicationRows({'applications': [{'id': 1}]}).single['id'], 1);
    expect(applicationRows({'organisers': [{'id': 2}]}).single['id'], 2);
    expect(applicationRows({}), isEmpty);
  });

  test('held role shows approved even if record says pending', () {
    final a = {'role': 'crew', 'status': 'pending'};
    expect(effectiveStatus(a, ['buyer', 'crew']), 'approved');
    expect(applicationAction(a, ['buyer', 'crew']), AppAction.switchRole);
    expect(effectiveStatus(a, ['buyer']), 'pending');
    expect(effectiveStatus({'role': 'crew', 'status': 'declined'}, ['crew']), 'declined');
  });

  testWidgets('Account shows Using: role and a Switch role button', (tester) async {
    final session = Session(MemorySessionStore());
    await session.adopt('t', const UserProfile(id: 'u', phone: '0820000000', name: 'S', role: 'super_admin', roles: ['buyer', 'super_admin']));
    await tester.pumpWidget(EvtixScope(
      api: FakeApi(),
      session: session,
      readLocation: () async => null,
      openUrl: (_) async => true,
      child: ThemeScope(
        controller: ThemeController(ThemeMode.dark),
        child: MaterialApp(
          theme: evtixTheme(Brightness.dark),
          home: const AccountScreen(),
          routes: {Routes.roles: (_) => const Scaffold(body: Text('picker'))},
        ),
      ),
    ));
    expect(find.byKey(const Key('role-switch-bar')), findsOneWidget);
    expect(find.textContaining('Super admin'), findsWidgets);
    expect(find.text('Switch role'), findsWidgets);
    await tester.tap(find.byKey(const Key('role-switch-button')));
    await tester.pumpAndSettle();
    expect(find.text('picker'), findsOneWidget);
  });
}
