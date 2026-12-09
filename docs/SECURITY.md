# SECURITY.md — Iqra

## 1. Client Security & CSP Hygiene
- **Content Security Policy (`index.html`)**: `default-src 'self'`, `base-uri 'self'`, `form-action 'self'`, `object-src 'none'`, жёсткий `connect-src` без неиспользуемых доменов; отключены сторонние неподтверждённые скрипты.
- **Event Delegation (`js/actions.js`)**: все интерактивные элементы используют централизованное делегирование по `data-click` / `data-input` с явным белым списком функций вместо небезопасных inline-вызовов.
- **XSS & Prototype-Pollution Protection**: строгие экранирующие функции (`escapeHtml`, `escNl`) для пользовательских заметок и внешних данных; `validateImport` и `sanitizeSettings` отклоняют посторонние ключи, некорректные схемы и вложенные аномалии при импорте и восстановлении из облака.
- **Diagnostics Gating**: отладочные функции (`#debug-overlay`, `runPwaDiagnostics()`) скрыты за `html.is-debug` (`?debug=1`, `iqra_debug === '1'` или 5 быстрых нажатий на строку версии).

## 2. User Data, Local Resilience & Cloud Vault Transition
- **Quarantine-First Recovery (`js/storage.js`, `js/app.js`)**: при повреждении `iqra_data` сырой фрагмент сохраняется в `iqra_corrupted_backup` до запуска восстановления из `IqraIdbMirror`, с честным уведомлением и кнопкой экспорта повреждённого файла.
- **Cloud Vault (`TZ_MASTER §7.2`)**: текущая интеграция использует публичный `textdb.dev` в незашифрованном виде с явным согласием пользователя (`cloudConsent`, `confirmAsync`), возможностью отвязки кода и видимым предупреждением в интерфейсе **«Файловая копия надёжнее»** (`.cloud-vault-warning`). Целевой этап следующей фазы — переход на собственный сервер со сквозным шифрованием AES-256-GCM на стороне клиента.
- **Privacy Analytics (`js/api.js`, `privacy.html`)**: Umami работает без cookie и PII, передавая лишь обезличенные события, `appVersion` и `launchMode`, с немедленной блокировкой при `Do Not Track` или отключении тумблера.

## 3. Religious Data Integrity & Supply-Chain Governance
- **Hash Manifest (`data/religious_manifest.json`)**: фиксирует SHA-256 и байтовый размер каждого религиозного JSON-файла, проверяемые в `scripts/verify_tafsir_pipeline.mjs` и `tools/check_data_sources.py`.
- **Source Whitelist & Legal Gates**: `tools/sources_policy.json` (`default_policy: "deny"`), `tools/fsem/fsem_check.py`, `tools/fsem/overlap_check.py` и `tools/name_guard.py` автоматически блокируют запрещённые издания (№ 5160, № 5161, № 5162), несанкционированные суры 3–8 и упоминания исключённых переводчиков.
- **Vulnerability Disclosure Policy (`/.well-known/security.txt`)**: опубликован стандартный файл `/.well-known/security.txt` с адресом контакта (`mailto:security@e-iqra.ru`), политикой уведомления и предпочтительными языками (`ru, en`).

## 4. Open Security Hardening Roadmap (Следующие фазы `TZ_MASTER §6, §11`)
- Удаление оставшихся `'unsafe-inline'` и inline `onclick`/`innerHTML` с включением `nonce`/хешей и `require-trusted-types-for 'script'`.
- Переход на хостинг с поддержкой серверных HTTP-заголовков безопасности (`HSTS`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `frame-ancestors 'none'`).
- Подпись `data/religious_manifest.json` отдельным ключом Ed25519 (приватный ключ вне репозитория и вне ИИ).
