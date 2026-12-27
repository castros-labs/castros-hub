import 'dart:async';

import 'package:castros_contracts/castros_contracts.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import 'l10n/format.dart';
import 'preferences.dart';
import 'today.dart';

/// When the phone last had what the server has. While [synced], that is now.
typedef LastSync = ({bool synced, DateTime? at});

/// For a provider of the app, whose name goes in the [key] of the preferences.
LastSync watchLastSync(Ref ref, {required String key, required bool synced}) {
  final prefs = ref.watch(sharedPreferencesProvider);
  if (synced) {
    void remember() => unawaited(prefs.setInt(key, DateTime.now().millisecondsSinceEpoch));
    remember();
    final lifecycle = AppLifecycleListener(onHide: remember);
    ref.onDispose(() {
      lifecycle.dispose();
      remember();
    });
  }
  final at = prefs.getInt(key);
  return (synced: synced, at: at == null ? null : DateTime.fromMillisecondsSinceEpoch(at));
}

/// How recent the figures are: without a connection they are the last ones the phone has.
class LastSyncText extends ConsumerWidget {
  const LastSyncText(this.sync, {super.key});

  final LastSync sync;

  /// `Atualizado às 09:12`, with the day when it is not today.
  static String _updatedAt(DateTime at, LisbonDate today) {
    final date = dateOf(at);
    final time = '${'${at.hour}'.padLeft(2, '0')}:${'${at.minute}'.padLeft(2, '0')}';
    return date == today ? 'Atualizado às $time' : 'Atualizado a ${PtFormat.date(date)} às $time';
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final at = sync.at;
    if (at == null) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.all(16),
      child: Text(
        sync.synced ? 'Atualizado agora' : _updatedAt(at, ref.watch(todayProvider)),
        textAlign: TextAlign.center,
        style: Theme.of(context).textTheme.bodySmall,
      ),
    );
  }
}
