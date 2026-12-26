/// Shared contracts of the castros-labs apps (ADR-0011).
///
/// The models in `src/generated` come from `castros-hub/contracts/*.schema.json`.
/// Never edit them: change the schema and run `npm run contracts:gen` in castros-hub.
library;

export 'src/ct1/canonical_json.dart' show canonicalJson;
export 'src/ct1/ct1.dart';
export 'src/generated/contracts.g.dart';
export 'src/money/money.dart';
export 'src/money/micros.dart';
export 'src/pairing/ctp1.dart';
export 'src/runtime/json.dart' show ContractViolation, Nullable;
export 'src/text/normalize.dart';
export 'src/text/phone.dart';
export 'src/time/lisbon_date.dart';
export 'src/time/year_month.dart';
