import 'dart:io';

import 'package:flutter/services.dart';
import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/logic/staff_mode.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/screens/staff/organiser_mode.dart';
import 'package:evtix_buyer/screens/staff/organiser_payouts.dart';
import 'package:evtix_buyer/screens/staff/staff_shell.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:evtix_buyer/theme/theme_mode.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'capture_test.dart' show loadBrandFonts, shoot;
import 'support/fake_api.dart';
import 'support/staff_samples.dart';

void main() {
  testWidgets('capture staff mode screens', (tester) async {
    await loadBrandFonts();
    final iconFile = File(
      '/workspace/evtix-tools/flutter/bin/cache/artifacts/material_fonts/MaterialIcons-Regular.otf',
    );
    if (iconFile.existsSync()) {
      final bytes = iconFile.readAsBytesSync();
      await (FontLoader(
        'MaterialIcons',
      )..addFont(Future.value(ByteData.view(bytes.buffer)))).load();
    }
    tester.view.physicalSize = const Size(1080, 2400);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final api = FakeApi(staffData: staffSamples());

    Future<void> show(
      String role,
      String name,
      Widget child, {
      Brightness b = Brightness.dark,
    }) async {
      final session = Session(MemorySessionStore());
      await session.adopt(
        't',
        UserProfile(id: 'u', phone: '0', name: name, role: role),
      );
      await tester.pumpWidget(
        EvtixScope(
          api: api,
          session: session,
          readLocation: () async => null,
          openUrl: (_) async => true,
          child: ThemeScope(
            controller: ThemeController(
              b == Brightness.light ? ThemeMode.light : ThemeMode.dark,
            ),
            child: MaterialApp(
              key: UniqueKey(),
              debugShowCheckedModeBanner: false,
              theme: evtixTheme(b),
              home: RepaintBoundary(key: const Key('shot'), child: child),
            ),
          ),
        ),
      );
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 100));
      await tester.pump(const Duration(milliseconds: 100));
    }

    await show(
      'organizer',
      'Nomsa',
      StaffShell(mode: StaffMode.organiser, onBuyerView: () {}),
    );
    await shoot(tester, 'staff-organiser-home');
    await show(
      'organizer',
      'Nomsa',
      const OrganiserEventScreen(eventId: 'e1', title: 'Amapiano After Dark'),
    );
    await shoot(tester, 'staff-organiser-event');
    await show(
      'admin',
      'Zanele',
      StaffShell(mode: StaffMode.admin, onBuyerView: () {}),
    );
    await shoot(tester, 'ux-admin-dashboard');
    await tester.tap(find.byKey(const Key('kpi-reports')));
    await tester.pumpAndSettle();
    await shoot(tester, 'staff-admin-reports');
    await show(
      'super_admin',
      'Lerato',
      StaffShell(mode: StaffMode.superAdmin, onBuyerView: () {}),
    );
    await shoot(tester, 'ux-super-admin-dashboard');
    await tester.tap(find.text('More'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Admins'));
    await tester.pumpAndSettle();
    await shoot(tester, 'staff-super-admin-admins');
    await show(
      'crew',
      'Thandiwe',
      StaffShell(mode: StaffMode.crew, onBuyerView: () {}),
    );
    await shoot(tester, 'staff-crew-home');
    for (final b in Brightness.values) {
      await show(
        'organizer',
        'Nomsa',
        const Scaffold(body: SafeArea(child: OrganiserPayouts())),
        b: b,
      );
      await shoot(tester, 'app-organiser-payouts-${b.name}');
    }
    EvtixColors.use(Brightness.dark);
  });
}
