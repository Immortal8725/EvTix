import 'package:evtix_buyer/logic/applications.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/screens/applications_screen.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/application_samples.dart';
import 'support/fake_api.dart';

void main() {
  test('status text, actions and what is still askable', () {
    expect(applicationStatusText('pending'), 'In review');
    expect(applicationStatusText('declined'), 'Declined');
    expect(applicationStatusText('approved'), 'Approved');
    expect(applicationAction({'role': 'crew', 'status': 'approved'}), AppAction.switchRole);
    expect(applicationAction({'role': 'crew', 'status': 'declined', 'canReapply': true}), AppAction.askAgain);
    expect(applicationAction({'role': 'organizer', 'status': 'declined', 'canReapply': true}), AppAction.resendOrganiser);
    expect(applicationAction({'role': 'crew', 'status': 'pending'}), AppAction.none);
    expect(stillAskable([], ['buyer']), ['organizer', 'crew', 'vendor']);
    expect(stillAskable([{'role': 'crew', 'status': 'pending'}, {'role': 'vendor', 'status': 'declined'}], ['buyer']), ['organizer']);
    expect(dayLabel('2026-10-15T08:00:00Z'), '15 Oct 2026');
    expect(dayLabel(null), '');
  });

  test('decline reasons must be usable', () {
    expect(declineReasonProblem(''), isNotNull);
    expect(declineReasonProblem(' no '), isNotNull);
    expect(declineReasonProblem('x' * 301), isNotNull);
    expect(declineReasonProblem('Upload your PSIRA certificate'), isNull);
  });

  Future<FakeApi> pump(WidgetTester tester, Map<String, Map<String, dynamic>> data, {List<Uri>? opened}) async {
    tester.view.physicalSize = const Size(1080, 4800);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final api = FakeApi(staffData: data);
    await tester.pumpWidget(EvtixScope(
      api: api,
      session: Session(MemorySessionStore()),
      readLocation: () async => null,
      openUrl: (u) async {
        opened?.add(u);
        return true;
      },
      child: MaterialApp(theme: evtixTheme(), home: const ApplicationsScreen()),
    ));
    await tester.pumpAndSettle();
    return api;
  }

  testWidgets('shows each application with status, and the reason only when declined', (tester) async {
    await pump(tester, applicationSamples());
    expect(find.byKey(const Key('app-organizer')), findsOneWidget);
    expect(find.text('In review'), findsOneWidget);
    expect(find.textContaining('Business and bank details: approved'), findsOneWidget);
    expect(find.textContaining('Organiser role: in review'), findsOneWidget);
    expect(find.text('Declined'), findsOneWidget);
    expect(find.text('Add your PSIRA number and a portfolio photo'), findsOneWidget);
    expect(find.text('REASON'), findsOneWidget);
    expect(find.text('Approved'), findsOneWidget);
    expect(find.text('Open from Account'), findsOneWidget);
    // Nothing left to ask for: organiser pending, crew declined has its own button, vendor held.
    expect(find.byKey(const Key('apply-crew')), findsNothing);
  });

  testWidgets('asking again after a decline sends a new request with the note', (tester) async {
    final api = await pump(tester, applicationSamples());
    await tester.ensureVisible(find.byKey(const Key('act-crew')));
    await tester.tap(find.byKey(const Key('act-crew')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'PSIRA 1234567 added');
    await tester.tap(find.text('Save'));
    await tester.pumpAndSettle();
    expect(api.calls, contains('request:crew'));
    expect(find.text('Crew request sent.'), findsOneWidget);
  });

  testWidgets('empty state offers the roles you can apply for; organiser opens the web form', (tester) async {
    final opened = <Uri>[];
    await pump(tester, {
      '/api/v1/users/applications': {'applications': <Object>[], 'roles': ['buyer']},
    }, opened: opened);
    expect(find.textContaining('haven’t applied'), findsOneWidget);
    expect(find.byKey(const Key('apply-vendor')), findsOneWidget);
    await tester.tap(find.byKey(const Key('apply-organizer')));
    await tester.pumpAndSettle();
    expect(opened.single.path, '/organizer/apply');
  });
}
