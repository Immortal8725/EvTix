import 'package:flutter/material.dart';

import '../logic/links.dart';
import '../logic/market.dart';
import '../logic/home_parity.dart';
import '../routes.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';
import '../widgets/parity_bits.dart';
import '../widgets/photos.dart';
import '../logic/sectors.dart';
import 'storefront_screen.dart';

/// Market: a 2-column visual grid of live events, fan resale tickets and local shops,
/// with horizontal category cards (including Churches and Activities) and a city filter.
class MarketScreen extends StatefulWidget {
  const MarketScreen({super.key});

  @override
  State<MarketScreen> createState() => _MarketScreenState();
}

class _MarketScreenState extends State<MarketScreen> {
  List<MarketListing> _all = const [];
  var _loading = true;
  var _error = '';
  var _sector = '';
  var _sub = '';
  var _city = 'All SA';
  var _query = '';
  var _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_started) {
      _started = true;
      _load();
    }
  }

  Future<void> _load() async {
    final api = EvtixScope.of(context).api;
    setState(() {
      _loading = true;
      _error = '';
    });
    final listings = <MarketListing>[];
    var failures = 0;
    String firstError = '';
    try {
      final events = await api.events();
      listings.addAll(
        events.where((e) => e.id.isNotEmpty).map(eventToMarketListing),
      );
    } catch (e) {
      failures++;
      firstError = e.toString();
    }
    try {
      final resale = await api.marketResale();
      listings.addAll(
        resale
            .where((r) => r['status'] == null || r['status'] == 'listed')
            .map(resaleToMarketListing),
      );
    } catch (_) {
      // Resale is optional: keep events and shops.
    }
    try {
      final shops = await api.marketShops();
      listings.addAll(
        shops.where((s) => s['active'] != false).map(shopToMarketListing),
      );
    } catch (_) {
      // Shops are optional: keep events.
    }
    if (!mounted) return;
    setState(() {
      _all = listings;
      _loading = false;
      if (failures > 0 && listings.isEmpty) _error = firstError;
    });
  }

  void _openSite(String path) =>
      EvtixScope.of(context).openUrl(Uri.parse(siteUrl(path)));

  var _moreWays = false;

  /// Sell sheet: the 5 one-tap sector choices first (like the website Create sheet),
  /// with the older options folded under "More ways to list".
  void _openSell() {
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: EvtixColors.card,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (sheetContext) => StatefulBuilder(
        builder: (sheetContext, setSheet) => SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                'Sell on Market',
                style: TextStyle(
                  color: EvtixColors.paper,
                  fontSize: 18,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 10),
              const Padding(
                padding: EdgeInsets.fromLTRB(4, 0, 4, 8),
                child: Text('List something — pick a sector', style: TextStyle(fontWeight: FontWeight.w700)),
              ),
              for (final o in sectorCreateOptions)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: ListTile(
                    key: Key('market-sector-${o.sector}'),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(16),
                      side: BorderSide(color: EvtixColors.line),
                    ),
                    leading: Icon(sectorIcon(o.icon), color: EvtixColors.gold),
                    title: Text(o.label, style: const TextStyle(fontWeight: FontWeight.w700)),
                    subtitle: Text(o.hint),
                    trailing: const Icon(Icons.chevron_right, size: 18),
                    onTap: () {
                      Navigator.of(sheetContext).pop();
                      _openSite(o.path);
                    },
                  ),
                ),
              ListTile(
                key: const Key('market-more-ways'),
                dense: true,
                title: Text(
                  'More ways to list',
                  style: TextStyle(color: EvtixColors.paperMuted, fontWeight: FontWeight.w700, fontSize: 13),
                ),
                trailing: Icon(_moreWays ? Icons.expand_less : Icons.expand_more),
                onTap: () => setSheet(() => _moreWays = !_moreWays),
              ),
              if (_moreWays) ...[
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: ListTile(
                    key: const Key('market-sell-rsvp'),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(16),
                      side: BorderSide(color: EvtixColors.line),
                    ),
                    leading: Icon(Icons.event_seat_outlined, color: EvtixColors.gold),
                    title: const Text('Host a Party / RSVP', style: TextStyle(fontWeight: FontWeight.w700)),
                    subtitle: const Text('Parties, weddings & dinners with tables, theme checks & invites'),
                    onTap: () {
                      Navigator.of(sheetContext).pop();
                      _openSite(rsvpNewPath);
                    },
                  ),
                ),
                for (final o in marketSellOptions)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: ListTile(
                      key: Key('market-sell-${o.icon}'),
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(16),
                        side: BorderSide(color: EvtixColors.line),
                      ),
                      leading: Icon(switch (o.icon) {
                        'service' => Icons.handyman_outlined,
                        'shop' => Icons.storefront_outlined,
                        'event' => Icons.event_outlined,
                        _ => Icons.confirmation_number_outlined,
                      }, color: EvtixColors.gold),
                      title: Text(o.label, style: const TextStyle(fontWeight: FontWeight.w700)),
                      subtitle: Text(o.hint),
                      onTap: () {
                        Navigator.of(sheetContext).pop();
                        _openSite(o.path);
                      },
                    ),
                  ),
              ],
            ],
          ),
        ),
        ),
      ),
    );
  }

  void _open(MarketListing l) {
    if (l.kind == MarketKind.event) {
      Navigator.of(context).pushNamed(Routes.event, arguments: l.slug);
      return;
    }
    if (l.kind == MarketKind.shop && l.shop != null) {
      Navigator.of(context).push(
        MaterialPageRoute<void>(builder: (_) => StorefrontScreen(listing: l)),
      );
      return;
    }
    final base = publicSite.endsWith('/')
        ? publicSite.substring(0, publicSite.length - 1)
        : publicSite;
    EvtixScope.of(context).openUrl(Uri.parse(base + l.href));
  }

  @override
  Widget build(BuildContext context) {
    final shown = filterMarketBySector(
      filterMarket(_all, city: _city, query: _query),
      sector: _sector,
      subCategory: _sub,
    );
    return RefreshIndicator(
      color: EvtixColors.paper,
      backgroundColor: EvtixColors.card,
      onRefresh: _load,
      child: CustomScrollView(
        key: const Key('market-scroll'),
        physics: const AlwaysScrollableScrollPhysics(),
        slivers: [
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Kicker('Azantix Market'),
                  const SizedBox(height: 4),
                  Row(
                    children: [
                      const Expanded(child: Display('Market', size: 30)),
                      FilledButton.icon(
                        key: const Key('market-sell'),
                        style: FilledButton.styleFrom(
                          backgroundColor: EvtixColors.goldFill,
                          foregroundColor: EvtixColors.ink,
                        ),
                        onPressed: _openSell,
                        icon: const Icon(Icons.sell_outlined, size: 18),
                        label: const Text('Sell'),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton.icon(
                          key: const Key('market-services'),
                          onPressed: () => _openSite(servicesBrowsePath),
                          icon: Icon(
                            Icons.handyman_outlined,
                            color: EvtixColors.gold,
                          ),
                          label: const Text('Services'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: OutlinedButton.icon(
                          key: const Key('market-shops'),
                          onPressed: () => _openSite(shopsBrowsePath),
                          icon: Icon(
                            Icons.storefront_outlined,
                            color: EvtixColors.gold,
                          ),
                          label: const Text('Shops'),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    key: const Key('market-search'),
                    onChanged: (v) => setState(() => _query = v),
                    decoration: const InputDecoration(
                      hintText: 'Search events, restaurants, services, shops and churches',
                      prefixIcon: Icon(Icons.search),
                      isDense: true,
                    ),
                  ),
                ],
              ),
            ),
          ),
          SliverToBoxAdapter(child: _sectorStrip()),
          if (_sector.isNotEmpty) SliverToBoxAdapter(child: _subStrip()),
          SliverToBoxAdapter(child: _cityStrip()),
          if (_loading)
            SliverToBoxAdapter(
              child: LinearProgressIndicator(
                color: EvtixColors.gold,
                backgroundColor: EvtixColors.line,
              ),
            ),
          if (_error.isNotEmpty)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: LoadFailed(
                  title: 'Market could not load',
                  message: _error,
                  onRetry: _load,
                ),
              ),
            ),
          if (!_loading && _error.isEmpty && shown.isEmpty)
            SliverToBoxAdapter(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: EvtixCard(
                  child: Text(
                    _sector.isEmpty
                        ? 'No listings here yet. Try another city.'
                        : 'No ${sectorBySlug(_sector)?.label ?? ''} listings here yet. Try another city or sector.',
                    key: const Key('market-empty'),
                  ),
                ),
              ),
            ),
          SliverPadding(
            padding: const EdgeInsets.fromLTRB(12, 8, 12, 24),
            sliver: SliverGrid(
              gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: 2,
                mainAxisSpacing: 10,
                crossAxisSpacing: 10,
                childAspectRatio: 0.62,
              ),
              delegate: SliverChildBuilderDelegate(
                (context, i) => _MarketTile(
                  listing: shown[i],
                  onTap: () => _open(shown[i]),
                ),
                childCount: shown.length,
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _pill({
    required Key key,
    required String label,
    required bool on,
    required VoidCallback onTap,
    IconData? icon,
  }) {
    const richGold = Color(0xFFC5A880);
    return Semantics(
      button: true,
      selected: on,
      child: InkWell(
        key: key,
        borderRadius: BorderRadius.circular(999),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
          decoration: BoxDecoration(
            color: on ? richGold.withValues(alpha: 0.16) : EvtixColors.card,
            borderRadius: BorderRadius.circular(999),
            border: Border.all(color: on ? richGold : EvtixColors.line, width: on ? 1.6 : 1),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              if (icon != null) ...[
                Icon(icon, size: 16, color: on ? richGold : EvtixColors.paperMuted),
                const SizedBox(width: 6),
              ],
              Text(
                label,
                style: TextStyle(
                  color: on ? richGold : EvtixColors.paper,
                  fontWeight: FontWeight.w700,
                  fontSize: 13,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  /// Row 1: All + the 5 sectors.
  Widget _sectorStrip() {
    final items = <(String, String, IconData)>[
      ('', 'All', Icons.grid_view_rounded),
      for (final s in sectors) (s.slug, s.label, sectorIcon(s.icon)),
    ];
    return SizedBox(
      height: 56,
      child: ListView.separated(
        key: const Key('market-sectors'),
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
        itemCount: items.length,
        separatorBuilder: (_, _) => const SizedBox(width: 8),
        itemBuilder: (context, i) {
          final (slug, label, icon) = items[i];
          return _pill(
            key: Key('market-sector-pill-${slug.isEmpty ? 'all' : slug}'),
            label: label,
            icon: icon,
            on: slug == _sector,
            onTap: () => setState(() {
              _sector = slug;
              _sub = '';
            }),
          );
        },
      ),
    );
  }

  /// Row 2: one-tap sub-category pills for the chosen sector.
  Widget _subStrip() {
    final active = sectorBySlug(_sector);
    if (active == null) return const SizedBox.shrink();
    final items = <(String, String)>[
      ('', 'All ${active.shortLabel}'),
      for (final x in active.subcategories) (x.slug, x.label),
    ];
    return SizedBox(
      height: 46,
      child: ListView.separated(
        key: const Key('market-subcategories'),
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 4),
        itemCount: items.length,
        separatorBuilder: (_, _) => const SizedBox(width: 8),
        itemBuilder: (context, i) {
          final (slug, label) = items[i];
          return _pill(
            key: Key('market-sub-${slug.isEmpty ? 'all' : slug}'),
            label: label,
            on: slug == _sub,
            onTap: () => setState(() => _sub = slug),
          );
        },
      ),
    );
  }

  Widget _cityStrip() {
    return SizedBox(
      height: 48,
      child: ListView.separated(
        key: const Key('market-cities'),
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 6),
        itemCount: marketCities.length,
        separatorBuilder: (_, _) => const SizedBox(width: 8),
        itemBuilder: (context, i) {
          final city = marketCities[i];
          final on = city == _city;
          return ChoiceChip(
            key: Key('market-city-${city.replaceAll(' ', '-')}'),
            label: Text(city),
            selected: on,
            showCheckmark: false,
            onSelected: (_) => setState(() => _city = city),
            selectedColor: EvtixColors.gold.withValues(alpha: 0.18),
            backgroundColor: Colors.transparent,
            side: BorderSide(color: on ? EvtixColors.gold : EvtixColors.line),
            labelStyle: TextStyle(
              color: on ? EvtixColors.gold : EvtixColors.paper,
              fontWeight: FontWeight.w600,
            ),
          );
        },
      ),
    );
  }

}

class _MarketTile extends StatelessWidget {
  const _MarketTile({required this.listing, required this.onTap});

  final MarketListing listing;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final price = marketPriceLabel(listing);
    final detail = [
      listing.city,
      listing.subtitle,
    ].where((s) => s.trim().isNotEmpty).join(' · ');
    return Semantics(
      button: true,
      label: '$price · ${listing.title}',
      child: Material(
        color: EvtixColors.card,
        borderRadius: BorderRadius.circular(14),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          key: Key('market-tile-${listing.id}'),
          onTap: onTap,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: SizedBox(
                  width: double.infinity,
                  child: EventBanner.usable(listing.imageUrl)
                      ? Image(
                          image: netImage(listing.imageUrl),
                          fit: BoxFit.cover,
                          errorBuilder: (_, _, _) =>
                              EventPlaceholder(listing.title, height: 140),
                        )
                      : EventPlaceholder(listing.title, height: 140),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(10, 8, 10, 10),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text.rich(
                      TextSpan(
                        children: [
                          TextSpan(
                            text: price,
                            style: const TextStyle(fontWeight: FontWeight.w800),
                          ),
                          TextSpan(text: ' · ${listing.title}'),
                        ],
                      ),
                      key: Key('market-caption-${listing.id}'),
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: EvtixColors.paper,
                        fontSize: 14,
                        height: 1.25,
                      ),
                    ),
                    if (detail.isNotEmpty) ...[
                      const SizedBox(height: 3),
                      Text(
                        detail,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: EvtixColors.paperMuted,
                          fontSize: 12,
                        ),
                      ),
                    ],
                    const SizedBox(height: 6),
                    Align(
                      alignment: Alignment.centerLeft,
                      child: SectorTag(
                        key: Key('market-sector-tag-${listing.id}'),
                        text: sectorPillLabel(SectorPlacement(listing.sector, listing.subCategory)),
                      ),
                    ),
                    const SizedBox(height: 6),
                    Row(
                      children: [
                        if (listing.kind != MarketKind.resale && listing.ratingCount > 0) ...[
                          RatingBadge(
                            key: Key('market-rating-${listing.id}'),
                            average: listing.ratingAvg,
                            count: listing.ratingCount,
                          ),
                          const SizedBox(width: 6),
                        ],
                        Expanded(
                          child: Text(
                            sectorCta(listing.sector),
                            key: Key('market-cta-${listing.id}'),
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            textAlign: TextAlign.right,
                            style: const TextStyle(
                              color: Color(0xFFC5A880),
                              fontSize: 12,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
