import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;

import '../logic/pay.dart';
import '../logic/safety.dart';
import 'evtix_api.dart';
import '../logic/waiting_room.dart';
import 'models.dart';
import 'attendance_models.dart';

class HttpEvtixApi implements EvtixApi {
  HttpEvtixApi({
    required this.baseUrl,
    http.Client? client,
    this.token,
    this.onUnauthorized,
    this.timeout = const Duration(seconds: 60),
    this.wakeRetries = 3,
    this.retryDelay = const Duration(seconds: 4),
  }) : _http = client ?? http.Client();

  /// The free Render test server sleeps and takes about a minute to wake.
  final Duration timeout;

  /// Extra tries while the server is waking (502/503/504 or Render's HTML holding page).
  final int wakeRetries;
  final Duration retryDelay;

  final String baseUrl;
  final http.Client _http;
  final String? Function()? token;
  final void Function()? onUnauthorized;

  @override
  Future<void> requestOtp(String phone) async {
    await _send('POST', '/api/v1/auth/otp/request', body: {'phone': phone});
  }

  @override
  Future<AuthResult> verifyOtp({
    required String phone,
    required String otp,
    String? firstName,
    String? lastName,
  }) async {
    final data = await _send('POST', '/api/v1/auth/otp/verify', body: {
      'phone': phone,
      'otp': otp,
      if (firstName != null && firstName.trim().isNotEmpty) 'firstName': firstName.trim(),
      if (lastName != null && lastName.trim().isNotEmpty) 'lastName': lastName.trim(),
    });
    return _auth(data);
  }

  AuthResult _auth(Map<String, dynamic> data) => AuthResult(
        accessToken: data['accessToken']?.toString() ?? '',
        refreshToken: data['refreshToken']?.toString() ?? '',
        needsRegistration: data['needsRegistration'] == true,
        user: UserProfile.fromJson(asJsonMap(data['user'])),
      );

  @override
  Future<AuthResult> register({required String fullName, String? email, String? idNumber}) async =>
      _auth(await _send('POST', '/api/v1/users/register', body: {
        'fullName': fullName.trim(),
        if (email != null && email.trim().isNotEmpty) 'email': email.trim(),
        if (idNumber != null && idNumber.trim().isNotEmpty) 'idNumber': idNumber.trim(),
      }));

  @override
  Future<UserProfile> setPasscode(String passcode) async =>
      UserProfile.fromJson(await _send('PUT', '/api/v1/users/passcode', body: {'passcode': passcode}));

  @override
  Future<AuthResult> passcodeLogin(String phone, String passcode) async =>
      _auth(await _send('POST', '/api/v1/auth/passcode/login', body: {'phone': phone, 'passcode': passcode}));

  @override
  Future<AuthResult> refresh(String refreshToken) async =>
      _auth(await _send('POST', '/api/v1/auth/refresh', body: {'refreshToken': refreshToken}));

  @override
  Future<AuthResult> switchRole(String role) async => _auth(await _send('POST', '/api/v1/users/role', body: {'role': role}));

  @override
  Future<String> requestRole(String role, {String? note}) async {
    final d = await _send('POST', '/api/v1/users/role-requests', body: {'role': role, 'note': ?note});
    return d['status']?.toString() ?? 'pending';
  }

  @override
  Future<UserProfile> me() async => UserProfile.fromJson(await _send('GET', '/api/v1/users/me'));

  @override
  Future<UserProfile> updateProfile({
    String? firstName,
    String? lastName,
    String? city,
    String? affiliations,
    bool? whatsappOptIn,
    bool? cityNotices,
  }) async {
    final data = await _send('PUT', '/api/v1/users/profile', body: {
      'firstName': ?firstName,
      'lastName': ?lastName,
      'city': ?city,
      'affiliations': ?affiliations,
      'whatsappOptIn': ?whatsappOptIn,
      'cityNotices': ?cityNotices,
    });
    return UserProfile.fromJson(data);
  }

  @override
  Future<List<EvtixEvent>> events() async {
    final data = await _send('GET', '/api/v1/events');
    final rows = data['events'];
    if (rows is! List) return const [];
    return rows.whereType<Map>().map((row) => EvtixEvent.fromJson(asJsonMap(row))).where((event) => event.id.isNotEmpty).toList();
  }

  @override
  Future<({List<EvtixEvent> events, int total, bool hasMore})> browse(String query) async {
    final data = await _send('GET', '/api/v1/events/browse?$query');
    final rows = data['events'];
    final list = rows is List
        ? rows.whereType<Map>().map((row) => EvtixEvent.fromJson(asJsonMap(row))).where((event) => event.id.isNotEmpty).toList()
        : <EvtixEvent>[];
    return (events: list, total: int.tryParse('${data['total']}') ?? list.length, hasMore: data['hasMore'] == true);
  }

  static List<Map<String, dynamic>> _rows(Map<String, dynamic> data, String key) {
    final rows = data[key] ?? data['items'];
    if (rows is! List) return const [];
    return rows.whereType<Map>().map(asJsonMap).toList();
  }

  @override
  Future<List<Map<String, dynamic>>> marketShops() async => _rows(await _send('GET', '/api/v1/shops'), 'shops');

  @override
  Future<List<Map<String, dynamic>>> marketResale() async => _rows(await _send('GET', '/api/v1/resale'), 'listings');

  @override
  Future<EvtixEvent> event(String slug) async => EvtixEvent.fromJson(await _send('GET', '/api/v1/events/$slug'));

  @override
  Future<({int interestedCount, bool interested})> setInterest(String eventId, bool interested) async {
    final data = await _send('POST', '/api/v1/events/$eventId/interest', body: {'interested': interested});
    return (interestedCount: int.tryParse('${data['interestedCount']}') ?? 0, interested: data['interested'] == true);
  }

  @override
  Future<Order> createOrder(String eventId, List<CartLine> items) async {
    final data = await _send('POST', '/api/v1/orders', body: {
      'eventId': eventId,
      'items': [
        for (final line in items) {'ticketTypeId': line.ticketTypeId, 'quantity': line.quantity},
      ],
    });
    return Order.fromJson(data);
  }

  @override
  Future<Order> order(String id) async => Order.fromJson(await _send('GET', '/api/v1/orders/$id'));

  @override
  Future<PayResult> pay(String orderId, String method) async {
    final data = await _send('POST', '/api/v1/orders/$orderId/pay', body: {'paymentMethod': method});
    return PayResult.fromJson(data);
  }

  @override
  Future<Order> claim(String orderId) async => Order.fromJson(await _send('POST', '/api/v1/orders/$orderId/claim', body: {}));

  @override
  Future<Order> applyPromo(String orderId, String code) async {
    final r = await _send('POST', '/api/v1/orders/$orderId/promo', body: {'code': code});
    final fresh = await _send('GET', '/api/v1/orders/$orderId');
    // While a sale runs the bigger discount wins; the server explains which one was kept.
    if (r['message'] != null) fresh['promoNote'] = r['message'].toString();
    return Order.fromJson(fresh);
  }

  @override
  Future<Order> applyCredit(String orderId) async {
    await _send('POST', '/api/v1/orders/$orderId/credit', body: {});
    return order(orderId);
  }

  @override
  Future<void> refund(String orderId, String reason) async {
    await _send('POST', '/api/v1/orders/$orderId/refund', body: {'reason': reason});
  }

  @override
  Future<List<Ticket>> myTickets() async {
    final data = await _send('GET', '/api/v1/tickets/my?rotating=true');
    final rows = data['tickets'];
    if (rows is! List) return const [];
    return rows.whereType<Map>().map((row) => Ticket.fromJson(asJsonMap(row))).toList();
  }

  @override
  Future<Ticket> ticketQr(String id) async => Ticket.fromJson(await _send('GET', '/api/v1/tickets/$id/qr?rotating=true'));

  /// Signed per-install token the server asks for on big on-sales (bot protection).
  String? deviceToken;

  @override
  Future<QueueStatus> queueStatus(String eventId) async =>
      QueueStatus.fromJson(await _send('GET', '/api/v1/events/$eventId/queue'));

  @override
  Future<QueueStatus> joinQueue(String eventId) async {
    deviceToken ??= (await _send('POST', '/api/v1/device-token'))['deviceToken']?.toString();
    return QueueStatus.fromJson(await _send('POST', '/api/v1/events/$eventId/queue/join'));
  }

  @override
  Future<String> sendTicket(String id, String phone, {String holderName = ''}) async {
    final data = await _send('POST', '/api/v1/tickets/$id/send', body: {'phone': phone, 'holderName': holderName});
    return '${data['to'] ?? phone}';
  }

  @override
  Future<int> joinWaitlist(String ticketTypeId) async {
    final data = await _send('POST', '/api/v1/waitlist/$ticketTypeId/join', body: {});
    return int.tryParse('${data['position']}') ?? 0;
  }

  @override
  Future<({String message, bool sent, String campus})> requestCampus(String email) async {
    final data = await _send('POST', '/api/v1/users/campus', body: {'email': email});
    return (message: scrubCode(data['message']?.toString() ?? 'A code was sent if that inbox can take it.'), sent: data['sent'] == true, campus: data['campus']?.toString() ?? '');
  }

  @override
  Future<String> verifyCampus(String code) async {
    final data = await _send('POST', '/api/v1/users/campus/verify', body: {'code': code});
    return data['campus']?.toString() ?? '';
  }

  @override
  Future<String> resendCampus() async {
    final data = await _send('POST', '/api/v1/users/campus/resend', body: {});
    return scrubCode(data['message']?.toString() ?? 'Resent if mail is configured.');
  }

  @override
  Future<List<String>> cityNotices() async {
    final data = await _send('GET', '/api/v1/notifications/my');
    final rows = data['notifications'];
    if (rows is! List) return const [];
    final notices = <String>[];
    for (final row in rows.whereType<Map>()) {
      final template = row['template']?.toString() ?? '';
      final body = row['body']?.toString() ?? '';
      if (template.startsWith('city_notice') && body.isNotEmpty) notices.add(body);
    }
    return notices;
  }

  @override
  Future<String> sendDigest() async {
    final data = await _send('POST', '/api/v1/campus/digest', body: {});
    if (data['sent'] == true) return 'Digest sent (${data['count'] ?? 0})';
    return data['message']?.toString() ?? 'Nothing to send';
  }

  @override
  Future<Map<String, dynamic>> split(String id) => _send('GET', '/api/v1/split/$id');

  @override
  Future<PayResult> paySplitShare(String groupId, String memberId) async =>
      PayResult.fromJson(await _send('POST', '/api/v1/group-bookings/$groupId/members/$memberId/pay', body: {}));

  @override
  Future<List<StokvelPool>> stokvels() async {
    final data = await _send('GET', '/api/v1/stokvels');
    final rows = data['stokvels'];
    if (rows is! List) return const [];
    return rows.whereType<Map>().map((row) => StokvelPool.fromJson(asJsonMap(row))).toList();
  }

  @override
  Future<StokvelPool> contribute(String id, num amount) async {
    final data = await _send('POST', '/api/v1/stokvels/$id/contribute', body: {'amount': amount, 'method': 'eft'});
    return StokvelPool.fromJson(data);
  }

  @override
  Future<Map<String, dynamic>> staffCall(String method, String path, {Object? body}) {
    if (!path.startsWith('/api/v1/')) throw ArgumentError('Staff calls must use /api/v1/ paths');
    return _send(method, path, body: body);
  }

  @override
  Future<List<int>> downloadBytes(String path) async {
    if (!path.startsWith('/api/v1/')) throw ArgumentError('Downloads must use /api/v1/ paths');
    assertSafePath(path);
    final root = baseUrl.endsWith('/') ? baseUrl.substring(0, baseUrl.length - 1) : baseUrl;
    final headers = <String, String>{};
    final tok = token?.call();
    if (tok != null && tok.isNotEmpty) headers['Authorization'] = 'Bearer $tok';
    final res = await _http.get(Uri.parse('$root$path'), headers: headers).timeout(timeout);
    if (res.statusCode != 200) {
      throw ApiException('Could not download the ticket (${res.statusCode}). Try again.', res.statusCode);
    }
    return res.bodyBytes;
  }

  @override
  Future<Map<String, dynamic>> uploadPhoto(String path, List<int> bytes, {String filename = 'photo.jpg', Map<String, String> fields = const {}}) async {
    if (!path.startsWith('/api/v1/')) throw ArgumentError('Uploads must use /api/v1/ paths');
    assertSafePath(path);
    final root = baseUrl.endsWith('/') ? baseUrl.substring(0, baseUrl.length - 1) : baseUrl;
    final request = http.MultipartRequest('POST', Uri.parse('$root$path'))
      ..headers['Accept'] = 'application/json'
      ..fields.addAll(fields)
      ..files.add(http.MultipartFile.fromBytes('file', bytes, filename: filename));
    final tok = token?.call();
    final hadToken = tok != null && tok.isNotEmpty;
    if (hadToken) request.headers['Authorization'] = 'Bearer $tok';
    final streamed = await _http.send(request).timeout(const Duration(seconds: 90));
    final text = await streamed.stream.bytesToString();
    Map<String, dynamic> data = {};
    if (text.isNotEmpty) {
      try {
        final decoded = jsonDecode(text);
        if (decoded is Map) data = asJsonMap(decoded);
      } catch (_) {}
    }
    if (streamed.statusCode == 401 && hadToken) onUnauthorized?.call();
    if (streamed.statusCode < 200 || streamed.statusCode >= 300) {
      throw ApiException(scrubCode(data['error']?.toString() ?? 'Upload failed (${streamed.statusCode})'), streamed.statusCode);
    }
    return data;
  }

  /// True for the proxy answers and HTML holding page Render serves while a sleeping server starts.
  static bool isWaking(int status, String body) {
    if (status == 502 || status == 503 || status == 504) return true;
    final b = body.trimLeft().toLowerCase();
    return b.startsWith('<!doctype html') || b.startsWith('<html');
  }

  // Home carousel, series, student profile, self check-in, lost-phone entry.
  @override
  Future<List<EvtixEvent>> heroEvents() async {
    final rows = (await _send('GET', '/api/v1/events/hero'))['events'];
    if (rows is! List) return const [];
    return rows.whereType<Map>().map((r) => EvtixEvent.fromJson(asJsonMap(r))).where((e) => e.id.isNotEmpty).toList();
  }

  @override
  Future<List<EventSession>> eventSessions(String eventId) async {
    final rows = (await _send('GET', '/api/v1/events/$eventId/sessions'))['items'];
    if (rows is! List) return const [];
    return rows.whereType<Map>().map((r) => EventSession.fromJson(asJsonMap(r))).toList();
  }

  @override
  Future<StudentProfile> studentProfile() async => StudentProfile.fromJson(await _send('GET', '/api/v1/me/student-profile'));

  @override
  Future<StudentProfile> saveStudentProfile({
    required String institution,
    required String studentNumber,
    required String uniEmail,
    required bool consent,
  }) async =>
      StudentProfile.fromJson(await _send('PUT', '/api/v1/me/student-profile', body: {
        'institution': institution,
        'studentNumber': studentNumber.trim(),
        'uniEmail': uniEmail.trim(),
        'consent': consent,
      }));

  @override
  Future<void> deleteStudentProfile() async {
    await _send('DELETE', '/api/v1/me/student-profile');
  }

  @override
  Future<CheckInResult> selfCheckIn(String eventId, {String? code, String? tag, double? lat, double? lng, double? accuracy}) async =>
      CheckInResult.fromJson(await _send('POST', '/api/v1/events/$eventId/checkin', body: {
        'code': ?code,
        'tag': ?tag,
        'lat': ?lat,
        'lng': ?lng,
        'accuracy': ?accuracy,
      }));

  @override
  Future<IdEntryStatus> idEntry() async => IdEntryStatus.fromJson(await _send('GET', '/api/v1/me/id-entry'));

  @override
  Future<IdEntryStatus> saveIdEntry({required String kind, required String number, required bool consent}) async =>
      IdEntryStatus.fromJson(await _send('PUT', '/api/v1/me/id-entry', body: {'kind': kind, 'number': number.trim(), 'consent': consent}));

  @override
  Future<IdEntryStatus> newBackupCode() async => IdEntryStatus.fromJson(await _send('POST', '/api/v1/me/id-entry/backup-code'));

  @override
  Future<IdEntryStatus> removeIdEntry() async => IdEntryStatus.fromJson(await _send('DELETE', '/api/v1/me/id-entry'));

  @override
  Future<List<AttendanceMark>> myAttendance(String eventId) async {
    final rows = (await _send('GET', '/api/v1/me/attendance?eventId=${Uri.encodeQueryComponent(eventId)}'))['marks'];
    if (rows is! List) return const [];
    return rows.whereType<Map>().map((r) => AttendanceMark.fromJson(asJsonMap(r))).toList();
  }

  Future<Map<String, dynamic>> _send(String method, String path, {Object? body}) async {
    assertSafePath(path);
    final root = baseUrl.endsWith('/') ? baseUrl.substring(0, baseUrl.length - 1) : baseUrl;
    final uri = Uri.parse('$root$path');
    final headers = {'Accept': 'application/json', 'Content-Type': 'application/json'};
    final tok = token?.call();
    final hadToken = tok != null && tok.isNotEmpty;
    if (hadToken) headers['Authorization'] = 'Bearer $tok';
    final device = deviceToken;
    if (device != null) headers['X-Device-Token'] = device;
    // Only GETs are retried after a timeout or dropped connection; other methods only when the
    // server clearly never handled the request (a waking 502/503/504 or the holding page).
    final safe = method == 'GET';
    for (var attempt = 0;; attempt++) {
      final last = attempt >= wakeRetries;
      final request = http.Request(method, uri)..headers.addAll(headers);
      if (body != null) request.body = jsonEncode(body);
      int status;
      String text;
      try {
        final streamed = await _http.send(request).timeout(timeout);
        status = streamed.statusCode;
        text = await streamed.stream.bytesToString().timeout(timeout);
      } on TimeoutException {
        if (safe && !last) {
          await Future<void>.delayed(retryDelay);
          continue;
        }
        throw ApiException('The server is taking too long. It may be waking up, so try again in a minute.', 0);
      } on http.ClientException {
        if (safe && !last) {
          await Future<void>.delayed(retryDelay);
          continue;
        }
        throw ApiException('No connection to Azantix. Check your signal and try again.', 0);
      }
      if (isWaking(status, text)) {
        if (!last) {
          await Future<void>.delayed(retryDelay);
          continue;
        }
        throw ApiException('Azantix is waking up. Try again in a minute.', status);
      }
      Map<String, dynamic> data = {};
      if (text.isNotEmpty) {
        try {
          final decoded = jsonDecode(text);
          if (decoded is Map) data = asJsonMap(decoded);
          if (decoded is List) data = {'items': decoded};
        } on FormatException {
          data = {};
        }
      }
      if (status == 401 && hadToken) onUnauthorized?.call();
      if (status < 200 || status >= 300) {
        throw ApiException(scrubCode(data['error']?.toString() ?? 'Request failed ($status)'), status);
      }
      return data;
    }
  }
}
