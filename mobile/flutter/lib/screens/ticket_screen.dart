import 'dart:async';

import 'package:flutter/material.dart';
import '../widgets/attendance_list.dart';
import '../widgets/cashless_card.dart';
import '../widgets/transport_card.dart';
import '../routes.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:share_plus/share_plus.dart';
import 'dart:typed_data';

import '../api/models.dart';
import '../logic/money.dart';
import '../logic/phoneless.dart';
import '../logic/rotating_qr.dart';
import '../logic/safety.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';
import '../l10n/lang.dart';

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
  var _offline = false;
  var _offset = Duration.zero;
  Timer? _timer;
  Timer? _tick;
  final _phone = TextEditingController();
  final _name = TextEditingController();
  final _smsPhone = TextEditingController();
  final _guestName = TextEditingController();
  final _guestId = TextEditingController();

  @override
  void initState() {
    super.initState();
    _ticket = widget.initial;
    if (widget.rotate) {
      _timer = Timer.periodic(const Duration(seconds: 60), (_) => _load());
    }
    _tick = Timer.periodic(const Duration(seconds: 1), (_) {
      if (mounted && (_ticket?.rotates ?? false)) setState(() {});
    });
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
    _tick?.cancel();
    _phone.dispose();
    _name.dispose();
    _smsPhone.dispose();
    _guestName.dispose();
    _guestId.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final ticket = await EvtixScope.of(context).api.ticketQr(widget.ticketId);
      if (!mounted) return;
      setState(() {
        _ticket = ticket;
        _offline = false;
        _offset = clockOffset(ticket.serverTime, DateTime.now());
      });
      if (ticket.rotates) await TicketVault.save(ticket.id, ticket.raw);
    } catch (error) {
      final saved = await TicketVault.load(widget.ticketId).catchError((_) => null);
      if (!mounted) return;
      if (saved != null) {
        final t = Ticket.fromJson(saved);
        setState(() {
          _ticket = t;
          _offline = true;
          _offset = clockOffset(t.serverTime, DateTime.now());
        });
        return;
      }
      setState(() => _note = scrubCode(error.toString()));
    }
  }

  Future<void> _send() async {
    final ticket = _ticket;
    final phone = saCell(_phone.text);
    if (ticket == null) return;
    if (phone.isEmpty) {
      setState(() => _note = 'Enter a valid SA cellphone number');
      return;
    }
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Send this ticket?'),
        content: Text('It moves to $phone. Your code stops working at every gate.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: Text(context.tr.ticketCancel)),
          TextButton(onPressed: () => Navigator.pop(c, true), child: Text(context.tr.ticketSend)),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    try {
      final to = await EvtixScope.of(context).api.sendTicket(ticket.id, phone, holderName: _name.text.trim());
      await TicketVault.forget(ticket.id).catchError((_) {});
      if (!mounted) return;
      setState(() => _note = 'Sent to $to. Your old QR is dead.');
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    }
  }

  Future<void> _printPdf() async {
    final ticket = _ticket;
    if (ticket == null) return;
    try {
      final bytes = await EvtixScope.of(context).api.downloadBytes(ticketPdfPath(ticket.id));
      await Share.shareXFiles([XFile.fromData(Uint8List.fromList(bytes), mimeType: 'application/pdf', name: 'azantix-ticket.pdf')],
          text: 'Azantix ticket ${ticket.bookingReference}');
      if (!mounted) return;
      setState(() => _note = 'Ticket PDF ready. Print it or save it. The printed QR lets one person in once.');
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    }
  }

  Future<void> _sms() async {
    final ticket = _ticket;
    if (ticket == null) return;
    try {
      final r = await EvtixScope.of(context).api.staffCall('POST', ticketSmsPath(ticket.id), body: {'phone': _smsPhone.text.trim()});
      if (!mounted) return;
      setState(() => _note = smsResultNote(r));
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    }
  }

  Future<void> _nameGuest() async {
    final ticket = _ticket;
    if (ticket == null) return;
    final problem = guestProblem(_guestName.text, _guestId.text);
    if (problem != null) return setState(() => _note = problem);
    try {
      final r = await EvtixScope.of(context).api.staffCall('PUT', ticketGuestPath(ticket.id), body: {
        'fullName': _guestName.text.trim(),
        if (_guestId.text.trim().isNotEmpty) 'idNumber': _guestId.text.trim(),
      });
      if (!mounted) return;
      setState(() => _note = '${r['message'] ?? 'Guest saved.'}');
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    }
  }

  @override
  Widget build(BuildContext context) {
    final ticket = _ticket;
    final now = DateTime.now().add(_offset);
    final live = ticket != null && ticket.rotates && ticket.status == 'valid' && ticket.eventId.isNotEmpty
        ? rotatingCode(ticket.rotatingKey, ticket.id, ticket.eventId, qrStep(now))
        : '';
    final code = live.isNotEmpty ? live : (ticket?.qrData ?? '');
    final showQr = ticket != null && code.isNotEmpty && ticket.status == 'valid';
    return Scaffold(
      appBar: AppBar(title: Text(context.tr.ticketTitle)),
      body: ticket == null
          ? (_note.isNotEmpty
              ? LoadFailed(
                  title: "We couldn't open this ticket",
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
                Center(child: Text(ticket.bookingReference, style: TextStyle(color: EvtixColors.gold, letterSpacing: 1.2))),
                const SizedBox(height: 8),
                EventBanner(ticket.bannerImageUrl, height: 88, title: ticket.eventTitle, radius: 14),
                Center(child: Display(ticket.eventTitle, size: 34)),
                const SizedBox(height: 8),
                Center(child: Text('${whenLabel(ticket.startDateTime)} · ${ticket.venueName}${ticket.city.isEmpty ? '' : ', ${ticket.city}'}')),
                const SizedBox(height: 8),
                Center(child: MossBadge('${ticket.ticketType} · ${ticket.status}')),
                if (ticket.seated) ...[
                  const SizedBox(height: 8),
                  Center(child: Text('Seat · ${ticket.seatLabel}', style: TextStyle(color: EvtixColors.gold, fontSize: 18, fontWeight: FontWeight.w600))),
                ],
                const SizedBox(height: 16),
                Center(
                  child: Container(
                    key: const Key('ticket-qr'),
                    color: Colors.white,
                    padding: const EdgeInsets.all(12),
                    child: showQr
                        ? QrImageView(
                            data: code,
                            semanticsLabel: live.isNotEmpty ? 'Live ticket code, changes in ${secondsLeft(now)} seconds' : 'Ticket code',
                            size: 220,
                            backgroundColor: Colors.white,
                            eyeStyle: QrEyeStyle(eyeShape: QrEyeShape.square, color: EvtixColors.ink),
                            dataModuleStyle: QrDataModuleStyle(dataModuleShape: QrDataModuleShape.square, color: EvtixColors.ink),
                          )
                        : SizedBox(
                            width: 220,
                            height: 220,
                            child: Center(child: Text('QR unavailable for this status', style: TextStyle(color: EvtixColors.ink))),
                          ),
                  ),
                ),
                const SizedBox(height: 12),
                Text(
                  live.isNotEmpty
                      ? 'Live code · new one in ${secondsLeft(now)}s. Screenshots stop working within a minute.${_offline ? ' Offline: saved on this phone.' : ''}'
                      : 'QR rotates every ${ticket.windowHours} hours. Brightness up. Screenshots of old codes will fail at the gate.',
                  key: const Key('ticket-qr-note'),
                  textAlign: TextAlign.center,
                  style: TextStyle(color: EvtixColors.paperMuted),
                ),
                if (ticket.nfcUid.isNotEmpty) ...[
                  const SizedBox(height: 8),
                  Center(child: Text('Wristband · ${ticket.nfcUid}', style: TextStyle(color: EvtixColors.gold))),
                ],
                const SizedBox(height: 12),
                GhostButton(label: context.tr.ticketRefresh, onPressed: _load),
                TextButton(
                  key: const Key('lost-phone-link'),
                  onPressed: () => Navigator.of(context).pushNamed(Routes.lostPhone),
                  child: Text('Lost your phone? Set up ID entry', style: TextStyle(color: EvtixColors.gold)),
                ),
                AttendanceList(eventId: ticket.eventId),
                CashlessCard(eventId: ticket.eventId),
                TransportCard(eventId: ticket.eventId, ticketId: ticket.id),
                if (ticket.holderName.isNotEmpty) ...[const SizedBox(height: 8), Center(child: Text('Named to ${ticket.holderName}'))],
                if (ticket.status == 'valid' && !_offline) ...[
                  const SizedBox(height: 20),
                  const Display('Send to a phone number', size: 22),
                  const SizedBox(height: 6),
                  Text('It moves to their Azantix account, named to them. Your code stops working.', style: TextStyle(color: EvtixColors.paperMuted)),
                  const SizedBox(height: 8),
                  TextField(key: const Key('send-phone'), controller: _phone, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: 'Their cellphone number')),
                  TextField(key: const Key('send-name'), controller: _name, decoration: const InputDecoration(labelText: 'Name on the ticket (optional)')),
                  const SizedBox(height: 8),
                  GhostButton(key: const Key('send-ticket'), label: 'Send ticket', onPressed: _send),
                  const SizedBox(height: 20),
                  const Display('No smartphone?', size: 22),
                  const SizedBox(height: 6),
                  Text('Print the ticket, or send it by SMS to any phone. Staff type the door code. One entry only.', style: TextStyle(color: EvtixColors.paperMuted)),
                  const SizedBox(height: 8),
                  GhostButton(key: const Key('print-pdf'), label: 'Print or save PDF', onPressed: _printPdf),
                  TextField(key: const Key('sms-phone'), controller: _smsPhone, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: 'Phone for the SMS (empty for yours)')),
                  const SizedBox(height: 8),
                  GhostButton(key: const Key('send-sms'), label: 'Send as SMS', onPressed: _sms),
                  const SizedBox(height: 20),
                  const Display("It's for someone else", size: 22),
                  const SizedBox(height: 6),
                  Text('Name the guest. They show their ID at the door.', style: TextStyle(color: EvtixColors.paperMuted)),
                  TextField(key: const Key('guest-name'), controller: _guestName, decoration: const InputDecoration(labelText: "Guest's full name, as on their ID")),
                  TextField(key: const Key('guest-id'), controller: _guestId, keyboardType: TextInputType.number, onChanged: (_) => setState(() {}),
                      decoration: const InputDecoration(labelText: 'ID number or last 4 digits (optional)')),
                  const SizedBox(height: 4),
                  Text(idPrivacyLine(_guestId.text), style: TextStyle(color: EvtixColors.paperMuted, fontSize: 12)),
                  const SizedBox(height: 8),
                  GhostButton(key: const Key('save-guest'), label: 'Save guest', onPressed: _nameGuest),
                ],
                if (_note.isNotEmpty) ...[const SizedBox(height: 12), NoteText(_note)],
              ],
            ),
    );
  }
}
