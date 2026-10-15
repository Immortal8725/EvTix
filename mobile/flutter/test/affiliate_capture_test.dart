import 'dart:io';

import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/logic/staff_mode.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/screens/staff/affiliate_mode.dart';
import 'package:evtix_buyer/screens/staff/staff_shell.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:evtix_buyer/theme/theme_mode.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'capture_test.dart' show loadBrandFonts, shoot;
import 'support/affiliate_samples.dart';
import 'support/fake_api.dart';

void main() {
  testWidgets('capture affiliate screens in both modes', (tester) async {
    await loadBrandFonts();
    final iconFile = File('/workspace/evtix-tools/flutter/bin/cache/artifacts/material_fonts/MaterialIcons-Regular.otf');
    if (iconFile.existsSync()) {
      final bytes = iconFile.readAsBytesSync();
      await (FontLoader('MaterialIcons')..addFont(Future.value(ByteData.view(bytes.buffer)))).load();
    }
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    for (final b in Brightness.values) {
      final tag = b == Brightness.dark ? 'dark' : 'light';
      EvtixColors.use(b);
      Future<void> show(String role, Widget child, Map<String, Map<String, dynamic>> data) async {
        final session = Session(MemorySessionStore());
        await session.adopt('t', UserProfile(id: 'u', phone: '0825555555', name: 'Lerato Dlamini', role: role));
        await tester.pumpWidget(EvtixScope(
          api: FakeApi(staffData: data),
          session: session,
          readLocation: () async => null,
          openUrl: (_) async => true,
          child: ThemeScope(
            controller: ThemeController(b == Brightness.dark ? ThemeMode.dark : ThemeMode.light),
            child: MaterialApp(
              key: UniqueKey(),
              debugShowCheckedModeBanner: false,
              theme: evtixTheme(b),
              home: RepaintBoundary(key: const Key('shot'), child: child),
            ),
          ),
        ));
        await tester.pump();
        await tester.pump(const Duration(milliseconds: 150));
        await tester.pump(const Duration(milliseconds: 150));
      }

      await show('affiliate', StaffShell(mode: StaffMode.affiliate, onBuyerView: () {}), {'/api/v1/affiliate/me': affiliateMe()});
      await shoot(tester, 'affiliate-1-dashboard-$tag');
      await show('affiliate', StaffShell(mode: StaffMode.affiliate, onBuyerView: () {}),
          {'/api/v1/affiliate/me': affiliateMe(bank: 'missing', available: 60)});
      await tester.drag(find.byType(ListView).first, const Offset(0, -900));
      await tester.pump(const Duration(milliseconds: 300));
      await shoot(tester, 'affiliate-2-bank-form-$tag');
      await show('super_admin', const Scaffold(body: AffiliatesAdmin()), {'/api/v1/super/affiliates': affiliatesAdmin()});
      await shoot(tester, 'affiliate-3-super-admin-$tag');
    }
    EvtixColors.use(Brightness.dark);
  });
}
