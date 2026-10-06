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
  const NearbyScreen({super.key, this.preview, this.loadTiles = true});

  final NearbyPreview? preview;
  final bool loadTiles;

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
  var _mode = 'city';
  double? _hereLat;
  double? _hereLng;
  var _note = 'Allow location for this visit, or use the city you saved.';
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
      if (fix == null) {
        _hereLat = null;
        _hereLng = null;
        _mode = 'city';
        _note = 'Location stayed off. Showing the city you saved.';
      } else {
        _hereLat = fix.lat;
        _hereLng = fix.lng;
        _mode = 'here';
        _note = 'Showing events near you for this visit. This position is not saved.';
      }
    });
  }

  void _useCity() {
    setState(() {
      _hereLat = null;
      _hereLng = null;
      _mode = 'city';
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
    final shown = visiblePins(
      events: mapped,
      here: _mode == 'here',
      hereLat: _hereLat,
      hereLng: _hereLng,
      savedCity: _city.text,
      verified: _verified,
      viewerCampus: _campus,
      affiliations: _affiliations,
    );
    final center = _mode == 'here' && _hereLat != null && _hereLng != null ? GeoFix(_hereLat!, _hereLng!) : cityCenter(_city.text);
    return Scaffold(
      body: ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
      children: [
        const Kicker('Nearby'),
        const SizedBox(height: 8),
        const Display('Events close to you', size: 34),
        const SizedBox(height: 8),
        const Text('Public events, plus campus activities you already follow. If you skip location, the map uses the city you saved.'),
        const SizedBox(height: 12),
        Text(_note),
        const SizedBox(height: 10),
        TextField(
          key: const Key('saved-city'),
          controller: _city,
          onChanged: (_) => setState(() {}),
          style: const TextStyle(color: EvtixColors.paper),
          decoration: const InputDecoration(labelText: 'Saved city'),
        ),
        const SizedBox(height: 10),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            EvtixButton(label: 'Allow location', onPressed: _allow),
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
          child: EvtixMap(lat: center.lat, lng: center.lng, pins: shown, showHeat: _heat, loadTiles: widget.loadTiles, onOpen: (slug) => Navigator.of(context).pushNamed(Routes.event, arguments: slug)),
        ),
        const SizedBox(height: 8),
        const Text('Map tiles © OpenStreetMap. This position is not kept, and it does not send a notice.', style: TextStyle(color: EvtixColors.paperMuted, fontSize: 13)),
        if (_loading) const Padding(padding: EdgeInsets.only(top: 12), child: LinearProgressIndicator(color: EvtixColors.gold, backgroundColor: EvtixColors.line)),
        const SizedBox(height: 8),
        if (!_loading && shown.isEmpty) const Text('No events in this view. Allow location, or type the city you saved.'),
        for (final pin in shown) ...[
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
                  style: const TextStyle(color: EvtixColors.gold, fontWeight: FontWeight.w600),
                ),
                Display(pin.title, size: 22),
                if (pin.venueName.isNotEmpty) Text(pin.venueName),
                TextButton(
                  onPressed: () {
                    final event = _events.where((item) => item.id == pin.id).firstOrNull;
                    if (event != null) _interest(event);
                  },
                  child: Text(pin.interested ? 'Interested' : 'Mark interested', style: const TextStyle(color: EvtixColors.gold, fontWeight: FontWeight.w700)),
                ),
              ],
            ),
          ),
        ],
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
  );
}
