/// Shared contracts of the castros-labs apps (ADR-0011).
///
/// The models in `src/generated` come from `castros-hub/contracts/*.schema.json`.
/// Never edit them: change the schema and run `npm run contracts:gen` in castros-hub.
library;

export 'src/generated/contracts.g.dart';
export 'src/money/money.dart';
export 'src/money/micros.dart';
export 'src/runtime/json.dart' show ContractViolation, Nullable;
export 'src/time/lisbon_date.dart';
export 'src/time/year_month.dart';
