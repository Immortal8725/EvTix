import 'dart:convert';
import 'dart:io';

import 'package:evtix_buyer/api/http_api.dart';
import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/logic/pay.dart';
import 'package:evtix_buyer/session/session.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

void main() {
  test('the buyer library does not ship demo codes, staff numbers, or a mark-paid path', () {
    const forbidden = [
      '0820000000',
      '0821111111',
      '0822222222',
      '0823333333',
      '0825555555',
      'BRAAM20',
      'EVTIX50',
      'THABO2222',
      'NFC-VLATHABO1',
      '123456',
    ];
    final files = Directory('lib').listSync(recursive: true).whereType<File>().where((file) => file.path.endsWith('.dart'));
    final source = files.map((file) => file.readAsStringSync()).join('\n');
    for (final word in forbidden) {
      expect(source.contains(word), isFalse, reason: word);
    }
  });

  test('a profile round-trip does not keep a location', () async {
    final store = MemorySessionStore();
    final session = Session(store);
    await session.adopt('abc', const UserProfile(id: 'u', phone: '0712345678', name: 'Aya', city: 'Durban'));
    final saved = jsonDecode(store.userJson!) as Map<String, dynamic>;
    expect(saved.keys, isNot(contains('lat')));
    expect(saved.keys, isNot(contains('lng')));
    expect(persistedKeys, ['evtix.accessToken', 'evtix.user']);
    await session.signOut();
    expect(store.token, isNull);
  });

  test('otp responses are discarded and pay uses the real checkout path', () async {
    final seen = <String>[];
    final client = MockClient((request) async {
      seen.add('${request.method} ${request.url.path}');
      if (request.url.path.endsWith('/auth/otp/request')) {
        return http.Response(jsonEncode({'message': 'OTP sent', 'otp': '123456', 'expiresIn': 300}), 200);
      }
      if (request.url.path.endsWith('/pay')) {
        return http.Response(
          jsonEncode({
            'configured': false,
            'paid': false,
            'message': 'Payment is not configured',
            'status': 'unpaid',
            'checkoutUrl': '/pay/o1?unconfigured=1',
          }),
          200,
        );
      }
      return http.Response('{"error":"no"}', 404);
    });
    final api = HttpEvtixApi(baseUrl: 'http://api.test', client: client);
    await api.requestOtp('0712345678');
    final result = await api.pay('o1', 'card');
    expect(seen, ['POST /api/v1/auth/otp/request', 'POST /api/v1/orders/o1/pay']);
    expect(interpretPay(result), PayNext.unconfigured);
    expect(result.paid, isFalse);
  });

  test('event and order json keep the fields checkout needs', () {
    final event = EvtixEvent.fromJson({
      'id': 'e1',
      'slug': 'kasi',
      'title': 'Kasi',
      'city': 'Lagos',
      'country': 'NG',
      'currency': 'NGN',
      'studentGated': false,
      'lat': 6.5,
      'lng': 3.4,
      'ticketTypes': [
        {'id': 'ga', 'name': 'GA', 'price': 5000, 'quantityAvailable': 3, 'maxPerOrder': 4, 'soldOut': false},
      ],
    });
    expect(event.country, 'NG');
    expect(event.ticketTypes.single.price, 5000);
    final order = Order.fromJson({
      'id': 'o1',
      'status': 'held',
      'total': 0,
      'free': true,
      'secondsLeft': 600,
      'rails': ['paystack'],
      'currency': 'NGN',
      'event': {'title': 'Kasi', 'country': 'NG', 'venueName': 'Hall', 'startDateTime': '2026-10-16T18:00:00Z'},
      'items': [
        {'name': 'GA', 'quantity': 1, 'totalPrice': 0},
      ],
    });
    expect(order.isFree, isTrue);
    expect(order.rails, ['paystack']);
  });
}
