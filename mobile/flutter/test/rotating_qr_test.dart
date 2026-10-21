import 'package:evtix_buyer/logic/rotating_qr.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('matches the shared API / Gate / web VULA3 vector', () {
    const t = '22222222-2222-4222-8222-222222222222';
    const e = '11111111-1111-4111-8111-111111111111';
    final tk = hmacHex('2caf3e4cabbc72a982eb010ecb5d7c296781ee17e9b3d9116631446737273748', 'ticket:$t|seed-abc');
    expect(tk, 'a6367d13eb796f096d5042adf5770e514ac161a1933066870a3e986836363026');
    expect(rotatingCode(tk, t, e, 58000000), 'VULA3.$t|$e|58000000.fe7c07324599fb02c17ee6107dec547b');
  });

  test('code changes every 30 seconds and counts down', () {
    final now = DateTime.utc(2026, 10, 24, 18, 0, 5);
    expect(secondsLeft(now), 25);
    expect(rotatingCode('k', 't', 'e', qrStep(now)), rotatingCode('k', 't', 'e', qrStep(now.add(const Duration(seconds: 10)))));
    expect(rotatingCode('k', 't', 'e', qrStep(now)), isNot(rotatingCode('k', 't', 'e', qrStep(now.add(const Duration(seconds: 30))))));
  });

  test('clock offset and SA cellphone', () {
    expect(clockOffset('2026-10-24T18:00:10Z', DateTime.utc(2026, 10, 24, 18)), const Duration(seconds: 10));
    expect(clockOffset('', DateTime.now()), Duration.zero);
    expect(saCell('+27 82 111 1111'), '0821111111');
    expect(saCell('123'), '');
  });
}
