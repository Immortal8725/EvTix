import 'dart:async';

import 'package:flutter/material.dart';

import '../api/models.dart';
import '../logic/money.dart';
import '../logic/pay.dart';
import '../logic/safety.dart';
import '../routes.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';
import '../l10n/lang.dart';
import '../widgets/transport_card.dart';

class CheckoutScreen extends StatefulWidget {
  const CheckoutScreen({super.key, required this.orderId, this.initial, this.tick = true});

  final String orderId;
  final Order? initial;
  final bool tick;

  @override
  State<CheckoutScreen> createState() => _CheckoutScreenState();
}

class _CheckoutScreenState extends State<CheckoutScreen> {
  final _promo = TextEditingController();
  Order? _order;
  String _method = '';
  var _left = 0;
  var _busy = false;
  var _note = '';
  var _started = false;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _order = widget.initial;
    if (_order != null) _apply(_order!);
    if (widget.tick) {
      _timer = Timer.periodic(const Duration(seconds: 1), (_) {
        if (!mounted) return;
        setState(() => _left = _left > 0 ? _left - 1 : 0);
      });
    }
  }

  @override
  void didUpdateWidget(CheckoutScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    final next = widget.initial;
    if (next != null && next != oldWidget.initial) {
      _apply(next);
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started || widget.initial != null) return;
    _started = true;
    _load();
  }

  @override
  void dispose() {
    _timer?.cancel();
    _promo.dispose();
    super.dispose();
  }

  void _apply(Order order) {
    _order = order;
    _left = order.secondsLeft;
    final rails = railsForOrder(country: order.country, rails: order.rails);
    if (_method.isEmpty && rails.isNotEmpty) _method = rails.first.id;
  }

  Future<void> _load() async {
    try {
      final order = await EvtixScope.of(context).api.order(widget.orderId);
      if (!mounted) return;
      setState(() => _apply(order));
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    }
  }

  Future<void> _promoApply() async {
    final code = _promo.text.trim();
    if (code.isEmpty) return;
    setState(() => _busy = true);
    try {
      final order = await EvtixScope.of(context).api.applyPromo(widget.orderId, code);
      if (!mounted) return;
      setState(() => _apply(order));
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _credit() async {
    setState(() => _busy = true);
    try {
      final order = await EvtixScope.of(context).api.applyCredit(widget.orderId);
      if (!mounted) return;
      setState(() => _apply(order));
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _claim() async {
    setState(() => _busy = true);
    try {
      await EvtixScope.of(context).api.claim(widget.orderId);
      if (!mounted) return;
      await Navigator.of(context).pushNamed(Routes.order, arguments: widget.orderId);
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _pay() async {
    final order = _order;
    if (order == null || _method.isEmpty) return;
    setState(() => _busy = true);
    try {
      final scope = EvtixScope.of(context);
      final result = await scope.api.pay(order.id, _method);
      final next = interpretPay(result);
      if (next == PayNext.external && result.checkoutUrl != null) {
        await scope.openUrl(Uri.parse(result.checkoutUrl!));
      }
      if (!mounted) return;
      final rail = railCatalog[_method];
      await Navigator.of(context).pushNamed(
        Routes.pay,
        arguments: PayArgs(
          orderId: order.id,
          next: next == PayNext.external ? PayNext.pending : next,
          methodLabel: rail?.label ?? 'Payment',
        ),
      );
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final order = _order;
    return Scaffold(
      appBar: AppBar(title: Text(context.tr.checkoutTitle)),
      body: order == null
          ? (_note.isNotEmpty
              ? LoadFailed(
                  title: "We couldn't open checkout",
                  message: _note,
                  onRetry: () {
                    setState(() => _note = '');
                    _load();
                  },
                )
              : Center(child: CircularProgressIndicator(color: EvtixColors.gold, semanticsLabel: 'Loading')))
          : ListView(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
              children: [
                const Kicker('Tickets held'),
                const SizedBox(height: 8),
                Display(order.eventTitle, size: 32),
                const SizedBox(height: 6),
                Text('${whenLabel(order.startDateTime)} · ${order.venueName}'),
                const SizedBox(height: 14),
                for (final item in order.items)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 6),
                    child: Row(
                      children: [
                        Expanded(child: Text('${item.quantity} × ${item.name}')),
                        Text(money(item.totalPrice, order.currency)),
                      ],
                    ),
                  ),
                _row('Fee', money(order.platformFee, order.currency)),
                if (order.discountSource == 'sale' && order.saleSavings > 0)
                  _row('Sale price (in the ticket price)', 'You save ${money(order.saleSavings, order.currency)}'),
                if (order.discountAmount > 0)
                  _row(order.discountSource == 'promo' && order.saleSavings > 0 ? 'Promo (instead of the sale)' : 'Promo',
                      '−${money(order.discountAmount, order.currency)}'),
                if (order.creditApplied > 0) _row('Referral credit', '−${money(order.creditApplied, order.currency)}'),
                if (order.rightsLevy > 0) _row('SAMRO / SAMPRA', money(order.rightsLevy, order.currency)),
                if (order.addonsTotal > 0) _row('Bar tab', money(order.addonsTotal, order.currency)),
                _row('Total', money(order.total, order.currency), strong: true),
                const SizedBox(height: 8),
                Display(holdClock(_left), size: 36, color: _left < 60 ? EvtixColors.gold2 : EvtixColors.gold),
                Text(context.tr.checkoutHoldNote),
                if (order.eventId.isNotEmpty && order.status == 'held')
                  TransportCard(eventId: order.eventId, orderId: order.id, currency: order.currency, onChanged: _load),
                if (order.cpaPolicy.isNotEmpty) ...[
                  const SizedBox(height: 8),
                  Text(order.cpaPolicy, style: TextStyle(color: EvtixColors.paperMuted)),
                ],
                const SizedBox(height: 14),
                if (!order.isFree) ...[
                  if (order.saleSavings > 0)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 6),
                      child: Text('Got a promo code too? We give you whichever saves more. The bigger discount wins.',
                          style: TextStyle(color: EvtixColors.paperMuted, fontSize: 13)),
                    ),
                  if (order.promoNote.isNotEmpty)
                    Padding(
                      key: const Key('promo-note'),
                      padding: const EdgeInsets.only(bottom: 6),
                      child: Text(order.promoNote, style: TextStyle(color: EvtixColors.gold)),
                    ),
                  TextField(
                    controller: _promo,
                    style: TextStyle(color: EvtixColors.paper),
                    decoration: const InputDecoration(labelText: 'Promo code'),
                  ),
                  const SizedBox(height: 8),
                  GhostButton(label: context.tr.checkoutApplyPromo, onPressed: _busy ? null : _promoApply),
                  TextButton(
                    onPressed: _busy ? null : _credit,
                    child: Text('Use my referral wallet', style: TextStyle(color: EvtixColors.gold)),
                  ),
                ],
                const SizedBox(height: 8),
                if (order.isFree) ...[
                  const Display('Free claim', size: 28),
                  const SizedBox(height: 6),
                  Text(context.tr.checkoutFreeBody),
                  const SizedBox(height: 12),
                  EvtixButton(label: context.tr.checkoutClaim, busy: _busy, onPressed: _left <= 0 ? null : _claim),
                ] else ...[
                  Display(payHeading(order.country), size: 28),
                  const SizedBox(height: 8),
                  for (final rail in railsForOrder(country: order.country, rails: order.rails))
                    Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: EvtixCard(
                        onTap: () => setState(() => _method = rail.id),
                        child: Row(
                          children: [
                            Icon(_method == rail.id ? Icons.radio_button_checked : Icons.radio_button_off, color: EvtixColors.gold),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(rail.label, style: const TextStyle(fontWeight: FontWeight.w700)),
                                  Text(rail.note, style: TextStyle(color: EvtixColors.paperMuted, fontSize: 13)),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  EvtixButton(
                    label: 'Continue to ${railCatalog[_method]?.label ?? 'payment'}',
                    busy: _busy,
                    onPressed: _left <= 0 || _method.isEmpty ? null : _pay,
                  ),
                ],
                if (_note.isNotEmpty) ...[const SizedBox(height: 12), NoteText(_note)],
              ],
            ),
    );
  }

  Widget _row(String label, String value, {bool strong = false}) {
    final style = TextStyle(fontWeight: strong ? FontWeight.w700 : FontWeight.w500);
    return Padding(
      padding: const EdgeInsets.only(bottom: 4),
      child: Row(children: [Expanded(child: Text(label, style: style)), Text(value, style: style)]),
    );
  }
}
