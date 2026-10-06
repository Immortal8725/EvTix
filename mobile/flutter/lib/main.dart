import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api/http_api.dart';
import 'app.dart';
import 'launch.dart';
import 'location/device_location.dart';
import 'session/session.dart';
import 'theme/choice.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  PaintingBinding.instance.imageCache.maximumSize = 40;
  PaintingBinding.instance.imageCache.maximumSizeBytes = 24 << 20;
  final prefs = await SharedPreferences.getInstance();
  final session = Session(PrefsSessionStore(prefs));
  await session.restore();
  final theme = ThemeChoice(PrefsThemeStore(prefs));
  await theme.restore();
  final saved = session.user?.theme;
  if (session.signedIn && (saved == 'gold' || saved == 'navy')) {
    await theme.select(saved!);
  }
  final api = HttpEvtixApi(
    baseUrl: const String.fromEnvironment('API_URL', defaultValue: 'http://127.0.0.1:18080'),
    token: () => session.token,
    onUnauthorized: () {
      session.signOut();
    },
  );
  runApp(EvtixApp(
    api: api,
    session: session,
    theme: theme,
    readLocation: readDeviceLocationOnce,
    openUrl: launchExternal,
  ));
}
