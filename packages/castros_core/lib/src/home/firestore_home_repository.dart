import 'package:castros_contracts/castros_contracts.dart';
import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/foundation.dart';

import '../store/domain_store.dart';
import 'home_repository.dart';

class FirestoreHomeRepository implements HomeRepository {
  /// [commit] is the one of the store of the app.
  const FirestoreHomeRepository(this._store, {required this.commit});

  final DomainStore _store;
  final void Function(void Function(WriteBatch batch) fill) commit;

  @override
  Stream<HomeSettings> watch() => _store.systemSettings
      .snapshots(includeMetadataChanges: true)
      .map((snapshot) => (layout: _layout(snapshot.data()), fromServer: !snapshot.metadata.isFromCache));

  @override
  void saveLayout(DashboardLayout layout) => commit(
    (batch) => batch.set(_store.systemSettings, {
      'dashboards': {_store.domain: DashboardLayout.fromJson(layout.toJson()).toJson()},
      'updatedAt': FieldValue.serverTimestamp(),
    }, SetOptions(merge: true)),
  );

  /// Null, so the first order, when there is none or it breaks its contract.
  DashboardLayout? _layout(Map<String, dynamic>? data) {
    final stored = switch (data?['dashboards']) {
      final Map<Object?, Object?> dashboards => dashboards[_store.domain],
      _ => null,
    };
    if (stored is! Map) return null;
    try {
      return DashboardLayout.fromJson({for (final MapEntry(:key, :value) in stored.entries) '$key': value});
    } on ContractViolation catch (violation) {
      debugPrint('${_store.domain}: invalid dashboard at ${violation.path}');
      return null;
    }
  }
}
