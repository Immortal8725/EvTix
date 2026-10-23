import '../logic/placeholder.dart';
import 'package:flutter/material.dart';

import '../widgets/photos.dart';

import 'brand.dart';

class EvtixButton extends StatelessWidget {
  const EvtixButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.ember = false,
    this.busy = false,
    this.color,
    this.labelColor,
  });

  final String label;
  final VoidCallback? onPressed;
  final bool ember;
  final bool busy;
  final Color? color;
  final Color? labelColor;

  @override
  Widget build(BuildContext context) {
    final background = color ?? (ember ? EvtixColors.emberFill : EvtixColors.goldFill);
    final label = labelColor ?? EvtixColors.ink;
    return SizedBox(
      height: 48,
      child: FilledButton(
        onPressed: busy ? null : onPressed,
        style: FilledButton.styleFrom(
          backgroundColor: background,
          disabledBackgroundColor: background.withValues(alpha: 0.45),
          foregroundColor: label,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        ),
        child: busy
            ? SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: label))
            : Text(this.label, style: TextStyle(color: label, fontWeight: FontWeight.w700, fontFamily: 'Outfit')),
      ),
    );
  }
}

class GhostButton extends StatelessWidget {
  const GhostButton({super.key, required this.label, required this.onPressed});

  final String label;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 48,
      child: OutlinedButton(
        onPressed: onPressed,
        style: OutlinedButton.styleFrom(
          foregroundColor: EvtixColors.paper,
          side: BorderSide(color: EvtixColors.line),
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        ),
        child: Text(label, style: TextStyle(color: EvtixColors.paper, fontWeight: FontWeight.w700, fontFamily: 'Outfit')),
      ),
    );
  }
}

class EvtixCard extends StatelessWidget {
  const EvtixCard({super.key, required this.child, this.onTap});

  final Widget child;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final body = Container(
      width: double.infinity,
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: EvtixColors.card,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: EvtixColors.line),
      ),
      child: child,
    );
    if (onTap == null) return body;
    return Material(
      color: Colors.transparent,
      child: InkWell(onTap: onTap, borderRadius: BorderRadius.circular(16), child: body),
    );
  }
}

class NoteText extends StatelessWidget {
  const NoteText(this.text, {super.key});
  final String text;

  @override
  Widget build(BuildContext context) {
    if (text.isEmpty) return const SizedBox.shrink();
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.fromLTRB(12, 10, 12, 10),
      decoration: BoxDecoration(border: Border(left: BorderSide(color: EvtixColors.gold2, width: 3))),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(Icons.warning_amber_rounded, color: EvtixColors.gold2, size: 18),
          const SizedBox(width: 8),
          Expanded(child: Text(text, style: TextStyle(color: EvtixColors.paper, height: 1.35))),
        ],
      ),
    );
  }
}

class MossBadge extends StatelessWidget {
  const MossBadge(this.text, {super.key});
  final String text;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(border: Border.all(color: EvtixColors.success), borderRadius: BorderRadius.circular(999)),
      child: Text(text, style: TextStyle(color: EvtixColors.success, fontSize: 12, fontWeight: FontWeight.w600)),
    );
  }
}

/// Event banner from `bannerImageUrl`. With no usable photo (empty, not http(s), or fails to load)
/// it shows the branded Azantix placeholder for [title]; with no title either, nothing.
class EventBanner extends StatelessWidget {
  const EventBanner(this.url, {super.key, this.height = 160, this.title = '', this.radius = 12, this.gap = 10, this.width});

  final String url;
  final double height;
  final String title;
  final double radius;
  final double gap;
  final double? width;

  static bool usable(String url) {
    final uri = Uri.tryParse(url.trim());
    return uri != null && (uri.scheme == 'https' || uri.scheme == 'http') && uri.host.isNotEmpty;
  }

  @override
  Widget build(BuildContext context) {
    Widget fallback() => title.trim().isEmpty
        ? const SizedBox.shrink()
        : EventPlaceholder(title, height: height, width: width ?? double.infinity);
    if (!usable(url) && title.trim().isEmpty) return const SizedBox.shrink();
    return Padding(
      padding: EdgeInsets.only(bottom: gap),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(radius),
        child: !usable(url) ? fallback() : Image(
          image: netImage(url.trim()),
          height: height,
          width: width ?? double.infinity,
          fit: BoxFit.cover,
          loadingBuilder: (context, child, progress) =>
              progress == null ? child : Container(height: height, color: EvtixColors.line),
          errorBuilder: (context, error, stack) => fallback(),
        ),
      ),
    );
  }
}

/// Branded stand-in for an event or ticket photo: on-brand tint and initials from the title,
/// Azantix wordmark with an ember spark. Follows light and dark mode.
class EventPlaceholder extends StatelessWidget {
  const EventPlaceholder(this.title, {super.key, this.height = 160, this.width = double.infinity});

  final String title;
  final double height;
  final double width;

  @override
  Widget build(BuildContext context) {
    final dark = EvtixColors.palette.brightness == Brightness.dark;
    final hue = placeholderHues[placeholderTint(title)];
    final a = HSLColor.fromAHSL(1, hue, dark ? .34 : .09, dark ? .17 : .88).toColor();
    final b = HSLColor.fromAHSL(1, (hue + 18) % 360, dark ? .34 : .09, dark ? .09 : .80).toColor();
    final fg = dark ? const Color(0xFFE7CCFF) : const Color(0xFF1F261D);
    final mark = dark ? const Color(0xFFC9B9D8) : const Color(0xFF4A5247);
    final spark = dark ? EvtixColors.emberHover : EvtixColors.emberDeep;
    final ring = dark ? const Color(0x29E7CCFF) : const Color(0x241F261D);
    final small = height < 70;
    return Semantics(
      key: const Key('event-placeholder'),
      image: true,
      label: placeholderAlt(title),
      child: ExcludeSemantics(
        child: Container(
          height: height,
          width: width,
          decoration: BoxDecoration(gradient: LinearGradient(colors: [a, b], begin: Alignment.topLeft, end: Alignment.bottomRight)),
          child: Stack(
            alignment: Alignment.center,
            children: [
              Container(
                width: height * .8,
                height: height * .8,
                decoration: BoxDecoration(shape: BoxShape.circle, border: Border.all(color: ring, width: 1), color: ring.withValues(alpha: ring.a * .5)),
              ),
              Text(placeholderInitials(title),
                  style: TextStyle(fontFamily: 'Fraunces', fontSize: small ? height * .34 : height * .3, fontWeight: FontWeight.w600, color: fg)),
              if (!small)
                Positioned(
                  right: 14,
                  bottom: 10,
                  child: Text.rich(TextSpan(children: [
                    TextSpan(text: 'Azantix', style: TextStyle(color: mark)),
                    TextSpan(text: '.', style: TextStyle(color: spark)),
                  ]), style: const TextStyle(fontFamily: 'Fraunces', fontSize: 15, fontWeight: FontWeight.w600)),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Shown when a screen could not load. Always offers Try again.
class LoadFailed extends StatelessWidget {
  const LoadFailed({super.key, required this.title, required this.message, required this.onRetry});

  final String title;
  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          key: const Key('load-failed'),
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(title, textAlign: TextAlign.center, style: TextStyle(color: EvtixColors.paper, fontSize: 20, fontWeight: FontWeight.w700)),
            const SizedBox(height: 8),
            Text(message, textAlign: TextAlign.center, style: TextStyle(color: EvtixColors.paperMuted)),
            const SizedBox(height: 16),
            EvtixButton(label: 'Try again', onPressed: onRetry),
          ],
        ),
      ),
    );
  }
}
