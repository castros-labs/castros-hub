import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';

import '../config.dart';

/// Firebase bootstrap shared by finance and tech: offline persistence, and the Emulator Suite
/// in development.
abstract final class CastrosFirebase {
  static const String emulatorProjectId = 'demo-castros';

  /// Call once, before `runApp`.
  static Future<void> init() async {
    if (AppConfig.useEmulators) {
      // A demo-* project needs no real configuration: every call goes to the emulators.
      await Firebase.initializeApp(
        options: const FirebaseOptions(
          apiKey: 'demo-api-key',
          appId: '1:000000000000:android:0000000000000000',
          messagingSenderId: '000000000000',
          projectId: emulatorProjectId,
        ),
      );
    } else {
      // Real projects: options from the dart-defines, so no google-services.json is needed.
      await Firebase.initializeApp(options: _realProjectOptions());
    }

    final firestore = FirebaseFirestore.instance;
    firestore.settings = const Settings(persistenceEnabled: true);
    if (AppConfig.useEmulators) {
      await FirebaseAuth.instance.useAuthEmulator(AppConfig.emulatorHost, 9099);
      firestore.useFirestoreEmulator(AppConfig.emulatorHost, 8080);
    }
  }

  static FirebaseOptions _realProjectOptions() {
    const values = {
      'FIREBASE_API_KEY': AppConfig.firebaseApiKey,
      'FIREBASE_APP_ID': AppConfig.firebaseAppId,
      'FIREBASE_MESSAGING_SENDER_ID': AppConfig.firebaseMessagingSenderId,
      'FIREBASE_PROJECT_ID': AppConfig.firebaseProjectId,
    };
    final missing = [
      for (final entry in values.entries)
        if (entry.value.isEmpty) entry.key,
    ];
    if (missing.isNotEmpty) {
      throw StateError(
        'castros_core: missing Firebase dart-defines ${missing.join(', ')}. '
        'Fill them in env/<flavor>.json (see dart-defines.example.json) or set USE_EMULATORS=true.',
      );
    }
    return const FirebaseOptions(
      apiKey: AppConfig.firebaseApiKey,
      appId: AppConfig.firebaseAppId,
      messagingSenderId: AppConfig.firebaseMessagingSenderId,
      projectId: AppConfig.firebaseProjectId,
    );
  }

  /// Wipes the local Firestore cache (sign-out and revocation). Pending writes are lost.
  static Future<void> wipeLocalData() async {
    final firestore = FirebaseFirestore.instance;
    try {
      await firestore.terminate();
      await firestore.clearPersistence();
    } catch (error) {
      // Never block a sign-out on this; the next sign-in starts from what is left.
      debugPrint('castros_core: could not clear the Firestore cache (${error.runtimeType})');
    }
  }
}
