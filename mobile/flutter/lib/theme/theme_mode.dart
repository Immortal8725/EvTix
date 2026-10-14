import 'package:flutter/material.dart';

/// The in-app System / Light / Dark choice. System follows the phone setting.
class ThemeController extends ValueNotifier<ThemeMode> {
  ThemeController([super.value = ThemeMode.system, this.save]);

  /// Persists the choice (shared preferences in the app; nothing in tests).
  final Future<void> Function(String name)? save;

  void choose(ThemeMode mode) {
    if (mode == value) return;
    value = mode;
    save?.call(mode.name);
  }

  static ThemeMode parse(String? name) =>
      ThemeMode.values.firstWhere((m) => m.name == name, orElse: () => ThemeMode.system);
}

/// Gives screens access to the theme choice.
class ThemeScope extends InheritedNotifier<ThemeController> {
  const ThemeScope({super.key, required ThemeController controller, required super.child}) : super(notifier: controller);

  static ThemeController? maybeOf(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<ThemeScope>()?.notifier;
}

/// Segmented System / Light / Dark switch.
class AppearanceSwitch extends StatelessWidget {
  const AppearanceSwitch({super.key});

  @override
  Widget build(BuildContext context) {
    final controller = ThemeScope.maybeOf(context);
    if (controller == null) return const SizedBox.shrink();
    return SegmentedButton<ThemeMode>(
      key: const Key('appearance-switch'),
      segments: const [
        ButtonSegment(value: ThemeMode.system, label: Text('System'), icon: Icon(Icons.brightness_auto_outlined)),
        ButtonSegment(value: ThemeMode.light, label: Text('Light'), icon: Icon(Icons.light_mode_outlined)),
        ButtonSegment(value: ThemeMode.dark, label: Text('Dark'), icon: Icon(Icons.dark_mode_outlined)),
      ],
      selected: {controller.value},
      showSelectedIcon: false,
      onSelectionChanged: (s) => controller.choose(s.first),
    );
  }
}
