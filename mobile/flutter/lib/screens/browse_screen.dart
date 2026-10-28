import 'package:flutter/material.dart';

import '../api/models.dart';
import '../logic/money.dart';
import '../routes.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';
import '../logic/browse.dart';
import '../location/geo_fix.dart';
import '../widgets/hero_carousel.dart';

final _places = [for (final p in browsePlaces) (p.$1, p.$2)];

const _categories = ['all', 'nightlife', 'music', 'religious', 'community', 'sports'];

class BrowseScreen extends StatefulWidget {
  const BrowseScreen({super.key, this.preview});

  final List<EvtixEvent>? preview;

  @override
  State<BrowseScreen> createState() => _BrowseScreenState();
}

class _BrowseScreenState extends State<BrowseScreen> {
  final _query = TextEditingController();
  List<EvtixEvent> _events = [];
  String _place = 'all';
  String _category = 'all';
  int? _radius;
  // Live position stays in memory for this visit only. It is never saved or sent.
  GeoFix? _here;
  var _geoNote = '';
  var _loading = true;
  var _error = '';
  var _started = false;

  @override
  void initState() {
    super.initState();
    if (widget.preview != null) {
      _events = widget.preview!;
      _loading = false;
      _started = true;
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    _load();
  }

  @override
  void dispose() {
    _query.dispose();
    super.dispose();
  }

  var _heroKey = 0;

  Future<void> _load() async {
    setState(() {
      _heroKey++; // pull to refresh reloads the carousel too
      _loading = true;
      _error = '';
    });
    try {
      final events = await EvtixScope.of(context).api.events();
      if (!mounted) return;
      setState(() {
        _events = events;
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = error.toString();
        _loading = false;
      });
    }
  }

  bool get _filtersOn => _place != 'all' || _category != 'all' || _radius != null || _query.text.trim().isNotEmpty;

  void _clear() => setState(() {
        _place = 'all';
        _category = 'all';
        _radius = null;
        _query.clear();
      });

  Future<void> _nearMe() async {
    final fix = await EvtixScope.of(context).readLocation();
    if (!mounted) return;
    setState(() {
      _here = fix;
      _geoNote = fix == null ? 'Location is off. Distances use the city you picked.' : 'Using your location for this visit only. It is not saved.';
      if (fix != null) _radius ??= 25;
    });
  }

  double? _distance(EvtixEvent event) =>
      _radius == null ? null : distanceWithin(radiusCentre(_here, _place), event.lat, event.lng, _radius);

  List<EvtixEvent> get _shown {
    final q = _query.text.trim().toLowerCase();
    final list = _events.where((event) {
      if (_radius != null && _distance(event) == null) return false;
      if (_category != 'all' && event.category != _category) return false;
      if (!shownInSa(event.country)) return false;
      if (!placeMatches(_place, event.city)) return false;
      if (q.isNotEmpty && !event.title.toLowerCase().contains(q) && !event.city.toLowerCase().contains(q)) return false;
      return true;
    }).toList();
    if (_radius != null) list.sort((a, b) => _distance(a)!.compareTo(_distance(b)!));
    return list;
  }

  String _price(EvtixEvent event) {
    final open = event.ticketTypes.where((type) => !type.soldOut).toList();
    if (open.isEmpty) return 'Waitlist';
    final lowest = open.map((type) => type.price).reduce((a, b) => a < b ? a : b);
    if (lowest == 0) return 'Free';
    return 'From ${money(lowest, event.currency)}';
  }

  @override
  Widget build(BuildContext context) {
    final shown = _shown;
    return Scaffold(
      body: RefreshIndicator(
      color: EvtixColors.ink,
      backgroundColor: EvtixColors.goldFill,
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
        children: [
          HeroCarousel(key: ValueKey(_heroKey), preview: widget.preview == null ? null : const []),
          const Kicker('Events across South Africa'),
          const SizedBox(height: 8),
          const Display('Get in.', size: 40),
          const SizedBox(height: 8),
          const Text('Tickets for tonight, and the ones still on hold.'),
          const SizedBox(height: 14),
          TextField(
            controller: _query,
            onChanged: (_) => setState(() {}),
            style: TextStyle(color: EvtixColors.paper),
            decoration: const InputDecoration(hintText: 'Search amapiano, Pretoria, TUT…'),
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final place in _places)
                _Chip(label: place.$2, selected: _place == place.$1, onTap: () => setState(() => _place = place.$1)),
            ],
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final r in browseRadii)
                _Chip(label: radiusLabel(r), selected: _radius == r, onTap: () => setState(() => _radius = r)),
              _Chip(label: 'Near me', selected: _here != null, onTap: _nearMe, paper: true),
            ],
          ),
          if (_radius != null) ...[
            const SizedBox(height: 6),
            Text(
              'Within $_radius km of ${_here != null ? 'you' : _place == 'all' ? 'Pretoria' : _place}. $_geoNote',
              style: TextStyle(color: EvtixColors.paperMuted),
            ),
          ],
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              for (final category in _categories)
                _Chip(label: category, selected: _category == category, onTap: () => setState(() => _category = category), paper: true),
            ],
          ),
          const SizedBox(height: 14),
          if (_loading) LinearProgressIndicator(color: EvtixColors.gold, backgroundColor: EvtixColors.line),
          if (_error.isNotEmpty) NoteText(_error),
          if (!_loading && shown.isEmpty)
            EvtixCard(
              child: Column(
                children: [
                  Text(_radius != null
                      ? 'No events within $_radius km. Try a wider distance.'
                      : _filtersOn
                          ? 'No events match these filters. Try another city or category.'
                          : 'New events are on the way. Check back soon.'),
                  if (_filtersOn) ...[
                    const SizedBox(height: 10),
                    EvtixButton(label: 'Clear filters', onPressed: _clear),
                  ],
                ],
              ),
            ),
          for (final event in shown) ...[
            EvtixCard(
              onTap: () => Navigator.of(context).pushNamed(Routes.event, arguments: event.slug),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  EventBanner(event.bannerImageUrl, title: event.title),
                  Text(event.city, style: TextStyle(color: EvtixColors.gold, fontWeight: FontWeight.w600)),
                  const SizedBox(height: 4),
                  Display(event.title, size: 24),
                  const SizedBox(height: 4),
                  Text('${event.venueName} · ${whenLabel(event.startDateTime)}'),
                  const SizedBox(height: 6),
                  Text(_price(event), style: const TextStyle(fontWeight: FontWeight.w700)),
                  if (_distance(event) != null)
                    Text(distanceLabel(_distance(event)!), style: TextStyle(color: EvtixColors.gold, fontWeight: FontWeight.w600)),
                  if (event.interestedCount > 0)
                    Text('${event.interestedCount} interested', style: TextStyle(color: EvtixColors.paperMuted)),
                ],
              ),
            ),
            const SizedBox(height: 10),
          ],
        ],
      ),
      ),
    );
  }
}

class _Chip extends StatelessWidget {
  const _Chip({required this.label, required this.selected, required this.onTap, this.paper = false});

  final String label;
  final bool selected;
  final VoidCallback onTap;
  final bool paper;

  @override
  Widget build(BuildContext context) {
    final background = selected ? (paper ? EvtixColors.paper : EvtixColors.goldFill) : Colors.transparent;
    final foreground = selected ? (paper ? EvtixColors.bg : EvtixColors.ink) : EvtixColors.paper;
    return Material(
      color: background,
      shape: StadiumBorder(side: BorderSide(color: selected ? background : EvtixColors.line)),
      child: InkWell(
        onTap: onTap,
        customBorder: const StadiumBorder(),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          child: Text(label, style: TextStyle(color: foreground, fontWeight: FontWeight.w600)),
        ),
      ),
    );
  }
}
