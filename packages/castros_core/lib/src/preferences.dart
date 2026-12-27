import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Device-local preferences. Overridden in `bootstrapCastrosApp` with the loaded instance.
final sharedPreferencesProvider = Provider<SharedPreferences>(
  (ref) => throw StateError('sharedPreferencesProvider must be overridden in bootstrapCastrosApp'),
);

/// Keys of the preferences castros_core owns.
abstract final class CorePrefs {
  static const themeMode = 'castros.theme';
  static const hadSession = 'castros.hadSession';
  static const ownerUid = 'castros.ownerUid';
  static const driveAsked = 'castros.driveAsked';
  static const videosWifiOnly = 'castros.videosWifiOnly';
}
