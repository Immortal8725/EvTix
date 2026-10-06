import 'package:flutter/material.dart';

/// Azantix gold on near-black. Warning orange is separate from metallic gold.
abstract final class EvtixColors {
  static const ink = Color(0xFF0B0B0B);
  static const paper = Color(0xFFF7F4EF);
  static const gold = Color(0xFFD4AF37);
  static const gold2 = Color(0xFFE8D3A8);
  static const goldDeep = Color(0xFF6B4A10);
  static const ember = Color(0xFFFF8A3D);
  static const emberHover = Color(0xFFFF9A4A);
  static const emberDeep = Color(0xFFC4453A);
  static const heatLow = Color(0xFF8A5A12);
  static const heatMid = Color(0xFF6B4A10);
  static const heatHigh = Color(0xFF5C3A0C);
  static const heatHot = Color(0xFF3E2708);
  static const error = Color(0xFFFF6B5E);
  static const success = Color(0xFF5CC98D);
  static const moss = Color(0xFF2F6A4A);
  static const line = Color(0xFFA08050);
  static const card = Color(0xFF1A1A1A);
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
      secondary: EvtixColors.ember,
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
      fillColor: const Color(0xFF16110C),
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
      titleTextStyle: TextStyle(fontFamily: 'Fraunces', color: EvtixColors.paper, fontSize: 22, fontWeight: FontWeight.w600),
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
        fontFamily: 'Fraunces',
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
      ),
    );
  }
}
