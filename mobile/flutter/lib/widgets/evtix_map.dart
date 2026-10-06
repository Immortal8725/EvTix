import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:http/http.dart' as http;

import '../logic/nearby.dart';
import '../theme/brand.dart';

class EvtixMap extends StatefulWidget {
  const EvtixMap({
    super.key,
    required this.lat,
    required this.lng,
    required this.pins,
    required this.showHeat,
    this.onOpen,
    this.loadTiles = true,
    this.zoom = 13,
  });

  final double lat;
  final double lng;
  final List<MapEvent> pins;
  final bool showHeat;
  final ValueChanged<String>? onOpen;
  final bool loadTiles;
  final int zoom;

  @override
  State<EvtixMap> createState() => _EvtixMapState();
}

class _EvtixMapState extends State<EvtixMap> {
  static const _tile = 256.0;
  late double _lat;
  late double _lng;
  late int _zoom;
  final Map<String, Uint8List> _tiles = {};
  String _queued = '';

  @override
  void initState() {
    super.initState();
    _lat = widget.lat;
    _lng = widget.lng;
    _zoom = widget.zoom;
  }

  @override
  void didUpdateWidget(EvtixMap oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.lat != widget.lat || oldWidget.lng != widget.lng) {
      _lat = widget.lat;
      _lng = widget.lng;
    }
    if (oldWidget.zoom != widget.zoom) _zoom = widget.zoom;
  }

  void _queue(Size size) {
    if (!widget.loadTiles) return;
    final signature = '${_lat.toStringAsFixed(4)},${_lng.toStringAsFixed(4)},$_zoom,${size.width.round()}';
    if (signature == _queued) return;
    _queued = signature;
    final origin = project(_lat, _lng, _zoom);
    final x0 = (origin.x - size.width / 2 / _tile).floor();
    final x1 = (origin.x + size.width / 2 / _tile).ceil();
    final y0 = (origin.y - size.height / 2 / _tile).floor();
    final y1 = (origin.y + size.height / 2 / _tile).ceil();
    final limit = 1 << _zoom;
    for (var x = x0; x <= x1; x++) {
      for (var y = y0; y <= y1; y++) {
        if (x < 0 || y < 0 || x >= limit || y >= limit) continue;
        final key = '$_zoom/$x/$y';
        if (_tiles.containsKey(key)) continue;
        _fetch(key, x, y);
      }
    }
  }

  Future<void> _fetch(String key, int x, int y) async {
    try {
      final response = await http
          .get(Uri.parse('https://tile.openstreetmap.org/$_zoom/$x/$y.png'), headers: const {'User-Agent': 'AzantixBuyer/1.0 (za.evtix.buyer)'})
          .timeout(const Duration(seconds: 6));
      if (!mounted || response.statusCode != 200 || response.bodyBytes.isEmpty) return;
      setState(() {
        if (_tiles.length > 48) _tiles.remove(_tiles.keys.first);
        _tiles[key] = response.bodyBytes;
      });
    } catch (_) {}
  }

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(16),
      child: LayoutBuilder(
        builder: (context, constraints) {
          final size = Size(constraints.maxWidth, constraints.maxHeight);
          if (widget.loadTiles) {
            WidgetsBinding.instance.addPostFrameCallback((_) {
              if (mounted) _queue(size);
            });
          }
          final origin = project(_lat, _lng, _zoom);
          final tiles = <Widget>[];
          final limit = 1 << _zoom;
          final x0 = (origin.x - size.width / 2 / _tile).floor();
          final x1 = (origin.x + size.width / 2 / _tile).ceil();
          final y0 = (origin.y - size.height / 2 / _tile).floor();
          final y1 = (origin.y + size.height / 2 / _tile).ceil();
          for (var x = x0; x <= x1; x++) {
            for (var y = y0; y <= y1; y++) {
              if (x < 0 || y < 0 || x >= limit || y >= limit) continue;
              final bytes = _tiles['$_zoom/$x/$y'];
              if (bytes == null) continue;
              final left = size.width / 2 + (x - origin.x) * _tile;
              final top = size.height / 2 + (y - origin.y) * _tile;
              tiles.add(Positioned(
                left: left,
                top: top,
                width: _tile,
                height: _tile,
                child: Image.memory(bytes, fit: BoxFit.cover, gaplessPlayback: true),
              ));
            }
          }
          final marks = <Widget>[];
          for (final pin in widget.pins) {
            if (pin.lat == null || pin.lng == null) continue;
            final point = project(pin.lat!, pin.lng!, _zoom);
            final dx = size.width / 2 + (point.x - origin.x) * _tile;
            final dy = size.height / 2 + (point.y - origin.y) * _tile;
            if (dx < -40 || dy < -40 || dx > size.width + 40 || dy > size.height + 40) continue;
            if (widget.showHeat) {
              final weight = heatWeight(pin.interestedCount);
              final hot = (0.28 + weight * 0.03).clamp(0.28, 0.7).toDouble();
              final diameter = (48 + (weight * 10).clamp(0, 90)).toDouble();
              final heat = heatColor(pin.interestedCount);
              marks.add(Positioned(
                left: dx - diameter / 2,
                top: dy - diameter / 2,
                child: IgnorePointer(
                  child: Container(
                    key: Key('heat-${pin.slug}'),
                    width: diameter,
                    height: diameter,
                    decoration: BoxDecoration(
                      shape: BoxShape.circle,
                      gradient: RadialGradient(colors: [
                        heat.withValues(alpha: (0.55 + hot).clamp(0.55, 0.92).toDouble()),
                        EvtixColors.heatLow.withValues(alpha: 0.28),
                        EvtixColors.heatLow.withValues(alpha: 0),
                      ]),
                    ),
                  ),
                ),
              ));
            }
            marks.add(Positioned(
              left: dx - 8,
              top: dy - 8,
              child: GestureDetector(
                key: Key('pin-${pin.slug}'),
                onTap: () => widget.onOpen?.call(pin.slug),
                child: Semantics(
                  button: true,
                  label: pin.interestedCount > 0 ? '${pin.title}, ${pin.interestedCount} interested' : pin.title,
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Container(
                        width: 16,
                        height: 16,
                        decoration: BoxDecoration(
                          color: EvtixColors.ink,
                          shape: BoxShape.circle,
                          border: Border.all(color: EvtixColors.gold, width: 3),
                          boxShadow: const [BoxShadow(color: EvtixColors.ink, spreadRadius: 2)],
                        ),
                      ),
                      if (pin.interestedCount > 0) ...[
                        const SizedBox(width: 4),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                          decoration: BoxDecoration(
                            color: EvtixColors.gold,
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(color: EvtixColors.ink),
                          ),
                          child: Text(
                            '${pin.interestedCount}',
                            style: const TextStyle(color: EvtixColors.ink, fontSize: 11, fontWeight: FontWeight.w700),
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
            ));
          }
          return GestureDetector(
            onPanUpdate: (details) {
              final world = project(_lat, _lng, _zoom);
              final next = unproject(WorldXY(world.x - details.delta.dx / _tile, world.y - details.delta.dy / _tile), _zoom);
              setState(() {
                _lat = next.lat.clamp(-85.0, 85.0);
                _lng = next.lng;
              });
            },
            child: Stack(
              children: [
                const Positioned.fill(child: CustomPaint(painter: _PaperMapPainter())),
                ...tiles,
                ...marks,
                Positioned(
                  right: 8,
                  bottom: 8,
                  child: Column(
                    children: [
                      _Zoom(label: '+', onTap: () => setState(() => _zoom = (_zoom + 1).clamp(11, 16))),
                      const SizedBox(height: 6),
                      _Zoom(label: '−', onTap: () => setState(() => _zoom = (_zoom - 1).clamp(11, 16))),
                    ],
                  ),
                ),
              ],
            ),
          );
        },
      ),
    );
  }
}

class _Zoom extends StatelessWidget {
  const _Zoom({required this.label, required this.onTap});
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: EvtixColors.gold,
      borderRadius: BorderRadius.circular(8),
      child: InkWell(
        onTap: onTap,
        child: SizedBox(
          width: 36,
          height: 36,
          child: Center(child: Text(label, style: const TextStyle(color: EvtixColors.ink, fontSize: 20, fontWeight: FontWeight.w700))),
        ),
      ),
    );
  }
}

class _PaperMapPainter extends CustomPainter {
  const _PaperMapPainter();

  @override
  void paint(Canvas canvas, Size size) {
    canvas.drawRect(Offset.zero & size, Paint()..color = const Color(0xFFD9D0C1));
    final line = Paint()
      ..color = const Color(0xFFC4B49A)
      ..strokeWidth = 1;
    for (var x = 0.0; x < size.width; x += 28) {
      canvas.drawLine(Offset(x, 0), Offset(x, size.height), line);
    }
    for (var y = 0.0; y < size.height; y += 28) {
      canvas.drawLine(Offset(0, y), Offset(size.width, y), line);
    }
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
