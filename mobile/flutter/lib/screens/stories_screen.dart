import 'package:flutter/material.dart';

import '../logic/links.dart';
import '../logic/stories.dart';
import '../routes.dart';
import '../scope.dart';
import '../theme/brand.dart';
import 'profile_screen.dart';

/// Azantix Stories: the blog list.
class StoriesScreen extends StatefulWidget {
  const StoriesScreen({super.key, this.tag});
  final String? tag;

  @override
  State<StoriesScreen> createState() => _StoriesScreenState();
}

class _StoriesScreenState extends State<StoriesScreen> {
  Future<({List<Story> stories, bool hasMore})>? _load;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _load ??= StoriesApi(EvtixScope.of(context).api.staffCall).list(tag: widget.tag);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: Text(widget.tag == null ? 'Stories' : 'Stories · ${widget.tag}')),
      body: FutureBuilder(
        future: _load,
        builder: (context, snap) {
          if (snap.hasError) {
            return Center(child: Text('Could not load stories. Pull to try again.', style: TextStyle(color: EvtixColors.paperMuted)));
          }
          final data = snap.data;
          if (data == null) return const Center(child: CircularProgressIndicator());
          return RefreshIndicator(
            onRefresh: () async {
              final next = StoriesApi(EvtixScope.of(context).api.staffCall).list(tag: widget.tag);
              setState(() => _load = next);
              await next;
            },
            child: data.stories.isEmpty
                ? ListView(children: [
                    Padding(
                      padding: const EdgeInsets.all(32),
                      child: Text('No stories yet. Check back soon.', textAlign: TextAlign.center, style: TextStyle(color: EvtixColors.paperMuted)),
                    ),
                  ])
                : ListView.separated(
                    key: const Key('stories-list'),
                    padding: const EdgeInsets.all(16),
                    itemCount: data.stories.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 16),
                    itemBuilder: (context, i) => _StoryCard(story: data.stories[i]),
                  ),
          );
        },
      ),
    );
  }
}

class _StoryCard extends StatelessWidget {
  const _StoryCard({required this.story});
  final Story story;

  @override
  Widget build(BuildContext context) {
    final s = story;
    return Card(
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => StoryScreen(slug: s.slug))),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          if (s.safeCover.isNotEmpty)
            AspectRatio(
              aspectRatio: 16 / 9,
              child: Image.network(s.safeCover, fit: BoxFit.cover, errorBuilder: (_, _, _) => const SizedBox.shrink()),
            ),
          Padding(
            padding: const EdgeInsets.all(14),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              if (s.tags.isNotEmpty)
                Text(s.tags.take(2).join(' · ').toUpperCase(), style: TextStyle(color: EvtixColors.gold, fontSize: 11, letterSpacing: 1)),
              const SizedBox(height: 4),
              Text(s.title, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
              if (s.excerpt.isNotEmpty) ...[
                const SizedBox(height: 6),
                Text(s.excerpt, maxLines: 3, overflow: TextOverflow.ellipsis, style: TextStyle(color: EvtixColors.paperMuted)),
              ],
              const SizedBox(height: 8),
              Text(storyDate(s.publishedAt), style: TextStyle(color: EvtixColors.paperMuted, fontSize: 12)),
            ]),
          ),
        ]),
      ),
    );
  }
}

/// One story. The body is drawn as plain text blocks, so nothing in it can run as code.
class StoryScreen extends StatefulWidget {
  const StoryScreen({super.key, required this.slug});
  final String slug;

  @override
  State<StoryScreen> createState() => _StoryScreenState();
}

class _StoryScreenState extends State<StoryScreen> {
  Future<Story>? _load;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _load ??= StoriesApi(EvtixScope.of(context).api.staffCall).bySlug(widget.slug);
  }

  @override
  Widget build(BuildContext context) {
    final open = EvtixScope.of(context).openUrl;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Story'),
        actions: [
          IconButton(
            key: const Key('story-share'),
            tooltip: 'Share on WhatsApp',
            icon: const Icon(Icons.share_outlined),
            onPressed: () async {
              final s = await _load;
              if (s != null) await open(whatsAppShare(storyShareText(s.title, s.slug)));
            },
          ),
        ],
      ),
      body: FutureBuilder<Story>(
        future: _load,
        builder: (context, snap) {
          if (snap.hasError) return Center(child: Text('This story is not available.', style: TextStyle(color: EvtixColors.paperMuted)));
          final s = snap.data;
          if (s == null) return const Center(child: CircularProgressIndicator());
          final byline = [if (s.authorName.isNotEmpty) s.authorName, storyDate(s.publishedAt)].where((x) => x.isNotEmpty).join(' · ');
          return ListView(
            key: const Key('story-body'),
            padding: const EdgeInsets.all(16),
            children: [
              if (s.tags.isNotEmpty)
                Wrap(spacing: 8, children: [
                  for (final t in s.tags)
                    ActionChip(
                      label: Text(t),
                      onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => StoriesScreen(tag: t))),
                    ),
                ]),
              const SizedBox(height: 8),
              Text(s.title, style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w800, height: 1.2)),
              const SizedBox(height: 6),
              Text(byline, style: TextStyle(color: EvtixColors.paperMuted)),
              if (s.safeCover.isNotEmpty) ...[
                const SizedBox(height: 16),
                ClipRRect(
                  borderRadius: BorderRadius.circular(14),
                  child: Image.network(s.safeCover, fit: BoxFit.cover, errorBuilder: (_, _, _) => const SizedBox.shrink()),
                ),
              ],
              const SizedBox(height: 16),
              for (final b in storyBlocks(s.body)) _block(b),
              if (s.event != null)
                Card(
                  child: ListTile(
                    key: const Key('story-event'),
                    leading: Icon(Icons.local_activity, color: EvtixColors.gold),
                    title: Text(s.event!.title),
                    subtitle: Text([storyDate(s.event!.startsAt), s.event!.venueName].where((x) => x.isNotEmpty).join(' · ')),
                    trailing: const Text('Tickets'),
                    onTap: () => Navigator.of(context).pushNamed(Routes.event, arguments: s.event!.slug),
                  ),
                ),
              if (s.artist != null)
                Card(
                  child: ListTile(
                    key: const Key('story-artist'),
                    leading: Icon(Icons.mic_external_on, color: EvtixColors.gold),
                    title: Text(s.artist!.name + (s.artist!.verified ? ' ✓' : '')),
                    subtitle: const Text('Follow for new shows'),
                    onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => ProfileScreen(kind: 'artist', slug: s.artist!.slug))),
                  ),
                ),
            ],
          );
        },
      ),
    );
  }

  Widget _block(StoryBlock b) {
    return switch (b.kind) {
      'h' => Padding(
          padding: const EdgeInsets.only(top: 12, bottom: 6),
          child: Text(b.text, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
        ),
      'li' => Padding(
          padding: const EdgeInsets.only(left: 8, bottom: 6),
          child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('•  ', style: TextStyle(color: EvtixColors.gold)),
            Expanded(child: Text(b.text, style: const TextStyle(fontSize: 16, height: 1.5))),
          ]),
        ),
      'quote' => Container(
          margin: const EdgeInsets.only(bottom: 12),
          padding: const EdgeInsets.only(left: 12),
          decoration: BoxDecoration(border: Border(left: BorderSide(color: EvtixColors.gold, width: 3))),
          child: Text(b.text, style: TextStyle(fontSize: 16, fontStyle: FontStyle.italic, color: EvtixColors.paperMuted)),
        ),
      _ => Padding(padding: const EdgeInsets.only(bottom: 12), child: Text(b.text, style: const TextStyle(fontSize: 16, height: 1.6))),
    };
  }
}
