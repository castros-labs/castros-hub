import 'dart:async';
import 'dart:convert';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_sign_in/google_sign_in.dart';

import '../config.dart';
import '../drive/drive_uploads.dart';
import '../firebase/castros_firebase.dart';
import '../l10n/strings.dart';
import '../preferences.dart';

/// Session states, as in the Hub (docs/04-flows/seq-auth-session.md).
enum SessionStatus { loading, signedOut, checking, noAccess, active, signingOut }

@immutable
class SessionState {
  const SessionState(this.status, {this.email, this.message});

  final SessionStatus status;
  final String? email;

  /// Shown on the sign-in screen: why the last session ended or why sign-in failed.
  final String? message;

  bool get isActive => status == SessionStatus.active;
}

final ownerSessionProvider = NotifierProvider<OwnerSession, SessionState>(OwnerSession.new);

/// Google sign-in with the owner claim gate. Only an account with `owner: true` that signed in with
/// Google gets past it; any other account is signed out at once. A session that ends without the
/// owner asking (revoked tokens, RB-03) wipes the local cache like a sign-out.
class OwnerSession extends Notifier<SessionState> {
  static const _tokenCheckInterval = Duration(minutes: 5);

  static const _endedCodes = {'user-token-expired', 'user-disabled', 'user-not-found', 'invalid-user-token'};

  StreamSubscription<User?>? _subscription;
  AppLifecycleListener? _lifecycle;
  DateTime _lastTokenCheck = DateTime.fromMillisecondsSinceEpoch(0);
  bool _googleReady = false;

  @override
  SessionState build() {
    _subscription = FirebaseAuth.instance.authStateChanges().listen(_onUser);
    _lifecycle = AppLifecycleListener(onResume: () => unawaited(_checkToken()));
    ref.onDispose(() {
      unawaited(_subscription?.cancel());
      _lifecycle?.dispose();
    });
    return const SessionState(SessionStatus.loading);
  }

  Future<void> _onUser(User? user) async {
    if (user == null) {
      // Ends we caused ourselves are handled where they start.
      if (state.status == SessionStatus.signingOut || state.status == SessionStatus.noAccess) return;
      final prefs = ref.read(sharedPreferencesProvider);
      if (prefs.getBool(CorePrefs.hadSession) ?? false) {
        // Signed out without asking: revoked or expired session.
        state = const SessionState(SessionStatus.signingOut);
        await _wipe();
        state = const SessionState(SessionStatus.signedOut, message: CoreStrings.sessionEnded);
      } else {
        state = SessionState(SessionStatus.signedOut, message: state.message);
      }
      return;
    }

    state = SessionState(SessionStatus.checking, email: user.email);
    if (!await _isOwner(user)) {
      state = SessionState(SessionStatus.noAccess, email: user.email);
      await _signOutProviders();
      return;
    }
    final prefs = ref.read(sharedPreferencesProvider);
    await prefs.setBool(CorePrefs.hadSession, true);
    await prefs.setString(CorePrefs.ownerUid, user.uid);
    state = SessionState(SessionStatus.active, email: user.email);
  }

  /// True only for an answer from Firebase that ends the session. Every other error means that it
  /// could not be reached: besides `network-request-failed`, a captive portal, a refused or cut
  /// connection and a server error all arrive as `unknown` on Android. A rejected refresh token also
  /// arrives as `unknown`, so it is told apart by the server's own error name in the message.
  static bool _endsSession(FirebaseAuthException error) =>
      _endedCodes.contains(error.code) || (error.message?.contains('INVALID_REFRESH_TOKEN') ?? false);

  Future<bool> _isOwner(User user) async {
    try {
      final token = await user.getIdTokenResult();
      return token.claims?['owner'] == true && token.signInProvider == 'google.com';
    } on FirebaseAuthException catch (error) {
      if (_endsSession(error)) return false;
      // Offline-first: an owner verified before on this device keeps working while Firebase cannot be
      // reached. The Firestore rules still check the claim on every server write.
      return ref.read(sharedPreferencesProvider).getString(CorePrefs.ownerUid) == user.uid;
    }
  }

  /// Google sign-in (Credential Manager), then Firebase with the Google ID token.
  Future<void> signInWithGoogle() async {
    if (AppConfig.googleServerClientId.isEmpty) {
      state = const SessionState(SessionStatus.signedOut, message: CoreStrings.googleNotConfigured);
      return;
    }
    try {
      if (!_googleReady) {
        await GoogleSignIn.instance.initialize(serverClientId: AppConfig.googleServerClientId);
        _googleReady = true;
      }
      final account = await GoogleSignIn.instance.authenticate();
      final idToken = account.authentication.idToken;
      if (idToken == null) throw const GoogleSignInException(code: GoogleSignInExceptionCode.unknownError);
      await FirebaseAuth.instance.signInWithCredential(GoogleAuthProvider.credential(idToken: idToken));
    } on GoogleSignInException catch (error) {
      final canceled = error.code == GoogleSignInExceptionCode.canceled;
      state = SessionState(
        SessionStatus.signedOut,
        message: canceled ? CoreStrings.signInCanceled : CoreStrings.signInFailed,
      );
    } on FirebaseAuthException catch (error) {
      state = SessionState(SessionStatus.signedOut, message: _messageFor(error));
    }
  }

  /// Development only: the Auth emulator accepts an unsigned Google ID token, so the gate can be
  /// exercised without an OAuth client. Never available in a build that talks to a real project.
  Future<void> signInWithEmulatorAccount(String email) async {
    if (!AppConfig.useEmulators) throw StateError('Emulator accounts exist only with USE_EMULATORS=true');
    final fakeIdToken = jsonEncode({'sub': 'emulator-${email.toLowerCase()}', 'email': email, 'email_verified': true});
    try {
      await FirebaseAuth.instance.signInWithCredential(GoogleAuthProvider.credential(idToken: fakeIdToken));
    } on FirebaseAuthException catch (error) {
      state = SessionState(SessionStatus.signedOut, message: _messageFor(error));
    }
  }

  void dismissNoAccess() {
    state = const SessionState(SessionStatus.signedOut);
  }

  /// "Terminar sessão": sign out and wipe the local cache.
  Future<void> signOut() async {
    state = SessionState(SessionStatus.signingOut, email: state.email);
    await _signOutProviders();
    await _wipe();
    state = const SessionState(SessionStatus.signedOut);
  }

  Future<void> _signOutProviders() async {
    await FirebaseAuth.instance.signOut();
    if (_googleReady) {
      try {
        await GoogleSignIn.instance.signOut();
      } on GoogleSignInException {
        // Nothing to undo locally.
      }
    }
  }

  Future<void> _wipe() async {
    final prefs = ref.read(sharedPreferencesProvider);
    await prefs.remove(CorePrefs.hadSession);
    await prefs.remove(CorePrefs.ownerUid);
    try {
      await ref.read(driveUploadsProvider).clear();
    } catch (error) {
      // Never block a sign-out on this.
      debugPrint('castros_core: could not clear the uploads (${error.runtimeType})');
    }
    await CastrosFirebase.wipeLocalData();
  }

  /// When the app comes back to the foreground, refresh the ID token at most every 5 minutes, so a
  /// revocation (RB-03) is noticed well before the hourly refresh.
  Future<void> _checkToken() async {
    final user = FirebaseAuth.instance.currentUser;
    if (user == null || !state.isActive) return;
    final now = DateTime.now();
    if (now.difference(_lastTokenCheck) < _tokenCheckInterval) return;
    _lastTokenCheck = now;
    try {
      await user.getIdToken(true);
    } on FirebaseAuthException catch (error) {
      if (_endsSession(error)) await FirebaseAuth.instance.signOut();
    }
  }

  static String _messageFor(FirebaseAuthException error) {
    // The code only: never the e-mail or any other account data.
    debugPrint('castros_core: sign-in failed (${error.code})');
    return _messageForCode(error.code);
  }

  static String _messageForCode(String code) => switch (code) {
    'network-request-failed' => CoreStrings.signInOffline,
    _ => CoreStrings.signInFailed,
  };
}
