import 'package:flutter/widgets.dart';

/// Build-time configuration, from `--dart-define-from-file=env/<flavor>.json`
/// (keys in each app's `dart-defines.example.json`).
abstract final class AppConfig {
  /// Use the local Emulator Suite (project `demo-castros`) instead of a real project.
  static const bool useEmulators = bool.fromEnvironment('USE_EMULATORS');

  /// Host of the emulators as seen from the device: `10.0.2.2` is the PC from the Android emulator.
  static const String emulatorHost = String.fromEnvironment('EMULATOR_HOST', defaultValue: '10.0.2.2');

  /// Firebase options of the real project (Project settings > Your apps > Android app).
  /// Ignored with the emulators. Replaces `google-services.json`.
  static const String firebaseProjectId = String.fromEnvironment('FIREBASE_PROJECT_ID');
  static const String firebaseApiKey = String.fromEnvironment('FIREBASE_API_KEY');
  static const String firebaseAppId = String.fromEnvironment('FIREBASE_APP_ID');
  static const String firebaseMessagingSenderId = String.fromEnvironment('FIREBASE_MESSAGING_SENDER_ID');

  /// Web OAuth client of the Firebase project, needed by Google sign-in on Android.
  static const String googleServerClientId = String.fromEnvironment('GOOGLE_SERVER_CLIENT_ID');
}

/// The app a build belongs to. Colours match the Hub's module accents.
enum CastrosModule {
  finance(title: 'Finance', seed: Color(0xFF059669), biometricLockByDefault: true, secureWindowByDefault: true),
  tech(title: 'Tech', seed: Color(0xFF2563EB), biometricLockByDefault: false, secureWindowByDefault: false);

  const CastrosModule({
    required this.title,
    required this.seed,
    required this.biometricLockByDefault,
    required this.secureWindowByDefault,
  });

  final String title;

  /// The brand is always in lowercase.
  String get appName => "castro's ${title.toLowerCase()}";
  final Color seed;

  /// Finance: mandatory (RF-FIN-74). Tech: optional, off by default (RF-TECH-59).
  final bool biometricLockByDefault;

  /// Finance: always on (RF-FIN-75). Tech: optional, off by default (RF-TECH-60).
  final bool secureWindowByDefault;
}
