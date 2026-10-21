import 'dart:convert';

import 'package:crypto/crypto.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Rotating (VULA3) ticket codes, byte-for-byte the same as the API (QrKeys.java), Azantix Gate and the web.
/// The phone holds only the per-ticket key, so it can draw a fresh code every 30 seconds with no signal.
const qrStepSeconds = 30;

String hmacHex(String key, String data) => Hmac(sha256, utf8.encode(key)).convert(utf8.encode(data)).toString();

int qrStep(DateTime now) => (now.millisecondsSinceEpoch ~/ 1000) ~/ qrStepSeconds;

String rotatingCode(String ticketKey, String ticketId, String eventId, int step) {
  final data = '${ticketId.toLowerCase()}|${eventId.toLowerCase()}|$step';
  return 'VULA3.$data.${hmacHex(ticketKey, data).substring(0, 32)}';
}

/// Seconds until the code changes (1..30).
int secondsLeft(DateTime now) {
  final next = (qrStep(now) + 1) * qrStepSeconds * 1000;
  final left = ((next - now.millisecondsSinceEpoch) / 1000).ceil();
  return left < 1 ? 1 : left;
}

/// Server clock minus phone clock, so a phone a few minutes off still draws codes the gate accepts.
Duration clockOffset(String serverTime, DateTime phoneNow) {
  final server = DateTime.tryParse(serverTime);
  return server == null ? Duration.zero : server.difference(phoneNow);
}

/// SA cellphone as 0XXXXXXXXX, or '' when it is not one.
String saCell(String raw) {
  var d = raw.replaceAll(RegExp(r'\D'), '');
  if (d.startsWith('27') && d.length == 11) d = '0${d.substring(2)}';
  return RegExp(r'^0[6-8]\d{8}$').hasMatch(d) ? d : '';
}

/// Keeps downloaded tickets on the phone so the live code still shows at a gate with no signal.
class TicketVault {
  static String _key(String id) => 'azantix.ticket.$id';

  static Future<void> save(String id, Map<String, dynamic> json) async {
    if (json.isEmpty) return;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_key(id), jsonEncode(json));
  }

  static Future<Map<String, dynamic>?> load(String id) async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_key(id));
    if (raw == null) return null;
    final v = jsonDecode(raw);
    return v is Map<String, dynamic> ? v : null;
  }

  static Future<void> forget(String id) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_key(id));
  }
}
