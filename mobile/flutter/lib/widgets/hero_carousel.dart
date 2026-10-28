import 'dart:async';

import 'package:flutter/material.dart';

import '../api/models.dart';
import '../logic/attendance.dart';
import '../logic/money.dart';
import '../routes.dart';
import '../scope.dart';
import '../theme/brand.dart';
import '../theme/controls.dart';
import 'photos.dart';

/// Home poster carousel, same feed as the website (GET /events/hero): featured first, then upcoming events
/// with posters. Swipe, dots, auto-advance every 6 s, pauses while touched, still when the phone asks for
/// reduced motion. Hidden when there is nothing to show.
class HeroCarousel extends StatefulWidget {
  const HeroCarousel({super.key, this.preview, this.interval = const Duration(seconds: 6)});

  final List<EvtixEvent>? preview;
  final Duration interval;

  @override
  State<HeroCarousel> createState() => _HeroCarouselState();
}

class _HeroCarouselState extends State<HeroCarousel> {
  final _page = PageController();
  List<EvtixEvent> _slides = const [];
  var _index = 0;
  var _touching = false;
  var _started = false;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    if (widget.preview != null) _slides = widget.preview!.take(5).toList();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    if (widget.preview == null) _load();
    _restart();
  }

  Future<void> _load() async {
    try {
      final rows = await EvtixScope.of(context).api.heroEvents();
      if (!mounted) return;
      setState(() => _slides = rows.take(5).toList());
      _restart();
    } catch (_) {
      // Carousel is optional: the list below still loads.
    }
  }

  bool get _reducedMotion => MediaQuery.maybeOf(context)?.disableAnimations ?? false;

  void _restart() {
    _timer?.cancel();
    if (_slides.length < 2) return;
    _timer = Timer.periodic(widget.interval, (_) {
      if (!mounted || _touching || _reducedMotion || !_page.hasClients) return;
      final next = nextSlide(_index, _slides.length);
      _page.animateToPage(next, duration: const Duration(milliseconds: 450), curve: Curves.easeOut);
    });
  }

  @override
  void dispose() {
    _timer?.cancel();
    _page.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (_slides.isEmpty) return const SizedBox.shrink();
    return Column(
      key: const Key('hero-carousel'),
      children: [
        Listener(
          onPointerDown: (_) => _touching = true,
          onPointerUp: (_) => _touching = false,
          onPointerCancel: (_) => _touching = false,
          child: SizedBox(
            height: 240,
            child: PageView.builder(
              controller: _page,
              itemCount: _slides.length,
              onPageChanged: (i) => setState(() => _index = i),
              itemBuilder: (context, i) => _Slide(event: _slides[i], position: i + 1, of: _slides.length),
            ),
          ),
        ),
        const SizedBox(height: 8),
        Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            for (var i = 0; i < _slides.length; i++)
              GestureDetector(
                onTap: () => _page.hasClients
                    ? (_reducedMotion ? _page.jumpToPage(i) : _page.animateToPage(i, duration: const Duration(milliseconds: 300), curve: Curves.easeOut))
                    : null,
                child: Semantics(
                  label: 'Poster ${i + 1} of ${_slides.length}',
                  selected: i == _index,
                  child: AnimatedContainer(
                    key: Key('hero-dot-$i'),
                    duration: const Duration(milliseconds: 200),
                    margin: const EdgeInsets.symmetric(horizontal: 4, vertical: 8),
                    width: i == _index ? 18 : 8,
                    height: 8,
                    decoration: BoxDecoration(
                      color: i == _index ? EvtixColors.gold : EvtixColors.line,
                      borderRadius: BorderRadius.circular(99),
                    ),
                  ),
                ),
              ),
          ],
        ),
        const SizedBox(height: 8),
      ],
    );
  }
}

class _Slide extends StatelessWidget {
  const _Slide({required this.event, required this.position, required this.of});

  final EvtixEvent event;
  final int position;
  final int of;

  @override
  Widget build(BuildContext context) {
    final url = event.posterUrl;
    return Semantics(
      button: true,
      label: '${event.featured ? 'Featured: ' : ''}${event.title}, poster $position of $of',
      child: GestureDetector(
        onTap: () => Navigator.of(context).pushNamed(Routes.event, arguments: event.slug),
        child: ClipRRect(
          borderRadius: BorderRadius.circular(16),
          child: Stack(
            fit: StackFit.expand,
            children: [
              if (EventBanner.usable(url))
                Image(
                  image: netImage(url),
                  fit: BoxFit.cover,
                  errorBuilder: (context, error, stack) => EventPlaceholder(event.title, height: 240),
                )
              else
                EventPlaceholder(event.title, height: 240),
              const DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [Color(0x00000000), Color(0xCC0E0814)],
                    stops: [.35, 1],
                  ),
                ),
              ),
              if (event.featured)
                Positioned(
                  top: 12,
                  left: 12,
                  child: Container(
                    key: const Key('hero-featured'),
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                    decoration: BoxDecoration(color: const Color(0xFFE7CCFF), borderRadius: BorderRadius.circular(99)),
                    child: const Text('Featured', style: TextStyle(color: Color(0xFF1A1020), fontWeight: FontWeight.w700, fontSize: 12)),
                  ),
                ),
              Positioned(
                left: 14,
                right: 14,
                bottom: 12,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(event.title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontFamily: 'Fraunces', fontSize: 24, fontWeight: FontWeight.w600, color: Colors.white)),
                    Text([whenLabel(event.startDateTime), event.venueName, event.city].where((s) => s.isNotEmpty).join(' · '),
                        maxLines: 1, overflow: TextOverflow.ellipsis, style: const TextStyle(color: Color(0xFFE9E1F0))),
                    const SizedBox(height: 8),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                      decoration: BoxDecoration(color: const Color(0xFFE7CCFF), borderRadius: BorderRadius.circular(99)),
                      child: Text(event.isFree ? 'Get a free ticket' : 'Get tickets',
                          style: const TextStyle(color: Color(0xFF1A1020), fontWeight: FontWeight.w700)),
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
