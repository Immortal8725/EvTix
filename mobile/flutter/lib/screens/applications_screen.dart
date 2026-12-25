import 'package:flutter/material.dart';

import '../api/models.dart' show roleLabel;
import '../logic/applications.dart';
import '../logic/links.dart';
import '../logic/safety.dart';
import '../routes.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';
import 'staff/staff_kit.dart' show askText;

/// The signed-in person's own applications with status and, when declined, the reason.
class ApplicationsScreen extends StatefulWidget {
  const ApplicationsScreen({super.key});

  @override
  State<ApplicationsScreen> createState() => _ApplicationsScreenState();
}

class _ApplicationsScreenState extends State<ApplicationsScreen> {
  List<Map<String, dynamic>>? _apps;
  List<String> _held = const [];
  String _note = '';

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_apps == null) _load();
  }

  Future<void> _load() async {
    try {
      final d = await EvtixScope.of(context).api.staffCall('GET', '/api/v1/users/applications');
      if (!mounted) return;
      setState(() {
        _apps = [for (final a in (d['applications'] as List? ?? const [])) Map<String, dynamic>.from(a as Map)];
        _held = [for (final r in (d['roles'] as List? ?? const [])) '$r'];
      });
      // A newly approved role must show in the role switcher: refresh the profile when roles differ.
      final scope = EvtixScope.of(context);
      final mine = scope.session.user?.roles ?? const <String>[];
      if (_held.isNotEmpty && _held.any((r) => !mine.contains(r))) {
        try {
          await scope.session.refreshUser(await scope.api.me());
        } catch (_) {}
      }
    } catch (e) {
      if (mounted) setState(() => _note = scrubCode(e.toString()));
    }
  }

  Future<void> _ask(String role) async {
    final scope = EvtixScope.of(context);
    final note = await askText(context, 'Ask for ${roleLabel(role)}', label: 'Anything the reviewer should know (optional)');
    if (note == null || !mounted) return;
    try {
      await scope.api.requestRole(role, note: note.isEmpty ? null : note);
      if (!mounted) return;
      setState(() => _note = '${roleLabel(role)} request sent.');
      await _load();
    } catch (e) {
      if (mounted) setState(() => _note = scrubCode(e.toString()));
    }
  }

  void _act(Map<String, dynamic> a) {
    switch (applicationAction(a, _held)) {
      case AppAction.switchRole:
        // Approved tools appear on Account as direct actions; no role to switch.
        Navigator.of(context).pushNamed(Routes.account);
      case AppAction.resendOrganiser:
        EvtixScope.of(context).openUrl(Uri.parse('$publicSite/organizer/apply'));
      case AppAction.askAgain:
        _ask('${a['role']}');
      case AppAction.none:
        break;
    }
  }

  @override
  Widget build(BuildContext context) {
    final apps = _apps;
    return Scaffold(
      appBar: AppBar(title: const Text('My applications')),
      body: SafeArea(
        child: apps == null
            ? Center(child: _note.isEmpty ? const CircularProgressIndicator() : NoteText(_note))
            : RefreshIndicator(
                onRefresh: _load,
                child: ListView(
                  padding: const EdgeInsets.all(20),
                  children: [
                    const Display('My applications', size: 30),
                    const SizedBox(height: 6),
                    Text('Organiser, crew, vendor and other role requests. A super admin reviews each one.',
                        style: TextStyle(color: EvtixColors.paperMuted)),
                    const SizedBox(height: 16),
                    if (apps.isEmpty)
                      Text('You haven’t applied for anything yet.', style: TextStyle(color: EvtixColors.paperMuted)),
                    for (final a in apps) _AppCard(a: a, held: _held, onAct: () => _act(a)),
                    if (stillAskable(apps, _held).isNotEmpty) ...[
                      const SizedBox(height: 12),
                      const Kicker('Apply for a role'),
                      const SizedBox(height: 8),
                      Wrap(spacing: 8, runSpacing: 8, children: [
                        for (final r in stillAskable(apps, _held))
                          OutlinedButton(
                            key: Key('apply-$r'),
                            onPressed: () => r == 'organizer'
                                ? EvtixScope.of(context).openUrl(Uri.parse('$publicSite/organizer/apply'))
                                : _ask(r),
                            child: Text(roleLabel(r)),
                          ),
                      ]),
                    ],
                    NoteText(_note),
                  ],
                ),
              ),
      ),
    );
  }
}

class _AppCard extends StatelessWidget {
  const _AppCard({required this.a, required this.onAct, this.held = const []});
  final Map<String, dynamic> a;
  final List<String> held;
  final VoidCallback onAct;

  @override
  Widget build(BuildContext context) {
    final status = effectiveStatus(a, held);
    final tone = switch (status) {
      'approved' => EvtixColors.success,
      'declined' => EvtixColors.error,
      _ => EvtixColors.gold,
    };
    final action = applicationAction(a, held);
    final reason = (a['reason'] ?? '').toString();
    return Container(
      key: Key('app-${a['role']}'),
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: EvtixColors.card,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: EvtixColors.line),
      ),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Display('${a['label'] ?? roleLabel('${a['role']}')}', size: 22),
              if ((a['businessName'] ?? '').toString().isNotEmpty)
                Text('${a['businessName']}', style: TextStyle(color: EvtixColors.paperMuted)),
            ]),
          ),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
            decoration: BoxDecoration(borderRadius: BorderRadius.circular(20), border: Border.all(color: tone)),
            child: Text(applicationStatusText(status), style: TextStyle(color: tone, fontWeight: FontWeight.w700, fontSize: 12)),
          ),
        ]),
        if (a['role'] == 'organizer' && status == 'pending') ...[
          const SizedBox(height: 8),
          Text('Business and bank details: ${applicationStatusText('${a['businessReview'] ?? 'pending'}').toLowerCase()}',
              style: TextStyle(color: EvtixColors.paperMuted)),
          Text('Organiser role: ${applicationStatusText('${a['roleReview'] ?? 'pending'}').toLowerCase()}',
              style: TextStyle(color: EvtixColors.paperMuted)),
        ],
        if (status == 'declined') ...[
          const SizedBox(height: 10),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(12),
            decoration: BoxDecoration(
              color: EvtixColors.error.withValues(alpha: 0.08),
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: EvtixColors.error.withValues(alpha: 0.5)),
            ),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('REASON', style: TextStyle(color: EvtixColors.error, fontSize: 11, fontWeight: FontWeight.w800, letterSpacing: 1.5)),
              const SizedBox(height: 4),
              Text(reason.isEmpty ? 'No reason was given. Contact support if you need more detail.' : reason,
                  style: TextStyle(color: EvtixColors.paper)),
            ]),
          ),
        ],
        const SizedBox(height: 10),
        Text('${a['nextStep'] ?? ''}', style: TextStyle(color: EvtixColors.paper)),
        const SizedBox(height: 6),
        Text(
          'Sent ${dayLabel(a['submittedAt'])}${a['decidedAt'] != null ? ' · decided ${dayLabel(a['decidedAt'])}' : ''}',
          style: TextStyle(color: EvtixColors.paperMuted, fontSize: 12),
        ),
        if (action != AppAction.none) ...[
          const SizedBox(height: 10),
          GhostButton(
            key: Key('act-${a['role']}'),
            label: switch (action) {
              AppAction.switchRole => 'Open from Account',
              AppAction.resendOrganiser => 'Update and resend on the web',
              AppAction.askAgain => 'Ask again',
              AppAction.none => '',
            },
            onPressed: onAct,
          ),
        ],
      ]),
    );
  }
}
