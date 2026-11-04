import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../logic/money.dart';
import '../logic/transport.dart';
import '../scope.dart';
import '../screens/lift_share_screen.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';

/// Getting there and home: Uber and Bolt links, the organiser shuttle and lift sharing.
/// On checkout pass [orderId] (the buyer can add a seat); on the ticket pass [ticketId] (the seat is shown).
/// Hidden while loading and when the server has nothing for this event.
class TransportCard extends StatefulWidget {
  const TransportCard({super.key, required this.eventId, this.orderId, this.ticketId, this.onChanged, this.currency = 'ZAR'});
  final String eventId;
  final String? orderId;
  final String? ticketId;
  final VoidCallback? onChanged;
  final String currency;

  @override
  State<TransportCard> createState() => _TransportCardState();
}

class _TransportCardState extends State<TransportCard> {
  Map<String, dynamic>? _rides;
  List<Map<String, dynamic>> _shuttles = const [];
  Map<String, dynamic>? _mine;
  var _started = false;
  var _busy = false;
  var _seats = 1;
  String? _note;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started || widget.eventId.isEmpty) return;
    _started = true;
    _load();
  }

  Future<void> _load() async {
    final api = EvtixScope.of(context).api;
    try {
      final t = await api.staffCall('GET', transportPath(widget.eventId));
      Map<String, dynamic>? mine;
      if (widget.orderId != null) mine = mapOf((await api.staffCall('GET', orderShuttlePath(widget.orderId!)))['shuttle']);
      if (widget.ticketId != null) mine = mapOf((await api.staffCall('GET', ticketShuttlePath(widget.ticketId!)))['shuttle']);
      if (!mounted) return;
      setState(() {
        _rides = mapOf(t['rides']);
        _shuttles = listOf(t['shuttles']);
        _mine = mine;
      });
    } catch (_) {
      // No transport for this event: stay hidden.
    }
  }

  Future<void> _choose(String? routeId) async {
    setState(() => _busy = true);
    try {
      await EvtixScope.of(context).api.staffCall('PUT', orderShuttlePath(widget.orderId!), body: {'routeId': routeId, 'seats': _seats});
      _note = routeId == null ? 'Shuttle seat removed' : 'Shuttle seat added';
      await _load();
      widget.onChanged?.call();
    } catch (e) {
      _note = e.toString();
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final rides = _rides;
    if (rides == null) return const SizedBox.shrink();
    final open = EvtixScope.of(context).openUrl;
    final address = '${rides['address'] ?? ''}';
    final mine = _mine;
    return Padding(
      key: const Key('transport-card'),
      padding: const EdgeInsets.only(top: 12),
      child: EvtixCard(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Display('Getting there and home', size: 20),
            if (mine != null) ...[
              const SizedBox(height: 6),
              Text('Shuttle · ${mine['seats']} seat(s) · ${mine['pickupPoint']}',
                  key: const Key('ticket-shuttle'), style: TextStyle(color: EvtixColors.gold)),
              Text('Leaves ${mine['departAt']}${mine['returnAt'] != null ? ' · back ${mine['returnAt']}' : ''}',
                  style: TextStyle(color: EvtixColors.paperMuted, fontSize: 13)),
            ],
            if (widget.orderId != null && _shuttles.isNotEmpty) ...[
              const SizedBox(height: 8),
              Row(children: [
                const Text('Shuttle seats '),
                DropdownButton<int>(
                  value: _seats,
                  items: [for (var n = 1; n <= 6; n++) DropdownMenuItem(value: n, child: Text('$n'))],
                  onChanged: _busy ? null : (v) => setState(() => _seats = v ?? 1),
                ),
              ]),
              for (final s in _shuttles)
                ListTile(
                  key: Key('shuttle-${s['id']}'),
                  contentPadding: EdgeInsets.zero,
                  title: Text('${s['pickupPoint']} · ${money((s['price'] as num?) ?? 0, widget.currency)} a seat'),
                  subtitle: Text('${s['departAt']} · ${seatsLeftText(((s['seatsLeft'] as num?) ?? 0).toInt())}'),
                  onTap: _busy || ((s['seatsLeft'] as num?) ?? 0) < _seats ? null : () => _choose('${s['id']}'),
                ),
              if (mine != null) TextButton(onPressed: _busy ? null : () => _choose(null), child: const Text('Remove shuttle seat')),
            ],
            const SizedBox(height: 8),
            Wrap(spacing: 8, runSpacing: 8, children: [
              GhostButton(label: 'Uber there', onPressed: () => open(Uri.parse('${rides['uberThere']}'))),
              GhostButton(label: 'Uber home', onPressed: () => open(Uri.parse('${rides['uberHome']}'))),
              GhostButton(
                label: 'Bolt',
                onPressed: () {
                  Clipboard.setData(ClipboardData(text: address));
                  open(boltLink());
                },
              ),
            ]),
            Text('Bolt opens without the address; we copy it for you to paste.', style: TextStyle(color: EvtixColors.paperMuted, fontSize: 12)),
            if (widget.ticketId != null)
              TextButton(
                key: const Key('lift-share-link'),
                onPressed: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => LiftShareScreen(eventId: widget.eventId))),
                child: Text('Share a lift with other ticket holders', style: TextStyle(color: EvtixColors.gold)),
              ),
            if (_note != null) Text(_note!, style: TextStyle(color: EvtixColors.paperMuted, fontSize: 12)),
          ],
        ),
      ),
    );
  }
}
