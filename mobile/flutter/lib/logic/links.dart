/// Public site. Override at build time with `--dart-define=SITE_URL=https://...`.
const publicSite = String.fromEnvironment('SITE_URL', defaultValue: 'https://azantix.co.za');

/// support@azantix.co.za is a placeholder until the mailbox exists.
/// Override with `--dart-define=SUPPORT_EMAIL=you@azantix.co.za`.
const _placeholderSupport = 'support@azantix.co.za';
const supportEmail = String.fromEnvironment('SUPPORT_EMAIL', defaultValue: _placeholderSupport);
const supportEmailIsPlaceholder = supportEmail == _placeholderSupport;

String get publicHost {
  final host = Uri.tryParse(publicSite)?.host.toLowerCase() ?? '';
  return host.isEmpty ? 'azantix.co.za' : host;
}

class AppTarget {
  const AppTarget(this.kind, this.id);

  final String kind;
  final String id;
}

/// Same-origin https links and the evtix/vula schemes. Other hosts are ignored
/// so a crafted link cannot open an in-app screen.
AppTarget? parseAppLink(String raw) {
  final trimmed = raw.trim();
  if (trimmed.isEmpty || trimmed == '/') return null;
  final Uri uri;
  try {
    if (trimmed.contains('://')) {
      uri = Uri.parse(trimmed);
    } else {
      final path = trimmed.startsWith('/') ? trimmed : '/$trimmed';
      uri = Uri.parse('$publicSite$path');
    }
  } catch (_) {
    return null;
  }
  final scheme = uri.scheme.toLowerCase();
  if (scheme == 'https' || scheme == 'http') {
    if (uri.host.toLowerCase() != publicHost) return null;
    return _fromSegments(uri.pathSegments);
  }
  if (scheme == 'azantix' || scheme == 'evtix' || scheme == 'vula') {
    if (uri.host.toLowerCase() == 'events' && uri.pathSegments.isNotEmpty) {
      final slug = Uri.decodeComponent(uri.pathSegments.first);
      if (slug.isEmpty) return null;
      return AppTarget('event', slug);
    }
    return _fromSegments(uri.pathSegments);
  }
  return null;
}

AppTarget? _fromSegments(List<String> segments) {
  if (segments.length < 2) return null;
  final id = Uri.decodeComponent(segments[1]);
  if (id.isEmpty) return null;
  return switch (segments[0].toLowerCase()) {
    'events' => AppTarget('event', id),
    'split' => AppTarget('split', id),
    'claim' => AppTarget('claim', id),
    'o' => AppTarget('organiser', id),
    'stokvels' when id != 'new' => AppTarget('stokvel', id),
    _ => null,
  };
}

String eventPage(String slug) => '$publicSite/events/${Uri.encodeComponent(slug)}';

Uri whatsAppShare(String text) => Uri.parse('https://wa.me/?text=${Uri.encodeComponent(text)}');

String eventBlurb(String title, String whenLabel, String url) => '$title\n$whenLabel\n$url';
