import 'package:flutter/material.dart';

import '../api/models.dart';
import '../logic/money.dart';
import '../routes.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';

class TicketsScreen extends StatefulWidget {
  const TicketsScreen({super.key, this.preview});

  final List<Ticket>? preview;

  @override
  State<TicketsScreen> createState() => _TicketsScreenState();
}

class _TicketsScreenState extends State<TicketsScreen> {
  List<Ticket> _tickets = [];
  var _loading = true;
  var _error = '';
  var _started = false;

  @override
  void initState() {
    super.initState();
    if (widget.preview != null) {
      _tickets = widget.preview!;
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

  Future<void> _load() async {
    final session = EvtixScope.of(context).session;
    if (!session.signedIn) {
      if (mounted) setState(() => _loading = false);
      return;
    }
    try {
      final tickets = await EvtixScope.of(context).api.myTickets();
      if (!mounted) return;
      setState(() {
        _tickets = tickets;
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

  @override
  Widget build(BuildContext context) {
    final session = EvtixScope.of(context).session;
    if (!session.signedIn && widget.preview == null) {
      return _SignedOut(message: 'Sign in to see tickets on this phone.');
    }
    if (_loading) return Center(child: CircularProgressIndicator(color: EvtixColors.gold));
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        const Display('My tickets', size: 34),
        const SizedBox(height: 8),
        if (_error.isNotEmpty) NoteText(_error),
        if (_tickets.isEmpty) const Text('No tickets yet. Buy one, or claim a free one.'),
        for (final ticket in _tickets) ...[
          EvtixCard(
            onTap: () => Navigator.of(context).pushNamed(Routes.ticket, arguments: ticket.id),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                EventBanner(ticket.bannerImageUrl, height: 110, title: ticket.eventTitle),
                MossBadge(ticket.status),
                const SizedBox(height: 6),
                Display(ticket.eventTitle, size: 24),
                Text('${ticket.ticketType}${ticket.seated ? ' · ${ticket.seatLabel}' : ''} · ${whenLabel(ticket.startDateTime)} · ${ticket.venueName}'),
                Text(ticket.bookingReference, style: TextStyle(color: EvtixColors.gold)),
              ],
            ),
          ),
          const SizedBox(height: 10),
        ],
      ],
    );
  }
}

class _SignedOut extends StatelessWidget {
  const _SignedOut({required this.message});
  final String message;

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        const Display('Sign in', size: 34),
        const SizedBox(height: 8),
        Text(message),
        const SizedBox(height: 16),
        EvtixButton(label: 'Sign in', onPressed: () => Navigator.of(context).pushNamed(Routes.signIn)),
      ],
    );
  }
}
