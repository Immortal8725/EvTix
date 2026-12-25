import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../logic/money.dart';
import '../../logic/organiser_tools.dart';
import '../../logic/safety.dart';
import '../../logic/staff_mode.dart';
import '../../scope.dart';
import '../../theme/brand.dart';
import '../../theme/controls.dart';
import 'staff_kit.dart';

// ---------------- Promos and tracking links ----------------

class OrganiserPromos extends StatelessWidget {
  const OrganiserPromos({super.key, this.preview, this.eventsPreview});
  final Map<String, dynamic>? preview;
  final Map<String, dynamic>? eventsPreview;

  @override
  Widget build(BuildContext context) {
    return StaffLoader(
      path: '/api/v1/organizer/events',
      initial: eventsPreview,
      builder: (context, ev, _) {
        final events = rowsOf(ev, 'events');
        return StaffLoader(
          path: '/api/v1/organizer/promos',
          initial: preview,
          builder: (context, d, reload) {
            final promos = rowsOf(d, 'promos');
            return staffList([
              EvtixButton(
                key: const Key('new-promo'),
                label: 'New promo code',
                ember: true,
                onPressed: () async {
                  final made = await showModalBottomSheet<bool>(
                    context: context,
                    isScrollControlled: true,
                    backgroundColor: EvtixColors.card,
                    builder: (_) => PromoForm(events: events),
                  );
                  if (made == true) await reload();
                },
              ),
              const SizedBox(height: 14),
              const Kicker('Promo codes'),
              const SizedBox(height: 8),
              if (promos.isEmpty) emptyNote('No codes yet. Student or early-bird codes are a good start.'),
              for (final p in promos)
                StaffRow(
                  title: '${p['code']} · ${promoLabel('${p['discountType']}', p['value'])}',
                  subtitle: '${promoUsage(p['redemptionCount'], p['maxRedemptions'])} · '
                      '${_eventName(events, p['eventId'])} · ${p['active'] == true ? 'live' : 'paused'}',
                  trailing: Switch(
                    key: Key('promo-${p['id']}'),
                    value: p['active'] == true,
                    onChanged: (on) async {
                      if (await staffAction(context, 'PUT', '/api/v1/organizer/promos/${p['id']}/active',
                          body: {'active': on}, done: on ? 'Code is live again' : 'Code paused')) {
                        await reload();
                      }
                    },
                  ),
                ),
              const SizedBox(height: 18),
              const Kicker('Tracking links'),
              const SizedBox(height: 6),
              Text('One link per channel (WhatsApp status, Instagram, a promoter) so you can see which one sells.',
                  style: TextStyle(color: EvtixColors.paperMuted)),
              const SizedBox(height: 8),
              for (final e in events.take(6))
                StaffRow(
                  title: '${e['title']}',
                  subtitle: 'Links and sales per channel',
                  trailing: Icon(Icons.chevron_right, color: EvtixColors.gold),
                  onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(
                    builder: (_) => TrackingLinksScreen(eventId: '${e['id']}', title: '${e['title']}'),
                  )),
                ),
            ]);
          },
        );
      },
    );
  }

  static String _eventName(List<Map<String, dynamic>> events, Object? id) {
    if (id == null) return 'all my events';
    return '${events.where((e) => '${e['id']}' == '$id').firstOrNull?['title'] ?? 'one event'}';
  }
}

class PromoForm extends StatefulWidget {
  const PromoForm({super.key, required this.events});
  final List<Map<String, dynamic>> events;

  @override
  State<PromoForm> createState() => _PromoFormState();
}

class _PromoFormState extends State<PromoForm> {
  final _code = TextEditingController();
  final _value = TextEditingController(text: '15');
  final _max = TextEditingController(text: '100');
  String _type = 'percent';
  String _event = '';
  String _note = '';
  bool _busy = false;

  Future<void> _save() async {
    final problem = promoProblem(code: _code.text, type: _type, value: _value.text);
    if (problem != null) return setState(() => _note = problem);
    setState(() => _busy = true);
    try {
      await EvtixScope.of(context).api.staffCall('POST', '/api/v1/organizer/promos', body: {
        'code': _code.text.trim().toUpperCase(),
        'discountType': _type,
        'value': _value.text.trim(),
        'eventId': _event.isEmpty ? null : _event,
        if (_max.text.trim().isNotEmpty) 'maxRedemptions': _max.text.trim(),
      });
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      setState(() {
        _note = scrubCode(e.toString());
        _busy = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 20, 20, 20 + MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
          Text('New promo code', style: Theme.of(context).textTheme.headlineSmall),
          TextField(key: const Key('promo-code'), controller: _code, textCapitalization: TextCapitalization.characters, decoration: const InputDecoration(labelText: 'Code, e.g. STUDENT15')),
          DropdownButtonFormField<String>(
            isExpanded: true,
            initialValue: _event,
            decoration: const InputDecoration(labelText: 'Event'),
            items: [
              const DropdownMenuItem(value: '', child: Text('All my events')),
              for (final e in widget.events) DropdownMenuItem(value: '${e['id']}', child: Text('${e['title']}', overflow: TextOverflow.ellipsis)),
            ],
            onChanged: (v) => setState(() => _event = v ?? ''),
          ),
          SegmentedButton<String>(
            segments: const [ButtonSegment(value: 'percent', label: Text('Percent')), ButtonSegment(value: 'fixed', label: Text('Rand'))],
            selected: {_type},
            onSelectionChanged: (s) => setState(() => _type = s.first),
          ),
          TextField(key: const Key('promo-value'), controller: _value, keyboardType: TextInputType.number, decoration: InputDecoration(labelText: _type == 'percent' ? 'Percent off (max 50)' : 'Rand off')),
          TextField(controller: _max, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Maximum uses (optional)')),
          if (_note.isNotEmpty) ...[const SizedBox(height: 8), NoteText(_note)],
          const SizedBox(height: 14),
          EvtixButton(key: const Key('save-promo'), label: _busy ? 'Saving…' : 'Create code', onPressed: _busy ? null : _save),
        ]),
      ),
    );
  }
}

class TrackingLinksScreen extends StatelessWidget {
  const TrackingLinksScreen({super.key, required this.eventId, required this.title, this.preview});
  final String eventId;
  final String title;
  final Map<String, dynamic>? preview;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(title)),
      body: StaffLoader(
        path: '/api/v1/organizer/events/$eventId/links',
        initial: preview,
        builder: (context, d, reload) {
          final links = rowsOf(d, 'links');
          return staffList([
            EvtixButton(
              label: 'New tracking link',
              onPressed: () async {
                final label = await askText(context, 'New tracking link', label: 'Channel, e.g. WhatsApp status', initial: 'WhatsApp status');
                if (label == null || label.isEmpty || !context.mounted) return;
                if (await staffAction(context, 'POST', '/api/v1/organizer/events/$eventId/links', body: {'label': label}, done: 'Link ready')) {
                  await reload();
                }
              },
            ),
            const SizedBox(height: 14),
            if (links.isEmpty) emptyNote('No links yet.'),
            for (final l in links)
              StaffRow(
                title: '${l['label']} · ${asNum(l['salesCount'])} sales',
                subtitle: '${l['url']}',
                trailing: IconButton(
                  tooltip: 'Copy link',
                  icon: Icon(Icons.copy, color: EvtixColors.gold),
                  onPressed: () async {
                    await Clipboard.setData(ClipboardData(text: '${l['url']}'));
                    if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Link copied')));
                  },
                ),
              ),
          ]);
        },
      ),
    );
  }
}

// ---------------- Live door view ----------------

/// Live check-ins for one event, refreshed every 8 seconds while open.
class EventLiveScreen extends StatefulWidget {
  const EventLiveScreen({super.key, required this.eventId, required this.title, this.preview, this.poll = true});
  final String eventId;
  final String title;
  final Map<String, dynamic>? preview;
  final bool poll;

  @override
  State<EventLiveScreen> createState() => _EventLiveScreenState();
}

class _EventLiveScreenState extends State<EventLiveScreen> {
  Map<String, dynamic>? _d;
  String _error = '';
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _d = widget.preview;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_d == null) _load();
      if (widget.poll) _timer = Timer.periodic(const Duration(seconds: 8), (_) => _load());
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final d = await EvtixScope.of(context).api.staffCall('GET', '/api/v1/organizer/events/${widget.eventId}/live');
      if (mounted) setState(() => (_d = d, _error = ''));
    } catch (e) {
      if (mounted) setState(() => _error = scrubCode(e.toString()));
    }
  }

  @override
  Widget build(BuildContext context) {
    final d = _d;
    return Scaffold(
      appBar: AppBar(title: Text('Live · ${widget.title}')),
      body: d == null
          ? Center(child: _error.isEmpty ? CircularProgressIndicator(color: EvtixColors.gold) : NoteText(_error))
          : RefreshIndicator(onRefresh: _load, child: _body(d)),
    );
  }

  Widget _body(Map<String, dynamic> d) {
    final share = occupancy(d['scannedIn'], d['capacity']);
    final gates = rowsOf(d, 'heatmap');
    final recent = rowsOf(d, 'recent');
    final staff = rowsOf(d, 'staff');
    final timeline = rowsOf(d, 'timeline');
    final peak = timeline.fold<num>(1, (m, t) => asNum(t['scans']) > m ? asNum(t['scans']) : m);
    return staffList([
      Row(children: [
        StatTile('Inside', '${asNum(d['scannedIn'])}', color: EvtixColors.success),
        StatTile('Sold', '${asNum(d['sold'])}'),
        StatTile('Capacity', '${asNum(d['capacity'])}'),
      ]),
      const SizedBox(height: 10),
      ClipRRect(
        borderRadius: BorderRadius.circular(8),
        child: LinearProgressIndicator(value: share, minHeight: 12, color: EvtixColors.gold, backgroundColor: EvtixColors.card),
      ),
      const SizedBox(height: 4),
      Text('${(share * 100).round()}% of capacity inside', style: TextStyle(color: EvtixColors.paperMuted)),
      if (_error.isNotEmpty) ...[const SizedBox(height: 6), NoteText('Last refresh failed: $_error')],
      if (timeline.isNotEmpty) ...[
        const SizedBox(height: 18),
        const Kicker('Arrivals'),
        const SizedBox(height: 8),
        SizedBox(
          height: 70,
          child: Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
            for (final t in timeline)
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 1.5),
                  child: Container(
                    height: 4 + 62 * (asNum(t['scans']) / peak),
                    decoration: BoxDecoration(color: EvtixColors.gold, borderRadius: BorderRadius.circular(3)),
                  ),
                ),
              ),
          ]),
        ),
      ],
      const SizedBox(height: 18),
      const Kicker('Gates'),
      const SizedBox(height: 8),
      if (gates.isEmpty) emptyNote('No scans yet.'),
      for (final g in gates) StaffRow(title: 'Gate ${g['name']}', subtitle: '${asNum(g['scans'])} scans'),
      const SizedBox(height: 10),
      const Kicker('Recent scans'),
      const SizedBox(height: 8),
      for (final r in recent.take(8))
        StaffRow(
          title: '${scanResultLabel('${r['result']}')} · gate ${r['gate'] ?? '-'}',
          subtitle: '${whenLabel(r['at']?.toString())}${(r['reason'] ?? '').toString().isNotEmpty ? ' · ${r['reason']}' : ''}',
        ),
      const SizedBox(height: 10),
      const Kicker('Door staff'),
      const SizedBox(height: 8),
      for (final s in staff) StaffRow(title: '${s['phone']} · ${s['role']}', subtitle: 'Gate ${s['gate'] ?? 'Main'} · ${asNum(s['scanCount'])} scans'),
      GhostButton(
        label: 'Add a scanner',
        onPressed: () async {
          final phone = await askText(context, 'Scanner phone number', label: 'Their phone number');
          if (phone == null || phone.isEmpty || !mounted) return;
          final pin = await askText(context, 'Scanner PIN', label: '4 to 6 digits');
          if (pin == null || pin.isEmpty || !mounted) return;
          final gate = await askText(context, 'Gate', label: 'Gate name', initial: 'Main');
          if (gate == null || !mounted) return;
          if (await staffAction(context, 'POST', '/api/v1/organizer/events/${widget.eventId}/staff',
              body: {'phone': phone, 'pin': pin, 'gate': gate.isEmpty ? 'Main' : gate, 'role': 'scanner'}, done: 'Scanner added')) {
            await _load();
          }
        },
      ),
    ]);
  }
}

// ---------------- House tools: drop queue, QR seal, embed ----------------

class EventHouseScreen extends StatelessWidget {
  const EventHouseScreen({super.key, required this.eventId, required this.title, this.eventPreview, this.embedPreview});
  final String eventId;
  final String title;
  final Map<String, dynamic>? eventPreview;
  final Map<String, dynamic>? embedPreview;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text('House · $title')),
      body: StaffLoader(
        path: '/api/v1/events/$eventId',
        initial: eventPreview,
        builder: (context, e, reload) => StaffLoader(
          path: '/api/v1/events/$eventId/embed?webOrigin=${Uri.encodeComponent(webBase)}',
          initial: embedPreview,
          builder: (context, embed, reloadEmbed) {
            final origins = (embed['origins'] as List?)?.map((o) => '$o').toList() ?? const <String>[];
            final seal = e['sealHoursBefore'];
            return staffList([
              const Kicker('Drop queue'),
              const SizedBox(height: 6),
              Text('For big drops: explorers wait in a fair queue and are let in in batches.', style: TextStyle(color: EvtixColors.paperMuted)),
              StaffRow(
                title: e['queueEnabled'] == true ? 'Queue is on' : 'Queue is off',
                subtitle: e['queueEnabled'] == true
                    ? '${asNum(e['queueBatchSize'])} explorers every ${asNum(e['queueBatchSeconds'])} s'
                        '${e['queueStartsAt'] != null ? ' · from ${whenLabel('${e['queueStartsAt']}')}' : ''}'
                    : 'Everyone can buy straight away',
                trailing: Switch(
                  key: const Key('queue-switch'),
                  value: e['queueEnabled'] == true,
                  onChanged: (on) async {
                    var size = '${e['queueBatchSize'] ?? 50}';
                    var secs = '${e['queueBatchSeconds'] ?? 30}';
                    if (on) {
                      final s = await askText(context, 'Explorers per batch', label: 'Batch size', initial: size);
                      if (s == null || !context.mounted) return;
                      final t = await askText(context, 'Seconds between batches', label: 'Seconds', initial: secs);
                      if (t == null || !context.mounted) return;
                      size = s;
                      secs = t;
                    }
                    if (await staffAction(context, 'PUT', '/api/v1/events/$eventId/queue',
                        body: {'enabled': on, 'startsAt': e['queueStartsAt'], 'batchSize': int.tryParse(size) ?? 50, 'batchSeconds': int.tryParse(secs) ?? 30},
                        done: on ? 'Drop queue is on' : 'Drop queue is off')) {
                      await reload();
                    }
                  },
                ),
              ),
              const SizedBox(height: 14),
              const Kicker('Sealed QR codes'),
              const SizedBox(height: 6),
              Text('Hide the QR until shortly before doors, so screenshots can\'t be resold early.', style: TextStyle(color: EvtixColors.paperMuted)),
              StaffRow(
                title: seal == null ? 'Not sealed' : 'QR shows $seal hours before doors',
                trailing: TextButton(
                  onPressed: () async {
                    final h = await askText(context, 'Unseal how many hours before doors?', label: 'Hours (empty = no seal)', initial: seal == null ? '' : '$seal');
                    if (h == null || !context.mounted) return;
                    if (await staffAction(context, 'PUT', '/api/v1/events/$eventId/seal',
                        body: {'hoursBefore': h.trim().isEmpty ? null : int.tryParse(h.trim())}, done: h.trim().isEmpty ? 'Tickets unsealed' : 'Seal saved')) {
                      await reload();
                    }
                  },
                  child: const Text('Change'),
                ),
              ),
              const SizedBox(height: 14),
              const Kicker('Sell on your own site'),
              const SizedBox(height: 6),
              Text('Only the sites you list can show this shop.', style: TextStyle(color: EvtixColors.paperMuted)),
              StaffRow(
                title: origins.isEmpty ? 'No sites yet' : origins.join('\n'),
                trailing: TextButton(
                  key: const Key('edit-origins'),
                  onPressed: () async {
                    final text = await askText(context, 'Sites allowed to embed', label: 'One https:// address per line', initial: origins.join('\n'));
                    if (text == null || !context.mounted) return;
                    final list = originsFrom(text);
                    final problem = originsProblem(list);
                    if (problem != null) {
                      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(problem)));
                      return;
                    }
                    if (await staffAction(context, 'PUT', '/api/v1/events/$eventId/embed',
                        body: {'origins': list, 'webOrigin': webBase}, done: 'Embed list saved')) {
                      await reloadEmbed();
                    }
                  },
                  child: const Text('Edit'),
                ),
              ),
              if ((embed['iframe'] ?? '').toString().isNotEmpty)
                GhostButton(
                  label: 'Copy embed code',
                  onPressed: () async {
                    await Clipboard.setData(ClipboardData(text: '${embed['iframe']}'));
                    if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Embed code copied')));
                  },
                ),
              const SizedBox(height: 10),
              Text('Seat maps are set up on the website for now.', style: TextStyle(color: EvtixColors.paperMuted, fontSize: 12)),
            ]);
          },
        ),
      ),
    );
  }
}

// ---------------- Vendor briefs (jobs board) ----------------

class OrganiserBriefs extends StatelessWidget {
  const OrganiserBriefs({super.key, this.preview});
  final Map<String, dynamic>? preview;

  @override
  Widget build(BuildContext context) {
    return StaffLoader(
      path: '/api/v1/jobs',
      initial: preview,
      builder: (context, d, reload) {
        final jobs = rowsOf(d, 'jobs');
        return staffList([
          EvtixButton(
            key: const Key('post-brief'),
            label: 'Post a vendor brief',
            ember: true,
            onPressed: () async {
              final made = await showModalBottomSheet<bool>(
                context: context,
                isScrollControlled: true,
                backgroundColor: EvtixColors.card,
                builder: (_) => const BriefForm(),
              );
              if (made == true) await reload();
            },
          ),
          const SizedBox(height: 14),
          const Kicker('Open briefs'),
          const SizedBox(height: 8),
          if (jobs.isEmpty) emptyNote('No open briefs. Post one for sound, security, lighting or bar.'),
          for (final j in jobs)
            StaffRow(
              title: '${j['title']}',
              subtitle: '${briefTrades[j['trade']] ?? j['trade']} · budget ${rand(j['budget'])} · '
                  '${asNum(j['bidCount'])} quote${asNum(j['bidCount']) == 1 ? '' : 's'} · ${j['status']}',
              trailing: Icon(Icons.chevron_right, color: EvtixColors.gold),
              onTap: () async {
                await Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => BriefScreen(jobId: '${j['id']}', title: '${j['title']}')));
                await reload();
              },
            ),
        ]);
      },
    );
  }
}

class BriefForm extends StatefulWidget {
  const BriefForm({super.key});
  @override
  State<BriefForm> createState() => _BriefFormState();
}

class _BriefFormState extends State<BriefForm> {
  final _title = TextEditingController();
  final _budget = TextEditingController();
  final _desc = TextEditingController();
  String _trade = 'sound';
  String _note = '';
  bool _busy = false;

  Future<void> _save() async {
    if (_title.text.trim().length < 3) return setState(() => _note = 'Give the brief a title');
    final b = num.tryParse(_budget.text.trim());
    if (b == null || b <= 0) return setState(() => _note = 'Enter a budget in rand');
    setState(() => _busy = true);
    try {
      await EvtixScope.of(context).api.staffCall('POST', '/api/v1/organizer/jobs',
          body: {'title': _title.text.trim(), 'trade': _trade, 'budget': _budget.text.trim(), 'description': _desc.text.trim()});
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      setState(() {
        _note = scrubCode(e.toString());
        _busy = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(20, 20, 20, 20 + MediaQuery.of(context).viewInsets.bottom),
      child: SingleChildScrollView(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, mainAxisSize: MainAxisSize.min, children: [
          Text('Vendor brief', style: Theme.of(context).textTheme.headlineSmall),
          TextField(controller: _title, decoration: const InputDecoration(labelText: 'Title, e.g. Security for doors')),
          DropdownButtonFormField<String>(
            isExpanded: true,
            initialValue: _trade,
            decoration: const InputDecoration(labelText: 'Trade'),
            items: [for (final e in briefTrades.entries) DropdownMenuItem(value: e.key, child: Text(e.value))],
            onChanged: (v) => setState(() => _trade = v ?? 'sound'),
          ),
          TextField(controller: _budget, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Budget (R)')),
          TextField(controller: _desc, maxLines: 3, decoration: const InputDecoration(labelText: 'What you need')),
          if (_note.isNotEmpty) ...[const SizedBox(height: 8), NoteText(_note)],
          const SizedBox(height: 14),
          EvtixButton(label: _busy ? 'Posting…' : 'Post brief', onPressed: _busy ? null : _save),
        ]),
      ),
    );
  }
}

/// One brief: quotes (when the API shows them to you), accept a quote, and release milestones.
class BriefScreen extends StatelessWidget {
  const BriefScreen({super.key, required this.jobId, required this.title, this.preview});
  final String jobId;
  final String title;
  final Map<String, dynamic>? preview;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(title)),
      body: StaffLoader(
        path: '/api/v1/jobs/$jobId',
        initial: preview,
        builder: (context, j, reload) {
          final bids = rowsOf(j, 'bids');
          final milestones = rowsOf(j, 'milestones');
          final open = '${j['status']}' == 'open';
          return staffList([
            Text('${j['description'] ?? ''}'),
            const SizedBox(height: 8),
            Text('Budget ${rand(j['budget'])} · ${j['status']}', style: const TextStyle(fontWeight: FontWeight.w700)),
            if (asNum(j['escrowAmount']) > 0) Text('${rand(j['escrowAmount'])} held', style: TextStyle(color: EvtixColors.paperMuted)),
            const SizedBox(height: 16),
            const Kicker('Quotes'),
            const SizedBox(height: 8),
            if (bids.isEmpty) emptyNote('No quotes yet.'),
            for (final b in bids)
              StaffRow(
                title: '${b['vendor']} · ${rand(b['amount'])}',
                subtitle: '${b['status']}${'${b['note'] ?? ''}'.isNotEmpty ? ' · ${b['note']}' : ''}',
                trailing: open && '${b['status']}' == 'submitted'
                    ? TextButton(
                        key: Key('accept-${b['id']}'),
                        onPressed: () async {
                          final sure = await showDialog<bool>(
                            context: context,
                            builder: (ctx) => AlertDialog(
                              backgroundColor: EvtixColors.card,
                              title: Text('Accept ${b['vendor']} for ${rand(b['amount'])}?'),
                              content: const Text('The amount is held and released in two milestones: load-in and show.'),
                              actions: [
                                TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
                                TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Accept')),
                              ],
                            ),
                          );
                          if (sure != true || !context.mounted) return;
                          if (await staffAction(context, 'POST', '/api/v1/jobs/$jobId/award/${b['id']}', done: 'Quote accepted')) await reload();
                        },
                        child: const Text('Accept'),
                      )
                    : null,
              ),
            if (milestones.isNotEmpty) ...[
              const SizedBox(height: 14),
              const Kicker('Milestones'),
              const SizedBox(height: 8),
              for (final m in milestones)
                StaffRow(
                  title: '${m['title']} · ${rand(m['amount'])}',
                  subtitle: '${m['status']}' == 'released' ? 'released' : 'held',
                  trailing: '${m['status']}' == 'released'
                      ? null
                      : TextButton(
                          onPressed: () async {
                            if (await staffAction(context, 'POST', '/api/v1/milestones/${m['id']}/release', done: 'Released to the vendor')) await reload();
                          },
                          child: const Text('Release'),
                        ),
                ),
            ],
          ]);
        },
      ),
    );
  }
}
