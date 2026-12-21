import 'package:flutter/services.dart';

/// `FLAG_SECURE` on the app's window: no screenshots or screen recording, content hidden in recent
/// apps. Finance keeps it on from `MainActivity.onCreate` (RF-FIN-75); Tech can switch it (RF-TECH-60).
abstract final class SecureWindow {
  static const _channel = MethodChannel('castros_core/secure_window');

  static Future<void> enable() => _channel.invokeMethod<void>('enable');

  static Future<void> disable() => _channel.invokeMethod<void>('disable');

  static Future<bool> isEnabled() async => await _channel.invokeMethod<bool>('isEnabled') ?? false;

  static Future<void> set({required bool enabled}) => enabled ? enable() : disable();
}
