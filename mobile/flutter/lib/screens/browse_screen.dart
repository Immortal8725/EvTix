import 'package:flutter/material.dart';

import '../api/models.dart';
import '../logic/money.dart';
import '../routes.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';

const _places = [
  ('all', 'Everywhere'),
  ('ZA', 'South Africa'),
  ('NG', 'Nigeria'),
  ('KE', 'Kenya'),
];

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

  Future<void> _load() async {
    setState(() {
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

  List<EvtixEvent> get _shown {
    final q = _query.text.trim().toLowerCase();
    return _events.where((event) {
      if (_category != 'all' && event.category != _category) return false;
      if (_place != 'all' && event.country != _place) return false;
      if (q.isNotEmpty && !event.title.toLowerCase().contains(q) && !event.city.toLowerCase().contains(q)) return false;
      return true;
    }).toList();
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
      color: EvtixColors.onFill,
      backgroundColor: EvtixColors.fill,
      onRefresh: _load,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
        children: [
          const Kicker('South Africa · Lagos · Nairobi'),
          const SizedBox(height: 8),
          const Display('Access, Elevated.', size: 40),
          const SizedBox(height: 8),
          const Text('Tickets · Events · Nightlife'),
          const SizedBox(height: 8),
          const Text('Tickets for tonight, and the ones still on hold.'),
          const SizedBox(height: 14),
          TextField(
            controller: _query,
            onChanged: (_) => setState(() {}),
            style: TextStyle(color: EvtixColors.paper),
            decoration: const InputDecoration(hintText: 'Search Amapiano, Lagos, Nairobi…'),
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
              for (final category in _categories)
                _Chip(label: category, selected: _category == category, onTap: () => setState(() => _category = category), paper: true),
            ],
          ),
          const SizedBox(height: 14),
          if (_loading) LinearProgressIndicator(color: EvtixColors.gold, backgroundColor: EvtixColors.line),
          if (_error.isNotEmpty) NoteText(_error),
          if (!_loading && shown.isEmpty) const Text('No events in this filter. Try another country.'),
          for (final event in shown) ...[
            EvtixCard(
              onTap: () => Navigator.of(context).pushNamed(Routes.event, arguments: event.slug),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('${event.city} · ${event.country}', style: TextStyle(color: EvtixColors.gold, fontWeight: FontWeight.w600)),
                  const SizedBox(height: 4),
                  Display(event.title, size: 24),
                  const SizedBox(height: 4),
                  Text('${event.venueName} · ${whenLabel(event.startDateTime)}'),
                  const SizedBox(height: 6),
                  Text(_price(event), style: const TextStyle(fontWeight: FontWeight.w700)),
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
    final background = selected ? (paper ? EvtixColors.paper : EvtixColors.fill) : Colors.transparent;
    final foreground = selected ? (paper ? EvtixColors.ink : EvtixColors.onFill) : EvtixColors.paper;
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
