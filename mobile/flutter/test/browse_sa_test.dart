import 'package:evtix_buyer/logic/browse.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('filters are South African cities only', () {
    expect(browsePlaces.map((p) => p.$2).join(' '), isNot(matches(RegExp('Nigeria|Kenya|Lagos|Nairobi'))));
    expect(browsePlaces.first.$2, 'All of SA');
  });

  test('non-SA events are hidden; city chips match suburbs', () {
    expect(shownInSa('ZA'), isTrue);
    expect(shownInSa(''), isTrue);
    expect(shownInSa('NG'), isFalse);
    expect(placeMatches('Pretoria', 'Hatfield, Pretoria'), isTrue);
    expect(placeMatches('Durban', 'Johannesburg'), isFalse);
    expect(placeMatches('all', 'Anywhere'), isTrue);
  });
}
