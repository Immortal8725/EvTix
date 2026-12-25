import 'package:flutter/material.dart';

/// One set of brand colours for a brightness. Dark is the Azantix identity:
/// Obsidian Black canvas, Charcoal Slate surfaces, Cream White text, Rich Gold
/// branding (wordmark, active nav, borders) and Deep Emerald engagement actions.
/// Light is near-black on light grey (hue 104) and keeps its original look. All text roles pass WCAG AA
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
    bg: Color(0xFF121212),
    card: Color(0xFF1E1E1E),
    paper: Color(0xFFF5F2EB),
    paperMuted: Color(0xFFA3A098),
    gold: Color(0xFFC5A880),
    gold2: Color(0xFFD8C3A3),
    ember: Color(0xFFC5A880),
    error: Color(0xFFFF8A80),
    success: Color(0xFF7FD49B),
    line: Color(0xFF7A756A),
    inputFill: Color(0xFF262626),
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

  /// Label on primary fills: Obsidian #121212 on Deep Emerald (dark; 5.0:1, while white is
  /// only 3.8:1), white on near-black (light).
  static Color get ink => _p.brightness == Brightness.dark ? const Color(0xFF121212) : const Color(0xFFFFFFFF);

  /// Primary action fill for engagement CTAs (Get Tickets, Going, Confirm): Deep Emerald
  /// #059669 in dark mode, near-black #1F261D in light mode (light styling unchanged).
  static Color get goldFill => _p.brightness == Brightness.dark ? action : const Color(0xFF1F261D);

  /// Deep Emerald engagement accent and its pressed/active highlight.
  static const action = Color(0xFF059669);
  static const actionHover = Color(0xFF10B981);

  /// Rich Gold brand accent (wordmark, active nav icons, borders, VIP tags).
  static const richGold = Color(0xFFC5A880);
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
      backgroundColor: EvtixColors.card,
      // Active nav is Rich Gold branding, not an engagement action: a soft gold pill.
      indicatorColor: dark ? EvtixColors.richGold.withValues(alpha: 0.18) : EvtixColors.goldFill,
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
        return IconThemeData(color: selected ? (dark ? EvtixColors.richGold : EvtixColors.ink) : EvtixColors.paperMuted);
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
