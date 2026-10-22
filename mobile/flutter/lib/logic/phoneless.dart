// Phoneless access helpers for the buyer app: printed tickets, SMS tickets and named guests.
// The API checks everything again; these only shape the screen.

String ticketPdfPath(String ticketId) => '/api/v1/tickets/$ticketId/pdf';
String ticketSmsPath(String ticketId) => '/api/v1/tickets/$ticketId/sms';
String ticketGuestPath(String ticketId) => '/api/v1/tickets/$ticketId/guest';

bool luhnOk(String digits) {
  var sum = 0;
  var dbl = false;
  for (var i = digits.length - 1; i >= 0; i--) {
    var d = digits.codeUnitAt(i) - 48;
    if (dbl) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    dbl = !dbl;
  }
  return sum % 10 == 0;
}

/// First problem with the "it's for someone else" form, or null.
String? guestProblem(String fullName, String idNumber) {
  final name = fullName.trim();
  if (name.length < 2 || name.length > 120) return "Add the guest's full name, as it is on their ID.";
  final id = idNumber.replaceAll(RegExp(r'\D'), '');
  if (idNumber.trim().isEmpty) return null;
  if (id.length < 4 || id.length > 13) return 'Enter the full 13-digit ID number or just the last 4 digits.';
  if (id.length == 13 && !luhnOk(id)) return 'That ID number does not look right. Check it, or enter only the last 4 digits.';
  return null;
}

/// POPIA: we tell the buyer exactly what is kept.
String idPrivacyLine(String idNumber) {
  final id = idNumber.replaceAll(RegExp(r'\D'), '');
  if (id.isEmpty) return 'No ID added. The door will check the name only.';
  return 'We keep only the last 4 digits (${id.substring(id.length - 4 < 0 ? 0 : id.length - 4)}) so the door can match their ID.';
}

String smsResultNote(Map<String, dynamic> r) {
  final demo = r['demoCode'];
  return '${r['message'] ?? 'Done.'} ${r['sentTo'] ?? ''}${demo != null ? ' · test code $demo' : ''}'.trim();
}
