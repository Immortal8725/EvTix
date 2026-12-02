import 'package:flutter/material.dart';

import '../location/area_watch.dart';
import '../logic/nearby_alerts.dart';
import '../routes.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';

/// Account > Nearby alerts. Off by default; switching on explains what we keep and asks for location once.
class NearbyAlertsScreen extends StatefulWidget {
  const NearbyAlertsScreen({super.key});

  @override
  State<NearbyAlertsScreen> createState() => _NearbyAlertsScreenState();
}

class _NearbyAlertsScreenState extends State<NearbyAlertsScreen> {
  NearbySettings? _s;
  List<Digest> _inbox = const [];
  bool _busy = false;
  String _error = '';

  NearbyAlertsApi get _api => NearbyAlertsApi(EvtixScope.of(context).api.staffCall);

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_s == null && _error.isEmpty && EvtixScope.of(context).session.signedIn) _load();
  }

  Future<void> _load() async {
    try {
      final s = await _api.settings();
      final inbox = await _api.digests();
      if (!mounted) return;
      setState(() {
        _s = s;
        _inbox = inbox;
      });
    } catch (e) {
      if (mounted) setState(() => _error = 'Could not load nearby alerts. Try again.');
    }
  }

  void _say(String m) {
    if (m.isEmpty || !mounted) return;
    ScaffoldMessenger.maybeOf(context)?.showSnackBar(SnackBar(content: Text(m)));
  }

  Future<void> _save(NearbySettings next) async {
    final wasOn = _s?.enabled ?? false;
    final scope = EvtixScope.of(context);
    setState(() => _busy = true);
    try {
      final saved = await _api.save(next);
      await AreaWatcher.instance?.setEnabled(saved.enabled);
      if (saved.enabled && !wasOn) {
        // Asked here only, after the person switched it on.
        final fix = await scope.readLocation();
        if (fix == null) {
          _say("Location wasn't shared. Allow it in Settings when you're ready.");
        } else {
          final r = await _api.report(fix.lat, fix.lng);
          _say(r.message);
        }
      } else if (!saved.enabled && wasOn) {
        _say('Nearby alerts are off. Your area was deleted.');
      }
      await _load();
    } catch (e) {
      _say('$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _delete() async {
    setState(() => _busy = true);
    try {
      await _api.deleteAll();
      await AreaWatcher.instance?.setEnabled(false);
      _say('Deleted. We hold no area or nearby-alert history for you now.');
      await _load();
    } catch (e) {
      _say('$e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final signedIn = EvtixScope.of(context).session.signedIn;
    return Scaffold(
      appBar: AppBar(title: const Text('Nearby alerts')),
      body: !signedIn
          ? Center(
              child: FilledButton(onPressed: () => Navigator.of(context).pushNamed(Routes.signIn), child: const Text('Sign in')),
            )
          : _s == null
              ? Center(child: _error.isEmpty ? const CircularProgressIndicator() : Text(_error))
              : _body(_s!),
    );
  }

  Widget _chip(String label, bool on, VoidCallback? tap, {Key? key}) => ChoiceChip(
        key: key,
        label: Text(label, style: TextStyle(color: on ? EvtixColors.gold : EvtixColors.paper, fontWeight: on ? FontWeight.w600 : FontWeight.w400)),
        selected: on,
        checkmarkColor: EvtixColors.gold,
        onSelected: tap == null ? null : (_) => tap(),
        selectedColor: EvtixColors.gold.withValues(alpha: 0.25),
        side: BorderSide(color: on ? EvtixColors.gold : EvtixColors.line),
      );

  Widget _body(NearbySettings s) {
    final muted = TextStyle(color: EvtixColors.paperMuted);
    return ListView(
      key: const Key('nearby-alerts-list'),
      padding: const EdgeInsets.all(20),
      children: [
        const Kicker('Messages'),
        const SizedBox(height: 6),
        const Display('Nearby alerts', size: 32),
        const SizedBox(height: 8),
        Text('When you travel to a new town, get one message about upcoming events there from organisers, artists, venues and '
            'societies you follow, and categories you like.'),
        const SizedBox(height: 16),
        EvtixCard(
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              const Expanded(child: Text("Tell me when I'm somewhere new", style: TextStyle(fontWeight: FontWeight.w600, fontSize: 16))),
              Switch(
                key: const Key('nearby-toggle'),
                value: s.enabled,
                activeThumbColor: EvtixColors.ink,
                activeTrackColor: EvtixColors.goldFill,
                onChanged: _busy ? null : (v) => _save(s.copyWith(enabled: v)),
              ),
            ]),
            const SizedBox(height: 8),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(borderRadius: BorderRadius.circular(14), border: Border.all(color: EvtixColors.line)),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                const Text('What we keep (POPIA)', style: TextStyle(fontWeight: FontWeight.w600)),
                const SizedBox(height: 4),
                Text(s.consentText, key: const Key('nearby-consent'), style: muted),
                const SizedBox(height: 6),
                Text('• Off unless you switch it on. Your phone asks before sharing location.\n'
                    '• Your phone rounds your position to a 5 km square before it is sent.\n'
                    '• Checked when you open the app, not in the background.\n'
                    '• Only for event alerts. Never sold, never shown to organisers.', style: muted),
              ]),
            ),
            if (s.areaLabel.isNotEmpty) ...[
              const SizedBox(height: 10),
              Text('Your area: near ${s.areaLabel}', key: const Key('nearby-area')),
            ],
          ]),
        ),
        const SizedBox(height: 16),
        const Kicker('How far'),
        const SizedBox(height: 8),
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (final km in radiusChoices)
            _chip('$km km', s.radiusKm == km, s.enabled && !_busy ? () => _save(s.copyWith(radiusKm: km)) : null),
        ]),
        const SizedBox(height: 16),
        const Kicker('Also tell me about'),
        const SizedBox(height: 8),
        Wrap(spacing: 8, runSpacing: 8, children: [
          for (final (id, label) in categoryChoices)
            _chip(label, s.categories.contains(id), s.enabled && !_busy
                ? () => _save(s.copyWith(categories: s.categories.contains(id) ? (s.categories.where((c) => c != id).toList()) : [...s.categories, id]))
                : null, key: Key('nearby-cat-$id')),
        ]),
        const SizedBox(height: 8),
        Text('At most one message per new area and ${s.perDay} a day, never the same event twice.'
            '${s.pushReady ? ' Also sent as a push.' : ' Messages land in your Azantix inbox below.'}', style: muted.copyWith(fontSize: 12)),
        const SizedBox(height: 16),
        GhostButton(key: const Key('nearby-delete'), label: 'Delete my area and alert history', onPressed: _busy ? null : _delete),
        const SizedBox(height: 20),
        if (_inbox.isNotEmpty) ...[
          const Kicker('Your nearby messages'),
          const SizedBox(height: 8),
          for (final d in _inbox) ...[DigestCard(digest: d), const SizedBox(height: 10)],
        ],
      ],
    );
  }
}

class DigestCard extends StatelessWidget {
  const DigestCard({super.key, required this.digest});
  final Digest digest;

  @override
  Widget build(BuildContext context) {
    return EvtixCard(
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(digest.title, key: const Key('digest-title'), style: const TextStyle(fontFamily: 'Fraunces', fontSize: 20, fontWeight: FontWeight.w600)),
        const SizedBox(height: 4),
        Text(digest.intro, style: TextStyle(color: EvtixColors.paperMuted)),
        const SizedBox(height: 8),
        for (final it in digest.items)
          InkWell(
            onTap: it.slug.isEmpty ? null : () => Navigator.of(context).pushNamed(Routes.event, arguments: it.slug),
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(it.title, style: const TextStyle(fontWeight: FontWeight.w600)),
                Text(it.details, style: TextStyle(color: EvtixColors.paperMuted, fontSize: 13)),
                if (it.soldElsewhere) ...[
                  const SizedBox(height: 4),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: EvtixColors.gold.withValues(alpha: 0.12),
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(color: EvtixColors.gold.withValues(alpha: 0.6)),
                    ),
                    child: Text(it.seller, style: TextStyle(color: EvtixColors.gold, fontSize: 12, fontWeight: FontWeight.w600)),
                  ),
                ],
              ]),
            ),
          ),
      ]),
    );
  }
}
