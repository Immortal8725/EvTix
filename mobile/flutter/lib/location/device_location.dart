import 'package:geolocator/geolocator.dart';

import 'geo_fix.dart';

/// One reading, only after the person taps Allow location. Nothing is stored.
Future<GeoFix?> readDeviceLocationOnce() async {
  try {
    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission();
    }
    if (permission == LocationPermission.denied ||
        permission == LocationPermission.deniedForever ||
        permission == LocationPermission.unableToDetermine) {
      return null;
    }
    final position = await Geolocator.getCurrentPosition(
      locationSettings: const LocationSettings(accuracy: LocationAccuracy.low, timeLimit: Duration(seconds: 8)),
    );
    return GeoFix(position.latitude, position.longitude);
  } catch (_) {
    return null;
  }
}
