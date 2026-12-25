import 'dart:io';

import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/logic/staff_mode.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/screens/account_screen.dart';
import 'package:evtix_buyer/screens/auth/role_picker_screen.dart';
import 'package:evtix_buyer/screens/staff/staff_shell.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:evtix_buyer/theme/theme_mode.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'capture_test.dart' show loadBrandFonts, shoot;
import 'support/fake_api.dart';

void main() {
  testWidgets('capture role switcher', (tester) async {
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
    EvtixColors.use(Brightness.dark);
    final session = Session(MemorySessionStore());
    await session.adopt('t', const UserProfile(
        id: 'u', phone: '0820000000', name: 'Sandile', role: 'super_admin', roles: ['buyer', 'organizer', 'crew', 'super_admin']));
    Future<void> show(Widget home, String name) async {
      await tester.pumpWidget(EvtixScope(
        api: FakeApi(),
        session: session,
        readLocation: () async => null,
        openUrl: (_) async => true,
        child: ThemeScope(
          controller: ThemeController(ThemeMode.dark),
          child: MaterialApp(
            key: UniqueKey(),
            debugShowCheckedModeBanner: false,
            theme: evtixTheme(Brightness.dark),
            home: RepaintBoundary(key: const Key('shot'), child: home),
          ),
        ),
      ));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));
      await shoot(tester, name);
    }

    await show(const AccountScreen(), 'roleswitch-1-account');
    await show(StaffShell(mode: StaffMode.superAdmin, body: const Center(child: Text('Admin dashboard preview'))), 'roleswitch-2-staff');
    await show(const RolePickerScreen(), 'roleswitch-3-picker');
  });
}
