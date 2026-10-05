import 'package:flutter/material.dart';

import '../api/models.dart';
import '../logic/money.dart';
import '../logic/safety.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';

class StokvelsScreen extends StatefulWidget {
  const StokvelsScreen({super.key});

  @override
  State<StokvelsScreen> createState() => _StokvelsScreenState();
}

class _StokvelsScreenState extends State<StokvelsScreen> {
  List<StokvelPool> _pools = [];
  final _amounts = <String, TextEditingController>{};
  var _note = '';
  var _loading = true;
  var _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    _load();
  }

  @override
  void dispose() {
    for (final controller in _amounts.values) {
      controller.dispose();
    }
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final pools = await EvtixScope.of(context).api.stokvels();
      if (!mounted) return;
      setState(() {
        _pools = pools;
        _loading = false;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() {
        _note = scrubCode(error.toString());
        _loading = false;
      });
    }
  }

  Future<void> _contribute(StokvelPool pool) async {
    final raw = _amounts[pool.id]?.text.trim() ?? '';
    final amount = num.tryParse(raw);
    if (amount == null || amount <= 0) {
      setState(() => _note = 'Enter an amount first.');
      return;
    }
    try {
      final updated = await EvtixScope.of(context).api.contribute(pool.id, amount);
      if (!mounted) return;
      setState(() {
        _pools = [for (final item in _pools) if (item.id == pool.id) updated else item];
        _note = 'Recorded in ${updated.name}. This does not mark a ticket order paid.';
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Stokvels')),
      body: _loading
          ? const Center(child: CircularProgressIndicator(color: EvtixColors.gold))
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                const Text('A stokvel records money the group has pooled. It does not pay the ticket order and it does not list anyone’s phone number.'),
                const SizedBox(height: 12),
                if (_note.isNotEmpty) ...[NoteText(_note), const SizedBox(height: 12)],
                if (_pools.isEmpty) const Text('No open stokvels.'),
                for (final pool in _pools) ...[
                  EvtixCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Display(pool.name, size: 24),
                        Text(pool.eventTitle),
                        Text('${money(pool.pooled, 'ZAR')} of ${money(pool.target, 'ZAR')} · ${pool.status}'),
                        const SizedBox(height: 8),
                        TextField(
                          controller: _amounts.putIfAbsent(pool.id, TextEditingController.new),
                          keyboardType: const TextInputType.numberWithOptions(decimal: true),
                          style: const TextStyle(color: EvtixColors.paper),
                          decoration: const InputDecoration(labelText: 'Amount'),
                        ),
                        const SizedBox(height: 8),
                        EvtixButton(label: 'Record contribution', onPressed: () => _contribute(pool)),
                      ],
                    ),
                  ),
                  const SizedBox(height: 10),
                ],
              ],
            ),
    );
  }
}
