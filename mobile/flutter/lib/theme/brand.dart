import 'package:flutter/material.dart';

/// One set of brand colours for a brightness. Dark is lavender (hue 272);
/// light is near-black on light grey (hue 104). All text roles pass WCAG AA
/// on both the page and card colours; cards also get a border because the
/// card and page colours are close.
class EvtixPalette {
  const EvtixPalette({
    required this.brightness,
    required this.bg,
    required this.card,
    required this.paper,
    required this.paperMuted,
    required this.gold,
    required this.gold2,
    required this.ember,
    required this.error,
    required this.success,
    required this.line,
    required this.inputFill,
  });

  final Brightness brightness;
  final Color bg;
  final Color card;
  final Color paper;
  final Color paperMuted;
  final Color gold;
  final Color gold2;
  final Color ember;
  final Color error;
  final Color success;
  final Color line;
  final Color inputFill;

  static const dark = EvtixPalette(
    brightness: Brightness.dark,
    bg: Color(0xFF0E0A12),
    card: Color(0xFF151018),
    paper: Color(0xFFF2EAFB),
    paperMuted: Color(0xFFC9B9D8),
    gold: Color(0xFFDAC2F0),
    gold2: Color(0xFFE7CCFF),
    ember: Color(0xFFE7CCFF),
    error: Color(0xFFFF8A80),
    success: Color(0xFF7FD49B),
    line: Color(0xFF6E5C80),
    inputFill: Color(0xFF271D30),
  );

  static const light = EvtixPalette(
    brightness: Brightness.light,
    bg: Color(0xFFECEEEB),
    card: Color(0xFFF5F5F5),
    paper: Color(0xFF1F261D),
    paperMuted: Color(0xFF4A5247),
    gold: Color(0xFF242C21),
    gold2: Color(0xFF1F261D),
    ember: Color(0xFF1F261D),
    error: Color(0xFFB42318),
    success: Color(0xFF1E6B3A),
    line: Color(0xFF7F867C),
    inputFill: Color(0xFFF5F5F5),
  );
}

/// Azantix brand. Text-role colours and fills follow the active palette;
/// primary fills always take [ink] labels.
abstract final class EvtixColors {
  static EvtixPalette _p = EvtixPalette.dark;

  static EvtixPalette get palette => _p;
  static void use(Brightness b) => _p = b == Brightness.light ? EvtixPalette.light : EvtixPalette.dark;

  /// Label on primary fills: #1A1020 on lavender (dark), white on near-black (light).
  static Color get ink => _p.brightness == Brightness.dark ? const Color(0xFF1A1020) : const Color(0xFFFFFFFF);

  /// Primary action fill: lavender #E7CCFF (dark) or near-black #1F261D (light).
  static Color get goldFill => _p.brightness == Brightness.dark ? const Color(0xFFE7CCFF) : const Color(0xFF1F261D);
  static Color get emberFill => goldFill;

  /// Dark label for the WhatsApp green, in both modes (about 9:1).
  static const onWhatsapp = Color(0xFF0B1A10);
  static const emberHover = Color(0xFFFF8C5A);
  static const emberDeep = Color(0xFFD85A2A);
  static const heatHot = Color(0xFF9C2A10);
  static const whatsapp = Color(0xFF25D366);

  static Color get bg => _p.bg;
  static Color get card => _p.card;
  static Color get paper => _p.paper;
  static Color get paperMuted => _p.paperMuted;
  static Color get gold => _p.gold;
  static Color get gold2 => _p.gold2;
  static Color get ember => _p.ember;
  static Color get error => _p.error;
  static Color get success => _p.success;
  static Color get line => _p.line;
}

ThemeData evtixTheme([Brightness brightness = Brightness.dark]) {
  EvtixColors.use(brightness);
  final dark = brightness == Brightness.dark;
  final outfit = TextStyle(fontFamily: 'Outfit', color: EvtixColors.paper);
  return ThemeData(
    useMaterial3: true,
    brightness: brightness,
    scaffoldBackgroundColor: EvtixColors.bg,
    canvasColor: EvtixColors.bg,
    fontFamily: 'Outfit',
    colorScheme: (dark ? const ColorScheme.dark() : const ColorScheme.light()).copyWith(
      surface: EvtixColors.bg,
      primary: EvtixColors.goldFill,
      onPrimary: EvtixColors.ink,
      secondary: EvtixColors.emberFill,
      onSecondary: EvtixColors.ink,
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
      fillColor: EvtixColors.palette.inputFill,
      hintStyle: TextStyle(color: EvtixColors.paperMuted, fontFamily: 'Outfit'),
      labelStyle: TextStyle(color: EvtixColors.paperMuted, fontFamily: 'Outfit'),
      enabledBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide(color: EvtixColors.line),
      ),
      focusedBorder: OutlineInputBorder(
        borderRadius: BorderRadius.circular(14),
        borderSide: BorderSide(color: EvtixColors.gold, width: 1.4),
      ),
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: EvtixColors.bg,
      indicatorColor: EvtixColors.goldFill,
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
    appBarTheme: AppBarTheme(
      backgroundColor: EvtixColors.bg,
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
