import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/logic/nearby.dart';
import 'package:evtix_buyer/scope.dart';
import 'package:evtix_buyer/screens/account_screen.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:evtix_buyer/theme/choice.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/fake_api.dart';

void main() {
  tearDown(() => BrandPalettes.use('gold'));

  test('theme choice persists locally and the heat ramp follows it', () async {
    final store = MemoryThemeStore();
    final choice = ThemeChoice(store);
    await choice.select('navy');
    expect(choice.value, 'navy');
    expect(await store.read(), 'navy');

    final restored = ThemeChoice(store);
    await restored.restore();
    expect(restored.value, 'navy');
    expect(heatColor(0), const Color(0xFF1558E0));
    expect(heatColor(4), const Color(0xFF7B3FF2));
    expect(heatColor(12), const Color(0xFF5B21B6));
    expect(heatColor(20), const Color(0xFFBE185D));
    expect(EvtixColors.gold, const Color(0xFF7EB6FF));
    expect(EvtixColors.onFill, const Color(0xFFFFFFFF));

    await choice.select('gold');
    expect(heatColor(0), const Color(0xFF8A5A12));
    expect(EvtixColors.fill, const Color(0xFFD4AF37));
    expect(EvtixColors.onFill, EvtixColors.ink);
  });

  testWidgets('account saves the theme on the profile when signed in', (tester) async {
    final api = FakeApi();
    final session = Session(MemorySessionStore());
    await session.adopt('token', const UserProfile(id: 'u1', phone: '0712345678', name: 'Aya'));
    final theme = ThemeChoice(MemoryThemeStore());
    await tester.pumpWidget(EvtixScope(
      api: api,
      session: session,
      theme: theme,
      readLocation: () async => null,
      openUrl: (_) async => true,
      child: ListenableBuilder(
        listenable: theme,
        builder: (context, _) {
          BrandPalettes.use(theme.value);
          return const MaterialApp(home: AccountScreen());
        },
      ),
    ));

    await tester.tap(find.text('Navy'));
    await tester.pumpAndSettle();
    expect(theme.value, 'navy');
    expect(api.calls, contains('theme:navy'));
    expect(session.user?.theme, 'navy');
  });
}
