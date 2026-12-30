import 'package:flutter/material.dart';

import '../api/attendance_models.dart';
import '../api/models.dart';
import '../logic/attendance.dart';
import 'checkin_screen.dart';
import 'student_profile_screen.dart';
import '../logic/sale.dart';
import '../logic/links.dart';
import '../logic/money.dart';
import '../logic/safety.dart';
import '../logic/share_actions.dart';
import '../logic/ux.dart';
import '../routes.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';
import '../widgets/event_gallery.dart';
import '../widgets/parity_bits.dart';
import '../logic/maps.dart';
import '../logic/home_parity.dart' show siteUrl;
import '../logic/sectors.dart' show rsvpBrowsePath;
import '../widgets/waiting_room_card.dart';
import '../l10n/lang.dart';

class EventScreen extends StatefulWidget {
  const EventScreen({super.key, required this.slug, this.initial});

  final String slug;
  final EvtixEvent? initial;

  @override
  State<EventScreen> createState() => _EventScreenState();
}

class _EventScreenState extends State<EventScreen> {
  EvtixEvent? _event;
  final Map<String, int> _qty = {};
  var _busy = false;
  var _note = '';
  var _started = false;
  List<EventSession> _sessions = const [];
  var _sessionsFor = '';

  @override
  void initState() {
    super.initState();
    _event = widget.initial;
  }

  Future<void> _loadSessions(EvtixEvent event) async {
    if (!event.isSeries || _sessionsFor == event.id) return;
    _sessionsFor = event.id;
    try {
      final rows = await EvtixScope.of(context).api.eventSessions(event.id);
      if (mounted) setState(() => _sessions = rows);
    } catch (_) {}
  }

  /// Students-only events need the save-once student profile first (the server checks again).
  Future<bool> _studentReady(EvtixEvent event) async {
    if (!event.studentGated) return true;
    final api = EvtixScope.of(context).api;
    try {
      if ((await api.studentProfile()).readyForStudentsOnly) return true;
    } catch (_) {}
    if (!mounted) return false;
    final ok = await Navigator.of(context).push<bool>(MaterialPageRoute(builder: (_) => const StudentProfileScreen()));
    return ok == true;
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started || widget.initial != null) return;
    _started = true;
    _load();
  }

  Future<void> _load() async {
    try {
      final event = await EvtixScope.of(context).api.event(widget.slug);
      if (!mounted) return;
      setState(() => _event = event);
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    }
  }

  int _max(TicketType type) {
    final cap = type.maxPerOrder <= 0 ? 1 : type.maxPerOrder;
    final left = type.quantityAvailable < 0 ? 0 : type.quantityAvailable;
    final max = cap < left ? cap : left;
    return max < 0 ? 0 : max;
  }

  Future<void> _interest() async {
    final event = _event;
    if (event == null) return;
    if (!EvtixScope.of(context).session.signedIn) {
      await Navigator.of(context).pushNamed(Routes.signIn);
      if (!mounted || !EvtixScope.of(context).session.signedIn) return;
    }
    try {
      final next = !(event.interested ?? false);
      final result = await EvtixScope.of(context).api.setInterest(event.id, next);
      if (!mounted) return;
      setState(() => _event = event.copyWith(interested: result.interested, interestedCount: result.interestedCount));
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    }
  }

  Future<void> _hold() async {
    final event = _event;
    if (event == null) return;
    if (!EvtixScope.of(context).session.signedIn) {
      await Navigator.of(context).pushNamed(Routes.signIn);
      return;
    }
    final items = [
      for (final type in event.ticketTypes)
        if ((_qty[type.id] ?? 0) > 0) CartLine(type.id, _qty[type.id]!),
    ];
    if (items.isEmpty) {
      setState(() => _note = 'Pick a ticket type');
      return;
    }
    if (!await _studentReady(event)) {
      if (mounted) setState(() => _note = 'This event is for students only. Add and verify your student details first.');
      return;
    }
    if (!mounted) return;
    setState(() => _busy = true);
    try {
      final order = await EvtixScope.of(context).api.createOrder(event.id, items);
      if (!mounted) return;
      await Navigator.of(context).pushNamed(Routes.checkout, arguments: order.id);
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _waitlist(String ticketTypeId) async {
    if (!EvtixScope.of(context).session.signedIn) {
      await Navigator.of(context).pushNamed(Routes.signIn);
      return;
    }
    try {
      final position = await EvtixScope.of(context).api.joinWaitlist(ticketTypeId);
      if (!mounted) return;
      setState(() => _note = 'You’re #$position on the waitlist.');
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    }
  }

  @override
  Widget build(BuildContext context) {
    final event = _event;
    return Scaffold(
      appBar: AppBar(title: Text(event?.city ?? 'Event')),
      body: event == null
          ? (_note.isNotEmpty
              ? LoadFailed(
                  title: "We couldn't open this event",
                  message: _note,
                  onRetry: () {
                    setState(() => _note = '');
                    _load();
                  },
                )
              : Center(child: CircularProgressIndicator(color: EvtixColors.gold, semanticsLabel: 'Loading')))
          : ListView(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
              children: [
                EventBanner(event.bannerImageUrl, height: 200, title: event.title),
                Text(whenLabel(event.startDateTime), style: TextStyle(color: EvtixColors.gold)),
                const SizedBox(height: 6),
                Display(event.title, size: 36),
                const SizedBox(height: 8),
                Text('${event.venueName}${event.venueAddress.isEmpty ? '' : ' · ${event.venueAddress}'} · ${event.city} · ${event.country}'),
                Builder(builder: (context) {
                  final directions = buildDirectionsUrl(
                    latitude: event.lat,
                    longitude: event.lng,
                    mapsUrl: event.mapsUrl,
                    venue: event.venueName.isNotEmpty ? event.venueName : event.venueAddress,
                    city: event.city,
                  );
                  if (directions == null && event.ratingCount <= 0) return const SizedBox.shrink();
                  return Padding(
                    padding: const EdgeInsets.only(top: 10),
                    child: Wrap(
                      spacing: 8,
                      runSpacing: 8,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        if (event.ratingCount > 0)
                          RatingBadge(
                            key: const Key('event-rating'),
                            average: event.averageRating,
                            count: event.ratingCount,
                            label: 'Event rating',
                          ),
                        if (directions != null)
                          GetDirectionsButton(
                            url: directions,
                            onOpen: (uri) => EvtixScope.of(context).openUrl(uri),
                          ),
                      ],
                    ),
                  );
                }),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    if (event.category.isNotEmpty) MossBadge(event.category),
                    if (event.campus.isNotEmpty) MossBadge(event.campus),
                    MossBadge(event.studentGated ? 'Students only' : 'Everyone'),
                    if (event.isSeries) const MossBadge('Ongoing series'),
                    if (event.attendanceRegister) const MossBadge('Register'),
                    if (event.activity.isNotEmpty) MossBadge(event.activity),
                  ],
                ),
                const SizedBox(height: 12),
                TextButton(
                  onPressed: _interest,
                  child: Text(
                    event.interestedCount > 0
                        ? '${event.interested == true ? 'Interested' : 'Mark interested'} · ${event.interestedCount}'
                        : (event.interested == true ? 'Interested' : 'Mark interested'),
                    style: TextStyle(color: EvtixColors.gold, fontWeight: FontWeight.w700),
                  ),
                ),
                const SizedBox(height: 8),
                _ShareRow(event: event),
                if (event.description.isNotEmpty) ...[
                  const SizedBox(height: 8),
                  Text(event.description),
                ],
                EventGallery(eventId: event.id),
                if (event.isSeries) ...[
                  Builder(builder: (context) {
                    _loadSessions(event);
                    return const SizedBox.shrink();
                  }),
                  const SizedBox(height: 18),
                  const Display('Upcoming sessions', size: 22),
                  const SizedBox(height: 4),
                  Text('One series pass covers every session. The register is marked for each one.',
                      style: TextStyle(color: EvtixColors.paperMuted)),
                  const SizedBox(height: 8),
                  for (final s in _sessions.take(8))
                    Padding(
                      key: Key('session-${s.id}'),
                      padding: const EdgeInsets.only(bottom: 6),
                      child: Text(
                        '${whenLabel(s.startsAt)}${s.cancelled ? ' · Cancelled' : ''}${s.note.isNotEmpty ? ' · ${s.note}' : ''}',
                        style: TextStyle(
                            decoration: s.cancelled ? TextDecoration.lineThrough : null,
                            color: s.cancelled ? EvtixColors.paperMuted : EvtixColors.paper),
                      ),
                    ),
                  if (_sessions.isEmpty) Text('Sessions will show here soon.', style: TextStyle(color: EvtixColors.paperMuted)),
                ],
                if (event.attendanceRegister) ...[
                  const SizedBox(height: 12),
                  if (event.selfCheckinAllowed)
                    GhostButton(
                      key: const Key('self-checkin'),
                      label: 'At the venue? Scan to sign the register',
                      onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const CheckInScreen())),
                    )
                  else
                    Text(selfCheckInOff, key: const Key('self-checkin-off'), style: TextStyle(color: EvtixColors.paperMuted)),
                ],
                const SizedBox(height: 18),
                Display(event.isSeries ? 'Series pass' : 'Tickets', size: 26),
                const SizedBox(height: 8),
                WaitingRoomCard(eventId: event.id),
                for (final type in event.ticketTypes) ...[
                  EvtixCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(type.name, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
                        if (type.description.isNotEmpty) Text(type.description, style: TextStyle(color: EvtixColors.paperMuted)),
                        if (type.studentOnly) Text('Verified university email', style: TextStyle(color: EvtixColors.gold)),
                        const SizedBox(height: 6),
                        if (type.onSale) ...[
                          Wrap(
                            key: Key('sale-${type.id}'),
                            crossAxisAlignment: WrapCrossAlignment.center,
                            spacing: 8,
                            children: [
                              Text(money(type.wasPrice!, event.currency),
                                  style: TextStyle(color: EvtixColors.paperMuted, decoration: TextDecoration.lineThrough)),
                              Text(money(type.price, event.currency), style: TextStyle(color: EvtixColors.gold, fontWeight: FontWeight.w700)),
                              Text('${percentOff(type.wasPrice!, type.price)}% off', style: TextStyle(color: EvtixColors.gold, fontSize: 12, fontWeight: FontWeight.w700)),
                            ],
                          ),
                          Text(
                            [saleEndsLabel(type.saleEndsAt), if (type.saleLeft != null) '${type.saleLeft} left at this price']
                                .where((s) => s.isNotEmpty)
                                .join(' · '),
                            style: TextStyle(color: EvtixColors.paperMuted, fontSize: 13),
                          ),
                        ] else
                          Text(type.price == 0 ? 'Free' : money(type.price, event.currency), style: TextStyle(color: EvtixColors.gold, fontWeight: FontWeight.w700)),
                        Text('${type.quantityAvailable} left', style: TextStyle(color: EvtixColors.paperMuted, fontSize: 13)),
                        const SizedBox(height: 8),
                        if (type.soldOut || type.quantityAvailable <= 0)
                          GhostButton(label: context.tr.eventWaitlist, onPressed: () => _waitlist(type.id))
                        else
                          _Stepper(
                            value: _qty[type.id] ?? 0,
                            max: _max(type),
                            onChanged: (value) => setState(() => _qty[type.id] = value),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 10),
                ],
                if (_note.isNotEmpty) ...[NoteText(_note), const SizedBox(height: 10)],
                Builder(builder: (context) {
                  final sale = saleState(event);
                  final label = sale.enabled && event.isFree ? (event.isSeries ? 'Claim my free series pass' : 'Claim free ticket') : sale.label;
                  return EvtixButton(key: const Key('hold'), label: label, busy: _busy, onPressed: sale.enabled ? _hold : null);
                }),
                const SizedBox(height: 8),
                GhostButton(label: 'Get an Uber there', onPressed: () => EvtixScope.of(context).openUrl(uberLink(event))),
                const SizedBox(height: 8),
                GhostButton(
                  key: const Key('event-rsvp-tables'),
                  label: 'RSVP & table seating',
                  onPressed: () => EvtixScope.of(context).openUrl(Uri.parse(siteUrl(rsvpBrowsePath))),
                ),
              ],
            ),
    );
  }
}

class _ShareRow extends StatelessWidget {
  const _ShareRow({required this.event});

  final EvtixEvent event;

  String get _url => eventPage(event.slug);

  String get _text => eventBlurb(event.title, whenLabel(event.startDateTime), _url);

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        EvtixButton(
          label: 'Send on WhatsApp',
          color: EvtixColors.whatsapp,
          labelColor: EvtixColors.onWhatsapp,
          onPressed: () => EvtixScope.of(context).openUrl(whatsAppShare(_text)),
        ),
        const SizedBox(height: 8),
        GhostButton(label: 'Share…', onPressed: () => sharePlain(_text)),
        const SizedBox(height: 8),
        GhostButton(
          label: 'Story image',
          onPressed: () => shareStory(
            title: event.title,
            whenLabel: whenLabel(event.startDateTime),
            venue: '${event.venueName}, ${event.city}',
            url: _url,
            text: _text,
          ),
        ),
      ],
    );
  }
}

class _Stepper extends StatelessWidget {
  const _Stepper({required this.value, required this.max, required this.onChanged});

  final int value;
  final int max;
  final ValueChanged<int> onChanged;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        _Step(label: '−', onTap: value > 0 ? () => onChanged(value - 1) : null),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 14),
          child: Text('$value', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 18)),
        ),
        _Step(label: '+', onTap: value < max ? () => onChanged(value + 1) : null),
      ],
    );
  }
}

class _Step extends StatelessWidget {
  const _Step({required this.label, required this.onTap});
  final String label;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: onTap == null ? EvtixColors.line : EvtixColors.goldFill,
      borderRadius: BorderRadius.circular(12),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(12),
        child: SizedBox(
          width: 44,
          height: 44,
          child: Center(child: Text(label, style: TextStyle(color: EvtixColors.ink, fontSize: 22, fontWeight: FontWeight.w700))),
        ),
      ),
    );
  }
}
