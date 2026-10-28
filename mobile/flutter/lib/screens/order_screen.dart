import 'package:flutter/material.dart';

import '../api/models.dart';
import '../logic/money.dart';
import '../logic/safety.dart';
import '../logic/ux.dart';
import '../routes.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';

class OrderScreen extends StatefulWidget {
  const OrderScreen({super.key, required this.orderId, this.initial});

  final String orderId;
  final Order? initial;

  @override
  State<OrderScreen> createState() => _OrderScreenState();
}

class _OrderScreenState extends State<OrderScreen> {
  Order? _order;
  var _note = '';
  var _started = false;

  @override
  void initState() {
    super.initState();
    _order = widget.initial;
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    _load();
  }

  Future<void> _load() async {
    try {
      final order = await EvtixScope.of(context).api.order(widget.orderId);
      if (!mounted) return;
      setState(() => _order = order);
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    }
  }

  /// Confirm sheet: shows what comes back, asks why, then sends the refund.
  Future<void> _refund() async {
    final order = _order;
    if (order == null) return;
    final summary = refundSummary(order);
    var reason = refundReasons.first;
    final confirmed = await showModalBottomSheet<bool>(
      context: context,
      backgroundColor: EvtixColors.ink,
      isScrollControlled: true,
      builder: (context) => StatefulBuilder(
        builder: (context, setSheet) => SafeArea(
          child: Padding(
            padding: const EdgeInsets.all(20),
            child: Column(
              key: const Key('refund-sheet'),
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Display('Refund this order?', size: 26),
                const SizedBox(height: 8),
                Text(summary.text, key: const Key('refund-amount'), style: TextStyle(color: EvtixColors.paper)),
                const SizedBox(height: 12),
                Text('Why are you asking for a refund?', style: TextStyle(color: EvtixColors.paperMuted)),
                RadioGroup<String>(
                  groupValue: reason,
                  onChanged: (v) => setSheet(() => reason = v ?? reason),
                  child: Column(
                    children: [
                      for (final r in refundReasons)
                        RadioListTile<String>(value: r, title: Text(r, style: TextStyle(color: EvtixColors.paper)), contentPadding: EdgeInsets.zero),
                    ],
                  ),
                ),
                const SizedBox(height: 8),
                EvtixButton(label: 'Confirm refund', onPressed: summary.allowed ? () => Navigator.of(context).pop(true) : null),
                const SizedBox(height: 8),
                GhostButton(label: 'Keep my tickets', onPressed: () => Navigator.of(context).pop(false)),
              ],
            ),
          ),
        ),
      ),
    );
    if (confirmed != true || !mounted) return;
    try {
      await EvtixScope.of(context).api.refund(widget.orderId, reason);
      if (!mounted) return;
      setState(() => _note = 'Refund requested. Your tickets stop working once it goes through.');
      await _load();
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    }
  }

  @override
  Widget build(BuildContext context) {
    final order = _order;
    return Scaffold(
      appBar: AppBar(title: const Text('Order')),
      body: order == null
          ? (_note.isNotEmpty
              ? LoadFailed(
                  title: "We couldn't open this order",
                  message: _note,
                  onRetry: () {
                    setState(() => _note = '');
                    _load();
                  },
                )
              : Center(child: CircularProgressIndicator(color: EvtixColors.gold, semanticsLabel: 'Loading')))
          : ListView(
              padding: const EdgeInsets.all(20),
              children: [
                MossBadge(order.status),
                const SizedBox(height: 10),
                Display(order.status == 'paid' || order.status == 'claimed' ? 'You’re booked' : 'Order ${order.status}', size: 34),
                const SizedBox(height: 8),
                Text('${order.eventTitle} · ${money(order.total, order.currency)}'),
                if (order.status == 'payment_pending' || order.status == 'held')
                  const Padding(
                    padding: EdgeInsets.only(top: 8),
                    child: Text('This screen cannot mark the order paid. A signed webhook does that.'),
                  ),
                const SizedBox(height: 14),
                for (final ticket in order.tickets) ...[
                  EvtixCard(
                    onTap: () => Navigator.of(context).pushNamed(Routes.ticket, arguments: ticket.id),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(ticket.bookingReference, style: TextStyle(color: EvtixColors.gold)),
                        Display(ticket.ticketType, size: 24),
                        const Text('Open QR at the gate'),
                      ],
                    ),
                  ),
                  const SizedBox(height: 8),
                ],
                if (order.status == 'held') ...[
                  const SizedBox(height: 8),
                  EvtixButton(label: 'Back to checkout', onPressed: () => Navigator.of(context).pushReplacementNamed(Routes.checkout, arguments: order.id)),
                ],
                if (order.status == 'paid') ...[
                  const SizedBox(height: 12),
                  GhostButton(label: 'Request refund', onPressed: _refund),
                ],
                if (_note.isNotEmpty) ...[const SizedBox(height: 12), NoteText(_note)],
              ],
            ),
    );
  }
}
