import 'package:flutter/material.dart';

import '../api/models.dart';
import '../location/geo_fix.dart';
import '../logic/nearby.dart';
import '../logic/safety.dart';
import '../routes.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';
import '../widgets/evtix_map.dart';

class NearbyPreview {
  const NearbyPreview({
    required this.events,
    required this.city,
    this.verified = false,
    this.campus = '',
    this.affiliations = '',
  });

  final List<EvtixEvent> events;
  final String city;
  final bool verified;
  final String campus;
  final String affiliations;
}

class NearbyScreen extends StatefulWidget {
  const NearbyScreen({super.key, this.preview, this.loadTiles = true, this.now});

  final NearbyPreview? preview;
  final bool loadTiles;

  /// Fixed clock for tests. The app uses the real time.
  final DateTime? now;

  @override
  State<NearbyScreen> createState() => _NearbyScreenState();
}

class _NearbyScreenState extends State<NearbyScreen> {
  final _city = TextEditingController();
  List<EvtixEvent> _events = [];
  var _verified = false;
  var _campus = '';
  var _affiliations = '';
  var _heat = true;
  var _mode = 'all';
  var _more = 24;
  double? _hereLat;
  double? _hereLng;
  var _note = 'Showing every upcoming event across South Africa. Zoom in for venue pins.';
  var _loading = true;
  var _seeded = false;

  @override
  void initState() {
    super.initState();
    final preview = widget.preview;
    if (preview != null) {
      _events = preview.events;
      _city.text = preview.city;
      _verified = preview.verified;
      _campus = preview.campus;
      _affiliations = preview.affiliations;
      _loading = false;
      _seeded = true;
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_seeded) return;
    _seeded = true;
    final saved = EvtixScope.of(context).session.user?.city ?? '';
    if (_city.text.isEmpty) _city.text = saved;
    _load();
  }

  @override
  void dispose() {
    _city.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final scope = EvtixScope.of(context);
    try {
      final events = await scope.api.events();
      var verified = scope.session.user?.campusVerified ?? false;
      var campus = scope.session.user?.campus ?? '';
      var affiliations = scope.session.user?.affiliations ?? '';
      if (scope.session.signedIn) {
        try {
          final me = await scope.api.me();
          await scope.session.refreshUser(me);
          verified = me.campusVerified;
          campus = me.campus;
          affiliations = me.affiliations;
          if (_city.text.isEmpty) _city.text = me.city;
        } catch (_) {}
      }
      if (!mounted) return;
      setState(() {
        _events = events;
        _verified = verified;
        _campus = campus;
        _affiliations = affiliations;
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _note = scrubCode(error.toString());
        _loading = false;
      });
    }
  }

  Future<void> _allow() async {
    final fix = await EvtixScope.of(context).readLocation();
    if (!mounted) return;
    setState(() {
      _more = 24;
      if (fix == null) {
        _hereLat = null;
        _hereLng = null;
        _mode = _city.text.trim().isEmpty ? 'all' : 'city';
        _note = _city.text.trim().isEmpty
            ? 'Location stayed off. Showing every upcoming event.'
            : 'Location stayed off. Showing the city you saved.';
      } else {
        _hereLat = fix.lat;
        _hereLng = fix.lng;
        _mode = 'here';
        _note = 'Showing events near you for this visit. This position is not saved.';
      }
    });
  }

  void _useAll() {
    setState(() {
      _hereLat = null;
      _hereLng = null;
      _mode = 'all';
      _more = 24;
      _note = 'Showing every upcoming event across South Africa. Zoom in for venue pins.';
    });
  }

  void _useCity() {
    setState(() {
      _hereLat = null;
      _hereLng = null;
      _mode = 'city';
      _more = 24;
      final city = _city.text.trim();
      _note = city.isEmpty ? 'Type the city you already saved.' : 'Showing $city.';
    });
  }

  Future<void> _saveCity() async {
    final scope = EvtixScope.of(context);
    if (!scope.session.signedIn) {
      setState(() => _note = 'Sign in to keep this city on your account. It is not your location.');
      return;
    }
    try {
      final me = await scope.api.updateProfile(city: _city.text.trim());
      await scope.session.refreshUser(me);
      if (!mounted) return;
      setState(() => _note = 'Saved ${me.city}. City notices use this only if you opted in.');
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    }
  }

  Future<void> _interest(EvtixEvent event) async {
    final scope = EvtixScope.of(context);
    if (!scope.session.signedIn) {
      await Navigator.of(context).pushNamed(Routes.signIn);
      if (!mounted || !EvtixScope.of(context).session.signedIn) return;
    }
    try {
      final result = await scope.api.setInterest(event.id, !(event.interested ?? false));
      if (!mounted) return;
      setState(() {
        _events = [
          for (final item in _events)
            if (item.id == event.id) item.copyWith(interested: result.interested, interestedCount: result.interestedCount) else item,
        ];
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    }
  }

  @override
  Widget build(BuildContext context) {
    final mapped = [for (final event in _events) _asMap(event)];
    final wide = _mode == 'all';
    final shown = wide
        ? allLocationPins(
            events: mapped,
            now: widget.now ?? DateTime.now(),
            verified: _verified,
            viewerCampus: _campus,
            affiliations: _affiliations,
          )
        : visiblePins(
            events: mapped,
            here: _mode == 'here',
            hereLat: _hereLat,
            hereLng: _hereLng,
            savedCity: _city.text,
            verified: _verified,
            viewerCampus: _campus,
            affiliations: _affiliations,
            now: widget.now ?? DateTime.now(),
          );
    final center = wide
        ? saCentre
        : _mode == 'here' && _hereLat != null && _hereLng != null
            ? GeoFix(_hereLat!, _hereLng!)
            : cityCenter(_city.text);
    return Scaffold(
      body: ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
      children: [
        const Kicker('Map'),
        const SizedBox(height: 8),
        Display(wide ? 'Events across South Africa' : 'Events close to you', size: 34),
        const SizedBox(height: 8),
        const Text('Every upcoming public event, plus campus activities you already follow, including events whose tickets are sold elsewhere. If you skip location, you still see the whole country.'),
        const SizedBox(height: 12),
        Text(_note),
        const SizedBox(height: 10),
        TextField(
          key: const Key('saved-city'),
          controller: _city,
          onChanged: (_) => setState(() {}),
          style: TextStyle(color: EvtixColors.paper),
          decoration: const InputDecoration(labelText: 'Saved city'),
        ),
        const SizedBox(height: 10),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            if (wide) EvtixButton(label: 'All locations', onPressed: _useAll) else GhostButton(label: 'All locations', onPressed: _useAll),
            GhostButton(label: 'Allow location', onPressed: _allow),
            GhostButton(label: 'Use my saved city', onPressed: _useCity),
            EvtixButton(
              label: _heat ? 'Heat on' : 'Heat off',
              ember: _heat,
              onPressed: () => setState(() => _heat = !_heat),
            ),
            GhostButton(label: 'Save city', onPressed: _saveCity),
          ],
        ),
        const SizedBox(height: 12),
        SizedBox(
          height: 300,
          child: EvtixMap(
            lat: center.lat,
            lng: center.lng,
            zoom: wide ? saZoom : 13,
            minZoom: wide ? saZoom : 11,
            pinMinZoom: wide ? pinZoom : 0,
            pins: shown,
            showHeat: _heat,
            loadTiles: widget.loadTiles,
            onOpen: (slug) => Navigator.of(context).pushNamed(Routes.event, arguments: slug),
          ),
        ),
        const SizedBox(height: 8),
        if (wide && !_loading) Padding(padding: const EdgeInsets.only(bottom: 4), child: Text(coverageLine(shown), style: const TextStyle(fontWeight: FontWeight.w600))),
        Text('Map tiles © OpenStreetMap. Events with no pinned venue glow at their city centre. This position is not kept, and it does not send a notice.', style: TextStyle(color: EvtixColors.paperMuted, fontSize: 13)),
        if (_loading) Padding(padding: EdgeInsets.only(top: 12), child: LinearProgressIndicator(color: EvtixColors.gold, backgroundColor: EvtixColors.line)),
        const SizedBox(height: 8),
        if (!_loading && shown.isEmpty) const Text('No upcoming events in this view. Try All locations.'),
        for (final pin in shown.take(_more)) ...[
          const SizedBox(height: 8),
          EvtixCard(
            onTap: () => Navigator.of(context).pushNamed(Routes.event, arguments: pin.slug),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  pin.interestedCount > 0
                      ? '${pin.city} · ${admissionLabel(pin.admission)} · ${pin.interestedCount} interested'
                      : '${pin.city} · ${admissionLabel(pin.admission)}',
                  style: TextStyle(color: EvtixColors.gold, fontWeight: FontWeight.w600),
                ),
                Display(pin.title, size: 22),
                if (pin.venueName.isNotEmpty) Text(pin.venueName),
                TextButton(
                  onPressed: () {
                    final event = _events.where((item) => item.id == pin.id).firstOrNull;
                    if (event != null) _interest(event);
                  },
                  child: Text(pin.interested ? 'Interested' : 'Mark interested', style: TextStyle(color: EvtixColors.gold, fontWeight: FontWeight.w700)),
                ),
              ],
            ),
          ),
        ],
        if (shown.length > _more)
          Padding(
            padding: const EdgeInsets.only(top: 12),
            child: GhostButton(label: 'Show more (${shown.length - _more} left)', onPressed: () => setState(() => _more += 24)),
          ),
      ],
      ),
    );
  }
}

MapEvent _asMap(EvtixEvent event) {
  return MapEvent(
    id: event.id,
    slug: event.slug,
    title: event.title,
    city: event.city,
    lat: event.lat,
    lng: event.lng,
    campusOnly: event.studentGated,
    campus: event.campus,
    activity: event.activity,
    venueName: event.venueName,
    interestedCount: event.interestedCount,
    interested: event.interested ?? false,
    admission: admissionOf(event.ticketTypes.map((type) => type.price)),
    endsAt: DateTime.tryParse(event.endDateTime.isNotEmpty ? event.endDateTime : event.startDateTime),
  );
}
