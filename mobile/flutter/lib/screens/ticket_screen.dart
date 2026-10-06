import 'dart:async';

import 'package:flutter/material.dart';
import 'package:qr_flutter/qr_flutter.dart';

import '../api/models.dart';
import '../logic/money.dart';
import '../logic/safety.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';

class TicketScreen extends StatefulWidget {
  const TicketScreen({super.key, required this.ticketId, this.initial, this.rotate = true});

  final String ticketId;
  final Ticket? initial;
  final bool rotate;

  @override
  State<TicketScreen> createState() => _TicketScreenState();
}

class _TicketScreenState extends State<TicketScreen> {
  Ticket? _ticket;
  var _note = '';
  var _started = false;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    _ticket = widget.initial;
    if (widget.rotate) {
      _timer = Timer.periodic(const Duration(seconds: 60), (_) => _load());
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
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final ticket = await EvtixScope.of(context).api.ticketQr(widget.ticketId);
      if (!mounted) return;
      setState(() => _ticket = ticket);
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    }
  }

  @override
  Widget build(BuildContext context) {
    final ticket = _ticket;
    final showQr = ticket != null && ticket.qrData.isNotEmpty && ticket.status == 'valid';
    return Scaffold(
      appBar: AppBar(title: const Text('Ticket')),
      body: ticket == null
          ? const Center(child: CircularProgressIndicator(color: EvtixColors.gold))
          : ListView(
              padding: const EdgeInsets.all(20),
              children: [
                Center(child: Text(ticket.bookingReference, style: const TextStyle(color: EvtixColors.gold, letterSpacing: 1.2))),
                const SizedBox(height: 8),
                Center(child: Display(ticket.eventTitle, size: 34)),
                const SizedBox(height: 8),
                Center(child: Text('${whenLabel(ticket.startDateTime)} · ${ticket.venueName}${ticket.city.isEmpty ? '' : ', ${ticket.city}'}')),
                const SizedBox(height: 8),
                Center(child: MossBadge('${ticket.ticketType} · ${ticket.status}')),
                const SizedBox(height: 16),
                const Center(child: _AxMark(size: 72)),
                const SizedBox(height: 8),
                const Center(
                  child: Text(
                    'AZANTIX',
                    style: TextStyle(fontFamily: 'Syne', fontSize: 22, letterSpacing: 4, fontWeight: FontWeight.w700),
                  ),
                ),
                const SizedBox(height: 14),
                Center(
                  child: Container(
                    key: const Key('ticket-qr'),
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: EvtixColors.ink,
                      borderRadius: BorderRadius.circular(22),
                      border: Border.all(color: EvtixColors.gold, width: 1.4),
                      boxShadow: const [
                        BoxShadow(color: Color(0x73D4AF37), blurRadius: 28, spreadRadius: 1),
                      ],
                    ),
                    child: showQr
                        ? QrImageView(
                            data: ticket.qrData,
                            size: 220,
                            backgroundColor: EvtixColors.ink,
                            eyeStyle: const QrEyeStyle(eyeShape: QrEyeShape.square, color: EvtixColors.champagne),
                            dataModuleStyle: const QrDataModuleStyle(dataModuleShape: QrDataModuleShape.square, color: EvtixColors.champagne),
                          )
                        : const SizedBox(
                            width: 220,
                            height: 220,
                            child: Center(child: Text('QR unavailable for this status', textAlign: TextAlign.center, style: TextStyle(color: EvtixColors.champagne))),
                          ),
                  ),
                ),
                const SizedBox(height: 12),
                Center(
                  child: Text(
                    ticket.ticketType.toLowerCase().contains('vip') ? 'VIP ACCESS' : ticket.ticketType.toUpperCase(),
                    style: const TextStyle(color: EvtixColors.gold, letterSpacing: 3, fontWeight: FontWeight.w700, fontFamily: 'Syne'),
                  ),
                ),
                const SizedBox(height: 12),
                Text(
                  'QR rotates every ${ticket.windowHours} hours. Brightness up. Screenshots of old codes will fail at the gate.',
                  textAlign: TextAlign.center,
                  style: const TextStyle(color: EvtixColors.paperMuted),
                ),
                if (ticket.nfcUid.isNotEmpty) ...[
                  const SizedBox(height: 8),
                  Center(child: Text('Wristband · ${ticket.nfcUid}', style: const TextStyle(color: EvtixColors.gold))),
                ],
                const SizedBox(height: 12),
                GhostButton(label: 'Refresh code', onPressed: _load),
                if (_note.isNotEmpty) ...[const SizedBox(height: 12), NoteText(_note)],
              ],
            ),
    );
  }
}

class _AxMark extends StatelessWidget {
  const _AxMark({required this.size});
  final double size;

  @override
  Widget build(BuildContext context) {
    return Image.asset(
      'assets/brand/icon.png',
      width: size,
      height: size,
      errorBuilder: (context, error, stack) => SizedBox(width: size, height: size),
    );
  }
}
