import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/logic/vendor.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/screens/staff/vendor_mode.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fake_api.dart';
import 'support/staff_samples.dart';

Future<FakeApi> pumpVendor(WidgetTester tester, Widget child) async {
  final api = FakeApi(staffData: staffSamples());
  final session = Session(MemorySessionStore());
  await session.adopt('t', UserProfile(id: 'u', phone: '0', name: 'Bongani', role: 'vendor'));
  await tester.pumpWidget(EvtixScope(
    api: api,
    session: session,
    readLocation: () async => null,
    openUrl: (_) async => true,
    child: MaterialApp(theme: evtixTheme(), home: Scaffold(body: child)),
  ));
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 100));
  return api;
}

void main() {
  test('trades and labels', () {
    for (final t in ['sound', 'security', 'power', 'toilets', 'tents', 'catering']) {
      expect(vendorTrades.containsKey(t), isTrue, reason: t);
    }
    expect(tradeLabel('decor'), 'Décor and draping');
    expect(quotesLabel(0), 'No quotes yet');
    expect(quotesLabel(1), '1 quote in');
    expect(quotesLabel(3), '3 quotes in');
    expect(bidStatusLabel('rejected'), 'not chosen');
  });

  test('quote hints', () {
    expect(quoteProblem('R16 500'), isNull);
    expect(quoteProblem('0'), isNotNull);
    expect(quoteProblem('abc'), isNotNull);
    expect(quoteProblem('20000000'), isNotNull);
  });

  testWidgets('briefs show counts, my quote, and a quote button', (tester) async {
    await pumpVendor(tester, const VendorHome());
    expect(find.text('3 quotes in', findRichText: true), findsNothing);
    expect(find.textContaining('3 quotes in'), findsOneWidget);
    expect(find.textContaining('Your quote'), findsOneWidget);
    expect(find.text('Send a quote'), findsOneWidget);
  });

  testWidgets('sending a quote posts to the brief', (tester) async {
    final api = await pumpVendor(tester, const VendorHome());
    await tester.ensureVisible(find.byKey(const Key('quote-j2')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('quote-j2')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const Key('quote-amount')), '8200');
    await tester.tap(find.text('Send'));
    await tester.pumpAndSettle();
    expect(api.calls, contains('staff:POST:/api/v1/jobs/j2/bids'));
  });

  testWidgets('my quotes: edit only while open', (tester) async {
    await pumpVendor(tester, const VendorHome(initialTab: 1));
    expect(find.text('Edit'), findsOneWidget);
    expect(find.text('Withdraw'), findsOneWidget);
  });

  testWidgets('work shows the organiser number and milestones', (tester) async {
    await pumpVendor(tester, const VendorHome(initialTab: 2));
    expect(find.textContaining('0821111111'), findsOneWidget);
    expect(find.text('released to you'), findsOneWidget);
    expect(find.text('held'), findsOneWidget);
  });
}
