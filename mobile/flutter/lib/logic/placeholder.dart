/// Branded image placeholders for events and tickets with no photo.
/// Same rules as web/src/lib/placeholder.ts: keep them in step.
library;

const placeholderTints = 6;

/// Hues for the six tints (warm neutral / gold family on the Obsidian canvas; greyed down in light mode).
const placeholderHues = <double>[38, 28, 46, 20, 52, 34];

/// FNV-1a hash of the trimmed, lower-cased title (UTF-16 code units, like the web).
int titleHash(String title) {
  var h = 0x811c9dc5;
  for (final c in title.trim().toLowerCase().codeUnits) {
    h ^= c;
    h = (h * 0x01000193) & 0xffffffff;
  }
  return h;
}

int placeholderTint(String title) => titleHash(title) % placeholderTints;

const _skip = {'the', 'a', 'an', 'and', 'of', 'at', 'in', 'on', 'for', '&', '-', '—', '–', 'x'};

/// Up to two initials from the main words: "Amapiano After Dark" → "AA".
String placeholderInitials(String title) {
  final words = title
      .split(RegExp(r'[\s\-—–:|/]+'))
      .map((w) => w.replaceAll(RegExp(r'[^\p{L}\p{N}]', unicode: true), ''))
      .where((w) => w.isNotEmpty)
      .toList();
  final main = words.where((w) => !_skip.contains(w.toLowerCase())).toList();
  final pick = (main.isEmpty ? words : main).take(2);
  final out = pick.map((w) => String.fromCharCode(w.runes.first).toUpperCase()).join();
  return out.isEmpty ? 'A' : out;
}

String placeholderAlt(String title) {
  final t = title.trim();
  return t.isEmpty ? 'Azantix event, no photo yet' : '$t: no photo yet, Azantix placeholder';
}
