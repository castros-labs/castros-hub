# ADR-0013 — Contract code generation with an in-repo generator

- Status: Accepted
- Date: 2026-12-21

## Context

[RNF-25](../01-requirements/non-functional-requirements.md) makes the JSON Schemas in [`contracts/`](../../contracts/README.md) the single source of truth: the Hub's TypeScript + Zod and the Dart models of `castros_contracts` ([ADR-0011](0011-shared-dart-packages.md)) are generated, and CI fails if the committed code differs. The castros-finance architecture left the tool open ("`quicktype` or `json_schema` → `freezed`/`json_serializable`, decided in R0").

The contracts have needs that generic generators handle badly:

- **Canonical key order is part of the protocol.** The CT1 QR payload and the catalog checksum are computed on canonical JSON, whose key order is the order of `properties`.
- **Draft 2020-12 features**: tuples (`prefixItems` + `items: false`), `if/then` rules inside `allOf`, `anyOf` of patterns, `type: ["number", "null"]`, `uniqueItems`, maps with union values.
- **Untrusted input.** The QR payload comes from a device the owner does not control, so the Dart model must validate the whole schema, not just map types.
- **No extra dependencies in Castro's Test**, whose plugins are reviewed one by one.

## Decision

- A small generator in **`contracts/codegen/`** (TypeScript, run directly by Node 26 with type stripping). It reads the schemas once into an intermediate representation and has two emitters:
  - **Zod 4** for the Hub, in `src/contracts/` (`XSchema` + `type X = z.infer<…>`).
  - **Plain Dart** for `packages/castros_contracts/lib/src/generated/`: immutable classes with a validating `fromJson`, `toJson` in schema order, `copyWith`, `==`, `hashCode`, `toString`. No `build_runner`, no runtime dependency.
- The generator supports a **closed subset** of JSON Schema and fails on any other keyword, so a schema is never generated half-way silently. The subset is listed in [`contracts/README.md`](../../contracts/README.md#code-generation).
- Readable names come from annotations that validators ignore: `x-name` (field name), `x-type-name` (class name) and `x-enum-names` (enum value names).
- Commands: `npm run contracts:gen` writes both outputs (Dart through `dart format`); `npm run contracts:check` fails if any generated file differs, is missing or is extra. The `contracts` job of `ci.yml` runs it with the validator, `tsc` and `dart analyze`.

## Consequences

Positive:

- Dart and TypeScript share one model of the schemas: same names, same rules, same key order.
- The Dart `fromJson` enforces every rule of the schema, `if/then` included, before a payload reaches the app.
- No code generation step in the apps; they consume committed code.

Negative:

- About a thousand lines of generator to maintain. A new schema feature means extending the generator first.
- `dart format` must be available where the code is generated (the Flutter SDK provides it).
- Exact semantics had to be fixed by hand: code-point string lengths, unanchored patterns, integral numbers without `.0`, and `Nullable<T>?` for optional properties that may be JSON `null`.

## Alternatives considered

- **quicktype** for both languages. Types only (no full validation), weak on tuples and `if/then`, no control over key order. Rejected.
- **json-schema-to-zod + freezed/json_serializable.** Two generators with different naming and semantics, a two-stage Dart build (`build_runner`), and validation still missing on the Dart side. Rejected.
- **Runtime JSON Schema validation in Dart** (a validator package plus hand-written models). Hand-written models drift, which is what RNF-25 forbids. Rejected.
