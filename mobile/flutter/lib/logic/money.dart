String money(num amount, String currency) {
  final value = amount.toDouble();
  final negative = value < 0;
  final abs = value.abs();
  final cents = (abs * 100).round();
  final whole = cents ~/ 100;
  final fraction = cents % 100;
  final grouped = _group(whole);
  final shown = fraction == 0 ? grouped : '$grouped.${fraction.toString().padLeft(2, '0')}';
  final prefix = switch (currency.toUpperCase()) {
    'NGN' => '₦',
    'KES' => 'KSh ',
    _ => 'R',
  };
  return '${negative ? '-' : ''}$prefix$shown';
}

String _group(int whole) {
  final digits = whole.toString();
  final buf = StringBuffer();
  for (var i = 0; i < digits.length; i++) {
    if (i > 0 && (digits.length - i) % 3 == 0) buf.write(' ');
    buf.write(digits[i]);
  }
  return buf.toString();
}

String whenLabel(String? iso) {
  if (iso == null || iso.isEmpty) return '';
  final parsed = DateTime.tryParse(iso);
  if (parsed == null) return '';
  final local = parsed.toLocal();
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  final hh = local.hour.toString().padLeft(2, '0');
  final mm = local.minute.toString().padLeft(2, '0');
  return '${days[local.weekday - 1]}, ${local.day} ${months[local.month - 1]}, $hh:$mm';
}

String holdClock(int seconds) {
  final left = seconds < 0 ? 0 : seconds;
  final mm = (left ~/ 60).toString().padLeft(2, '0');
  final ss = (left % 60).toString().padLeft(2, '0');
  return '$mm:$ss';
}
