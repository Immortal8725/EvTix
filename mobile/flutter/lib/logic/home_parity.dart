/// Home parity with the Azantix website: 24h / recurring Stories strip, the unified
/// Home feed (Social Post cards and Event cards) and the separated Services & Shops links.
library;

String _s(Object? v) => v == null ? '' : '$v';
int _i(Object? v) => v is num ? v.toInt() : int.tryParse(_s(v)) ?? 0;
bool _b(Object? v) => v == true;

/// Only https images and inline data: images are shown.
bool safeImageUrlOf(String url) {
  final u = url.trim();
  return u.startsWith('https://') || u.startsWith('data:image/');
}

// ---------------------------------------------------------------- Stories

class HomeStory {
  const HomeStory({
    required this.id,
    required this.userId,
    this.imageUrl = '',
    this.caption = '',
    this.backgroundStyle = '',
    this.handle = '',
    this.displayName = '',
    this.avatarUrl = '',
    this.isRecurring = false,
    this.recurrenceRule = 'NONE',
    this.recurrenceDays = '',
    this.expiresAt = '',
    this.createdAt = '',
    this.lastPublishedAt = '',
    this.linkedEventSlug = '',
    this.linkedEventTitle = '',
    this.isOwner = false,
  });

  final String id,
      userId,
      imageUrl,
      caption,
      backgroundStyle,
      handle,
      displayName,
      avatarUrl;
  final bool isRecurring, isOwner;
  final String recurrenceRule,
      recurrenceDays,
      expiresAt,
      createdAt,
      lastPublishedAt;
  final String linkedEventSlug, linkedEventTitle;

  String get safeImageUrl => safeImageUrlOf(imageUrl) ? imageUrl.trim() : '';
  String get safeAvatar => safeImageUrlOf(avatarUrl) ? avatarUrl.trim() : '';

  /// "@handle" when there is one, otherwise the display name.
  String get authorLabel {
    final h = handle.trim().replaceFirst(RegExp(r'^@+'), '');
    if (h.isNotEmpty) return '@$h';
    return displayName.trim().isEmpty ? 'Azantix member' : displayName.trim();
  }

  factory HomeStory.fromJson(Map<String, dynamic> j) {
    final ev = j['linkedEvent'];
    return HomeStory(
      id: _s(j['id']),
      userId: _s(j['userId']),
      imageUrl: _s(j['imageUrl']),
      caption: _s(j['caption']),
      backgroundStyle: _s(j['backgroundStyle']),
      handle: _s(j['handle']),
      displayName: _s(j['displayName']),
      avatarUrl: _s(j['avatarUrl']),
      isRecurring: _b(j['isRecurring']),
      recurrenceRule: _s(j['recurrenceRule']).isEmpty
          ? 'NONE'
          : _s(j['recurrenceRule']),
      recurrenceDays: j['recurrenceDays'] is List
          ? (j['recurrenceDays'] as List).map(_s).join(',')
          : _s(j['recurrenceDays']),
      expiresAt: _s(j['expiresAt']),
      createdAt: _s(j['createdAt']),
      lastPublishedAt: _s(j['lastPublishedAt']),
      linkedEventSlug: ev is Map ? _s(ev['slug']) : '',
      linkedEventTitle: ev is Map ? _s(ev['title']) : '',
      isOwner: _b(j['isOwner']),
    );
  }
}

List<HomeStory> parseHomeStories(Map<String, dynamic> j) {
  final rows = j['stories'];
  if (rows is! List) return const [];
  return rows
      .whereType<Map>()
      .map((m) => HomeStory.fromJson(Map<String, dynamic>.from(m)))
      .where((s) => s.id.isNotEmpty)
      .toList();
}

class StoryGroup {
  StoryGroup({required this.userId, required this.stories});
  final String userId;
  final List<HomeStory> stories;
  HomeStory get first => stories.first;
  bool get isRecurring => stories.any((s) => s.isRecurring);
  bool get isOwner => stories.any((s) => s.isOwner);
}

/// Groups stories by author, keeping feed order of each author's first story.
/// Inside a group, stories play oldest first, like the website.
List<StoryGroup> groupStoriesByAuthor(List<HomeStory> stories) {
  final groups = <String, StoryGroup>{};
  for (final s in stories) {
    final key = s.userId.isEmpty ? s.id : s.userId;
    (groups[key] ??= StoryGroup(userId: key, stories: [])).stories.add(s);
  }
  for (final g in groups.values) {
    g.stories.sort((a, b) => a.createdAt.compareTo(b.createdAt));
  }
  return groups.values.toList();
}

const _dayOrder = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
const _dayShort = {
  'MON': 'Mon',
  'TUE': 'Tue',
  'WED': 'Wed',
  'THU': 'Thu',
  'FRI': 'Fri',
  'SAT': 'Sat',
  'SUN': 'Sun',
};

List<String> parseStoryDays(String days) {
  final set = days
      .toUpperCase()
      .split(RegExp(r'[^A-Z]+'))
      .where((d) => d.isNotEmpty)
      .map((d) => d.length > 3 ? d.substring(0, 3) : d)
      .where(_dayOrder.contains)
      .toSet();
  return _dayOrder.where(set.contains).toList();
}

/// "Repeats daily", "Repeats weekly", "Repeats every Mon, Wed", like the website.
String recurrenceLabel(String rule, String days) {
  final r = rule.trim().isEmpty ? 'NONE' : rule.trim().toUpperCase();
  if (r == 'DAILY') return 'Repeats daily';
  if (r != 'WEEKLY') return '';
  final parsed = parseStoryDays(days);
  if (parsed.isEmpty) return 'Repeats weekly';
  if (parsed.length == 7) return 'Repeats every day';
  final short = parsed.map((d) => _dayShort[d]!).toList();
  final joined = short.length == 1
      ? short.first
      : '${short.sublist(0, short.length - 1).join(', ')} & ${short.last}';
  return 'Repeats every $joined';
}

/// Badge in the viewer: recurring label, or time left for a 24h story ("Expires in 5h").
String storyBadge(HomeStory s, {DateTime? now}) {
  if (s.isRecurring) {
    final label = recurrenceLabel(s.recurrenceRule, s.recurrenceDays);
    return label.isEmpty ? 'Recurring' : label;
  }
  final exp = DateTime.tryParse(s.expiresAt);
  if (exp == null) return '24h story';
  final left = exp.difference(now ?? DateTime.now());
  if (left.isNegative) return 'Expired';
  if (left.inHours >= 1) return 'Expires in ${left.inHours}h';
  return 'Expires in ${left.inMinutes < 1 ? 1 : left.inMinutes}m';
}

/// Short "3h" / "45m" age for the viewer header.
String storyAge(String iso, {DateTime? now}) {
  final t = DateTime.tryParse(iso);
  if (t == null) return '';
  final mins = (now ?? DateTime.now()).difference(t).inMinutes;
  final m = mins < 0 ? 0 : mins;
  if (m < 60) return '${m}m';
  if (m < 48 * 60) return '${m ~/ 60}h';
  return '${m ~/ (24 * 60)}d';
}

// ---------------------------------------------------------------- Feed posts

class FeedPost {
  FeedPost({
    required this.id,
    this.authorHandle = '',
    this.authorName = '',
    this.authorAvatarUrl = '',
    this.caption = '',
    this.imageUrl = '',
    this.videoUrl = '',
    this.city = '',
    this.shopName = '',
    this.likeCount = 0,
    this.likedByMe = false,
    this.commentCount = 0,
    this.repostCount = 0,
    this.createdAt = '',
    this.repostPreview = '',
  });

  final String id,
      authorHandle,
      authorName,
      authorAvatarUrl,
      caption,
      imageUrl,
      videoUrl,
      city,
      shopName,
      createdAt;
  final String repostPreview;
  int likeCount, commentCount, repostCount;
  bool likedByMe;

  String get safeImage => safeImageUrlOf(imageUrl) ? imageUrl.trim() : '';

  factory FeedPost.fromJson(Map<String, dynamic> j) {
    String preview = '';
    for (final k in ['repostedPost', 'repostedEvent', 'repostedShop']) {
      final r = j[k];
      if (r is Map) {
        final t = _s(r['caption']).isNotEmpty
            ? _s(r['caption'])
            : (_s(r['title']).isNotEmpty ? _s(r['title']) : _s(r['name']));
        preview = t;
        break;
      }
    }
    return FeedPost(
      id: _s(j['id']),
      authorHandle: _s(j['authorHandle']),
      authorName: _s(j['authorName']),
      authorAvatarUrl: _s(j['authorAvatarUrl']),
      caption: _s(j['caption']),
      imageUrl: _s(j['imageUrl']),
      videoUrl: _s(j['videoUrl']),
      city: _s(j['city']),
      shopName: _s(j['shopName']),
      likeCount: _i(j['totalReactions'] ?? j['likeCount']),
      likedByMe: _b(j['likedByMe']) || _s(j['myReaction']).isNotEmpty,
      commentCount: _i(j['commentCount']),
      repostCount: _i(j['repostCount']),
      createdAt: _s(j['createdAt']),
      repostPreview: preview,
    );
  }
}

List<FeedPost> parseFeedPosts(Map<String, dynamic> j) {
  final rows = j['posts'];
  if (rows is! List) return const [];
  return rows
      .whereType<Map>()
      .map((m) => FeedPost.fromJson(Map<String, dynamic>.from(m)))
      .where((p) => p.id.isNotEmpty)
      .toList();
}

String _bare(String v) =>
    v.trim().replaceFirst(RegExp(r'^@+'), '').trim().toLowerCase();

/// Header lines for a Social Post card, same rule as the website: the handle is never printed twice.
({String primary, bool showHandle, String handle}) postAuthorLines(
  String? authorName,
  String? authorHandle,
) {
  final handle = (authorHandle ?? '')
      .trim()
      .replaceFirst(RegExp(r'^@+'), '')
      .trim();
  final name = (authorName ?? '').trim();
  final nameIsHandle =
      name.isEmpty || (handle.isNotEmpty && _bare(name) == _bare(handle));
  if (nameIsHandle) {
    return (
      primary: handle.isEmpty ? 'Azantix member' : '@$handle',
      showHandle: false,
      handle: handle,
    );
  }
  return (primary: name, showHandle: handle.isNotEmpty, handle: handle);
}

/// Comment link under the action bar, worded the same on Social Post and Event cards.
String commentLinkLabel(int count) {
  if (count <= 0) return 'Add a comment';
  if (count == 1) return 'View 1 comment';
  return 'View all $count comments';
}

class FeedComment {
  const FeedComment({
    required this.id,
    required this.author,
    required this.body,
  });
  final String id, author, body;
}

List<FeedComment> parseComments(Map<String, dynamic> j) {
  final rows = j['comments'];
  if (rows is! List) return const [];
  return rows.whereType<Map>().map((m) {
    final name = _s(m['name']).trim();
    final handle = _s(m['handle']).trim().replaceFirst(RegExp(r'^@+'), '');
    final author = name.isNotEmpty
        ? name
        : (handle.isNotEmpty ? '@$handle' : 'Azantix member');
    return FeedComment(id: _s(m['id']), author: author, body: _s(m['body']));
  }).toList();
}

class EventEngagement {
  EventEngagement({
    this.likeCount = 0,
    this.saveCount = 0,
    this.commentCount = 0,
    this.liked = false,
    this.saved = false,
  });
  int likeCount, saveCount, commentCount;
  bool liked, saved;

  factory EventEngagement.fromJson(Map<String, dynamic> j) => EventEngagement(
    likeCount: _i(j['likeCount']),
    saveCount: _i(j['saveCount']),
    commentCount: _i(j['commentCount']),
    liked: _b(j['liked']),
    saved: _b(j['saved']),
  );
}

Map<String, EventEngagement> parseEngagements(Map<String, dynamic> j) {
  final out = <String, EventEngagement>{};
  final rows = j['events'];
  if (rows is List) {
    for (final r in rows.whereType<Map>()) {
      final id = _s(r['eventId']);
      if (id.isNotEmpty) {
        out[id] = EventEngagement.fromJson(Map<String, dynamic>.from(r));
      }
    }
  }
  return out;
}

/// One card on the unified Home feed.
class HomeFeedItem {
  const HomeFeedItem.post(FeedPost this.post) : eventIndex = -1;
  const HomeFeedItem.event(this.eventIndex) : post = null;
  final FeedPost? post;
  final int eventIndex;
  bool get isPost => post != null;
}

/// Mixes Social Posts into the Event feed: one post, then two events, and so on,
/// keeping each list's own order. Leftovers follow at the end.
List<HomeFeedItem> mixHomeFeed(
  int eventCount,
  List<FeedPost> posts, {
  int eventsPerPost = 2,
}) {
  final out = <HomeFeedItem>[];
  var e = 0, p = 0;
  while (e < eventCount || p < posts.length) {
    if (p < posts.length) out.add(HomeFeedItem.post(posts[p++]));
    for (var k = 0; k < eventsPerPost && e < eventCount; k++) {
      out.add(HomeFeedItem.event(e++));
    }
    if (p >= posts.length) {
      while (e < eventCount) {
        out.add(HomeFeedItem.event(e++));
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- Services & Shops

const servicesBrowsePath = '/services';
const shopsBrowsePath = '/shops';
const servicesManagePath = '/services/manage';
const shopsManagePath = '/shops/manage';

/// Services profiles are shops with shopType SERVICES; everything else is a Shop.
bool isServiceProfile(Map<String, dynamic> s) =>
    _s(s['shopType']).trim().toUpperCase() == 'SERVICES';

/// Public storefront path for a shop row. Storefronts live at /shops/{slug} for both.
String storefrontPath(Map<String, dynamic> s) =>
    '/shops/${Uri.encodeComponent(_s(s['slug']))}';

class SellOption {
  const SellOption(this.label, this.hint, this.path, this.icon);
  final String label, hint, path, icon;
}

/// Market "Sell" sheet, same order and wording as the website.
const marketSellOptions = [
  SellOption(
    'Offer a service',
    'DJs, photography, beauty, trades, tutoring & skills',
    servicesManagePath,
    'service',
  ),
  SellOption(
    'Sell from a shop',
    'Food menus, catering, fashion, merch & local goods',
    shopsManagePath,
    'shop',
  ),
  SellOption(
    'Create an event',
    'Launch tickets for your event',
    '/organizer/events/new',
    'event',
  ),
  SellOption(
    'Resell a ticket',
    'See fan resale, then list yours from My Tickets',
    '/resale',
    'resale',
  ),
];

class MenuLink {
  const MenuLink(this.label, this.path, this.icon);
  final String label, path, icon;
}

/// Role-free Menu drawer rows, matching the website drawer. Empty path = in-app screen.
const menuDrawerLinks = [
  MenuLink('My Tickets', '', 'tickets'),
  MenuLink('My Services', servicesManagePath, 'service'),
  MenuLink('My Shop', shopsManagePath, 'shop'),
  MenuLink('Services', servicesBrowsePath, 'service'),
  MenuLink('Shops', shopsBrowsePath, 'shop'),
  MenuLink('Market', '', 'market'),
  MenuLink('RSVPs & Table Seating', '/rsvp', 'rsvp'),
  MenuLink('Crew & Jobs', '/jobs', 'jobs'),
  MenuLink('Stokvels & Split-Pay', '', 'stokvels'),
  MenuLink('Host an event', '/organizer/apply', 'organiser'),
];

String siteUrl(String path) {
  const site = String.fromEnvironment(
    'SITE_URL',
    defaultValue: 'https://www.azantix.co.za',
  );
  final base = site.endsWith('/') ? site.substring(0, site.length - 1) : site;
  return '$base$path';
}
