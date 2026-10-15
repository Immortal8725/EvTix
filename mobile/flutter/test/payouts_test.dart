import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/logic/payouts.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/screens/staff/organiser_payouts.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fake_api.dart';
import 'support/staff_samples.dart';

void main() {
  test('totals group payout statuses', () {
    final t = PayoutTotals([
      {'status': 'paid', 'amount': 100},
      {'status': 'approved', 'amount': 20},
      {'status': 'batched', 'amount': 5},
      {'status': 'pending', 'amount': '7.5'},
      {'status': 'held', 'amount': 3},
    ]);
    expect(t.paid, 100);
    expect(t.onTheWay, 25);
    expect(t.scheduled, 7.5);
    expect(t.held, 3);
  });

  test('bank form checks match the API rules', () {
    expect(
      bankFormProblem(bank: '', account: '1234567890', holder: 'A B'),
      'Choose your bank',
    );
    expect(
      bankFormProblem(bank: 'fnb', account: '123', holder: 'A B'),
      contains('7 to 16'),
    );
    expect(
      bankFormProblem(
        bank: 'fnb',
        account: '1234 567 890',
        holder: 'A B',
        branch: '12',
      ),
      contains('6 digits'),
    );
    expect(
      bankFormProblem(bank: 'fnb', account: '1234567890', holder: ''),
      contains('holder'),
    );
    expect(
      bankFormProblem(bank: 'fnb', account: '1234-567-890', holder: 'Nomsa'),
      isNull,
    );
    expect(bankTitle('standard bank'), 'Standard Bank');
    expect(bankTitle('fnb'), 'FNB');
  });

  testWidgets('organiser sees totals, masked bank account and history', (
    tester,
  ) async {
    final session = Session(MemorySessionStore());
    await session.adopt(
      't',
      UserProfile(id: 'u', phone: '0', name: 'Nomsa', role: 'organizer'),
    );
    await tester.pumpWidget(
      EvtixScope(
        api: FakeApi(staffData: staffSamples()),
        session: session,
        readLocation: () async => null,
        openUrl: (_) async => true,
        child: MaterialApp(
          theme: evtixTheme(),
          home: const Scaffold(body: OrganiserPayouts()),
        ),
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 100));
    expect(find.text('Paid to you'), findsOneWidget);
    expect(find.textContaining('•••• 7890'), findsOneWidget);
    expect(find.textContaining('1234567890'), findsNothing);
    expect(find.text('VERIFIED'), findsOneWidget);
    await tester.tap(find.byKey(const Key('edit-bank')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('save-bank')));
    await tester.pump();
    expect(find.text('Choose your bank'), findsOneWidget);
  });
}
