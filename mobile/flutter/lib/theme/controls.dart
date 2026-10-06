import 'package:flutter/material.dart';

import 'brand.dart';

class EvtixButton extends StatelessWidget {
  const EvtixButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.ember = false,
    this.busy = false,
    this.color,
  });

  final String label;
  final VoidCallback? onPressed;
  final bool ember;
  final bool busy;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final whatsapp = color == EvtixColors.whatsapp;
    final background = color ?? (ember ? EvtixColors.ember : EvtixColors.fill);
    final labelColor = whatsapp ? EvtixColors.ink : EvtixColors.onFill;
    return SizedBox(
      height: 48,
      child: FilledButton(
        onPressed: busy ? null : onPressed,
        style: FilledButton.styleFrom(
          backgroundColor: background,
          disabledBackgroundColor: background.withValues(alpha: 0.45),
          foregroundColor: labelColor,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        ),
        child: busy
            ? SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2, color: labelColor))
            : Text(label, style: TextStyle(color: labelColor, fontWeight: FontWeight.w700, fontFamily: 'Outfit')),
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
      decoration: BoxDecoration(border: Border(left: BorderSide(color: EvtixColors.warning, width: 3))),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(Icons.warning_amber_rounded, color: EvtixColors.warning, size: 18),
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
      decoration: BoxDecoration(color: EvtixColors.moss, borderRadius: BorderRadius.circular(999)),
      child: Text(text, style: TextStyle(color: EvtixColors.paper, fontSize: 12, fontWeight: FontWeight.w600)),
    );
  }
}
