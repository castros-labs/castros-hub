import 'package:drift/drift.dart';

part 'upload_database.g.dart';

enum UploadKind {
  /// Send the file to its folder.
  upload,

  /// Put a file that was already sent in the trash of the Drive.
  trash,
}

enum UploadState {
  /// Its folder does not exist yet: it stays here until [UploadQueue.release] (RF-HUB-18).
  blocked,
  queued,
  failed,
}

/// Why something is still here.
enum UploadIssue {
  /// Waits until the owner allows Google Drive. It does not count as an attempt.
  authorization,

  /// No connection, or Google did not answer well.
  network,

  /// The owner's Drive is full.
  quota,

  /// The Drive API is not enabled in the project.
  disabled,

  /// Refused by Google or by Firestore.
  rejected,

  /// The file is no longer on the phone.
  missingFile,
}

/// What is still to do in Google Drive, in order. A row is deleted when it is done.
@DataClassName('Upload')
class Uploads extends Table {
  IntColumn get id => integer().autoIncrement()();
  TextColumn get kind => textEnum<UploadKind>()();

  /// What the file belongs to, in the words of the app, such as `transactions/{id}`.
  TextColumn get target => text()();

  /// Path under the top folder.
  TextColumn get folder => text().withDefault(const Constant(''))();
  TextColumn get name => text().withDefault(const Constant(''))();
  TextColumn get mimeType => text().withDefault(const Constant(''))();
  TextColumn get sha256 => text().withDefault(const Constant(''))();
  IntColumn get sizeBytes => integer().withDefault(const Constant(0))();

  /// Name of the file in the folder of the queue.
  TextColumn get localName => text().withDefault(const Constant(''))();

  /// JSON of the app, given back to it with the uploaded file.
  TextColumn get details => text().withDefault(const Constant('{}'))();

  /// Chosen before the first attempt, so that repeating it never creates a second file.
  TextColumn get driveId => text().nullable()();

  /// Address where Google receives the rest of a video. It lasts a week.
  TextColumn get sessionUri => text().nullable()();

  /// How much of a video Google already has.
  IntColumn get sentBytes => integer().withDefault(const Constant(0))();
  TextColumn get state => textEnum<UploadState>().withDefault(const Constant('queued'))();
  IntColumn get attempts => integer().withDefault(const Constant(0))();
  DateTimeColumn get nextAttemptAt => dateTime().nullable()();
  TextColumn get issue => textEnum<UploadIssue>().nullable()();
}

@DriftDatabase(tables: [Uploads])
class UploadDatabase extends _$UploadDatabase {
  UploadDatabase(super.executor);

  @override
  int get schemaVersion => 2;

  @override
  MigrationStrategy get migration => MigrationStrategy(
    onUpgrade: (migrator, from, to) async {
      // 2: videos. The app and the worker can both get here at the same time, after an update.
      for (final column in [uploads.sessionUri, uploads.sentBytes]) {
        if (await _has(column.name)) continue;
        try {
          await migrator.addColumn(uploads, column);
        } on Exception {
          if (!await _has(column.name)) rethrow;
        }
      }
    },
  );

  Future<bool> _has(String column) async =>
      (await customSelect('PRAGMA table_info(uploads)').get()).any((row) => row.read<String>('name') == column);
}

extension UploadVideo on Upload {
  /// Sent in pieces and, unless the owner says otherwise, only by Wi-Fi (RF-HUB-40).
  bool get isVideo => mimeType.startsWith('video/');
}
