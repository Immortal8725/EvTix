/// Following artists, organisers and venues. One-way: fans follow and get alerts;
/// only a profile's owner publishes posts. No comments, likes or DMs.
library;

import 'links.dart';

typedef JsonCall = Future<Map<String, dynamic>> Function(String method, String path, {Object? body});

const profileKinds = ['artist', 'organiser', 'venue'];

String kindLabel(String kind) => switch (kind) {
      'artist' => 'Artist',
      'organiser' => 'Organiser',
      'venue' => 'Venue',
      _ => 'Profile',
    };

String profilePage(String kind, String slug) => '$publicSite/$kind/${Uri.encodeComponent(slug)}';

String followersLabel(int n) => n == 1 ? '1 follower' : '$n followers';

String profileShareText(String name, String kind, String slug) =>
    'Follow $name on Azantix to hear first about their next events.\n${profilePage(kind, slug)}';

String _s(Object? v) => v == null ? '' : '$v';

class FollowedProfile {
  const FollowedProfile({required this.kind, required this.id, required this.name, required this.slug});
  final String kind, id, name, slug;
  factory FollowedProfile.fromJson(Map<String, dynamic> j) =>
      FollowedProfile(kind: _s(j['kind']), id: _s(j['id']), name: _s(j['name']), slug: _s(j['slug']));
}

class ProfileEvent {
  const ProfileEvent({required this.id, required this.slug, required this.title, required this.startDateTime, this.venueName = '', this.city = '', this.bannerImageUrl = ''});
  final String id, slug, title, startDateTime, venueName, city, bannerImageUrl;
  factory ProfileEvent.fromJson(Map<String, dynamic> j) => ProfileEvent(
        id: _s(j['id']),
        slug: _s(j['slug']),
        title: _s(j['title']),
        startDateTime: _s(j['startDateTime']),
        venueName: _s(j['venueName']),
        city: _s(j['city']),
        bannerImageUrl: _s(j['bannerImageUrl']),
      );
}

class WallPost {
  const WallPost({required this.id, required this.source, this.watchUrl, this.videoUrl, this.posterUrl, this.caption, this.eventSlug, this.eventTitle});
  final String id, source;
  final String? watchUrl, videoUrl, posterUrl, caption, eventSlug, eventTitle;

  /// What tapping the post opens: the original YouTube/TikTok/Instagram page, or the uploaded file.
  Uri? get openUri {
    final u = source == 'upload' ? videoUrl : watchUrl;
    if (u == null || u.isEmpty) return null;
    final uri = Uri.tryParse(u);
    return uri != null && uri.scheme == 'https' ? uri : null;
  }

  factory WallPost.fromJson(Map<String, dynamic> j) {
    final ev = j['event'] is Map ? Map<String, dynamic>.from(j['event'] as Map) : null;
    String? opt(Object? v) => v == null || '$v'.isEmpty ? null : '$v';
    return WallPost(
      id: _s(j['id']),
      source: _s(j['source']),
      watchUrl: opt(j['watchUrl']),
      videoUrl: opt(j['videoUrl']),
      posterUrl: opt(j['posterUrl']),
      caption: opt(j['caption']),
      eventSlug: opt(ev?['slug']),
      eventTitle: opt(ev?['title']),
    );
  }
}

class FollowProfile {
  const FollowProfile({
    required this.kind,
    required this.id,
    required this.slug,
    required this.name,
    this.bio,
    this.city,
    this.verified = false,
    this.genres = const [],
    this.followerCount = 0,
    this.following = false,
    this.events = const [],
    this.wall = const [],
  });
  final String kind, id, slug, name;
  final String? bio, city;
  final bool verified, following;
  final List<String> genres;
  final int followerCount;
  final List<ProfileEvent> events;
  final List<WallPost> wall;

  FollowProfile copyWith({bool? following, int? followerCount}) => FollowProfile(
        kind: kind, id: id, slug: slug, name: name, bio: bio, city: city, verified: verified, genres: genres,
        followerCount: followerCount ?? this.followerCount, following: following ?? this.following, events: events, wall: wall,
      );

  factory FollowProfile.fromJson(Map<String, dynamic> j) {
    List<Map<String, dynamic>> list(Object? v) => v is List ? v.whereType<Map>().map((m) => Map<String, dynamic>.from(m)).toList() : const [];
    return FollowProfile(
      kind: _s(j['kind']),
      id: _s(j['id']),
      slug: _s(j['slug']),
      name: _s(j['name']),
      bio: j['bio'] as String?,
      city: j['city'] as String?,
      verified: j['verified'] == true,
      genres: j['genres'] is List ? (j['genres'] as List).map((e) => '$e').where((e) => e.isNotEmpty).toList() : const [],
      followerCount: (j['followerCount'] as num?)?.toInt() ?? 0,
      following: j['following'] == true,
      events: list(j['events']).map(ProfileEvent.fromJson).toList(),
      wall: list(j['wall']).map(WallPost.fromJson).toList(),
    );
  }
}

class FollowingPost {
  const FollowingPost(this.post, this.profile);
  final WallPost post;
  final FollowedProfile profile;
  factory FollowingPost.fromJson(Map<String, dynamic> j) => FollowingPost(
        WallPost.fromJson(j),
        FollowedProfile.fromJson(j['profile'] is Map ? Map<String, dynamic>.from(j['profile'] as Map) : const <String, dynamic>{}),
      );
}

class Following {
  const Following(this.profiles, this.events, {this.posts = const []});
  final List<FollowedProfile> profiles;
  final List<ProfileEvent> events;
  final List<FollowingPost> posts;
}

/// Thin client over the API's JSON routes (uses the app's signed-in caller).
class FollowApi {
  FollowApi(this._call);
  final JsonCall _call;

  Future<Following> following() async {
    final d = await _call('GET', '/api/v1/following');
    List<Map<String, dynamic>> list(Object? v) => v is List ? v.whereType<Map>().map((m) => Map<String, dynamic>.from(m)).toList() : const [];
    return Following(list(d['profiles']).map(FollowedProfile.fromJson).toList(), list(d['events']).map(ProfileEvent.fromJson).toList(),
        posts: list(d['posts']).map(FollowingPost.fromJson).where((p) => profileKinds.contains(p.profile.kind) && p.profile.slug.isNotEmpty).toList());
  }

  Future<FollowProfile> profile(String kind, String slug) async =>
      FollowProfile.fromJson(await _call('GET', '/api/v1/profiles/$kind/${Uri.encodeComponent(slug)}'));

  Future<void> setFollowing(String kind, String id, bool follow) => _call(follow ? 'POST' : 'DELETE', '/api/v1/profiles/$kind/$id/follow');

  Future<void> report(String postId, String reason) => _call('POST', '/api/v1/wall/$postId/report', body: {'reason': reason});
}
