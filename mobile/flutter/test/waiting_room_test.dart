import 'package:evtix_buyer/logic/waiting_room.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('wait wording', () {
    expect(formatWait(20), 'under a minute');
    expect(formatWait(600), 'about 10 minutes');
    expect(formatWait(5400), 'about 1 hour 30 min');
    expect(groupThousands(100000), '100 000');
    const q = QueueStatus(enabled: true, bigOnsale: true, joined: true, admitted: false, ahead: 12500, etaSeconds: 2500, early: true);
    expect(waitText(q), contains('12 500 people ahead'));
    expect(waitText(q), contains('random'));
  });

  test('parses server status', () {
    final q = QueueStatus.fromJson({'enabled': true, 'bigOnsale': true, 'joined': true, 'position': 5, 'ahead': 4, 'etaSeconds': 60});
    expect(q.show, isTrue);
    expect(q.position, 5);
    expect(const QueueStatus(enabled: false, bigOnsale: false, joined: false, admitted: false).show, isFalse);
  });
}
