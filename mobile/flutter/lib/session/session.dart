import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../api/models.dart';
import 'device_unlock.dart';

const tokenKey = 'evtix.accessToken';
const userKey = 'evtix.user';

/// Keys this app writes. Location is not one of them.
const persistedKeys = [tokenKey, userKey];

abstract class SessionStore {
  Future<String?> readToken();
  Future<String?> readUserJson();
  Future<void> write(String token, String userJson);
  Future<void> clear();
}

class MemorySessionStore implements SessionStore {
  String? token;
  String? userJson;

  @override
  Future<void> clear() async {
    token = null;
    userJson = null;
  }

  @override
  Future<String?> readToken() async => token;

  @override
  Future<String?> readUserJson() async => userJson;

  @override
  Future<void> write(String token, String userJson) async {
    this.token = token;
    this.userJson = userJson;
  }
}

class PrefsSessionStore implements SessionStore {
  PrefsSessionStore(this.prefs);
  final SharedPreferences prefs;

  @override
  Future<void> clear() async {
    await prefs.remove(tokenKey);
    await prefs.remove(userKey);
  }

  @override
  Future<String?> readToken() async => prefs.getString(tokenKey);

  @override
  Future<String?> readUserJson() async => prefs.getString(userKey);

  @override
  Future<void> write(String token, String userJson) async {
    await prefs.setString(tokenKey, token);
    await prefs.setString(userKey, userJson);
  }
}

class Session extends ChangeNotifier {
  Session(this.store, {this.unlock = const NoDeviceUnlock()});

  final SessionStore store;
  final DeviceUnlock unlock;

  /// Latest refresh token, kept in memory only. It is stored on the phone solely
  /// inside secure storage, behind biometrics, when the user turns that on.
  String refreshToken = '';
  String? token;
  UserProfile? user;

  bool get signedIn => token != null && token!.isNotEmpty;

  Future<void> restore() async {
    token = await store.readToken();
    final raw = await store.readUserJson();
    if (raw != null && raw.isNotEmpty) {
      try {
        user = UserProfile.fromJson(asJsonMap(jsonDecode(raw)));
      } catch (_) {
        user = null;
      }
    }
    notifyListeners();
  }

  Future<void> adopt(String accessToken, UserProfile profile) async {
    token = accessToken;
    user = profile;
    await store.write(accessToken, jsonEncode(profile.toJson()));
    notifyListeners();
  }

  Future<void> adoptResult(AuthResult r) async {
    refreshToken = r.refreshToken;
    if (r.refreshToken.isNotEmpty) await unlock.rotate(r.refreshToken);
    await adopt(r.accessToken, r.user);
  }

  Future<void> refreshUser(UserProfile profile) async {
    user = profile;
    if (token != null) await store.write(token!, jsonEncode(profile.toJson()));
    notifyListeners();
  }

  Future<void> signOut() async {
    token = null;
    user = null;
    refreshToken = '';
    await store.clear();
    notifyListeners();
  }
}
