# SECURITY.md — Iqra

## Security Guidelines
- **Input Sanitization**: Strict validation (`validateImport`, `sanitizeSettings`) for all backups and remote cloud vault payloads.
- **XSS Protection**: HTML escaping helpers (`escapeHtml`, `escNl`) applied to all dynamic strings and user text.
- **CSP**: Strict Content Security Policy configured in `index.html`.
- **Analytics Privacy**: Umami analytics runs with anonymized tracking, blocking all PII keys (searches, vault codes, raw queries).
