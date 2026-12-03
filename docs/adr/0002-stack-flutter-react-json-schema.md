# ADR-0002 — Flutter for mobile, React/Vite/TypeScript for the Hub, JSON Schema contracts

- Status: Accepted
- Date: 2026-11-25

## Context

There are three mobile apps (Android now, iOS later) and one web backoffice with dense dashboards and tables. Castro's Test needs low-level hardware access: sensors, NFC, camera, audio routing, battery, buttons. The owner works alone, so the stack must stay maintainable. The repos are a public portfolio.

## Decision

- **Flutter (Dart)** for castros-finance, Castro's Tech and Castro's Test. Shared base: Riverpod, go_router, Drift, FlutterFire. Platform channels where plugins fall short (e.g. `BatteryManager` cycle count).
- **React + Vite + TypeScript** for the Hub and `/check`: TanStack Router + Query, Tailwind + shadcn/ui, Recharts, react-hook-form + Zod, `@react-pdf/renderer`.
- **JSON Schema (draft 2020-12)** in `castros-hub/contracts/` as the single source of truth. Dart and TS types are generated from it, and CI fails on drift.
- **Shared test vectors** (`contracts/test-vectors/`) for the business rules implemented in both languages: categorisation, credit-card accounting month, Round Up, WO totals, QR codec.

## Consequences

**Positive**

- Native-grade hardware access and performance on Android; one codebase ready for iOS.
- Better ergonomics for analytical web UIs than Flutter Web.
- Shows command of two stacks (portfolio).

**Negative**

- Some rules exist twice (Dart and TS). Mitigated by test vectors that both suites must pass.
- Two PDF renderers must stay visually aligned (snapshot tests over the shared document model).
- A larger learning surface for a single developer.

## Alternatives considered

| Alternative | Why not |
|---|---|
| Flutter everywhere (incl. Flutter Web Hub) | Weaker for dense dashboards/tables, larger web bundles, worse accessibility |
| React Native / Expo + React | Low-level hardware tests in Castro's Test would need more native bridging |
| Kotlin native | Android-only; no path to iOS |
| Hand-written duplicated models | Drift between Dart and TS is likely; contracts prevent it |
