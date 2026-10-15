import 'dart:io';

import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/screens/delete_data_screen.dart';
import 'package:evtix_buyer/screens/terms_screen.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:evtix_buyer/theme/theme_mode.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'capture_test.dart' show loadBrandFonts, shoot;
import 'support/fake_api.dart';

Future<FakeApi> _pump(WidgetTester tester, Widget home, Map<String, Map<String, dynamic>> data, Brightness b) async {
  EvtixColors.use(b);
  final api = FakeApi(staffData: data);
  final session = Session(MemorySessionStore());
  await session.adopt('t', const UserProfile(id: 'u', phone: '0822222222', name: 'Thabo Mokoena', role: 'buyer'));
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
        home: RepaintBoundary(key: const Key('shot'), child: home),
      ),
    ),
  ));
  await tester.pump();
  await tester.pump(const Duration(milliseconds: 150));
  return api;
}

void main() {
  testWidgets('request needs the confirmation tick, then posts to the API', (tester) async {
    tester.view.physicalSize = const Size(1080, 2600);
    tester.view.devicePixelRatio = 3;
    addTearDown(tester.view.resetPhysicalSize);
    final api = await _pump(tester, const DeleteDataScreen(), {
      DeleteDataScreen.path: {'request': null, 'blockers': <String>[]},
    }, Brightness.dark);
    expect(find.byKey(const Key('legal-draft')), findsOneWidget);
    final btn = tester.widget<Widget>(find.byKey(const Key('request-deletion')));
    expect(btn, isNotNull);
    await tester.ensureVisible(find.byKey(const Key('request-deletion')));
    await tester.tap(find.byKey(const Key('request-deletion')), warnIfMissed: false);
    await tester.pump();
    expect(api.calls.where((c) => c == 'staff:POST:${DeleteDataScreen.path}'), isEmpty);
    await tester.ensureVisible(find.byKey(const Key('deletion-sure')));
    await tester.tap(find.byKey(const Key('deletion-sure')));
    await tester.pump();
    await tester.ensureVisible(find.byKey(const Key('request-deletion')));
    await tester.tap(find.byKey(const Key('request-deletion')));
    await tester.pump();
    expect(api.calls, contains('staff:POST:${DeleteDataScreen.path}'));
  });

  testWidgets('capture delete-data and terms screens', (tester) async {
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
      await _pump(tester, const DeleteDataScreen(), {
        DeleteDataScreen.path: {'request': null, 'blockers': ['1 ticket(s) for upcoming events: transfer or refund them first']},
      }, b);
      await shoot(tester, 'delete-data-1-request-$tag');
      await _pump(tester, const DeleteDataScreen(), {
        DeleteDataScreen.path: {'request': {'id': 'r1', 'status': 'pending', 'requestedAt': '2026-10-15T10:00:00Z'}, 'blockers': <String>[]},
      }, b);
      await shoot(tester, 'delete-data-2-pending-$tag');
      await _pump(tester, const TermsScreen(), const {}, b);
      await shoot(tester, 'terms-$tag');
    }
  });
}
