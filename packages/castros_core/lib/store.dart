/// Firestore side of the apps, for their `data/**` and composition root.
library;

export 'src/home/firestore_home_repository.dart';
export 'src/store/cached_collection.dart' show SyncMarks;
export 'src/store/doc.dart';
export 'src/store/domain_store.dart';
export 'src/store/firestore_json.dart' show changes, forCreate, toContractJson;
export 'src/store/sync_marks.dart';
