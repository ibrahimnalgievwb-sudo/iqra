# TECHNICAL_AUDIT.md — Iqra

## Architecture & Rendering Audit
- **CSS Compositing**: All fixed headers (`.header`, `.dash-header`, `.fs-header`) are configured with solid background surface tokens (`var(--bg)`) and explicit removal of backdrop filters to ensure predictable WebKit background sampling.
- **Safe Area Management**: Uses `env(safe-area-inset-top)` on top headers and prevents body padding-top stacking bugs.
