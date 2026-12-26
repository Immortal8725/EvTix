import 'package:flutter/material.dart';

import '../logic/links.dart';
import '../logic/market.dart';
import '../logic/home_parity.dart';
import '../routes.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';
import '../widgets/photos.dart';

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
  var _category = '';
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

  /// Sell sheet: Offer a service and Sell from a shop are separate, like the website.
  void _openSell() {
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: EvtixColors.card,
      showDragHandle: true,
      isScrollControlled: true,
      builder: (sheetContext) => SafeArea(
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
                    title: Text(
                      o.label,
                      style: const TextStyle(fontWeight: FontWeight.w700),
                    ),
                    subtitle: Text(o.hint),
                    onTap: () {
                      Navigator.of(sheetContext).pop();
                      _openSite(o.path);
                    },
                  ),
                ),
            ],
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
    final base = publicSite.endsWith('/')
        ? publicSite.substring(0, publicSite.length - 1)
        : publicSite;
    EvtixScope.of(context).openUrl(Uri.parse(base + l.href));
  }

  @override
  Widget build(BuildContext context) {
    final shown = filterMarket(
      _all,
      category: _category,
      city: _city,
      query: _query,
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
                      hintText: 'Search events, churches, activities and shops',
                      prefixIcon: Icon(Icons.search),
                      isDense: true,
                    ),
                  ),
                ],
              ),
            ),
          ),
          SliverToBoxAdapter(child: _categoryStrip()),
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
                    _category.isEmpty
                        ? 'No listings here yet. Try another city.'
                        : 'No ${marketCategory(_category)?.label ?? ''} listings here yet. Try another city or category.',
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
                childAspectRatio: 0.74,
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

  Widget _categoryStrip() {
    final cards = <(String, String, IconData)>[
      ('', 'All', Icons.grid_view_rounded),
      for (final c in marketCategories) (c.slug, c.shortLabel, _icon(c.slug)),
    ];
    return SizedBox(
      height: 92,
      child: ListView.separated(
        key: const Key('market-categories'),
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 4),
        itemCount: cards.length,
        separatorBuilder: (_, _) => const SizedBox(width: 8),
        itemBuilder: (context, i) {
          final (slug, label, icon) = cards[i];
          final on = slug == _category;
          return Semantics(
            button: true,
            selected: on,
            child: InkWell(
              key: Key('market-cat-${slug.isEmpty ? 'all' : slug}'),
              borderRadius: BorderRadius.circular(14),
              onTap: () => setState(() => _category = slug),
              child: Container(
                width: 86,
                decoration: BoxDecoration(
                  color: EvtixColors.card,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(
                    color: on ? EvtixColors.gold : EvtixColors.line,
                    width: on ? 1.6 : 1,
                  ),
                ),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Icon(
                      icon,
                      color: on ? EvtixColors.gold : EvtixColors.paperMuted,
                      size: 24,
                    ),
                    const SizedBox(height: 6),
                    Text(
                      label,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: on ? EvtixColors.gold : EvtixColors.paper,
                        fontWeight: FontWeight.w600,
                        fontSize: 12,
                      ),
                    ),
                  ],
                ),
              ),
            ),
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

  static IconData _icon(String slug) => switch (slug) {
    'tickets' => Icons.local_activity_outlined,
    'churches' => Icons.church_outlined,
    'activities' => Icons.explore_outlined,
    'food' => Icons.restaurant_outlined,
    'catering' => Icons.room_service_outlined,
    'beauty' => Icons.content_cut,
    'services' => Icons.handyman_outlined,
    'fashion' => Icons.checkroom_outlined,
    _ => Icons.storefront_outlined,
  };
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
