import 'package:evtix_buyer/api/attendance_models.dart';
import 'package:evtix_buyer/logic/waiting_room.dart';
import 'package:evtix_buyer/api/evtix_api.dart';
import 'package:evtix_buyer/api/models.dart';
import 'package:evtix_buyer/logic/pay.dart';

class FakeApi implements EvtixApi {
  /// Market rows for widget tests.
  List<Map<String, dynamic>> shops = const [];
  List<Map<String, dynamic>> resale = const [];

  @override
  Future<List<Map<String, dynamic>>> marketShops() async => shops;

  @override
  Future<List<Map<String, dynamic>>> marketResale() async => resale;

  FakeApi({this.held, this.catalog = const [], this.staffData = const {}, this.meRole = 'buyer'});

  String meRole;

  /// Canned staff responses keyed by path (query string ignored).
  Map<String, Map<String, dynamic>> staffData;

  Order? held;
  List<EvtixEvent> catalog;
  final List<String> calls = [];
  final List<Object?> bodies = [];

  /// When set, staff calls fail with this (to show server validation).
  Object? staffError;

  @override
  Future<void> requestOtp(String phone) async {
    calls.add('otp:$phone');
  }

  @override
  Future<AuthResult> verifyOtp({
    required String phone,
    required String otp,
    String? firstName,
    String? lastName,
  }) async {
    calls.add('verify:$phone');
    final user = nextUser ?? UserProfile(id: 'u1', phone: phone, name: firstName ?? 'Buyer', city: 'Cape Town', registered: !newNumber);
    return AuthResult(accessToken: 'token', refreshToken: 'refresh', user: user, needsRegistration: newNumber);
  }

  UserProfile? nextUser;
  bool newNumber = false;

  @override
  Future<AuthResult> register({required String fullName, String? email, String? idNumber}) async {
    calls.add('register:$fullName');
    final user = UserProfile(id: 'u1', phone: '0820000001', name: fullName, roles: nextUser?.roles ?? const ['buyer']);
    return AuthResult(accessToken: 'token2', refreshToken: 'refresh2', user: user);
  }

  @override
  Future<UserProfile> setPasscode(String passcode) async {
    calls.add('passcode-set');
    return UserProfile(id: 'u1', phone: '0820000001', name: 'Buyer', hasPasscode: true);
  }

  @override
  Future<AuthResult> passcodeLogin(String phone, String passcode) async {
    calls.add('passcode-login:$phone');
    if (passcode != '482913') throw Exception('Wrong number or passcode. Use the SMS code instead.');
    final user = nextUser ?? UserProfile(id: 'u1', phone: phone, name: 'Buyer');
    return AuthResult(accessToken: 'token', refreshToken: 'refresh', user: user);
  }

  @override
  Future<AuthResult> refresh(String refreshToken) async {
    calls.add('refresh');
    final user = nextUser ?? const UserProfile(id: 'u1', phone: '0820000001', name: 'Buyer');
    return AuthResult(accessToken: 'token3', refreshToken: 'refresh3', user: user);
  }

  @override
  Future<AuthResult> switchRole(String role) async {
    calls.add('role:$role');
    final base = nextUser ?? const UserProfile(id: 'u1', phone: '0820000001', name: 'Buyer');
    if (!base.roles.contains(role)) throw Exception('That role has not been granted to your number');
    return AuthResult(
      accessToken: 'token-$role',
      user: UserProfile(id: base.id, phone: base.phone, name: base.name, role: role, roles: base.roles),
    );
  }

  @override
  Future<String> requestRole(String role, {String? note}) async {
    calls.add('request:$role');
    return 'pending';
  }

  @override
  Future<UserProfile> me() async => UserProfile(id: 'u1', phone: '0712345678', name: 'Buyer', city: 'Cape Town', role: meRole);

  @override
  Future<UserProfile> updateProfile({
    String? firstName,
    String? lastName,
    String? city,
    String? affiliations,
    bool? whatsappOptIn,
    bool? cityNotices,
  }) async {
    return UserProfile(id: 'u1', phone: '0712345678', name: 'Buyer', city: city ?? '', whatsappOptIn: whatsappOptIn ?? false, cityNotices: cityNotices ?? false);
  }

  @override
  Future<List<EvtixEvent>> events() async => catalog;

  final browseQueries = <String>[];

  @override
  Future<({List<EvtixEvent> events, int total, bool hasMore})> browse(String query) async {
    browseQueries.add(query);
    final q = Uri.splitQueryString(query);
    final list = catalog.where((e) => q['free'] != 'true' || e.ticketTypes.any((t) => t.price == 0)).toList();
    return (events: list, total: list.length, hasMore: false);
  }

  @override
  Future<EvtixEvent> event(String slug) async => catalog.firstWhere((event) => event.slug == slug);

  @override
  Future<({int interestedCount, bool interested})> setInterest(String eventId, bool interested) async => (interestedCount: 2, interested: interested);

  @override
  Future<Order> createOrder(String eventId, List<CartLine> items) async => held!;

  @override
  Future<Order> order(String id) async => held!;

  @override
  Future<PayResult> pay(String orderId, String method) async {
    calls.add('pay:$method');
    return const PayResult(configured: false, paid: false, message: 'Payment is not configured', status: 'unpaid', checkoutUrl: '/pay/o1?unconfigured=1');
  }

  @override
  Future<Order> claim(String orderId) async => held!;

  @override
  Future<Order> applyPromo(String orderId, String code) async => held!;

  @override
  Future<Order> applyCredit(String orderId) async => held!;

  @override
  Future<void> refund(String orderId, String reason) async {}

  @override
  Future<List<Ticket>> myTickets() async => const [];

  @override
  Future<Ticket> ticketQr(String id) async => const Ticket(id: 't1', bookingReference: 'EVT-7K2M', status: 'valid', ticketType: 'GA', qrData: 'evtix.ticket.EVT-7K2M.window');

  final sentTickets = <String>[];

  QueueStatus queue = const QueueStatus(enabled: false, bigOnsale: false, joined: false, admitted: false);

  @override
  Future<QueueStatus> queueStatus(String eventId) async => queue;

  @override
  Future<QueueStatus> joinQueue(String eventId) async {
    queue = QueueStatus(enabled: true, bigOnsale: queue.bigOnsale, joined: true, admitted: false, position: 1201, ahead: 1200,
        etaSeconds: 240, early: true, admitPerMinute: 300);
    return queue;
  }

  @override
  Future<String> sendTicket(String id, String phone, {String holderName = ''}) async {
    sentTickets.add('$id>$phone');
    return '${phone.substring(0, 3)} *** ${phone.substring(phone.length - 4)}';
  }

  @override
  Future<int> joinWaitlist(String ticketTypeId) async => 1;

  @override
  Future<({String message, bool sent, String campus})> requestCampus(String email) async => (message: 'A code was sent to your university email. It expires in 5 minutes.', sent: true, campus: 'Wits');

  @override
  Future<String> verifyCampus(String code) async => 'Wits';

  @override
  Future<String> resendCampus() async => 'Resent';

  @override
  Future<List<String>> cityNotices() async => const [];

  @override
  Future<String> sendDigest() async => 'Nothing to send';

  Map<String, dynamic> splitData = const {};

  @override
  Future<Map<String, dynamic>> split(String id) async {
    calls.add('split:$id');
    return splitData;
  }

  @override
  Future<PayResult> paySplitShare(String groupId, String memberId) async {
    calls.add('splitPay:$groupId:$memberId');
    return PayResult.fromJson(const {'status': 'payment_pending'});
  }

  @override
  Future<List<StokvelPool>> stokvels() async => const [];

  @override
  Future<StokvelPool> contribute(String id, num amount) async {
    return StokvelPool(id: id, name: 'Pool', status: 'saving', target: 1000, pooled: amount, eventTitle: 'Show');
  }

  @override
  Future<Map<String, dynamic>> staffCall(String method, String path, {Object? body}) async {
    calls.add('staff:$method:$path');
    bodies.add(body);
    if (staffError != null) throw staffError!;
    final canned = staffData[path.split('?').first];
    if (canned != null) return canned;
    if (method == 'POST' && path == '/api/v1/events') return {'id': 'new-event', 'status': 'draft'};
    return <String, dynamic>{};
  }

  final uploads = <String>[];

  @override
  Future<List<int>> downloadBytes(String path) async {
    calls.add('download:$path');
    if (staffError != null) throw staffError!;
    return '%PDF-1.4 fake'.codeUnits;
  }

  @override
  Future<Map<String, dynamic>> uploadPhoto(String path, List<int> bytes, {String filename = 'photo.jpg', Map<String, String> fields = const {}}) async {
    calls.add('upload:$path');
    uploads.add(path);
    bodies.add(fields);
    if (staffError != null) throw staffError!;
    final canned = staffData['UPLOAD $path'];
    if (canned != null) return canned;
    return {'url': 'https://media.example/banner/${uploads.length}.jpg', 'thumbUrl': 'https://media.example/banner/${uploads.length}_t.jpg'};
  }

  // ---- Attendance, series, audience, lost phone, hero ----
  List<EvtixEvent> hero = [];
  List<EventSession> sessions = [];
  StudentProfile student = StudentProfile.fromJson(const {'saved': false});
  Map<String, dynamic> idJson = {'consentText': 'I agree to ID entry.', 'idSaved': false, 'hasBackupCode': false};
  Object? checkInError;
  List<AttendanceMark> marks = [];
  final checkIns = <Map<String, Object?>>[];

  @override
  Future<List<EvtixEvent>> heroEvents() async => hero;
  @override
  Future<List<EventSession>> eventSessions(String eventId) async => sessions;
  @override
  Future<StudentProfile> studentProfile() async => student;
  @override
  Future<StudentProfile> saveStudentProfile({required String institution, required String studentNumber, required String uniEmail, required bool consent}) async =>
      student = StudentProfile.fromJson({'saved': true, 'institution': institution, 'studentNumber': studentNumber, 'uniEmail': uniEmail, 'emailVerified': false});
  @override
  Future<void> deleteStudentProfile() async => student = StudentProfile.fromJson(const {'saved': false});
  @override
  Future<CheckInResult> selfCheckIn(String eventId, {String? code, String? tag, double? lat, double? lng, double? accuracy}) async {
    checkIns.add({'eventId': eventId, 'code': code, 'tag': tag, 'lat': lat});
    if (checkInError != null) throw checkInError!;
    return CheckInResult.fromJson({'marked': true, 'alreadyIn': false, 'event': 'Maths 101', 'at': '2026-10-28T08:00:00Z', 'flagged': false});
  }
  @override
  Future<IdEntryStatus> idEntry() async => IdEntryStatus.fromJson(idJson);
  @override
  Future<IdEntryStatus> saveIdEntry({required String kind, required String number, required bool consent}) async {
    idJson = {...idJson, 'idSaved': true, 'idKind': kind, 'idLast4': number.substring(number.length - 4), 'hasBackupCode': true};
    return IdEntryStatus.fromJson({...idJson, 'backupCode': 'K7P2QX'});
  }
  @override
  Future<IdEntryStatus> newBackupCode() async => IdEntryStatus.fromJson({...idJson, 'backupCode': 'M4R8TZ'});
  @override
  Future<IdEntryStatus> removeIdEntry() async => IdEntryStatus.fromJson(idJson = {'consentText': 'I agree to ID entry.', 'idSaved': false, 'hasBackupCode': false});
  @override
  Future<List<AttendanceMark>> myAttendance(String eventId) async => marks;
}
