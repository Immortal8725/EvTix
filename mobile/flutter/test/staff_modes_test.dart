import 'package:evtix_buyer/api/http_api.dart';
import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/app.dart';
import 'package:evtix_buyer/logic/staff_mode.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fake_api.dart';
import 'support/staff_samples.dart';

void main() {
  test('roles map to modes; unknown roles stay buyers', () {
    expect(modeForRole('super_admin'), StaffMode.superAdmin);
    expect(modeForRole('admin'), StaffMode.admin);
    expect(modeForRole('organizer'), StaffMode.organiser);
    expect(modeForRole('crew'), StaffMode.crew);
    for (final r in ['buyer', 'vendor', 'scanner', '', null, 'ADMINISTRATOR']) {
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

  testWidgets('super admin sees super admin tabs', (tester) async {
    await pumpAs(tester, 'super_admin');
    expect(find.text('Azantix · Super admin'), findsOneWidget);
    expect(find.text('Admins'), findsOneWidget);
    expect(find.text('Audit log'), findsOneWidget);
  });

  testWidgets('admin does not see super admin tabs', (tester) async {
    await pumpAs(tester, 'admin');
    expect(find.text('Azantix · Admin'), findsOneWidget);
    expect(find.text('Applications'), findsOneWidget);
    expect(find.text('Admins'), findsNothing);
    expect(find.text('Audit log'), findsNothing);
    expect(find.text('Payouts'), findsNothing);
  });

  testWidgets('organiser gets organiser mode with events', (tester) async {
    await pumpAs(tester, 'organizer');
    expect(find.text('Azantix · Organiser'), findsOneWidget);
    expect(find.text('Jazz on the Lawn'), findsOneWidget);
  });

  testWidgets('crew sees shifts with check-in', (tester) async {
    await pumpAs(tester, 'crew');
    expect(find.text('Azantix · Crew'), findsOneWidget);
    expect(find.text('Check in for this shift'), findsOneWidget);
  });

  testWidgets('buyer keeps the buyer app', (tester) async {
    await pumpAs(tester, 'buyer');
    expect(find.text('Azantix'), findsOneWidget);
    expect(find.text('Events'), findsWidgets);
    expect(find.textContaining('Azantix ·'), findsNothing);
  });

  testWidgets('staff can switch to the buyer app and back', (tester) async {
    await pumpAs(tester, 'organizer');
    await tester.tap(find.byTooltip('Buyer app'));
    await tester.pump();
    expect(find.textContaining('Azantix ·'), findsNothing);
    await tester.tap(find.byTooltip('Organiser mode'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));
    expect(find.text('Azantix · Organiser'), findsOneWidget);
  });
}
