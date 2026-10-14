import 'package:flutter/material.dart';

/// One set of brand colours for a brightness. Dark is the original Azantix
/// night palette; light keeps the same warmth on a paper background, with
/// accent text darkened so it passes WCAG AA on paper.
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
    bg: Color(0xFF0C0906),
    card: Color(0xFF1A140E),
    paper: Color(0xFFF6EFE3),
    paperMuted: Color(0xFFD9CBB6),
    gold: Color(0xFFE4B93B),
    gold2: Color(0xFFF3D27A),
    ember: Color(0xFFF07A45),
    error: Color(0xFFFF6B5E),
    success: Color(0xFF5CC98D),
    line: Color(0xFF75664F),
    inputFill: Color(0xFF16110C),
  );

  static const light = EvtixPalette(
    brightness: Brightness.light,
    bg: Color(0xFFF7F1E6),
    card: Color(0xFFFFFCF6),
    paper: Color(0xFF1C150E),
    paperMuted: Color(0xFF5A4C3A),
    gold: Color(0xFF7A5C0E),
    gold2: Color(0xFF6B4F0A),
    ember: Color(0xFFA8431A),
    error: Color(0xFFB42318),
    success: Color(0xFF24563B),
    line: Color(0xFF8C7B62),
    inputFill: Color(0xFFFFFFFF),
  );
}

/// Azantix brand. Text-role colours follow the active palette; fills
/// ([goldFill], [emberFill]) never change and always take [ink] labels, so
/// ember stays readable in both modes.
abstract final class EvtixColors {
  static EvtixPalette _p = EvtixPalette.dark;

  static EvtixPalette get palette => _p;
  static void use(Brightness b) => _p = b == Brightness.light ? EvtixPalette.light : EvtixPalette.dark;

  /// Near-black label colour for gold and ember fills, in both modes.
  static const ink = Color(0xFF0C0906);
  static const goldFill = Color(0xFFE4B93B);
  static const emberFill = Color(0xFFF07A45);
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
