import 'package:flutter/material.dart';

import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';
import 'legal_draft.dart';

/// POPIA "delete my account and data". The person asks; a super admin processes it on the web portal.
class DeleteDataScreen extends StatefulWidget {
  const DeleteDataScreen({super.key});

  static const path = '/api/v1/users/me/deletion-request';

  @override
  State<DeleteDataScreen> createState() => _DeleteDataScreenState();
}

const _statusLabel = {
  'pending': 'With our team',
  'processed': 'Deleted',
  'rejected': 'Not deleted',
  'withdrawn': 'Withdrawn',
};

class _DeleteDataScreenState extends State<DeleteDataScreen> {
  Map<String, dynamic>? _data;
  String _error = '';
  bool _sure = false;
  bool _busy = false;
  final _reason = TextEditingController();

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_data == null && _error.isEmpty) _run('GET');
  }

  @override
  void dispose() {
    _reason.dispose();
    super.dispose();
  }

  Future<void> _run(String method) async {
    setState(() => _busy = true);
    try {
      final d = await EvtixScope.of(context).api.staffCall(method, DeleteDataScreen.path,
          body: method == 'POST' ? {'reason': _reason.text.trim()} : null);
      if (!mounted) return;
      setState(() {
        _data = d;
        _error = '';
      });
    } catch (e) {
      if (mounted) setState(() => _error = '$e'.replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final req = _data?['request'] as Map?;
    final status = req?['status'] as String?;
    final blockers = [for (final b in (_data?['blockers'] as List? ?? const [])) '$b'];
    final open = status == 'pending';
    return Scaffold(
      appBar: AppBar(title: const Text('Delete my data')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          const Kicker('POPIA'),
          const SizedBox(height: 8),
          const Display('Delete my account and data', size: 30),
          const SizedBox(height: 12),
          const LegalDraftNotice(),
          const SizedBox(height: 12),
          const Text('We remove your name, number, email, ID number, passcode and profile. Orders and payments are kept for tax law, but they no longer name you. Your account is closed for good.'),
          if (_error.isNotEmpty) ...[
            const SizedBox(height: 12),
            Text(_error, style: TextStyle(color: EvtixColors.error)),
          ],
          if (req != null) ...[
            const SizedBox(height: 16),
            Container(
              key: const Key('deletion-status'),
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(color: EvtixColors.card, borderRadius: BorderRadius.circular(14), border: Border.all(color: EvtixColors.line)),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('Your request: ${_statusLabel[status] ?? status}', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 17)),
                if ((req['note'] ?? '').toString().isNotEmpty) ...[
                  const SizedBox(height: 6),
                  Text('Note from our team: ${req['note']}'),
                ],
                if (open) ...[
                  const SizedBox(height: 10),
                  GhostButton(key: const Key('withdraw-deletion'), label: 'Withdraw my request', onPressed: _busy ? null : () => _run('DELETE')),
                ],
              ]),
            ),
          ],
          if (blockers.isNotEmpty) ...[
            const SizedBox(height: 16),
            const Display('Before we can delete', size: 20),
            const SizedBox(height: 6),
            for (final b in blockers) Padding(padding: const EdgeInsets.only(bottom: 4), child: Text('• $b')),
            Text('You can still send the request; we finish it once these are settled.', style: TextStyle(color: EvtixColors.paperMuted)),
          ],
          if (_data != null && !open && status != 'processed') ...[
            const SizedBox(height: 16),
            TextField(
              key: const Key('deletion-reason'),
              controller: _reason,
              maxLength: 500,
              maxLines: 3,
              decoration: const InputDecoration(labelText: 'Why are you leaving? (optional)'),
            ),
            CheckboxListTile(
              key: const Key('deletion-sure'),
              contentPadding: EdgeInsets.zero,
              value: _sure,
              onChanged: (v) => setState(() => _sure = v ?? false),
              title: const Text('I understand my account will be closed for good.'),
            ),
            EvtixButton(
              key: const Key('request-deletion'),
              label: 'Request deletion',
              ember: true,
              busy: _busy,
              onPressed: _sure && !_busy ? () => _run('POST') : null,
            ),
          ],
        ],
      ),
    );
  }
}
