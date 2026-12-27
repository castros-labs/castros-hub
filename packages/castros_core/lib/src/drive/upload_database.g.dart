// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'upload_database.dart';

// ignore_for_file: type=lint
class $UploadsTable extends Uploads with TableInfo<$UploadsTable, Upload> {
  @override
  final GeneratedDatabase attachedDatabase;
  final String? _alias;
  $UploadsTable(this.attachedDatabase, [this._alias]);
  static const VerificationMeta _idMeta = const VerificationMeta('id');
  @override
  late final GeneratedColumn<int> id = GeneratedColumn<int>(
    'id',
    aliasedName,
    false,
    hasAutoIncrement: true,
    type: DriftSqlType.int,
    requiredDuringInsert: false,
    defaultConstraints: GeneratedColumn.constraintIsAlways('PRIMARY KEY AUTOINCREMENT'),
  );
  @override
  late final GeneratedColumnWithTypeConverter<UploadKind, String> kind = GeneratedColumn<String>(
    'kind',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
  ).withConverter<UploadKind>($UploadsTable.$converterkind);
  static const VerificationMeta _targetMeta = const VerificationMeta('target');
  @override
  late final GeneratedColumn<String> target = GeneratedColumn<String>(
    'target',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: true,
  );
  static const VerificationMeta _folderMeta = const VerificationMeta('folder');
  @override
  late final GeneratedColumn<String> folder = GeneratedColumn<String>(
    'folder',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: false,
    defaultValue: const Constant(''),
  );
  static const VerificationMeta _nameMeta = const VerificationMeta('name');
  @override
  late final GeneratedColumn<String> name = GeneratedColumn<String>(
    'name',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: false,
    defaultValue: const Constant(''),
  );
  static const VerificationMeta _mimeTypeMeta = const VerificationMeta('mimeType');
  @override
  late final GeneratedColumn<String> mimeType = GeneratedColumn<String>(
    'mime_type',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: false,
    defaultValue: const Constant(''),
  );
  static const VerificationMeta _sha256Meta = const VerificationMeta('sha256');
  @override
  late final GeneratedColumn<String> sha256 = GeneratedColumn<String>(
    'sha256',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: false,
    defaultValue: const Constant(''),
  );
  static const VerificationMeta _sizeBytesMeta = const VerificationMeta('sizeBytes');
  @override
  late final GeneratedColumn<int> sizeBytes = GeneratedColumn<int>(
    'size_bytes',
    aliasedName,
    false,
    type: DriftSqlType.int,
    requiredDuringInsert: false,
    defaultValue: const Constant(0),
  );
  static const VerificationMeta _localNameMeta = const VerificationMeta('localName');
  @override
  late final GeneratedColumn<String> localName = GeneratedColumn<String>(
    'local_name',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: false,
    defaultValue: const Constant(''),
  );
  static const VerificationMeta _detailsMeta = const VerificationMeta('details');
  @override
  late final GeneratedColumn<String> details = GeneratedColumn<String>(
    'details',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: false,
    defaultValue: const Constant('{}'),
  );
  static const VerificationMeta _driveIdMeta = const VerificationMeta('driveId');
  @override
  late final GeneratedColumn<String> driveId = GeneratedColumn<String>(
    'drive_id',
    aliasedName,
    true,
    type: DriftSqlType.string,
    requiredDuringInsert: false,
  );
  static const VerificationMeta _sessionUriMeta = const VerificationMeta('sessionUri');
  @override
  late final GeneratedColumn<String> sessionUri = GeneratedColumn<String>(
    'session_uri',
    aliasedName,
    true,
    type: DriftSqlType.string,
    requiredDuringInsert: false,
  );
  static const VerificationMeta _sentBytesMeta = const VerificationMeta('sentBytes');
  @override
  late final GeneratedColumn<int> sentBytes = GeneratedColumn<int>(
    'sent_bytes',
    aliasedName,
    false,
    type: DriftSqlType.int,
    requiredDuringInsert: false,
    defaultValue: const Constant(0),
  );
  @override
  late final GeneratedColumnWithTypeConverter<UploadState, String> state = GeneratedColumn<String>(
    'state',
    aliasedName,
    false,
    type: DriftSqlType.string,
    requiredDuringInsert: false,
    defaultValue: const Constant('queued'),
  ).withConverter<UploadState>($UploadsTable.$converterstate);
  static const VerificationMeta _attemptsMeta = const VerificationMeta('attempts');
  @override
  late final GeneratedColumn<int> attempts = GeneratedColumn<int>(
    'attempts',
    aliasedName,
    false,
    type: DriftSqlType.int,
    requiredDuringInsert: false,
    defaultValue: const Constant(0),
  );
  static const VerificationMeta _nextAttemptAtMeta = const VerificationMeta('nextAttemptAt');
  @override
  late final GeneratedColumn<DateTime> nextAttemptAt = GeneratedColumn<DateTime>(
    'next_attempt_at',
    aliasedName,
    true,
    type: DriftSqlType.dateTime,
    requiredDuringInsert: false,
  );
  @override
  late final GeneratedColumnWithTypeConverter<UploadIssue?, String> issue = GeneratedColumn<String>(
    'issue',
    aliasedName,
    true,
    type: DriftSqlType.string,
    requiredDuringInsert: false,
  ).withConverter<UploadIssue?>($UploadsTable.$converterissuen);
  @override
  List<GeneratedColumn> get $columns => [
    id,
    kind,
    target,
    folder,
    name,
    mimeType,
    sha256,
    sizeBytes,
    localName,
    details,
    driveId,
    sessionUri,
    sentBytes,
    state,
    attempts,
    nextAttemptAt,
    issue,
  ];
  @override
  String get aliasedName => _alias ?? actualTableName;
  @override
  String get actualTableName => $name;
  static const String $name = 'uploads';
  @override
  VerificationContext validateIntegrity(Insertable<Upload> instance, {bool isInserting = false}) {
    final context = VerificationContext();
    final data = instance.toColumns(true);
    if (data.containsKey('id')) {
      context.handle(_idMeta, id.isAcceptableOrUnknown(data['id']!, _idMeta));
    }
    if (data.containsKey('target')) {
      context.handle(_targetMeta, target.isAcceptableOrUnknown(data['target']!, _targetMeta));
    } else if (isInserting) {
      context.missing(_targetMeta);
    }
    if (data.containsKey('folder')) {
      context.handle(_folderMeta, folder.isAcceptableOrUnknown(data['folder']!, _folderMeta));
    }
    if (data.containsKey('name')) {
      context.handle(_nameMeta, name.isAcceptableOrUnknown(data['name']!, _nameMeta));
    }
    if (data.containsKey('mime_type')) {
      context.handle(_mimeTypeMeta, mimeType.isAcceptableOrUnknown(data['mime_type']!, _mimeTypeMeta));
    }
    if (data.containsKey('sha256')) {
      context.handle(_sha256Meta, sha256.isAcceptableOrUnknown(data['sha256']!, _sha256Meta));
    }
    if (data.containsKey('size_bytes')) {
      context.handle(_sizeBytesMeta, sizeBytes.isAcceptableOrUnknown(data['size_bytes']!, _sizeBytesMeta));
    }
    if (data.containsKey('local_name')) {
      context.handle(_localNameMeta, localName.isAcceptableOrUnknown(data['local_name']!, _localNameMeta));
    }
    if (data.containsKey('details')) {
      context.handle(_detailsMeta, details.isAcceptableOrUnknown(data['details']!, _detailsMeta));
    }
    if (data.containsKey('drive_id')) {
      context.handle(_driveIdMeta, driveId.isAcceptableOrUnknown(data['drive_id']!, _driveIdMeta));
    }
    if (data.containsKey('session_uri')) {
      context.handle(_sessionUriMeta, sessionUri.isAcceptableOrUnknown(data['session_uri']!, _sessionUriMeta));
    }
    if (data.containsKey('sent_bytes')) {
      context.handle(_sentBytesMeta, sentBytes.isAcceptableOrUnknown(data['sent_bytes']!, _sentBytesMeta));
    }
    if (data.containsKey('attempts')) {
      context.handle(_attemptsMeta, attempts.isAcceptableOrUnknown(data['attempts']!, _attemptsMeta));
    }
    if (data.containsKey('next_attempt_at')) {
      context.handle(
        _nextAttemptAtMeta,
        nextAttemptAt.isAcceptableOrUnknown(data['next_attempt_at']!, _nextAttemptAtMeta),
      );
    }
    return context;
  }

  @override
  Set<GeneratedColumn> get $primaryKey => {id};
  @override
  Upload map(Map<String, dynamic> data, {String? tablePrefix}) {
    final effectivePrefix = tablePrefix != null ? '$tablePrefix.' : '';
    return Upload(
      id: attachedDatabase.typeMapping.read(DriftSqlType.int, data['${effectivePrefix}id'])!,
      kind: $UploadsTable.$converterkind.fromSql(
        attachedDatabase.typeMapping.read(DriftSqlType.string, data['${effectivePrefix}kind'])!,
      ),
      target: attachedDatabase.typeMapping.read(DriftSqlType.string, data['${effectivePrefix}target'])!,
      folder: attachedDatabase.typeMapping.read(DriftSqlType.string, data['${effectivePrefix}folder'])!,
      name: attachedDatabase.typeMapping.read(DriftSqlType.string, data['${effectivePrefix}name'])!,
      mimeType: attachedDatabase.typeMapping.read(DriftSqlType.string, data['${effectivePrefix}mime_type'])!,
      sha256: attachedDatabase.typeMapping.read(DriftSqlType.string, data['${effectivePrefix}sha256'])!,
      sizeBytes: attachedDatabase.typeMapping.read(DriftSqlType.int, data['${effectivePrefix}size_bytes'])!,
      localName: attachedDatabase.typeMapping.read(DriftSqlType.string, data['${effectivePrefix}local_name'])!,
      details: attachedDatabase.typeMapping.read(DriftSqlType.string, data['${effectivePrefix}details'])!,
      driveId: attachedDatabase.typeMapping.read(DriftSqlType.string, data['${effectivePrefix}drive_id']),
      sessionUri: attachedDatabase.typeMapping.read(DriftSqlType.string, data['${effectivePrefix}session_uri']),
      sentBytes: attachedDatabase.typeMapping.read(DriftSqlType.int, data['${effectivePrefix}sent_bytes'])!,
      state: $UploadsTable.$converterstate.fromSql(
        attachedDatabase.typeMapping.read(DriftSqlType.string, data['${effectivePrefix}state'])!,
      ),
      attempts: attachedDatabase.typeMapping.read(DriftSqlType.int, data['${effectivePrefix}attempts'])!,
      nextAttemptAt: attachedDatabase.typeMapping.read(
        DriftSqlType.dateTime,
        data['${effectivePrefix}next_attempt_at'],
      ),
      issue: $UploadsTable.$converterissuen.fromSql(
        attachedDatabase.typeMapping.read(DriftSqlType.string, data['${effectivePrefix}issue']),
      ),
    );
  }

  @override
  $UploadsTable createAlias(String alias) {
    return $UploadsTable(attachedDatabase, alias);
  }

  static JsonTypeConverter2<UploadKind, String, String> $converterkind = const EnumNameConverter<UploadKind>(
    UploadKind.values,
  );
  static JsonTypeConverter2<UploadState, String, String> $converterstate = const EnumNameConverter<UploadState>(
    UploadState.values,
  );
  static JsonTypeConverter2<UploadIssue, String, String> $converterissue = const EnumNameConverter<UploadIssue>(
    UploadIssue.values,
  );
  static JsonTypeConverter2<UploadIssue?, String?, String?> $converterissuen = JsonTypeConverter2.asNullable(
    $converterissue,
  );
}

class Upload extends DataClass implements Insertable<Upload> {
  final int id;
  final UploadKind kind;

  /// What the file belongs to, in the words of the app, such as `transactions/{id}`.
  final String target;

  /// Path under the top folder.
  final String folder;
  final String name;
  final String mimeType;
  final String sha256;
  final int sizeBytes;

  /// Name of the file in the folder of the queue.
  final String localName;

  /// JSON of the app, given back to it with the uploaded file.
  final String details;

  /// Chosen before the first attempt, so that repeating it never creates a second file.
  final String? driveId;

  /// Address where Google receives the rest of a video. It lasts a week.
  final String? sessionUri;

  /// How much of a video Google already has.
  final int sentBytes;
  final UploadState state;
  final int attempts;
  final DateTime? nextAttemptAt;
  final UploadIssue? issue;
  const Upload({
    required this.id,
    required this.kind,
    required this.target,
    required this.folder,
    required this.name,
    required this.mimeType,
    required this.sha256,
    required this.sizeBytes,
    required this.localName,
    required this.details,
    this.driveId,
    this.sessionUri,
    required this.sentBytes,
    required this.state,
    required this.attempts,
    this.nextAttemptAt,
    this.issue,
  });
  @override
  Map<String, Expression> toColumns(bool nullToAbsent) {
    final map = <String, Expression>{};
    map['id'] = Variable<int>(id);
    {
      map['kind'] = Variable<String>($UploadsTable.$converterkind.toSql(kind));
    }
    map['target'] = Variable<String>(target);
    map['folder'] = Variable<String>(folder);
    map['name'] = Variable<String>(name);
    map['mime_type'] = Variable<String>(mimeType);
    map['sha256'] = Variable<String>(sha256);
    map['size_bytes'] = Variable<int>(sizeBytes);
    map['local_name'] = Variable<String>(localName);
    map['details'] = Variable<String>(details);
    if (!nullToAbsent || driveId != null) {
      map['drive_id'] = Variable<String>(driveId);
    }
    if (!nullToAbsent || sessionUri != null) {
      map['session_uri'] = Variable<String>(sessionUri);
    }
    map['sent_bytes'] = Variable<int>(sentBytes);
    {
      map['state'] = Variable<String>($UploadsTable.$converterstate.toSql(state));
    }
    map['attempts'] = Variable<int>(attempts);
    if (!nullToAbsent || nextAttemptAt != null) {
      map['next_attempt_at'] = Variable<DateTime>(nextAttemptAt);
    }
    if (!nullToAbsent || issue != null) {
      map['issue'] = Variable<String>($UploadsTable.$converterissuen.toSql(issue));
    }
    return map;
  }

  UploadsCompanion toCompanion(bool nullToAbsent) {
    return UploadsCompanion(
      id: Value(id),
      kind: Value(kind),
      target: Value(target),
      folder: Value(folder),
      name: Value(name),
      mimeType: Value(mimeType),
      sha256: Value(sha256),
      sizeBytes: Value(sizeBytes),
      localName: Value(localName),
      details: Value(details),
      driveId: driveId == null && nullToAbsent ? const Value.absent() : Value(driveId),
      sessionUri: sessionUri == null && nullToAbsent ? const Value.absent() : Value(sessionUri),
      sentBytes: Value(sentBytes),
      state: Value(state),
      attempts: Value(attempts),
      nextAttemptAt: nextAttemptAt == null && nullToAbsent ? const Value.absent() : Value(nextAttemptAt),
      issue: issue == null && nullToAbsent ? const Value.absent() : Value(issue),
    );
  }

  factory Upload.fromJson(Map<String, dynamic> json, {ValueSerializer? serializer}) {
    serializer ??= driftRuntimeOptions.defaultSerializer;
    return Upload(
      id: serializer.fromJson<int>(json['id']),
      kind: $UploadsTable.$converterkind.fromJson(serializer.fromJson<String>(json['kind'])),
      target: serializer.fromJson<String>(json['target']),
      folder: serializer.fromJson<String>(json['folder']),
      name: serializer.fromJson<String>(json['name']),
      mimeType: serializer.fromJson<String>(json['mimeType']),
      sha256: serializer.fromJson<String>(json['sha256']),
      sizeBytes: serializer.fromJson<int>(json['sizeBytes']),
      localName: serializer.fromJson<String>(json['localName']),
      details: serializer.fromJson<String>(json['details']),
      driveId: serializer.fromJson<String?>(json['driveId']),
      sessionUri: serializer.fromJson<String?>(json['sessionUri']),
      sentBytes: serializer.fromJson<int>(json['sentBytes']),
      state: $UploadsTable.$converterstate.fromJson(serializer.fromJson<String>(json['state'])),
      attempts: serializer.fromJson<int>(json['attempts']),
      nextAttemptAt: serializer.fromJson<DateTime?>(json['nextAttemptAt']),
      issue: $UploadsTable.$converterissuen.fromJson(serializer.fromJson<String?>(json['issue'])),
    );
  }
  @override
  Map<String, dynamic> toJson({ValueSerializer? serializer}) {
    serializer ??= driftRuntimeOptions.defaultSerializer;
    return <String, dynamic>{
      'id': serializer.toJson<int>(id),
      'kind': serializer.toJson<String>($UploadsTable.$converterkind.toJson(kind)),
      'target': serializer.toJson<String>(target),
      'folder': serializer.toJson<String>(folder),
      'name': serializer.toJson<String>(name),
      'mimeType': serializer.toJson<String>(mimeType),
      'sha256': serializer.toJson<String>(sha256),
      'sizeBytes': serializer.toJson<int>(sizeBytes),
      'localName': serializer.toJson<String>(localName),
      'details': serializer.toJson<String>(details),
      'driveId': serializer.toJson<String?>(driveId),
      'sessionUri': serializer.toJson<String?>(sessionUri),
      'sentBytes': serializer.toJson<int>(sentBytes),
      'state': serializer.toJson<String>($UploadsTable.$converterstate.toJson(state)),
      'attempts': serializer.toJson<int>(attempts),
      'nextAttemptAt': serializer.toJson<DateTime?>(nextAttemptAt),
      'issue': serializer.toJson<String?>($UploadsTable.$converterissuen.toJson(issue)),
    };
  }

  Upload copyWith({
    int? id,
    UploadKind? kind,
    String? target,
    String? folder,
    String? name,
    String? mimeType,
    String? sha256,
    int? sizeBytes,
    String? localName,
    String? details,
    Value<String?> driveId = const Value.absent(),
    Value<String?> sessionUri = const Value.absent(),
    int? sentBytes,
    UploadState? state,
    int? attempts,
    Value<DateTime?> nextAttemptAt = const Value.absent(),
    Value<UploadIssue?> issue = const Value.absent(),
  }) => Upload(
    id: id ?? this.id,
    kind: kind ?? this.kind,
    target: target ?? this.target,
    folder: folder ?? this.folder,
    name: name ?? this.name,
    mimeType: mimeType ?? this.mimeType,
    sha256: sha256 ?? this.sha256,
    sizeBytes: sizeBytes ?? this.sizeBytes,
    localName: localName ?? this.localName,
    details: details ?? this.details,
    driveId: driveId.present ? driveId.value : this.driveId,
    sessionUri: sessionUri.present ? sessionUri.value : this.sessionUri,
    sentBytes: sentBytes ?? this.sentBytes,
    state: state ?? this.state,
    attempts: attempts ?? this.attempts,
    nextAttemptAt: nextAttemptAt.present ? nextAttemptAt.value : this.nextAttemptAt,
    issue: issue.present ? issue.value : this.issue,
  );
  Upload copyWithCompanion(UploadsCompanion data) {
    return Upload(
      id: data.id.present ? data.id.value : this.id,
      kind: data.kind.present ? data.kind.value : this.kind,
      target: data.target.present ? data.target.value : this.target,
      folder: data.folder.present ? data.folder.value : this.folder,
      name: data.name.present ? data.name.value : this.name,
      mimeType: data.mimeType.present ? data.mimeType.value : this.mimeType,
      sha256: data.sha256.present ? data.sha256.value : this.sha256,
      sizeBytes: data.sizeBytes.present ? data.sizeBytes.value : this.sizeBytes,
      localName: data.localName.present ? data.localName.value : this.localName,
      details: data.details.present ? data.details.value : this.details,
      driveId: data.driveId.present ? data.driveId.value : this.driveId,
      sessionUri: data.sessionUri.present ? data.sessionUri.value : this.sessionUri,
      sentBytes: data.sentBytes.present ? data.sentBytes.value : this.sentBytes,
      state: data.state.present ? data.state.value : this.state,
      attempts: data.attempts.present ? data.attempts.value : this.attempts,
      nextAttemptAt: data.nextAttemptAt.present ? data.nextAttemptAt.value : this.nextAttemptAt,
      issue: data.issue.present ? data.issue.value : this.issue,
    );
  }

  @override
  String toString() {
    return (StringBuffer('Upload(')
          ..write('id: $id, ')
          ..write('kind: $kind, ')
          ..write('target: $target, ')
          ..write('folder: $folder, ')
          ..write('name: $name, ')
          ..write('mimeType: $mimeType, ')
          ..write('sha256: $sha256, ')
          ..write('sizeBytes: $sizeBytes, ')
          ..write('localName: $localName, ')
          ..write('details: $details, ')
          ..write('driveId: $driveId, ')
          ..write('sessionUri: $sessionUri, ')
          ..write('sentBytes: $sentBytes, ')
          ..write('state: $state, ')
          ..write('attempts: $attempts, ')
          ..write('nextAttemptAt: $nextAttemptAt, ')
          ..write('issue: $issue')
          ..write(')'))
        .toString();
  }

  @override
  int get hashCode => Object.hash(
    id,
    kind,
    target,
    folder,
    name,
    mimeType,
    sha256,
    sizeBytes,
    localName,
    details,
    driveId,
    sessionUri,
    sentBytes,
    state,
    attempts,
    nextAttemptAt,
    issue,
  );
  @override
  bool operator ==(Object other) =>
      identical(this, other) ||
      (other is Upload &&
          other.id == this.id &&
          other.kind == this.kind &&
          other.target == this.target &&
          other.folder == this.folder &&
          other.name == this.name &&
          other.mimeType == this.mimeType &&
          other.sha256 == this.sha256 &&
          other.sizeBytes == this.sizeBytes &&
          other.localName == this.localName &&
          other.details == this.details &&
          other.driveId == this.driveId &&
          other.sessionUri == this.sessionUri &&
          other.sentBytes == this.sentBytes &&
          other.state == this.state &&
          other.attempts == this.attempts &&
          other.nextAttemptAt == this.nextAttemptAt &&
          other.issue == this.issue);
}

class UploadsCompanion extends UpdateCompanion<Upload> {
  final Value<int> id;
  final Value<UploadKind> kind;
  final Value<String> target;
  final Value<String> folder;
  final Value<String> name;
  final Value<String> mimeType;
  final Value<String> sha256;
  final Value<int> sizeBytes;
  final Value<String> localName;
  final Value<String> details;
  final Value<String?> driveId;
  final Value<String?> sessionUri;
  final Value<int> sentBytes;
  final Value<UploadState> state;
  final Value<int> attempts;
  final Value<DateTime?> nextAttemptAt;
  final Value<UploadIssue?> issue;
  const UploadsCompanion({
    this.id = const Value.absent(),
    this.kind = const Value.absent(),
    this.target = const Value.absent(),
    this.folder = const Value.absent(),
    this.name = const Value.absent(),
    this.mimeType = const Value.absent(),
    this.sha256 = const Value.absent(),
    this.sizeBytes = const Value.absent(),
    this.localName = const Value.absent(),
    this.details = const Value.absent(),
    this.driveId = const Value.absent(),
    this.sessionUri = const Value.absent(),
    this.sentBytes = const Value.absent(),
    this.state = const Value.absent(),
    this.attempts = const Value.absent(),
    this.nextAttemptAt = const Value.absent(),
    this.issue = const Value.absent(),
  });
  UploadsCompanion.insert({
    this.id = const Value.absent(),
    required UploadKind kind,
    required String target,
    this.folder = const Value.absent(),
    this.name = const Value.absent(),
    this.mimeType = const Value.absent(),
    this.sha256 = const Value.absent(),
    this.sizeBytes = const Value.absent(),
    this.localName = const Value.absent(),
    this.details = const Value.absent(),
    this.driveId = const Value.absent(),
    this.sessionUri = const Value.absent(),
    this.sentBytes = const Value.absent(),
    this.state = const Value.absent(),
    this.attempts = const Value.absent(),
    this.nextAttemptAt = const Value.absent(),
    this.issue = const Value.absent(),
  }) : kind = Value(kind),
       target = Value(target);
  static Insertable<Upload> custom({
    Expression<int>? id,
    Expression<String>? kind,
    Expression<String>? target,
    Expression<String>? folder,
    Expression<String>? name,
    Expression<String>? mimeType,
    Expression<String>? sha256,
    Expression<int>? sizeBytes,
    Expression<String>? localName,
    Expression<String>? details,
    Expression<String>? driveId,
    Expression<String>? sessionUri,
    Expression<int>? sentBytes,
    Expression<String>? state,
    Expression<int>? attempts,
    Expression<DateTime>? nextAttemptAt,
    Expression<String>? issue,
  }) {
    return RawValuesInsertable({
      if (id != null) 'id': id,
      if (kind != null) 'kind': kind,
      if (target != null) 'target': target,
      if (folder != null) 'folder': folder,
      if (name != null) 'name': name,
      if (mimeType != null) 'mime_type': mimeType,
      if (sha256 != null) 'sha256': sha256,
      if (sizeBytes != null) 'size_bytes': sizeBytes,
      if (localName != null) 'local_name': localName,
      if (details != null) 'details': details,
      if (driveId != null) 'drive_id': driveId,
      if (sessionUri != null) 'session_uri': sessionUri,
      if (sentBytes != null) 'sent_bytes': sentBytes,
      if (state != null) 'state': state,
      if (attempts != null) 'attempts': attempts,
      if (nextAttemptAt != null) 'next_attempt_at': nextAttemptAt,
      if (issue != null) 'issue': issue,
    });
  }

  UploadsCompanion copyWith({
    Value<int>? id,
    Value<UploadKind>? kind,
    Value<String>? target,
    Value<String>? folder,
    Value<String>? name,
    Value<String>? mimeType,
    Value<String>? sha256,
    Value<int>? sizeBytes,
    Value<String>? localName,
    Value<String>? details,
    Value<String?>? driveId,
    Value<String?>? sessionUri,
    Value<int>? sentBytes,
    Value<UploadState>? state,
    Value<int>? attempts,
    Value<DateTime?>? nextAttemptAt,
    Value<UploadIssue?>? issue,
  }) {
    return UploadsCompanion(
      id: id ?? this.id,
      kind: kind ?? this.kind,
      target: target ?? this.target,
      folder: folder ?? this.folder,
      name: name ?? this.name,
      mimeType: mimeType ?? this.mimeType,
      sha256: sha256 ?? this.sha256,
      sizeBytes: sizeBytes ?? this.sizeBytes,
      localName: localName ?? this.localName,
      details: details ?? this.details,
      driveId: driveId ?? this.driveId,
      sessionUri: sessionUri ?? this.sessionUri,
      sentBytes: sentBytes ?? this.sentBytes,
      state: state ?? this.state,
      attempts: attempts ?? this.attempts,
      nextAttemptAt: nextAttemptAt ?? this.nextAttemptAt,
      issue: issue ?? this.issue,
    );
  }

  @override
  Map<String, Expression> toColumns(bool nullToAbsent) {
    final map = <String, Expression>{};
    if (id.present) {
      map['id'] = Variable<int>(id.value);
    }
    if (kind.present) {
      map['kind'] = Variable<String>($UploadsTable.$converterkind.toSql(kind.value));
    }
    if (target.present) {
      map['target'] = Variable<String>(target.value);
    }
    if (folder.present) {
      map['folder'] = Variable<String>(folder.value);
    }
    if (name.present) {
      map['name'] = Variable<String>(name.value);
    }
    if (mimeType.present) {
      map['mime_type'] = Variable<String>(mimeType.value);
    }
    if (sha256.present) {
      map['sha256'] = Variable<String>(sha256.value);
    }
    if (sizeBytes.present) {
      map['size_bytes'] = Variable<int>(sizeBytes.value);
    }
    if (localName.present) {
      map['local_name'] = Variable<String>(localName.value);
    }
    if (details.present) {
      map['details'] = Variable<String>(details.value);
    }
    if (driveId.present) {
      map['drive_id'] = Variable<String>(driveId.value);
    }
    if (sessionUri.present) {
      map['session_uri'] = Variable<String>(sessionUri.value);
    }
    if (sentBytes.present) {
      map['sent_bytes'] = Variable<int>(sentBytes.value);
    }
    if (state.present) {
      map['state'] = Variable<String>($UploadsTable.$converterstate.toSql(state.value));
    }
    if (attempts.present) {
      map['attempts'] = Variable<int>(attempts.value);
    }
    if (nextAttemptAt.present) {
      map['next_attempt_at'] = Variable<DateTime>(nextAttemptAt.value);
    }
    if (issue.present) {
      map['issue'] = Variable<String>($UploadsTable.$converterissuen.toSql(issue.value));
    }
    return map;
  }

  @override
  String toString() {
    return (StringBuffer('UploadsCompanion(')
          ..write('id: $id, ')
          ..write('kind: $kind, ')
          ..write('target: $target, ')
          ..write('folder: $folder, ')
          ..write('name: $name, ')
          ..write('mimeType: $mimeType, ')
          ..write('sha256: $sha256, ')
          ..write('sizeBytes: $sizeBytes, ')
          ..write('localName: $localName, ')
          ..write('details: $details, ')
          ..write('driveId: $driveId, ')
          ..write('sessionUri: $sessionUri, ')
          ..write('sentBytes: $sentBytes, ')
          ..write('state: $state, ')
          ..write('attempts: $attempts, ')
          ..write('nextAttemptAt: $nextAttemptAt, ')
          ..write('issue: $issue')
          ..write(')'))
        .toString();
  }
}

abstract class _$UploadDatabase extends GeneratedDatabase {
  _$UploadDatabase(QueryExecutor e) : super(e);
  $UploadDatabaseManager get managers => $UploadDatabaseManager(this);
  late final $UploadsTable uploads = $UploadsTable(this);
  @override
  Iterable<TableInfo<Table, Object?>> get allTables => allSchemaEntities.whereType<TableInfo<Table, Object?>>();
  @override
  List<DatabaseSchemaEntity> get allSchemaEntities => [uploads];
}

typedef $$UploadsTableCreateCompanionBuilder = UploadsCompanion Function({
  Value<int> id,
  required UploadKind kind,
  required String target,
  Value<String> folder,
  Value<String> name,
  Value<String> mimeType,
  Value<String> sha256,
  Value<int> sizeBytes,
  Value<String> localName,
  Value<String> details,
  Value<String?> driveId,
  Value<String?> sessionUri,
  Value<int> sentBytes,
  Value<UploadState> state,
  Value<int> attempts,
  Value<DateTime?> nextAttemptAt,
  Value<UploadIssue?> issue,
});
typedef $$UploadsTableUpdateCompanionBuilder = UploadsCompanion Function({
  Value<int> id,
  Value<UploadKind> kind,
  Value<String> target,
  Value<String> folder,
  Value<String> name,
  Value<String> mimeType,
  Value<String> sha256,
  Value<int> sizeBytes,
  Value<String> localName,
  Value<String> details,
  Value<String?> driveId,
  Value<String?> sessionUri,
  Value<int> sentBytes,
  Value<UploadState> state,
  Value<int> attempts,
  Value<DateTime?> nextAttemptAt,
  Value<UploadIssue?> issue,
});

class $$UploadsTableFilterComposer extends Composer<_$UploadDatabase, $UploadsTable> {
  $$UploadsTableFilterComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  ColumnFilters<int> get id => $composableBuilder(column: $table.id, builder: (column) => ColumnFilters(column));

  ColumnWithTypeConverterFilters<UploadKind, UploadKind, String> get kind =>
      $composableBuilder(column: $table.kind, builder: (column) => ColumnWithTypeConverterFilters(column));

  ColumnFilters<String> get target =>
      $composableBuilder(column: $table.target, builder: (column) => ColumnFilters(column));

  ColumnFilters<String> get folder =>
      $composableBuilder(column: $table.folder, builder: (column) => ColumnFilters(column));

  ColumnFilters<String> get name => $composableBuilder(column: $table.name, builder: (column) => ColumnFilters(column));

  ColumnFilters<String> get mimeType =>
      $composableBuilder(column: $table.mimeType, builder: (column) => ColumnFilters(column));

  ColumnFilters<String> get sha256 =>
      $composableBuilder(column: $table.sha256, builder: (column) => ColumnFilters(column));

  ColumnFilters<int> get sizeBytes =>
      $composableBuilder(column: $table.sizeBytes, builder: (column) => ColumnFilters(column));

  ColumnFilters<String> get localName =>
      $composableBuilder(column: $table.localName, builder: (column) => ColumnFilters(column));

  ColumnFilters<String> get details =>
      $composableBuilder(column: $table.details, builder: (column) => ColumnFilters(column));

  ColumnFilters<String> get driveId =>
      $composableBuilder(column: $table.driveId, builder: (column) => ColumnFilters(column));

  ColumnFilters<String> get sessionUri =>
      $composableBuilder(column: $table.sessionUri, builder: (column) => ColumnFilters(column));

  ColumnFilters<int> get sentBytes =>
      $composableBuilder(column: $table.sentBytes, builder: (column) => ColumnFilters(column));

  ColumnWithTypeConverterFilters<UploadState, UploadState, String> get state =>
      $composableBuilder(column: $table.state, builder: (column) => ColumnWithTypeConverterFilters(column));

  ColumnFilters<int> get attempts =>
      $composableBuilder(column: $table.attempts, builder: (column) => ColumnFilters(column));

  ColumnFilters<DateTime> get nextAttemptAt =>
      $composableBuilder(column: $table.nextAttemptAt, builder: (column) => ColumnFilters(column));

  ColumnWithTypeConverterFilters<UploadIssue?, UploadIssue, String> get issue =>
      $composableBuilder(column: $table.issue, builder: (column) => ColumnWithTypeConverterFilters(column));
}

class $$UploadsTableOrderingComposer extends Composer<_$UploadDatabase, $UploadsTable> {
  $$UploadsTableOrderingComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  ColumnOrderings<int> get id => $composableBuilder(column: $table.id, builder: (column) => ColumnOrderings(column));

  ColumnOrderings<String> get kind =>
      $composableBuilder(column: $table.kind, builder: (column) => ColumnOrderings(column));

  ColumnOrderings<String> get target =>
      $composableBuilder(column: $table.target, builder: (column) => ColumnOrderings(column));

  ColumnOrderings<String> get folder =>
      $composableBuilder(column: $table.folder, builder: (column) => ColumnOrderings(column));

  ColumnOrderings<String> get name =>
      $composableBuilder(column: $table.name, builder: (column) => ColumnOrderings(column));

  ColumnOrderings<String> get mimeType =>
      $composableBuilder(column: $table.mimeType, builder: (column) => ColumnOrderings(column));

  ColumnOrderings<String> get sha256 =>
      $composableBuilder(column: $table.sha256, builder: (column) => ColumnOrderings(column));

  ColumnOrderings<int> get sizeBytes =>
      $composableBuilder(column: $table.sizeBytes, builder: (column) => ColumnOrderings(column));

  ColumnOrderings<String> get localName =>
      $composableBuilder(column: $table.localName, builder: (column) => ColumnOrderings(column));

  ColumnOrderings<String> get details =>
      $composableBuilder(column: $table.details, builder: (column) => ColumnOrderings(column));

  ColumnOrderings<String> get driveId =>
      $composableBuilder(column: $table.driveId, builder: (column) => ColumnOrderings(column));

  ColumnOrderings<String> get sessionUri =>
      $composableBuilder(column: $table.sessionUri, builder: (column) => ColumnOrderings(column));

  ColumnOrderings<int> get sentBytes =>
      $composableBuilder(column: $table.sentBytes, builder: (column) => ColumnOrderings(column));

  ColumnOrderings<String> get state =>
      $composableBuilder(column: $table.state, builder: (column) => ColumnOrderings(column));

  ColumnOrderings<int> get attempts =>
      $composableBuilder(column: $table.attempts, builder: (column) => ColumnOrderings(column));

  ColumnOrderings<DateTime> get nextAttemptAt =>
      $composableBuilder(column: $table.nextAttemptAt, builder: (column) => ColumnOrderings(column));

  ColumnOrderings<String> get issue =>
      $composableBuilder(column: $table.issue, builder: (column) => ColumnOrderings(column));
}

class $$UploadsTableAnnotationComposer extends Composer<_$UploadDatabase, $UploadsTable> {
  $$UploadsTableAnnotationComposer({
    required super.$db,
    required super.$table,
    super.joinBuilder,
    super.$addJoinBuilderToRootComposer,
    super.$removeJoinBuilderFromRootComposer,
  });
  GeneratedColumn<int> get id => $composableBuilder(column: $table.id, builder: (column) => column);

  GeneratedColumnWithTypeConverter<UploadKind, String> get kind =>
      $composableBuilder(column: $table.kind, builder: (column) => column);

  GeneratedColumn<String> get target => $composableBuilder(column: $table.target, builder: (column) => column);

  GeneratedColumn<String> get folder => $composableBuilder(column: $table.folder, builder: (column) => column);

  GeneratedColumn<String> get name => $composableBuilder(column: $table.name, builder: (column) => column);

  GeneratedColumn<String> get mimeType => $composableBuilder(column: $table.mimeType, builder: (column) => column);

  GeneratedColumn<String> get sha256 => $composableBuilder(column: $table.sha256, builder: (column) => column);

  GeneratedColumn<int> get sizeBytes => $composableBuilder(column: $table.sizeBytes, builder: (column) => column);

  GeneratedColumn<String> get localName => $composableBuilder(column: $table.localName, builder: (column) => column);

  GeneratedColumn<String> get details => $composableBuilder(column: $table.details, builder: (column) => column);

  GeneratedColumn<String> get driveId => $composableBuilder(column: $table.driveId, builder: (column) => column);

  GeneratedColumn<String> get sessionUri => $composableBuilder(column: $table.sessionUri, builder: (column) => column);

  GeneratedColumn<int> get sentBytes => $composableBuilder(column: $table.sentBytes, builder: (column) => column);

  GeneratedColumnWithTypeConverter<UploadState, String> get state =>
      $composableBuilder(column: $table.state, builder: (column) => column);

  GeneratedColumn<int> get attempts => $composableBuilder(column: $table.attempts, builder: (column) => column);

  GeneratedColumn<DateTime> get nextAttemptAt =>
      $composableBuilder(column: $table.nextAttemptAt, builder: (column) => column);

  GeneratedColumnWithTypeConverter<UploadIssue?, String> get issue =>
      $composableBuilder(column: $table.issue, builder: (column) => column);
}

class $$UploadsTableTableManager
    extends
        RootTableManager<
          _$UploadDatabase,
          $UploadsTable,
          Upload,
          $$UploadsTableFilterComposer,
          $$UploadsTableOrderingComposer,
          $$UploadsTableAnnotationComposer,
          $$UploadsTableCreateCompanionBuilder,
          $$UploadsTableUpdateCompanionBuilder,
          (Upload, BaseReferences<_$UploadDatabase, $UploadsTable, Upload>),
          Upload,
          PrefetchHooks Function()
        > {
  $$UploadsTableTableManager(_$UploadDatabase db, $UploadsTable table)
    : super(
        TableManagerState(
          db: db,
          table: table,
          createFilteringComposer: () => $$UploadsTableFilterComposer($db: db, $table: table),
          createOrderingComposer: () => $$UploadsTableOrderingComposer($db: db, $table: table),
          createComputedFieldComposer: () => $$UploadsTableAnnotationComposer($db: db, $table: table),
          updateCompanionCallback:
              ({
                Value<int> id = const Value.absent(),
                Value<UploadKind> kind = const Value.absent(),
                Value<String> target = const Value.absent(),
                Value<String> folder = const Value.absent(),
                Value<String> name = const Value.absent(),
                Value<String> mimeType = const Value.absent(),
                Value<String> sha256 = const Value.absent(),
                Value<int> sizeBytes = const Value.absent(),
                Value<String> localName = const Value.absent(),
                Value<String> details = const Value.absent(),
                Value<String?> driveId = const Value.absent(),
                Value<String?> sessionUri = const Value.absent(),
                Value<int> sentBytes = const Value.absent(),
                Value<UploadState> state = const Value.absent(),
                Value<int> attempts = const Value.absent(),
                Value<DateTime?> nextAttemptAt = const Value.absent(),
                Value<UploadIssue?> issue = const Value.absent(),
              }) => UploadsCompanion(
                id: id,
                kind: kind,
                target: target,
                folder: folder,
                name: name,
                mimeType: mimeType,
                sha256: sha256,
                sizeBytes: sizeBytes,
                localName: localName,
                details: details,
                driveId: driveId,
                sessionUri: sessionUri,
                sentBytes: sentBytes,
                state: state,
                attempts: attempts,
                nextAttemptAt: nextAttemptAt,
                issue: issue,
              ),
          createCompanionCallback:
              ({
                Value<int> id = const Value.absent(),
                required UploadKind kind,
                required String target,
                Value<String> folder = const Value.absent(),
                Value<String> name = const Value.absent(),
                Value<String> mimeType = const Value.absent(),
                Value<String> sha256 = const Value.absent(),
                Value<int> sizeBytes = const Value.absent(),
                Value<String> localName = const Value.absent(),
                Value<String> details = const Value.absent(),
                Value<String?> driveId = const Value.absent(),
                Value<String?> sessionUri = const Value.absent(),
                Value<int> sentBytes = const Value.absent(),
                Value<UploadState> state = const Value.absent(),
                Value<int> attempts = const Value.absent(),
                Value<DateTime?> nextAttemptAt = const Value.absent(),
                Value<UploadIssue?> issue = const Value.absent(),
              }) => UploadsCompanion.insert(
                id: id,
                kind: kind,
                target: target,
                folder: folder,
                name: name,
                mimeType: mimeType,
                sha256: sha256,
                sizeBytes: sizeBytes,
                localName: localName,
                details: details,
                driveId: driveId,
                sessionUri: sessionUri,
                sentBytes: sentBytes,
                state: state,
                attempts: attempts,
                nextAttemptAt: nextAttemptAt,
                issue: issue,
              ),
          withReferenceMapper: (p0) => p0
              .map(
                (e) => (
                  e.readTable<$UploadsTable, Upload>(table),
                  BaseReferences<_$UploadDatabase, $UploadsTable, Upload>(db, table, e),
                ),
              )
              .toList(),
          prefetchHooksCallback: null,
        ),
      );
}

typedef $$UploadsTableProcessedTableManager =
    ProcessedTableManager<
      _$UploadDatabase,
      $UploadsTable,
      Upload,
      $$UploadsTableFilterComposer,
      $$UploadsTableOrderingComposer,
      $$UploadsTableAnnotationComposer,
      $$UploadsTableCreateCompanionBuilder,
      $$UploadsTableUpdateCompanionBuilder,
      (Upload, BaseReferences<_$UploadDatabase, $UploadsTable, Upload>),
      Upload,
      PrefetchHooks Function()
    >;

class $UploadDatabaseManager {
  final _$UploadDatabase _db;
  $UploadDatabaseManager(this._db);
  $$UploadsTableTableManager get uploads => $$UploadsTableTableManager(_db, _db.uploads);
}
