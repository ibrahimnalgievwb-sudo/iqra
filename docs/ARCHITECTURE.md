# ARCHITECTURE.md — Iqra

## 1. Runtime Architecture (PWA SPA)
- **Zero-dependency Vanilla ES6+ SPA** (`index.html`, `js/app.js`, `js/core/`, `js/components/`, `css/`) с обязательной сборкой проверки типов (`tsc --noEmit`), Vite-упаковкой (`npm run build`) и безфреймворковой загрузкой в `sw.js`.
- **Core Modules (`js/core/`)**:
  - `js/core/platform.js`: определение платформы и режима (`isIos`, `isStandalone`), runtime-движок геометрии окна просмотра (`data-geometry="edge|system|double"`), единый владелец `--safe-top` и подавление верхнего системного размытия WebKit (`.ios-status-bar-guard`, `.ios-blur-suppressor`).
  - `js/core/idb-mirror.js` и `js/core/storage-snapshot.js`: зеркало IndexedDB (`IqraIdbMirror`), запрос `navigator.storage.persist()` и версионированные снимки состояния (`DATA_SCHEMA_VERSION = 2`).
- **Offline-First Persistence (`js/storage.js`)**:
  - Идемпотентные ordered-миграции (`runOrderedMigrations()`), не более 3 скользящих бэкапов (`iqra_backup_vN_<ts>`), неразрушающий карантин повреждённого JSON (`iqra_corrupted_backup`) до попытки восстановления из IndexedDB, строгая валидация импорта (`validateImport`, `sanitizeSettings`).
- **Modular UI Components (`js/components/`)**:
  - `tafsir.js`: автономный движок тафсира с ленивой загрузкой шардов по сурам (`data/tafsir/<lang>/ibn_kathir/sNNN.json` с fallback на `data/tafsirs.json` и `data/tafsirs_fatiha.json`). Отображает строго две вкладки: **«Ибн Касир (Русский)»** (дословный текст `quran-online.ru`, суры 3–8 в `placeholder`) и **«Ибн Касир (Арабский)»** (классический арабский текст Ибн Касира с изоляцией `<bdi dir="rtl" lang="ar">`). Текст прокручивается вместе со страницей без вложенного скролла, без автоподсветки слов, без декоративных бейджей и без внеисточниковых вставок.
  - `share.js`: карточка «Поделиться», канонические хеш-ссылки (`#/home`, `#/quran/<id>`, `#/path/...`), модальные окна `openSourcesTransparencyModal()` («Источники и проверки») и `openTextErrorReport()` / `copyTextErrorReport()` («Сообщить об ошибке» с автоподстановкой текущей суры и аята).
  - `actions.js`: централизованный безопасный диспетчер кликов по `data-click` / `data-input` (исключающий inline-обработчики и неизвестные вызовы).
  - `settings.js`, `quran.js`, `audio.js`, `path.js`, `library.js`, `tasbih.js`, `prayer.js`, `widgets.js`: функциональные экраны с поддержкой 4 тем оформления (`light`, `dark`, `mono` — **«Чёрно-белая»**, `auto` — **«Как в системе»**).
- **Semantic Knowledge Graph (`js/graph-engine.js`, `data/graph/`)**:
  - Граф 12 тем, 248 связей, узлов `mood:*` и карточки учёного (`ibn_kathir`), валидируемый статически (`tools/validate_graph.py`) по существованию узлов, весам `(0, 1]`, уникальности триплетов и наличию `evidence_source`.
- **Service Worker (`sw.js`) & Build Sync (`scripts/sync-build-version.mjs`)**:
  - Двухуровневое кэширование (`CACHE_STATIC` для 63 файлов оболочки и шрифтов; `CACHE_DATA` для ленивых данных; `version.json` с `cache: 'no-store'`), детерминированный `BUILD_HASH` и безопасная перезагрузка после `saveNow()`.

## 2. Governance, Verification & Dual-Repo Separation
- **Separation (`Law #3`)**: Публичный runtime-репозиторий (`iqra`) содержит только код и данные приложения; документация, ТЗ и инструменты контроля (`docs/`, `tools/`, `.github/workflows/`) ведутся в `iqra-tools`.
- **Automated Verification Pipeline (`.github/workflows/check.yml`)**:
  1. `python3 tools/name_guard.py` — запрет неразрешённых имён переводчиков (SHA-256 по нормализованным строкам).
  2. `python3 tools/fsem/fsem_check.py` — контроль списка Минюста РФ (№ 5160, № 5161, № 5162) и строгого `placeholder` для сур 3–8.
  3. `python3 tools/fsem/overlap_check.py --self-test` — 5-граммный детектор перекрытия текстов (Jaccard & Containment).
  4. `python3 tools/check_data_sources.py` — сверка с `tools/sources_policy.json` (`default_policy: deny`), `data/religious_manifest.json` и структурой `data/tafsir/manifest.json`.
  5. `python3 tools/validate_graph.py` — проверка целостности семантического графа.
  6. `npm test`, `npm run verify:version`, `npm run lint`, `npm run build`.
