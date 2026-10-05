import 'dart:async';

import 'package:flutter/material.dart';

import '../api/models.dart';
import '../logic/pay.dart';
import '../logic/safety.dart';
import '../routes.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';

class PayScreen extends StatefulWidget {
  const PayScreen({super.key, required this.orderId, required this.next, this.methodLabel = 'Payment', this.poll = true});

  final String orderId;
  final PayNext next;
  final String methodLabel;
  final bool poll;

  @override
  State<PayScreen> createState() => _PayScreenState();
}

class _PayScreenState extends State<PayScreen> {
  Order? _order;
  var _note = '';
  var _started = false;
  Timer? _timer;

  bool get _waiting => widget.next == PayNext.pending || widget.next == PayNext.pendingStk;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    _refresh();
    if (widget.poll && _waiting) {
      _timer = Timer.periodic(const Duration(seconds: 3), (_) => _refresh());
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _refresh() async {
    try {
      final order = await EvtixScope.of(context).api.order(widget.orderId);
      if (!mounted) return;
      if (order.status == 'paid' || order.status == 'claimed') {
        _timer?.cancel();
        await Navigator.of(context).pushReplacementNamed(Routes.order, arguments: widget.orderId);
        return;
      }
      setState(() => _order = order);
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    }
  }

  @override
  Widget build(BuildContext context) {
    final unconfigured = widget.next == PayNext.unconfigured;
    final stk = widget.next == PayNext.pendingStk;
    final title = unconfigured ? 'Payment is not configured' : (stk ? 'Check your phone' : 'Waiting for payment');
    final body = unconfigured
        ? 'Peach, Paystack, or M-Pesa keys are not set for this checkout. The order stays unpaid until a signed webhook says it is paid. This page cannot mark the order paid.'
        : stk
            ? 'Enter your M-Pesa PIN on the STK prompt. This page only waits for the signed Daraja webhook. It cannot mark the order paid.'
            : 'Finish checkout with ${widget.methodLabel}. This page only waits for a signed webhook. It cannot mark the order paid.';
    return Scaffold(
      appBar: AppBar(title: const Text('Payment')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          Kicker(widget.methodLabel),
          const SizedBox(height: 8),
          Display(title, size: 34),
          const SizedBox(height: 12),
          Text(body),
          const SizedBox(height: 16),
          if (_order != null) Text('Order status: ${_order!.status}', style: const TextStyle(color: EvtixColors.gold, fontWeight: FontWeight.w700)),
          if (_note.isNotEmpty) ...[const SizedBox(height: 12), NoteText(_note)],
          const SizedBox(height: 16),
          EvtixButton(label: 'Check order', onPressed: _refresh),
          const SizedBox(height: 8),
          GhostButton(label: 'Back to the order', onPressed: () => Navigator.of(context).pushReplacementNamed(Routes.order, arguments: widget.orderId)),
        ],
      ),
    );
  }
}
