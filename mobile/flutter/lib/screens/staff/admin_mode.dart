import 'package:flutter/material.dart';

import '../../logic/money.dart';
import '../../logic/staff_mode.dart';
import '../../scope.dart';
import '../../theme/brand.dart';
import '../../theme/controls.dart';
import 'staff_kit.dart';

/// Admin and super admin console. Super admins get extra tabs; the server re-checks every call.
class AdminHome extends StatelessWidget {
  const AdminHome({super.key, required this.superAdmin, this.previews = const {}});

  final bool superAdmin;
  final Map<String, Map<String, dynamic>> previews;

  @override
  Widget build(BuildContext context) {
    final tabs = <(String, Widget)>[
      ('Overview', _Overview(preview: previews['overview'], superAdmin: superAdmin)),
      ('Applications', _Applications(preview: previews['applications'])),
      ('Reports', _Reports(preview: previews['reports'])),
      ('Lookup', const _Lookup()),
      ('Events', _Events(preview: previews['events'])),
      if (superAdmin) ...[
        ('Admins', _Admins(preview: previews['admins'])),
        ('Payouts', _Payouts(preview: previews['payouts'])),
        ('Settings', _Settings(preview: previews['settings'])),
        ('Organisers', _Organisers(preview: previews['organisers'])),
        ('Audit log', _Audit(preview: previews['audit'])),
      ],
    ];
    return DefaultTabController(
      length: tabs.length,
      child: Column(
        children: [
          TabBar(isScrollable: true, tabAlignment: TabAlignment.start, tabs: [for (final t in tabs) Tab(text: t.$1)]),
          Expanded(child: TabBarView(children: [for (final t in tabs) t.$2])),
        ],
      ),
    );
  }
}

class _Overview extends StatelessWidget {
  const _Overview({this.preview, required this.superAdmin});
  final Map<String, dynamic>? preview;
  final bool superAdmin;

  @override
  Widget build(BuildContext context) {
    return StaffLoader(
      path: '/api/v1/admin/overview',
      initial: preview,
      builder: (context, d, reload) => staffList([
        Kicker(superAdmin ? 'Super admin' : 'Admin'),
        const SizedBox(height: 10),
        Row(children: [
          StatTile('Pending organisers', '${asNum(d['pendingOrganisers'])}', color: EvtixColors.ember),
          StatTile('Open reports', '${asNum(d['openReports'])}', color: EvtixColors.ember),
        ]),
        const SizedBox(height: 8),
        Row(children: [
          StatTile('Live events', '${asNum(d['liveEvents'])}'),
          if (superAdmin) StatTile('Payouts waiting', '${asNum(d['pendingPayouts'])}') else StatTile('Your refund limit', rand(d['adminRefundLimit'])),
        ]),
        const SizedBox(height: 16),
        Text(
          superAdmin
              ? 'You can manage admins, settings, payouts, large refunds, organiser standing and the audit log.'
              : 'Refunds above ${rand(d['adminRefundLimit'])} go to a super admin.',
          style: const TextStyle(color: EvtixColors.paperMuted),
        ),
      ]),
    );
  }
}

class _Applications extends StatelessWidget {
  const _Applications({this.preview});
  final Map<String, dynamic>? preview;

  @override
  Widget build(BuildContext context) {
    return StaffLoader(
      path: '/api/v1/admin/applications',
      initial: preview,
      builder: (context, d, reload) {
        final rows = rowsOf(d, 'organisers');
        return staffList([
          if (rows.isEmpty) emptyNote('No applications waiting.'),
          for (final o in rows)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: EvtixCard(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('${o['businessName']}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 17)),
                  Text('${o['firstName'] ?? ''} ${o['lastName'] ?? ''} · ${o['phone']} · ${o['businessType']}',
                      style: const TextStyle(color: EvtixColors.paperMuted)),
                  const SizedBox(height: 10),
                  Row(children: [
                    Expanded(
                      child: EvtixButton(
                        label: 'Approve',
                        onPressed: () async {
                          if (await staffAction(context, 'PUT', '/api/v1/admin/applications/${o['id']}/approve', done: 'Organiser approved')) {
                            await reload();
                          }
                        },
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: GhostButton(
                        label: 'Reject',
                        onPressed: () async {
                          final reason = await askText(context, 'Reason for rejecting');
                          if (reason == null || reason.isEmpty || !context.mounted) return;
                          if (await staffAction(context, 'PUT', '/api/v1/admin/applications/${o['id']}/reject',
                              body: {'reason': reason}, done: 'Application rejected')) {
                            await reload();
                          }
                        },
                      ),
                    ),
                  ]),
                ]),
              ),
            ),
        ]);
      },
    );
  }
}

class _Reports extends StatelessWidget {
  const _Reports({this.preview});
  final Map<String, dynamic>? preview;

  @override
  Widget build(BuildContext context) {
    return StaffLoader(
      path: '/api/v1/admin/reports',
      initial: preview,
      builder: (context, d, reload) {
        final rows = rowsOf(d, 'reports');
        return staffList([
          if (rows.isEmpty) emptyNote('No open reports or disputes.'),
          for (final r in rows)
            StaffRow(
              title: '${r['kind']}'.toUpperCase(),
              subtitle: '${r['reason']}\nFrom ${r['reporter']} · ${whenLabel(r['createdAt']?.toString())}',
              trailing: IconButton(
                tooltip: 'Resolve',
                icon: const Icon(Icons.check_circle_outline, color: EvtixColors.success),
                onPressed: () async {
                  final note = await askText(context, 'Resolution note', label: 'What did you do?');
                  if (note == null || note.isEmpty || !context.mounted) return;
                  if (await staffAction(context, 'PUT', '/api/v1/admin/reports/${r['id']}/resolve',
                      body: {'outcome': 'resolved', 'resolution': note}, done: 'Report resolved')) {
                    await reload();
                  }
                },
              ),
            ),
        ]);
      },
    );
  }
}

class _Lookup extends StatefulWidget {
  const _Lookup();

  @override
  State<_Lookup> createState() => _LookupState();
}

class _LookupState extends State<_Lookup> {
  final _q = TextEditingController();
  List<Map<String, dynamic>> _orders = const [];
  num _limit = 0;
  String _note = '';

  Future<void> _search() async {
    try {
      final d = await EvtixScope.of(context).api.staffCall('GET', '/api/v1/admin/lookup?q=${Uri.encodeQueryComponent(_q.text.trim())}');
      setState(() {
        _orders = rowsOf(d, 'orders');
        _limit = asNum(d['adminRefundLimit']);
        _note = _orders.isEmpty ? 'No orders found.' : '';
      });
    } catch (e) {
      setState(() => _note = e.toString());
    }
  }

  @override
  Widget build(BuildContext context) {
    return staffList([
      TextField(
        controller: _q,
        decoration: const InputDecoration(labelText: 'Booking reference, order number or phone'),
        onSubmitted: (_) => _search(),
      ),
      const SizedBox(height: 8),
      EvtixButton(label: 'Look up', onPressed: _search),
      const SizedBox(height: 12),
      if (_note.isNotEmpty) NoteText(_note),
      for (final o in _orders)
        StaffRow(
          title: '${o['eventTitle']} · ${rand(o['total'])}',
          subtitle: '${o['status']} · ${o['buyerFirstName']} ${o['buyerPhone']}\nTickets: ${o['tickets'] ?? 'none'}',
          trailing: '${o['status']}' == 'paid'
              ? TextButton(
                  onPressed: () async {
                    final reason = await askText(context, 'Refund reason');
                    if (reason == null || reason.isEmpty || !context.mounted) return;
                    if (await staffAction(context, 'POST', '/api/v1/admin/orders/${o['id']}/refund',
                        body: {'reason': reason}, done: 'Refund recorded')) {
                      await _search();
                    }
                  },
                  child: Text(asNum(o['total']) > _limit ? 'Refund (super admin)' : 'Refund'),
                )
              : null,
        ),
    ]);
  }
}

class _Events extends StatelessWidget {
  const _Events({this.preview});
  final Map<String, dynamic>? preview;

  @override
  Widget build(BuildContext context) {
    return StaffLoader(
      path: '/api/v1/admin/events',
      initial: preview,
      builder: (context, d, reload) {
        final rows = rowsOf(d, 'events');
        return staffList([
          for (final e in rows)
            StaffRow(
              title: '${e['title']}',
              subtitle: '${e['status']} · ${e['organiser']} · ${e['city']} · ${asNum(e['ticketsIssued'])} tickets',
              trailing: '${e['status']}' == 'taken_down'
                  ? TextButton(
                      onPressed: () async {
                        if (await staffAction(context, 'PUT', '/api/v1/admin/events/${e['id']}/restore', done: 'Event restored')) await reload();
                      },
                      child: const Text('Restore'))
                  : TextButton(
                      onPressed: () async {
                        final reason = await askText(context, 'Take down "${e['title']}"');
                        if (reason == null || reason.isEmpty || !context.mounted) return;
                        if (await staffAction(context, 'PUT', '/api/v1/admin/events/${e['id']}/takedown',
                            body: {'reason': reason}, done: 'Event taken down')) {
                          await reload();
                        }
                      },
                      child: const Text('Take down', style: TextStyle(color: EvtixColors.error))),
            ),
        ]);
      },
    );
  }
}

class _Admins extends StatelessWidget {
  const _Admins({this.preview});
  final Map<String, dynamic>? preview;

  @override
  Widget build(BuildContext context) {
    return StaffLoader(
      path: '/api/v1/super/admins',
      initial: preview,
      builder: (context, d, reload) {
        final rows = rowsOf(d, 'admins');
        return staffList([
          EvtixButton(
            label: 'Add an admin',
            onPressed: () async {
              final phone = await askText(context, 'Add admin', label: 'Their Azantix phone number');
              if (phone == null || phone.isEmpty || !context.mounted) return;
              if (await staffAction(context, 'POST', '/api/v1/super/admins', body: {'phone': phone, 'role': 'admin'}, done: 'Admin added')) {
                await reload();
              }
            },
          ),
          const SizedBox(height: 12),
          for (final a in rows)
            StaffRow(
              title: '${a['firstName'] ?? ''} ${a['lastName'] ?? ''}',
              subtitle: '${a['phone']} · ${'${a['role']}' == 'super_admin' ? 'Super admin' : 'Admin'}',
              trailing: PopupMenuButton<String>(
                onSelected: (v) async {
                  final ok = v == 'promote'
                      ? await staffAction(context, 'PUT', '/api/v1/super/admins/${a['id']}/promote', done: 'Promoted to super admin')
                      : await staffAction(context, 'DELETE', '/api/v1/super/admins/${a['id']}', done: 'Admin removed');
                  if (ok) await reload();
                },
                itemBuilder: (_) => [
                  if ('${a['role']}' == 'admin') const PopupMenuItem(value: 'promote', child: Text('Promote to super admin')),
                  const PopupMenuItem(value: 'remove', child: Text('Remove admin access')),
                ],
              ),
            ),
        ]);
      },
    );
  }
}

class _Payouts extends StatelessWidget {
  const _Payouts({this.preview});
  final Map<String, dynamic>? preview;

  @override
  Widget build(BuildContext context) {
    return StaffLoader(
      path: '/api/v1/super/payouts',
      initial: preview,
      builder: (context, d, reload) {
        final rows = rowsOf(d, 'payouts');
        return staffList([
          if (rows.isEmpty) emptyNote('No payouts waiting for approval.'),
          for (final p in rows)
            StaffRow(
              title: '${p['organiser']} · ${rand(p['amount'])}',
              subtitle: '${p['eventTitle'] ?? ''}\nDue ${whenLabel(p['scheduledFor']?.toString())}',
              trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                IconButton(
                  tooltip: 'Approve',
                  icon: const Icon(Icons.check, color: EvtixColors.success),
                  onPressed: () async {
                    if (await staffAction(context, 'PUT', '/api/v1/super/payouts/${p['id']}/approve', done: 'Payout approved')) await reload();
                  },
                ),
                IconButton(
                  tooltip: 'Hold',
                  icon: const Icon(Icons.pause, color: EvtixColors.ember),
                  onPressed: () async {
                    final reason = await askText(context, 'Why hold this payout?');
                    if (reason == null || !context.mounted) return;
                    if (await staffAction(context, 'PUT', '/api/v1/super/payouts/${p['id']}/hold', body: {'reason': reason}, done: 'Payout held')) {
                      await reload();
                    }
                  },
                ),
              ]),
            ),
        ]);
      },
    );
  }
}

class _Settings extends StatelessWidget {
  const _Settings({this.preview});
  final Map<String, dynamic>? preview;

  static const _labels = {
    'fee_percentage': 'Platform fee (fraction, 0.03 = 3%)',
    'fee_fixed': 'Fixed fee per order (R)',
    'admin_refund_limit': 'Admin refund limit (R)',
    'payout_rolling_hours': 'Payout delay (hours)',
    'payment_providers': 'Payment providers',
    'countries': 'Countries',
    'cities': 'Cities',
  };

  @override
  Widget build(BuildContext context) {
    return StaffLoader(
      path: '/api/v1/super/settings',
      initial: preview,
      builder: (context, d, reload) {
        final settings = d['settings'] is Map ? Map<String, dynamic>.from(d['settings'] as Map) : <String, dynamic>{};
        final live = d['providersLive'] is Map ? Map<String, dynamic>.from(d['providersLive'] as Map) : <String, dynamic>{};
        return staffList([
          const Kicker('Platform settings'),
          const SizedBox(height: 8),
          for (final entry in settings.entries)
            StaffRow(
              title: _labels[entry.key] ?? entry.key,
              subtitle: '${entry.value}',
              trailing: IconButton(
                icon: const Icon(Icons.edit_outlined, color: EvtixColors.gold),
                onPressed: () async {
                  final v = await askText(context, _labels[entry.key] ?? entry.key, label: 'Value', initial: '${entry.value}');
                  if (v == null || !context.mounted) return;
                  if (await staffAction(context, 'PUT', '/api/v1/super/settings', body: {entry.key: v}, done: 'Setting saved')) await reload();
                },
              ),
            ),
          const SizedBox(height: 12),
          const Kicker('Payment providers live'),
          const SizedBox(height: 8),
          for (final p in live.entries) Text('${p.key}: ${p.value == true ? 'on' : 'off'}'),
          const SizedBox(height: 16),
          const Kicker('Financial report'),
          const SizedBox(height: 8),
          StaffLoader(
            path: '/api/v1/super/finance',
            builder: (context, f, _) {
              final t = f['totals'] is Map ? Map<String, dynamic>.from(f['totals'] as Map) : <String, dynamic>{};
              return Column(children: [
                Row(children: [StatTile('Gross paid', rand(t['grossPaid'])), StatTile('Platform fees', rand(t['platformFees']), color: EvtixColors.ember)]),
                const SizedBox(height: 8),
                Row(children: [StatTile('Paid orders', '${asNum(t['paidOrders'])}'), StatTile('Refunded', rand(t['refunded']))]),
              ]);
            },
          ),
        ]);
      },
    );
  }
}

class _Organisers extends StatelessWidget {
  const _Organisers({this.preview});
  final Map<String, dynamic>? preview;

  @override
  Widget build(BuildContext context) {
    return StaffLoader(
      path: '/api/v1/super/organisers',
      initial: preview,
      builder: (context, d, reload) {
        final rows = rowsOf(d, 'organisers');
        return staffList([
          for (final o in rows)
            StaffRow(
              title: '${o['businessName']}',
              subtitle: '${o['status']}${o['suspensionReason'] != null ? ' · ${o['suspensionReason']}' : ''}',
              trailing: PopupMenuButton<String>(
                onSelected: (action) async {
                  String? reason;
                  if (action != 'reinstate') {
                    reason = await askText(context, 'Reason to $action');
                    if (reason == null || reason.isEmpty) return;
                  }
                  if (!context.mounted) return;
                  if (await staffAction(context, 'PUT', '/api/v1/super/organisers/${o['id']}/$action',
                      body: {'reason': ?reason}, done: 'Organiser updated')) {
                    await reload();
                  }
                },
                itemBuilder: (_) => const [
                  PopupMenuItem(value: 'suspend', child: Text('Suspend')),
                  PopupMenuItem(value: 'ban', child: Text('Ban')),
                  PopupMenuItem(value: 'reinstate', child: Text('Reinstate')),
                ],
              ),
            ),
        ]);
      },
    );
  }
}

class _Audit extends StatelessWidget {
  const _Audit({this.preview});
  final Map<String, dynamic>? preview;

  @override
  Widget build(BuildContext context) {
    return StaffLoader(
      path: '/api/v1/super/audit',
      initial: preview,
      builder: (context, d, reload) {
        final rows = rowsOf(d, 'entries');
        return staffList([
          if (rows.isEmpty) emptyNote('No admin actions yet.'),
          for (final a in rows)
            StaffRow(
              title: '${a['action']}',
              subtitle: '${a['actor']} (${a['actorRole']}) · ${a['entityType']} · ${whenLabel(a['createdAt']?.toString())}',
            ),
        ]);
      },
    );
  }
}
