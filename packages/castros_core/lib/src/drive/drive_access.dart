import 'dart:convert';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:google_sign_in_platform_interface/google_sign_in_platform_interface.dart';
import 'package:http/http.dart' as http;

import '../config.dart';
import 'drive_client.dart';

/// The owner's permission to keep files in their Google Drive (RF-HUB-11). It is asked for apart from
/// the sign-in, when it is first needed. Google Play services keeps the token and renews it.
class DriveAccess {
  const DriveAccess();

  /// Only the files the apps created: not a sensitive scope.
  static const scope = 'https://www.googleapis.com/auth/drive.file';

  /// Null without permission. Only [ask] shows Google's window, which needs the app to be open; the
  /// background worker never does. Without a connection it throws a transient [DriveException].
  Future<String?> token({bool ask = false}) async {
    if (AppConfig.useEmulators) return _emulatorToken(ask: ask);
    try {
      final tokens = await GoogleSignInPlatform.instance.clientAuthorizationTokensForScopes(
        ClientAuthorizationTokensForScopesParameters(
          request: AuthorizationRequestDetails(
            scopes: const [scope],
            userId: null,
            // The account of the session, on a phone that has others.
            email: FirebaseAuth.instance.currentUser?.email,
            promptIfUnauthorized: ask,
          ),
        ),
      );
      return tokens?.accessToken;
    } on GoogleSignInException catch (error) {
      if (error.code == GoogleSignInExceptionCode.canceled) return null;
      throw const DriveException(DriveFailure.transient);
    }
  }

  /// Google Play services would go on giving the same one.
  Future<void> forget(String token) async {
    if (AppConfig.useEmulators) return;
    await GoogleSignInPlatform.instance.clearAuthorizationToken(ClearAuthorizationTokenParams(accessToken: token));
  }

  static Future<String?> _emulatorToken({required bool ask}) async {
    final uri = Uri.http('${AppConfig.emulatorHost}:${DriveClient.emulatorPort}', '/_auth');
    try {
      final response = await (ask ? http.post(uri) : http.get(uri)).timeout(const Duration(seconds: 10));
      if (response.statusCode != 200) return null;
      return (jsonDecode(response.body) as Map<String, Object?>)['token'] as String?;
    } on Exception {
      throw const DriveException(DriveFailure.transient);
    }
  }
}
