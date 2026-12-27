import 'dart:async';

import 'package:castros_contracts/castros_contracts.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

/// The device's calendar date. The phone is assumed to be in Portugal.
LisbonDate today() => dateOf(DateTime.now());

/// The calendar date of [at] on this phone.
LisbonDate dateOf(DateTime at) {
  final local = at.toLocal();
  return LisbonDate(local.year, local.month, local.day);
}

/// [today] for what has to change by itself at midnight, with the app open.
final todayProvider = NotifierProvider<Today, LisbonDate>(Today.new);

class Today extends Notifier<LisbonDate> {
  Timer? _midnight;

  @override
  LisbonDate build() {
    // The timer stops while the phone sleeps.
    final lifecycle = AppLifecycleListener(onResume: _refresh);
    ref.onDispose(() {
      lifecycle.dispose();
      _midnight?.cancel();
    });
    _wait();
    return today();
  }

  void _refresh() {
    state = today();
    _wait();
  }

  void _wait() {
    final now = DateTime.now();
    _midnight?.cancel();
    _midnight = Timer(DateTime(now.year, now.month, now.day + 1, 0, 0, 1).difference(now), _refresh);
  }
}
