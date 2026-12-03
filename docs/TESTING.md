# TESTING.md — Iqra

## Testing Protocol
- **Fast Unit Tests**: Node built-in test runner (`node:test`, `node:assert/strict`) executed via `npx --yes tsx --test tests/*.test.ts`. Covers 60 test suites for Tajweed rendering, smart reminders, storage migration, import validation, and regression safeguards.
- **Build Verification**: `compile_applet` and `lint_applet` (`tsc --noEmit`).
