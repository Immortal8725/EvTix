import 'models.dart';
import 'attendance_models.dart';
import '../logic/pay.dart';
import '../logic/waiting_room.dart';

abstract class EvtixApi {
  Future<void> requestOtp(String phone);
  Future<AuthResult> verifyOtp({
    required String phone,
    required String otp,
    String? firstName,
    String? lastName,
  });
  Future<AuthResult> register({required String fullName, String? email, String? idNumber});
  Future<UserProfile> setPasscode(String passcode);
  Future<AuthResult> passcodeLogin(String phone, String passcode);
  Future<AuthResult> refresh(String refreshToken);
  Future<AuthResult> switchRole(String role);
  Future<String> requestRole(String role, {String? note});
  Future<UserProfile> me();
  Future<UserProfile> updateProfile({
    String? firstName,
    String? lastName,
    String? city,
    String? affiliations,
    bool? whatsappOptIn,
    bool? cityNotices,
  });
  Future<List<EvtixEvent>> events();
  /// Server-side discovery filters (see logic/discover.dart). One small page per call.
  Future<({List<EvtixEvent> events, int total, bool hasMore})> browse(String query);
  Future<EvtixEvent> event(String slug);
  Future<({int interestedCount, bool interested})> setInterest(String eventId, bool interested);
  Future<Order> createOrder(String eventId, List<CartLine> items);
  Future<Order> order(String id);
  Future<PayResult> pay(String orderId, String method);
  Future<Order> claim(String orderId);
  Future<Order> applyPromo(String orderId, String code);
  Future<Order> applyCredit(String orderId);
  Future<void> refund(String orderId, String reason);
  Future<List<Ticket>> myTickets();
  Future<Ticket> ticketQr(String id);

  /// Named transfer to another Azantix account by SA cellphone number. Returns the masked number.
  Future<String> sendTicket(String id, String phone, {String holderName = ''});

  /// Big on-sale waiting room.
  Future<QueueStatus> queueStatus(String eventId);
  Future<QueueStatus> joinQueue(String eventId);
  Future<int> joinWaitlist(String ticketTypeId);
  Future<({String message, bool sent, String campus})> requestCampus(String email);
  Future<String> verifyCampus(String code);
  Future<String> resendCampus();
  Future<List<String>> cityNotices();
  Future<String> sendDigest();
  Future<Map<String, dynamic>> split(String id);
  Future<PayResult> paySplitShare(String groupId, String memberId);
  Future<List<StokvelPool>> stokvels();
  Future<StokvelPool> contribute(String id, num amount);

  /// Organiser, admin, super admin and crew screens. Paths must be under /api/v1/ and the server checks the role.
  Future<Map<String, dynamic>> staffCall(String method, String path, {Object? body});

  /// Multipart photo upload (field "file"), for banners, the event gallery and crew portfolios.
  Future<Map<String, dynamic>> uploadPhoto(String path, List<int> bytes, {String filename = 'photo.jpg', Map<String, String> fields = const {}});

  /// Binary download (the printable ticket PDF). Signed in, /api/v1/ paths only.
  Future<List<int>> downloadBytes(String path);

  /// Home carousel: up to 5 events, featured first, then upcoming events with posters.
  Future<List<EvtixEvent>> heroEvents();

  /// Upcoming sessions of an ongoing series (empty for one-off events).
  Future<List<EventSession>> eventSessions(String eventId);

  /// Save-once student profile for Students-only events.
  Future<StudentProfile> studentProfile();
  Future<StudentProfile> saveStudentProfile({required String institution, required String studentNumber, required String uniEmail, required bool consent});
  Future<void> deleteStudentProfile();

  /// Self check-in from the venue's rotating QR (code) or NFC sticker (tag).
  Future<CheckInResult> selfCheckIn(String eventId, {String? code, String? tag, double? lat, double? lng, double? accuracy});

  /// Lost-phone entry: ID or passport + backup code.
  Future<IdEntryStatus> idEntry();
  Future<IdEntryStatus> saveIdEntry({required String kind, required String number, required bool consent});
  Future<IdEntryStatus> newBackupCode();
  Future<IdEntryStatus> removeIdEntry();

  /// My register marks for one event (one per session for a series).
  Future<List<AttendanceMark>> myAttendance(String eventId);

  /// Public Market shops (GET /api/v1/shops), as raw rows. Empty by default so test fakes need no change.
  Future<List<Map<String, dynamic>>> marketShops() async => const [];

  /// Public fan resale listings (GET /api/v1/resale), as raw rows.
  Future<List<Map<String, dynamic>>> marketResale() async => const [];
}
