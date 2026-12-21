import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../config.dart';
import '../l10n/strings.dart';
import '../preferences.dart';

/// Material 3 theme seeded with the module colour.
abstract final class CastrosTheme {
  static ThemeData light(CastrosModule module) => _build(module, Brightness.light);

  static ThemeData dark(CastrosModule module) => _build(module, Brightness.dark);

  static ThemeData _build(CastrosModule module, Brightness brightness) {
    final scheme = ColorScheme.fromSeed(seedColor: module.seed, brightness: brightness);
    return ThemeData(
      colorScheme: scheme,
      useMaterial3: true,
      visualDensity: VisualDensity.standard,
      appBarTheme: AppBarTheme(backgroundColor: scheme.surface, scrolledUnderElevation: 0),
    );
  }
}

/// Light / dark / system, saved on this device (like the Hub).
final themeModeProvider = NotifierProvider<ThemeModeController, ThemeMode>(ThemeModeController.new);

class ThemeModeController extends Notifier<ThemeMode> {
  @override
  ThemeMode build() {
    final saved = ref.read(sharedPreferencesProvider).getString(CorePrefs.themeMode);
    return ThemeMode.values.firstWhere((mode) => mode.name == saved, orElse: () => ThemeMode.system);
  }

  Future<void> set(ThemeMode mode) async {
    state = mode;
    await ref.read(sharedPreferencesProvider).setString(CorePrefs.themeMode, mode.name);
  }
}

const themeModeLabels = {
  ThemeMode.light: CoreStrings.themeLight,
  ThemeMode.dark: CoreStrings.themeDark,
  ThemeMode.system: CoreStrings.themeSystem,
};
