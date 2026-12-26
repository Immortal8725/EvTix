import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../api/models.dart';
import '../logic/home_parity.dart';
import '../logic/money.dart';
import '../logic/share_actions.dart';
import '../routes.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';
import 'home_stories_strip.dart';

const _savedPostsKey = 'azantix.savedPosts';

/// Full-bleed media that keeps the photo's natural aspect ratio (no horizontal cropping),
/// capped so very tall photos do not take over the feed.
class NaturalMedia extends StatelessWidget {
  const NaturalMedia({
    super.key,
    required this.url,
    required this.title,
    this.video = false,
    this.maxHeight = 520,
  });
  final String url;
  final String title;
  final bool video;
  final double maxHeight;

  @override
  Widget build(BuildContext context) {
    final image = parityImage(url);
    if (image == null) {
      if (video) {
        return Container(
          height: 220,
          color: const Color(0xFF000000),
          alignment: Alignment.center,
          child: const Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(
                Icons.play_circle_outline,
                color: Color(0xFFF5F2EB),
                size: 56,
              ),
              SizedBox(height: 6),
              Text('Video post', style: TextStyle(color: Color(0xFFF5F2EB))),
            ],
          ),
        );
      }
      return const SizedBox.shrink();
    }
    return Container(
      width: double.infinity,
      color: EvtixColors.card,
      alignment: Alignment.center,
      constraints: BoxConstraints(maxHeight: maxHeight),
      child: Image(
        image: image,
        width: double.infinity,
        fit: BoxFit.contain,
        errorBuilder: (_, _, _) => EventPlaceholder(title, height: 200),
      ),
    );
  }
}

/// Shared icon action bar: Like, Comment, Repost, Send to / Share, Save.
class FeedActionBar extends StatelessWidget {
  const FeedActionBar({
    super.key,
    required this.idPrefix,
    required this.liked,
    required this.likeCount,
    required this.commentCount,
    required this.saved,
    required this.onLike,
    required this.onComment,
    required this.onRepost,
    required this.onSend,
    required this.onSave,
    this.repostCount = 0,
    this.reposted = false,
  });

  final String idPrefix;
  final bool liked, saved, reposted;
  final int likeCount, commentCount, repostCount;
  final VoidCallback onLike, onComment, onRepost, onSend, onSave;

  Widget _btn(
    String name,
    String tooltip,
    IconData icon,
    VoidCallback onTap, {
    bool active = false,
    int count = 0,
  }) {
    final color = active ? EvtixColors.action : EvtixColors.paper;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        IconButton(
          key: Key('$idPrefix-$name'),
          tooltip: tooltip,
          visualDensity: VisualDensity.compact,
          icon: Icon(icon, color: color, size: 26),
          onPressed: onTap,
        ),
        if (count > 0)
          Padding(
            padding: const EdgeInsets.only(right: 4),
            child: Text(
              count > 999 ? '999+' : '$count',
              style: TextStyle(
                color: EvtixColors.paperMuted,
                fontSize: 12,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
      ],
    );
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 4),
      child: Row(
        children: [
          _btn(
            'like',
            liked ? 'Unlike' : 'Like',
            liked ? Icons.favorite : Icons.favorite_border,
            onLike,
            active: liked,
            count: likeCount,
          ),
          _btn(
            'comment',
            'Comment',
            Icons.mode_comment_outlined,
            onComment,
            count: commentCount,
          ),
          _btn(
            'repost',
            reposted ? 'Reposted' : 'Repost',
            Icons.repeat,
            onRepost,
            active: reposted,
            count: repostCount,
          ),
          _btn('send', 'Send to', Icons.send_outlined, onSend),
          const Spacer(),
          _btn(
            'save',
            saved ? 'Saved' : 'Save',
            saved ? Icons.bookmark : Icons.bookmark_border,
            onSave,
            active: saved,
          ),
        ],
      ),
    );
  }
}

/// Shared full-bleed card shell used by Social Post and Event cards.
class FeedCardShell extends StatelessWidget {
  const FeedCardShell({super.key, required this.children});
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 14),
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: EvtixColors.bg,
        border: Border(bottom: BorderSide(color: EvtixColors.line)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: children,
      ),
    );
  }
}

void _snack(BuildContext context, String text) {
  ScaffoldMessenger.maybeOf(context)
      ?.showSnackBar(SnackBar(content: Text(text)));
}

bool _requireSignIn(BuildContext context, String reason) {
  if (EvtixScope.of(context).session.signedIn) return true;
  _snack(context, 'Sign in to $reason.');
  Navigator.of(context).pushNamed(Routes.signIn);
  return false;
}

Future<void> showFeedComments(
  BuildContext context, {
  required String path,
  required String title,
}) async {
  final api = EvtixScope.of(context).api;
  final signedIn = EvtixScope.of(context).session.signedIn;
  await showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: EvtixColors.card,
    builder: (sheetContext) => _CommentsSheet(
      load: () => api.staffCall('GET', path),
      post: (body) => api.staffCall('POST', path, body: {'body': body}),
      signedIn: signedIn,
      title: title,
    ),
  );
}

class _CommentsSheet extends StatefulWidget {
  const _CommentsSheet({
    required this.load,
    required this.post,
    required this.signedIn,
    required this.title,
  });
  final Future<Map<String, dynamic>> Function() load;
  final Future<Map<String, dynamic>> Function(String body) post;
  final bool signedIn;
  final String title;

  @override
  State<_CommentsSheet> createState() => _CommentsSheetState();
}

class _CommentsSheetState extends State<_CommentsSheet> {
  List<FeedComment>? _comments;
  var _error = '';
  var _sending = false;
  final _draft = TextEditingController();

  @override
  void initState() {
    super.initState();
    _reload();
  }

  @override
  void dispose() {
    _draft.dispose();
    super.dispose();
  }

  Future<void> _reload() async {
    try {
      final j = await widget.load();
      if (mounted) setState(() => _comments = parseComments(j));
    } catch (_) {
      if (mounted) {
        setState(() {
          _comments = const [];
          _error = 'Could not load comments.';
        });
      }
    }
  }

  Future<void> _send() async {
    final body = _draft.text.trim();
    if (body.isEmpty || _sending) return;
    setState(() => _sending = true);
    try {
      await widget.post(body);
      _draft.clear();
      await _reload();
    } catch (_) {
      if (mounted) _snack(context, 'Could not post your comment. Try again.');
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final comments = _comments;
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SafeArea(
        child: SizedBox(
          height: MediaQuery.sizeOf(context).height * 0.6,
          child: Column(
            children: [
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 14, 16, 6),
                child: Row(
                  children: [
                    Expanded(
                      child: Text(
                        'Comments',
                        style: TextStyle(
                          color: EvtixColors.paper,
                          fontWeight: FontWeight.w800,
                          fontSize: 18,
                        ),
                      ),
                    ),
                    IconButton(
                      tooltip: 'Close comments',
                      icon: const Icon(Icons.close),
                      onPressed: () => Navigator.of(context).pop(),
                    ),
                  ],
                ),
              ),
              Expanded(
                child: comments == null
                    ? const Center(child: CircularProgressIndicator())
                    : comments.isEmpty
                    ? Center(
                        child: Text(
                          _error.isEmpty
                              ? 'No comments yet. Be the first to comment.'
                              : _error,
                          style: TextStyle(color: EvtixColors.paperMuted),
                        ),
                      )
                    : ListView.builder(
                        padding: const EdgeInsets.symmetric(horizontal: 16),
                        itemCount: comments.length,
                        itemBuilder: (_, i) => Padding(
                          padding: const EdgeInsets.symmetric(vertical: 6),
                          child: Text.rich(
                            TextSpan(
                              children: [
                                TextSpan(
                                  text: '${comments[i].author}  ',
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                                TextSpan(text: comments[i].body),
                              ],
                            ),
                          ),
                        ),
                      ),
              ),
              if (widget.signedIn)
                Padding(
                  padding: const EdgeInsets.fromLTRB(12, 6, 12, 10),
                  child: Row(
                    children: [
                      Expanded(
                        child: TextField(
                          key: const Key('feed-comment-input'),
                          controller: _draft,
                          maxLength: 500,
                          decoration: const InputDecoration(
                            hintText: 'Add a comment',
                            counterText: '',
                            isDense: true,
                          ),
                          onSubmitted: (_) => _send(),
                        ),
                      ),
                      IconButton(
                        key: const Key('feed-comment-send'),
                        tooltip: 'Post comment',
                        icon: Icon(Icons.send, color: EvtixColors.action),
                        onPressed: _sending ? null : _send,
                      ),
                    ],
                  ),
                )
              else
                Padding(
                  padding: const EdgeInsets.all(12),
                  child: Text(
                    'Sign in to join the conversation.',
                    style: TextStyle(color: EvtixColors.paperMuted),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Social Post card on the unified Home feed.
class SocialPostCard extends StatefulWidget {
  const SocialPostCard({super.key, required this.post});
  final FeedPost post;

  @override
  State<SocialPostCard> createState() => _SocialPostCardState();
}

class _SocialPostCardState extends State<SocialPostCard> {
  var _saved = false;
  var _reposted = false;

  FeedPost get p => widget.post;

  @override
  void initState() {
    super.initState();
    SharedPreferences.getInstance()
        .then((prefs) {
          if (mounted) {
            setState(
              () => _saved = (prefs.getStringList(_savedPostsKey) ?? const [])
                  .contains(p.id),
            );
          }
        })
        .catchError((_) {});
  }

  Future<void> _like() async {
    if (!_requireSignIn(context, 'like posts')) return;
    final before = p.likedByMe;
    setState(() {
      p.likedByMe = !before;
      p.likeCount += before ? -1 : 1;
    });
    try {
      final j = await EvtixScope.of(context).api
          .staffCall('POST', '/api/v1/posts/${p.id}/like');
      if (!mounted) return;
      setState(() {
        if (j.containsKey('liked')) p.likedByMe = j['liked'] == true;
        final total = j['totalReactions'] ?? j['likeCount'];
        if (total is num) p.likeCount = total.toInt();
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        p.likedByMe = before;
        p.likeCount += before ? 1 : -1;
      });
      _snack(context, 'Could not update your like. Try again.');
    }
  }

  Future<void> _repost() async {
    if (!_requireSignIn(context, 'repost')) return;
    try {
      await EvtixScope.of(context).api.staffCall(
        'POST',
        '/api/v1/posts/${p.id}/repost',
        body: <String, dynamic>{},
      );
      if (!mounted) return;
      setState(() {
        if (!_reposted) p.repostCount++;
        _reposted = true;
      });
      _snack(context, 'Reposted to your feed.');
    } catch (_) {
      if (mounted) _snack(context, 'Could not repost. Try again.');
    }
  }

  Future<void> _toggleSave() async {
    setState(() => _saved = !_saved);
    try {
      final prefs = await SharedPreferences.getInstance();
      final list = (prefs.getStringList(_savedPostsKey) ?? <String>[]).toSet();
      _saved ? list.add(p.id) : list.remove(p.id);
      await prefs.setStringList(_savedPostsKey, list.toList());
    } catch (_) {}
    if (mounted) {
      _snack(context, _saved ? 'Saved on this device.' : 'Removed from saved.');
    }
  }

  void _comments() => showFeedComments(
    context,
    path: '/api/v1/posts/${p.id}/comments',
    title: 'Comments',
  );

  @override
  Widget build(BuildContext context) {
    final lines = postAuthorLines(p.authorName, p.authorHandle);
    final avatar = parityImage(p.authorAvatarUrl);
    final sub = [
      if (lines.showHandle) '@${lines.handle}',
      if (p.shopName.isNotEmpty) p.shopName,
      if (p.city.isNotEmpty) p.city,
    ].join(' · ');
    final media = p.safeImage;
    return FeedCardShell(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
          child: Row(
            children: [
              CircleAvatar(
                radius: 18,
                backgroundColor: EvtixColors.card,
                backgroundImage: avatar,
                child: avatar == null
                    ? Text(
                        lines.primary.replaceFirst('@', '').isEmpty
                            ? 'A'
                            : lines.primary
                                  .replaceFirst('@', '')[0]
                                  .toUpperCase(),
                        style: TextStyle(
                          color: EvtixColors.gold,
                          fontWeight: FontWeight.w800,
                        ),
                      )
                    : null,
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      lines.primary,
                      key: Key('post-author-${p.id}'),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: EvtixColors.paper,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    if (sub.isNotEmpty)
                      Text(
                        sub,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: EvtixColors.paperMuted,
                          fontSize: 12,
                        ),
                      ),
                  ],
                ),
              ),
            ],
          ),
        ),
        if (media.isNotEmpty || p.videoUrl.isNotEmpty)
          NaturalMedia(
            url: media,
            title: lines.primary,
            video: media.isEmpty && p.videoUrl.isNotEmpty,
          ),
        FeedActionBar(
          idPrefix: 'post-${p.id}',
          liked: p.likedByMe,
          likeCount: p.likeCount,
          commentCount: p.commentCount,
          repostCount: p.repostCount,
          reposted: _reposted,
          saved: _saved,
          onLike: _like,
          onComment: _comments,
          onRepost: _repost,
          onSend: () => sharePlain(
            '${p.caption.trim().isEmpty ? 'See this post on Azantix' : p.caption.trim()}\n${siteUrl('/posts/${p.id}')}',
          ),
          onSave: _toggleSave,
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(14, 0, 14, 12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (p.caption.trim().isNotEmpty)
                Text.rich(
                  TextSpan(
                    children: [
                      TextSpan(
                        text:
                            '${lines.showHandle ? '@${lines.handle}' : lines.primary} ',
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                      TextSpan(text: p.caption.trim()),
                    ],
                  ),
                  style: TextStyle(color: EvtixColors.paper),
                ),
              if (p.repostPreview.isNotEmpty)
                Padding(
                  padding: const EdgeInsets.only(top: 6),
                  child: Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      border: Border.all(color: EvtixColors.line),
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: Row(
                      children: [
                        Icon(Icons.repeat, size: 16, color: EvtixColors.gold),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Text(
                            p.repostPreview,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(color: EvtixColors.paperMuted),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              InkWell(
                onTap: _comments,
                child: Padding(
                  padding: const EdgeInsets.only(top: 6),
                  child: Text(
                    commentLinkLabel(p.commentCount),
                    style: TextStyle(
                      color: EvtixColors.paperMuted,
                      fontSize: 13,
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

/// Event card on the unified Home feed, sharing the Social Post layout and action bar.
class EventFeedCard extends StatefulWidget {
  const EventFeedCard({
    super.key,
    required this.event,
    required this.price,
    this.engagement,
    this.distance,
  });
  final EvtixEvent event;
  final String price;
  final EventEngagement? engagement;
  final String? distance;

  @override
  State<EventFeedCard> createState() => _EventFeedCardState();
}

class _EventFeedCardState extends State<EventFeedCard> {
  var _reposted = false;
  EventEngagement get e => widget.engagement ?? _fallback;
  final _fallback = EventEngagement();

  EvtixEvent get ev => widget.event;

  void _open() =>
      Navigator.of(context).pushNamed(Routes.event, arguments: ev.slug);

  Future<void> _engage(String kind) async {
    if (!_requireSignIn(
      context,
      kind == 'SAVE' ? 'save events' : 'like events',
    )) {
      return;
    }
    final wasLiked = e.liked, wasSaved = e.saved;
    setState(() {
      if (kind == 'LIKE') {
        e.liked = !wasLiked;
        e.likeCount += wasLiked ? -1 : 1;
      } else {
        e.saved = !wasSaved;
        e.saveCount += wasSaved ? -1 : 1;
      }
    });
    try {
      final j = await EvtixScope.of(context).api.staffCall(
        'POST',
        '/api/v1/events/${ev.id}/engage',
        body: {'kind': kind},
      );
      if (!mounted) return;
      if (j.containsKey('liked') || j.containsKey('saved')) {
        setState(() {
          final fresh = EventEngagement.fromJson(j);
          e
            ..liked = fresh.liked
            ..saved = fresh.saved
            ..likeCount = j['likeCount'] is num ? fresh.likeCount : e.likeCount
            ..saveCount = j['saveCount'] is num ? fresh.saveCount : e.saveCount;
        });
      }
    } catch (_) {
      if (!mounted) return;
      setState(() {
        e.liked = wasLiked;
        e.saved = wasSaved;
      });
      _snack(context, 'Could not update. Try again.');
    }
  }

  Future<void> _repost() async {
    if (!_requireSignIn(context, 'repost')) return;
    try {
      await EvtixScope.of(context).api
          .staffCall('POST', '/api/v1/posts/repost', body: {'eventId': ev.id});
      if (!mounted) return;
      setState(() => _reposted = true);
      _snack(context, 'Reposted ${ev.title} to your feed.');
    } catch (_) {
      if (mounted) _snack(context, 'Could not repost. Try again.');
    }
  }

  void _comments() => showFeedComments(
    context,
    path: '/api/v1/events/${ev.id}/comments',
    title: ev.title,
  );

  @override
  Widget build(BuildContext context) {
    final poster = ev.posterUrl;
    return FeedCardShell(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
          child: Row(
            children: [
              CircleAvatar(
                radius: 18,
                backgroundColor: EvtixColors.card,
                child: Icon(
                  Icons.local_activity_outlined,
                  color: EvtixColors.gold,
                  size: 20,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      ev.title,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: EvtixColors.paper,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    Text(
                      [ev.city, 'Event'].where((s) => s.isNotEmpty).join(' · '),
                      style: TextStyle(
                        color: EvtixColors.paperMuted,
                        fontSize: 12,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        InkWell(
          key: Key('event-card-${ev.id}'),
          onTap: _open,
          child: poster.trim().isEmpty
              ? EventPlaceholder(ev.title, height: 220)
              : NaturalMedia(url: poster, title: ev.title),
        ),
        FeedActionBar(
          idPrefix: 'event-${ev.id}',
          liked: e.liked,
          likeCount: e.likeCount,
          commentCount: e.commentCount,
          reposted: _reposted,
          saved: e.saved,
          onLike: () => _engage('LIKE'),
          onComment: _comments,
          onRepost: _repost,
          onSend: () => sharePlain(
            '${ev.title}\n${siteUrl('/events/${Uri.encodeComponent(ev.slug)}')}',
          ),
          onSave: () => _engage('SAVE'),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(14, 0, 14, 12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              InkWell(
                onTap: _open,
                child: Text(
                  ev.title,
                  style: TextStyle(
                    color: EvtixColors.paper,
                    fontWeight: FontWeight.w700,
                    fontSize: 16,
                  ),
                ),
              ),
              const SizedBox(height: 2),
              Text(
                '${ev.venueName} · ${whenLabel(ev.startDateTime)}',
                style: TextStyle(color: EvtixColors.paperMuted),
              ),
              const SizedBox(height: 6),
              Row(
                children: [
                  Expanded(
                    child: Text(
                      widget.price,
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                  ),
                  TextButton(
                    key: Key('event-tickets-${ev.id}'),
                    onPressed: _open,
                    child: Text(
                      'Get tickets',
                      style: TextStyle(
                        color: EvtixColors.gold,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                ],
              ),
              if (widget.distance != null)
                Text(
                  widget.distance!,
                  style: TextStyle(
                    color: EvtixColors.gold,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              if (ev.interestedCount > 0)
                Text(
                  '${ev.interestedCount} interested',
                  style: TextStyle(color: EvtixColors.paperMuted),
                ),
              InkWell(
                onTap: _comments,
                child: Padding(
                  padding: const EdgeInsets.only(top: 4),
                  child: Text(
                    commentLinkLabel(e.commentCount),
                    style: TextStyle(
                      color: EvtixColors.paperMuted,
                      fontSize: 13,
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
