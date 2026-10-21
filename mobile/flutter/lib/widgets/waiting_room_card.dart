import 'dart:async';

import 'package:flutter/material.dart';

import '../logic/waiting_room.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';

/// Shows the big on-sale waiting room: join button, live place in line and estimated wait.
class WaitingRoomCard extends StatefulWidget {
  const WaitingRoomCard({super.key, required this.eventId, this.onAdmitted});

  final String eventId;
  final VoidCallback? onAdmitted;

  @override
  State<WaitingRoomCard> createState() => _WaitingRoomCardState();
}

class _WaitingRoomCardState extends State<WaitingRoomCard> {
  QueueStatus? _q;
  Timer? _timer;
  String _note = '';

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_timer == null) {
      _load();
      _timer = Timer.periodic(const Duration(seconds: 5), (_) => _load());
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final q = await EvtixScope.of(context).api.queueStatus(widget.eventId);
      if (!mounted) return;
      final wasIn = _q?.admitted ?? false;
      setState(() => _q = q);
      if (q.admitted && !wasIn) widget.onAdmitted?.call();
    } catch (_) {}
  }

  Future<void> _join() async {
    try {
      final q = await EvtixScope.of(context).api.joinQueue(widget.eventId);
      if (mounted) setState(() => _q = q);
    } catch (e) {
      if (mounted) setState(() => _note = e.toString().replaceFirst('Exception: ', ''));
    }
  }

  @override
  Widget build(BuildContext context) {
    final q = _q;
    if (q == null || !q.show) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Semantics(
        liveRegion: true,
        child: EvtixCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(q.bigOnsale ? 'WAITING ROOM' : 'DROP QUEUE', style: TextStyle(color: EvtixColors.gold, letterSpacing: 2, fontSize: 12)),
              const SizedBox(height: 6),
              if (!q.enabled)
                const Text('The waiting room opens shortly before the release. Join then; everyone who joins early gets a random, fair place.')
              else if (q.admitted)
                const Text("It's your turn. Choose your tickets now; your place is held for a few minutes.",
                    key: Key('queue-admitted'), style: TextStyle(fontWeight: FontWeight.w700))
              else if (q.joined) ...[
                Display('#${groupThousands(q.position)}', size: 34),
                Text(waitText(q), key: const Key('queue-wait')),
              ] else ...[
                if (q.waiting > 0) Text('${groupThousands(q.waiting)} people waiting'),
                const SizedBox(height: 8),
                FilledButton(key: const Key('queue-join'), onPressed: _join, child: const Text('Join the waiting room')),
              ],
              if (_note.isNotEmpty) Text(_note, style: TextStyle(color: EvtixColors.paperMuted)),
            ],
          ),
        ),
      ),
    );
  }
}
