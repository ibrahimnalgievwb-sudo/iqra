# ARCHITECTURE.md — Iqra

## System Architecture
- **Single-Page Application (SPA)** built with Vanilla JS, modular component files under `js/components/`, and core modules in `js/core/`.
- **Offline-First Storage**: Compact `localStorage` persistence with robust fallback recovery (`iqra_data_pre_migration`) and sanitization.
- **Service Worker**: Two-tier caching strategy (`CACHE_STATIC` for shell assets with `cache: 'reload'`, `CACHE_DATA` for lazy content chunks).
