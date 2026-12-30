import 'package:flutter/material.dart';

import '../theme/brand.dart';

const _richGold = Color(0xFFC5A880);

/// Compact Rich Gold "★ 4.8 (12)" badge. Renders nothing until there is at least one rating,
/// so cards never show "0.0 (0)".
class RatingBadge extends StatelessWidget {
  const RatingBadge({super.key, required this.average, required this.count, this.label});

  final num? average;
  final int count;
  final String? label;

  @override
  Widget build(BuildContext context) {
    final avg = average;
    if (count <= 0 || avg == null) return const SizedBox.shrink();
    final text = '★ ${avg.toStringAsFixed(1)} ($count)';
    return Semantics(
      label: '${label == null ? '' : '$label: '}${avg.toStringAsFixed(1)} out of 5 from $count ${count == 1 ? 'rating' : 'ratings'}',
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
        decoration: BoxDecoration(
          color: _richGold.withValues(alpha: 0.12),
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: _richGold.withValues(alpha: 0.45)),
        ),
        child: Text(
          text,
          style: const TextStyle(color: _richGold, fontSize: 11.5, fontWeight: FontWeight.w800),
        ),
      ),
    );
  }
}

/// Small sector pill, e.g. "Restaurants · Shisanyama".
class SectorTag extends StatelessWidget {
  const SectorTag({super.key, required this.text});
  final String text;

  @override
  Widget build(BuildContext context) {
    if (text.isEmpty) return const SizedBox.shrink();
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: EvtixColors.line),
      ),
      child: Text(
        text,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: TextStyle(color: EvtixColors.paperMuted, fontSize: 11, fontWeight: FontWeight.w600),
      ),
    );
  }
}

/// Rich Gold outlined "Get directions" button that opens Google Maps.
class GetDirectionsButton extends StatelessWidget {
  const GetDirectionsButton({super.key, required this.url, required this.onOpen, this.label = 'Get directions'});

  final String? url;
  final void Function(Uri uri) onOpen;
  final String label;

  @override
  Widget build(BuildContext context) {
    final href = url;
    if (href == null) return const SizedBox.shrink();
    return OutlinedButton.icon(
      key: const Key('get-directions'),
      style: OutlinedButton.styleFrom(
        foregroundColor: _richGold,
        side: BorderSide(color: _richGold.withValues(alpha: 0.7)),
        backgroundColor: _richGold.withValues(alpha: 0.10),
        minimumSize: const Size(0, 44),
        shape: const StadiumBorder(),
      ),
      onPressed: () => onOpen(Uri.parse(href)),
      icon: const Icon(Icons.near_me_outlined, size: 18),
      label: Text(label, style: const TextStyle(fontWeight: FontWeight.w700)),
    );
  }
}

/// Sector icon names from the web taxonomy to Material icons.
IconData sectorIcon(String icon) => switch (icon) {
  'calendar' => Icons.calendar_month_outlined,
  'utensils' => Icons.restaurant_outlined,
  'scissors' => Icons.content_cut,
  'store' => Icons.storefront_outlined,
  'church' => Icons.church_outlined,
  _ => Icons.grid_view_rounded,
};
