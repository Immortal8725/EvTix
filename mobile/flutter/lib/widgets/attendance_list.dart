import 'package:flutter/material.dart';

import '../api/attendance_models.dart';
import '../logic/money.dart';
import '../scope.dart';
import '../theme/brand.dart';

/// Attendance per session for one event, from the user's own register rows. Hidden when the event has no register data.
class AttendanceList extends StatefulWidget {
  const AttendanceList({super.key, required this.eventId});
  final String eventId;

  @override
  State<AttendanceList> createState() => _AttendanceListState();
}

class _AttendanceListState extends State<AttendanceList> {
  List<AttendanceMark> _marks = const [];
  List<EventSession> _sessions = const [];
  var _loaded = false;
  var _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started || widget.eventId.isEmpty) return;
    _started = true;
    final api = EvtixScope.of(context).api;
    () async {
      try {
        final marks = await api.myAttendance(widget.eventId);
        List<EventSession> sessions = const [];
        try {
          sessions = await api.eventSessions(widget.eventId);
        } catch (_) {}
        if (mounted) {
          setState(() {
            _marks = marks;
            _sessions = sessions;
            _loaded = true;
          });
        }
      } catch (_) {}
    }();
  }

  @override
  Widget build(BuildContext context) {
    if (!_loaded || (_marks.isEmpty && _sessions.isEmpty)) return const SizedBox.shrink();
    final now = DateTime.now();
    final bySession = {for (final m in _marks) m.sessionId: m};
    final rows = <Widget>[];
    if (_sessions.isEmpty) {
      for (final m in _marks) {
        rows.add(Text('Present · ${whenLabel(m.checkedInAt)}${m.flagged ? ' · location queried' : ''}'));
      }
    } else {
      for (final s in _sessions) {
        final m = bySession[s.id];
        final past = DateTime.tryParse(s.startsAt)?.isBefore(now) ?? false;
        final status = s.cancelled ? 'Cancelled' : m != null ? 'Present${m.flagged ? ' (location queried)' : ''}' : past ? 'Not marked' : 'Upcoming';
        rows.add(Padding(
          key: Key('attendance-${s.id}'),
          padding: const EdgeInsets.only(bottom: 4),
          child: Row(children: [
            Expanded(child: Text(whenLabel(s.startsAt))),
            Text(status, style: TextStyle(color: m != null ? EvtixColors.gold : EvtixColors.paperMuted, fontWeight: FontWeight.w600)),
          ]),
        ));
      }
    }
    return Column(
      key: const Key('attendance-list'),
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const SizedBox(height: 20),
        const Display('Attendance', size: 22),
        const SizedBox(height: 6),
        ...rows,
      ],
    );
  }
}
