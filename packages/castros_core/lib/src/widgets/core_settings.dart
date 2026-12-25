import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../auth/owner_session.dart';
import '../drive/drive_uploads.dart';
import '../drive/upload_database.dart';
import '../l10n/strings.dart';
import '../theme/castros_theme.dart';

/// The settings every app shares: theme and account. Apps put their own sections around it.
class CoreSettingsSection extends ConsumerWidget {
  const CoreSettingsSection({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final mode = ref.watch(themeModeProvider);
    final email = ref.watch(ownerSessionProvider.select((s) => s.email));
    final theme = Theme.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 8),
          child: Text(CoreStrings.theme, style: theme.textTheme.titleMedium),
        ),
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16),
          child: SegmentedButton<ThemeMode>(
            segments: [
              for (final entry in themeModeLabels.entries) ButtonSegment(value: entry.key, label: Text(entry.value)),
            ],
            selected: {mode},
            onSelectionChanged: (selected) => unawaited(ref.read(themeModeProvider.notifier).set(selected.first)),
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 24, 16, 0),
          child: Text(CoreStrings.account, style: theme.textTheme.titleMedium),
        ),
        if (email != null) ListTile(leading: const Icon(Icons.account_circle_outlined), title: Text(email)),
        ListTile(
          leading: Icon(Icons.logout, color: theme.colorScheme.error),
          title: Text(CoreStrings.signOut, style: TextStyle(color: theme.colorScheme.error)),
          onTap: () => unawaited(_confirmSignOut(context, ref)),
        ),
      ],
    );
  }

  Future<void> _confirmSignOut(BuildContext context, WidgetRef ref) async {
    final uploads = await ref.read(driveUploadsProvider).watch().first;
    final files = uploads.where((item) => item.kind == UploadKind.upload).length;
    if (!context.mounted) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text(CoreStrings.signOutConfirmTitle),
        content: Text(
          [CoreStrings.signOutConfirmBody, if (files > 0) CoreStrings.signOutLosesFiles(files)].join('\n\n'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text(CoreStrings.cancel)),
          FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text(CoreStrings.signOut)),
        ],
      ),
    );
    if (confirmed ?? false) await ref.read(ownerSessionProvider.notifier).signOut();
  }
}
