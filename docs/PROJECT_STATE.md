# PROJECT_STATE.md — Iqra | Читай

- **Current Version**: v500 (`swVersion: iqra-v499`, `buildHash: c6e7abfff966`, `schemaVersion: 2`)
- **Runtime Stack**: Vanilla ES6+, CSS3, HTML5, Service Worker (`PRECACHE_STATIC`: 63 файла), PWA, IndexedDB shadow mirror (`IqraIdbMirror`), Vite + TypeScript build/test check
- **Core Features Active**:
  - Полный текст Священного Корана (114 сур, усманийская графика + движок таджвида Hafs V4, предкэшированные шрифты `UthmanicHafs` / `Noto Naskh` / `Inter`) + смысловой перевод (помечен `pending_owner` в `tools/sources_policy.json` до подтверждения владельца)
  - **Тафсир Ибн Касира — Редакция 4.0 (`TZ_MASTER §4`)**:
    - Дословный русский текст с открытой публикации `https://quran-online.ru/<S>:<A>` без редакторской правки, сокращения или синтеза ИИ (`247` заполненных слотов по `data/tafsirs_fatiha.json` и `data/tafsirs.json`, плюс посурные шарды `data/tafsir/ru/ibn_kathir/` и `data/tafsir/ar/ibn_kathir/`)
    - Строгое исключение сур 3–8 (`status: "placeholder"`, честная заглушка `В подготовке`) из-за перекрытия с томами 2–3 списка Минюста РФ (№ 5160, № 5161); отсутствие аятных вставок вне источника (`20:68` также в `placeholder`)
    - Полное отсутствие материалов № 5162, значка «Проверено (Том 1)», блока «Памятка об исраилят», автоподсветки слов, тесных вложенных полос прокрутки и упоминаний имени переводчика (`tools/name_guard.py`)
    - Строго **две вкладки**: **«Ибн Касир (Русский)»** и **«Ибн Касир (Арабский)»** (`secondary_arabic_ibn_kathir` — классический plain-text арабский оригинал с изоляцией `<bdi dir="rtl" lang="ar">`), шапка `к аяту N`, кнопка `Сообщить об ошибке`, нейтральная подпись под русской вкладкой
    - **Восстановленные переходы и связи Умной книги («Путь»)**: интеграция `renderAyahEcosystemDetails` (связанные аяты, хадисы, дуа, тасбихи, темы и состояния) и авто-линковка имён учёных (`IqraScholars.linkifyScholars`) непосредственно внутри карточек тафсира и полноэкранного режима чтения («Открыть крупно»)
    - **ТЗ-5: Ссылки на суры и аяты в тафсире (`IqraTafsirRefs`)**: детерминированный парсер ссылок в русском и арабском тексте тафсиров без изменения исходных религиозных текстов (Закон № 0), предрассчитанный индекс `data/tafsir/refs/*`, навигация с плавающей плашкой возврата («← Тафсир · 2:255») и шорткатами `Alt+←` / `Esc`
    - **ТЗ-5: Навигационный стек (`IqraNavStack`)**: изолированные стеки по вкладкам (R4: `dashboard`, `quran`, `path`, `library`, `tasbih`), ограничение до 30 записей FIFO, 24h TTL, сохранение и восстановление контекста и точной DOM-позиции (`openDetails`, `tafsirTab`, `scrollTop`, `focusSelector`)
    - **ТЗ-6: Bottom Sheet и Дизайн-токены**: нижний лист предпросмотра по долгому нажатию и контекстному меню (`previewAyahCitation`, `showModal` с `variant: 'sheet'`), жест смахивания вниз, строгий аудит токенов `css/tokens.css` (`scripts/css-audit.mjs --strict`) и витрина компонентов `#/ui-kit`
  - **Политика источников и граф («Путь» / Умная книга)**:
    - Машиночитаемый белый список `tools/sources_policy.json` (`default_policy: "deny"`) + `docs/SOURCES_POLICY.md`
    - Валидированный граф знаний: `248` связей, `12` тем, `1` учёный (`ibn_kathir`), узлы `mood:*` с `evidence_source`
  - **Темы и UX**: светлая, тёмная, **`Чёрно-белая`** (mono) и **`Как в системе`** (auto) на онбординге и в Настройках
  - **Облачный сейф и данные**: неразрушающий карантин `iqra_corrupted_backup`, `IqraIdbMirror`, экспорт/импорт JSON/CSV; предупреждение **`Файловая копия надёжнее`** (`.cloud-vault-warning`) и возможность удаления облачной ссылки при работе с открытым `textdb.dev` до перехода на собственный E2EE-сервер
  - **Прозрачность и безопасность**: `/.well-known/security.txt`, модальное окно **«Источники и проверки»** (`openSourcesTransparencyModal`), шаблон отчёта об ошибке (`openTextErrorReport` / `copyTextErrorReport`), закрытая диагностика (`html.is-debug`), CSP и делегированный `js/actions.js`
  - **Governance CI (`.github/workflows/check.yml`)**: `name_guard.py`, `fsem_check.py`, `overlap_check.py --self-test`, `check_data_sources.py`, `validate_graph.py`, `npm test` (66/66), `npm run verify:version`, `tsc --noEmit`, `vite build`

- **Verification Status**:
  - **Verified (Automated + Headless Chromium)**: все 5 Python-ворот (`tools/name_guard`, `tools/fsem_check`, `tools/overlap_check --self-test`, `tools/check_data_sources`, `tools/validate_graph`), `npm test` (`66/66`), `node scripts/css-audit.mjs --strict` (0 ошибок), `npm run verify:version`, `tsc --noEmit`, `vite build`, `compile_applet`, `lint_applet`, а также live headless Chromium (`playwright-cli` desktop: переходы тафсира, возврат, витрина `#/ui-kit`, 0 ошибок консоли).
  - **Не проверено на реальном устройстве**: iPhone (iOS Safari standalone — физический статус-бар, верхнее размытие, установка иконки на экран «Домой»), Android (Chrome / Samsung Internet), iPad, установленное окно Desktop PWA.

## Previous State Archive (Cumulative)
- **v499**: Срочное восстановление переходов Умной книги и линковок имён учёных в тафсире.
- **v498**: TZ_MASTER v1.0 дословный тафсир `quran-online.ru`, двухвкладочный интерфейс тафсира, инфраструктурные ворота и CI.
- **v497**: ТЗ-3 v2.0 с тафсиром «Аль-Мунтахаб» и 4-й вкладкой на суре 1 (пересмотрено по решению владельца в `TZ_MASTER §4` и `§17`).
- **v496**: Внедрение ТЗ-3 v2.0, заморозка неподтверждённых тафсиров и создание `religious_manifest.json` + `verify_tafsir_pipeline.mjs`.
- **v495**: Облачный сейф с подтверждением (`confirmAsync`), WCAG-контраст, оффлайн-шрифты в precache, CSP-гигиена и гейтинг отладки; очистка ИИ-синтетики в тафсире.
- **v494**: Адаптивная геометрия (`edge|system|double`), `DATA_SCHEMA_VERSION = 2`, `IqraIdbMirror`, `sync-build-version.mjs`, Umami telemetry + OG card.
- **v493**: Разделение CSS `@media (display-mode: standalone)`, `.ios-blur-suppressor`, `.ios-status-bar-guard`.
