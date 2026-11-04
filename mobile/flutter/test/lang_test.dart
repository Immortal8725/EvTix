import 'dart:convert';
import 'dart:io';

import 'package:evtix_buyer/l10n/lang.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  test('every language has every key', () {
    Set<String> keys(String l) => (jsonDecode(File('lib/l10n/app_$l.arb').readAsStringSync()) as Map<String, dynamic>)
        .keys.where((k) => !k.startsWith('@')).toSet();
    final en = keys('en');
    for (final l in LangController.codes) {
      expect(keys(l), en, reason: l);
    }
  });

  testWidgets('switching language changes our strings and is saved', (tester) async {
    SharedPreferences.setMockInitialValues({});
    final lang = LangController();
    await tester.pumpWidget(LangScope(
      controller: lang,
      child: MaterialApp(home: Builder(builder: (c) => Scaffold(body: Column(children: [Text(c.tr.checkoutTitle), const LanguagePicker()])))),
    ));
    expect(find.text('Checkout'), findsOneWidget);
    await lang.set('zu');
    await tester.pump();
    expect(find.text('Khokha'), findsOneWidget);
    expect(find.textContaining('Ukuhumusha'), findsOneWidget);
    expect((await SharedPreferences.getInstance()).getString('azantix_lang'), 'zu');
  });

  testWidgets('no scope falls back to English', (tester) async {
    await tester.pumpWidget(MaterialApp(home: Builder(builder: (c) => Text(c.tr.accountTitle))));
    expect(find.text('Account'), findsOneWidget);
  });
}
