import 'models.dart';

/// One session of an ongoing series (GET /events/{id}/sessions).
class EventSession {
  const EventSession({required this.id, required this.startsAt, this.endsAt = '', this.status = 'scheduled', this.note = '', this.posterUrl = ''});

  final String id;
  final String startsAt;
  final String endsAt;
  final String status;
  final String note;
  final String posterUrl;

  bool get cancelled => status == 'cancelled';

  factory EventSession.fromJson(Map<String, dynamic> j) => EventSession(
        id: jsonStr(j['id']),
        startsAt: jsonStr(j['startsAt']),
        endsAt: jsonStr(j['endsAt']),
        status: jsonStr(j['status'], 'scheduled'),
        note: jsonStr(j['note']),
        posterUrl: jsonStr(j['posterUrl']),
      );
}

/// Save-once student profile (GET/PUT /me/student-profile).
class StudentProfile {
  const StudentProfile({
    this.saved = false,
    this.institutions = const [],
    this.studentNumber = '',
    this.institution = '',
    this.uniEmail = '',
    this.emailVerified = false,
  });

  final bool saved;
  final List<String> institutions;
  final String studentNumber;
  final String institution;
  final String uniEmail;
  final bool emailVerified;

  /// Matches the server rule for Students-only events: number saved and university email verified.
  bool get readyForStudentsOnly => saved && studentNumber.isNotEmpty && emailVerified;

  factory StudentProfile.fromJson(Map<String, dynamic> j) => StudentProfile(
        saved: jsonBool(j['saved']),
        institutions: j['institutions'] is List ? (j['institutions'] as List).map((e) => '$e').toList() : const [],
        studentNumber: jsonStr(j['studentNumber']),
        institution: jsonStr(j['institution']),
        uniEmail: jsonStr(j['uniEmail']),
        emailVerified: jsonBool(j['emailVerified']),
      );
}

/// Result of a self check-in.
class CheckInResult {
  const CheckInResult({required this.marked, this.alreadyIn = false, this.event = '', this.at = '', this.flagged = false, this.message = ''});

  final bool marked;
  final bool alreadyIn;
  final String event;
  final String at;
  final bool flagged;
  final String message;

  factory CheckInResult.fromJson(Map<String, dynamic> j) => CheckInResult(
        marked: jsonBool(j['marked']),
        alreadyIn: jsonBool(j['alreadyIn']),
        event: jsonStr(j['event']),
        at: jsonStr(j['at']),
        flagged: jsonBool(j['flagged']),
        message: jsonStr(j['message']),
      );
}

/// Lost-phone entry status. [backupCode] is only present the one time it is issued.
class IdEntryStatus {
  const IdEntryStatus({this.consentText = '', this.idSaved = false, this.idKind = '', this.idLast4 = '', this.hasBackupCode = false, this.backupCode});

  final String consentText;
  final bool idSaved;
  final String idKind;
  final String idLast4;
  final bool hasBackupCode;
  final String? backupCode;

  factory IdEntryStatus.fromJson(Map<String, dynamic> j) => IdEntryStatus(
        consentText: jsonStr(j['consentText']),
        idSaved: jsonBool(j['idSaved']),
        idKind: jsonStr(j['idKind']),
        idLast4: jsonStr(j['idLast4']),
        hasBackupCode: jsonBool(j['hasBackupCode']),
        backupCode: j['backupCode'] == null ? null : '${j['backupCode']}',
      );
}

/// One register mark for me (sessionId empty for a one-off event).
class AttendanceMark {
  const AttendanceMark({this.sessionId = '', this.checkedInAt = '', this.method = '', this.flagged = false});

  final String sessionId;
  final String checkedInAt;
  final String method;
  final bool flagged;

  factory AttendanceMark.fromJson(Map<String, dynamic> j) => AttendanceMark(
        sessionId: jsonStr(j['sessionId']),
        checkedInAt: jsonStr(j['checkedInAt']),
        method: jsonStr(j['method']),
        flagged: jsonBool(j['flagged']),
      );
}
