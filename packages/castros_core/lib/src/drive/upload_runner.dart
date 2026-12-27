import 'dart:async';
import 'dart:io' show File;

import 'package:castros_contracts/castros_contracts.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:drift/drift.dart' show Value;
import 'package:flutter/foundation.dart';

import 'drive_access.dart';
import 'drive_client.dart';
import 'drive_folder_tree.dart';
import 'upload_database.dart';
import 'upload_queue.dart';

/// What an app does with its files.
abstract interface class UploadTarget {
  /// Stores where the file is. It ends when the server has it. False when nobody waits for it any more.
  Future<bool> attach(Upload upload, DriveFileRef file);

  /// Whether something still points to the file [driveId] of [upload]: the same one can be used twice in
  /// a folder (RF-HUB-14).
  Future<bool> isUsed(Upload upload, String driveId);
}

/// Goes once through what is waiting (docs/04-flows/seq-drive-upload.md): the videos, or everything else. Everything it does can be
/// repeated: Android can stop it at any point.
class UploadRunner {
  UploadRunner(this._queue, this._target, {this._access = const DriveAccess(), this._videos = false});

  final UploadQueue _queue;
  final UploadTarget _target;
  final DriveAccess _access;
  final bool _videos;

  bool _isMine(Upload item) => item.state == UploadState.queued && item.isVideo == _videos;

  /// False when something is still waiting for another attempt.
  Future<bool> run() async {
    final now = DateTime.now();
    final waiting = [
      for (final item in await _queue.all())
        if (_isMine(item)) item,
    ];
    final due = waiting.where((item) => !(item.nextAttemptAt?.isAfter(now) ?? false)).toList();
    if (due.isEmpty) return waiting.isEmpty;

    DriveClient? drive;
    String? token;
    try {
      token = await _access.token();
      for (final item in due) {
        if (token == null) break;
        drive ??= DriveClient(token);
        try {
          await _process(item, drive);
        } on DriveException catch (error) {
          if (error.failure != DriveFailure.unauthorized) {
            await _failed(item, error);
            continue;
          }
          // Expired, most of the time: a new one, and this item again.
          await _access.forget(token);
          drive.close();
          drive = null;
          final renewed = await _access.token();
          token = renewed == token ? null : renewed;
          if (token == null) break;
          drive = DriveClient(token);
          try {
            await _process(item, drive);
          } on DriveException catch (error) {
            if (error.failure == DriveFailure.unauthorized) {
              token = null;
              break;
            }
            await _failed(item, error);
          }
        }
      }
    } on DriveException {
      return false; // No token now and nobody refused it: later.
    } finally {
      drive?.close();
    }
    if (token == null) await _needsPermission();
    UploadQueue.tellScreens();
    // What needs the owner is not tried again by itself.
    return !(await _queue.all()).any((item) => _isMine(item) && item.issue != UploadIssue.authorization);
  }

  Future<void> _process(Upload item, DriveClient drive) async {
    try {
      await switch (item.kind) {
        UploadKind.upload => _upload(item, drive),
        UploadKind.trash => _trash(item, drive),
      };
      UploadQueue.tellScreens();
    } on FirebaseException catch (error) {
      const refused = {'permission-denied', 'not-found', 'invalid-argument', 'failed-precondition'};
      throw DriveException(refused.contains(error.code) ? DriveFailure.rejected : DriveFailure.transient);
    } on TimeoutException {
      throw const DriveException(DriveFailure.transient);
    } on DriveException {
      rethrow;
    } on Exception catch (error) {
      // Such as an answer that breaks the contract: it must not stop the other items.
      debugPrint('castros_core: upload refused (${error.runtimeType})');
      throw const DriveException(DriveFailure.rejected);
    }
  }

  Future<void> _upload(Upload item, DriveClient drive) async {
    final local = _queue.fileOf(item);
    if (!local.existsSync()) {
      await _queue.change(
        item.id,
        const UploadsCompanion(state: Value(UploadState.failed), issue: Value(UploadIssue.missingFile)),
      );
      return;
    }
    final folder = await DriveFolderTree(drive).resolve(item.folder);
    final copy = await drive.findCopy(folder, item.sha256);
    final DriveFile? file;
    if (copy != null) {
      file = copy;
    } else {
      final id = item.driveId ?? await drive.newId();
      await _queue.change(item.id, UploadsCompanion(driveId: Value(id)));
      file = item.isVideo
          ? await _uploadVideo(item, drive, id: id, folder: folder, local: local)
          : await drive.upload(
              id: id,
              folder: folder,
              name: item.name,
              mimeType: item.mimeType,
              sha256: item.sha256,
              bytes: await local.readAsBytes(),
            );
    }
    // Discarded halfway: Google never had the whole file.
    if (file == null) return;
    final ref = DriveFileRef(
      fileId: file.id,
      webViewLink: file.link,
      mimeType: DriveFileRefMimeType.values.firstWhere((type) => type.wire == item.mimeType),
      sha256: item.sha256,
      name: item.name,
      sizeBytes: item.sizeBytes,
      uploadedAt: DateTime.now().toUtc(),
    );
    // Discarded while it was on its way.
    final isWanted = await _queue.find(item.id) != null && await _target.attach(item, ref);
    if (!isWanted && !await _target.isUsed(item, file.id)) await drive.trash(file.id);
    await _queue.remove(item);
  }

  Future<DriveFile?> _uploadVideo(
    Upload item,
    DriveClient drive, {
    required String id,
    required String folder,
    required File local,
  }) {
    var known = item.sentBytes;
    return drive.uploadInPieces(
      id: id,
      folder: folder,
      name: item.name,
      mimeType: item.mimeType,
      sha256: item.sha256,
      file: local,
      sizeBytes: item.sizeBytes,
      session: item.sessionUri,
      onSession: (session) =>
          _queue.change(item.id, UploadsCompanion(sessionUri: Value(session), sentBytes: const Value(0))),
      onSent: (sent) async {
        // A long one can lose the connection many times: only the attempts that send nothing count.
        if (sent != known) {
          known = sent;
          await _queue.change(item.id, UploadsCompanion(sentBytes: Value(sent), attempts: const Value(0)));
          UploadQueue.tellScreens();
        }
        return await _queue.find(item.id) != null;
      },
    );
  }

  Future<void> _trash(Upload item, DriveClient drive) async {
    final id = item.driveId!;
    if (!await _target.isUsed(item, id)) await drive.trash(id);
    await _queue.remove(item);
  }

  Future<void> _failed(Upload item, DriveException error) async {
    // Never the name of the file or what it belongs to.
    debugPrint('castros_core: upload failed (${error.failure.name}, ${error.code})');
    final issue = switch (error.failure) {
      DriveFailure.transient => UploadIssue.network,
      DriveFailure.quota => UploadIssue.quota,
      DriveFailure.disabled => UploadIssue.disabled,
      DriveFailure.unauthorized => UploadIssue.authorization,
      DriveFailure.rejected => UploadIssue.rejected,
    };
    final attempts = ((await _queue.find(item.id))?.attempts ?? item.attempts) + 1;
    final isLast = error.failure != DriveFailure.transient || attempts >= UploadQueue.maxAttempts;
    await _queue.change(
      item.id,
      UploadsCompanion(
        attempts: Value(attempts),
        state: Value(isLast ? UploadState.failed : UploadState.queued),
        nextAttemptAt: Value(isLast ? null : DateTime.now().add(const Duration(seconds: 30) * (1 << (attempts - 1)))),
        issue: Value(issue),
      ),
    );
  }

  Future<void> _needsPermission() async {
    for (final item in await _queue.all()) {
      if (item.state != UploadState.queued) continue;
      await _queue.change(item.id, const UploadsCompanion(issue: Value(UploadIssue.authorization)));
    }
  }
}
