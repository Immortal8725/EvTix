import 'package:flutter/material.dart';

import '../logic/home_parity.dart';
import '../logic/maps.dart';
import '../logic/market.dart';
import '../logic/sectors.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';
import '../widgets/parity_bits.dart';
import '../widgets/photos.dart';

String _s(Object? v) => v == null ? '' : v.toString();

double? _d(Object? v) {
  if (v is num) return v.toDouble();
  if (v is String) return double.tryParse(v);
  return null;
}

/// In-app storefront for a Shop, Service or Restaurant & Lounge listing: sector tag,
/// Rich Gold rating badge, Google Maps "Get directions", and the sector's tailored action
/// (Reserve a table, Request a quote, Browse & save), which opens the azantix.co.za storefront.
class StorefrontScreen extends StatelessWidget {
  const StorefrontScreen({super.key, required this.listing});

  final MarketListing listing;

  @override
  Widget build(BuildContext context) {
    final s = listing.shop ?? const <String, dynamic>{};
    final place = SectorPlacement(listing.sector, listing.subCategory);
    final sector = sectorBySlug(listing.sector);
    final cta = sectorCta(listing.sector);
    final lat = _d(s['latitude']);
    final lng = _d(s['longitude']);
    final directions = buildDirectionsUrl(
      latitude: lat,
      longitude: lng,
      mapsUrl: s['mapsUrl'],
      venue: listing.title,
      city: listing.city,
    );
    final address = [_s(s['address']), listing.city].where((x) => x.trim().isNotEmpty).join(' · ');
    final bio = _s(s['bio']);
    final path = listing.href.isNotEmpty ? listing.href : '/shops/${Uri.encodeComponent(listing.slug)}';
    void open(String p) => EvtixScope.of(context).openUrl(Uri.parse(siteUrl(p)));

    return Scaffold(
      key: const Key('storefront-screen'),
      appBar: AppBar(title: Text(sector?.label ?? 'Azantix')),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 28),
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(16),
            child: SizedBox(
              height: 190,
              width: double.infinity,
              child: EventBanner.usable(listing.imageUrl)
                  ? Image(
                      image: netImage(listing.imageUrl),
                      fit: BoxFit.cover,
                      errorBuilder: (_, _, _) => EventPlaceholder(listing.title, height: 190),
                    )
                  : EventPlaceholder(listing.title, height: 190),
            ),
          ),
          const SizedBox(height: 12),
          Display(listing.title, size: 30),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 6,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              SectorTag(key: const Key('storefront-sector'), text: sectorPillLabel(place)),
              RatingBadge(
                key: const Key('storefront-rating'),
                average: listing.ratingAvg,
                count: listing.ratingCount,
              ),
            ],
          ),
          if (address.isNotEmpty) ...[
            const SizedBox(height: 10),
            Row(
              children: [
                Icon(Icons.place_outlined, size: 18, color: EvtixColors.gold),
                const SizedBox(width: 6),
                Expanded(child: Text(address)),
              ],
            ),
          ],
          if (directions != null) ...[
            const SizedBox(height: 10),
            Align(
              alignment: Alignment.centerLeft,
              child: GetDirectionsButton(
                url: directions,
                onOpen: (uri) => EvtixScope.of(context).openUrl(uri),
              ),
            ),
          ],
          if (bio.isNotEmpty) ...[
            const SizedBox(height: 12),
            Text(bio),
          ],
          const SizedBox(height: 18),
          EvtixButton(
            key: const Key('storefront-cta'),
            label: cta,
            onPressed: () => open(path),
          ),
          if (listing.sector == 'restaurants') ...[
            const SizedBox(height: 8),
            GhostButton(
              key: const Key('storefront-rsvp'),
              label: 'See RSVPs & table seating',
              onPressed: () => open(rsvpBrowsePath),
            ),
          ],
          const SizedBox(height: 8),
          GhostButton(
            key: const Key('storefront-open-site'),
            label: 'Open on azantix.co.za',
            onPressed: () => open(path),
          ),
        ],
      ),
    );
  }
}
