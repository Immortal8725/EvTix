import 'package:flutter/material.dart';

import '../../logic/money.dart';
import '../../logic/staff_mode.dart';
import '../../logic/vendor.dart';
import '../../theme/brand.dart';
import '../../theme/controls.dart';
import 'staff_kit.dart';

/// Vendor home: open briefs to quote on, my quotes, and awarded work with milestone payments.
/// The server enforces the vendor role; vendors only ever see quote counts, never competitors.
class VendorHome extends StatelessWidget {
  const VendorHome({super.key, this.initialTab = 0, this.briefsPreview, this.bidsPreview, this.workPreview, this.mePreview});

  final int initialTab;
  final Map<String, dynamic>? briefsPreview;
  final Map<String, dynamic>? bidsPreview;
  final Map<String, dynamic>? workPreview;
  final Map<String, dynamic>? mePreview;

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 3,
      initialIndex: initialTab,
      child: Column(children: [
        const TabBar(tabs: [Tab(text: 'Briefs'), Tab(text: 'My quotes'), Tab(text: 'Work')]),
        Expanded(
          child: TabBarView(children: [
            VendorBriefs(preview: briefsPreview, mePreview: mePreview),
            VendorBids(preview: bidsPreview),
            VendorWork(preview: workPreview),
          ]),
        ),
      ]),
    );
  }
}

Future<bool> _quote(BuildContext context, {required String title, required String path, required String method, String amount = '', String note = ''}) async {
  final a = TextEditingController(text: amount);
  final n = TextEditingController(text: note);
  String problem = '';
  final ok = await showDialog<bool>(
    context: context,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, set) => AlertDialog(
        backgroundColor: EvtixColors.card,
        title: Text(title),
        content: Column(mainAxisSize: MainAxisSize.min, children: [
          TextField(key: const Key('quote-amount'), controller: a, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Your price (R)')),
          TextField(controller: n, maxLength: 500, decoration: const InputDecoration(labelText: "What's included")),
          if (problem.isNotEmpty) NoteText(problem),
        ]),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Cancel')),
          TextButton(
            onPressed: () {
              final p = quoteProblem(a.text);
              if (p != null) return set(() => problem = p);
              Navigator.pop(ctx, true);
            },
            child: const Text('Send'),
          ),
        ],
      ),
    ),
  );
  if (ok != true || !context.mounted) return false;
  return staffAction(context, method, path, body: {'amount': a.text, 'note': n.text}, done: method == 'POST' ? 'Quote sent' : 'Quote updated');
}

class VendorBriefs extends StatelessWidget {
  const VendorBriefs({super.key, this.preview, this.mePreview});
  final Map<String, dynamic>? preview;
  final Map<String, dynamic>? mePreview;

  @override
  Widget build(BuildContext context) {
    return StaffLoader(
      path: '/api/v1/vendor/me',
      initial: mePreview,
      builder: (context, me, _) => StaffLoader(
        path: '/api/v1/vendor/briefs',
        initial: preview,
        builder: (context, d, reload) {
          final profile = (me['profile'] as Map?)?.cast<String, dynamic>() ?? const {};
          final briefs = rowsOf(d, 'briefs');
          return staffList([
            Kicker('${profile['businessName'] ?? 'Vendor'} · ${tradeLabel('${profile['trade'] ?? ''}')}'),
            const SizedBox(height: 10),
            Row(children: [
              StatTile('Waiting', '${me['liveBids'] ?? 0}'),
              StatTile('Held', rand(me['escrowHeld'])),
              StatTile('Paid out', rand(me['released'])),
            ]),
            const SizedBox(height: 16),
            const Kicker('Open briefs'),
            const SizedBox(height: 8),
            if (briefs.isEmpty) emptyNote('No open briefs right now.'),
            for (final b in briefs)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: EvtixCard(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(tradeLabel('${b['trade']}').toUpperCase(), style: TextStyle(color: EvtixColors.gold, fontWeight: FontWeight.w700, fontSize: 12)),
                    const SizedBox(height: 4),
                    Display('${b['title']}', size: 20),
                    const SizedBox(height: 4),
                    Text('${b['organiser']}${b['eventTitle'] != null ? ' · ${b['eventTitle']}' : ''}', style: TextStyle(color: EvtixColors.paperMuted)),
                    if (b['eventStart'] != null) Text(whenLabel('${b['eventStart']}'), style: TextStyle(color: EvtixColors.paperMuted)),
                    const SizedBox(height: 6),
                    if ('${b['description'] ?? ''}'.isNotEmpty) Text('${b['description']}'),
                    const SizedBox(height: 6),
                    Text('Budget ${rand(b['budget'])} · ${quotesLabel((b['bidCount'] as num?)?.toInt() ?? 0)}',
                        style: const TextStyle(fontWeight: FontWeight.w700)),
                    const SizedBox(height: 10),
                    if (b['myBid'] is Map)
                      MossBadge('Your quote ${rand((b['myBid'] as Map)['amount'])}')
                    else
                      EvtixButton(
                        key: Key('quote-${b['id']}'),
                        label: 'Send a quote',
                        onPressed: () async {
                          if (await _quote(context,
                              title: 'Quote: ${b['title']}',
                              path: '/api/v1/jobs/${b['id']}/bids',
                              method: 'POST',
                              amount: '${(asNum(b['budget'])).round()}')) {
                            await reload();
                          }
                        },
                      ),
                  ]),
                ),
              ),
          ]);
        },
      ),
    );
  }
}

class VendorBids extends StatelessWidget {
  const VendorBids({super.key, this.preview});
  final Map<String, dynamic>? preview;

  @override
  Widget build(BuildContext context) {
    return StaffLoader(
      path: '/api/v1/vendor/bids',
      initial: preview,
      builder: (context, d, reload) {
        final bids = rowsOf(d, 'bids');
        return staffList([
          const Kicker('My quotes'),
          const SizedBox(height: 10),
          if (bids.isEmpty) emptyNote('No quotes yet. Start on the Briefs tab.'),
          for (final b in bids)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: EvtixCard(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    Expanded(child: Display('${b['title']}', size: 18)),
                    Text(rand(b['amount']), style: const TextStyle(fontWeight: FontWeight.w700)),
                  ]),
                  const SizedBox(height: 4),
                  Text('${tradeLabel('${b['trade']}')} · budget ${rand(b['budget'])} · ${quotesLabel((b['bidCount'] as num?)?.toInt() ?? 0)}',
                      style: TextStyle(color: EvtixColors.paperMuted)),
                  if ('${b['note'] ?? ''}'.isNotEmpty) ...[const SizedBox(height: 4), Text('${b['note']}')],
                  const SizedBox(height: 8),
                  MossBadge(bidStatusLabel('${b['status']}')),
                  if (b['editable'] == true) ...[
                    const SizedBox(height: 8),
                    Row(children: [
                      Expanded(
                        child: EvtixButton(
                          label: 'Edit',
                          onPressed: () async {
                            if (await _quote(context,
                                title: 'Edit quote',
                                path: '/api/v1/vendor/bids/${b['id']}',
                                method: 'PUT',
                                amount: '${asNum(b['amount']).round()}',
                                note: '${b['note'] ?? ''}')) {
                              await reload();
                            }
                          },
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: EvtixButton(
                          label: 'Withdraw',
                          ember: true,
                          onPressed: () async {
                            final sure = await showDialog<bool>(
                              context: context,
                              builder: (ctx) => AlertDialog(
                                backgroundColor: EvtixColors.card,
                                title: const Text('Withdraw this quote?'),
                                actions: [
                                  TextButton(onPressed: () => Navigator.pop(ctx), child: const Text('Keep it')),
                                  TextButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Withdraw')),
                                ],
                              ),
                            );
                            if (sure != true || !context.mounted) return;
                            if (await staffAction(context, 'POST', '/api/v1/vendor/bids/${b['id']}/withdraw', done: 'Quote withdrawn')) {
                              await reload();
                            }
                          },
                        ),
                      ),
                    ]),
                  ],
                ]),
              ),
            ),
        ]);
      },
    );
  }
}

class VendorWork extends StatelessWidget {
  const VendorWork({super.key, this.preview});
  final Map<String, dynamic>? preview;

  @override
  Widget build(BuildContext context) {
    return StaffLoader(
      path: '/api/v1/vendor/work',
      initial: preview,
      builder: (context, d, reload) {
        final jobs = rowsOf(d, 'jobs');
        return staffList([
          const Kicker('Work and payments'),
          const SizedBox(height: 10),
          if (jobs.isEmpty) emptyNote('No jobs won yet. When an organiser accepts your quote it shows here.'),
          for (final j in jobs)
            Padding(
              padding: const EdgeInsets.only(bottom: 12),
              child: EvtixCard(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Display('${j['title']}', size: 20),
                  const SizedBox(height: 4),
                  Text('${j['eventTitle'] ?? ''}${j['eventStart'] != null ? ' · ${whenLabel('${j['eventStart']}')}' : ''}',
                      style: TextStyle(color: EvtixColors.paperMuted)),
                  if (j['venue'] != null) Text('${j['venue']}, ${j['city'] ?? ''}', style: TextStyle(color: EvtixColors.paperMuted)),
                  const SizedBox(height: 6),
                  Text('${j['organiser']}${j['organiserPhone'] != null ? ' · ${j['organiserPhone']}' : ''}',
                      style: const TextStyle(fontWeight: FontWeight.w700)),
                  Text('Quote ${rand(j['amount'])}'),
                  const SizedBox(height: 8),
                  for (final m in rowsOf(j, 'milestones'))
                    StaffRow(title: '${m['title']} · ${rand(m['amount'])}', subtitle: bidStatusLabel('${m['status']}')),
                ]),
              ),
            ),
        ]);
      },
    );
  }
}
