import 'dart:io';

import 'package:flutter/services.dart';

import '../config.dart';

/// Copies on this phone of files that are, or will be, in Google Drive. Ending the session deletes
/// them all, and Android never takes them to its backups.
enum KeptFiles {
  /// Stay until they are deleted: small ones that a screen always shows.
  always('noBackupDir'),

  /// Android deletes them when it needs the space.
  whilePossible('cacheDir');

  const KeptFiles(this._base);

  static const _storage = MethodChannel('castros_core/storage');

  final String _base;

  Future<Directory> _folder() async {
    final base = await _storage.invokeMethod<String>(_base);
    // The emulators and each project have their own data.
    const space = AppConfig.useEmulators ? 'emulator' : AppConfig.firebaseProjectId;
    return Directory('$base/kept/$space');
  }

  /// Null when it is not here.
  Future<File?> find(String name) async {
    final file = File('${(await _folder()).path}/$name');
    return file.existsSync() ? file : null;
  }

  Future<File> write(String name, Uint8List bytes) async {
    final folder = await (await _folder()).create(recursive: true);
    // Written whole before it has its name: nobody reads half a file.
    final part = await File('${folder.path}/$name.part').writeAsBytes(bytes, flush: true);
    return part.rename('${folder.path}/$name');
  }

  /// Takes [file], too big to read whole, away from where it is.
  Future<File> take(String name, File file) async {
    final folder = await (await _folder()).create(recursive: true);
    return file.rename('${folder.path}/$name');
  }

  /// What was left by an app that closed halfway.
  Future<void> deleteAll(String prefix) async {
    final folder = await _folder();
    if (!folder.existsSync()) return;
    for (final file in folder.listSync().whereType<File>()) {
      if (file.uri.pathSegments.last.startsWith(prefix)) await file.delete();
    }
  }

  Future<void> delete(String name) async => (await find(name))?.delete();

  static Future<void> clear() async {
    for (final place in values) {
      final folder = await place._folder();
      if (folder.existsSync()) await folder.delete(recursive: true);
    }
    await _storage.invokeMethod<void>('clearShared');
  }
}
