# SOURCES_REGISTRY.md — Iqra

> Полный статус утверждения и юридико-богословская политика ведутся в [`docs/SOURCES_POLICY.md`](./SOURCES_POLICY.md) и машиночитаемом белом списке [`tools/sources_policy.json`](../tools/sources_policy.json) (`default_policy: "deny"`).

## Active Runtime Sources Registry (v498)
- **Quran Text (Arabic)**: Madani Mushhaf / Tanzil Uthmani corpus (`data/quran.json`) — статус `allowed`.
- **Tajweed Annotations**: Hafs V4 rules and character maps (`data/tajweed/`), пояснения правил в интерфейсе — статус `pending_owner` по `dhikr_and_tajweed_notes`.
- **Quran Meaning Translation (Russian)**: Смысловой перевод Э. Кулиева (`data/quran.json`) — базовый источник, статус `pending_owner` до формального утверждения владельцем (`TZ_MASTER §5.3, §15.1`).
- **Tafsir (Russian)**: Дословный «Тафсир Ибн Касира» с открытой публикации `https://quran-online.ru/<S>:<A>` (суры 1–2 и 9–114; суры 3–8 строго исключены и переведены в `placeholder` по ФСЭМ № 5160 и № 5161; имя переводчика нигде не указывается) — статус `allowed` (`TZ_MASTER §4.1–4.4`).
- **Tafsir (Arabic)**: Классический оригинал Исмаила ибн Умара ибн Касира «Тафсир аль-Куран аль-Азим» (`Quran.com API v4`, `tafsir_id=14`, очищенный plain text без HTML) — статус `allowed` (`TZ_MASTER §4.3`).
- **Hadith Collections & Duas**: Сборники аль-Бухари, Муслима, Абу Дауда, ат-Тирмизи, ан-Насаи, Ибн Маджи, Ахмада, аль-Хакима и коранические/суннатские азкары — статус `pending_owner` (вынесены на аудит переводов по `TZ_MASTER §5.3`).
- **Scholar Biographies & Smart Book Graph**: Карточка `ibn_kathir` в графе знаний (`data/graph/scholars.json`), а также 12 тем и 248 связей в `data/graph/` — статус `pending_owner` до полного аудита `{source_id, locator}`.
- **Audio Recitation**: Мишари Рашид аль-Афаси (`everyayah / quranicaudio`, 128 kbps MP3 с оффлайн-кэшированием) — статус `pending_owner` (`TZ_MASTER §15.1`).
- **Prayer & Qibla Calculation**: Локальные координаты устройства и автономные астрономические расчёты (MWL, ISNA, Egypt, Makkah, Karachi, Tehran, Gulf; Shafi/Hanafi Asr).
- **Sources Transparency & Error Reporting**: Встроенное окно «Источники и проверки» (`openSourcesTransparencyModal`) и кнопка «Сообщить об ошибке» в карточке каждого тафсира (`openTextErrorReport` / `copyTextErrorReport`).
