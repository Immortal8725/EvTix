import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'brand.dart';

const themeKey = 'azantix.theme';

abstract class ThemeStore {
  Future<String?> read();
  Future<void> write(String theme);
}

class MemoryThemeStore implements ThemeStore {
  String? value;

  @override
  Future<String?> read() async => value;

  @override
  Future<void> write(String theme) async {
    value = theme;
  }
}

class PrefsThemeStore implements ThemeStore {
  PrefsThemeStore(this.prefs);

  final SharedPreferences prefs;

  @override
  Future<String?> read() async => prefs.getString(themeKey);

  @override
  Future<void> write(String theme) async {
    await prefs.setString(themeKey, theme);
  }
}

class ThemeChoice extends ChangeNotifier {
  ThemeChoice(this.store);

  final ThemeStore store;
  String value = 'gold';

  Future<void> restore() async {
    value = canonicalTheme(await store.read());
    BrandPalettes.use(value);
  }

  Future<void> select(String next) async {
    value = canonicalTheme(next);
    BrandPalettes.use(value);
    await store.write(value);
    notifyListeners();
  }
}
