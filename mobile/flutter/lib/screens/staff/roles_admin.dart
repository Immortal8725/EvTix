import 'package:flutter/material.dart';

import '../../api/models.dart';
import '../../logic/applications.dart';
import '../../logic/staff_mode.dart';
import '../../scope.dart';
import '../../theme/brand.dart';
import '../../theme/controls.dart';
import 'staff_kit.dart';

/// Super admin only: approve role requests and grant or revoke roles on a number.
/// The server re-checks super admin on every call and writes each change to the audit log.
class RolesAdmin extends StatefulWidget {
  const RolesAdmin({super.key, this.preview, this.lookupPreview});
  final Map<String, dynamic>? preview;
  final Map<String, dynamic>? lookupPreview;

  @override
  State<RolesAdmin> createState() => _RolesAdminState();
}

class _RolesAdminState extends State<RolesAdmin> {
  final _phone = TextEditingController();
  Map<String, dynamic>? _person;
  var _note = '';

  @override
  void initState() {
    super.initState();
    _person = widget.lookupPreview;
  }

  @override
  void dispose() {
    _phone.dispose();
    super.dispose();
  }

  Future<void> _find() async {
    try {
      final d = await EvtixScope.of(context).api.staffCall('GET', '/api/v1/super/roles/user?phone=${Uri.encodeQueryComponent(_phone.text.trim())}');
      setState(() {
        _person = d;
        _note = '';
      });
    } catch (e) {
      setState(() => _note = '$e');
    }
  }

  Future<void> _change(String role, bool grant) async {
    final id = _person?['id'];
    if (id == null) return;
    final verb = grant ? 'grant' : 'revoke';
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(grant ? 'Grant ${roleLabel(role)}?' : 'Revoke ${roleLabel(role)}?'),
        content: Text('${_person?['name']} · ${_person?['phone']}\nThis is recorded in the audit log.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          TextButton(onPressed: () => Navigator.pop(ctx, true), child: Text(grant ? 'Grant' : 'Revoke')),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    try {
      final d = await EvtixScope.of(context).api.staffCall('POST', '/api/v1/super/roles/user/$id/$verb', body: {'role': role});
      setState(() => _person = d);
    } catch (e) {
      setState(() => _note = '$e');
    }
  }

  @override
  Widget build(BuildContext context) {
    return StaffLoader(
      path: '/api/v1/super/roles/requests',
      initial: widget.preview,
      builder: (context, d, reload) {
        final rows = rowsOf(d, 'requests');
        final held = (_person?['roles'] is List) ? (_person!['roles'] as List).map((e) => '$e').toList() : <String>[];
        final grantable = (_person?['grantable'] is List)
            ? (_person!['grantable'] as List).map((e) => '$e').toList()
            : roleLabels.keys.where((r) => r != 'buyer').toList();
        return staffList([
          const Kicker('Requests'),
          const SizedBox(height: 8),
          if (rows.isEmpty) emptyNote('No role requests waiting.'),
          for (final r in rows)
            StaffRow(
              key: Key('req-${r['id']}'),
              title: '${r['firstName'] ?? ''} ${r['lastName'] ?? ''}'.trim(),
              subtitle: '${r['phone']} · asks for ${roleLabel('${r['role']}')}${(r['note'] ?? '').toString().isEmpty ? '' : '\n“${r['note']}”'}',
              trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                IconButton(
                  tooltip: 'Decline',
                  icon: Icon(Icons.close, color: EvtixColors.error),
                  onPressed: () async {
                    final reason = await askText(context, 'Decline ${roleLabel('${r['role']}')}', label: 'Reason (the applicant sees this)');
                    if (reason == null || !context.mounted) return;
                    final problem = declineReasonProblem(reason);
                    if (problem != null) {
                      ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(problem)));
                      return;
                    }
                    if (await staffAction(context, 'PUT', '/api/v1/super/roles/requests/${r['id']}/decline',
                        body: {'note': reason}, done: 'Declined. They can see your reason.')) {
                      await reload();
                    }
                  },
                ),
                IconButton(
                  tooltip: 'Approve',
                  icon: Icon(Icons.check, color: EvtixColors.success),
                  onPressed: () async {
                    if (await staffAction(context, 'PUT', '/api/v1/super/roles/requests/${r['id']}/approve', body: {}, done: 'Role granted')) await reload();
                  },
                ),
              ]),
            ),
          const SizedBox(height: 18),
          const Kicker('Roles on a number'),
          const SizedBox(height: 8),
          Row(children: [
            Expanded(
              child: TextField(
                key: const Key('roles-phone'),
                controller: _phone,
                keyboardType: TextInputType.phone,
                style: TextStyle(color: EvtixColors.paper),
                decoration: const InputDecoration(labelText: 'Phone number'),
              ),
            ),
            const SizedBox(width: 8),
            IconButton.filled(key: const Key('roles-find'), onPressed: _find, icon: const Icon(Icons.search)),
          ]),
          NoteText(_note),
          if (_person != null) ...[
            const SizedBox(height: 12),
            EvtixCard(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('${_person!['name']}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 16)),
                Text('${_person!['phone']} · using ${roleLabel('${_person!['activeRole']}')}', style: TextStyle(color: EvtixColors.paperMuted)),
                const SizedBox(height: 10),
                Wrap(spacing: 8, runSpacing: 8, children: [
                  const Chip(label: Text('Buyer · always')),
                  for (final r in grantable)
                    FilterChip(
                      key: Key('chip-$r'),
                      label: Text(roleLabel(r),
                          style: TextStyle(color: held.contains(r) ? EvtixColors.ink : EvtixColors.paper, fontWeight: FontWeight.w600)),
                      selected: held.contains(r),
                      selectedColor: EvtixColors.goldFill,
                      checkmarkColor: EvtixColors.ink,
                      backgroundColor: EvtixColors.card,
                      side: BorderSide(color: held.contains(r) ? EvtixColors.goldFill : EvtixColors.line),
                      onSelected: (on) => _change(r, on),
                    ),
                ]),
              ]),
            ),
          ],
        ]);
      },
    );
  }
}
