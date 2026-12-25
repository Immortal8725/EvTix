import 'package:flutter/material.dart';

import 'campus_portal_screen.dart';

import '../logic/safety.dart';
import '../routes.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';

const campusActivities = ['soccer', 'drama', 'singing', 'dance', 'debate', 'choir'];

class CampusScreen extends StatefulWidget {
  const CampusScreen({super.key});

  @override
  State<CampusScreen> createState() => _CampusScreenState();
}

class _CampusScreenState extends State<CampusScreen> {
  final _email = TextEditingController();
  final _code = TextEditingController();
  final _city = TextEditingController();
  var _picked = <String>[];
  var _whatsapp = false;
  var _cityNotices = false;
  var _sent = false;
  var _note = '';
  var _notices = <String>[];
  var _seeded = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_seeded) return;
    _seeded = true;
    final user = EvtixScope.of(context).session.user;
    if (user != null) {
      _city.text = user.city;
      _picked = user.affiliations.split(',').map((part) => part.trim()).where((part) => part.isNotEmpty).toList();
      _whatsapp = user.whatsappOptIn;
      _cityNotices = user.cityNotices;
    }
    _loadNotices();
  }

  @override
  void dispose() {
    _email.dispose();
    _code.dispose();
    _city.dispose();
    super.dispose();
  }

  Future<void> _loadNotices() async {
    if (!EvtixScope.of(context).session.signedIn) return;
    try {
      final notices = await EvtixScope.of(context).api.cityNotices();
      if (!mounted) return;
      setState(() => _notices = notices);
    } catch (_) {}
  }

  Future<void> _sendCode() async {
    try {
      final result = await EvtixScope.of(context).api.requestCampus(_email.text.trim());
      if (!mounted) return;
      setState(() {
        _sent = true;
        _note = result.message;
      });
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    }
  }

  Future<void> _verify() async {
    final scope = EvtixScope.of(context);
    try {
      final campus = await scope.api.verifyCampus(_code.text.trim());
      final me = await scope.api.me();
      await scope.session.refreshUser(me);
      if (!mounted) return;
      setState(() => _note = 'Verified for $campus. You stay an Explorer.');
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    }
  }

  Future<void> _resend() async {
    try {
      final message = await EvtixScope.of(context).api.resendCampus();
      if (!mounted) return;
      setState(() => _note = message);
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    }
  }

  Future<void> _save() async {
    final scope = EvtixScope.of(context);
    try {
      final me = await scope.api.updateProfile(
            city: _city.text.trim(),
            affiliations: _picked.join(','),
            whatsappOptIn: _whatsapp,
            cityNotices: _cityNotices,
          );
      await scope.session.refreshUser(me);
      if (!mounted) return;
      setState(() => _note = 'City and activities saved.');
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    }
  }

  Future<void> _digest() async {
    try {
      final message = await EvtixScope.of(context).api.sendDigest();
      if (!mounted) return;
      setState(() => _note = message);
    } catch (error) {
      if (!mounted) return;
      setState(() => _note = scrubCode(error.toString()));
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!EvtixScope.of(context).session.signedIn) {
      return ListView(
        padding: const EdgeInsets.all(20),
        children: [
          const Kicker('University'),
          const SizedBox(height: 8),
          const Display('Campus', size: 40),
          const SizedBox(height: 8),
          const Text('Sign in, then confirm a university email. A typed address is not enough.'),
          const SizedBox(height: 16),
          EvtixButton(label: 'Sign in', onPressed: () => Navigator.of(context).pushNamed(Routes.signIn)),
        ],
      );
    }
    return ListView(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
      children: [
        const SocietiesEntry(),
        const SizedBox(height: 16),
        const Kicker('University'),
        const SizedBox(height: 8),
        const Display('Campus', size: 40),
        const SizedBox(height: 8),
        const Text('You stay an Explorer. Campus events open after a code is sent to a university email. The code expires and is not shown here.'),
        const SizedBox(height: 14),
        TextField(
          controller: _email,
          keyboardType: TextInputType.emailAddress,
          style: TextStyle(color: EvtixColors.paper),
          decoration: const InputDecoration(labelText: 'University email', hintText: 'name@university.ac.za'),
        ),
        const SizedBox(height: 8),
        EvtixButton(label: 'Send code', onPressed: _sendCode),
        if (_sent) ...[
          const SizedBox(height: 12),
          TextField(
            controller: _code,
            keyboardType: TextInputType.number,
            style: TextStyle(color: EvtixColors.paper),
            decoration: const InputDecoration(labelText: 'Code from your inbox'),
          ),
          const SizedBox(height: 8),
          EvtixButton(label: 'Confirm code', onPressed: _verify),
          const SizedBox(height: 8),
          GhostButton(label: 'Resend if quarantined', onPressed: _resend),
        ],
        const SizedBox(height: 18),
        TextField(
          controller: _city,
          style: TextStyle(color: EvtixColors.paper),
          decoration: const InputDecoration(labelText: 'City'),
        ),
        const SizedBox(height: 10),
        const Text('Activities you are part of', style: TextStyle(fontWeight: FontWeight.w600)),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final activity in campusActivities)
              FilterChip(
                label: Text(activity),
                selected: _picked.contains(activity),
                selectedColor: EvtixColors.goldFill,
                checkmarkColor: EvtixColors.ink,
                labelStyle: TextStyle(color: _picked.contains(activity) ? EvtixColors.ink : EvtixColors.paper, fontWeight: FontWeight.w600),
                backgroundColor: Colors.transparent,
                side: BorderSide(color: EvtixColors.line),
                onSelected: (selected) {
                  setState(() {
                    if (selected) {
                      _picked = [..._picked, activity];
                    } else {
                      _picked = _picked.where((item) => item != activity).toList();
                    }
                  });
                },
              ),
          ],
        ),
        const SizedBox(height: 8),
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          value: _cityNotices,
          activeThumbColor: EvtixColors.ink,
          activeTrackColor: EvtixColors.goldFill,
          title: const Text('City notices'),
          subtitle: const Text('Tell me when an event is published or updated in this city. Off until you turn it on. It uses the city you typed, not your location.'),
          onChanged: (value) => setState(() => _cityNotices = value),
        ),
        SwitchListTile(
          contentPadding: EdgeInsets.zero,
          value: _whatsapp,
          activeThumbColor: EvtixColors.ink,
          activeTrackColor: EvtixColors.goldFill,
          title: const Text('WhatsApp'),
          subtitle: const Text('WhatsApp me a digest, a booking confirmation, or one notice about that event. Do not send every nearby event.'),
          onChanged: (value) => setState(() => _whatsapp = value),
        ),
        EvtixButton(label: 'Save', onPressed: _save),
        const SizedBox(height: 8),
        GhostButton(label: 'Send one digest', onPressed: _digest),
        if (_notices.isNotEmpty) ...[
          const SizedBox(height: 16),
          const Display('City notices', size: 26),
          for (final notice in _notices) Padding(padding: const EdgeInsets.only(top: 8), child: Text(notice)),
        ],
        if (_note.isNotEmpty) ...[const SizedBox(height: 12), NoteText(_note)],
      ],
    );
  }
}
