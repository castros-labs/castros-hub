import 'dart:async';

import 'package:castros_contracts/castros_contracts.dart' show ContractViolation;
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';

import 'cached_collection.dart';
import 'doc.dart';
import 'firestore_json.dart';

/// The change or the question needs the server, and there is no connection.
final class NeedsConnection implements Exception {
  const NeedsConnection();
}

/// What the repositories of an app share: its anchor document (`finance/main`, `tech/main`),
/// contract-checked reads, deletes that reach the other devices and the audit trail.
class DomainStore {
  DomainStore(this.domain, {required this.marks});

  static const serverTimeout = Duration(seconds: 10);

  /// `finance` or `tech`: root collection, and the app of the audit entries.
  final String domain;
  final SyncMarks marks;

  final _writeErrors = StreamController<String>.broadcast();

  // Never cached: signing out terminates the instance and the next session gets a new one.
  FirebaseFirestore get db => FirebaseFirestore.instance;
  DocumentReference<Map<String, dynamic>> get main => db.collection(domain).doc('main');
  CollectionReference<Map<String, dynamic>> collection(String name) => main.collection(name);

  /// Owner settings shared with the Hub.
  DocumentReference<Map<String, dynamic>> get systemSettings => db.collection('system').doc('settings');

  /// Error codes of writes refused by the server.
  Stream<String> get writeErrors => _writeErrors.stream;

  @protected
  void addWriteError(String code) {
    if (!_writeErrors.isClosed) _writeErrors.add(code);
  }

  @mustCallSuper
  void dispose() => unawaited(_writeErrors.close());

  Stream<DocList<T>> watch<T>(
    Query<Map<String, dynamic>> query,
    T Function(Object? json) decode,
    int Function(Doc<T> a, Doc<T> b) compare,
  ) => query.snapshots(includeMetadataChanges: true).map((snapshot) => _decode(snapshot, decode, compare));

  /// A whole reference collection. It comes from the copy on the phone, and only the changes are
  /// read from the server: opening the app does not cost more as the collection grows (RF-HUB-42).
  Stream<DocList<T>> watchCached<T>(
    CollectionReference<Map<String, dynamic>> collection,
    T Function(Object? json) decode,
    int Function(Doc<T> a, Doc<T> b) compare,
  ) => CachedCollection(
    collection,
    main: main,
    marks: marks,
  ).snapshots.map((snapshot) => _decode(snapshot, decode, compare));

  DocList<T> _decode<T>(
    QuerySnapshot<Map<String, dynamic>> snapshot,
    T Function(Object? json) decode,
    int Function(Doc<T> a, Doc<T> b) compare,
  ) {
    final docs = [for (final doc in snapshot.docs) ?read(doc, decode)];
    return DocList(docs..sort(compare), invalid: snapshot.docs.length - docs.length);
  }

  /// Null when the document does not exist or breaks its contract.
  Doc<T>? read<T>(DocumentSnapshot<Map<String, dynamic>> doc, T Function(Object? json) decode) {
    final data = doc.data();
    if (data == null) return null;
    try {
      return Doc(
        doc.id,
        decode(toContractJson(data)),
        pending: doc.metadata.hasPendingWrites,
        createdAt: switch (data['createdAt']) {
          final Timestamp t => t.toDate(),
          _ => null,
        },
      );
    } on ContractViolation catch (violation) {
      // The field only: values are personal data.
      debugPrint('$domain: invalid document in ${doc.reference.parent.id} at ${violation.path}');
      return null;
    }
  }

  /// What only the server knows for sure. Offline it is refused with [NeedsConnection].
  Future<QuerySnapshot<Map<String, dynamic>>> fromServer(Query<Map<String, dynamic>> query) async {
    try {
      return await query.get(const GetOptions(source: Source.server)).timeout(serverTimeout);
    } on TimeoutException {
      throw const NeedsConnection();
    } on FirebaseException catch (error) {
      if (error.code == 'unavailable') throw const NeedsConnection();
      rethrow;
    }
  }

  /// True when one of the [queries] finds something.
  Future<bool> anyOnServer(List<Query<Map<String, dynamic>>> queries) async {
    final results = await Future.wait([for (final query in queries) fromServer(query.limit(1))]);
    return results.any((snapshot) => snapshot.docs.isNotEmpty);
  }

  /// A change that depends on what the server has at this moment, all or nothing. Offline, or when
  /// the answer is lost, it is refused with [NeedsConnection]: [change] has to notice on the next
  /// try that it was already made.
  ///
  /// The SDK sends it again when the answer is lost, and the server refuses the copy: that is one
  /// more try, which finds it made. A change refused for good fails there too.
  Future<T> onServer<T>(Future<T> Function(Transaction transaction) change) async {
    try {
      return await _onServer(change);
    } on FirebaseException {
      return _onServer(change);
    }
  }

  Future<T> _onServer<T>(Future<T> Function(Transaction transaction) change) async {
    var isLate = false;
    try {
      return await db
          .runTransaction((transaction) async {
            final result = await change(transaction);
            // The owner was already told that nothing changed.
            if (isLate) throw const NeedsConnection();
            return result;
          }, timeout: serverTimeout)
          // The limit of the plugin does not end a read that waits for a connection.
          .timeout(
            serverTimeout,
            onTimeout: () {
              isLate = true;
              throw const NeedsConnection();
            },
          );
    } on FirebaseException catch (error) {
      if (const {'unavailable', 'deadline-exceeded'}.contains(error.code)) throw const NeedsConnection();
      rethrow;
    }
  }

  /// Deletes documents of reference collections and tells the other devices, which only ask for
  /// changes and would never notice.
  void deleteForGood(WriteBatch batch, Iterable<DocumentReference<Map<String, dynamic>>> documents) {
    documents.forEach(batch.delete);
    batch.set(main, {
      'schemaVersion': 1,
      'lastDeletionAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
    }, SetOptions(merge: true));
  }

  /// Append-only entry (RF-HUB-38). No names or amounts in the summary.
  void audit(
    WriteBatch batch,
    DocumentReference<Map<String, dynamic>> target,
    String summary, {
    String action = 'delete',
  }) => batch.set(newAuditEntry, auditEntry(target, summary, action: action));

  /// For a transaction, which writes them itself.
  DocumentReference<Map<String, dynamic>> get newAuditEntry =>
      db.collection('audit').doc('main').collection('entries').doc();
  Map<String, Object?> auditEntry(
    DocumentReference<Map<String, dynamic>> target,
    String summary, {
    String action = 'delete',
  }) => {
    'at': FieldValue.serverTimestamp(),
    'app': domain,
    'action': action,
    'targetPath': target.path,
    'summary': summary,
    'schemaVersion': 1,
  };
}
