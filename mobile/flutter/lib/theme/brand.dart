import 'package:flutter/material.dart';

/// Azantix Obsidian-gold brand. One theme. Syne is the display face;
/// Outfit is the interface face. Heat is a gold-to-brass ramp, not a second colour.
abstract final class EvtixColors {
  static const ink = Color(0xFF0A0A0A);
  static const paper = Color(0xFFFFFFFF);
  static const gold = Color(0xFFD4AF37);
  static const gold2 = Color(0xFFF3E6C8);
  static const goldDeep = Color(0xFFC9A227);
  static const champagne = Color(0xFFE8D3A8);
  static const brass = Color(0xFFA8771F);
  static const ember = Color(0xFFC9A227);
  static const emberHover = Color(0xFFD4AF37);
  static const emberDeep = Color(0xFFA8771F);
  static const heatHot = Color(0xFF6E4510);
  static const error = Color(0xFFFF5A6A);
  static const warning = Color(0xFFFF6B3D);
  static const success = Color(0xFF3DDC97);
  static const moss = Color(0xFF145C3A);
  static const line = Color(0xFF6E5A32);
  static const card = Color(0xFF121212);
  static const whatsapp = Color(0xFF25D366);
  static const paperMuted = Color(0xFFE8D3A8);
}

ThemeData evtixTheme() {
  const outfit = TextStyle(fontFamily: 'Outfit', color: EvtixColors.paper);
  return ThemeData(
    useMaterial3: true,
    brightness: Brightness.dark,
    scaffoldBackgroundColor: EvtixColors.ink,
    canvasColor: EvtixColors.ink,
    fontFamily: 'Outfit',
    colorScheme: const ColorScheme.dark(
      surface: EvtixColors.ink,
      primary: EvtixColors.gold,
      onPrimary: EvtixColors.ink,
      secondary: EvtixColors.champagne,
      onSecondary: EvtixColors.ink,
      error: EvtixColors.error,
      onError: EvtixColors.ink,
      onSurface: EvtixColors.paper,
    ),
    textTheme: const TextTheme(
      bodyLarge: outfit,
      bodyMedium: TextStyle(fontFamily: 'Outfit', color: EvtixColors.paper, fontSize: 16, height: 1.35),
      bodySmall: TextStyle(fontFamily: 'Outfit', color: EvtixColors.paperMuted, fontSize: 13, height: 1.35),
      titleMedium: TextStyle(fontFamily: 'Outfit', color: EvtixColors.paper, fontSize: 16, fontWeight: FontWeight.w600),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: const Color(0xFF121212),
      hintStyle: const TextStyle(color: EvtixColors.paperMuted, fontFamily: 'Outfit'),
      labelStyle: const TextStyle(color: EvtixColors.paperMuted, fontFamily: 'Outfit'),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: const BorderSide(color: EvtixColors.line),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: const BorderSide(color: EvtixColors.gold, width: 1.4),
      ),
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: EvtixColors.ink,
      indicatorColor: EvtixColors.gold,
      labelTextStyle: WidgetStateProperty.resolveWith((states) {
        final selected = states.contains(WidgetState.selected);
        return TextStyle(
          fontFamily: 'Outfit',
          fontSize: 12,
          fontWeight: FontWeight.w600,
          color: selected ? EvtixColors.gold : EvtixColors.paperMuted,
        );
      }),
      iconTheme: WidgetStateProperty.resolveWith((states) {
        final selected = states.contains(WidgetState.selected);
        return IconThemeData(color: selected ? EvtixColors.ink : EvtixColors.paper);
      }),
    ),
    appBarTheme: const AppBarTheme(
      backgroundColor: EvtixColors.ink,
      foregroundColor: EvtixColors.paper,
      elevation: 0,
      centerTitle: false,
      titleTextStyle: TextStyle(
        fontFamily: 'Syne',
        color: EvtixColors.paper,
        fontSize: 18,
        fontWeight: FontWeight.w700,
        letterSpacing: 3,
      ),
    ),
    splashFactory: InkRipple.splashFactory,
  );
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
        fontFamily: 'Syne',
        fontSize: size,
        fontWeight: FontWeight.w700,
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
        letterSpacing: 2.2,
        fontWeight: FontWeight.w600,
        fontFamily: 'Outfit',
      ),
    );
  }
}
