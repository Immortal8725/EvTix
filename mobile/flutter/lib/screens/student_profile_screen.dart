import 'package:flutter/material.dart';

import '../api/attendance_models.dart';
import '../logic/safety.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';

/// Save-once student details for Students-only events: institution, student number, university email
/// (verified by a code) and POPIA consent. Pops with `true` once the profile meets the server rule.
class StudentProfileScreen extends StatefulWidget {
  const StudentProfileScreen({super.key});

  @override
  State<StudentProfileScreen> createState() => _StudentProfileScreenState();
}

class _StudentProfileScreenState extends State<StudentProfileScreen> {
  StudentProfile? _p;
  final _number = TextEditingController();
  final _email = TextEditingController();
  final _code = TextEditingController();
  String? _institution;
  var _consent = false;
  var _busy = false;
  var _codeSent = false;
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
      final p = await EvtixScope.of(context).api.studentProfile();
      if (!mounted) return;
      setState(() {
        _p = p;
        _number.text = p.studentNumber;
        _email.text = p.uniEmail;
        _institution = p.institution.isEmpty ? null : p.institution;
        _consent = p.saved;
      });
    } catch (e) {
      if (mounted) setState(() => _note = scrubCode(e.toString()));
    }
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

  Future<void> _save() async {
    if (_institution == null || !_consent) {
      setState(() => _note = _institution == null ? 'Choose your university or college' : 'Please tick the consent box');
      return;
    }
    await _run(() async {
        final api = EvtixScope.of(context).api;
        final p = await api.saveStudentProfile(
            institution: _institution!, studentNumber: _number.text, uniEmail: _email.text, consent: _consent);
        if (!mounted) return;
        setState(() => _p = p);
        if (!p.emailVerified && _email.text.trim().isNotEmpty) {
          final sent = await api.requestCampus(_email.text.trim());
          if (!mounted) return;
          setState(() {
            _codeSent = true;
            _note = sent.message;
          });
        } else if (p.readyForStudentsOnly) {
          Navigator.of(context).pop(true);
        }
      });
  }

  Future<void> _verify() => _run(() async {
        final api = EvtixScope.of(context).api;
        await api.verifyCampus(_code.text.trim());
        final p = await api.studentProfile();
        if (!mounted) return;
        setState(() => _p = p);
        if (p.readyForStudentsOnly) Navigator.of(context).pop(true);
      });

  Future<void> _remove() => _run(() async {
        await EvtixScope.of(context).api.deleteStudentProfile();
        if (!mounted) return;
        setState(() {
          _p = const StudentProfile();
          _number.clear();
          _email.clear();
          _consent = false;
          _note = 'Student details removed';
        });
      });

  @override
  Widget build(BuildContext context) {
    final p = _p;
    final options = (p?.institutions.isNotEmpty ?? false) ? p!.institutions : const ['UP', 'TUT', 'Wits', 'UJ', 'UCT', 'UKZN', 'MUT', 'DUT'];
    return Scaffold(
      appBar: AppBar(title: const Text('My student details')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          const Display('Save once, tap in every time', size: 26),
          const SizedBox(height: 8),
          Text('Students-only events need these details once. Everyone events never ask for them.',
              style: TextStyle(color: EvtixColors.paperMuted)),
          const SizedBox(height: 16),
          if (p?.readyForStudentsOnly ?? false)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: Text('Verified ✔ ${p!.institution} · ${p.studentNumber}',
                  key: const Key('student-verified'), style: TextStyle(color: EvtixColors.success, fontWeight: FontWeight.w700)),
            ),
          DropdownButtonFormField<String>(
            key: const Key('student-institution'),
            initialValue: options.contains(_institution) ? _institution : null,
            items: [for (final o in options) DropdownMenuItem(value: o, child: Text(o))],
            onChanged: (v) => setState(() => _institution = v),
            decoration: const InputDecoration(labelText: 'University or college'),
          ),
          const SizedBox(height: 10),
          TextField(
            key: const Key('student-number'),
            controller: _number,
            decoration: const InputDecoration(labelText: 'Student number'),
          ),
          const SizedBox(height: 10),
          TextField(
            key: const Key('student-email'),
            controller: _email,
            keyboardType: TextInputType.emailAddress,
            decoration: const InputDecoration(labelText: 'University email'),
          ),
          const SizedBox(height: 10),
          CheckboxListTile(
            key: const Key('student-consent'),
            value: _consent,
            contentPadding: EdgeInsets.zero,
            onChanged: (v) => setState(() => _consent = v ?? false),
            title: const Text(
                'I agree that the organiser of a Students-only event I join can see my name, student number and institution on the register (POPIA).'),
          ),
          if (_note.isNotEmpty) ...[NoteText(_note), const SizedBox(height: 8)],
          EvtixButton(key: const Key('student-save'), label: 'Save my details', busy: _busy, onPressed: _save),
          if (_codeSent || (p != null && p.saved && !p.emailVerified)) ...[
            const SizedBox(height: 16),
            const Kicker('Verify your university email'),
            const SizedBox(height: 8),
            TextField(
              key: const Key('student-code'),
              controller: _code,
              keyboardType: TextInputType.number,
              decoration: const InputDecoration(labelText: 'Code from your university inbox'),
            ),
            const SizedBox(height: 8),
            EvtixButton(key: const Key('student-verify'), label: 'Verify', busy: _busy, onPressed: _verify),
            TextButton(
              onPressed: _busy ? null : () => _run(() async {
                final m = await EvtixScope.of(context).api.requestCampus(_email.text.trim());
                if (mounted) setState(() { _codeSent = true; _note = m.message; });
              }),
              child: Text('Send the code again', style: TextStyle(color: EvtixColors.gold)),
            ),
          ],
          if (p?.saved ?? false) ...[
            const SizedBox(height: 16),
            GhostButton(label: 'Remove my student details', onPressed: _busy ? null : _remove),
          ],
        ],
      ),
    );
  }
}
