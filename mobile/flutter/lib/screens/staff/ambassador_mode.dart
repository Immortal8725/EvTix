import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../logic/campus_portal.dart';
import '../../logic/links.dart';
import '../../logic/money.dart';
import '../../logic/staff_mode.dart';
import '../../scope.dart';
import '../../theme/brand.dart';
import '../../theme/controls.dart';
import 'staff_kit.dart';

/// Campus ambassador home: counts for their campus, their link, and new societies to endorse.
class AmbassadorHome extends StatelessWidget {
  const AmbassadorHome({super.key, this.preview});
  final Map<String, dynamic>? preview;

  Future<void> _copy(BuildContext context, String text) async {
    await Clipboard.setData(ClipboardData(text: text));
    if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Link copied')));
  }

  @override
  Widget build(BuildContext context) {
    return StaffLoader(
      path: '/api/v1/ambassador/me',
      initial: preview,
      builder: (context, d, reload) {
        if (d['assigned'] != true) {
          return staffList([
            const Kicker('Campus ambassador'),
            const SizedBox(height: 6),
            const Display('Waiting for your campus', size: 28),
            const SizedBox(height: 8),
            Text('A super admin still needs to link you to a campus. Your campus numbers show here once that\'s done.',
                style: TextStyle(color: EvtixColors.paperMuted)),
          ]);
        }
        final code = '${d['code']}';
        final link = ambassadorLink(publicSite, code);
        final active = d['status'] == 'active';
        final pending = rowsOf(d, 'pending');
        final events = rowsOf(d, 'events');
        return staffList([
          Kicker('Campus ambassador · ${d['campus']}'),
          const SizedBox(height: 6),
          const Display('Your campus', size: 30),
          if (!active) ...[
            const SizedBox(height: 6),
            Text('Your ambassador role is paused. Endorsing is off for now.', style: TextStyle(color: EvtixColors.error, fontWeight: FontWeight.w700)),
          ],
          const SizedBox(height: 12),
          EvtixCard(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Kicker('Your link'),
              const SizedBox(height: 6),
              SelectableText(link, key: const Key('amb-link'), style: TextStyle(color: EvtixColors.paper)),
              const SizedBox(height: 8),
              Row(children: [
                Expanded(child: GhostButton(label: 'Copy', onPressed: () => _copy(context, link))),
                const SizedBox(width: 8),
                Expanded(
                  child: EvtixButton(
                    label: 'WhatsApp',
                    onPressed: () => EvtixScope.of(context).openUrl(
                        Uri.parse('https://wa.me/?text=${Uri.encodeQueryComponent('Campus events on Azantix: $link')}')),
                  ),
                ),
              ]),
            ]),
          ),
          const SizedBox(height: 12),
          Row(children: [
            StatTile('Verified students', '${d['verifiedStudents'] ?? 0}'),
            StatTile('You brought', '${d['studentsReferred'] ?? 0}'),
            StatTile('Orders via link', '${d['ordersViaLink'] ?? 0}'),
          ]),
          const SizedBox(height: 8),
          Row(children: [
            StatTile('Societies', '${d['societiesApproved'] ?? 0}'),
            StatTile('Waiting for review', '${d['societiesPending'] ?? 0}'),
          ]),
          const SizedBox(height: 16),
          const Kicker('New societies'),
          const SizedBox(height: 8),
          if (pending.isEmpty) emptyNote('Nothing waiting on ${d['campus']}.'),
          for (final s in pending)
            StaffRow(
              key: Key('amb-soc-${s['id']}'),
              title: '${s['name']}',
              subtitle: [if ((s['about'] ?? '').toString().isNotEmpty) '${s['about']}', 'Sent ${whenLabel(s['createdAt']?.toString())}'].join('\n'),
              trailing: s['endorsed'] == true
                  ? Text('Endorsed', style: TextStyle(color: EvtixColors.success, fontWeight: FontWeight.w700))
                  : FilledButton(
                      key: Key('endorse-${s['id']}'),
                      onPressed: active
                          ? () async {
                              if (await staffAction(context, 'POST', '/api/v1/ambassador/societies/${s['id']}/endorse',
                                  done: 'Endorsed. An admin makes the final call.')) {
                                await reload();
                              }
                            }
                          : null,
                      child: const Text('Endorse'),
                    ),
            ),
          const SizedBox(height: 12),
          const Kicker('Upcoming on campus'),
          const SizedBox(height: 8),
          if (events.isEmpty) emptyNote('No campus events coming up.'),
          for (final e in events)
            StaffRow(
              title: '${e['title']}',
              subtitle: '${whenLabel(e['startDateTime']?.toString())}${e['society'] == null ? '' : ' · ${e['society']}'} · ${e['tickets']} tickets',
              trailing: IconButton(
                tooltip: 'Copy event link',
                icon: Icon(Icons.link, color: EvtixColors.gold),
                onPressed: () => _copy(context, ambassadorLink(publicSite, code, slug: '${e['slug']}')),
              ),
            ),
        ]);
      },
    );
  }
}

/// Admins: approve, reject, suspend or restore student societies. Reasons are required to reject or suspend.
class SocietiesAdmin extends StatelessWidget {
  const SocietiesAdmin({super.key, this.preview});
  final Map<String, dynamic>? preview;

  @override
  Widget build(BuildContext context) {
    return StaffLoader(
      path: '/api/v1/admin/societies?status=pending',
      initial: preview,
      builder: (context, d, reload) {
        final rows = rowsOf(d, 'societies');
        return staffList([
          const Kicker('Student societies waiting for review'),
          const SizedBox(height: 8),
          if (rows.isEmpty) emptyNote('Nothing pending.'),
          for (final s in rows)
            StaffRow(
              key: Key('adm-soc-${s['id']}'),
              title: '${s['name']} · ${s['campus']}',
              subtitle: [
                if ((s['about'] ?? '').toString().isNotEmpty) '${s['about']}',
                '${societyStatusText('${s['status']}')} · ${s['members']} members${s['endorsed'] == true ? ' · ambassador endorsed' : ''}',
              ].join('\n'),
              trailing: societyActions('${s['status']}').isEmpty
                  ? null
                  : PopupMenuButton<String>(
                      key: Key('adm-soc-menu-${s['id']}'),
                      onSelected: (a) async {
                        Object body = const {};
                        if (societyNeedsReason(a)) {
                          final r = await askText(context, a == 'reject' ? 'Why not approve it?' : 'Why suspend it?', label: 'Reason (the student sees this)');
                          if (r == null || r.trim().length < 5 || !context.mounted) return;
                          body = {'reason': r};
                        }
                        if (await staffAction(context, 'PUT', '/api/v1/admin/societies/${s['id']}/$a', body: body, done: societyActionLabels[a]!)) await reload();
                      },
                      itemBuilder: (_) => [
                        for (final a in societyActions('${s['status']}')) PopupMenuItem(value: a, child: Text(societyActionLabels[a]!)),
                      ],
                    ),
            ),
        ]);
      },
    );
  }
}

/// Super admin: link ambassadors to a campus, or pause them. The role itself is granted under Roles.
class AmbassadorsAdmin extends StatelessWidget {
  const AmbassadorsAdmin({super.key, this.preview});
  final Map<String, dynamic>? preview;

  @override
  Widget build(BuildContext context) {
    return StaffLoader(
      path: '/api/v1/super/ambassadors',
      initial: preview,
      builder: (context, d, reload) {
        final rows = rowsOf(d, 'ambassadors');
        final campuses = ((d['campuses'] as List?) ?? const []).map((c) => '$c').toList();
        return staffList([
          const Kicker('Campus ambassadors'),
          const SizedBox(height: 4),
          Text('Grant the ambassador role under Roles, then pick their campus here.', style: TextStyle(color: EvtixColors.paperMuted)),
          const SizedBox(height: 10),
          if (rows.isEmpty) emptyNote('No ambassadors yet.'),
          for (final a in rows)
            StaffRow(
              key: Key('amb-${a['id']}'),
              title: '${a['name'] ?? a['phone']}',
              subtitle: '${a['campus'] ?? 'No campus yet'} · ${a['status'] == 'unassigned' ? 'unassigned' : a['status']} · ${a['studentsReferred']} students brought in',
              trailing: PopupMenuButton<String>(
                key: Key('amb-menu-${a['id']}'),
                onSelected: (v) async {
                  final body = v == 'pause' || v == 'resume'
                      ? {'campus': a['campus'], 'status': v == 'pause' ? 'paused' : 'active'}
                      : {'campus': v, 'status': a['status'] == 'paused' ? 'paused' : 'active'};
                  if (await staffAction(context, 'PUT', '/api/v1/super/ambassadors/${a['id']}', body: body, done: 'Saved')) await reload();
                },
                itemBuilder: (_) => [
                  if (a['status'] == 'active') const PopupMenuItem(value: 'pause', child: Text('Pause')),
                  if (a['status'] == 'paused') const PopupMenuItem(value: 'resume', child: Text('Resume')),
                  for (final c in campuses) PopupMenuItem(value: c, child: Text('Campus: $c')),
                ],
              ),
            ),
        ]);
      },
    );
  }
}
