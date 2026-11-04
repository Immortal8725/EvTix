import 'package:flutter_test/flutter_test.dart';
import 'package:evtix_buyer/logic/transport.dart';

void main() {
  test('masks South African numbers for lift sharing', () {
    expect(maskPhone('0821234567'), '082 *** **67');
    expect(maskPhone('+27 82 123 4567'), '082 *** **67');
    expect(maskPhone('12'), '***');
    expect(liftPhone('0821234567', 'pending'), '082 *** **67');
    expect(liftPhone('0821234567', 'accepted'), '0821234567');
    expect(liftPhone('082 *** **67', 'none'), '082 *** **67');
  });

  test('ride links and paths', () {
    expect(boltLink().host, 'bolt.eu');
    expect(transportPath('e1'), '/api/v1/events/e1/transport');
    expect(orderShuttlePath('o 1'), '/api/v1/orders/o%201/shuttle');
    expect(liftReportPath('x'), '/api/v1/lifts/x/report');
  });

  test('seats left text', () {
    expect(seatsLeftText(0), 'Full');
    expect(seatsLeftText(1), '1 seat left');
    expect(seatsLeftText(12), '12 seats left');
  });
}
