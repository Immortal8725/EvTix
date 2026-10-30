import 'package:flutter_test/flutter_test.dart';
import 'package:evtix_buyer/logic/cashless.dart';

void main() {
  test('cashless helpers', () {
    expect(randCents(12550), 'R125.50');
    expect(balanceCents({'balanceCents': 900}), 900);
    expect(balanceCents({}), 0);
    expect(topupProblem(500, 0), 'Top up at least R10');
    expect(topupProblem(250000, 0), 'Top up at most R2 000 at a time');
    expect(topupProblem(100000, 450000), 'A wallet can hold at most R5 000');
    expect(topupProblem(5000, 0), isNull);
    expect(cashlessWalletPath('e1'), '/api/v1/events/e1/cashless');
    expect(walletStatusLabel('frozen'), contains('Paused'));
  });
}
