/// Display rules for ticket sales, shared by the event page and checkout.
library;

/// Whole-number % off, rounded down so we never overstate a saving.
int percentOff(num was, num now) => was <= 0 || now >= was ? 0 : (((was - now) / was) * 100).floor();

const _days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const _months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/// "Sale ends Fri 23 Oct 18:00", in South African time (UTC+2, no daylight saving).
String saleEndsLabel(DateTime? ends, {DateTime? now}) {
  if (ends == null) return '';
  final sa = ends.toUtc().add(const Duration(hours: 2));
  final today = (now ?? DateTime.now()).toUtc().add(const Duration(hours: 2));
  String two(int n) => n.toString().padLeft(2, '0');
  final time = '${two(sa.hour)}:${two(sa.minute)}';
  if (sa.year == today.year && sa.month == today.month && sa.day == today.day) return 'Sale ends today $time';
  return 'Sale ends ${_days[sa.weekday - 1]} ${sa.day} ${_months[sa.month - 1]} $time';
}
