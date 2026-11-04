import 'package:flutter/material.dart';

import '../logic/safety.dart';
import '../logic/transport.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';

/// Lift sharing for one event. Ticket holders only (the server checks), numbers masked until both accept.
class LiftShareScreen extends StatefulWidget {
  const LiftShareScreen({super.key, required this.eventId});
  final String eventId;

  @override
  State<LiftShareScreen> createState() => _LiftShareScreenState();
}

class _LiftShareScreenState extends State<LiftShareScreen> {
  Map<String, dynamic> _data = const {};
  var _kind = 'rider';
  final _area = TextEditingController();
  var _started = false;
  String _note = '';

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    _load();
  }

  @override
  void dispose() {
    _area.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final d = await EvtixScope.of(context).api.staffCall('GET', liftsPath(widget.eventId));
      if (mounted) setState(() => _data = d);
    } catch (e) {
      if (mounted) setState(() => _note = scrubCode(e.toString()));
    }
  }

  Future<void> _run(String method, String path, {Object? body, String? ok}) async {
    try {
      await EvtixScope.of(context).api.staffCall(method, path, body: body);
      if (ok != null) _note = ok;
      await _load();
    } catch (e) {
      if (mounted) setState(() => _note = scrubCode(e.toString()));
    }
  }

  Future<void> _report(Map<String, dynamic> m) async {
    final reason = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: Text('Report ${m['firstName']}'),
        content: TextField(controller: reason, decoration: const InputDecoration(labelText: 'What went wrong?')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')),
          TextButton(onPressed: () => Navigator.pop(c, true), child: const Text('Report')),
        ],
      ),
    );
    if (ok == true && reason.text.trim().isNotEmpty) {
      await _run('POST', liftReportPath('${m['id']}'), body: {'reason': reason.text.trim()}, ok: "Thanks. We've hidden them from you.");
    }
    reason.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final mine = mapOf(_data['mine']) ?? const {};
    final joined = mine['id'] != null;
    return Scaffold(
      appBar: AppBar(title: const Text('Share a lift')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(
            'Only ticket holders for this event see you. Your number stays hidden (082 *** **67) until you both accept. '
            'We delete lift details 7 days after the event. Meet in public and report anyone who makes you uncomfortable.',
            style: TextStyle(color: EvtixColors.paperMuted),
          ),
          const SizedBox(height: 12),
          if (!joined) ...[
            SegmentedButton<String>(
              segments: const [
                ButtonSegment(value: 'rider', label: Text('I need a lift')),
                ButtonSegment(value: 'driver', label: Text('I can give a lift')),
              ],
              selected: {_kind},
              onSelectionChanged: (s) => setState(() => _kind = s.first),
            ),
            TextField(key: const Key('lift-area'), controller: _area, decoration: const InputDecoration(labelText: 'Your area or suburb')),
            const SizedBox(height: 8),
            GhostButton(
              label: 'Opt in',
              onPressed: () => _run('PUT', myLiftPath(widget.eventId), body: {'kind': _kind, 'area': _area.text.trim()}),
            ),
          ] else
            ListTile(
              title: Text('${mine['kind'] == 'driver' ? 'Offering' : 'Looking for'} a lift · ${mine['area']}'),
              trailing: TextButton(onPressed: () => _run('DELETE', myLiftPath(widget.eventId), ok: "You've opted out"), child: const Text('Opt out')),
            ),
          for (final r in listOf(_data['requests']))
            ListTile(
              title: Text('${r['firstName']} (${r['area']}) wants to share'),
              trailing: Wrap(children: [
                TextButton(onPressed: () => _run('POST', liftAnswerPath('${r['id']}'), body: {'accept': true}), child: const Text('Accept')),
                TextButton(onPressed: () => _run('POST', liftAnswerPath('${r['id']}'), body: {'accept': false}), child: const Text('Decline')),
              ]),
            ),
          for (final m in listOf(_data['matches']))
            Card(
              child: ListTile(
                key: Key('lift-${m['id']}'),
                title: Text('${m['firstName']} · ${m['kind'] == 'driver' ? 'offers ${m['seats']} seat(s)' : 'needs a lift'}'),
                subtitle: Text(liftPhone('${m['phone'] ?? ''}', '${m['status']}')),
                trailing: Wrap(children: [
                  if (m['status'] == 'none')
                    TextButton(onPressed: () => _run('POST', liftRequestPath('${m['id']}'), ok: 'Request sent'), child: const Text('Ask')),
                  TextButton(key: Key('report-${m['id']}'), onPressed: () => _report(m), child: const Text('Report')),
                ]),
              ),
            ),
          if (_note.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_note, style: TextStyle(color: EvtixColors.gold))),
        ],
      ),
    );
  }
}
