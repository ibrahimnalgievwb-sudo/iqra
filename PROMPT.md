# PROMPT.md — Iqra | Читай (Private Governance & Tools Repository)

## Core Permanent Engineering Rules

1. **Verification Standard**: Successful tests in Chromium do not prove the elimination of issues in an installed iOS standalone PWA. Any bug manifesting on a physical device requires explicit verification on that device or concrete diagnostic proof. Never declare an iOS PWA rendering defect fixed based solely on headless or simulated desktop viewports.
2. **Zero Regressions**: All existing functionality (Offline Quran, Tajweed highlights, Audio player, Path / Smart Book, Share App poster, Tasbih counter, Cloud Vault, Umami privacy-first analytics, Service Worker auto-update) must be preserved across all themes (Light, Dark, Mono, Auto).
3. **Strict Repository Separation**:
   - **Public Repository (`iqra`)**: Contains ONLY runtime production assets required for the web application and PWA operation (HTML, CSS, JS, data JSONs, audio, SVG, fonts, manifest, service worker, tests). No internal logs, developer prompts, or governance documents.
   - **Private Repository (`iqra-tools`)**: Contains management governance, PROMPT.md, logs (`PROJECT_LOG.md`), bug reports, architecture specs, testing strategies, religious content policies, and source registries. No mirror copies of the runtime application code.
