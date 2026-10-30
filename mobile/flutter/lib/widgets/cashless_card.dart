import 'package:flutter/material.dart';

import '../logic/cashless.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';

/// Cashless wallet for one event: balance, link a wristband, refund unused money.
/// Hidden when the event has no cashless (the server answers with an error).
class CashlessCard extends StatefulWidget {
  const CashlessCard({super.key, required this.eventId});
  final String eventId;

  @override
  State<CashlessCard> createState() => _CashlessCardState();
}

class _CashlessCardState extends State<CashlessCard> {
  Map<String, dynamic>? _wallet;
  String? _note;
  var _started = false;
  var _busy = false;
  final _tag = TextEditingController();

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started || widget.eventId.isEmpty) return;
    _started = true;
    _load();
  }

  @override
  void dispose() {
    _tag.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final w = await EvtixScope.of(context).api.staffCall('GET', cashlessWalletPath(widget.eventId));
      if (mounted) setState(() => _wallet = w);
    } catch (_) {
      // No ticket or no cashless for this event: stay hidden.
    }
  }

  Future<void> _run(Future<Map<String, dynamic>> Function() call, String done) async {
    setState(() {
      _busy = true;
      _note = null;
    });
    try {
      await call();
      _note = done;
      await _load();
    } catch (e) {
      _note = e.toString();
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final w = _wallet;
    if (w == null) return const SizedBox.shrink();
    final api = EvtixScope.of(context).api;
    final active = w['status'] == 'active';
    return Card(
      key: const Key('cashless-card'),
      margin: const EdgeInsets.only(top: 16),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Cashless wallet', style: TextStyle(color: EvtixColors.gold, fontWeight: FontWeight.w700)),
            const SizedBox(height: 6),
            Text(randCents(balanceCents(w)), key: const Key('cashless-balance'), style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w800)),
            Text(walletStatusLabel(w['status'] as String?), style: TextStyle(color: EvtixColors.paperMuted)),
            const SizedBox(height: 12),
            Text('Top-ups open once live payments are switched on for this event.', style: TextStyle(color: EvtixColors.paperMuted, fontSize: 13)),
            if (active) ...[
              const SizedBox(height: 12),
              TextField(controller: _tag, decoration: const InputDecoration(labelText: 'Wristband code (printed on the band)')),
              const SizedBox(height: 8),
              GhostButton(
                label: _busy ? 'Working…' : 'Link wristband',
                onPressed: _busy
                    ? null
                    : () => _run(() => api.staffCall('POST', cashlessWristbandPath(widget.eventId), body: {'tagUid': _tag.text.trim()}), 'Wristband linked'),
              ),
              const SizedBox(height: 8),
              GhostButton(
                label: 'Refund unused money',
                onPressed: _busy || balanceCents(w) == 0
                    ? null
                    : () => _run(() => api.staffCall('POST', cashlessRefundPath(widget.eventId)), 'Refund requested'),
              ),
            ],
            if (_note != null) Padding(padding: const EdgeInsets.only(top: 8), child: Text(_note!)),
          ],
        ),
      ),
    );
  }
}
