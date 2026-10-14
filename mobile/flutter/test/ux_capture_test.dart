import 'dart:io';

import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/app.dart';
import 'package:evtix_buyer/logic/event_draft.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/screens/browse_screen.dart';
import 'package:evtix_buyer/screens/event_screen.dart';
import 'package:evtix_buyer/logic/staff_mode.dart';
import 'package:evtix_buyer/screens/staff/staff_shell.dart';
import 'package:evtix_buyer/screens/staff/create_event.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:evtix_buyer/theme/theme_mode.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

import 'capture_test.dart' show loadBrandFonts, shoot;
import 'staff_ux_test.dart' show filledDraft;
import 'support/fake_api.dart';
import 'support/samples.dart';
import 'support/staff_samples.dart';

/// Full-screen scan result as the scanner shows it: green or red with labels, same in both themes.
Widget scanResult(bool valid) => Scaffold(
      backgroundColor: valid ? const Color(0xFF0B6B2F) : const Color(0xFFB0141E),
      body: SafeArea(
        child: Center(
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            Icon(valid ? Icons.check_circle : Icons.cancel, size: 140, color: Colors.white),
            const SizedBox(height: 16),
            Text(valid ? 'VALID' : 'INVALID', style: const TextStyle(color: Colors.white, fontSize: 56, fontWeight: FontWeight.w800)),
            const SizedBox(height: 8),
            Text(valid ? 'General Admission · Thabo M.\nAdmit 1' : 'Already scanned at 19:42\nGate B',
                textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontSize: 22, fontWeight: FontWeight.w600)),
          ]),
        ),
      ),
    );

/// Screenshots for the staff UX review: each create-event step and the
/// buyer home in light and dark. Written to /tmp/evtix-shots/ux-*.png.
void main() {
  testWidgets('capture create-event steps and themes', (tester) async {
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
    final session = Session(MemorySessionStore());
    await session.adopt('t', const UserProfile(id: 'u', phone: '0', name: 'Nomsa', role: 'organizer'));

    Future<void> show(Widget child, {Brightness b = Brightness.dark, List<EvtixEvent> catalog = const []}) async {
      await tester.pumpWidget(EvtixScope(
        api: FakeApi(catalog: catalog, staffData: staffSamples()),
        session: session,
        readLocation: () async => null,
        openUrl: (_) async => true,
        child: ThemeScope(
          controller: ThemeController(b == Brightness.light ? ThemeMode.light : ThemeMode.dark),
          child: MaterialApp(
            key: UniqueKey(),
            debugShowCheckedModeBanner: false,
            theme: evtixTheme(b),
            home: RepaintBoundary(key: const Key('shot'), child: child),
          ),
        ),
      ));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 100));
    }

    var n = 1;
    for (final step in CreateStep.values) {
      // Step 1 starts empty with the missing-field note showing; later steps use a filled draft.
      final draft = step == CreateStep.details ? EventDraft() : filledDraft();
      await show(CreateEventScreen(draft: draft, initialStep: step));
      if (step == CreateStep.details) {
        await tester.enterText(find.byKey(const Key('f-title')), 'Soweto Jazz Picnic');
        await tester.tap(find.byKey(const Key('step-next')));
        await tester.pump();
        FocusManager.instance.primaryFocus?.unfocus();
        await tester.pump();
      }
      await shoot(tester, 'ux-create-$n-${step.name}');
      n++;
    }
    await show(CreateEventScreen(draft: filledDraft(), initialStep: CreateStep.review), b: Brightness.light);
    await shoot(tester, 'ux-create-7-review-light');

    final events = [sampleEvent(), capeEvent()];
    for (final b in Brightness.values) {
      final buyer = Session(MemorySessionStore());
      final theme = ThemeController(b == Brightness.light ? ThemeMode.light : ThemeMode.dark);
      await tester.pumpWidget(RepaintBoundary(
        key: const Key('shot'),
        child: EvtixApp(api: FakeApi(catalog: events), session: buyer, readLocation: () async => null, openUrl: (_) async => true, theme: theme),
      ));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 200));
      expect(find.byType(BrowseScreen), findsOneWidget);
      await shoot(tester, 'ux-buyer-home-${b.name}');
    }
    for (final b in Brightness.values) {
      await show(EventScreen(slug: 'kasi-soul', initial: sampleEvent()), b: b, catalog: [sampleEvent()]);
      await shoot(tester, 'ux-event-${b.name}');
      await show(StaffShell(mode: StaffMode.superAdmin, onBuyerView: () {}), b: b);
      await shoot(tester, 'ux-admin-dashboard-${b.name}');
      await show(scanResult(true), b: b);
      await shoot(tester, 'ux-scan-valid-${b.name}');
      await show(scanResult(false), b: b);
      await shoot(tester, 'ux-scan-invalid-${b.name}');
    }
    EvtixColors.use(Brightness.dark);
  });
}
