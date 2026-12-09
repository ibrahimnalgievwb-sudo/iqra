# TESTING.md — Iqra

> Правило ведения: протокол тестирования ведётся накопительно — старые этапы сохраняются, новые отчёты добавляются ниже.

## Testing Protocol
- **Fast Unit Tests**: Node built-in test runner (`node:test`, `node:assert/strict`) executed via `npx --yes tsx --test tests/*.test.ts`. Covers 60 test suites for Tajweed rendering, smart reminders, storage migration, import validation, and regression safeguards.
- **Build Verification**: `compile_applet` and `lint_applet` (`tsc --noEmit`).

## Verification History

### v494 (2026-12-04) — ТЗ-1 v1.1 Checks
- **Automated Unit & Security Suites (`npm test`)**: Executed via `tsx --test tests/*.test.ts` (all 4 suites passing, including `tests/upgrade.test.ts` 65/65 and `tests/master_tz.test.ts` 9/9): Tajweed parser, smart reminders, schema v2 ordered migrations, rolling backup cap (max 3), non-destructive corrupted backup preservation, IndexedDB mirror fallback, snapshot envelope/flat compatibility, adaptive viewport geometry modes (`edge|system|double`), `PRECACHE_STATIC` vs `index.html` parity, SW `version.json` bypass, Umami `appVersion` + `launchMode` telemetry & PII blocking, OG card + deep-link sharing, honest widgets copy, FSEM legal filter, and security hardening.
- **Version & Precache Integrity (`npm run verify:version`)**: `node scripts/sync-build-version.mjs --check` verified `version.json` (`v494`, `a7459fc8fdc2`), `SW_VERSION` (`iqra-v494`), `BUILD_HASH`, `DATA_SCHEMA_VERSION` (`2`), `PRECACHE_STATIC` file existence (54 entries), and 100% inclusion of local CSS/JS references from `index.html`.
- **Build & Type Verification**: `npm run lint` (`tsc --noEmit`) and `npm run build` (`vite build`) passed cleanly.
- **Headless Chromium Verification (`playwright-cli`)**: Verified desktop (1280×800) & mobile (390×844) layouts across Light/Dark/Mono themes, `#read-mode`, deep hash links (`#/quran/q2`, `#/path`), Share & Widgets modals, corrupted `iqra_data` preservation + IndexedDB mirror recovery modal, and zero console/network errors.
- **Не проверено на реальном устройстве**: Physical iPhone iOS standalone top-blur & geometry (`edge`/`system`/`double`), iPhone home-screen shortcut icon installation/re-installation, Android Chrome/Samsung Internet WebAPK shortcuts & back navigation, iPad, Desktop PWA window, and physical messenger OG link preview scraping (`e-iqra.ru`).

### v495 (2026-12-04) — ТЗ-2 Fast Wins & Privacy/Accessibility Hardening
- **Automated Unit & Security Suites (`npm test`)**: All tests passing cleanly (65/65 in `tests/upgrade.test.ts`), covering Cloud Vault consent gate & clear/unlink, WCAG contrast variables in Light/Dark/Mono themes, precached offline fonts, CSP hygiene, developer debug gating, deep-path hash routing, and Arabic text RTL directionality.
- **Build & Precache Verification (`scripts/sync-build-version.mjs --check`)**: Verified `version.json` (`iqra-v495`, `f651bc60e320`), `SW_VERSION` (`iqra-v495`), schema v2, and 63 precached static files.
- **Compilation & Static Checks**: `npm run lint` (`tsc --noEmit`), `compile_applet`, and `vite build` completed with 0 errors.

### v498 (2026-12-07) — TZ_MASTER v1.0 (Verbatim `quran-online.ru` Ibn Kathir, Two-Tab UI, Governance Gates & Security)
- **Governance & Data Integrity Gates**:
  - `python3 tools/name_guard.py`: PASS (`0` forbidden translator surnames across codebase and docs).
  - `python3 tools/fsem/fsem_check.py`: PASS (`0` FSEM № 5160 / № 5161 / № 5162 leaks across `tafsirs.json`, `tafsirs_fatiha.json`, `data/tafsir/`, `js/`, `index.html`, `privacy.html`; Surahs 3–8 strictly `placeholder`).
  - `python3 tools/fsem/overlap_check.py --self-test`: PASS (5-gram Jaccard & Containment detector verified).
  - `python3 tools/check_data_sources.py`: PASS (`tools/sources_policy.json` schema v1 `default_policy: deny`, `data/religious_manifest.json` SHA-256 & byte-length parity, `data/tafsir/manifest.json` RU+AR integrity).
  - `python3 tools/validate_graph.py`: PASS (`248` edges, `12` themes, `1` scholar, `mood:*` nodes validated against `data/knowledge-base.json`, weights `(0, 1]`, zero duplicate triples).
- **Automated Unit & Regression Suites (`npm test`)**:
  - `verify_tafsir_pipeline.mjs` + `tests/*.test.ts`: **60/60 PASS** (включая `tests/master_tz.test.ts` — дословная сверка `quran-online.ru`, `placeholder` на сурах 3–8 и `20:68`, вкладки `Ибн Касир (Русский)` / `Ибн Касир (Арабский)`, `openTextErrorReport`, `copyTextErrorReport`, `openSourcesTransparencyModal`, белый список `js/actions.js`, названия тем `Как в системе` / `Чёрно-белая`, `.cloud-vault-warning`, `/.well-known/security.txt`, `tools/sources_policy.json`).
- **Build, Version Sync & Static Analysis**:
  - `npm run verify:version`: PASS (`iqra-v498`, `4b232c84c996`, `schemaVersion: 2`, `63` precached shell entries).
  - `npm run lint` (`tsc --noEmit`), `npm run build` (`vite build`), `compile_applet`, `lint_applet`: PASS (0 errors).
- **Headless Chromium E2E Verification (`playwright-cli`)**:
  - Verified Desktop (`1440×900`) & Mobile (`390×844`): onboarding theme labels (`Как в системе`, `Чёрно-белая`), Ayat al-Kursi `2:255` two-tab RU/AR switch with `<bdi>` isolation, `overflowY: visible` and `maxHeight: none` (zero nested scrollbar), `0` horizontal overflow on desktop and mobile, `openTextErrorReport` (`к аяту 2:255`), Surah 7 honest `В подготовке` placeholder, Settings `.cloud-vault-warning` (`Файловая копия надёжнее`), and `openSourcesTransparencyModal` (`0` console errors, `0` page errors).
- **Не проверено на реальном устройстве**: физический iPhone (iOS Safari standalone — статус-бар, верхнее размытие, установка ярлыка), Android (Chrome / Samsung Internet), iPad, Desktop PWA (установленное окно).

### v499 (2026-12-07) — Restoration of Path Ecosystem Connections & Scholar Linkification in Tafsir
- **Automated Unit & Regression Suites (`npm test`)**: 60/60 tests passing, covering Tafsir verbatim parity, 2-tab UI, Smart Book ecosystem connections (`renderAyahEcosystemDetails`), and scholar name linkification (`linkifyScholars`) in Tafsir.
- **Static & Build Checks**: `npm run lint` (`tsc --noEmit`), `compile_applet`, `lint_applet`, and `npm run build` (`vite build`, version `iqra-v499`, hash `e5dc2e9cf327`) completed with 0 errors.
- **Не проверено на реальном устройстве**: физический iPhone (iOS Safari standalone), Android, iPad, Desktop PWA window.

### v500 (2026-12-08) — ТЗ-5 & ТЗ-6 (Tafsir Citations, Per-Tab NavStack, Bottom Sheet & Design Tokens)
- **Automated Unit & Regression Suites (`npm test`)**: 66/66 subtests passing, covering `IqraTafsirRefs` parsing and negative lookalike rejection, Law #0 hash parity with untouched source texts, `IqraNavStack` per-tab isolation (R4), 30-entry FIFO cap, 24h TTL expiry, exact DOM position restoration (R2), and H-1..H-11 Smart Book ecosystem connections.
- **Strict Design System Audit (`scripts/css-audit.mjs --strict`)**: PASS with 0 errors (zero raw hex outside `tokens.css`, all font-sizes >= 12px, zero z-index > 70).
- **Governance & Data Integrity Gates**: All 5 Python gates (`tools/name_guard.py`, `tools/fsem/fsem_check.py`, `tools/fsem/overlap_check.py --self-test`, `tools/check_data_sources.py`, `tools/validate_graph.py`) passed cleanly.
- **Static & Build Checks**: `compile_applet`, `lint_applet` (`tsc --noEmit`), and production build completed with 0 errors.
- **Headless Chromium Verification (`playwright-cli`)**: Verified running app on port 3000, 0 console errors, clean layout and structure.
- **Не проверено на реальном устройстве**: физический iPhone, Android, iPad, Desktop PWA window.
