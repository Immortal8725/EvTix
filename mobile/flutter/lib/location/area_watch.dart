import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:geolocator/geolocator.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../logic/nearby_alerts.dart';

/// Watches for a big move while the app is open, and checks once each time it comes back to the foreground.
///
/// Platform limits: we do not run in the background. That would need "Allow all the time" location
/// (ACCESS_BACKGROUND_LOCATION on Android, "Always" plus UIBackgroundModes on iOS), which app stores review strictly and
/// which is more than this feature needs under POPIA. Opening the app in a new town is enough to trigger the alert.
/// It never asks for permission itself: it only reads location when you already allowed it.
class AreaWatcher with WidgetsBindingObserver {
  AreaWatcher._(this._prefs, this._api, this._signedIn, this._notify);

  static AreaWatcher? instance;
  static const _kOn = 'nearbyAlertsOn';
  static const _kLat = 'nearbyLastLat';
  static const _kLng = 'nearbyLastLng';

  final SharedPreferences _prefs;
  final NearbyAlertsApi Function() _api;
  final bool Function() _signedIn;
  final void Function(String message) _notify;
  StreamSubscription<Position>? _sub;
  bool _busy = false;

  static AreaWatcher start(SharedPreferences prefs, NearbyAlertsApi Function() api, bool Function() signedIn,
      void Function(String message) notify) {
    final w = AreaWatcher._(prefs, api, signedIn, notify);
    WidgetsBinding.instance.addObserver(w);
    instance = w;
    w._resume();
    return w;
  }

  bool get enabled => _prefs.getBool(_kOn) ?? false;

  /// Called by the settings screen. Off also forgets the last area on this phone.
  Future<void> setEnabled(bool on) async {
    await _prefs.setBool(_kOn, on);
    if (!on) {
      await _prefs.remove(_kLat);
      await _prefs.remove(_kLng);
      await _sub?.cancel();
      _sub = null;
    } else {
      _resume();
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _resume();
    } else if (state == AppLifecycleState.paused) {
      _sub?.cancel();
      _sub = null;
    }
  }

  Future<bool> _allowed() async {
    final p = await Geolocator.checkPermission();
    return p == LocationPermission.always || p == LocationPermission.whileInUse;
  }

  Future<void> _resume() async {
    if (!enabled || !_signedIn()) return;
    try {
      if (!await _allowed()) return;
      final pos = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(accuracy: LocationAccuracy.low, timeLimit: Duration(seconds: 10)),
      );
      await check(pos.latitude, pos.longitude);
      _sub ??= Geolocator.getPositionStream(
        // Low accuracy and a 5 km filter: cheap on battery, and we only care about 20 km moves.
        locationSettings: const LocationSettings(accuracy: LocationAccuracy.low, distanceFilter: 5000),
      ).listen((p) => check(p.latitude, p.longitude), onError: (_) {});
    } catch (_) {
      // Location off or timed out: try again next time the app opens.
    }
  }

  Future<void> check(double lat, double lng) async {
    if (_busy || !enabled || !_signedIn()) return;
    final now = coarsen(lat, lng);
    final lastLat = _prefs.getDouble(_kLat), lastLng = _prefs.getDouble(_kLng);
    final last = lastLat == null || lastLng == null ? null : (lat: lastLat, lng: lastLng);
    if (!shouldReport(last, now)) return;
    _busy = true;
    try {
      final r = await _api().report(lat, lng);
      if (!r.enabled) {
        await setEnabled(false);
        return;
      }
      await _prefs.setDouble(_kLat, now.lat);
      await _prefs.setDouble(_kLng, now.lng);
      if (r.sent) _notify(r.message);
    } catch (_) {
      // Offline: the next move or app open tries again.
    } finally {
      _busy = false;
    }
  }
}
