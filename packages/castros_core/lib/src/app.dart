import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:workmanager/workmanager.dart';

import 'config.dart';
import 'firebase/castros_firebase.dart';
import 'l10n/format.dart';
import 'preferences.dart';
import 'security/biometric_gate.dart';
import 'security/secure_window.dart';
import 'theme/castros_theme.dart';
import 'widgets/owner_gate.dart';

/// Shared `main`: Firebase, preferences and the module's FLAG_SECURE default, then [app] inside a
/// Riverpod scope. [uploadWorker] is the entry point of the app that calls `DriveUploads.runWorker`.
Future<void> bootstrapCastrosApp({
  required CastrosModule module,
  required Widget app,
  void Function()? uploadWorker,
}) async {
  WidgetsFlutterBinding.ensureInitialized();
  await CastrosFirebase.init();
  final prefs = await SharedPreferences.getInstance();
  if (uploadWorker != null) await Workmanager().initialize(uploadWorker);
  if (module.secureWindowByDefault) {
    try {
      await SecureWindow.enable();
    } catch (_) {
      // Finance also sets FLAG_SECURE in MainActivity.onCreate, before the first frame.
    }
  }
  runApp(ProviderScope(overrides: [sharedPreferencesProvider.overrideWithValue(prefs)], child: app));
}

/// MaterialApp shared by the apps: module theme, pt-PT, then the biometric lock and the owner gate
/// above the app's router.
class CastrosApp extends ConsumerWidget {
  const CastrosApp({super.key, required this.module, required this.routerConfig, this.biometricLock});

  final CastrosModule module;
  final RouterConfig<Object> routerConfig;

  /// Defaults to the module's rule (finance on, tech off).
  final bool? biometricLock;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return MaterialApp.router(
      title: module.appName,
      debugShowCheckedModeBanner: false,
      theme: CastrosTheme.light(module),
      darkTheme: CastrosTheme.dark(module),
      themeMode: ref.watch(themeModeProvider),
      locale: PtFormat.locale,
      supportedLocales: const [PtFormat.locale],
      localizationsDelegates: GlobalMaterialLocalizations.delegates,
      routerConfig: routerConfig,
      builder: (context, child) => BiometricGate(
        enabled: biometricLock ?? module.biometricLockByDefault,
        child: OwnerGate(module: module, child: child ?? const SizedBox.shrink()),
      ),
    );
  }
}
