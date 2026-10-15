import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/logic/campus_portal.dart';
import 'package:evtix_buyer/logic/staff_mode.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/screens/campus_portal_screen.dart';
import 'package:evtix_buyer/screens/staff/ambassador_mode.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/campus_samples.dart';
import 'support/fake_api.dart';

void main() {
  test('ambassador role gets its own mode', () {
    expect(modeForRole('ambassador'), StaffMode.ambassador);
    expect(modeLabel(StaffMode.ambassador), 'Ambassador');
  });

  test('society rules mirror the server', () {
    expect(societyActions('pending'), ['approve', 'reject']);
    expect(societyActions('approved'), ['suspend']);
    expect(societyActions('suspended'), ['restore']);
    expect(societyActions('rejected'), isEmpty);
    expect(societyNeedsReason('reject'), isTrue);
    expect(societyNeedsReason('approve'), isFalse);
    expect(societyNameProblem('ab'), isNotNull);
    expect(societyNameProblem('12345'), 'Society names need letters.');
    expect(societyNameProblem(' UCT  Jazz '), isNull);
    expect(ambassadorLink('https://azantix.co.za/', 'A B'), 'https://azantix.co.za/campus?ref=A%20B');
    expect(ambassadorLink('https://azantix.co.za', 'X', slug: 'jazz'), 'https://azantix.co.za/events/jazz?ref=X');
  });

  Future<FakeApi> pump(WidgetTester tester, Widget child, Map<String, Map<String, dynamic>> data) async {
    tester.view.physicalSize = const Size(1080, 4800);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final api = FakeApi(staffData: data);
    final session = Session(MemorySessionStore());
    await session.adopt('t', const UserProfile(id: 'u', phone: '0', name: 'Thabo', role: 'buyer'));
    await tester.pumpWidget(EvtixScope(
      api: api,
      session: session,
      readLocation: () async => null,
      openUrl: (_) async => true,
      child: MaterialApp(theme: evtixTheme(), home: Scaffold(body: child)),
    ));
    await tester.pumpAndSettle();
    return api;
  }

  testWidgets('verified student sees societies, joins one, and counts not names', (tester) async {
    final api = await pump(tester, const SocietiesScreen(), {'/api/v1/campus/societies': societiesHome()});
    expect(find.textContaining('214 members'), findsOneWidget);
    expect(find.text('You lead this'), findsOneWidget);
    expect(find.byKey(const Key('soc-name')), findsNothing, reason: 'one pending society at a time');
    await tester.tap(find.byKey(const Key('join-s2')));
    await tester.pumpAndSettle();
    expect(api.calls, contains('staff:POST:/api/v1/campus/societies/s2/join'));
  });

  testWidgets('unverified student is sent to verify first', (tester) async {
    await pump(tester, const SocietiesScreen(), {'/api/v1/campus/societies': societiesHome(verified: false)});
    expect(find.byKey(const Key('verify-student')), findsOneWidget);
    expect(find.byKey(const Key('soc-name')), findsNothing);
  });

  testWidgets('lead sees member counts and can host an event', (tester) async {
    final api = await pump(tester, const ManageSocietyScreen(id: 's3'), {'/api/v1/campus/societies/s3/manage': manageSociety()});
    expect(find.text('41'), findsOneWidget);
    expect(find.textContaining('22 bought by members'), findsOneWidget);
    await tester.tap(find.text('Host'));
    await tester.pumpAndSettle();
    expect(api.calls, contains('staff:PUT:/api/v1/campus/societies/s3/events/e2'));
  });

  testWidgets('ambassador endorses a pending society; unassigned sees a waiting note', (tester) async {
    final api = await pump(tester, const AmbassadorHome(), {'/api/v1/ambassador/me': ambassadorMe()});
    expect(find.textContaining('?ref=SIPHO3333'), findsOneWidget);
    expect(find.text('1840'), findsOneWidget);
    expect(find.byKey(const Key('endorse-s5')), findsNothing);
    await tester.tap(find.byKey(const Key('endorse-s4')));
    await tester.pumpAndSettle();
    expect(api.calls, contains('staff:POST:/api/v1/ambassador/societies/s4/endorse'));
    await pump(tester, const AmbassadorHome(key: Key('b')), {'/api/v1/ambassador/me': ambassadorMe(assigned: false)});
    expect(find.text('Waiting for your campus'), findsOneWidget);
  });

  testWidgets('admin queue and super admin ambassador list render', (tester) async {
    await pump(tester, const SocietiesAdmin(), {'/api/v1/admin/societies': societiesAdmin()});
    expect(find.byKey(const Key('adm-soc-menu-s4')), findsOneWidget);
    expect(find.textContaining('ambassador endorsed'), findsOneWidget);
    await pump(tester, const AmbassadorsAdmin(), {'/api/v1/super/ambassadors': ambassadorsAdmin()});
    expect(find.textContaining('No campus yet'), findsOneWidget);
  });
}
