# PROMPT.md — Iqra | Читай (Private Governance & Tools Repository)

## Core Permanent Engineering Rules

0. **Absolute Prohibition of AI Interpretation of Sacred Texts (Категорический запрет на толкование Священных Текстов для ИИ)**:
   - Искусственному интеллекту строжайше, безусловно и навечно запрещено самостоятельно толковать, комментировать, пересказывать своими словами, сокращать или генерировать толкования (тафсиры), смыслы или богословские выводы по аятам Священного Корана, благородным хадисам и мольбам (дуа).
   - Запрещено приписывать сгенерированный нейросетью или синтезированный текст авторитетным ученым и классическим муфассирам (Ибн Касиру, ат-Табари, аль-Куртуби и др.). Любой текст под именем ученого обязан быть буквальным, проверенным и точным переводом его подлинного классического труда с указанием книги, тома, страницы и номеров хадисов.
   - Запрещено маскировать отсутствие проверенного текста искусственными шаблонными парафразами (вроде «Смысл аята...» с вымышленным комментарием). Если аутентичный перевод классического тафсира для аята еще не внесен из выверенного издания — в приложении допускаются исключительно прямые достоверные хадисы с номерами сборников либо честный статус готовящегося материала, но категорически не генерации ИИ.
   - Толкование Корана по собственному усмотрению (тафсир бир-ра'й) является тягчайшим религиозным грехом в Исламе согласно хадису Пророка ﷺ: «Кто истолкует Коран по своему мнению, пусть займет свое место в Огне» (ат-Тирмизи, № 2950).
1. **Verification Standard**: Successful tests in Chromium do not prove the elimination of issues in an installed iOS standalone PWA. Any bug manifesting on a physical device requires explicit verification on that device or concrete diagnostic proof. Never declare an iOS PWA rendering defect fixed based solely on headless or simulated desktop viewports.
2. **Zero Regressions**: All existing functionality (Offline Quran, Tajweed highlights, Audio player, Path / Smart Book, Share App poster, Tasbih counter, Cloud Vault, Umami privacy-first analytics, Service Worker auto-update) must be preserved across all themes (Light, Dark, Mono, Auto).

3. **Strict Repository Separation**:
   - **Public Repository (`iqra`)**: Contains ONLY runtime production assets required for the web application and PWA operation (HTML, CSS, JS, data JSONs, audio, SVG, fonts, manifest, service worker, tests). No internal logs, developer prompts, or governance documents.
   - **Private Repository (`iqra-tools`)**: Contains management governance, PROMPT.md, logs (`PROJECT_LOG.md`), bug reports, architecture specs, testing strategies, religious content policies, and source registries. No mirror copies of the runtime application code.
4. **Cumulative Changelogs & Reports (Append-Only)**: `docs/PROJECT_LOG.md`, `docs/AI_BUG_REPORT.md`, and `docs/TESTING.md` are strictly cumulative. Never delete, truncate, or overwrite historical records — preserve prior entries verbatim and append new versioned sections.

