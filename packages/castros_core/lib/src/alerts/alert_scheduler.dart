import 'alert.dart';

/// Whether Android lets the app show reminders.
abstract interface class AlertPermission {
  Future<bool> isAllowed();

  /// Android asks the owner once or twice; after that, only [openSettings] helps.
  Future<bool> requestPermission();
  Future<void> openSettings();
}

/// Reminders of the phone. They are kept by Android, so they appear with the app closed.
abstract interface class AlertScheduler<K extends Enum> implements AlertPermission {
  /// Leaves exactly [alerts] scheduled, touching only what is different.
  Future<void> sync(List<Alert<K>> alerts);

  /// Removes everything, scheduled or on screen: the session ended.
  Future<void> clear();

  /// Notifications that were tapped, including the one that opened the app.
  Stream<AlertTarget<K>> get taps;
}
