import 'package:evtix_buyer/logic/pay.dart';
import 'package:evtix_buyer/logic/payouts_same_day.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('reserve is kept back', () {
    expect(payoutAvailable(1000, 10), 900);
    expect(payoutAvailable(99.99, 10), 89.99);
    expect(payoutAvailable(-1, 10), 0);
  });

  test('instant fee has a R5 floor and daily is free', () {
    expect(payoutFee('instant', 1000), 15);
    expect(payoutFee('instant', 100), 5);
    expect(payoutFee('daily', 1000), 0);
  });

  test('requests are checked', () {
    expect(payoutProblem(speed: 'daily', amount: 100, available: 900, bankVerified: true), isNull);
    expect(payoutProblem(speed: 'daily', amount: 100, available: 900, bankVerified: false), isNotNull);
    expect(payoutProblem(speed: 'daily', amount: 40, available: 900, bankVerified: true), isNotNull);
    expect(payoutProblem(speed: 'instant', amount: 901, available: 900, bankVerified: true), isNotNull);
  });

  test('cash and pay later show only when the server offers them', () {
    expect(railsForOrder(country: 'ZA').map((r) => r.id), isNot(contains('cash')));
    expect(railsForOrder(country: 'ZA', rails: ['cash', 'bnpl']).map((r) => r.label), ['Cash at a shop', 'Pay later']);
  });
}
