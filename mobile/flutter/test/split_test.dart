import 'package:evtix_buyer/logic/split.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('split phases read plainly', () {
    expect(splitPhaseNote('circle'), contains('circle'));
    expect(splitPhaseNote('expired'), contains('back on sale'));
    expect(splitPhaseNote('open'), isEmpty);
    expect(splitSeatLabel('released'), 'Back on sale');
    expect(splitSeatLabel('claimed'), 'Paid');
  });
}
