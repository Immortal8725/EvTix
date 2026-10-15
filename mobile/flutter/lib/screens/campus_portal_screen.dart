import 'package:flutter/material.dart';

import '../logic/campus_portal.dart';
import '../logic/money.dart';
import '../logic/staff_mode.dart';
import '../routes.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';
import 'staff/staff_kit.dart';

/// Student societies on your campus. Only verified students can start or join; members stay anonymous.
class SocietiesScreen extends StatelessWidget {
  const SocietiesScreen({super.key, this.preview});
  final Map<String, dynamic>? preview;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Societies')),
      body: StaffLoader(
        path: '/api/v1/campus/societies',
        initial: preview,
        builder: (context, d, reload) => _SocietiesBody(d: d, reload: reload),
      ),
    );
  }
}

class _SocietiesBody extends StatefulWidget {
  const _SocietiesBody({required this.d, required this.reload});
  final Map<String, dynamic> d;
  final Future<void> Function() reload;

  @override
  State<_SocietiesBody> createState() => _SocietiesBodyState();
}

class _SocietiesBodyState extends State<_SocietiesBody> {
  final _name = TextEditingController();
  final _about = TextEditingController();
  String? _problem;

  @override
  void dispose() {
    _name.dispose();
    _about.dispose();
    super.dispose();
  }

  Color _tone(String s) => s == 'approved' ? EvtixColors.success : s == 'pending' ? EvtixColors.gold : EvtixColors.error;

  @override
  Widget build(BuildContext context) {
    final d = widget.d;
    final verified = d['verified'] == true;
    final mine = rowsOf(d, 'mine');
    final societies = rowsOf(d, 'societies');
    final hasPending = mine.any((m) => m['status'] == 'pending');
    return staffList([
      Kicker(d['campus'] == null ? 'Campus' : 'Campus · ${d['campus']}'),
      const SizedBox(height: 6),
      const Display('Societies', size: 30),
      const SizedBox(height: 6),
      Text('Join the societies on your campus and find their events. Societies see how many members they have, never who.',
          style: TextStyle(color: EvtixColors.paperMuted)),
      const SizedBox(height: 14),
      if (!verified)
        EvtixCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('Confirm your student email first', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
            const SizedBox(height: 6),
            Text('Societies are for verified students.', style: TextStyle(color: EvtixColors.paperMuted)),
            const SizedBox(height: 10),
            EvtixButton(key: const Key('verify-student'), label: 'Verify my student email', onPressed: () => Navigator.of(context).pop()),
          ]),
        ),
      if (mine.isNotEmpty) ...[
        const Kicker('Societies you lead'),
        const SizedBox(height: 8),
        for (final m in mine)
          StaffRow(
            key: Key('mine-${m['id']}'),
            title: '${m['name']}',
            subtitle: [societyStatusText('${m['status']}'), if ((m['reason'] ?? '').toString().isNotEmpty) '${m['reason']}'].join('\n'),
            trailing: m['status'] == 'rejected'
                ? Icon(Icons.info_outline, color: _tone('${m['status']}'))
                : TextButton(
                    onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => ManageSocietyScreen(id: '${m['id']}'))),
                    child: const Text('Manage'),
                  ),
          ),
        const SizedBox(height: 8),
      ],
      if (verified) ...[
        Kicker('On ${d['campus']}'),
        const SizedBox(height: 8),
        if (societies.isEmpty) emptyNote('No approved societies yet. Start the first one below.'),
        for (final s in societies)
          StaffRow(
            key: Key('soc-${s['id']}'),
            title: '${s['name']}',
            subtitle: [if ((s['about'] ?? '').toString().isNotEmpty) '${s['about']}', '${s['members']} members · ${s['upcoming']} upcoming events'].join('\n'),
            trailing: s['lead'] == true
                ? Text('You lead this', style: TextStyle(color: EvtixColors.gold, fontWeight: FontWeight.w700))
                : s['joined'] == true
                    ? TextButton(
                        onPressed: () async {
                          if (await staffAction(context, 'DELETE', '/api/v1/campus/societies/${s['id']}/join', done: 'You left the society')) await widget.reload();
                        },
                        child: const Text('Leave'))
                    : FilledButton(
                        key: Key('join-${s['id']}'),
                        onPressed: () async {
                          if (await staffAction(context, 'POST', '/api/v1/campus/societies/${s['id']}/join', done: 'Joined')) await widget.reload();
                        },
                        child: const Text('Join')),
          ),
        const SizedBox(height: 12),
        const Kicker('Start a society'),
        const SizedBox(height: 8),
        if (hasPending)
          emptyNote('You already have a society waiting for review.')
        else ...[
          TextField(key: const Key('soc-name'), controller: _name, maxLength: 80, decoration: const InputDecoration(labelText: 'Society name')),
          TextField(controller: _about, maxLength: 500, maxLines: 3, decoration: const InputDecoration(labelText: "What it's about (optional)")),
          if (_problem != null) Text(_problem!, style: TextStyle(color: EvtixColors.error)),
          const SizedBox(height: 8),
          EvtixButton(
            key: const Key('soc-send'),
            label: 'Send for review',
            onPressed: () async {
              final p = societyNameProblem(_name.text);
              setState(() => _problem = p);
              if (p != null) return;
              if (await staffAction(context, 'POST', '/api/v1/campus/societies',
                  body: {'name': _name.text, 'about': _about.text}, done: 'Sent for review. An admin checks every new society.')) {
                _name.clear();
                _about.clear();
                await widget.reload();
              }
            },
          ),
        ],
      ],
    ]);
  }
}

/// Lead-only: member counts (never names) and the events the society hosts.
class ManageSocietyScreen extends StatelessWidget {
  const ManageSocietyScreen({super.key, required this.id, this.preview});
  final String id;
  final Map<String, dynamic>? preview;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Your society')),
      body: StaffLoader(
        path: '/api/v1/campus/societies/$id/manage',
        initial: preview,
        builder: (context, d, reload) {
          final events = rowsOf(d, 'events');
          final hostable = rowsOf(d, 'hostable');
          return staffList([
            Kicker('${d['campus'] ?? ''} · ${societyStatusText('${d['status']}')}'),
            const SizedBox(height: 6),
            Display('${d['name'] ?? ''}', size: 28),
            if ((d['reason'] ?? '').toString().isNotEmpty) Text('${d['reason']}', style: TextStyle(color: EvtixColors.error)),
            const SizedBox(height: 12),
            Row(children: [StatTile('Members', '${d['members'] ?? 0}'), StatTile('Joined in 30 days', '${d['joinedLast30Days'] ?? 0}')]),
            const SizedBox(height: 6),
            Text('For privacy you see how many people joined, not who they are.', style: TextStyle(color: EvtixColors.paperMuted, fontSize: 12)),
            const SizedBox(height: 14),
            const Kicker('Society events'),
            const SizedBox(height: 8),
            if (events.isEmpty) emptyNote('No events yet.'),
            for (final e in events)
              StaffRow(
                title: '${e['title']}',
                subtitle: '${whenLabel(e['startDateTime']?.toString())} · ${e['tickets']} tickets · ${e['memberTickets']} bought by members',
                trailing: IconButton(
                  tooltip: 'Remove from society',
                  icon: Icon(Icons.link_off, color: EvtixColors.paperMuted),
                  onPressed: () async {
                    if (await staffAction(context, 'DELETE', '/api/v1/campus/societies/$id/events/${e['id']}', done: 'Removed')) await reload();
                  },
                ),
              ),
            if (d['status'] == 'approved') ...[
              const SizedBox(height: 8),
              if (hostable.isEmpty)
                emptyNote('To host an event, create it as an organiser first.')
              else
                for (final e in hostable)
                  StaffRow(
                    title: '${e['title']}',
                    subtitle: whenLabel(e['startDateTime']?.toString()),
                    trailing: TextButton(
                      onPressed: () async {
                        if (await staffAction(context, 'PUT', '/api/v1/campus/societies/$id/events/${e['id']}', done: 'Added to the society')) await reload();
                      },
                      child: const Text('Host'),
                    ),
                  ),
            ],
          ]);
        },
      ),
    );
  }
}

/// Small entry card used on the campus screen.
class SocietiesEntry extends StatelessWidget {
  const SocietiesEntry({super.key});

  @override
  Widget build(BuildContext context) {
    return EvtixCard(
      onTap: () => Navigator.of(context).pushNamed(Routes.societies),
      child: Row(children: [
        Icon(Icons.groups_outlined, color: EvtixColors.gold),
        const SizedBox(width: 12),
        const Expanded(child: Text('Student societies', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 16))),
        Icon(Icons.chevron_right, color: EvtixColors.paperMuted),
      ]),
    );
  }
}
