import 'package:flutter/material.dart';

import '../logic/follow.dart';
import '../logic/links.dart';
import '../routes.dart';
import '../scope.dart';
import '../theme/brand.dart';

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key, required this.kind, required this.slug});
  final String kind;
  final String slug;

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  FollowProfile? _p;
  Object? _error;
  var _busy = false;

  FollowApi get _api => FollowApi(EvtixScope.of(context).api.staffCall);

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_p == null && _error == null) _load();
  }

  Future<void> _load() async {
    try {
      final p = await _api.profile(widget.kind, widget.slug);
      if (mounted) setState(() => _p = p);
    } catch (e) {
      if (mounted) setState(() => _error = e);
    }
  }

  Future<void> _toggle() async {
    final p = _p!;
    final scope = EvtixScope.of(context);
    if (!scope.session.signedIn) {
      Navigator.of(context).pushNamed(Routes.signIn);
      return;
    }
    setState(() => _busy = true);
    try {
      await _api.setFollowing(p.kind, p.id, !p.following);
      setState(() => _p = p.copyWith(following: !p.following, followerCount: p.followerCount + (p.following ? -1 : 1)));
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _report(WallPost post) async {
    final ctrl = TextEditingController();
    final reason = await showDialog<String>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Report this post'),
        content: TextField(key: const Key('report-reason'), controller: ctrl, decoration: const InputDecoration(hintText: 'What\'s wrong with it?')),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(c, ctrl.text.trim()), child: const Text('Report')),
        ],
      ),
    );
    if (reason == null || reason.isEmpty || !mounted) return;
    try {
      await _api.report(post.id, reason);
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Thanks. Our team will look at it.')));
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('$e')));
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = _p;
    final open = EvtixScope.of(context).openUrl;
    return Scaffold(
      appBar: AppBar(title: Text(p?.name ?? kindLabel(widget.kind))),
      body: p == null
          ? Center(child: _error != null ? const Text('Could not open this page.') : const CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                Text('${kindLabel(p.kind).toUpperCase()}${p.city == null || p.city!.isEmpty ? '' : ' · ${p.city}'}',
                    style: TextStyle(color: EvtixColors.gold, letterSpacing: 2, fontSize: 12)),
                const SizedBox(height: 4),
                Row(children: [
                  Flexible(child: Text(p.name, style: Theme.of(context).textTheme.headlineMedium)),
                  if (p.kind == 'artist' && p.verified) ...[
                    const SizedBox(width: 8),
                    Icon(Icons.verified, key: const Key('verified-badge'), color: EvtixColors.gold, semanticLabel: 'Verified'),
                  ],
                ]),
                if (p.genres.isNotEmpty) Text(p.genres.join(' · '), style: TextStyle(color: EvtixColors.paperMuted)),
                const SizedBox(height: 12),
                Row(children: [
                  FilledButton(
                    key: const Key('follow-toggle'),
                    onPressed: _busy ? null : _toggle,
                    child: Text(p.following ? 'Following' : 'Follow'),
                  ),
                  const SizedBox(width: 12),
                  Expanded(child: Text(followersLabel(p.followerCount), key: const Key('follower-count'), overflow: TextOverflow.ellipsis)),
                  IconButton(
                    tooltip: 'Share on WhatsApp',
                    icon: Icon(Icons.share, color: EvtixColors.whatsapp),
                    onPressed: () => open(whatsAppShare(profileShareText(p.name, p.kind, p.slug))),
                  ),
                ]),
                if (p.bio != null && p.bio!.isNotEmpty) Padding(padding: const EdgeInsets.only(top: 12), child: Text(p.bio!)),
                const SizedBox(height: 20),
                Text('Upcoming events', style: Theme.of(context).textTheme.titleLarge),
                if (p.events.isEmpty) Text('Nothing on sale right now. Follow to hear first.', style: TextStyle(color: EvtixColors.paperMuted)),
                for (final e in p.events)
                  ListTile(
                    title: Text(e.title),
                    subtitle: Text([e.venueName, e.city].where((s) => s.isNotEmpty).join(' · ')),
                    onTap: () => Navigator.of(context).pushNamed(Routes.event, arguments: e.slug),
                  ),
                if (p.wall.isNotEmpty) ...[
                  const SizedBox(height: 20),
                  Text('Posts', style: Theme.of(context).textTheme.titleLarge),
                  Text('Posted by ${p.name}. No comments; report anything that breaks the rules.', style: TextStyle(color: EvtixColors.paperMuted, fontSize: 12)),
                  for (final w in p.wall)
                    Card(
                      key: Key('wall-${w.id}'),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        ListTile(
                          leading: Icon(Icons.play_circle_fill, color: EvtixColors.gold, size: 36),
                          title: Text(w.caption ?? 'Watch video'),
                          subtitle: Text(switch (w.source) { 'youtube' => 'On YouTube', 'tiktok' => 'On TikTok', 'instagram' => 'On Instagram', 'update' => 'Update', _ => 'Video' }),
                          onTap: w.openUri == null ? null : () => open(w.openUri!),
                        ),
                        Row(children: [
                          Expanded(
                            child: w.eventSlug == null
                                ? const SizedBox.shrink()
                                : Align(
                                    alignment: Alignment.centerLeft,
                                    child: TextButton(
                                      onPressed: () => Navigator.of(context).pushNamed(Routes.event, arguments: w.eventSlug),
                                      child: Text(w.eventTitle ?? 'Event', overflow: TextOverflow.ellipsis),
                                    ),
                                  ),
                          ),
                          IconButton(
                            tooltip: 'Share on WhatsApp',
                            icon: const Icon(Icons.share_outlined),
                            onPressed: () => open(whatsAppShare('${w.caption ?? p.name}\n${profilePage(p.kind, p.slug)}')),
                          ),
                          IconButton(key: Key('report-${w.id}'), tooltip: 'Report', icon: const Icon(Icons.flag_outlined), onPressed: () => _report(w)),
                        ]),
                      ]),
                    ),
                ],
              ],
            ),
    );
  }
}
