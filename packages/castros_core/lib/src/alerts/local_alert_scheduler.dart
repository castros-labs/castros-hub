import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:timezone/data/latest_10y.dart';
import 'package:timezone/timezone.dart';

import 'alert.dart';
import 'alert_scheduler.dart';

/// Group of notifications that the owner can turn off in Android. [icon] is a drawable of the app,
/// kept by its `res/raw/keep.xml`.
typedef AlertChannel = ({String id, String name, String description, String icon});

/// Local notifications. Nothing leaves the phone.
class LocalAlertScheduler<K extends Enum> implements AlertScheduler<K> {
  LocalAlertScheduler({required this.app, required this.channels, this.clearsResolved = false});

  static const _hour = 9;

  /// Android refuses more than 500 alarms of one app: the later ones wait for the next [sync].
  static const _maxScheduled = 400;

  /// For the log.
  final String app;

  /// One per kind, so that Android lets the owner turn off only one of them.
  final Map<K, AlertChannel> channels;

  /// Also takes off the screen what is no longer in the list, nor a repetition of it. Only for kinds
  /// that repeat until they are solved.
  final bool clearsResolved;

  NotificationDetails _detailsOf(K kind) {
    final channel = channels[kind]!;
    return NotificationDetails(
      android: AndroidNotificationDetails(
        channel.id,
        channel.name,
        channelDescription: channel.description,
        icon: channel.icon,
        importance: Importance.high,
        priority: Priority.high,
        category: AndroidNotificationCategory.reminder,
        // On a locked phone, Android hides the text if the owner chose to hide private content.
        visibility: NotificationVisibility.private,
      ),
    );
  }

  final _plugin = FlutterLocalNotificationsPlugin();
  final _taps = StreamController<AlertTarget<K>>.broadcast();
  late final Location _lisbon;
  late final Future<void> _ready = _init();

  /// One change at a time: two diffs over the same list would undo each other.
  Future<void> _queue = Future.value();

  /// The first time in each start schedules everything again: Android drops the alarms of an app that
  /// was forced to stop, and the plugin still lists them as pending.
  bool _isFirstSync = true;

  AndroidFlutterLocalNotificationsPlugin? get _android =>
      _plugin.resolvePlatformSpecificImplementation<AndroidFlutterLocalNotificationsPlugin>();

  Future<void> _init() async {
    initializeTimeZones();
    _lisbon = getLocation('Europe/Lisbon');
    await _plugin.initialize(
      settings: InitializationSettings(android: AndroidInitializationSettings(channels.values.first.icon)),
      onDidReceiveNotificationResponse: (response) => _tapped(response.payload),
    );
    // Otherwise Android lists each one only after its first notification.
    for (final (:id, :name, :description, icon: _) in channels.values) {
      await _android?.createNotificationChannel(
        AndroidNotificationChannel(id, name, description: description, importance: Importance.high),
      );
    }
    final launch = await _plugin.getNotificationAppLaunchDetails();
    if (launch?.didNotificationLaunchApp ?? false) _tapped(launch!.notificationResponse?.payload);
  }

  static String _payloadOf(Alert<Enum> alert) => '${alert.date} ${alert.kind.name} ${alert.targetId}';

  void _tapped(String? payload) {
    if (payload?.split(' ') case [_, final name, final id]) {
      final kind = channels.keys.where((kind) => kind.name == name).firstOrNull;
      if (kind != null) _taps.add((kind: kind, id: id));
    }
  }

  @override
  Stream<AlertTarget<K>> get taps {
    unawaited(_run(() async {}));
    return _taps.stream;
  }

  @override
  Future<void> sync(List<Alert<K>> alerts) => _run(() async {
    final now = TZDateTime.now(_lisbon);
    final current = {for (final request in await _plugin.pendingNotificationRequests()) request.id: request};
    final upcoming = [
      for (final alert in alerts)
        // After its time, one that is still pending is about to appear: Android can be an hour late.
        if (_timeOf(alert).isAfter(now) || current.containsKey(alert.id)) alert,
    ]..sort((a, b) => a.date.compareTo(b.date));
    final wanted = {for (final alert in upcoming.take(_maxScheduled)) alert.id: alert};
    for (final id in current.keys) {
      if (!wanted.containsKey(id)) await _plugin.cancel(id: id);
    }
    for (final MapEntry(key: id, value: alert) in wanted.entries) {
      final payload = _payloadOf(alert);
      final same = current[id];
      final isSame = same != null && same.title == alert.title && same.body == alert.body && same.payload == payload;
      if (isSame && !_isFirstSync) continue;
      final time = _timeOf(alert);
      await _plugin.zonedSchedule(
        id: id,
        title: alert.title,
        body: alert.body,
        payload: payload,
        scheduledDate: time.isAfter(now) ? time : now.add(const Duration(minutes: 1)),
        notificationDetails: _detailsOf(alert.kind),
        // A few minutes late is fine, and exact alarms need a permission of their own.
        androidScheduleMode: AndroidScheduleMode.inexactAllowWhileIdle,
      );
    }
    _isFirstSync = false;
    if (clearsResolved) await _clearResolved(alerts);
  });

  Future<void> _clearResolved(List<Alert<K>> alerts) async {
    final now = TZDateTime.now(_lisbon);
    final due = {
      for (final alert in alerts)
        if (!_timeOf(alert).isAfter(now)) alert.id,
    };
    // Of one that repeats, only the last time stays on screen.
    final last = {
      for (final alert in alerts)
        if (!due.contains(alert.id)) ?alert.previousId,
    };
    // One with the id of a later day is from before the subject started again.
    final later = {
      for (final alert in alerts)
        if (!due.contains(alert.id)) alert.id,
    };
    final open = due.union(last.difference(later));
    for (final ActiveNotification(:id) in await _plugin.getActiveNotifications()) {
      if (id != null && !open.contains(id)) await _plugin.cancel(id: id);
    }
  }

  @override
  Future<void> clear() => _run(_plugin.cancelAll);

  @override
  Future<bool> isAllowed() async {
    await _ready;
    return await _android?.areNotificationsEnabled() ?? false;
  }

  @override
  Future<bool> requestPermission() async {
    await _ready;
    return await _android?.requestNotificationsPermission() ?? false;
  }

  @override
  Future<void> openSettings() async {
    await _ready;
    await _android?.openAppNotificationSettings();
  }

  TZDateTime _timeOf(Alert<K> alert) => TZDateTime(_lisbon, alert.date.year, alert.date.month, alert.date.day, _hour);

  /// A reminder that fails never stops the app. The log has no names or amounts.
  Future<void> _run(Future<void> Function() action) => _queue = _queue.then((_) async {
    try {
      await _ready;
      await action();
    } on Object catch (error) {
      debugPrint('$app: reminders failed (${error.runtimeType})');
    }
  });
}
