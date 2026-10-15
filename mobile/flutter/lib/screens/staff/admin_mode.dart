import 'roles_admin.dart';
import 'package:flutter/material.dart';

import '../../logic/applications.dart';
import '../../logic/money.dart';
import '../../logic/staff_mode.dart';
import '../../scope.dart';
import '../../theme/brand.dart';
import '../../theme/controls.dart';
import 'affiliate_mode.dart';
import 'ambassador_mode.dart';
import 'staff_kit.dart';

/// Admin and super admin console: a dashboard of KPI cards plus a bottom
/// navigation bar. Super admins get a "More" tab with their extra tools.
/// The server re-checks every call.
class AdminHome extends StatefulWidget {
  const AdminHome({super.key, required this.superAdmin, this.previews = const {}, this.initialTab = 0});

  final bool superAdmin;
  final Map<String, Map<String, dynamic>> previews;
  final int initialTab;

  @override
  State<AdminHome> createState() => _AdminHomeState();
}

class _AdminHomeState extends State<AdminHome> {
  late var _tab = widget.initialTab;
  var _queueTab = 0;

  void _go(int tab, {int queue = 0}) => setState(() {
        _tab = tab;
        _queueTab = queue;
      });

  @override
  Widget build(BuildContext context) {
    final p = widget.previews;
    final pages = <Widget>[
      AdminDashboard(
        preview: p['overview'],
        superAdmin: widget.superAdmin,
        onApplications: () => _go(1),
        onReports: () => _go(1, queue: 1),
        onEvents: () => _go(2),
        onPayouts: widget.superAdmin ? () => _go(4) : null,
      ),
      DefaultTabController(
        key: ValueKey('queue-$_queueTab'),
        length: 3,
        initialIndex: _queueTab,
        child: Column(children: [
          const TabBar(tabs: [Tab(text: 'Applications'), Tab(text: 'Reports'), Tab(text: 'Societies')]),
          Expanded(
            child: TabBarView(children: [
              _Applications(preview: p['applications']),
              _Reports(preview: p['reports']),
              SocietiesAdmin(preview: p['societies']),
            ]),
          ),
        ]),
      ),
      _Events(preview: p['events']),
      const _Lookup(),
      if (widget.superAdmin) _SuperMore(previews: p),
    ];
    final destinations = [
      const NavigationDestination(icon: Icon(Icons.space_dashboard_outlined), selectedIcon: Icon(Icons.space_dashboard), label: 'Dashboard'),
      const NavigationDestination(icon: Icon(Icons.inbox_outlined), selectedIcon: Icon(Icons.inbox), label: 'Queue'),
      const NavigationDestination(icon: Icon(Icons.event_outlined), selectedIcon: Icon(Icons.event), label: 'Events'),
      const NavigationDestination(icon: Icon(Icons.manage_search_outlined), selectedIcon: Icon(Icons.manage_search), label: 'Lookup'),
      if (widget.superAdmin)
        const NavigationDestination(icon: Icon(Icons.admin_panel_settings_outlined), selectedIcon: Icon(Icons.admin_panel_settings), label: 'More'),
    ];
    final tab = _tab.clamp(0, pages.length - 1);
    return Column(
      children: [
        Expanded(child: IndexedStack(index: tab, children: pages)),
        NavigationBar(
          key: const Key('admin-nav'),
          height: 64,
          selectedIndex: tab,
          onDestinationSelected: (i) => _go(i),
          destinations: destinations,
        ),
      ],
    );
  }
}

/// Super admin tools that do not fit in the bottom bar.
class _SuperMore extends StatefulWidget {
  const _SuperMore({required this.previews});
  final Map<String, Map<String, dynamic>> previews;

  @override
  State<_SuperMore> createState() => _SuperMoreState();
}

class _SuperMoreState extends State<_SuperMore> {
  @override
  Widget build(BuildContext context) {
    final p = widget.previews;
    return DefaultTabController(
      length: 8,
      child: Column(children: [
        const TabBar(
          isScrollable: true,
          tabAlignment: TabAlignment.start,
          tabs: [Tab(text: 'Roles'), Tab(text: 'Payouts'), Tab(text: 'Admins'), Tab(text: 'Settings'), Tab(text: 'Organisers'), Tab(text: 'Audit log'), Tab(text: 'Affiliates'), Tab(text: 'Ambassadors')],
        ),
        Expanded(
          child: TabBarView(children: [
            RolesAdmin(preview: p['roleRequests'], lookupPreview: p['roleLookup']),
            _Payouts(preview: p['payouts']),
            _Admins(preview: p['admins']),
            _Settings(preview: p['settings']),
            _Organisers(preview: p['organisers']),
            _Audit(preview: p['audit']),
            AffiliatesAdmin(preview: p['affiliates']),
            AmbassadorsAdmin(preview: p['ambassadors']),
          ]),
        ),
      ]),
    );
  }
}

/// The landing page for admins and super admins: five KPI cards, each one
/// tap away from the queue it counts. No hero, no buyer feed.
class AdminDashboard extends StatelessWidget {
  const AdminDashboard({
    super.key,
    this.preview,
    required this.superAdmin,
    required this.onApplications,
    required this.onReports,
    required this.onEvents,
    this.onPayouts,
  });

  final Map<String, dynamic>? preview;
  final bool superAdmin;
  final VoidCallback onApplications;
  final VoidCallback onReports;
  final VoidCallback onEvents;
  final VoidCallback? onPayouts;

  @override
  Widget build(BuildContext context) {
    return StaffLoader(
      path: '/api/v1/admin/overview',
      initial: preview,
      builder: (context, d, reload) {
        final pending = asNum(d['pendingOrganisers']);
        final reports = asNum(d['openReports']);
        final orders = asNum(d['todayOrders']);
        final cards = <Widget>[
          KpiCard(
            key: const Key('kpi-applications'),
            label: 'Pending applications',
            value: '$pending',
            icon: Icons.how_to_reg_outlined,
            alert: pending > 0,
            onTap: onApplications,
          ),
          KpiCard(
            key: const Key('kpi-reports'),
            label: 'Open reports',
            value: '$reports',
            icon: Icons.flag_outlined,
            alert: reports > 0,
            onTap: onReports,
          ),
          KpiCard(
            key: const Key('kpi-payouts'),
            label: 'Payouts awaiting',
            value: superAdmin ? '${asNum(d['pendingPayouts'])}' : '—',
            note: superAdmin ? null : 'Super admin only',
            icon: Icons.account_balance_wallet_outlined,
            alert: superAdmin && asNum(d['pendingPayouts']) > 0,
            onTap: onPayouts,
          ),
          KpiCard(
            key: const Key('kpi-sales'),
            label: "Today's sales",
            value: rand(d['todaySales']),
            note: '${orders.toInt()} paid order${orders == 1 ? '' : 's'}',
            icon: Icons.payments_outlined,
          ),
          KpiCard(
            key: const Key('kpi-events'),
            label: 'Active events',
            value: '${asNum(d['activeEvents'] ?? d['liveEvents'])}',
            icon: Icons.event_available_outlined,
            onTap: onEvents,
          ),
        ];
        return ListView(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
          children: [
            LayoutBuilder(builder: (context, c) {
              final w = (c.maxWidth - 10) / 2;
              return Wrap(spacing: 10, runSpacing: 10, children: [
                for (final card in cards) SizedBox(width: w, child: card),
              ]);
            }),
            const SizedBox(height: 14),
            Text(
              superAdmin
                  ? 'More holds payouts, admins, settings, organiser standing and the audit log.'
                  : 'Refunds above ${rand(d['adminRefundLimit'])} go to a super admin.',
              style: TextStyle(color: EvtixColors.paperMuted, fontSize: 13),
            ),
          ],
        );
      },
    );
  }
}

/// One dashboard number. Alert cards get an ember edge; the number itself
/// stays in body text colour so it reads in both themes.
class KpiCard extends StatelessWidget {
  const KpiCard({super.key, required this.label, required this.value, required this.icon, this.note, this.alert = false, this.onTap});

  final String label;
  final String value;
  final IconData icon;
  final String? note;
  final bool alert;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: EvtixColors.card,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(color: alert ? EvtixColors.emberFill : EvtixColors.line.withValues(alpha: 0.6), width: alert ? 1.6 : 1),
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Icon(icon, size: 20, color: alert ? EvtixColors.ember : EvtixColors.gold),
              const Spacer(),
              if (onTap != null) Icon(Icons.chevron_right, size: 18, color: EvtixColors.paperMuted),
            ]),
            const SizedBox(height: 10),
            Text(value, style: TextStyle(fontSize: 24, fontWeight: FontWeight.w700, color: EvtixColors.paper)),
            const SizedBox(height: 2),
            Text(label, style: TextStyle(color: EvtixColors.paperMuted, fontSize: 13, fontWeight: FontWeight.w600)),
            if (note != null) Text(note!, style: TextStyle(color: EvtixColors.paperMuted, fontSize: 12)),
          ]),
        ),
      ),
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
                      style: TextStyle(color: EvtixColors.paperMuted)),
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
                          final reason = await askText(context, 'Reason for rejecting', label: 'Reason (the applicant sees this)');
                          if (reason == null || !context.mounted) return;
                          final problem = declineReasonProblem(reason);
                          if (problem != null) {
                            ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(problem)));
                            return;
                          }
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
                icon: Icon(Icons.check_circle_outline, color: EvtixColors.success),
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
                      child: Text('Take down', style: TextStyle(color: EvtixColors.error))),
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
                  icon: Icon(Icons.check, color: EvtixColors.success),
                  onPressed: () async {
                    if (await staffAction(context, 'PUT', '/api/v1/super/payouts/${p['id']}/approve', done: 'Payout approved')) await reload();
                  },
                ),
                IconButton(
                  tooltip: 'Hold',
                  icon: Icon(Icons.pause, color: EvtixColors.ember),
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
                icon: Icon(Icons.edit_outlined, color: EvtixColors.gold),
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
