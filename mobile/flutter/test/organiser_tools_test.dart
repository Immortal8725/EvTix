import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/logic/organiser_tools.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/screens/staff/organiser_mode.dart';
import 'package:evtix_buyer/screens/staff/organiser_tools.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fake_api.dart';
import 'support/staff_samples.dart';

final opened = <Uri>[];

Future<FakeApi> pumpOrg(WidgetTester tester, Widget child) async {
  final api = FakeApi(staffData: staffSamples());
  final session = Session(MemorySessionStore());
  await session.adopt('t', UserProfile(id: 'u', phone: '0', name: 'Nomsa', role: 'organizer'));
  await tester.pumpWidget(EvtixScope(
    api: api,
    session: session,
    readLocation: () async => null,
    openUrl: (u) async {
      opened.add(u);
      return true;
    },
    child: MaterialApp(theme: evtixTheme(), home: Scaffold(body: child)),
  ));
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 100));
  return api;
}

void main() {
  test('promo labels and checks mirror the API', () {
    expect(promoLabel('percent', 15), '15% off');
    expect(promoLabel('fixed', '50.00'), 'R50 off');
    expect(promoUsage(42, 100), '42 of 100 used');
    expect(promoUsage(3, null), '3 used');
    expect(promoProblem(code: 'AB', type: 'percent', value: '10'), isNotNull);
    expect(promoProblem(code: 'STUDENT15', type: 'percent', value: '60'), contains('50%'));
    expect(promoProblem(code: 'STUDENT 15', type: 'percent', value: '10'), isNotNull);
    expect(promoProblem(code: 'EARLY', type: 'fixed', value: '75'), isNull);
  });

  test('occupancy and embed origins', () {
    expect(occupancy(412, 800), closeTo(0.515, 0.001));
    expect(occupancy(5, 0), 0);
    expect(occupancy(900, 800), 1);
    expect(originsFrom(' https://a.co.za/ \nhttps://a.co.za\n\nhttps://b.co.za'), ['https://a.co.za', 'https://b.co.za']);
    expect(originsProblem(['http://a.co.za']), isNotNull);
    expect(originsProblem(['https://a.co.za']), isNull);
  });

  testWidgets('organiser tabs include promos and briefs; payouts opens the statements page', (tester) async {
    await pumpOrg(tester, const OrganiserHome());
    expect(find.text('Promos'), findsOneWidget);
    expect(find.text('Briefs'), findsOneWidget);
    await tester.tap(find.byKey(const Key('open-payouts')));
    await tester.pump();
    expect(opened.last.path, '/organizer/payouts');
  });

  testWidgets('promos list shows usage and pausing calls the API', (tester) async {
    final api = await pumpOrg(tester, const OrganiserHome(initialTab: 1));
    expect(find.textContaining('42 of 100 used'), findsOneWidget);
    expect(find.textContaining('paused'), findsOneWidget);
    await tester.tap(find.byKey(const Key('promo-p1')));
    await tester.pump();
    expect(api.calls, contains('staff:PUT:/api/v1/organizer/promos/p1/active'));
  });

  testWidgets('live view shows occupancy, gates and scans', (tester) async {
    await pumpOrg(tester, const EventLiveScreen(eventId: 'e1', title: 'Amapiano', poll: false));
    await tester.pump(const Duration(milliseconds: 100));
    expect(find.text('412'), findsOneWidget);
    expect(find.text('52% of capacity inside'), findsOneWidget);
    expect(find.text('Gate VIP'), findsOneWidget);
  });

  testWidgets('house tools show queue, seal and embed sites', (tester) async {
    await pumpOrg(tester, const EventHouseScreen(eventId: 'e1', title: 'Amapiano'));
    await tester.pump(const Duration(milliseconds: 100));
    expect(find.text('Queue is on'), findsOneWidget);
    expect(find.text('QR shows 6 hours before doors'), findsOneWidget);
    expect(find.text('https://kitcheners.co.za'), findsOneWidget);
  });

  testWidgets('brief shows quotes; accepting asks first', (tester) async {
    final api = await pumpOrg(tester, const BriefScreen(jobId: 'j1', title: 'PA'));
    await tester.pump(const Duration(milliseconds: 100));
    expect(find.textContaining('Braam Sound Co-op'), findsOneWidget);
    await tester.tap(find.byKey(const Key('accept-b1')));
    await tester.pumpAndSettle();
    expect(api.calls.where((c) => c.contains('/award/')), isEmpty);
    await tester.tap(find.text('Accept').last);
    await tester.pumpAndSettle();
    expect(api.calls, contains('staff:POST:/api/v1/jobs/j1/award/b1'));
  });
}
