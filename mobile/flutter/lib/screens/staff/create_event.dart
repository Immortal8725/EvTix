import 'package:flutter/material.dart';

import '../../logic/event_draft.dart';
import '../../logic/money.dart';
import '../../logic/safety.dart';
import '../../scope.dart';
import '../../theme/brand.dart';
import '../../theme/controls.dart';
import '../../widgets/photos.dart';

/// In-app create-event flow for organisers: seven short steps, then publish
/// or save as a draft. Uses POST /api/v1/events and PUT /events/{id}/publish;
/// the server's own validation message is shown if it rejects anything.
class CreateEventScreen extends StatefulWidget {
  const CreateEventScreen({super.key, this.draft, this.initialStep = CreateStep.details});

  /// Test hook: start from a filled-in draft.
  final EventDraft? draft;
  final CreateStep initialStep;

  @override
  State<CreateEventScreen> createState() => _CreateEventScreenState();
}

class _CreateEventScreenState extends State<CreateEventScreen> {
  late final EventDraft d = widget.draft ?? EventDraft();
  late var _step = widget.initialStep;
  var _shown = <String>[];
  var _busy = false;
  var _locating = false;
  var _uploading = false;
  var _bannerRev = 0;
  final _scroll = ScrollController();

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  /// Problems sit at the top of the step, so bring them into view.
  void _showProblems(List<String> p) {
    setState(() => _shown = p);
    if (p.isNotEmpty && _scroll.hasClients) _scroll.jumpTo(0);
  }

  Future<void> _uploadBanner({required bool camera}) async {
    final api = EvtixScope.of(context).api;
    final photo = await pickPhoto(camera: camera);
    if (photo == null || !mounted) return;
    final problem = posterProblem(photo);
    if (problem != null) return _showProblems([problem]);
    setState(() => _uploading = true);
    try {
      final r = await api.uploadPhoto('/api/v1/organizer/media/banner', photo.bytes, filename: photo.name);
      if (!mounted) return;
      setState(() {
        d.bannerUrl = '${r['url'] ?? ''}';
        _bannerRev++;
        _shown = [];
      });
    } catch (e) {
      _showProblems([scrubCode(e.toString())]);
    } finally {
      if (mounted) setState(() => _uploading = false);
    }
  }

  int get _i => CreateStep.values.indexOf(_step);

  void _next() {
    final p = d.problems(_step);
    _showProblems(p);
    if (p.isNotEmpty) return;
    setState(() => _step = CreateStep.values[_i + 1]);
  }

  void _back() {
    if (_i == 0) {
      Navigator.of(context).maybePop();
      return;
    }
    setState(() {
      _shown = [];
      _step = CreateStep.values[_i - 1];
    });
  }

  Future<void> _save({required bool publish}) async {
    final p = d.problems(CreateStep.review);
    _showProblems(p);
    if (p.isNotEmpty) return;
    setState(() => _busy = true);
    final api = EvtixScope.of(context).api;
    final nav = Navigator.of(context);
    final messenger = ScaffoldMessenger.of(context);
    try {
      final created = await api.staffCall('POST', '/api/v1/events', body: d.toJson());
      if (publish) {
        await api.staffCall('PUT', '/api/v1/events/${created['id']}/publish');
      }
      messenger.showSnackBar(SnackBar(content: Text(publish ? 'Live on Azantix' : 'Saved as a draft')));
      nav.pop(true);
    } catch (e) {
      if (mounted) _showProblems([scrubCode(e.toString())]);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _pickDateTime(bool start) async {
    final now = DateTime.now();
    final base = (start ? d.start : d.end) ?? d.start?.add(const Duration(hours: 5)) ?? now.add(const Duration(days: 7));
    final date = await showDatePicker(
      context: context,
      initialDate: base.isBefore(now) ? now : base,
      firstDate: DateTime(now.year, now.month, now.day),
      lastDate: now.add(const Duration(days: 730)),
    );
    if (date == null || !mounted) return;
    final time = await showTimePicker(context: context, initialTime: TimeOfDay.fromDateTime(base));
    if (time == null) return;
    final picked = DateTime(date.year, date.month, date.day, time.hour, time.minute);
    setState(() {
      if (start) {
        d.start = picked;
        if (d.end == null || !d.end!.isAfter(picked)) d.end = picked.add(const Duration(hours: 5));
      } else {
        d.end = picked;
      }
    });
  }

  Future<void> _useLocation() async {
    setState(() => _locating = true);
    final fix = await EvtixScope.of(context).readLocation();
    if (!mounted) return;
    setState(() {
      _locating = false;
      if (fix != null) {
        d.lat = fix.lat.toStringAsFixed(5);
        d.lng = fix.lng.toStringAsFixed(5);
      } else {
        _shown = ['Could not read your location. Type the pin instead.'];
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final steps = CreateStep.values;
    return Scaffold(
      appBar: AppBar(
        leading: IconButton(icon: const Icon(Icons.arrow_back), onPressed: _back, tooltip: 'Back'),
        title: const Text('Create event'),
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 4, 20, 0),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('Step ${_i + 1} of ${steps.length} · ${stepTitle(_step)}',
                  key: const Key('step-label'), style: TextStyle(color: EvtixColors.paperMuted, fontWeight: FontWeight.w600)),
              const SizedBox(height: 8),
              ClipRRect(
                borderRadius: BorderRadius.circular(99),
                child: LinearProgressIndicator(
                  value: (_i + 1) / steps.length,
                  minHeight: 6,
                  color: EvtixColors.goldFill,
                  backgroundColor: EvtixColors.line.withValues(alpha: 0.35),
                ),
              ),
            ]),
          ),
          Expanded(
            child: ListView(
              key: ValueKey(_step),
              controller: _scroll,
              padding: const EdgeInsets.fromLTRB(20, 16, 20, 20),
              children: [
                if (_shown.isNotEmpty) ...[
                  Container(
                    key: const Key('step-problems'),
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      border: Border.all(color: EvtixColors.error),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      for (final p in _shown) Text('• $p', style: TextStyle(color: EvtixColors.error, fontWeight: FontWeight.w600)),
                    ]),
                  ),
                  const SizedBox(height: 14),
                ],
                ..._body(),
              ],
            ),
          ),
          SafeArea(
            top: false,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
              child: _step == CreateStep.review
                  ? Row(children: [
                      Expanded(child: GhostButton(label: 'Save draft', onPressed: _busy ? null : () => _save(publish: false))),
                      const SizedBox(width: 10),
                      Expanded(child: EvtixButton(label: 'Publish', ember: true, busy: _busy, onPressed: () => _save(publish: true))),
                    ])
                  : Row(children: [
                      if (_i > 0) ...[
                        Expanded(child: GhostButton(label: 'Back', onPressed: _back)),
                        const SizedBox(width: 10),
                      ],
                      Expanded(child: EvtixButton(key: const Key('step-next'), label: 'Next', onPressed: _next)),
                    ]),
            ),
          ),
        ],
      ),
    );
  }

  Widget _field(String label, String value, ValueChanged<String> onChanged,
      {int lines = 1, TextInputType? type, String? hint, Key? key}) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: TextFormField(
        key: key,
        initialValue: value,
        minLines: lines,
        maxLines: lines == 1 ? 1 : lines + 3,
        keyboardType: type,
        decoration: InputDecoration(labelText: label, hintText: hint),
        onChanged: (v) => setState(() => onChanged(v)),
      ),
    );
  }

  Widget _choice<T>(String label, T value, Map<T, String> options, ValueChanged<T> onChanged) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: DropdownButtonFormField<T>(
        initialValue: value,
        isExpanded: true,
        decoration: InputDecoration(labelText: label),
        items: [for (final e in options.entries) DropdownMenuItem(value: e.key, child: Text(e.value, overflow: TextOverflow.ellipsis))],
        onChanged: (v) => setState(() => onChanged(v as T)),
      ),
    );
  }

  String _when(DateTime? t) {
    if (t == null) return 'Not set';
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    final hh = t.hour.toString().padLeft(2, '0'), mm = t.minute.toString().padLeft(2, '0');
    return '${days[t.weekday - 1]} ${t.day} ${months[t.month - 1]} ${t.year} · $hh:$mm';
  }

  List<Widget> _body() {
    switch (_step) {
      case CreateStep.details:
        return [
          const Display('What is the event?', size: 26),
          const SizedBox(height: 14),
          _field('Title', d.title, (v) => d.title = v, key: const Key('f-title')),
          _field('Description', d.description, (v) => d.description = v, lines: 3, key: const Key('f-description')),
          _choice<String>('Category', d.category, {for (final c in eventCategories) c: c[0].toUpperCase() + c.substring(1)},
              (v) => d.category = v),
          _choice<String>('Audience', d.ageRestriction, ageOptions, (v) => d.ageRestriction = v),
        ];
      case CreateStep.when:
        return [
          const Display('When is it?', size: 26),
          const SizedBox(height: 14),
          _dateTile('Starts', d.start, () => _pickDateTime(true)),
          _dateTile('Ends', d.end, () => _pickDateTime(false)),
          const NoteText('Times are South African time on the phone you are using.'),
        ];
      case CreateStep.venue:
        return [
          const Display('Where is it?', size: 26),
          const SizedBox(height: 14),
          _field('Venue name', d.venueName, (v) => d.venueName = v, key: const Key('f-venue')),
          _field('Street address', d.venueAddress, (v) => d.venueAddress = v, key: const Key('f-address')),
          _field('City', d.city, (v) => d.city = v, key: const Key('f-city')),
          const Kicker('Map pin (optional)'),
          const SizedBox(height: 8),
          Row(children: [
            Expanded(child: _field('Latitude', d.lat, (v) => d.lat = v, type: const TextInputType.numberWithOptions(signed: true, decimal: true), key: ValueKey('lat-${d.lat.isEmpty}'))),
            const SizedBox(width: 10),
            Expanded(child: _field('Longitude', d.lng, (v) => d.lng = v, type: const TextInputType.numberWithOptions(signed: true, decimal: true), key: ValueKey('lng-${d.lng.isEmpty}'))),
          ]),
          GhostButton(label: _locating ? 'Finding you…' : 'Use my current location', onPressed: _locating ? null : _useLocation),
          const SizedBox(height: 8),
          const NoteText('The pin puts the event on the Nearby map. Explorers see the venue, not your location.'),
        ];
      case CreateStep.banner:
        return [
          const Display('Add a poster', size: 26),
          const SizedBox(height: 14),
          if (EventBanner.usable(d.bannerUrl))
            ClipRRect(key: const Key('banner-preview'), borderRadius: BorderRadius.circular(14), child: EventBanner(d.bannerUrl, height: 170))
          else
            Container(
              height: 150,
              alignment: Alignment.center,
              margin: const EdgeInsets.only(bottom: 10),
              decoration: BoxDecoration(borderRadius: BorderRadius.circular(14), border: Border.all(color: EvtixColors.line)),
              child: Text('No poster yet. We show a branded Azantix cover.', style: TextStyle(color: EvtixColors.paperMuted)),
            ),
          Row(children: [
            Expanded(
              child: EvtixButton(
                key: const Key('banner-upload'),
                label: _uploading ? 'Uploading…' : (d.bannerUrl.isEmpty ? 'Upload from phone' : 'Change poster'),
                busy: _uploading,
                onPressed: _uploading ? null : () => _uploadBanner(camera: false),
              ),
            ),
            const SizedBox(width: 10),
            GhostButton(label: 'Camera', onPressed: _uploading ? null : () => _uploadBanner(camera: true)),
          ]),
          const SizedBox(height: 6),
          const NoteText('JPG, PNG or WebP up to 5 MB. Wide 16:9 (about 1600 × 900) works best; keep the title near the centre. We remove location data and resize it.'),
          const SizedBox(height: 14),
          _field('Or paste an image link (https://…)', d.bannerUrl, (v) => d.bannerUrl = v.trim(), type: TextInputType.url, key: ValueKey('f-banner-$_bannerRev')),
          if (d.bannerUrl.isNotEmpty)
            TextButton(onPressed: () => setState(() {
                  d.bannerUrl = '';
                  _bannerRev++;
                }), child: Text('Remove poster', style: TextStyle(color: EvtixColors.ember))),
        ];
      case CreateStep.tickets:
        return [
          const Display('Ticket types', size: 26),
          const SizedBox(height: 14),
          for (var i = 0; i < d.tickets.length; i++) _ticket(i),
          GhostButton(label: 'Add another ticket type', onPressed: () => setState(() => d.tickets.add(TicketDraft()))),
        ];
      case CreateStep.refunds:
        return [
          const Display('Refund policy', size: 26),
          const SizedBox(height: 14),
          RadioGroup<String>(
            groupValue: d.refundPolicy,
            onChanged: (v) => setState(() => d.refundPolicy = v ?? d.refundPolicy),
            child: Column(children: [
              for (final e in refundPolicies.entries)
                RadioListTile<String>(value: e.key, title: Text(e.value), contentPadding: EdgeInsets.zero),
            ]),
          ),
          if (d.refundPolicy == 'custom') _field('Your refund policy', d.customRefund, (v) => d.customRefund = v, lines: 3),
          const NoteText('Explorers always get their money back if the event is cancelled or materially changed (Consumer Protection Act).'),
        ];
      case CreateStep.review:
        final tickets = d.tickets;
        return [
          const Display('Check and publish', size: 26),
          const SizedBox(height: 14),
          _review('Details', '${d.title}\n${d.category} · ${ageOptions[d.ageRestriction]}\n${d.description}', CreateStep.details),
          _review('When', '${_when(d.start)}\nto ${_when(d.end)}', CreateStep.when),
          _review('Venue',
              '${d.venueName}\n${d.venueAddress}, ${d.city}${d.lat.isNotEmpty ? '\nPin ${d.lat}, ${d.lng}' : ''}', CreateStep.venue),
          _review('Banner', d.bannerUrl.isEmpty ? 'No banner' : d.bannerUrl, CreateStep.banner),
          _review(
              'Tickets',
              [
                for (final t in tickets)
                  '${t.name} · ${money(num.tryParse(t.price) ?? 0, 'ZAR')} · ${t.quantity} available · max ${t.maxPerOrder}${t.studentOnly ? ' · students only' : ''}'
              ].join('\n'),
              CreateStep.tickets),
          _review('Refunds', d.refundText, CreateStep.refunds),
          const NoteText('Publish puts it live in browse straight away. A draft stays private until you publish it.'),
        ];
    }
  }

  Widget _dateTile(String label, DateTime? value, VoidCallback onTap) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: EvtixCard(
        onTap: onTap,
        child: Row(children: [
          Icon(Icons.event, color: EvtixColors.gold),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(label, style: TextStyle(color: EvtixColors.paperMuted, fontSize: 13)),
              Text(_when(value), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
            ]),
          ),
          Icon(Icons.edit_calendar_outlined, color: EvtixColors.paperMuted),
        ]),
      ),
    );
  }

  Widget _ticket(int i) {
    final t = d.tickets[i];
    return Padding(
      key: ObjectKey(t),
      padding: const EdgeInsets.only(bottom: 12),
      child: EvtixCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Expanded(child: Text('Ticket ${i + 1}', style: const TextStyle(fontWeight: FontWeight.w700))),
            if (d.tickets.length > 1)
              IconButton(
                tooltip: 'Remove',
                icon: Icon(Icons.delete_outline, color: EvtixColors.paperMuted),
                onPressed: () => setState(() => d.tickets.removeAt(i)),
              ),
          ]),
          _field('Name', t.name, (v) => t.name = v, key: Key('t$i-name')),
          Row(children: [
            Expanded(child: _field('Price (R)', t.price, (v) => t.price = v, type: const TextInputType.numberWithOptions(decimal: true), key: Key('t$i-price'))),
            const SizedBox(width: 10),
            Expanded(child: _field('Quantity', t.quantity, (v) => t.quantity = v, type: TextInputType.number, key: Key('t$i-qty'))),
          ]),
          _field('Description', t.description, (v) => t.description = v, key: Key('t$i-description')),
          _field('Max per order', t.maxPerOrder, (v) => t.maxPerOrder = v, type: TextInputType.number, key: Key('t$i-max')),
          Material(
            type: MaterialType.transparency,
            child: SwitchListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('Students only'),
              subtitle: Text('Explorers need a verified campus email', style: TextStyle(color: EvtixColors.paperMuted, fontSize: 13)),
              value: t.studentOnly,
              onChanged: (v) => setState(() => t.studentOnly = v),
            ),
          ),
        ]),
      ),
    );
  }

  Widget _review(String label, String body, CreateStep step) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: EvtixCard(
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Kicker(label),
              const SizedBox(height: 4),
              Text(body),
            ]),
          ),
          TextButton(
            onPressed: () => setState(() {
              _shown = [];
              _step = step;
            }),
            child: Text('Edit', style: TextStyle(color: EvtixColors.gold, fontWeight: FontWeight.w700)),
          ),
        ]),
      ),
    );
  }
}
