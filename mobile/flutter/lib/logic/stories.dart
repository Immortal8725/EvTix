/// Azantix Stories: the blog, read in the app. Read-only; writing happens on the website.
library;

import 'links.dart';

String _s(Object? v) => v == null ? '' : '$v';

String storyPage(String slug) => '$publicSite/blog/${Uri.encodeComponent(slug)}';

String storyShareText(String title, String slug) => '$title\n${storyPage(slug)}';

class StoryEvent {
  const StoryEvent({required this.slug, required this.title, this.venueName = '', this.startsAt = ''});
  final String slug, title, venueName, startsAt;
}

class StoryArtist {
  const StoryArtist({required this.slug, required this.name, this.photoUrl = '', this.verified = false});
  final String slug, name, photoUrl;
  final bool verified;
}

class Story {
  const Story({
    required this.id,
    required this.slug,
    required this.title,
    this.excerpt = '',
    this.body = '',
    this.coverUrl = '',
    this.tags = const [],
    this.publishedAt = '',
    this.authorName = '',
    this.event,
    this.artist,
  });
  final String id, slug, title, excerpt, body, coverUrl, publishedAt, authorName;
  final List<String> tags;
  final StoryEvent? event;
  final StoryArtist? artist;

  /// Only https covers load; anything else is ignored.
  String get safeCover => coverUrl.startsWith('https://') ? coverUrl : '';

  factory Story.fromJson(Map<String, dynamic> j) {
    final e = j['event'];
    final a = j['artist'];
    return Story(
      id: _s(j['id']),
      slug: _s(j['slug']),
      title: _s(j['title']),
      excerpt: _s(j['excerpt']),
      body: _s(j['body']),
      coverUrl: _s(j['coverUrl']),
      tags: (j['tags'] is List) ? (j['tags'] as List).map(_s).toList() : const [],
      publishedAt: _s(j['publishedAt']),
      authorName: _s(j['authorName']),
      event: e is Map<String, dynamic> && _s(e['slug']).isNotEmpty
          ? StoryEvent(slug: _s(e['slug']), title: _s(e['title']), venueName: _s(e['venueName']), startsAt: _s(e['startsAt']))
          : null,
      artist: a is Map<String, dynamic> && _s(a['slug']).isNotEmpty
          ? StoryArtist(slug: _s(a['slug']), name: _s(a['name']), photoUrl: _s(a['photoUrl']), verified: a['verified'] == true)
          : null,
    );
  }
}

const _months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/// "2 November 2026", in South African time.
String storyDate(String iso) {
  final d = DateTime.tryParse(iso);
  if (d == null) return '';
  final sa = d.toUtc().add(const Duration(hours: 2));
  return '${sa.day} ${_months[sa.month - 1]} ${sa.year}';
}

/// One block of a story body. Markdown is parsed into plain blocks and drawn as text, never as HTML.
class StoryBlock {
  const StoryBlock(this.kind, this.text);
  final String kind; // h, p, li, quote
  final String text;
}

String _plain(String s) => s
    .replaceAll(RegExp(r'!\[[^\]]*\]\([^)]*\)'), '')
    .replaceAllMapped(RegExp(r'\[([^\]]+)\]\([^)]*\)'), (m) => m[1]!)
    .replaceAll(RegExp(r'\*\*|`'), '')
    .replaceAllMapped(RegExp(r'\*([^*]+)\*'), (m) => m[1]!)
    .trim();

List<StoryBlock> storyBlocks(String md) {
  final out = <StoryBlock>[];
  final para = <String>[];
  void flush() {
    if (para.isNotEmpty) out.add(StoryBlock('p', _plain(para.join(' '))));
    para.clear();
  }

  for (final raw in md.replaceAll('\r\n', '\n').split('\n')) {
    final line = raw.trimRight();
    RegExpMatch? m;
    if (line.trim().isEmpty) {
      flush();
    } else if ((m = RegExp(r'^#{1,3}\s+(.*)$').firstMatch(line)) != null) {
      flush();
      out.add(StoryBlock('h', _plain(m![1]!)));
    } else if ((m = RegExp(r'^>\s?(.*)$').firstMatch(line)) != null) {
      flush();
      out.add(StoryBlock('quote', _plain(m![1]!)));
    } else if ((m = RegExp(r'^\s*(?:[-*]|\d+[.)])\s+(.*)$').firstMatch(line)) != null) {
      flush();
      out.add(StoryBlock('li', _plain(m![1]!)));
    } else {
      para.add(line.trim());
    }
  }
  flush();
  return out.where((b) => b.text.isNotEmpty).toList();
}

class StoriesApi {
  StoriesApi(this.call);
  final Future<Map<String, dynamic>> Function(String method, String path, {Object? body}) call;

  Future<({List<Story> stories, bool hasMore})> list({String? tag, int page = 0}) async {
    final q = <String, String>{if (tag != null && tag.isNotEmpty) 'tag': tag, if (page > 0) 'page': '$page'};
    final path = Uri(path: '/api/v1/blog', queryParameters: q.isEmpty ? null : q).toString();
    final j = await call('GET', path);
    final posts = (j['posts'] is List) ? (j['posts'] as List).whereType<Map<String, dynamic>>().map(Story.fromJson).toList() : <Story>[];
    return (stories: posts, hasMore: j['hasMore'] == true);
  }

  Future<Story> bySlug(String slug) async => Story.fromJson(await call('GET', '/api/v1/blog/posts/${Uri.encodeComponent(slug)}'));
}
