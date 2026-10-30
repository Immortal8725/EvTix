import 'package:evtix_buyer/logic/reach.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('tiers match the API', () {
    expect(rewardTier(0), 'Newbie');
    expect(rewardTier(150), 'Jol-goer');
    expect(rewardTier(1200), 'Legend');
    expect(pointsToNext(50), 100);
    expect(pointsToNext(1000), 0);
  });

  test('friends going line', () {
    expect(friendsLine([]), '');
    expect(friendsLine(['Thandi', 'Sipho', 'Lerato', 'Ayanda']), 'Thandi, Sipho and 2 others you know are going');
  });

  test('data saver keeps the QR', () {
    expect(showImage(dataSaver: true), isFalse);
    expect(showImage(dataSaver: true, essential: true), isTrue);
    expect(showImage(dataSaver: false), isTrue);
  });
}
