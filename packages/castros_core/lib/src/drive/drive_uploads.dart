import 'dart:async';
import 'dart:io';
import 'dart:typed_data';
import 'dart:ui';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:workmanager/workmanager.dart';

import '../firebase/castros_firebase.dart';
import '../preferences.dart';
import 'drive_access.dart';
import 'drive_client.dart';
import 'kept_files.dart';
import 'upload_database.dart';
import 'upload_queue.dart';
import 'upload_runner.dart';

final driveUploadsProvider = Provider<DriveUploads>((ref) {
  final uploads = DriveUploads(ref.watch(sharedPreferencesProvider));
  ref.onDispose(() => unawaited(uploads.dispose()));
  return uploads;
});

/// What is waiting on this phone.
final uploadsProvider = StreamProvider<List<Upload>>((ref) => ref.watch(driveUploadsProvider).watch());

/// Files on their way to the owner's Google Drive. They are always sent by a WorkManager task, with
/// the app open or closed, so only one thing sends at a time. Videos have a task of their own: they wait for
/// Wi-Fi and take long, and the rest does not wait for them.
class DriveUploads {
  DriveUploads(this._prefs);

  static const _task = 'castros.uploads';
  static const _videoTask = 'castros.uploads.videos';

  final SharedPreferences _prefs;
  late final Future<UploadQueue> _queue = UploadQueue.open().then((queue) => queue..listenToWorker());

  Future<void> dispose() async => (await _queue).close();

  Stream<List<Upload>> watch() async* {
    yield* (await _queue).watch();
  }

  /// Takes [file] away from where it is. See [UploadQueue.add].
  Future<void> add({
    required String target,
    required String folder,
    required String name,
    required String mimeType,
    required File file,
    Map<String, Object?> details = const {},
    bool isBlocked = false,
  }) async {
    await (await _queue).add(
      target: target,
      folder: folder,
      name: name,
      mimeType: mimeType,
      file: file,
      details: details,
      isBlocked: isBlocked,
    );
    if (!isBlocked) await _start(videos: mimeType.startsWith('video/'));
  }

  /// See [UploadQueue.release].
  Future<void> release(Upload upload, {required String folder, required String name}) async {
    if (await (await _queue).release(upload.id, folder: folder, name: name)) {
      await _start(videos: upload.isVideo);
    }
  }

  /// The file of one that was not sent yet.
  Future<File> fileOf(Upload upload) async => (await _queue).fileOf(upload);

  /// The content of a file that was sent, from any phone. Throws a [DriveException].
  Future<Uint8List> download(String driveId) async {
    const access = DriveAccess();
    for (var isRetry = false; ; isRetry = true) {
      final token = await access.token();
      if (token == null) throw const DriveException(DriveFailure.unauthorized);
      final drive = DriveClient(token);
      try {
        return await drive.download(driveId);
      } on DriveException catch (error) {
        // Expired, most of the time.
        if (error.failure != DriveFailure.unauthorized || isRetry) rethrow;
        await access.forget(token);
      } finally {
        drive.close();
      }
    }
  }

  /// To the trash of the Drive, unless something else uses it.
  Future<void> trash({required String target, required String driveId, required String name}) async {
    await (await _queue).addTrash(target: target, driveId: driveId, name: name);
    await _start();
  }

  Future<void> retry(Upload upload) async {
    await (await _queue).retry(id: upload.id);
    await _start(videos: upload.isVideo);
  }

  Future<void> discard(Upload upload) async => (await _queue).remove(upload);
  Future<void> discardOf(String target) async => (await _queue).discardOf(target);

  /// "Autorizar o Google Drive". False when the owner said no or there is no connection.
  Future<bool> authorize() async {
    try {
      if (await const DriveAccess().token(ask: true) == null) return false;
    } on DriveException {
      return false;
    }
    await (await _queue).retry(issue: UploadIssue.authorization);
    await _startWaiting();
    return true;
  }

  /// When the app opens: sends at once what was waiting for its turn.
  Future<void> resume() async {
    final queue = await _queue;
    await queue.deleteLeftovers();
    await _startWaiting();
  }

  /// Of this phone: it depends on what the owner pays for its connection (RF-HUB-40).
  bool get videosWifiOnly => _prefs.getBool(CorePrefs.videosWifiOnly) ?? true;

  Future<void> setVideosWifiOnly({required bool isOn}) async {
    await _prefs.setBool(CorePrefs.videosWifiOnly, isOn);
    if (await _isWaiting(videos: true)) await _start(videos: true);
  }

  Future<bool> _isWaiting({required bool videos}) async =>
      (await (await _queue).all()).any((item) => item.state == UploadState.queued && item.isVideo == videos);

  Future<void> _startWaiting() async {
    for (final videos in const [false, true]) {
      if (await _isWaiting(videos: videos)) await _start(videos: videos);
    }
  }

  /// Ending the session.
  Future<void> clear() async {
    await Workmanager().cancelByUniqueName(_task);
    await Workmanager().cancelByUniqueName(_videoTask);
    await _prefs.remove(CorePrefs.driveAsked);
    await (await _queue).clear();
    await KeptFiles.clear();
  }

  /// Shows Google's window with the first file only: after a "no", the home screen says what is missing.
  Future<void> askOnce() async {
    if (_prefs.getBool(CorePrefs.driveAsked) ?? false) return;
    try {
      if (await const DriveAccess().token() != null) return;
      await _prefs.setBool(CorePrefs.driveAsked, true);
      await authorize();
    } on DriveException {
      // Offline: it is asked with the next file, or from the home screen.
    }
  }

  /// Takes the place of one that is waiting to try again. One that is running stops halfway, which
  /// does no harm: each step can be repeated.
  Future<void> _start({bool videos = false}) => Workmanager().registerOneOffTask(
    videos ? _videoTask : _task,
    videos ? _videoTask : _task,
    constraints: Constraints(networkType: videos && videosWifiOnly ? NetworkType.unmetered : NetworkType.connected),
    existingWorkPolicy: ExistingWorkPolicy.replace,
    backoffPolicy: BackoffPolicy.exponential,
    backoffPolicyDelay: const Duration(seconds: 30),
  );

  /// The body of the `@pragma('vm:entry-point')` function of the app, given to `bootstrapCastrosApp`.
  /// It runs in an isolate of its own, also with the app closed.
  static void runWorker(UploadTarget Function() target) => Workmanager().executeTask((task, _) async {
    WidgetsFlutterBinding.ensureInitialized();
    DartPluginRegistrant.ensureInitialized();
    UploadQueue? queue;
    try {
      await CastrosFirebase.init();
      if (await FirebaseAuth.instance.authStateChanges().first == null) return true;
      queue = await UploadQueue.open();
      return await UploadRunner(queue, target(), videos: task == _videoTask).run();
    } catch (error) {
      debugPrint('castros_core: uploads stopped (${error.runtimeType})');
      return false;
    } finally {
      await queue?.close();
    }
  });
}
