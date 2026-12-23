import '../theme/controls.dart';
import 'package:flutter/material.dart';

import '../logic/follow.dart';
import '../routes.dart';
import '../scope.dart';
import '../theme/brand.dart';
import 'profile_screen.dart';

class FollowingScreen extends StatefulWidget {
  const FollowingScreen({super.key});

  @override
  State<FollowingScreen> createState() => _FollowingScreenState();
}

class _FollowingScreenState extends State<FollowingScreen> {
  Future<Following>? _load;
  String? _token;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final scope = EvtixScope.of(context);
    if (_load == null || scope.session.token != _token) {
      _token = scope.session.token;
      _load = scope.session.signedIn ? FollowApi(scope.api.staffCall).following() : null;
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!EvtixScope.of(context).session.signedIn) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            const Text('Follow artists, organisers and venues to hear first about their next events.', textAlign: TextAlign.center),
            const SizedBox(height: 12),
            FilledButton(onPressed: () => Navigator.of(context).pushNamed(Routes.signIn), child: const Text('Sign in')),
          ]),
        ),
      );
    }
    return FutureBuilder<Following>(
      future: _load,
      builder: (context, snap) {
        if (snap.hasError) return Center(child: Text('Could not load who you follow. Pull to try again.', style: TextStyle(color: EvtixColors.paperMuted)));
        final f = snap.data;
        if (f == null) return const Center(child: CircularProgressIndicator());
        return RefreshIndicator(
          onRefresh: () async {
            final next = FollowApi(EvtixScope.of(context).api.staffCall).following();
            setState(() => _load = next);
            await next;
          },
          child: ListView(
            key: const Key('following-list'),
            padding: const EdgeInsets.all(16),
            children: [
              Text('Latest posts', style: Theme.of(context).textTheme.titleLarge),
              if (f.posts.isEmpty)
                const Padding(padding: EdgeInsets.symmetric(vertical: 8), child: Text('No posts from your follows yet.')),
              for (final item in f.posts)
                Card(
                  child: ListTile(
                    key: Key('following-post-${item.post.id}'),
                    title: Text(item.profile.name),
                    subtitle: Text([kindLabel(item.profile.kind), item.post.caption ?? (item.post.source == 'update' ? 'Update' : 'New video')]
                        .where((text) => text.isNotEmpty).join('\n')),
                    onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) =>
                        ProfileScreen(kind: item.profile.kind, slug: item.profile.slug))),
                  ),
                ),
              const SizedBox(height: 16),
              Text('Coming up', style: Theme.of(context).textTheme.titleLarge),
              if (f.events.isEmpty)
                Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Text('Nothing announced yet. We\'ll tell you first.', style: TextStyle(color: EvtixColors.paperMuted))),
              for (final e in f.events)
                Card(
                  child: ListTile(
                    leading: EventBanner(e.bannerImageUrl, height: 52, width: 52, title: e.title, gap: 0),
                    title: Text(e.title),
                    subtitle: Text([e.venueName, e.city].where((s) => s.isNotEmpty).join(' · ')),
                    onTap: () => Navigator.of(context).pushNamed(Routes.event, arguments: e.slug),
                  ),
                ),
              const SizedBox(height: 16),
              Text('You follow', style: Theme.of(context).textTheme.titleLarge),
              if (f.profiles.isEmpty)
                Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Text('No one yet. Tap Follow on an event or profile.', style: TextStyle(color: EvtixColors.paperMuted))),
              for (final p in f.profiles)
                ListTile(
                  key: Key('followed-${p.slug}'),
                  title: Text(p.name),
                  trailing: Text(kindLabel(p.kind), style: TextStyle(color: EvtixColors.paperMuted)),
                  onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => ProfileScreen(kind: p.kind, slug: p.slug))),
                ),
            ],
          ),
        );
      },
    );
  }
}
