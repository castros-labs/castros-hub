import 'package:castros_contracts/castros_contracts.dart';
import 'package:cloud_firestore/cloud_firestore.dart';

import '../config.dart';
import 'drive_client.dart';

/// The folders of the apps, created when they are needed (RF-HUB-12). Their ids are shared through
/// `system/settings.driveFolders`: they are never searched by name.
class DriveFolderTree {
  const DriveFolderTree(this._drive);

  static const _root = 'root';
  static const _timeout = Duration(seconds: 15);

  final DriveClient _drive;

  /// The same Drive has the files of both projects.
  static String get rootName => AppConfig.firebaseProjectId == 'castros-labs-prod' && !AppConfig.useEmulators
      ? "castro's labs"
      : "castro's labs (dev)";

  static DocumentReference<Map<String, dynamic>> get _settings =>
      FirebaseFirestore.instance.collection('system').doc('settings');

  /// Id of the folder at [path], such as `Finance/Receipts/2026/12`.
  Future<String> resolve(String path) async {
    final known = _idIn((await _settings.get().timeout(_timeout)).data(), path);
    if (known != null && await _drive.stateOf(known) == DriveItemState.usable) return known;

    // One of them is missing or in the trash: from the top, each level is checked or created.
    var parent = await _ensure(_root, rootName);
    final names = path.split('/');
    for (var level = 1; level <= names.length; level++) {
      parent = await _ensure(names.take(level).join('/'), names[level - 1], parent: parent);
    }
    return parent;
  }

  /// The id is stored before the folder exists. Two devices then create the same folder, and Google
  /// refuses the second; and a creation whose answer was lost is found on the next attempt.
  Future<String> _ensure(String path, String name, {String? parent}) async {
    var id = await _reserve(path);
    for (var attempt = 0; attempt < 3; attempt++) {
      final state = await _drive.stateOf(id);
      if (state == DriveItemState.usable) return id;
      if (state == DriveItemState.missing) {
        if (await _drive.createFolder(id, name, parent: parent)) return id;
        // Created by another device at this moment, or deleted for good: then the id cannot come back.
        if (await _drive.stateOf(id) == DriveItemState.usable) return id;
      }
      id = await _reserve(path, instead: id);
    }
    throw const DriveException(DriveFailure.transient);
  }

  /// The id stored for [path], or a new one when there is none or it is still [instead].
  Future<String> _reserve(String path, {String? instead}) async {
    final fresh = await _drive.newId();
    return FirebaseFirestore.instance.runTransaction((transaction) async {
      final data = (await transaction.get(_settings)).data();
      final stored = _idIn(data, path);
      if (stored != null && stored != instead) return stored;
      transaction.set(_settings, {
        'driveFolders': {
          if (path == _root) _root: fresh,
          // An empty map would erase the ids of the others.
          if (path != _root) 'byPath': {path: fresh} else if (!_hasPaths(data)) 'byPath': <String, String>{},
        },
        'updatedAt': FieldValue.serverTimestamp(),
      }, SetOptions(merge: true));
      return fresh;
    }, timeout: _timeout);
  }

  static bool _hasPaths(Map<String, dynamic>? data) => data?['driveFolders'] is Map;

  /// What breaks the contract is not used: a new folder is created.
  static String? _idIn(Map<String, dynamic>? data, String path) {
    if (data?['driveFolders'] case final Map<Object?, Object?> stored) {
      try {
        final folders = DriveFolders.fromJson({
          for (final MapEntry(:key, :value) in stored.entries)
            '$key': value is Map ? {for (final MapEntry(:key, :value) in value.entries) '$key': value} : value,
        });
        return path == _root ? folders.root : folders.byPath[path];
      } on ContractViolation {
        return null;
      }
    }
    return null;
  }
}
