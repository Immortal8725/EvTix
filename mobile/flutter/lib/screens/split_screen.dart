import 'package:flutter/material.dart';

import '../logic/money.dart';
import '../logic/safety.dart';
import '../logic/split.dart';
import '../scope.dart';

/// Split pay for one group: who has paid, and what happens after the deadline.
class SplitScreen extends StatefulWidget {
  const SplitScreen({super.key, required this.groupId});

  final String groupId;

  @override
  State<SplitScreen> createState() => _SplitScreenState();
}

class _SplitScreenState extends State<SplitScreen> {
  Map<String, dynamic>? _group;
  var _note = '';
  var _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    _load();
  }

  Future<void> _load() async {
    try {
      final g = await EvtixScope.of(context).api.split(widget.groupId);
      if (!mounted) return;
      setState(() => _group = g);
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    }
  }

  Future<void> _pay(String memberId) async {
    final scope = EvtixScope.of(context);
    try {
      final result = await scope.api.paySplitShare(widget.groupId, memberId);
      if (result.checkoutUrl != null) await scope.openUrl(Uri.parse(result.checkoutUrl!));
      if (!mounted) return;
      setState(() => _note = result.message.isEmpty ? 'Finish paying in the page that opened.' : result.message);
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    }
  }

  @override
  Widget build(BuildContext context) {
    final g = _group;
    final members = (g?['members'] as List?)?.whereType<Map>().toList() ?? const [];
    final phaseNote = splitPhaseNote('${g?['phase'] ?? g?['status'] ?? ''}');
    final per = g?['perPerson'];
    return Scaffold(
      appBar: AppBar(title: const Text('Split pay')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          if (g == null && _note.isEmpty) const Center(child: CircularProgressIndicator()),
          if (g != null) ...[
            Text('${(g['event'] as Map?)?['title'] ?? ''}', style: Theme.of(context).textTheme.headlineSmall),
            if (per is num) Text('${money(per, 'ZAR')} each, fee included'),
            if (phaseNote.isNotEmpty)
              Card(child: Padding(padding: const EdgeInsets.all(12), child: Text(phaseNote, key: const Key('split-phase')))),
            for (final m in members)
              ListTile(
                title: Text('${m['phone'] ?? ''}'),
                subtitle: Text(splitSeatLabel('${m['status'] ?? ''}')),
                trailing: m['canPay'] == true
                    ? FilledButton(onPressed: () => _pay('${m['id']}'), child: const Text('Pay share'))
                    : null,
              ),
          ],
          if (_note.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 12), child: Text(_note)),
        ],
      ),
    );
  }
}
