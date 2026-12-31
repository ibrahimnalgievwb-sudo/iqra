"use strict";

/* ============================================================
   SETTINGS-BACKUP.JS — Резервное копирование, восстановление и
   здоровье хранилища (вынесено из settings.js в v543)
   ============================================================ */

function renderCorruptedRecoveryBanner() {
  var slot = document.getElementById('settings-corrupted-recovery-slot');
  if (!slot) return;
  var hasRaw = false;
  try {
    var store = (typeof IqraPlatform !== 'undefined' && IqraPlatform.safeStorage) ? IqraPlatform.safeStorage : localStorage;
    hasRaw = !!store.getItem('iqra_corrupted_backup');
  } catch (e) {}
  if (!hasRaw) {
    slot.innerHTML = '';
    return;
  }
  slot.innerHTML =
    '<div class="recovery-notice-card" role="region" aria-label="Резервная копия после сбоя">' +
      '<div class="recovery-notice-title">Сохранена повреждённая копия данных</div>' +
      '<div class="recovery-notice-sub">При запуске исходные данные не удалось прочитать целиком, поэтому мы сохранили их исходный текст отдельно и не удаляли. Вы можете скачать копию в файл.</div>' +
      '<div class="recovery-notice-actions">' +
        '<button type="button" class="btn secondary btn-inline" data-click=\'[["exportCorruptedBackup"]]\'>Скачать сохранённую копию</button>' +
        '<button type="button" class="btn secondary btn-inline" data-click=\'[["dismissCorruptedBackupNotice"],["renderCorruptedRecoveryBanner"]]\'>Скрыть</button>' +
      '</div>' +
    '</div>';
}

/* ---------- DATA: EXPORT / IMPORT / RESET ---------- */
function _csvSafeCell(val) {
  var s = String(val == null ? '' : val);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
}

function exportCSV() {
  var csv = 'Дата,Всего зикра,Детали (ID:кол-во)\n';
  var keys = Object.keys(state.history).sort();
  keys.forEach(function(k) {
    var data = state.history[k] || {};
    var details = JSON.stringify(data.byId || {}).replace(/"/g, "'");
    csv += _csvSafeCell(k) + ',' + _csvSafeCell(Number(data.total || 0)) + ',' + _csvSafeCell(details) + '\n';
  });
  var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'iqra-stats-' + todayKey() + '.csv';
  a.click();
  setTimeout(function(){ URL.revokeObjectURL(a.href); }, 1000);
  showMarkToast('Статистика сохранена');
  if (typeof trackUmamiEvent === 'function') trackUmamiEvent('backup_exported', { format: 'csv' });
  if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.safeVibrate === 'function') {
    IqraPlatform.safeVibrate(15);
  }
}

function exportData() {
  let payload;
  if (typeof IqraSnapshot !== 'undefined' && typeof IqraSnapshot.exportUserSnapshot === 'function') {
    payload = IqraSnapshot.exportUserSnapshot(state, { legacySchema: BACKUP_SCHEMA });
  } else {
    var base = (typeof serializeCompactState === 'function') ? serializeCompactState(state) : Object.assign({}, state);
    payload = Object.assign({}, base, {
      __schema: BACKUP_SCHEMA,
      __exportedAt: new Date().toISOString()
    });
  }
  const data = JSON.stringify(payload, null, 2);
  const blob = new Blob([data], { type:'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'iqra-backup-' + todayKey() + '.json';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href), 1000);
  if (state && state.settings) {
    if (!state.settings.syncPrefs || typeof state.settings.syncPrefs !== 'object') {
      state.settings.syncPrefs = { autoBackupHint: false, lastLocalSyncAt: 0, lastCloudSyncAt: 0 };
    }
    state.settings.syncPrefs.lastLocalSyncAt = Date.now();
    if (typeof save === 'function') save();
  }
  _renderBackupFreshness();
  showMarkToast('Копия сохранена');
  if (typeof trackUmamiEvent === 'function') trackUmamiEvent('backup_exported', { format: 'json' });
  if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.haptic === 'function') {
    IqraPlatform.haptic('success');
  } else if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.safeVibrate === 'function') {
    IqraPlatform.safeVibrate(15);
  }
}

function _renderBackupFreshness() {
  if (typeof document === 'undefined') return;
  var box = document.getElementById('backup-freshness-box');
  var titleEl = document.getElementById('backup-freshness-title');
  var subEl = document.getElementById('backup-freshness-sub');
  if (!box || !titleEl || !subEl) return;
  var sp = (state && state.settings && state.settings.syncPrefs) || {};
  var lastLocal = Number(sp.lastLocalSyncAt) || 0;
  var lastCloud = Number(sp.lastCloudSyncAt) || 0;
  var latest = Math.max(lastLocal, lastCloud);
  box.classList.remove('is-fresh', 'is-stale');
  if (!latest) {
    titleEl.textContent = 'Локальная копия ещё не сохранялась';
    subEl.textContent = 'Сохраните файл, чтобы перенести закладки, заметки и историю на другой телефон.';
    box.classList.add('is-stale');
    return;
  }
  var days = Math.floor((Date.now() - latest) / 86400000);
  var fmtDate = new Date(latest).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
  var srcLabel = (lastCloud >= lastLocal && lastCloud > 0) ? 'облачная копия' : 'файл';
  if (days <= 14) {
    titleEl.textContent = 'Данные защищены · ' + fmtDate;
    subEl.textContent = 'Последнее сохранение (' + srcLabel + ')' + (days === 0 ? ' — сегодня.' : ' — ' + days + ' дн. назад.');
    box.classList.add('is-fresh');
  } else {
    titleEl.textContent = 'Давно не сохраняли копию (' + days + ' дн. назад)';
    subEl.textContent = 'Последнее сохранение (' + srcLabel + '): ' + fmtDate + '. Рекомендуем обновить копию.';
    box.classList.add('is-stale');
  }
}

async function _renderStorageHealth() {
  if (typeof document === 'undefined') return;
  var box = document.getElementById('storage-health-box');
  var titleEl = document.getElementById('storage-health-title');
  var subEl = document.getElementById('storage-health-sub');
  var btn = document.getElementById('storage-persist-btn');
  if (!box || !titleEl || !subEl) return;
  if (typeof navigator === 'undefined' || !navigator.storage) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  var persisted = false;
  var canPersist = typeof navigator.storage.persist === 'function';
  var usageMb = '';
  var quotaMb = '';
  try {
    if (typeof navigator.storage.persisted === 'function') {
      persisted = await navigator.storage.persisted();
    }
    if (typeof navigator.storage.estimate === 'function') {
      var est = await navigator.storage.estimate();
      if (est && typeof est.usage === 'number') {
        usageMb = (est.usage / (1024 * 1024)).toFixed(1);
      }
      if (est && typeof est.quota === 'number' && est.quota > 0) {
        quotaMb = Math.round(est.quota / (1024 * 1024)).toString();
      }
    }
  } catch (e) {}
  box.classList.toggle('is-persisted', persisted);
  box.classList.toggle('is-ephemeral', !persisted);
  var quotaText = usageMb ? ('Занято ' + usageMb + (quotaMb ? (' из ' + quotaMb + ' МБ') : ' МБ')) : '';
  if (persisted) {
    titleEl.textContent = 'Хранилище закреплено браузером';
    subEl.textContent = quotaText || 'Локальные данные защищены от автоматической очистки.';
    if (btn) btn.hidden = true;
  } else {
    titleEl.textContent = 'Хранилище не закреплено';
    subEl.textContent = (quotaText ? (quotaText + '. ') : '') + 'На iOS Safari добавьте «Икру» на экран «Домой» и сохраняйте JSON-копию.';
    if (btn) btn.hidden = !canPersist;
  }
}

async function requestPersistentStorageUI() {
  if (typeof navigator === 'undefined' || !navigator.storage || typeof navigator.storage.persist !== 'function') {
    if (typeof showMarkToast === 'function') showMarkToast('Закрепление недоступно в этом браузере');
    return;
  }
  try {
    var granted = await navigator.storage.persist();
    if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.haptic === 'function') {
      IqraPlatform.haptic(granted ? 'success' : 'warning');
    }
    if (typeof showMarkToast === 'function') {
      showMarkToast(granted ? 'Хранилище успешно закреплено' : 'Браузер не выдал разрешение — добавьте приложение на экран «Домой»', 3800);
    }
  } catch (e) {
    if (typeof showMarkToast === 'function') showMarkToast('Не удалось запросить закрепление хранилища');
  }
  _renderStorageHealth();
}

function _buildBackupPreviewSummary(v) {
  if (!v || typeof v !== 'object') return '';
  var bm = Array.isArray(v.bookmarks) ? v.bookmarks.length : 0;
  var fav = Array.isArray(v.favorites) ? v.favorites.length : 0;
  var days = (v.history && typeof v.history === 'object') ? Object.keys(v.history).length : 0;
  var notes = (v.tadabburNotes && typeof v.tadabburNotes === 'object') ? Object.keys(v.tadabburNotes).length : 0;
  return 'В файле: закладок — ' + bm + ', избранного — ' + fav + ', дней истории — ' + days + ', заметок — ' + notes + '.';
}

function _applyValidatedBackup(validated, opts) {
  const options = opts || {};
  const quranLearned = validated.quranLearned || {};
  const nextState = Object.assign({}, validated);
  delete nextState.quranLearned;

  const currentMigrations = (state && state.migrations) ? state.migrations : {};
  const incomingMigrations = Object.assign({}, nextState.migrations || {});
  delete incomingMigrations.onboarded;
  const mergedMigrations = Object.assign({}, currentMigrations, incomingMigrations);
  mergedMigrations.onboarded = true;
  mergedMigrations.quran_v15 = true;
  mergedMigrations.quran_v16 = true;
  mergedMigrations.compactQuran_v1 = true;
  mergedMigrations.ruqyahGuideFix_v1 = false;
  mergedMigrations.ruqyahGuideFix_v2 = false;
  mergedMigrations.prophetTitleFix_v1 = false;

  state = Object.assign({}, state, nextState);
  var progressMap = {};
  Object.keys(quranLearned).forEach(function (id) {
    progressMap[id] = { learned: true, learnedAt: quranLearned[id] };
  });
  state.quranProgress = progressMap;
  state.quran = (typeof hydrateQuranFromProgress === 'function')
    ? hydrateQuranFromProgress(progressMap)
    : (typeof DEFAULT_QURAN !== 'undefined' ? JSON.parse(JSON.stringify(DEFAULT_QURAN)) : []);
  state.migrations = mergedMigrations;

  if (options.cloudCode) {
    state.settings = Object.assign({}, state.settings || {});
    state.settings.syncPrefs = Object.assign({}, state.settings.syncPrefs || {}, {
      cloudCode: options.cloudCode,
      lastCloudSyncAt: Date.now()
    });
  }
  saveNow();
  if (typeof load === 'function') state = load();
  if (typeof applyTheme === 'function') applyTheme();
  if (typeof applyArFont === 'function' && state && state.settings) applyArFont(state.settings.arFont);
  if (typeof setArSize === 'function' && state && state.settings) setArSize(state.settings.arSize);
  if (typeof renderDashboard === 'function') renderDashboard();
  if (typeof renderTasbih === 'function') renderTasbih();
  if (typeof renderDuaList === 'function') renderDuaList();
  if (typeof renderHadithList === 'function') renderHadithList();
  if (typeof renderQuranList === 'function') renderQuranList();
  if (typeof renderNightList === 'function') renderNightList();
  if (typeof renderProgress === 'function') renderProgress();
  if (typeof renderReminders === 'function') renderReminders();
  if (typeof renderSmartReminderSettings === 'function') renderSmartReminderSettings();
  var dg = document.getElementById('daily-goal-input');
  if (dg && state && state.settings) dg.value = state.settings.dailyGoal;
  if (options.navigateHome !== false && typeof showScreen === 'function') {
    showScreen('screen-dashboard');
  }
}

function importData(e) {
  const f = e.target.files[0]; if (!f) return;
  const maxBytes = (typeof IqraSnapshot !== 'undefined' && IqraSnapshot.MAX_SNAPSHOT_BYTES) ? IqraSnapshot.MAX_SNAPSHOT_BYTES : (5 * 1024 * 1024);
  if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.validateImportFile === 'function') {
    const check = IqraPlatform.validateImportFile(f, maxBytes);
    if (!check.ok) { showMarkToast(check.error || check.reason || 'Неверный файл копии', 3200); e.target.value = ''; return; }
  } else if (f.size > maxBytes) {
    showMarkToast('Файл слишком большой (лимит 5 МБ)', 3200); e.target.value = ''; return;
  }
  const r = new FileReader();
  r.onload = async () => {
    let parsed;
    try {
      parsed = (typeof safeJsonParseGuarded === 'function') ? safeJsonParseGuarded(r.result) : JSON.parse(r.result);
    } catch(err) {
      showMarkToast('Файл повреждён', 3200);
      e.target.value = '';
      return;
    }
    const validated = validateImport(parsed);
    if (!validated) { showMarkToast('Файл не похож на резервную копию', 3200); e.target.value = ''; return; }
    const preview = _buildBackupPreviewSummary(validated);
    if (!await confirmAsync('Восстановить из файла?', preview + ' Текущие закладки, история и настройки будут заменены данными из файла.', 'Восстановить', 'Оставить')) { e.target.value = ''; return; }
    _applyValidatedBackup(validated, { navigateHome: true });
    if (typeof trackUmamiEvent === 'function') trackUmamiEvent('backup_imported', { source: 'file' });
    if (typeof IqraPlatform !== 'undefined' && typeof IqraPlatform.haptic === 'function') IqraPlatform.haptic('success');
    showMarkToast('Данные восстановлены');
    e.target.value = '';
  };
  r.onerror = () => {
    showMarkToast('Не удалось прочитать выбранный файл', 3200);
    if (e && e.target) e.target.value = '';
  };
  r.readAsText(f);
}
