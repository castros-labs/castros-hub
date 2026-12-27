import 'dart:convert';
import 'dart:io';
import 'dart:isolate';
import 'dart:ui';

import 'package:crypto/crypto.dart' as crypto;
import 'package:drift/drift.dart';
import 'package:drift/native.dart';
import 'package:flutter/services.dart';

import '../config.dart';
import 'upload_database.dart';

/// Files waiting for Google Drive (RF-HUB-16). They survive a restart, and Android never copies them
/// to its backups. The app and the background worker open the same database.
class UploadQueue {
  UploadQueue._(this._db, this._folder);

  static const maxAttempts = 5;
  static const _portName = 'castros_core.uploads';

  final UploadDatabase _db;
  final Directory _folder;
  ReceivePort? _changes;

  static Future<UploadQueue> open() async {
    const channel = MethodChannel('castros_core/storage');
    final base = await channel.invokeMethod<String>('noBackupDir');
    // The emulators and each project have their own data.
    const space = AppConfig.useEmulators ? 'emulator' : AppConfig.firebaseProjectId;
    final folder = await Directory('$base/uploads/$space').create(recursive: true);
    final executor = NativeDatabase(
      File('${folder.path}/queue.db'),
      setup: (raw) => raw
        ..execute('PRAGMA journal_mode = WAL')
        ..execute('PRAGMA busy_timeout = 5000'),
    );
    return UploadQueue._(UploadDatabase(executor), folder);
  }

  /// The worker runs in another isolate: without this, the screens would not see what it changes.
  void listenToWorker() {
    final port = _changes = ReceivePort();
    IsolateNameServer.removePortNameMapping(_portName);
    IsolateNameServer.registerPortWithName(port.sendPort, _portName);
    port.listen((_) => _db.notifyUpdates({TableUpdate.onTable(_db.uploads)}));
  }

  static void tellScreens() => IsolateNameServer.lookupPortByName(_portName)?.send(null);

  Future<void> close() async {
    if (_changes case final port?) {
      IsolateNameServer.removePortNameMapping(_portName);
      port.close();
    }
    await _db.close();
  }

  SimpleSelectStatement<$UploadsTable, Upload> get _all =>
      _db.select(_db.uploads)..orderBy([(row) => OrderingTerm.asc(row.id)]);

  Stream<List<Upload>> watch() => _all.watch();
  Future<List<Upload>> all() => _all.get();
  Future<Upload?> find(int id) => (_all..where((row) => row.id.equals(id))).getSingleOrNull();

  File fileOf(Upload upload) => File('${_folder.path}/${upload.localName}');

  /// Takes [file] away from where it is. A target has one file waiting at most: the last one. A
  /// [isBlocked] one is not sent before [release].
  Future<void> add({
    required String target,
    required String folder,
    required String name,
    required String mimeType,
    required File file,
    Map<String, Object?> details = const {},
    bool isBlocked = false,
  }) async {
    final path = file.path;
    // Read in pieces, away from the screens: a video does not fit in memory.
    final sha256 = await Isolate.run(() async => '${await crypto.sha256.bind(File(path).openRead()).first}');
    final sizeBytes = await file.length();
    final localName = '${DateTime.now().microsecondsSinceEpoch}.bin';
    // Whole before the row exists: the worker never finds half a file.
    await _move(file, '${_folder.path}/$localName');
    await discardOf(target);
    await _db
        .into(_db.uploads)
        .insert(
          UploadsCompanion.insert(
            kind: UploadKind.upload,
            target: target,
            folder: Value(folder),
            name: Value(name),
            mimeType: Value(mimeType),
            sha256: Value(sha256),
            sizeBytes: Value(sizeBytes),
            localName: Value(localName),
            details: Value(jsonEncode(details)),
            state: Value(isBlocked ? UploadState.blocked : UploadState.queued),
          ),
        );
  }

  static Future<void> _move(File file, String path) async {
    try {
      await file.rename(path);
    } on FileSystemException {
      // Another storage: a copy.
      await file.copy(path);
      await file.delete();
    }
  }

  /// Its folder is known now. False when it is not waiting for one.
  Future<bool> release(int id, {required String folder, required String name}) async =>
      await (_db.update(_db.uploads)..where((row) => row.id.equals(id) & row.state.equalsValue(UploadState.blocked)))
          .write(UploadsCompanion(folder: Value(folder), name: Value(name), state: const Value(UploadState.queued))) >
      0;

  Future<void> addTrash({required String target, required String driveId, required String name}) => _db
      .into(_db.uploads)
      .insert(
        UploadsCompanion.insert(kind: UploadKind.trash, target: target, driveId: Value(driveId), name: Value(name)),
      );

  Future<void> discardOf(String target) async {
    final waiting = await (_all..where((row) => row.target.equals(target) & row.kind.equalsValue(UploadKind.upload)))
        .get();
    for (final upload in waiting) {
      await remove(upload);
    }
  }

  /// The row first: a file without a row is deleted by [deleteLeftovers].
  Future<void> remove(Upload upload) async {
    await (_db.delete(_db.uploads)..where((row) => row.id.equals(upload.id))).go();
    if (upload.localName.isNotEmpty) await _delete(fileOf(upload));
  }

  Future<void> change(int id, UploadsCompanion values) =>
      (_db.update(_db.uploads)..where((row) => row.id.equals(id))).write(values);

  /// As if they had just been added: "Repetir", or the owner allowed Google Drive.
  Future<void> retry({int? id, UploadIssue? issue}) =>
      (_db.update(_db.uploads)..where((row) {
            final matches = [if (id != null) row.id.equals(id), if (issue != null) row.issue.equalsValue(issue)];
            return Expression.and(matches);
          }))
          .write(
            const UploadsCompanion(
              state: Value(UploadState.queued),
              attempts: Value(0),
              nextAttemptAt: Value(null),
              issue: Value(null),
            ),
          );

  /// Files whose row is gone, left by an app that closed halfway.
  Future<void> deleteLeftovers() async {
    final known = {for (final upload in await all()) upload.localName};
    // One written a moment ago may not have its row yet.
    final old = DateTime.now().subtract(const Duration(hours: 1));
    await for (final entry in _folder.list()) {
      if (entry is! File || !entry.path.endsWith('.bin')) continue;
      if (known.contains(entry.uri.pathSegments.last) || (await entry.lastModified()).isAfter(old)) continue;
      await _delete(entry);
    }
  }

  /// Ending the session leaves nothing on the phone.
  Future<void> clear() async {
    await _db.delete(_db.uploads).go();
    await for (final entry in _folder.list()) {
      if (entry is File && entry.path.endsWith('.bin')) await _delete(entry);
    }
  }

  static Future<void> _delete(File file) async {
    try {
      await file.delete();
    } on FileSystemException {
      // Gone already.
    }
  }
}
