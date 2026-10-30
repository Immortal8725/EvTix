import 'package:evtix_buyer/logic/smart_campus.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('profile checks mirror the server', () {
    expect(profileProblem(kind: 'church', instagram: '@wits_scf', whatsappUrl: 'https://chat.whatsapp.com/x'), isNull);
    expect(profileProblem(kind: 'cult'), contains('Pick'));
    expect(profileProblem(kind: 'society', website: 'http://x'), contains('https'));
    expect(profileProblem(kind: 'society', whatsappUrl: 'https://evil.example'), contains('WhatsApp'));
  });

  test('labels and bar', () {
    expect(priceLabel(0), 'Free');
    expect(priceLabel(149.5), 'From R150');
    expect(hubSlug(' UCT '), 'uct');
    expect(forecastBar(50, 80, 100), (0.5, 0.30000000000000004));
    expect(forecastBar(150, 300, 100), (1.0, 0.0));
    expect(forecastBar(1, 2, 0), (0.0, 0.0));
  });
}
