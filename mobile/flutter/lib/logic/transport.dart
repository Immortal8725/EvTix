// Transport helpers: ride links, shuttle seats and lift sharing. Pure, so they are unit-tested.

/// Bolt's link opens the app; it takes no address, so the screen offers the venue address to copy.
Uri boltLink() => Uri.https('bolt.eu', '/en/ride/');

String transportPath(String eventId) => '/api/v1/events/${Uri.encodeComponent(eventId)}/transport';
String orderShuttlePath(String orderId) => '/api/v1/orders/${Uri.encodeComponent(orderId)}/shuttle';
String ticketShuttlePath(String ticketId) => '/api/v1/tickets/${Uri.encodeComponent(ticketId)}/shuttle';
String liftsPath(String eventId) => '/api/v1/events/${Uri.encodeComponent(eventId)}/lifts';
String myLiftPath(String eventId) => '${liftsPath(eventId)}/me';
String liftRequestPath(String offerId) => '/api/v1/lifts/${Uri.encodeComponent(offerId)}/request';
String liftReportPath(String offerId) => '/api/v1/lifts/${Uri.encodeComponent(offerId)}/report';
String liftAnswerPath(String requestId) => '/api/v1/lift-requests/${Uri.encodeComponent(requestId)}';

String seatsLeftText(int n) => n <= 0 ? 'Full' : (n == 1 ? '1 seat left' : '$n seats left');

/// POPIA: matches show 082 *** **67 until both people accept. The server masks too; this is a second guard.
String maskPhone(String phone) {
  var d = phone.replaceAll(RegExp(r'\D'), '');
  if (d.startsWith('27') && d.length == 11) d = '0${d.substring(2)}';
  if (d.length < 6) return '***';
  return '${d.substring(0, 3)} *** **${d.substring(d.length - 2)}';
}

/// Shows the number as sent only once the request is accepted.
String liftPhone(String phone, String status) => status == 'accepted' ? phone : (phone.contains('*') ? phone : maskPhone(phone));

List<Map<String, dynamic>> listOf(Object? v) =>
    v is List ? v.whereType<Map>().map((m) => m.map((k, x) => MapEntry(k.toString(), x))).toList() : const [];

Map<String, dynamic>? mapOf(Object? v) => v is Map ? v.map((k, x) => MapEntry(k.toString(), x)) : null;
