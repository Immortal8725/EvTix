import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../api/attendance_models.dart';
import '../logic/attendance.dart';
import '../logic/safety.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';

/// Lost-phone entry: save an SA ID (Luhn-checked) or passport with consent and get a private backup code.
/// At the gate, crew check the ID card, type the number and ask for the code. The code is shown once.
class LostPhoneScreen extends StatefulWidget {
  const LostPhoneScreen({super.key});

  @override
  State<LostPhoneScreen> createState() => _LostPhoneScreenState();
}

class _LostPhoneScreenState extends State<LostPhoneScreen> {
  IdEntryStatus? _s;
  final _number = TextEditingController();
  var _kind = 'sa_id';
  var _consent = false;
  var _busy = false;
  var _note = '';
  String? _shownCode;
  var _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    _run(() async {
      final s = await EvtixScope.of(context).api.idEntry();
      if (mounted) setState(() => _s = s);
    });
  }

  Future<void> _run(Future<void> Function() job) async {
    setState(() {
      _busy = true;
      _note = '';
    });
    try {
      await job();
    } catch (e) {
      if (mounted) setState(() => _note = scrubCode(e.toString()));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _take(IdEntryStatus s) => setState(() {
        _s = s;
        if (s.backupCode != null) _shownCode = s.backupCode;
      });

  Future<void> _save() async {
    final n = _number.text;
    final ok = _kind == 'sa_id' ? validSaId(n) : validPassport(n);
    if (!ok) {
      setState(() => _note = _kind == 'sa_id' ? "That isn't a valid SA ID number. Check the 13 digits." : 'Type the passport number as printed');
      return;
    }
    if (!_consent) {
      setState(() => _note = 'Please tick the consent box');
      return;
    }
    await _run(() async {
      final s = await EvtixScope.of(context).api.saveIdEntry(kind: _kind, number: n, consent: true);
      if (!mounted) return;
      _number.clear();
      _take(s);
    });
  }

  Future<void> _regenerate() async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('New backup code?'),
        content: const Text('Your old code stops working straight away.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Cancel')),
          TextButton(onPressed: () => Navigator.pop(c, true), child: const Text('Make a new code')),
        ],
      ),
    );
    if (yes != true || !mounted) return;
    await _run(() async => _take(await EvtixScope.of(context).api.newBackupCode()));
  }

  Future<void> _remove() => _run(() async {
        final s = await EvtixScope.of(context).api.removeIdEntry();
        if (!mounted) return;
        _shownCode = null;
        _take(s);
        setState(() => _note = 'ID entry removed');
      });

  @override
  Widget build(BuildContext context) {
    final s = _s;
    return Scaffold(
      appBar: AppBar(title: const Text('Lost phone entry')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          const Display('No phone? Still get in.', size: 26),
          const SizedBox(height: 8),
          Text('Show your ID card at the gate and say your private backup code. Azantix keeps only a one-way fingerprint of the number and its last 4 digits.',
              style: TextStyle(color: EvtixColors.paperMuted)),
          const SizedBox(height: 16),
          if (_shownCode != null)
            EvtixCard(
              child: Column(
                key: const Key('backup-code-card'),
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Kicker('Your backup code, shown once'),
                  const SizedBox(height: 6),
                  SelectableText(_shownCode!,
                      key: const Key('backup-code'),
                      style: TextStyle(fontFeatures: const [FontFeature.tabularFigures()], fontSize: 30, letterSpacing: 4, color: EvtixColors.gold, fontWeight: FontWeight.w700)),
                  const SizedBox(height: 6),
                  const Text('Write it down or memorise it. Never share it in chats. We can\'t show it again.'),
                  TextButton(
                    onPressed: () => Clipboard.setData(ClipboardData(text: _shownCode!)),
                    child: Text('Copy', style: TextStyle(color: EvtixColors.gold)),
                  ),
                ],
              ),
            ),
          if (s != null && s.idSaved) ...[
            const SizedBox(height: 12),
            Text('${s.idKind == 'passport' ? 'Passport' : 'SA ID'} ending in ${s.idLast4}',
                key: const Key('id-saved'), style: const TextStyle(fontWeight: FontWeight.w700)),
            Text(s.hasBackupCode ? 'Backup code set' : 'No backup code yet', style: TextStyle(color: EvtixColors.paperMuted)),
            const SizedBox(height: 12),
            EvtixButton(key: const Key('backup-regenerate'), label: 'Make a new backup code', busy: _busy, onPressed: _regenerate),
            const SizedBox(height: 8),
            GhostButton(label: 'Remove ID entry', onPressed: _busy ? null : _remove),
          ] else ...[
            SegmentedButton<String>(
              segments: const [
                ButtonSegment(value: 'sa_id', label: Text('SA ID')),
                ButtonSegment(value: 'passport', label: Text('Passport')),
              ],
              selected: {_kind},
              onSelectionChanged: (v) => setState(() => _kind = v.first),
            ),
            const SizedBox(height: 10),
            TextField(
              key: const Key('id-number'),
              controller: _number,
              keyboardType: _kind == 'sa_id' ? TextInputType.number : TextInputType.text,
              decoration: InputDecoration(labelText: _kind == 'sa_id' ? 'SA ID number (13 digits)' : 'Passport number'),
            ),
            CheckboxListTile(
              key: const Key('id-consent'),
              value: _consent,
              contentPadding: EdgeInsets.zero,
              onChanged: (v) => setState(() => _consent = v ?? false),
              title: Text(s?.consentText.isNotEmpty == true
                  ? s!.consentText
                  : 'I agree that Azantix keeps a one-way fingerprint of my ID or passport number so crew can let me in without my phone.'),
            ),
            EvtixButton(key: const Key('id-save'), label: 'Save and get my backup code', busy: _busy, onPressed: _save),
          ],
          if (_note.isNotEmpty) ...[const SizedBox(height: 10), NoteText(_note)],
        ],
      ),
    );
  }
}
