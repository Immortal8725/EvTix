import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:evtix_buyer/theme/controls.dart';

void main() {
  test('only absolute http(s) banner URLs are usable', () {
    expect(EventBanner.usable('https://images.unsplash.com/photo-1?w=1600'), isTrue);
    expect(EventBanner.usable(''), isFalse);
    expect(EventBanner.usable('/uploads/a.jpg'), isFalse);
    expect(EventBanner.usable('javascript:alert(1)'), isFalse);
  });

  testWidgets('empty banner renders nothing', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: Scaffold(body: EventBanner(''))));
    expect(find.byType(Image), findsNothing);
  });

  testWidgets('https banner renders an Image', (tester) async {
    await tester.pumpWidget(const MaterialApp(home: Scaffold(body: EventBanner('https://example.com/a.jpg'))));
    expect(find.byType(Image), findsOneWidget);
  });
}
