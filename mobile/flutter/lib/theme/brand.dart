import 'package:flutter/material.dart';

/// Gold is the default. Navy is the second theme. Fills and text accents differ.
enum AzantixTheme { gold, navy }

abstract final class BrandPalettes {
  static AzantixTheme active = AzantixTheme.gold;

  static void use(String theme) {
    active = theme == 'navy' ? AzantixTheme.navy : AzantixTheme.gold;
  }
}

String canonicalTheme(String? raw) => raw == 'navy' ? 'navy' : 'gold';

/// Colours follow [BrandPalettes.active]. Read them when building, not in const styles.
abstract final class EvtixColors {
  static bool get _navy => BrandPalettes.active == AzantixTheme.navy;

  static Color get ink => _navy ? const Color(0xFF0B1026) : const Color(0xFF0B0B0B);
  static Color get paper => _navy ? const Color(0xFFFFFFFF) : const Color(0xFFF7F4EF);
  static Color get gold => _navy ? const Color(0xFF7EB6FF) : const Color(0xFFD4AF37);
  static Color get gold2 => _navy ? const Color(0xFFC4B5FD) : const Color(0xFFE8D3A8);
  static Color get goldDeep => _navy ? const Color(0xFF1248C8) : const Color(0xFF6B4A10);
  static Color get fill => _navy ? const Color(0xFF1E6BFF) : const Color(0xFFD4AF37);
  static Color get fillEnd => _navy ? const Color(0xFF7B3FF2) : const Color(0xFFD4AF37);
  static Color get onFill => _navy ? const Color(0xFFFFFFFF) : const Color(0xFF0B0B0B);
  static Color get ember => _navy ? const Color(0xFF7B3FF2) : const Color(0xFFFF8A3D);
  static Color get emberHover => _navy ? const Color(0xFF9A6AF6) : const Color(0xFFFF9A4A);
  static Color get emberDeep => _navy ? const Color(0xFF5B21B6) : const Color(0xFFC4453A);
  static Color get warning => _navy ? const Color(0xFFFBBF24) : const Color(0xFFFF8A3D);
  static Color get heatLow => _navy ? const Color(0xFF1558E0) : const Color(0xFF8A5A12);
  static Color get heatMid => _navy ? const Color(0xFF7B3FF2) : const Color(0xFF6B4A10);
  static Color get heatHigh => _navy ? const Color(0xFF5B21B6) : const Color(0xFF5C3A0C);
  static Color get heatHot => _navy ? const Color(0xFFBE185D) : const Color(0xFF3E2708);
  static Color get pinRing => _navy ? const Color(0xFF1558E0) : const Color(0xFFD4AF37);
  static Color get onPin => _navy ? const Color(0xFFFFFFFF) : const Color(0xFF0B0B0B);
  static Color get error => const Color(0xFFFF6B5E);
  static Color get success => const Color(0xFF5CC98D);
  static Color get moss => _navy ? const Color(0xFF24563B) : const Color(0xFF2F6A4A);
  static Color get line => _navy ? const Color(0xFF6A7896) : const Color(0xFFA08050);
  static Color get card => _navy ? const Color(0xFF1C2230) : const Color(0xFF1A1A1A);
  static Color get field => _navy ? const Color(0xFF141A33) : const Color(0xFF16110C);
  static Color get whatsapp => const Color(0xFF25D366);
  static Color get paperMuted => _navy ? const Color(0xFFC5D0E6) : const Color(0xFFE8D3A8);
  static String get wordmark => _navy ? 'assets/brand/wordmark-navy.png' : 'assets/brand/wordmark.png';
}

ThemeData evtixTheme() {
  final outfit = TextStyle(fontFamily: 'Outfit', color: EvtixColors.paper);
  return ThemeData(
    useMaterial3: true,
    brightness: Brightness.dark,
    scaffoldBackgroundColor: EvtixColors.ink,
    canvasColor: EvtixColors.ink,
    fontFamily: 'Outfit',
    colorScheme: ColorScheme.dark(
      surface: EvtixColors.ink,
      primary: EvtixColors.fill,
      onPrimary: EvtixColors.onFill,
      secondary: EvtixColors.ember,
      onSecondary: EvtixColors.onFill,
      error: EvtixColors.error,
      onError: EvtixColors.ink,
      onSurface: EvtixColors.paper,
    ),
    textTheme: TextTheme(
      bodyLarge: outfit,
      bodyMedium: TextStyle(fontFamily: 'Outfit', color: EvtixColors.paper, fontSize: 16, height: 1.35),
      bodySmall: TextStyle(fontFamily: 'Outfit', color: EvtixColors.paperMuted, fontSize: 13, height: 1.35),
      titleMedium: TextStyle(fontFamily: 'Outfit', color: EvtixColors.paper, fontSize: 16, fontWeight: FontWeight.w600),
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      fillColor: EvtixColors.field,
      hintStyle: TextStyle(color: EvtixColors.paperMuted, fontFamily: 'Outfit'),
      labelStyle: TextStyle(color: EvtixColors.paperMuted, fontFamily: 'Outfit'),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide(color: EvtixColors.line),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide(color: EvtixColors.fill, width: 1.4),
      ),
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: EvtixColors.ink,
      indicatorColor: EvtixColors.fill,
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
        return IconThemeData(color: selected ? EvtixColors.onFill : EvtixColors.paper);
      }),
    ),
    appBarTheme: AppBarTheme(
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
  const Display(this.text, {super.key, this.size = 32, this.color});

  final String text;
  final double size;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    return Text(
      text,
      style: TextStyle(
        fontFamily: 'Fraunces',
        fontSize: size,
        fontWeight: FontWeight.w600,
        fontVariations: const [FontVariation('wght', 600)],
        color: color ?? EvtixColors.paper,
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
      style: TextStyle(
        color: EvtixColors.gold,
        fontSize: 12,
        letterSpacing: 1.8,
        fontWeight: FontWeight.w600,
        fontFamily: 'Outfit',
      ),
    );
  }
}
