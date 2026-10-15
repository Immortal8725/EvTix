import 'dart:io';

import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/screens/staff/vendor_mode.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:evtix_buyer/theme/theme_mode.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'capture_test.dart' show loadBrandFonts, shoot;
import 'support/fake_api.dart';
import 'support/staff_samples.dart';

void main() {
  testWidgets('capture vendor portal screens in both modes', (tester) async {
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
    final api = FakeApi(staffData: staffSamples());

    for (final b in Brightness.values) {
      final tag = b == Brightness.dark ? 'dark' : 'light';
      EvtixColors.use(b);
      Future<void> show(String role, Widget child) async {
        final session = Session(MemorySessionStore());
        await session.adopt('t', UserProfile(id: 'u', phone: '0', name: 'Bongani', role: role));
        await tester.pumpWidget(EvtixScope(
          api: api,
          session: session,
          readLocation: () async => null,
          openUrl: (_) async => true,
          child: ThemeScope(
            controller: ThemeController(b == Brightness.dark ? ThemeMode.dark : ThemeMode.light),
            child: MaterialApp(
              key: UniqueKey(),
              debugShowCheckedModeBanner: false,
              theme: evtixTheme(b),
              home: RepaintBoundary(key: const Key('shot'), child: Scaffold(body: SafeArea(child: child))),
            ),
          ),
        ));
        await tester.pump();
        await tester.pump(const Duration(milliseconds: 100));
        await tester.pump(const Duration(milliseconds: 100));
      }

      for (final (i, name) in [(0, 'briefs'), (1, 'quotes'), (2, 'work')]) {
        await show('vendor', VendorHome(key: UniqueKey(), initialTab: i));
        await shoot(tester, 'vendor-$name-$tag');
      }
    }
    EvtixColors.use(Brightness.dark);
  });
}
