/// Buyer paths. Nothing here can mark an order paid.
void assertSafePath(String path) {
  final lower = path.toLowerCase();
  if (lower.contains('demo/complete') || lower.contains('mark-paid') || lower.contains('markpaid')) {
    throw StateError('This app cannot mark an order paid');
  }
}

/// One-time codes are six digits. Strip them if a response ever echoes one.
String scrubCode(String message) {
  return message.replaceAll(RegExp(r'\b\d{6}\b'), '••••••');
}

bool clientMayMarkPaid() => false;
