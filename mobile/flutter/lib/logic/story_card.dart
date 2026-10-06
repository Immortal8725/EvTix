import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/painting.dart';
import 'package:flutter/services.dart';

/// 1080×1920 story card. Title and date sit in the middle band so a square
/// crop still shows them.
Future<Uint8List> storyPng({
  required String title,
  required String whenLabel,
  required String venue,
  required String url,
}) async {
  const width = 1080;
  const height = 1920;
  final recorder = ui.PictureRecorder();
  final canvas = Canvas(recorder, Rect.fromLTWH(0, 0, width.toDouble(), height.toDouble()));
  canvas.drawRect(const Rect.fromLTWH(0, 0, 1080, 1920), Paint()..color = const Color(0xFF0B1026));
  final bar = Paint()
    ..shader = ui.Gradient.linear(
      const Offset(80, 620),
      const Offset(280, 620),
      const [Color(0xFF1E6BFF), Color(0xFF7B3FF2)],
    );
  canvas.drawRect(const Rect.fromLTWH(80, 620, 160, 8), bar);
  _text(canvas, title, 80, 680, 920, 72, const Color(0xFFFFFFFF), FontWeight.w600, 'Outfit', 4);
  _text(canvas, whenLabel, 80, 1040, 920, 36, const Color(0xFF7EB6FF), FontWeight.w600, 'Outfit', 2);
  _text(canvas, venue, 80, 1120, 920, 32, const Color(0xFFC5D0E6), FontWeight.w500, 'Outfit', 3);
  final pill = Paint()
    ..shader = ui.Gradient.linear(
      const Offset(80, 1280),
      const Offset(500, 1280),
      const [Color(0xFF1E6BFF), Color(0xFF7B3FF2)],
    );
  canvas.drawRRect(
    RRect.fromRectAndRadius(const Rect.fromLTWH(80, 1280, 420, 88), const Radius.circular(44)),
    pill,
  );
  _text(canvas, 'Get tickets', 128, 1304, 340, 32, const Color(0xFFFFFFFF), FontWeight.w700, 'Outfit', 1);
  _text(canvas, url, 80, 1460, 920, 26, const Color(0xFFC5D0E6), FontWeight.w500, 'Outfit', 2);
  try {
    final data = await rootBundle.load('assets/brand/wordmark-dark-tagline.png');
    final codec = await ui.instantiateImageCodec(data.buffer.asUint8List());
    final frame = await codec.getNextFrame();
    canvas.drawImageRect(
      frame.image,
      Rect.fromLTWH(0, 0, frame.image.width.toDouble(), frame.image.height.toDouble()),
      const Rect.fromLTWH(80, 1688, 720, 158),
      Paint(),
    );
    frame.image.dispose();
  } catch (_) {
    _text(canvas, 'AZANTIX', 80, 1660, 920, 32, const Color(0xFFFFFFFF), FontWeight.w600, 'Outfit', 1);
    _text(canvas, 'Access, Elevated.', 80, 1712, 920, 28, const Color(0xFFFFFFFF), FontWeight.w500, 'Outfit', 1);
    _text(canvas, 'Tickets · Events · Nightlife', 80, 1756, 920, 18, const Color(0xFFC5D0E6), FontWeight.w500, 'Outfit', 1);
  }
  final picture = recorder.endRecording();
  final image = await picture.toImage(width, height);
  final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
  image.dispose();
  return bytes!.buffer.asUint8List();
}

void _text(
  Canvas canvas,
  String text,
  double x,
  double y,
  double maxWidth,
  double size,
  Color color,
  FontWeight weight,
  String family,
  int maxLines,
) {
  final builder = ui.ParagraphBuilder(
    ui.ParagraphStyle(fontFamily: family, fontSize: size, fontWeight: weight, maxLines: maxLines),
  )
    ..pushStyle(ui.TextStyle(color: color, fontFamily: family, fontSize: size, fontWeight: weight))
    ..addText(text);
  final paragraph = builder.build()..layout(ui.ParagraphConstraints(width: maxWidth));
  canvas.drawParagraph(paragraph, Offset(x, y));
}
