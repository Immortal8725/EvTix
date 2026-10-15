import 'package:flutter/material.dart';

import '../../logic/money.dart';
import '../../logic/payouts.dart';
import '../../logic/safety.dart';
import '../../logic/staff_mode.dart';
import '../../scope.dart';
import '../../theme/brand.dart';
import '../../theme/controls.dart';
import 'staff_kit.dart';

/// Organiser payouts: totals, bank account (captured here, checked by a super admin) and history.
class OrganiserPayouts extends StatelessWidget {
  const OrganiserPayouts({super.key, this.preview});

  final Map<String, dynamic>? preview;

  @override
  Widget build(BuildContext context) {
    return StaffLoader(
      path: '/api/v1/organizer/payouts/summary',
      initial: preview,
      builder: (context, d, reload) {
        final t = PayoutTotals(rowsOf(d, 'totals'));
        final bank = d['bank'] is Map
            ? Map<String, dynamic>.from(d['bank'] as Map)
            : <String, dynamic>{};
        final status = '${bank['status'] ?? 'missing'}';
        final banks =
            (d['banks'] as List?)?.map((e) => '$e').toList() ??
            const <String>[];
        final rows = rowsOf(d, 'payouts');
        return staffList([
          Row(
            children: [
              StatTile('Paid to you', rand(t.paid)),
              StatTile('On the way', rand(t.onTheWay)),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              StatTile('Scheduled', rand(t.scheduled)),
              StatTile('On hold', rand(t.held), color: EvtixColors.ember),
            ],
          ),
          const SizedBox(height: 16),
          const Kicker('Bank account'),
          const SizedBox(height: 8),
          EvtixCard(
            key: const Key('bank-card'),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  status.replaceAll('_', ' ').toUpperCase(),
                  style: TextStyle(
                    fontWeight: FontWeight.w800,
                    color: status == 'verified'
                        ? EvtixColors.gold
                        : EvtixColors.ember,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  status == 'rejected' && bank['note'] != null
                      ? '${bankStatusNotes['rejected']} Reason: ${bank['note']}'
                      : bankStatusNotes[status] ?? '',
                ),
                if (bank['account'] != null) ...[
                  const SizedBox(height: 8),
                  Text(
                    '${bank['holder']} · ${bank['bankName']} · ${bank['accountType']} ${bank['account']}',
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                ],
                const SizedBox(height: 10),
                EvtixButton(
                  key: const Key('edit-bank'),
                  label: bank['account'] == null
                      ? 'Add bank details'
                      : 'Change bank details',
                  onPressed: () async {
                    final saved = await showModalBottomSheet<bool>(
                      context: context,
                      isScrollControlled: true,
                      backgroundColor: EvtixColors.card,
                      builder: (_) => BankForm(banks: banks),
                    );
                    if (saved == true) await reload();
                  },
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          const Kicker('History'),
          const SizedBox(height: 8),
          if (rows.isEmpty)
            emptyNote(
              'No payouts yet. They appear here after your first paid ticket sale.',
            ),
          for (final p in rows)
            StaffRow(
              title:
                  '${rand(p['amount'])} · ${p['eventTitle'] ?? 'Event'}${p['kind'] == 'reserve' ? ' (reserve)' : ''}',
              subtitle: '${p['status']}' == 'paid'
                  ? 'Paid ${whenLabel(p['paidAt']?.toString())}${p['bankReference'] != null ? ' · ref ${p['bankReference']}' : ''}'
                  : 'Due ${whenLabel(p['scheduledFor']?.toString())}${p['holdReason'] != null ? ' · ${p['holdReason']}' : ''}',
              trailing: Text(
                payoutStatusLabels['${p['status']}'] ?? '${p['status']}',
                style: TextStyle(
                  color: EvtixColors.gold,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
        ]);
      },
    );
  }
}

class BankForm extends StatefulWidget {
  const BankForm({super.key, required this.banks});

  final List<String> banks;

  @override
  State<BankForm> createState() => _BankFormState();
}

class _BankFormState extends State<BankForm> {
  String _bank = '';
  String _type = 'cheque';
  final _acc = TextEditingController();
  final _holder = TextEditingController();
  final _branch = TextEditingController();
  String _note = '';
  bool _busy = false;

  Future<void> _save() async {
    final problem = bankFormProblem(
      bank: _bank,
      account: _acc.text,
      holder: _holder.text,
      branch: _branch.text,
    );
    if (problem != null) return setState(() => _note = problem);
    setState(() => _busy = true);
    try {
      await EvtixScope.of(context).api.staffCall(
        'PUT',
        '/api/v1/organizer/bank',
        body: {
          'bankName': _bank,
          'accountNumber': _acc.text,
          'accountType': _type,
          'accountHolder': _holder.text,
          'branchCode': _branch.text,
        },
      );
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      setState(() {
        _note = scrubCode(e.toString());
        _busy = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: EdgeInsets.fromLTRB(
        20,
        20,
        20,
        20 + MediaQuery.of(context).viewInsets.bottom,
      ),
      child: SingleChildScrollView(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              'Bank details',
              style: Theme.of(context).textTheme.headlineSmall,
            ),
            const SizedBox(height: 12),
            DropdownButtonFormField<String>(
              initialValue: _bank.isEmpty ? null : _bank,
              decoration: const InputDecoration(labelText: 'Bank'),
              items: [
                for (final b in widget.banks)
                  DropdownMenuItem(value: b, child: Text(bankTitle(b))),
              ],
              onChanged: (v) => setState(() => _bank = v ?? ''),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: _holder,
              decoration: const InputDecoration(
                labelText: 'Account holder (as the bank has it)',
              ),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: _acc,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'Account number'),
            ),
            const SizedBox(height: 10),
            DropdownButtonFormField<String>(
              initialValue: _type,
              decoration: const InputDecoration(labelText: 'Account type'),
              items: const [
                DropdownMenuItem(
                  value: 'cheque',
                  child: Text('Cheque / current'),
                ),
                DropdownMenuItem(value: 'savings', child: Text('Savings')),
                DropdownMenuItem(
                  value: 'transmission',
                  child: Text('Transmission'),
                ),
              ],
              onChanged: (v) => setState(() => _type = v ?? 'cheque'),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: _branch,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(
                labelText: 'Branch code (blank for the universal code)',
              ),
            ),
            const SizedBox(height: 8),
            Text(
              'Stored encrypted. We only ever show the last four digits.',
              style: TextStyle(color: EvtixColors.paperMuted, fontSize: 12),
            ),
            if (_note.isNotEmpty) ...[
              const SizedBox(height: 8),
              NoteText(_note),
            ],
            const SizedBox(height: 14),
            EvtixButton(
              key: const Key('save-bank'),
              label: _busy ? 'Saving…' : 'Save bank details',
              onPressed: _busy ? null : _save,
            ),
          ],
        ),
      ),
    );
  }
}
