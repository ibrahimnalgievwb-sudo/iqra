# PROJECT_LOG.md — Iqra Development Log

## Historical Context & Bug Resolution Log

- **v488–v491**:
  - Investigated top blur reports in installed iOS standalone PWA (`IMG_3444`).
  - Audited CSS `backdrop-filter`, `box-shadow`, and `.icon-btn` borders. Verified via pixel-by-pixel PNG comparison (`IMG_3445` Safari vs `IMG_3444` PWA) that Safari rendered crisp button borders (`215,209,198`) while installed standalone PWA experienced WebKit's native `UIScrollEdgeEffect` top progressive blur band (`y = 204..294px`).
  - Added `.is-standalone` and `.is-ios` runtime detection classes to `html` to allow precise standalone styling and safe-area margin/padding tuning.
- **v492 (Current)**:
  - Enforced strict repository separation between public runtime (`iqra`) and private governance (`iqra-tools`).
  - Completed documentation of all engineering policies and testing standards.
