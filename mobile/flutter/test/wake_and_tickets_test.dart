import 'dart:async';
import 'dart:convert';

import 'package:evtix_buyer/api/http_api.dart';
import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/logic/event_draft.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

HttpEvtixApi apiWith(MockClient c, {int retries = 3, Duration timeout = const Duration(seconds: 60)}) =>
    HttpEvtixApi(baseUrl: 'https://x.test', client: c, wakeRetries: retries, retryDelay: Duration.zero, timeout: timeout);

void main() {
  test('a ticket draft sends its description with the rest of the standard', () {
    final t = TicketDraft(name: ' VIP ', price: '600', quantity: '40', maxPerOrder: '4', studentOnly: true, description: ' Lounge ');
    expect(t.toJson(), {'name': 'VIP', 'price': 600, 'quantity': 40, 'description': 'Lounge', 'maxPerOrder': 4, 'studentOnly': true});
  });

  test('Render waking answers are recognised', () {
    expect(HttpEvtixApi.isWaking(503, ''), isTrue);
    expect(HttpEvtixApi.isWaking(200, '<!DOCTYPE html><html>Service waking up</html>'), isTrue);
    expect(HttpEvtixApi.isWaking(200, '{"ok":true}'), isFalse);
    expect(HttpEvtixApi.isWaking(404, '{"error":"x"}'), isFalse);
  });

  test('retries through the holding page and 502s until the server answers', () async {
    var calls = 0;
    final c = MockClient((r) async {
      calls++;
      if (calls == 1) return http.Response('<html>waking</html>', 200);
      if (calls == 2) return http.Response('bad gateway', 502);
      return http.Response(jsonEncode({'ok': true}), 200);
    });
    final data = await apiWith(c).staffCall('POST', '/api/v1/staff/x', body: {'a': 1});
    expect(data['ok'], isTrue);
    expect(calls, 3);
  });

  test('gives a plain message when the server never wakes', () async {
    final c = MockClient((r) async => http.Response('<html>waking</html>', 503));
    expect(() => apiWith(c, retries: 1).staffCall('GET', '/api/v1/x'),
        throwsA(isA<ApiException>().having((e) => e.message, 'message', contains('waking up'))));
  });

  test('GET retries after a timeout, POST does not (it may already have gone through)', () async {
    var gets = 0;
    final slowOnce = MockClient((r) async {
      gets++;
      if (gets == 1) await Completer<void>().future.timeout(const Duration(milliseconds: 50), onTimeout: () {});
      if (gets == 1) await Future<void>.delayed(const Duration(milliseconds: 200));
      return http.Response('{"ok":true}', 200);
    });
    final get = await apiWith(slowOnce, timeout: const Duration(milliseconds: 100)).staffCall('GET', '/api/v1/x');
    expect(get['ok'], isTrue);
    expect(gets, 2);

    var posts = 0;
    final slow = MockClient((r) async {
      posts++;
      await Future<void>.delayed(const Duration(milliseconds: 200));
      return http.Response('{"ok":true}', 200);
    });
    await expectLater(apiWith(slow, timeout: const Duration(milliseconds: 100)).staffCall('POST', '/api/v1/x', body: {}),
        throwsA(isA<ApiException>()));
    expect(posts, 1);
  });

  test('normal errors are not retried and keep the server message', () async {
    var calls = 0;
    final c = MockClient((r) async {
      calls++;
      return http.Response('{"error":"Staff login failed"}', 401);
    });
    await expectLater(apiWith(c).staffCall('POST', '/api/v1/staff/login', body: {}),
        throwsA(isA<ApiException>().having((e) => e.message, 'message', 'Staff login failed')));
    expect(calls, 1);
  });
}
