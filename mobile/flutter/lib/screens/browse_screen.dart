import 'package:flutter/material.dart';

import '../api/models.dart';
import '../logic/money.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';
import '../logic/browse.dart';
import '../logic/discover.dart';
import '../location/geo_fix.dart';
import '../widgets/hero_carousel.dart';
import '../logic/home_parity.dart';
import '../widgets/feed_cards.dart';
import '../widgets/home_stories_strip.dart';
import '../l10n/lang.dart';

final _places = [for (final p in browsePlaces) (p.$1, p.$2)];

const _categories = [
  'all',
  'nightlife',
  'music',
  'religious',
  'community',
  'sports',
];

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
  // Discovery chips run on the server: one small page instead of the whole catalogue.
  var _discover = const DiscoverFilters();
  List<EvtixEvent>? _server;
  var _serverTotal = 0;
  var _showPrice = false;
  var _serverSeq = 0;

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
  List<FeedPost> _posts = const [];
  Map<String, EventEngagement> _engagements = {};

  /// Social posts and event engagement counts for the unified Home feed. Optional: failures keep events.
  Future<void> _loadSocial() async {
    if (widget.preview != null) return;
    final api = EvtixScope.of(context).api;
    try {
      final j = await api.staffCall(
        'GET',
        '/api/v1/posts/feed?mode=for_you&limit=20',
      );
      if (mounted) setState(() => _posts = parseFeedPosts(j));
    } catch (_) {}
    final ids = _events
        .map((e) => e.id)
        .where((id) => id.isNotEmpty)
        .take(60)
        .toList();
    if (ids.isEmpty) return;
    try {
      final j = await api.staffCall(
        'GET',
        '/api/v1/events/engagements?ids=${ids.join(',')}',
      );
      if (mounted) setState(() => _engagements = parseEngagements(j));
    } catch (_) {}
  }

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
      await _loadSocial();
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _error = error.toString();
        _loading = false;
      });
    }
  }

  bool get _filtersOn =>
      _place != 'all' ||
      _category != 'all' ||
      _radius != null ||
      _query.text.trim().isNotEmpty ||
      _discover.count > 0;

  int get _activeCount =>
      _discover.count +
      (_place != 'all' ? 1 : 0) +
      (_category != 'all' ? 1 : 0) +
      (_radius != null ? 1 : 0);

  void _clear() => setState(() {
    _place = 'all';
    _category = 'all';
    _radius = null;
    _query.clear();
    _discover = const DiscoverFilters();
    _server = null;
    _showPrice = false;
  });

  void _setDiscover(DiscoverFilters next) {
    setState(() => _discover = next);
    _refreshServer();
  }

  /// Re-ask the server whenever a discovery chip, city, category or distance changes while any discovery chip is on.
  Future<void> _refreshServer() async {
    if (_discover.count == 0) {
      setState(() => _server = null);
      return;
    }
    final seq = ++_serverSeq;
    setState(() {
      _loading = true;
      _error = '';
    });
    final scope = EvtixScope.of(context);
    try {
      final page = await scope.api.browse(
        discoverQuery(
          _discover,
          place: _place,
          category: _category,
          radiusKm: _radius,
          here: _here,
        ),
      );
      if (!mounted || seq != _serverSeq) return;
      setState(() {
        _server = page.events;
        _serverTotal = page.total;
        _loading = false;
      });
    } catch (error) {
      if (!mounted || seq != _serverSeq) return;
      setState(() {
        _error = error.toString();
        _loading = false;
      });
    }
  }

  Future<void> _pickDates() async {
    final now = DateTime.now();
    final range = await showDateRangePicker(
      context: context,
      firstDate: DateTime(now.year, now.month, now.day),
      lastDate: DateTime(now.year + 1, now.month, now.day),
      helpText: 'Pick your dates',
    );
    if (range == null) return;
    _setDiscover(_discover.withDates(range.start, range.end));
  }

  Future<void> _nearMe() async {
    final fix = await EvtixScope.of(context).readLocation();
    if (!mounted) return;
    setState(() {
      _here = fix;
      _geoNote = fix == null
          ? 'Location is off. Distances use the city you picked.'
          : 'Using your location for this visit only. It is not saved.';
      if (fix != null) _radius ??= 25;
    });
  }

  double? _distance(EvtixEvent event) => _radius == null
      ? null
      : distanceWithin(
          radiusCentre(_here, _place),
          event.lat,
          event.lng,
          _radius,
        );

  List<EvtixEvent> get _shown {
    final q = _query.text.trim().toLowerCase();
    final server = _server;
    if (server != null) {
      // The server already applied every chip; only the search box stays on the phone.
      return server
          .where(
            (event) =>
                q.isEmpty ||
                event.title.toLowerCase().contains(q) ||
                event.city.toLowerCase().contains(q),
          )
          .toList();
    }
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
    final lowest = open
        .map((type) => type.price)
        .reduce((a, b) => a < b ? a : b);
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
          padding: const EdgeInsets.fromLTRB(0, 8, 0, 24),
          children: [
            if (widget.preview == null)
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16),
                child: HomeStoriesStrip(reloadKey: _heroKey),
              ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  HeroCarousel(
                    key: ValueKey(_heroKey),
                    preview: widget.preview == null ? null : const [],
                  ),
                  const Kicker('Events across South Africa'),
                  const SizedBox(height: 8),
                  const Display('Get in.', size: 40),
                  const SizedBox(height: 8),
                  const Text(
                    'Tickets for tonight, and the ones still on hold.',
                  ),
                  const SizedBox(height: 14),
                  TextField(
                    controller: _query,
                    onChanged: (_) => setState(() {}),
                    style: TextStyle(color: EvtixColors.paper),
                    decoration: InputDecoration(
                      hintText: context.tr.browseSearch,
                    ),
                  ),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      _Chip(
                        label: context.tr.browseTonight,
                        selected: _discover.when == 'tonight',
                        onTap: () => _setDiscover(_discover.tapWhen('tonight')),
                      ),
                      _Chip(
                        label: context.tr.browseWeekend,
                        selected: _discover.when == 'weekend',
                        onTap: () => _setDiscover(_discover.tapWhen('weekend')),
                      ),
                      _Chip(
                        label: datesChipLabel(_discover),
                        selected: _discover.datesOn,
                        onTap: _discover.datesOn
                            ? () =>
                                  _setDiscover(_discover.copy(clearDates: true))
                            : _pickDates,
                      ),
                      _Chip(
                        label: 'Free (RSVP)',
                        selected: _discover.free,
                        onTap: () => _setDiscover(_discover.toggleFree()),
                      ),
                      _Chip(
                        label: 'Students only',
                        selected: _discover.students,
                        onTap: () => _setDiscover(
                          _discover.copy(students: !_discover.students),
                        ),
                      ),
                      _Chip(
                        label: 'My campus',
                        selected: _discover.myCampus,
                        onTap: () => _setDiscover(
                          _discover.copy(myCampus: !_discover.myCampus),
                        ),
                      ),
                      _Chip(
                        label: priceChipLabel(_discover),
                        selected: _discover.priceOn,
                        onTap: () => setState(() => _showPrice = !_showPrice),
                      ),
                    ],
                  ),
                  if (_showPrice) ...[
                    const SizedBox(height: 6),
                    Text(
                      'Ticket price: ${priceChipLabel(_discover)}',
                      style: const TextStyle(fontWeight: FontWeight.w600),
                    ),
                    RangeSlider(
                      values: RangeValues(
                        (_discover.minPrice ?? 0).toDouble(),
                        (_discover.maxPrice ?? discoverPriceMax).toDouble(),
                      ),
                      min: 0,
                      max: discoverPriceMax.toDouble(),
                      divisions: discoverPriceMax ~/ 50,
                      activeColor: EvtixColors.gold,
                      inactiveColor: EvtixColors.line,
                      labels: RangeLabels(
                        'R${(_discover.minPrice ?? 0)}',
                        _discover.maxPrice == null
                            ? 'R$discoverPriceMax+'
                            : 'R${_discover.maxPrice}',
                      ),
                      onChanged: (v) => setState(
                        () => _discover = _discover.withPrice(
                          v.start.round(),
                          v.end.round(),
                        ),
                      ),
                      onChangeEnd: (_) => _refreshServer(),
                    ),
                  ],
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final place in _places)
                        _Chip(
                          label: place.$2,
                          selected: _place == place.$1,
                          onTap: () {
                            setState(() => _place = place.$1);
                            _refreshServer();
                          },
                        ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final r in browseRadii)
                        _Chip(
                          label: radiusLabel(r),
                          selected: _radius == r,
                          onTap: () {
                            setState(() => _radius = r);
                            _refreshServer();
                          },
                        ),
                      _Chip(
                        label: 'Near me',
                        selected: _here != null,
                        onTap: _nearMe,
                        paper: true,
                      ),
                    ],
                  ),
                  if (_radius != null) ...[
                    const SizedBox(height: 6),
                    Text(
                      'Within $_radius km of ${_here != null
                          ? 'you'
                          : _place == 'all'
                          ? 'Pretoria'
                          : _place}. $_geoNote',
                      style: TextStyle(color: EvtixColors.paperMuted),
                    ),
                  ],
                  const SizedBox(height: 8),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final category in _categories)
                        _Chip(
                          label: category,
                          selected: _category == category,
                          onTap: () {
                            setState(() => _category = category);
                            _refreshServer();
                          },
                          paper: true,
                        ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          _server != null
                              ? (_serverTotal == 1
                                    ? '1 event'
                                    : '$_serverTotal events')
                              : '${shown.length} ${shown.length == 1 ? 'event' : 'events'}',
                          style: const TextStyle(fontWeight: FontWeight.w700),
                        ),
                      ),
                      if (_activeCount > 0)
                        TextButton(
                          onPressed: _clear,
                          child: Text(
                            'Clear all ($_activeCount)',
                            style: TextStyle(
                              color: EvtixColors.gold,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 4),
                ],
              ),
            ),
            if (_loading)
              LinearProgressIndicator(
                color: EvtixColors.gold,
                backgroundColor: EvtixColors.line,
              ),
            if (_error.isNotEmpty) NoteText(_error),
            if (!_loading && shown.isEmpty)
              EvtixCard(
                child: Column(
                  children: [
                    Text(
                      _radius != null
                          ? 'No events within $_radius km. Try a wider distance.'
                          : _filtersOn
                          ? 'No events match these filters. Try another city or category.'
                          : 'New events are on the way. Check back soon.',
                    ),
                    if (_filtersOn) ...[
                      const SizedBox(height: 10),
                      EvtixButton(
                        label: context.tr.browseClear,
                        onPressed: _clear,
                      ),
                    ],
                  ],
                ),
              ),
            for (final item
                in (_filtersOn || _posts.isEmpty
                    ? [
                        for (var i = 0; i < shown.length; i++)
                          HomeFeedItem.event(i),
                      ]
                    : mixHomeFeed(shown.length, _posts))) ...[
              if (item.isPost)
                SocialPostCard(
                  key: ValueKey('feed-post-${item.post!.id}'),
                  post: item.post!,
                )
              else
                EventFeedCard(
                  key: ValueKey('feed-event-${shown[item.eventIndex].id}'),
                  event: shown[item.eventIndex],
                  price: _price(shown[item.eventIndex]),
                  engagement: _engagements[shown[item.eventIndex].id],
                  distance: _distance(shown[item.eventIndex]) == null
                      ? null
                      : distanceLabel(_distance(shown[item.eventIndex])!),
                ),
            ],
          ],
        ),
      ),
    );
  }
}

class _Chip extends StatelessWidget {
  const _Chip({
    required this.label,
    required this.selected,
    required this.onTap,
    this.paper = false,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;
  final bool paper;

  @override
  Widget build(BuildContext context) {
    final background = selected
        ? (paper ? EvtixColors.paper : EvtixColors.goldFill)
        : Colors.transparent;
    final foreground = selected
        ? (paper ? EvtixColors.bg : EvtixColors.ink)
        : EvtixColors.paper;
    return Material(
      color: background,
      shape: StadiumBorder(
        side: BorderSide(color: selected ? background : EvtixColors.line),
      ),
      child: InkWell(
        onTap: onTap,
        customBorder: const StadiumBorder(),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
          child: Text(
            label,
            style: TextStyle(color: foreground, fontWeight: FontWeight.w600),
          ),
        ),
      ),
    );
  }
}
