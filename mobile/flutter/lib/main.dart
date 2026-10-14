import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api/http_api.dart';
import 'app.dart';
import 'launch.dart';
import 'location/device_location.dart';
import 'session/device_unlock.dart';
import 'session/session.dart';
import 'theme/theme_mode.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  PaintingBinding.instance.imageCache.maximumSize = 40;
  PaintingBinding.instance.imageCache.maximumSizeBytes = 24 << 20;
  final prefs = await SharedPreferences.getInstance();
  final session = Session(PrefsSessionStore(prefs), unlock: BiometricUnlock());
  await session.restore();
  final api = HttpEvtixApi(
    baseUrl: const String.fromEnvironment('API_URL', defaultValue: 'http://127.0.0.1:18080'),
    token: () => session.token,
    onUnauthorized: () {
      session.signOut();
    },
  );
  final theme = ThemeController(
    ThemeController.parse(prefs.getString('themeMode')),
    (name) => prefs.setString('themeMode', name),
  );
  runApp(EvtixApp(
    theme: theme,
    api: api,
    session: session,
    readLocation: readDeviceLocationOnce,
    openUrl: launchExternal,
  ));
}
