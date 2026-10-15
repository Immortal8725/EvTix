import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../logic/affiliate.dart';
import '../../logic/links.dart';
import '../../logic/money.dart';
import '../../logic/staff_mode.dart';
import '../../scope.dart';
import '../../theme/brand.dart';
import '../../theme/controls.dart';
import 'staff_kit.dart';

/// Affiliate dashboard: link, counts, earnings, bank account and payouts. Never shows who bought.
class AffiliateHome extends StatelessWidget {
  const AffiliateHome({super.key, this.preview});
  final Map<String, dynamic>? preview;

  @override
  Widget build(BuildContext context) {
    return StaffLoader(
      path: '/api/v1/affiliate/me',
      initial: preview,
      builder: (context, d, reload) => _AffiliateBody(d: d, reload: reload),
    );
  }
}

class _AffiliateBody extends StatefulWidget {
  const _AffiliateBody({required this.d, required this.reload});
  final Map<String, dynamic> d;
  final Future<void> Function() reload;

  @override
  State<_AffiliateBody> createState() => _AffiliateBodyState();
}

class _AffiliateBodyState extends State<_AffiliateBody> {
  var _editBank = false;
  var _bankName = 'Capitec';
  var _type = 'cheque';
  final _account = TextEditingController();
  final _holder = TextEditingController();

  @override
  void dispose() {
    _account.dispose();
    _holder.dispose();
    super.dispose();
  }

  Future<void> _copy(String text) async {
    await Clipboard.setData(ClipboardData(text: text));
    if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Link copied')));
  }

  Future<void> _saveBank() async {
    final ok = await staffAction(context, 'PUT', '/api/v1/affiliate/bank',
        body: {'bankName': _bankName, 'accountType': _type, 'accountNumber': _account.text, 'holder': _holder.text},
        done: 'Bank account saved. We’ll check it before your first payout.');
    if (ok) {
      _account.clear();
      setState(() => _editBank = false);
      await widget.reload();
    }
  }

  @override
  Widget build(BuildContext context) {
    final d = widget.d;
    final code = '${d['code'] ?? ''}';
    final link = affiliateLink(publicSite, code);
    final bank = Map<String, dynamic>.from((d['bank'] as Map?) ?? const {});
    final bankStatus = '${bank['status'] ?? 'missing'}';
    final blocker = payoutBlocker(d);
    final showForm = _editBank || bankStatus == 'missing' || bankStatus == 'rejected';
    final events = rowsOf(d, 'events');
    final payouts = rowsOf(d, 'payouts');
    return staffList([
      Kicker('Affiliate · $code'),
      const SizedBox(height: 6),
      const Display('Your earnings', size: 28),
      const SizedBox(height: 6),
      Text('You earn ${asNum(d['sharePct'])}% of the Azantix booking fee on every paid order through your link. '
          'Earnings become available once the event is over.', style: TextStyle(color: EvtixColors.paperMuted)),
      if (d['status'] != 'active') ...[
        const SizedBox(height: 8),
        Text('Your affiliate account is paused.', style: TextStyle(color: EvtixColors.error, fontWeight: FontWeight.w700)),
      ],
      const SizedBox(height: 14),
      EvtixCard(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Kicker('Your link'),
          const SizedBox(height: 6),
          SelectableText(link, key: const Key('aff-link'), style: TextStyle(color: EvtixColors.paper)),
          const SizedBox(height: 8),
          Row(children: [
            Expanded(child: GhostButton(label: 'Copy', onPressed: () => _copy(link))),
            const SizedBox(width: 8),
            Expanded(
              child: EvtixButton(
                label: 'WhatsApp',
                onPressed: () => EvtixScope.of(context).openUrl(Uri.parse(
                    'https://wa.me/?text=${Uri.encodeQueryComponent('Get your tickets on Azantix: $link')}')),
              ),
            ),
          ]),
        ]),
      ),
      const SizedBox(height: 12),
      Row(children: [
        StatTile('Visits', '${d['clicks'] ?? 0}'),
        StatTile('Orders', '${d['orders'] ?? 0}'),
        StatTile('Conversion', conversion(d['orders'], d['clicks'])),
      ]),
      const SizedBox(height: 8),
      Row(children: [
        StatTile('Waiting for event', rand(d['pending'])),
        StatTile('Available', rand(d['available']), color: asNum(d['available']) < 0 ? EvtixColors.error : null),
        StatTile('Paid', rand(d['paid'])),
      ]),
      if (asNum(d['available']) < 0) ...[
        const SizedBox(height: 8),
        Text('A paid order was refunded. ${rand(-asNum(d['available']))} comes off your next earnings.',
            style: TextStyle(color: EvtixColors.error)),
      ],
      const SizedBox(height: 16),
      const Kicker('Payouts'),
      const SizedBox(height: 8),
      EvtixButton(
        key: const Key('aff-request'),
        label: 'Request ${rand(asNum(d['available']) < 0 ? 0 : d['available'])}',
        onPressed: blocker == null
            ? () async {
                if (await staffAction(context, 'POST', '/api/v1/affiliate/payouts', done: 'Payout requested')) await widget.reload();
              }
            : null,
      ),
      if (blocker != null) Padding(padding: const EdgeInsets.only(top: 6), child: Text(blocker, style: TextStyle(color: EvtixColors.paperMuted))),
      const SizedBox(height: 8),
      for (final p in payouts)
        StaffRow(
          title: '${rand(p['amount'])} · ${payoutStatusText('${p['status']}')}',
          subtitle: [
            whenLabel(p['requestedAt']?.toString()),
            if ((p['reason'] ?? '').toString().isNotEmpty) '${p['reason']}',
            if ((p['bankReference'] ?? '').toString().isNotEmpty) 'Bank reference ${p['bankReference']}',
          ].join('\n'),
        ),
      const SizedBox(height: 12),
      Row(children: [
        const Expanded(child: Kicker('Bank account')),
        Text(bankStatusText(bankStatus),
            style: TextStyle(color: bankStatus == 'verified' ? EvtixColors.success : bankStatus == 'rejected' ? EvtixColors.error : EvtixColors.gold, fontWeight: FontWeight.w700)),
      ]),
      const SizedBox(height: 6),
      if (bank['account'] != null && !showForm)
        StaffRow(
          title: '${bank['holder']} · ${bank['account']}',
          subtitle: bankLabel(bank['bankName']),
          trailing: TextButton(onPressed: () => setState(() => _editBank = true), child: const Text('Change')),
        ),
      if ((bank['note'] ?? '').toString().isNotEmpty) Text('${bank['note']}', style: TextStyle(color: EvtixColors.error)),
      if (showForm) ...[
        DropdownButtonFormField<String>(
          isExpanded: true,
          initialValue: _bankName,
          decoration: const InputDecoration(labelText: 'Bank'),
          items: [for (final b in affiliateBanks) DropdownMenuItem(value: b, child: Text(b))],
          onChanged: (v) => setState(() => _bankName = v ?? _bankName),
        ),
        const SizedBox(height: 8),
        DropdownButtonFormField<String>(
          isExpanded: true,
          initialValue: _type,
          decoration: const InputDecoration(labelText: 'Account type'),
          items: const [
            DropdownMenuItem(value: 'cheque', child: Text('Cheque / current')),
            DropdownMenuItem(value: 'savings', child: Text('Savings')),
            DropdownMenuItem(value: 'transmission', child: Text('Transmission')),
          ],
          onChanged: (v) => setState(() => _type = v ?? _type),
        ),
        const SizedBox(height: 8),
        TextField(key: const Key('aff-account'), controller: _account, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Account number')),
        const SizedBox(height: 8),
        TextField(key: const Key('aff-holder'), controller: _holder, decoration: const InputDecoration(labelText: 'Account holder (as the bank has it)')),
        const SizedBox(height: 8),
        EvtixButton(key: const Key('aff-save-bank'), label: 'Save bank account', onPressed: _saveBank),
        Padding(
          padding: const EdgeInsets.only(top: 6),
          child: Text('Stored encrypted. We only ever show the last four digits.', style: TextStyle(color: EvtixColors.paperMuted, fontSize: 12)),
        ),
      ],
      const SizedBox(height: 16),
      const Kicker('By event'),
      const SizedBox(height: 8),
      if (events.isEmpty) emptyNote('No orders through your link yet. Share it in your groups to get started.'),
      for (final e in events)
        StaffRow(
          title: '${e['title']}',
          subtitle: '${e['orders']} orders · ${e['tickets']} tickets · ${rand(e['earned'])}',
          trailing: IconButton(
            tooltip: 'Copy event link',
            icon: Icon(Icons.link, color: EvtixColors.gold),
            onPressed: () => _copy(affiliateLink(publicSite, code, slug: '${e['slug']}')),
          ),
        ),
    ]);
  }
}

/// Super admin: affiliates (share, pause, bank check) and their payout requests.
class AffiliatesAdmin extends StatelessWidget {
  const AffiliatesAdmin({super.key, this.preview});
  final Map<String, dynamic>? preview;

  static const _labels = {'approve': 'Approve', 'paid': 'Mark paid', 'hold': 'Hold', 'release': 'Release hold', 'reject': 'Reject'};

  Future<void> _act(BuildContext context, Map<String, dynamic> p, String action, Future<void> Function() reload) async {
    Object body = const {};
    if (action == 'paid') {
      final ref = await askText(context, 'Bank payment reference', label: 'Reference from the bank');
      if (ref == null || ref.isEmpty || !context.mounted) return;
      body = {'bankReference': ref};
    } else if (action == 'hold' || action == 'reject') {
      final reason = await askText(context, action == 'hold' ? 'Why is this on hold?' : 'Why reject this payout?', label: 'Reason (the affiliate sees this)');
      if (reason == null || reason.trim().length < 5 || !context.mounted) return;
      body = {'reason': reason};
    }
    if (await staffAction(context, 'PUT', '/api/v1/super/affiliate-payouts/${p['id']}/$action', body: body, done: _labels[action]!)) await reload();
  }

  @override
  Widget build(BuildContext context) {
    return StaffLoader(
      path: '/api/v1/super/affiliates',
      initial: preview,
      builder: (context, d, reload) {
        final payouts = rowsOf(d, 'payouts');
        final affiliates = rowsOf(d, 'affiliates');
        return staffList([
          const Kicker('Payout requests'),
          const SizedBox(height: 8),
          if (payouts.isEmpty) emptyNote('No payout requests yet.'),
          for (final p in payouts)
            StaffRow(
              key: Key('affpay-${p['id']}'),
              title: '${p['name']} · ${rand(p['amount'])}',
              subtitle: '${payoutStatusText('${p['status']}')} · ${p['lines']} orders · bank ${bankStatusText('${p['bankStatus']}').toLowerCase()}'
                  '${(p['reason'] ?? '').toString().isEmpty ? '' : '\n${p['reason']}'}'
                  '${(p['bankReference'] ?? '').toString().isEmpty ? '' : '\nRef ${p['bankReference']}'}',
              trailing: payoutActions('${p['status']}').isEmpty
                  ? null
                  : PopupMenuButton<String>(
                      key: Key('affpay-menu-${p['id']}'),
                      onSelected: (a) => _act(context, p, a, reload),
                      itemBuilder: (_) => [for (final a in payoutActions('${p['status']}')) PopupMenuItem(value: a, child: Text(_labels[a]!))],
                    ),
            ),
          const SizedBox(height: 14),
          const Kicker('Affiliates'),
          const SizedBox(height: 8),
          if (affiliates.isEmpty) emptyNote('No affiliates yet. Grant the role under Roles.'),
          for (final a in affiliates)
            StaffRow(
              key: Key('aff-${a['id']}'),
              title: '${a['name'] ?? a['phone']} · ${a['code']}',
              subtitle: '${a['status'] == 'active' ? 'Active' : 'Paused'} · ${asNum(a['sharePct'])}% of fee · ${a['clicks']} visits · ${a['orders']} orders\n'
                  'Earned ${rand(a['earned'])} · paid ${rand(a['paid'])} · bank ${bankStatusText('${a['bankStatus']}').toLowerCase()}',
              trailing: PopupMenuButton<String>(
                onSelected: (v) async {
                  if (v == 'share') {
                    final s = await askText(context, 'Share of the booking fee (%)', label: '0 to 50', initial: '${asNum(a['sharePct'])}');
                    if (s == null || !context.mounted) return;
                    if (await staffAction(context, 'PUT', '/api/v1/super/affiliates/${a['id']}', body: {'sharePct': s}, done: 'Share saved')) await reload();
                  } else if (v == 'pause') {
                    if (await staffAction(context, 'PUT', '/api/v1/super/affiliates/${a['id']}',
                        body: {'status': a['status'] == 'active' ? 'paused' : 'active'}, done: 'Saved')) {
                      await reload();
                    }
                  } else if (v == 'verify') {
                    if (await staffAction(context, 'PUT', '/api/v1/super/affiliates/${a['id']}/bank/verify', done: 'Bank verified')) await reload();
                  } else if (v == 'reject') {
                    final r = await askText(context, 'Why reject this bank account?', label: 'Reason (the affiliate sees this)');
                    if (r == null || !context.mounted) return;
                    if (await staffAction(context, 'PUT', '/api/v1/super/affiliates/${a['id']}/bank/reject', body: {'reason': r}, done: 'Bank rejected')) await reload();
                  }
                },
                itemBuilder: (_) => [
                  const PopupMenuItem(value: 'share', child: Text('Change share')),
                  PopupMenuItem(value: 'pause', child: Text(a['status'] == 'active' ? 'Pause' : 'Resume')),
                  if (a['bankStatus'] == 'pending_check') const PopupMenuItem(value: 'verify', child: Text('Verify bank')),
                  if (a['bankStatus'] == 'pending_check') const PopupMenuItem(value: 'reject', child: Text('Reject bank')),
                ],
              ),
            ),
        ]);
      },
    );
  }
}
