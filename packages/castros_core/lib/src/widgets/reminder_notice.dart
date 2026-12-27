import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../alerts/alert_scheduler.dart';

/// Asked again when the app comes back: the owner may have changed it in the settings of the phone.
final alertsAllowedProvider = FutureProvider.autoDispose.family<bool, AlertPermission>((ref, permission) {
  final lifecycle = AppLifecycleListener(onResume: ref.invalidateSelf);
  ref.onDispose(lifecycle.dispose);
  return permission.isAllowed();
});

/// Only while Android does not let the app show reminders.
class ReminderNotice extends ConsumerWidget {
  const ReminderNotice({super.key, required this.permission, required this.title, required this.message});

  final AlertPermission permission;
  final String title;
  final String message;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (ref.watch(alertsAllowedProvider(permission)).value ?? true) return const SizedBox.shrink();
    return ListTile(
      leading: const Icon(Icons.notifications_off_outlined),
      title: Text(title),
      subtitle: Text(message),
      onTap: () async {
        // Android stops asking after two refusals.
        if (!await permission.requestPermission()) await permission.openSettings();
        ref.invalidate(alertsAllowedProvider(permission));
      },
    );
  }
}
