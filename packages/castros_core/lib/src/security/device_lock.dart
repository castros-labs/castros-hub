import 'package:local_auth/local_auth.dart';
import 'package:local_auth_android/local_auth_android.dart';

import '../l10n/strings.dart';

/// Asks for the fingerprint, or for the PIN, pattern or password of the phone.
abstract final class DeviceLock {
  /// `ok` when the owner confirmed. Otherwise `error` says why; it is null when they gave up.
  static Future<({bool ok, String? error})> ask({String reason = CoreStrings.unlockReason}) async {
    try {
      final ok = await LocalAuthentication().authenticate(
        localizedReason: reason,
        authMessages: const [
          AndroidAuthMessages(
            signInTitle: CoreStrings.lockedTitle,
            signInHint: CoreStrings.unlockHint,
            cancelButton: CoreStrings.cancel,
          ),
        ],
        // false: the device PIN, pattern or password is accepted when there is no biometric.
        biometricOnly: false,
        persistAcrossBackgrounding: true,
      );
      return (ok: ok, error: null);
    } on LocalAuthException catch (e) {
      final error = switch (e.code) {
        LocalAuthExceptionCode.noCredentialsSet => CoreStrings.noDeviceLock,
        LocalAuthExceptionCode.temporaryLockout ||
        LocalAuthExceptionCode.biometricLockout => CoreStrings.unlockLockedOut,
        LocalAuthExceptionCode.userCanceled || LocalAuthExceptionCode.systemCanceled => null,
        _ => CoreStrings.unlockFailed,
      };
      return (ok: false, error: error);
    }
  }
}
