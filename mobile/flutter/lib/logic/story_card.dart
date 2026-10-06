import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/painting.dart';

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
  canvas.drawRect(const Rect.fromLTWH(0, 0, 1080, 1920), Paint()..color = const Color(0xFF0A0A0A));
  final glow = Paint()
    ..shader = ui.Gradient.radial(
      const Offset(540, 860),
      520,
      [const Color(0x38D4AF37), const Color(0x00D4AF37)],
    );
  canvas.drawRect(const Rect.fromLTWH(0, 0, 1080, 1920), glow);
  _ax(canvas, 80, 500, 1.15);
  _text(canvas, title, 80, 700, 920, 68, const Color(0xFFFFFFFF), FontWeight.w700, 'Syne', 4);
  _text(canvas, whenLabel, 80, 1040, 920, 36, const Color(0xFFD4AF37), FontWeight.w600, 'Outfit', 2);
  _text(canvas, venue, 80, 1120, 920, 32, const Color(0xFFE8D3A8), FontWeight.w500, 'Outfit', 3);
  canvas.drawRRect(
    RRect.fromRectAndRadius(const Rect.fromLTWH(80, 1280, 440, 88), const Radius.circular(44)),
    Paint()..color = const Color(0xFFD4AF37),
  );
  _text(canvas, 'Get tickets', 128, 1304, 340, 32, const Color(0xFF0A0A0A), FontWeight.w700, 'Outfit', 1);
  _text(canvas, url, 80, 1460, 920, 26, const Color(0xFFE8D3A8), FontWeight.w500, 'Outfit', 2);
  _text(canvas, 'AZANTIX', 80, 1560, 920, 30, const Color(0xFFD4AF37), FontWeight.w700, 'Syne', 1);
  _text(canvas, 'ACCESS, ELEVATED.', 80, 1620, 920, 22, const Color(0xFFE8D3A8), FontWeight.w500, 'Outfit', 1);
  final picture = recorder.endRecording();
  final image = await picture.toImage(width, height);
  final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
  image.dispose();
  return bytes!.buffer.asUint8List();
}

void _ax(Canvas canvas, double x, double y, double s) {
  final metal = Paint()
    ..style = PaintingStyle.stroke
    ..strokeWidth = 15 * s
    ..strokeJoin = ui.StrokeJoin.miter
    ..strokeCap = ui.StrokeCap.butt
    ..shader = ui.Gradient.linear(
      Offset(x, y),
      Offset(x + 120 * s, y + 120 * s),
      const [Color(0xFFF4E7C8), Color(0xFFD4AF37), Color(0xFFC9A227)],
      const [0, 0.55, 1],
    );
  final rose = Paint()
    ..style = PaintingStyle.stroke
    ..strokeWidth = 13.5 * s
    ..strokeCap = StrokeCap.butt
    ..color = const Color(0xFFE4B183);
  canvas.drawPath(
    Path()
      ..moveTo(x + 20 * s, y + 110 * s)
      ..lineTo(x + 52 * s, y + 16 * s)
      ..lineTo(x + 84 * s, y + 110 * s),
    metal,
  );
  canvas.drawLine(Offset(x + 114 * s, y + 30 * s), Offset(x + 72 * s, y + 110 * s), metal);
  canvas.drawLine(Offset(x + 70 * s, y + 32 * s), Offset(x + 114 * s, y + 110 * s), rose);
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
