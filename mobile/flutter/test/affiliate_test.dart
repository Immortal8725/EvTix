import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/logic/affiliate.dart';
import 'package:evtix_buyer/logic/staff_mode.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/screens/staff/affiliate_mode.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:evtix_buyer/theme/controls.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/affiliate_samples.dart';
import 'support/fake_api.dart';

void main() {
  test('affiliate role gets its own mode', () {
    expect(modeForRole('affiliate'), StaffMode.affiliate);
    expect(modeLabel(StaffMode.affiliate), 'Affiliate');
  });

  test('links, conversion and payout blockers', () {
    expect(affiliateLink('https://azantix.co.za/', 'AB 1'), 'https://azantix.co.za/?ref=AB+1');
    expect(affiliateLink('https://azantix.co.za', 'X', slug: 'jazz'), 'https://azantix.co.za/events/jazz?ref=X');
    expect(conversion(5, 0), '–');
    expect(conversion(37, 846), '4.4%');
    expect(payoutBlocker(affiliateMe()), isNull);
    expect(payoutBlocker(affiliateMe(bank: 'missing')), contains('bank'));
    expect(payoutBlocker(affiliateMe(bank: 'pending_check')), contains('checking'));
    expect(payoutBlocker(affiliateMe(available: 40)), contains('R100'));
    expect(payoutBlocker(affiliateMe(inPayout: 10)), contains('already'));
    expect(payoutBlocker({...affiliateMe(), 'status': 'paused'}), contains('paused'));
  });

  test('super admin payout moves match the server', () {
    expect(payoutActions('requested'), ['approve', 'hold', 'reject']);
    expect(payoutActions('approved'), ['paid', 'hold', 'reject']);
    expect(payoutActions('held'), ['release', 'reject']);
    expect(payoutActions('paid'), isEmpty);
    expect(payoutActions('rejected'), isEmpty);
    expect(bankLabel('capitec'), 'Capitec');
    expect(bankLabel('fnb'), 'FNB');
  });

  Future<void> pump(WidgetTester tester, Widget child, Map<String, Map<String, dynamic>> data) async {
    tester.view.physicalSize = const Size(1080, 4800);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final session = Session(MemorySessionStore());
    await session.adopt('t', const UserProfile(id: 'u', phone: '0', name: 'Lerato', role: 'affiliate'));
    await tester.pumpWidget(EvtixScope(
      api: FakeApi(staffData: data),
      session: session,
      readLocation: () async => null,
      openUrl: (_) async => true,
      child: MaterialApp(theme: evtixTheme(), home: Scaffold(body: child)),
    ));
    await tester.pumpAndSettle();
  }

  testWidgets('dashboard shows the link, counts and an enabled payout button', (tester) async {
    await pump(tester, const AffiliateHome(), {'/api/v1/affiliate/me': affiliateMe()});
    expect(find.textContaining('?ref=LERATO7'), findsOneWidget);
    expect(find.text('846'), findsOneWidget);
    expect(find.text('Amapiano After Dark — Braamfontein'), findsOneWidget);
    expect(find.textContaining('FNB-88213'), findsOneWidget);
    final btn = tester.widget<EvtixButton>(find.byKey(const Key('aff-request')));
    expect(btn.onPressed, isNotNull);
    expect(find.byKey(const Key('aff-account')), findsNothing);
  });

  testWidgets('no bank yet: form shows and payouts are blocked', (tester) async {
    await pump(tester, const AffiliateHome(), {'/api/v1/affiliate/me': affiliateMe(bank: 'missing')});
    expect(find.byKey(const Key('aff-account')), findsOneWidget);
    expect(tester.widget<EvtixButton>(find.byKey(const Key('aff-request'))).onPressed, isNull);
    expect(find.text('Add your bank account first.'), findsOneWidget);
  });

  testWidgets('super admin sees payout requests and affiliates', (tester) async {
    await pump(tester, const AffiliatesAdmin(), {'/api/v1/super/affiliates': affiliatesAdmin()});
    expect(find.byKey(const Key('affpay-menu-p2')), findsOneWidget);
    expect(find.byKey(const Key('affpay-menu-p1')), findsNothing);
    expect(find.textContaining('Kagiso Molefe'), findsOneWidget);
  });
}
