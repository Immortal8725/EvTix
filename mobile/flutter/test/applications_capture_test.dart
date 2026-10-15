import 'dart:io';

import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/screens/applications_screen.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:evtix_buyer/theme/theme_mode.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'capture_test.dart' show loadBrandFonts, shoot;
import 'support/application_samples.dart';
import 'support/fake_api.dart';

void main() {
  testWidgets('capture my applications in both modes', (tester) async {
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
      Future<void> show(Map<String, Map<String, dynamic>> data) async {
        final session = Session(MemorySessionStore());
        await session.adopt('t', const UserProfile(id: 'u', phone: '0822222222', name: 'Thabo Mokoena', role: 'buyer'));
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
              home: const RepaintBoundary(key: Key('shot'), child: ApplicationsScreen()),
            ),
          ),
        ));
        await tester.pump();
        await tester.pump(const Duration(milliseconds: 150));
        await tester.pump(const Duration(milliseconds: 150));
      }

      await show(applicationSamples());
      await shoot(tester, 'applications-1-mixed-$tag');
      await show({
        '/api/v1/users/applications': {'applications': <Object>[], 'roles': ['buyer']},
      });
      await shoot(tester, 'applications-2-empty-$tag');
    }
    EvtixColors.use(Brightness.dark);
  });
}
