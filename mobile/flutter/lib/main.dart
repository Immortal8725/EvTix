import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:sentry_flutter/sentry_flutter.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api/http_api.dart';
import 'app.dart';
import 'launch.dart';
import 'location/area_watch.dart';
import 'location/device_location.dart';
import 'logic/nearby_alerts.dart';
import 'session/device_unlock.dart';
import 'session/session.dart';
import 'theme/theme_mode.dart';
import 'widgets/photos.dart';
import 'l10n/lang.dart';

/// Error tracking is off unless the build passes --dart-define=SENTRY_DSN=... .
const sentryDsn = String.fromEnvironment('SENTRY_DSN');

Future<void> main() async {
  if (sentryDsn.isEmpty) return _start();
  await SentryFlutter.init((o) {
    o.dsn = sentryDsn;
    o.environment = const String.fromEnvironment('APP_ENV', defaultValue: 'production');
    o.sendDefaultPii = false;
    o.tracesSampleRate = 0;
  }, appRunner: _start);
}

Future<void> _start() async {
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
  final lang = LangController();
  await lang.restore();
  netImage = (url) => CachedNetworkImageProvider(url);
  final messenger = GlobalKey<ScaffoldMessengerState>();
  // Nearby alerts: only does anything after the buyer switched it on in Account > Nearby alerts.
  AreaWatcher.start(prefs, () => NearbyAlertsApi(api.staffCall), () => session.signedIn,
      (m) => messenger.currentState?.showSnackBar(SnackBar(content: Text(m))));
  runApp(EvtixApp(
    messengerKey: messenger,
    theme: theme,
    lang: lang,
    api: api,
    session: session,
    readLocation: readDeviceLocationOnce,
    openUrl: launchExternal,
  ));
}
