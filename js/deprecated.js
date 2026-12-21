"use strict";

/* Archive v383 (kept intact; unused at runtime) */
function perLineNumbered(item) {
  if (!item || item.type === 'surah' || !item.number) return false;
  return /^\d+:\d+(?:-\d+)?$/.test(String(item.number));
}