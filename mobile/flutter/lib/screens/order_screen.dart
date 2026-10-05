import 'package:flutter/material.dart';

import '../api/models.dart';
import '../logic/money.dart';
import '../logic/safety.dart';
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
  final _reason = TextEditingController();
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

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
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

  Future<void> _refund() async {
    final reason = _reason.text.trim();
    if (reason.isEmpty) {
      setState(() => _note = 'Add a short reason.');
      return;
    }
    try {
      await EvtixScope.of(context).api.refund(widget.orderId, reason);
      if (!mounted) return;
      setState(() => _note = 'Refund requested. The QR is voided if the organiser accepts it.');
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
          ? const Center(child: CircularProgressIndicator(color: EvtixColors.gold))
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
                        Text(ticket.bookingReference, style: const TextStyle(color: EvtixColors.gold)),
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
                  TextField(
                    controller: _reason,
                    style: const TextStyle(color: EvtixColors.paper),
                    decoration: const InputDecoration(labelText: 'Refund reason'),
                  ),
                  const SizedBox(height: 8),
                  GhostButton(label: 'Request refund', onPressed: _refund),
                ],
                if (_note.isNotEmpty) ...[const SizedBox(height: 12), NoteText(_note)],
              ],
            ),
    );
  }
}
