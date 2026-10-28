import 'links.dart';

/// SA ID: 13 digits and a valid Luhn check digit (same rule as the server).
bool validSaId(String raw) {
  final d = raw.replaceAll(RegExp(r'\D'), '');
  if (d.length != 13) return false;
  var sum = 0;
  for (var i = 0; i < 13; i++) {
    var n = d.codeUnitAt(12 - i) - 48;
    if (i.isOdd) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 == 0;
}

/// Passport: 6 to 12 letters or digits, spaces and dashes ignored.
bool validPassport(String raw) => RegExp(r'^[A-Z0-9]{6,12}$').hasMatch(raw.replaceAll(RegExp(r'[\s-]'), '').toUpperCase());

/// A venue check-in link: https://azantix.co.za/checkin/{eventId}?c=CODE (screen QR) or ?t=TAG (NFC sticker).
class CheckInLink {
  const CheckInLink(this.eventId, {this.code, this.tag});
  final String eventId;
  final String? code;
  final String? tag;
}

/// Only our own host (or the azantix:// scheme) is accepted, so a crafted QR cannot point the app elsewhere.
CheckInLink? parseCheckInLink(String raw) {
  final t = raw.trim();
  if (t.isEmpty) return null;
  Uri uri;
  try {
    uri = t.contains('://') ? Uri.parse(t) : Uri.parse('$publicSite${t.startsWith('/') ? t : '/$t'}');
  } catch (_) {
    return null;
  }
  final scheme = uri.scheme.toLowerCase();
  List<String> seg;
  if (scheme == 'https' || scheme == 'http') {
    if (uri.host.toLowerCase() != publicHost) return null;
    seg = uri.pathSegments;
  } else if (scheme == 'azantix' || scheme == 'evtix') {
    seg = [uri.host, ...uri.pathSegments];
  } else {
    return null;
  }
  if (seg.length < 2 || seg[0].toLowerCase() != 'checkin' || seg[1].isEmpty) return null;
  final code = uri.queryParameters['c'];
  final tag = uri.queryParameters['t'];
  if ((code == null || code.isEmpty) && (tag == null || tag.isEmpty)) return null;
  return CheckInLink(seg[1], code: code, tag: tag);
}

/// What the buyer needs before claiming or buying. Everyone events never ask for student details.
enum ClaimGate { none, signIn, studentProfile }

ClaimGate claimGate({required bool signedIn, required bool studentsOnly, required bool studentReady}) {
  if (!signedIn) return ClaimGate.signIn;
  if (studentsOnly && !studentReady) return ClaimGate.studentProfile;
  return ClaimGate.none;
}

const selfCheckInOff = 'Self check-in is off for this event. Show your ticket at the door.';

/// Friendly copy for check-in errors from the server.
String checkInMessage(String error) {
  final e = error.toLowerCase();
  if (e.contains('self check-in is off')) return selfCheckInOff;
  if (e.contains('expired')) return 'That code has expired. Scan the screen again.';
  if (e.contains('get a ticket')) return 'Get a ticket for this event first, then scan again.';
  if (e.contains('students only') || e.contains('student')) return 'This event is for students only. Add your student details first.';
  if (e.contains('no session')) return 'No session is running right now. Check the times on the event page.';
  return error;
}

/// Next carousel index, wrapping.
int nextSlide(int index, int count) => count <= 0 ? 0 : (index + 1) % count;
