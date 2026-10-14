import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:local_auth/local_auth.dart';

/// Phone fingerprint / face unlock. The phone only guards a refresh token kept in
/// secure storage; the server still checks that token and every role on every call.
abstract class DeviceUnlock {
  Future<bool> available();
  Future<String?> enrolledPhone();
  Future<bool> enrol(String phone, String refreshToken);
  Future<String?> unlock();
  Future<void> rotate(String refreshToken);
  Future<void> forget();
}

class NoDeviceUnlock implements DeviceUnlock {
  const NoDeviceUnlock();
  @override
  Future<bool> available() async => false;
  @override
  Future<String?> enrolledPhone() async => null;
  @override
  Future<bool> enrol(String phone, String refreshToken) async => false;
  @override
  Future<String?> unlock() async => null;
  @override
  Future<void> rotate(String refreshToken) async {}
  @override
  Future<void> forget() async {}
}

class BiometricUnlock implements DeviceUnlock {
  BiometricUnlock({LocalAuthentication? auth, FlutterSecureStorage? storage})
      : _auth = auth ?? LocalAuthentication(),
        _store = storage ?? const FlutterSecureStorage();

  final LocalAuthentication _auth;
  final FlutterSecureStorage _store;
  static const _tokenKey = 'azantix.bio.refresh';
  static const _phoneKey = 'azantix.bio.phone';

  @override
  Future<bool> available() async {
    try {
      return await _auth.isDeviceSupported() && await _auth.canCheckBiometrics;
    } catch (_) {
      return false;
    }
  }

  @override
  Future<String?> enrolledPhone() async {
    try {
      return await _store.read(key: _tokenKey) == null ? null : await _store.read(key: _phoneKey);
    } catch (_) {
      return null;
    }
  }

  Future<bool> _check(String reason) async {
    try {
      return await _auth.authenticate(localizedReason: reason, biometricOnly: true);
    } catch (_) {
      return false;
    }
  }

  @override
  Future<bool> enrol(String phone, String refreshToken) async {
    if (refreshToken.isEmpty || !await _check('Confirm it’s you to turn on fingerprint or face unlock')) return false;
    await _store.write(key: _tokenKey, value: refreshToken);
    await _store.write(key: _phoneKey, value: phone);
    return true;
  }

  @override
  Future<String?> unlock() async {
    if (!await _check('Unlock Azantix')) return null;
    return _store.read(key: _tokenKey);
  }

  @override
  Future<void> rotate(String refreshToken) async {
    if (refreshToken.isNotEmpty && await _store.read(key: _tokenKey) != null) {
      await _store.write(key: _tokenKey, value: refreshToken);
    }
  }

  @override
  Future<void> forget() async {
    await _store.delete(key: _tokenKey);
    await _store.delete(key: _phoneKey);
  }
}

/// Test double.
class MemoryDeviceUnlock implements DeviceUnlock {
  MemoryDeviceUnlock({this.supported = true, this.approve = true});
  bool supported;
  bool approve;
  String? phone;
  String? token;

  @override
  Future<bool> available() async => supported;
  @override
  Future<String?> enrolledPhone() async => token == null ? null : phone;
  @override
  Future<bool> enrol(String phone, String refreshToken) async {
    if (!approve) return false;
    this.phone = phone;
    token = refreshToken;
    return true;
  }

  @override
  Future<String?> unlock() async => approve ? token : null;
  @override
  Future<void> rotate(String refreshToken) async {
    if (token != null) token = refreshToken;
  }

  @override
  Future<void> forget() async {
    token = null;
    phone = null;
  }
}
