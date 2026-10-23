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

/// Event banner from `bannerImageUrl`. Shows nothing when the URL is empty, not http(s), or fails to load.
class EventBanner extends StatelessWidget {
  const EventBanner(this.url, {super.key, this.height = 160});

  final String url;
  final double height;

  static bool usable(String url) {
    final uri = Uri.tryParse(url.trim());
    return uri != null && (uri.scheme == 'https' || uri.scheme == 'http') && uri.host.isNotEmpty;
  }

  @override
  Widget build(BuildContext context) {
    if (!usable(url)) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: ClipRRect(
        borderRadius: BorderRadius.circular(12),
        child: Image(
          image: netImage(url.trim()),
          height: height,
          width: double.infinity,
          fit: BoxFit.cover,
          loadingBuilder: (context, child, progress) =>
              progress == null ? child : Container(height: height, color: EvtixColors.line),
          errorBuilder: (context, error, stack) => const SizedBox.shrink(),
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
