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

  Future<void> pumpAccount(WidgetTester tester, UserProfile user) async {
    final session = Session(MemorySessionStore());
    await session.adopt('t', user);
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
    await tester.pumpAndSettle();
  }

  testWidgets('Account shows no role switcher or role list, only direct tool actions by capability', (tester) async {
    await pumpAccount(tester, const UserProfile(id: 'u', phone: '0820000000', name: 'S', role: 'super_admin', roles: ['buyer', 'super_admin']));
    expect(find.byKey(const Key('role-switch-bar')), findsNothing);
    expect(find.text('Switch role'), findsNothing);
    expect(find.textContaining('Roles on this number'), findsNothing);
    expect(find.textContaining('Using:'), findsNothing);
    expect(find.byKey(const Key('account-tool-superAdmin')), findsOneWidget);
    expect(find.text('Admin & BI'), findsOneWidget);
  });

  testWidgets('an everyday account sees Host an event and no tool actions or role clutter', (tester) async {
    await pumpAccount(tester, const UserProfile(id: 'u', phone: '0820000000', name: 'S', role: 'buyer', roles: ['buyer']));
    expect(find.byKey(const Key('role-switch-bar')), findsNothing);
    expect(find.text('Switch role'), findsNothing);
    expect(find.text('Ask for a role'), findsNothing);
    expect(find.byKey(const Key('account-host')), findsOneWidget);
    expect(find.text('Host an event'), findsOneWidget);
    expect(find.byKey(const Key('account-tool-organiser')), findsNothing);
    expect(find.byKey(const Key('account-tool-admin')), findsNothing);
  });

  testWidgets('an organiser whose token is on Explorer still gets Organiser Dashboard on Account', (tester) async {
    await pumpAccount(tester, const UserProfile(id: 'u', phone: '0820000000', name: 'S', role: 'buyer', roles: ['buyer', 'organizer']));
    expect(find.byKey(const Key('account-tool-organiser')), findsOneWidget);
    expect(find.text('Organiser Dashboard'), findsOneWidget);
    expect(find.text('Switch role'), findsNothing);
  });
}
