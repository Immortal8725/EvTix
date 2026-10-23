import 'package:evtix_buyer/logic/placeholder.dart';
import 'package:evtix_buyer/theme/brand.dart';
import 'package:evtix_buyer/theme/controls.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('hash matches the web (FNV-1a)', () {
    expect(titleHash(''), 2166136261);
    expect(titleHash('a'), 0xe40c292c);
    expect(titleHash('  Soweto Comedy Live '), titleHash('soweto comedy live'));
  });

  test('tint is stable and in range', () {
    for (final t in ['Mamelodi Gospel Night', 'TUT Campus Bash', 'Umlazi Beach Braai', '']) {
      expect(placeholderTint(t), inInclusiveRange(0, placeholderTints - 1));
      expect(placeholderTint(t), placeholderTint(t));
    }
  });

  test('initials skip small words', () {
    expect(placeholderInitials('The Soweto Comedy Live'), 'SC');
    expect(placeholderInitials('Jazz at the Lake'), 'JL');
    expect(placeholderInitials('Kwaito'), 'K');
    expect(placeholderInitials('  '), 'A');
  });

  test('alt text', () {
    expect(placeholderAlt('Umlazi Beach Braai'), 'Umlazi Beach Braai: no photo yet, Azantix placeholder');
    expect(placeholderAlt(''), 'Azantix event, no photo yet');
  });

  for (final b in [Brightness.dark, Brightness.light]) {
    testWidgets('EventBanner shows placeholder with no photo ($b)', (tester) async {
      EvtixColors.use(b);
      await tester.pumpWidget(const MaterialApp(home: Scaffold(body: EventBanner('', title: 'Soweto Comedy Live'))));
      expect(find.byKey(const Key('event-placeholder')), findsOneWidget);
      expect(find.bySemanticsLabel('Soweto Comedy Live: no photo yet, Azantix placeholder'), findsOneWidget);
      EvtixColors.use(Brightness.dark);
    });
  }

  testWidgets('EventBanner with no photo and no title shows nothing', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: Scaffold(body: EventBanner(''))));
    expect(find.byKey(const Key('event-placeholder')), findsNothing);
  });
}
