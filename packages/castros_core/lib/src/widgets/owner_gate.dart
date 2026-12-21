import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../auth/owner_session.dart';
import '../config.dart';
import '../l10n/strings.dart';
import 'centered_card.dart';

/// Shows [child] only for an active owner session; otherwise the sign-in, no-access or progress
/// screens. Nothing under [child] (Firestore listeners included) runs before the owner check.
class OwnerGate extends ConsumerWidget {
  const OwnerGate({super.key, required this.module, required this.child});

  final CastrosModule module;
  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(ownerSessionProvider);
    if (session.status == SessionStatus.active) return child;
    // These screens sit above the app's router: a Navigator of their own gives the text field an
    // Overlay for its selection handles.
    return Navigator(
      key: ValueKey(session.status),
      pages: [MaterialPage<void>(child: _screen(session, ref))],
      onDidRemovePage: (_) {},
    );
  }

  Widget _screen(SessionState session, WidgetRef ref) {
    return switch (session.status) {
      SessionStatus.active => const SizedBox.shrink(),
      SessionStatus.loading => const _Progress(CoreStrings.loading),
      SessionStatus.checking => const _Progress(CoreStrings.checking),
      SessionStatus.signingOut => const _Progress(CoreStrings.signingOut),
      SessionStatus.noAccess => CenteredCard(
        icon: Icons.block,
        title: CoreStrings.noAccessTitle,
        children: [
          Text(CoreStrings.noAccess(session.email), textAlign: TextAlign.center),
          OutlinedButton(
            onPressed: ref.read(ownerSessionProvider.notifier).dismissNoAccess,
            child: const Text(CoreStrings.useAnotherAccount),
          ),
        ],
      ),
      SessionStatus.signedOut => _SignInScreen(module: module, message: session.message),
    };
  }
}

class _Progress extends StatelessWidget {
  const _Progress(this.label);

  final String label;

  @override
  Widget build(BuildContext context) {
    return CenteredCard(
      title: label,
      children: const [Center(child: CircularProgressIndicator())],
    );
  }
}

class _SignInScreen extends ConsumerStatefulWidget {
  const _SignInScreen({required this.module, required this.message});

  final CastrosModule module;
  final String? message;

  @override
  ConsumerState<_SignInScreen> createState() => _SignInScreenState();
}

class _SignInScreenState extends ConsumerState<_SignInScreen> {
  final _emulatorEmail = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    _emulatorEmail.dispose();
    super.dispose();
  }

  Future<void> _run(Future<void> Function(OwnerSession session) action) async {
    setState(() => _busy = true);
    try {
      await action(ref.read(ownerSessionProvider.notifier));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return CenteredCard(
      title: "Castro's ${widget.module.title}",
      icon: Icons.account_circle_outlined,
      children: [
        if (widget.message != null)
          Text(
            widget.message!,
            textAlign: TextAlign.center,
            style: TextStyle(color: theme.colorScheme.error),
          ),
        FilledButton.icon(
          onPressed: _busy ? null : () => unawaited(_run((s) => s.signInWithGoogle())),
          icon: const Icon(Icons.login),
          label: const Text(CoreStrings.signInWithGoogle),
        ),
        if (AppConfig.useEmulators) ...[
          const Divider(),
          TextField(
            key: const Key('emulator-email'),
            controller: _emulatorEmail,
            keyboardType: TextInputType.emailAddress,
            autocorrect: false,
            decoration: const InputDecoration(labelText: CoreStrings.emulatorEmailLabel, border: OutlineInputBorder()),
          ),
          OutlinedButton(
            key: const Key('emulator-sign-in'),
            onPressed: _busy
                ? null
                : () {
                    final email = _emulatorEmail.text.trim();
                    if (email.contains('@')) unawaited(_run((s) => s.signInWithEmulatorAccount(email)));
                  },
            child: const Text(CoreStrings.signInEmulator),
          ),
        ],
      ],
    );
  }
}
