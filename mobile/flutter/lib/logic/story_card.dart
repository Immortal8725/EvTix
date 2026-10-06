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
  canvas.drawRect(const Rect.fromLTWH(0, 0, 1080, 1920), Paint()..color = const Color(0xFF0B0B0B));
  final logo = await _logo();
  if (logo != null) {
    final dw = 520.0;
    final dh = logo.height * dw / logo.width;
    canvas.drawImageRect(
      logo,
      Rect.fromLTWH(0, 0, logo.width.toDouble(), logo.height.toDouble()),
      Rect.fromLTWH(80, 440, dw, dh),
      Paint(),
    );
    logo.dispose();
  }
  _text(canvas, 'Access, Elevated.', 80, 540, 920, 36, const Color(0xFFD4AF37), FontWeight.w600, 'Outfit', 1);
  _text(canvas, 'Tickets · Events · Nightlife', 80, 590, 920, 22, const Color(0xFFE8D3A8), FontWeight.w500, 'Outfit', 1);
  canvas.drawRect(const Rect.fromLTWH(80, 650, 120, 8), Paint()..color = const Color(0xFFD4AF37));
  _text(canvas, title, 80, 700, 920, 72, const Color(0xFFF7F4EF), FontWeight.w600, 'Fraunces', 4);
  _text(canvas, whenLabel, 80, 1040, 920, 36, const Color(0xFFD4AF37), FontWeight.w600, 'Outfit', 2);
  _text(canvas, venue, 80, 1120, 920, 32, const Color(0xFFE8D3A8), FontWeight.w500, 'Outfit', 3);
  canvas.drawRRect(
    RRect.fromRectAndRadius(const Rect.fromLTWH(80, 1280, 420, 88), const Radius.circular(44)),
    Paint()..color = const Color(0xFFD4AF37),
  );
  _text(canvas, 'Get tickets', 128, 1304, 340, 32, const Color(0xFF0B0B0B), FontWeight.w700, 'Outfit', 1);
  _text(canvas, url, 80, 1460, 920, 26, const Color(0xFFE8D3A8), FontWeight.w500, 'Outfit', 2);
  _text(canvas, 'Access, Elevated.', 80, 1580, 920, 32, const Color(0xFFD4AF37), FontWeight.w600, 'Outfit', 1);
  final picture = recorder.endRecording();
  final image = await picture.toImage(width, height);
  final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
  image.dispose();
  return bytes!.buffer.asUint8List();
}

Future<ui.Image?> _logo() async {
  try {
    final data = await rootBundle.load('assets/brand/wordmark.png');
    final codec = await ui.instantiateImageCodec(data.buffer.asUint8List());
    final frame = await codec.getNextFrame();
    return frame.image;
  } catch (_) {
    return null;
  }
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
