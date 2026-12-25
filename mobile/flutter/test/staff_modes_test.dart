import 'package:evtix_buyer/api/http_api.dart';
import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/app.dart';
import 'package:evtix_buyer/logic/staff_mode.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fake_api.dart';
import 'support/staff_samples.dart';

void main() {
  test('roles map to modes; unknown roles stay buyers', () {
    expect(modeForRole('super_admin'), StaffMode.superAdmin);
    expect(modeForRole('admin'), StaffMode.admin);
    expect(modeForRole('organizer'), StaffMode.organiser);
    expect(modeForRole('crew'), StaffMode.crew);
    expect(modeForRole('vendor'), StaffMode.vendor);
    for (final r in ['buyer', 'scanner', '', null, 'ADMINISTRATOR']) {
      expect(modeForRole(r), StaffMode.buyer, reason: '$r');
    }
  });

  test('staff calls only go to /api/v1 and cannot mark paid', () async {
    final api = HttpEvtixApi(baseUrl: 'http://localhost:1');
    expect(() => api.staffCall('GET', 'https://evil.example/x'), throwsArgumentError);
    expect(() => api.staffCall('POST', '/api/v1/payments/demo/complete'), throwsStateError);
  });

  Future<void> pumpAs(WidgetTester tester, String role) async {
    final session = Session(MemorySessionStore());
    await session.adopt('t', UserProfile(id: 'u', phone: '0820000000', name: 'Lerato', role: role));
    await tester.pumpWidget(EvtixApp(
      api: FakeApi(staffData: staffSamples(), meRole: role),
      session: session,
      readLocation: () async => null,
      openUrl: (_) async => true,
    ));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 50));
  }


  Future<void> openToolFromAccount(WidgetTester tester, String role) async {
    await tester.tap(find.text('Account'));
    await tester.pumpAndSettle();
    final key = find.byKey(Key('account-tool-$role'));
    await tester.ensureVisible(key);
    await tester.tap(key);
    await tester.pumpAndSettle();
  }

  testWidgets('super admin lands on the one Azantix app and opens Admin & BI from Account', (tester) async {
    await pumpAs(tester, 'super_admin');
    // No role badge, no switcher: the everyday app.
    expect(find.text('SUPER ADMIN'), findsNothing);
    expect(find.byKey(const Key('switch-role')), findsNothing);
    expect(find.text('Nearby'), findsWidgets);
    await openToolFromAccount(tester, 'superAdmin');
    for (final k in ['kpi-applications', 'kpi-reports', 'kpi-payouts', 'kpi-sales', 'kpi-events']) {
      expect(find.byKey(Key(k)), findsOneWidget, reason: k);
    }
    expect(find.text('Pending applications'), findsOneWidget);
    expect(find.text("Today's sales"), findsOneWidget);
    expect(find.text('37 paid orders'), findsOneWidget);
    expect(find.text('More'), findsOneWidget);
    // No buyer feed or hero behind it.
    expect(find.text('Nearby'), findsNothing);
    expect(find.text('Campus'), findsNothing);
  });

  testWidgets('admin dashboard has no super admin tools', (tester) async {
    await pumpAs(tester, 'admin');
    await openToolFromAccount(tester, 'admin');
    expect(find.text('ADMIN'), findsNothing);
    expect(find.byKey(const Key('role-badge')), findsNothing);
    expect(find.text('Pending applications'), findsOneWidget);
    expect(find.text('Super admin only'), findsOneWidget);
    expect(find.text('More'), findsNothing);
    expect(find.text('Admins'), findsNothing);
    expect(find.text('Audit log'), findsNothing);
  });

  testWidgets('KPI cards jump to their queue', (tester) async {
    await pumpAs(tester, 'super_admin');
    await openToolFromAccount(tester, 'superAdmin');
    await tester.tap(find.byKey(const Key('kpi-reports')));
    await tester.pumpAndSettle();
    expect(find.textContaining('Paid twice'), findsOneWidget);
    await tester.tap(find.text('More'));
    await tester.pumpAndSettle();
    expect(find.text('Audit log'), findsOneWidget);
  });

  testWidgets('organiser gets organiser tools with events and in-app create from Account', (tester) async {
    await pumpAs(tester, 'organizer');
    expect(find.text('ORGANISER'), findsNothing);
    await openToolFromAccount(tester, 'organiser');
    expect(find.text('Jazz on the Lawn'), findsOneWidget);
    expect(find.text('Create event'), findsOneWidget);
    expect(find.textContaining('website'), findsNothing);
  });

  testWidgets('crew sees shifts with check-in', (tester) async {
    await pumpAs(tester, 'crew');
    await openToolFromAccount(tester, 'crew');
    expect(find.text('CREW'), findsNothing);
    expect(find.text('Check in for this shift'), findsOneWidget);
  });

  testWidgets('buyer keeps the buyer app', (tester) async {
    await pumpAs(tester, 'buyer');
    expect(find.text('Azantix'), findsOneWidget);
    expect(find.text('Events'), findsWidgets);
    expect(find.byKey(const Key('role-badge')), findsNothing);
  });

  testWidgets('tools opened from Account show no role switcher, and Back returns to the Azantix app', (tester) async {
    await pumpAs(tester, 'super_admin');
    await openToolFromAccount(tester, 'superAdmin');
    expect(find.byKey(const Key('kpi-sales')), findsOneWidget);
    expect(find.byKey(const Key('buyer-view')), findsNothing);
    expect(find.byKey(const Key('role-switch-bar')), findsNothing);
    expect(find.text('Switch role'), findsNothing);
    await tester.pageBack();
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('account-tool-superAdmin')), findsOneWidget);
    await tester.pageBack();
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('kpi-sales')), findsNothing);
    expect(find.text('Nearby'), findsWidgets);
  });
}
