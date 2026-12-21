import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:local_auth/local_auth.dart';
import 'package:local_auth_android/local_auth_android.dart';

import '../l10n/strings.dart';
import '../widgets/centered_card.dart';

/// Biometric lock (RF-FIN-74, RF-TECH-59): asks for the fingerprint or the device PIN when the app
/// starts and when it returns after more than [relockAfter] in the background. While locked, the
/// child stays mounted but is not shown.
class BiometricGate extends StatefulWidget {
  const BiometricGate({
    super.key,
    required this.enabled,
    required this.child,
    this.relockAfter = const Duration(minutes: 2),
  });

  final bool enabled;
  final Duration relockAfter;
  final Widget child;

  @override
  State<BiometricGate> createState() => _BiometricGateState();
}

class _BiometricGateState extends State<BiometricGate> {
  final _auth = LocalAuthentication();
  late final AppLifecycleListener _lifecycle;
  late bool _locked = widget.enabled;
  bool _authenticating = false;
  DateTime? _hiddenAt;
  String? _error;

  @override
  void initState() {
    super.initState();
    _lifecycle = AppLifecycleListener(onHide: _onHide, onShow: _onShow);
    if (_locked) WidgetsBinding.instance.addPostFrameCallback((_) => unawaited(_unlock()));
  }

  @override
  void didUpdateWidget(BiometricGate oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (!widget.enabled && _locked) setState(() => _locked = false);
  }

  @override
  void dispose() {
    _lifecycle.dispose();
    super.dispose();
  }

  void _onHide() {
    // The device PIN screen is another activity: hiding the app for it is not "leaving".
    if (!_authenticating) _hiddenAt = DateTime.now();
  }

  void _onShow() {
    final hiddenAt = _hiddenAt;
    _hiddenAt = null;
    if (!widget.enabled || _locked || hiddenAt == null) return;
    if (DateTime.now().difference(hiddenAt) > widget.relockAfter) {
      setState(() => _locked = true);
      unawaited(_unlock());
    }
  }

  Future<void> _unlock() async {
    if (_authenticating || !mounted) return;
    setState(() {
      _authenticating = true;
      _error = null;
    });
    String? error;
    var ok = false;
    try {
      ok = await _auth.authenticate(
        localizedReason: CoreStrings.unlockReason,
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
    } on LocalAuthException catch (e) {
      error = switch (e.code) {
        LocalAuthExceptionCode.noCredentialsSet => CoreStrings.noDeviceLock,
        LocalAuthExceptionCode.temporaryLockout ||
        LocalAuthExceptionCode.biometricLockout => CoreStrings.unlockLockedOut,
        LocalAuthExceptionCode.userCanceled || LocalAuthExceptionCode.systemCanceled => null,
        _ => CoreStrings.unlockFailed,
      };
    }
    if (!mounted) return;
    setState(() {
      _authenticating = false;
      _locked = !ok;
      _error = error;
    });
  }

  @override
  Widget build(BuildContext context) {
    return Stack(
      fit: StackFit.expand,
      children: [
        Offstage(
          offstage: _locked,
          child: TickerMode(enabled: !_locked, child: widget.child),
        ),
        if (_locked) _LockScreen(error: _error, busy: _authenticating, onUnlock: () => unawaited(_unlock())),
      ],
    );
  }
}

class _LockScreen extends StatelessWidget {
  const _LockScreen({required this.error, required this.busy, required this.onUnlock});

  final String? error;
  final bool busy;
  final VoidCallback onUnlock;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return CenteredCard(
      icon: Icons.lock_outline,
      title: CoreStrings.lockedTitle,
      children: [
        if (error != null) Text(error!, style: TextStyle(color: theme.colorScheme.error)),
        FilledButton.icon(
          onPressed: busy ? null : onUnlock,
          icon: const Icon(Icons.fingerprint),
          label: const Text(CoreStrings.unlock),
        ),
      ],
    );
  }
}
