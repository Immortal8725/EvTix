import 'package:flutter/material.dart';

/// Azantix trial palette. Primary fills are electric blue; labels on those fills are white.
/// [gold] is the lighter blue used for text on navy, where #1E6BFF is 4.12:1.
abstract final class EvtixColors {
  static const ink = Color(0xFF0B1026);
  static const paper = Color(0xFFFFFFFF);
  static const card = Color(0xFF1C2230);
  static const blue = Color(0xFF1E6BFF);
  static const violet = Color(0xFF7B3FF2);
  static const gold = Color(0xFF7EB6FF);
  static const gold2 = Color(0xFFC4B5FD);
  static const goldDeep = Color(0xFF1248C8);
  static const ember = Color(0xFF7B3FF2);
  static const emberHover = Color(0xFF9A6AF6);
  static const emberDeep = Color(0xFF5B21B6);
  static const pin = Color(0xFF1558E0);
  static const heatCool = Color(0xFF1558E0);
  static const heatMid = Color(0xFF7B3FF2);
  static const heatWarm = Color(0xFF5B21B6);
  static const heatHot = Color(0xFFBE185D);
  static const error = Color(0xFFFF6B5E);
  static const success = Color(0xFF5CC98D);
  static const warning = Color(0xFFFBBF24);
  static const moss = Color(0xFF24563B);
  static const line = Color(0xFF6A7896);
  static const whatsapp = Color(0xFF25D366);
  static const paperMuted = Color(0xFFC5D0E6);
}

const _body = [FontVariation('wght', 500)];
const _title = [FontVariation('wght', 600)];

ThemeData evtixTheme() {
  const outfit = TextStyle(fontFamily: 'Outfit', color: EvtixColors.paper, fontVariations: _body);
  return ThemeData(
    useMaterial3: true,
    brightness: Brightness.dark,
    scaffoldBackgroundColor: EvtixColors.ink,
    canvasColor: EvtixColors.ink,
    fontFamily: 'Outfit',
    colorScheme: const ColorScheme.dark(
      surface: EvtixColors.ink,
      primary: EvtixColors.blue,
      onPrimary: EvtixColors.paper,
      secondary: EvtixColors.violet,
      onSecondary: EvtixColors.paper,
      error: EvtixColors.error,
      onError: EvtixColors.ink,
      onSurface: EvtixColors.paper,
    ),
    textTheme: const TextTheme(
      bodyLarge: outfit,
      bodyMedium: TextStyle(fontFamily: 'Outfit', color: EvtixColors.paper, fontSize: 16, height: 1.35, fontVariations: _body),
      bodySmall: TextStyle(fontFamily: 'Outfit', color: EvtixColors.paperMuted, fontSize: 13, height: 1.35, fontVariations: _body),
      titleMedium: TextStyle(fontFamily: 'Outfit', color: EvtixColors.paper, fontSize: 16, fontWeight: FontWeight.w600, fontVariations: _title),
      titleLarge: TextStyle(fontFamily: 'Outfit', color: EvtixColors.paper, fontSize: 22, fontWeight: FontWeight.w600, fontVariations: _title),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: const Color(0xFF141A33),
      hintStyle: const TextStyle(color: EvtixColors.paperMuted, fontFamily: 'Outfit', fontVariations: _body),
      labelStyle: const TextStyle(color: EvtixColors.paperMuted, fontFamily: 'Outfit', fontVariations: _body),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: const BorderSide(color: EvtixColors.line),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: const BorderSide(color: EvtixColors.blue, width: 1.4),
      ),
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: EvtixColors.ink,
      indicatorColor: EvtixColors.blue,
      labelTextStyle: WidgetStateProperty.resolveWith((states) {
        final selected = states.contains(WidgetState.selected);
        return TextStyle(
          fontFamily: 'Outfit',
          fontSize: 12,
          fontWeight: FontWeight.w600,
          fontVariations: _title,
          color: selected ? EvtixColors.gold : EvtixColors.paperMuted,
        );
      }),
      iconTheme: WidgetStateProperty.resolveWith((states) {
        final selected = states.contains(WidgetState.selected);
        return IconThemeData(color: selected ? EvtixColors.paper : EvtixColors.paper);
      }),
    ),
    appBarTheme: const AppBarTheme(
      backgroundColor: EvtixColors.ink,
      foregroundColor: EvtixColors.paper,
      elevation: 0,
      centerTitle: false,
      titleTextStyle: TextStyle(fontFamily: 'Outfit', color: EvtixColors.paper, fontSize: 22, fontWeight: FontWeight.w600, fontVariations: _title),
    ),
    splashFactory: InkRipple.splashFactory,
  );
}

class AzantixLogo extends StatelessWidget {
  const AzantixLogo({super.key, this.height = 26});

  final double height;

  @override
  Widget build(BuildContext context) {
    return Image.asset(
      'assets/brand/wordmark-dark.png',
      height: height,
      fit: BoxFit.contain,
      semanticLabel: 'Azantix',
    );
  }
}

class Display extends StatelessWidget {
  const Display(this.text, {super.key, this.size = 32, this.color = EvtixColors.paper});

  final String text;
  final double size;
  final Color color;

  @override
  Widget build(BuildContext context) {
    return Text(
      text,
      style: TextStyle(
        fontFamily: 'Outfit',
        fontSize: size,
        fontWeight: FontWeight.w600,
        fontVariations: const [FontVariation('wght', 600)],
        color: color,
        height: 1.05,
      ),
    );
  }
}

class Kicker extends StatelessWidget {
  const Kicker(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) {
    return Text(
      text.toUpperCase(),
      style: const TextStyle(
        color: EvtixColors.gold,
        fontSize: 12,
        letterSpacing: 1.8,
        fontWeight: FontWeight.w600,
        fontFamily: 'Outfit',
        fontVariations: [FontVariation('wght', 600)],
      ),
    );
  }
}
