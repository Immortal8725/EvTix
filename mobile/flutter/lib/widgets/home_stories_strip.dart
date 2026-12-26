import 'dart:convert';

import 'package:flutter/material.dart';

import '../logic/home_parity.dart';
import '../routes.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../widgets/photos.dart';

/// Decodes https and data:image URLs into an image provider.
ImageProvider? parityImage(String url) {
  final u = url.trim();
  if (u.startsWith('https://')) return netImage(u);
  if (u.startsWith('data:image/')) {
    final comma = u.indexOf(',');
    if (comma < 0 || !u.substring(0, comma).contains('base64')) return null;
    try {
      return MemoryImage(base64Decode(u.substring(comma + 1)));
    } catch (_) {
      return null;
    }
  }
  return null;
}

/// Horizontal Home Stories strip (GET /api/v1/stories), grouped by author.
/// Hidden when there are no live stories, so Home stays clean.
class HomeStoriesStrip extends StatefulWidget {
  const HomeStoriesStrip({super.key, this.reloadKey = 0});

  /// Change to reload (pull to refresh).
  final int reloadKey;

  @override
  State<HomeStoriesStrip> createState() => _HomeStoriesStripState();
}

class _HomeStoriesStripState extends State<HomeStoriesStrip> {
  List<StoryGroup> _groups = const [];
  var _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    _load();
  }

  @override
  void didUpdateWidget(covariant HomeStoriesStrip oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.reloadKey != widget.reloadKey) _load();
  }

  Future<void> _load() async {
    try {
      final j = await EvtixScope.of(context).api
          .staffCall('GET', '/api/v1/stories');
      if (!mounted) return;
      setState(() => _groups = groupStoriesByAuthor(parseHomeStories(j)));
    } catch (_) {
      // Stories are optional on Home.
    }
  }

  void _open(int index) {
    Navigator.of(context).push(
      PageRouteBuilder<void>(
        opaque: true,
        pageBuilder: (_, _, _) =>
            StoryViewerScreen(groups: _groups, initialGroup: index),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (_groups.isEmpty) return const SizedBox.shrink();
    return SizedBox(
      key: const Key('home-stories-strip'),
      height: 104,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(vertical: 6),
        itemCount: _groups.length,
        separatorBuilder: (_, _) => const SizedBox(width: 12),
        itemBuilder: (context, i) {
          final g = _groups[i];
          final s = g.first;
          final avatar =
              parityImage(s.safeAvatar) ?? parityImage(s.safeImageUrl);
          final name = g.isOwner
              ? 'Your story'
              : (s.displayName.trim().isEmpty
                    ? s.authorLabel
                    : s.displayName.trim());
          return Semantics(
            button: true,
            label:
                'View story by ${s.authorLabel}${g.isRecurring ? ', recurring' : ''}',
            child: InkWell(
              key: Key('home-story-${g.userId}'),
              borderRadius: BorderRadius.circular(12),
              onTap: () => _open(i),
              child: SizedBox(
                width: 72,
                child: Column(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(2.5),
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        gradient: LinearGradient(
                          colors: g.isRecurring
                              ? const [
                                  EvtixColors.action,
                                  EvtixColors.actionHover,
                                ]
                              : const [Color(0xFFC5A880), Color(0xFFE3D3B4)],
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                        ),
                      ),
                      child: Container(
                        padding: const EdgeInsets.all(2),
                        decoration: BoxDecoration(
                          shape: BoxShape.circle,
                          color: EvtixColors.bg,
                        ),
                        child: CircleAvatar(
                          radius: 28,
                          backgroundColor: EvtixColors.card,
                          backgroundImage: avatar,
                          child: avatar == null
                              ? Text(
                                  name.replaceFirst('@', '').isEmpty
                                      ? 'A'
                                      : name
                                            .replaceFirst('@', '')[0]
                                            .toUpperCase(),
                                  style: TextStyle(
                                    color: EvtixColors.gold,
                                    fontWeight: FontWeight.w800,
                                    fontSize: 20,
                                  ),
                                )
                              : null,
                        ),
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(color: EvtixColors.paper, fontSize: 12),
                    ),
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}

/// Fullscreen Story viewer: image or caption, author handle, age and expiry / recurring badge.
class StoryViewerScreen extends StatefulWidget {
  const StoryViewerScreen({
    super.key,
    required this.groups,
    this.initialGroup = 0,
  });
  final List<StoryGroup> groups;
  final int initialGroup;

  @override
  State<StoryViewerScreen> createState() => _StoryViewerScreenState();
}

class _StoryViewerScreenState extends State<StoryViewerScreen> {
  late int _g = widget.initialGroup;
  var _i = 0;

  StoryGroup get group => widget.groups[_g];
  HomeStory get story => group.stories[_i.clamp(0, group.stories.length - 1)];

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _recordView());
  }

  void _recordView() {
    if (!mounted) return;
    final scope = EvtixScope.of(context);
    if (!scope.session.signedIn) return;
    scope.api
        .staffCall('POST', '/api/v1/stories/${story.id}/view')
        .catchError((_) => <String, dynamic>{});
  }

  void _next() {
    if (_i < group.stories.length - 1) {
      setState(() => _i++);
    } else if (_g < widget.groups.length - 1) {
      setState(() {
        _g++;
        _i = 0;
      });
    } else {
      Navigator.of(context).maybePop();
      return;
    }
    _recordView();
  }

  void _prev() {
    if (_i > 0) {
      setState(() => _i--);
    } else if (_g > 0) {
      setState(() {
        _g--;
        _i = widget.groups[_g].stories.length - 1;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = story;
    final image = parityImage(s.safeImageUrl);
    final avatar = parityImage(s.safeAvatar);
    final age = storyAge(
      s.lastPublishedAt.isNotEmpty ? s.lastPublishedAt : s.createdAt,
    );
    return Scaffold(
      key: const Key('story-viewer'),
      backgroundColor: const Color(0xFF121212),
      body: SafeArea(
        child: GestureDetector(
          onHorizontalDragEnd: (d) {
            final v = d.primaryVelocity ?? 0;
            if (v < -200) _next();
            if (v > 200) _prev();
          },
          onVerticalDragEnd: (d) {
            if ((d.primaryVelocity ?? 0) > 300) {
              Navigator.of(context).maybePop();
            }
          },
          child: Stack(
            children: [
              Positioned.fill(
                child: image != null
                    ? Image(
                        image: image,
                        fit: BoxFit.contain,
                        errorBuilder: (_, _, _) => _captionOnly(s),
                      )
                    : _captionOnly(s),
              ),
              // Tap zones: left third goes back, the rest goes forward.
              Positioned.fill(
                child: Row(
                  children: [
                    Expanded(
                      child: GestureDetector(
                        behavior: HitTestBehavior.translucent,
                        onTap: _prev,
                        child: const SizedBox.expand(),
                      ),
                    ),
                    Expanded(
                      flex: 2,
                      child: GestureDetector(
                        behavior: HitTestBehavior.translucent,
                        onTap: _next,
                        child: const SizedBox.expand(),
                      ),
                    ),
                  ],
                ),
              ),
              Positioned(
                top: 8,
                left: 12,
                right: 4,
                child: Column(
                  children: [
                    Row(
                      children: [
                        for (var k = 0; k < group.stories.length; k++)
                          Expanded(
                            child: Container(
                              height: 3,
                              margin: const EdgeInsets.symmetric(horizontal: 2),
                              decoration: BoxDecoration(
                                color: k <= _i
                                    ? const Color(0xFFF5F2EB)
                                    : const Color(0x55F5F2EB),
                                borderRadius: BorderRadius.circular(2),
                              ),
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        CircleAvatar(
                          radius: 18,
                          backgroundColor: const Color(0xFF1E1E1E),
                          backgroundImage: avatar,
                          child: avatar == null
                              ? const Icon(
                                  Icons.person_outline,
                                  color: Color(0xFFC5A880),
                                )
                              : null,
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Flexible(
                                    child: Text(
                                      s.authorLabel,
                                      key: const Key('story-viewer-author'),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        color: Color(0xFFF5F2EB),
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ),
                                  if (age.isNotEmpty) ...[
                                    const SizedBox(width: 6),
                                    Text(
                                      age,
                                      style: const TextStyle(
                                        color: Color(0xFFA3A098),
                                        fontSize: 12,
                                      ),
                                    ),
                                  ],
                                ],
                              ),
                              const SizedBox(height: 2),
                              Container(
                                key: const Key('story-viewer-badge'),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 8,
                                  vertical: 2,
                                ),
                                decoration: BoxDecoration(
                                  color: s.isRecurring
                                      ? EvtixColors.action
                                      : const Color(0x33C5A880),
                                  borderRadius: BorderRadius.circular(999),
                                ),
                                child: Row(
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Icon(
                                      s.isRecurring
                                          ? Icons.repeat
                                          : Icons.schedule,
                                      size: 12,
                                      color: s.isRecurring
                                          ? const Color(0xFF121212)
                                          : const Color(0xFFC5A880),
                                    ),
                                    const SizedBox(width: 4),
                                    Text(
                                      storyBadge(s),
                                      style: TextStyle(
                                        color: s.isRecurring
                                            ? const Color(0xFF121212)
                                            : const Color(0xFFC5A880),
                                        fontSize: 11,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                        IconButton(
                          key: const Key('story-viewer-close'),
                          tooltip: 'Close story',
                          icon: const Icon(
                            Icons.close,
                            color: Color(0xFFF5F2EB),
                          ),
                          onPressed: () => Navigator.of(context).maybePop(),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              if (image != null && s.caption.trim().isNotEmpty ||
                  s.linkedEventSlug.isNotEmpty)
                Positioned(
                  left: 16,
                  right: 16,
                  bottom: 24,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (image != null && s.caption.trim().isNotEmpty)
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 12,
                            vertical: 8,
                          ),
                          decoration: BoxDecoration(
                            color: const Color(0xAA121212),
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: Text(
                            s.caption.trim(),
                            key: const Key('story-viewer-caption'),
                            style: const TextStyle(
                              color: Color(0xFFF5F2EB),
                              fontSize: 16,
                            ),
                          ),
                        ),
                      if (s.linkedEventSlug.isNotEmpty) ...[
                        const SizedBox(height: 8),
                        FilledButton.icon(
                          style: FilledButton.styleFrom(
                            backgroundColor: EvtixColors.action,
                            foregroundColor: const Color(0xFF121212),
                          ),
                          onPressed: () => Navigator.of(context).pushNamed(
                            Routes.event,
                            arguments: s.linkedEventSlug,
                          ),
                          icon: const Icon(Icons.local_activity_outlined),
                          label: Text(
                            s.linkedEventTitle.isEmpty
                                ? 'View event'
                                : s.linkedEventTitle,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _captionOnly(HomeStory s) {
    return Container(
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          colors: [Color(0xFF1E1E1E), Color(0xFF121212)],
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
        ),
      ),
      alignment: Alignment.center,
      padding: const EdgeInsets.fromLTRB(28, 120, 28, 120),
      child: Text(
        s.caption.trim().isEmpty ? 'Story' : s.caption.trim(),
        key: const Key('story-viewer-caption'),
        textAlign: TextAlign.center,
        style: const TextStyle(
          color: Color(0xFFF5F2EB),
          fontSize: 26,
          fontWeight: FontWeight.w700,
          height: 1.3,
        ),
      ),
    );
  }
}
