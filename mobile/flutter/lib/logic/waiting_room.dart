/// Big on-sale waiting room state and wording (pure, tested).
class QueueStatus {
  const QueueStatus({
    required this.enabled,
    required this.bigOnsale,
    required this.joined,
    required this.admitted,
    this.position = 0,
    this.ahead = 0,
    this.etaSeconds = 0,
    this.early = false,
    this.waiting = 0,
    this.admitPerMinute = 0,
    this.onsaleAt = '',
  });

  final bool enabled, bigOnsale, joined, admitted, early;
  final int position, ahead, etaSeconds, waiting, admitPerMinute;
  final String onsaleAt;

  bool get show => enabled || bigOnsale;

  factory QueueStatus.fromJson(Map<String, dynamic> j) {
    int i(Object? v) => v is num ? v.toInt() : int.tryParse('$v') ?? 0;
    return QueueStatus(
      enabled: j['enabled'] == true,
      bigOnsale: j['bigOnsale'] == true,
      joined: j['joined'] == true,
      admitted: j['admitted'] == true,
      position: i(j['position']),
      ahead: i(j['ahead']),
      etaSeconds: i(j['etaSeconds']),
      early: j['early'] == true,
      waiting: i(j['waiting']),
      admitPerMinute: i(j['admitPerMinute']),
      onsaleAt: j['onsaleAt']?.toString() ?? '',
    );
  }
}

String formatWait(int seconds) {
  if (seconds < 60) return 'under a minute';
  final m = (seconds / 60).round();
  if (m < 60) return 'about $m minute${m == 1 ? '' : 's'}';
  final h = m ~/ 60, rest = m % 60;
  return 'about $h hour${h == 1 ? '' : 's'}${rest > 0 ? ' $rest min' : ''}';
}

String groupThousands(int n) {
  final s = n.toString();
  final b = StringBuffer();
  for (var i = 0; i < s.length; i++) {
    if (i > 0 && (s.length - i) % 3 == 0) b.write(' ');
    b.write(s[i]);
  }
  return b.toString();
}

String waitText(QueueStatus q) {
  final people = q.ahead == 0 ? "You're next." : '${groupThousands(q.ahead)} ${q.ahead == 1 ? 'person' : 'people'} ahead of you.';
  final lottery = q.early ? ' You joined before the release, so your place was drawn at random.' : '';
  return '$people Estimated wait: ${formatWait(q.etaSeconds)}.$lottery';
}
