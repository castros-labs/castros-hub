import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../auth/owner_session.dart';
import '../config.dart';
import '../preferences.dart';
import 'cached_collection.dart';

/// The marks of a [module] on this phone. Ending the session wipes the local copy of the data, and
/// the marks with it: the next one starts by reading everything.
SyncMarks sessionSyncMarks(Ref ref, CastrosModule module) {
  final prefs = ref.watch(sharedPreferencesProvider);
  // The emulators and each project have their own copy of the data.
  final prefix = '${module.name}.sync.${AppConfig.useEmulators ? 'emulator' : AppConfig.firebaseProjectId}.';
  ref.listen(ownerSessionProvider.select((session) => session.status), (_, status) {
    if (status != SessionStatus.signingOut && status != SessionStatus.signedOut) return;
    for (final key in prefs.getKeys().where((key) => key.startsWith(prefix)).toList()) {
      unawaited(prefs.remove(key));
    }
  }, fireImmediately: true);
  return (
    read: (name) => prefs.getString('$prefix$name'),
    write: (name, mark) => unawaited(prefs.setString('$prefix$name', mark)),
  );
}
