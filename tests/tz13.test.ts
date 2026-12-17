import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const IQRA_ROOT = process.cwd();

function loadModule(relPath: string, extraCtx: Record<string, any> = {}) {
  const code = fs.readFileSync(path.join(IQRA_ROOT, relPath), 'utf8');
  const mod = { exports: {} as any };
  const ctx: any = {
    module: mod,
    exports: mod.exports,
    window: undefined as any,
    globalThis: undefined as any,
    console,
    Math,
    Date,
    Number,
    String,
    Array,
    Object,
    Set,
    Map,
    RegExp,
    JSON,
    navigator: { userAgent: 'Mozilla/5.0' },
    ...extraCtx
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.runInNewContext(code, ctx, { filename: relPath });
  return { mod: mod.exports, ctx };
}

test('TZ-13 D5: IqraQibla computes accurate bearings, distances, deltas, and calibration steps', () => {
  const { mod: qibla } = loadModule('js/core/qibla.js');

  assert.equal(qibla.isValidCoords(55.7558, 37.6173), true);
  assert.equal(qibla.isValidCoords(91, 0), false);
  assert.equal(qibla.isValidCoords(Number.NaN, 37), false);

  // Moscow to Kaaba: SSE (~176-177 deg), distance ~3790-3830 km
  const moscowBearing = qibla.computeQiblaBearing(55.7558, 37.6173);
  const moscowDist = qibla.computeDistanceKm(55.7558, 37.6173);
  assert.ok(moscowBearing !== null && moscowBearing >= 174 && moscowBearing <= 179, `Moscow bearing expected ~176, got ${moscowBearing}`);
  assert.ok(moscowDist !== null && moscowDist >= 3750 && moscowDist <= 3860, `Moscow dist expected ~3800km, got ${moscowDist}`);
  assert.equal(qibla.getCardinalRu(moscowBearing), 'Ю');

  // Jakarta to Kaaba: WNW (~295 deg)
  const jakartaBearing = qibla.computeQiblaBearing(-6.2, 106.8167);
  assert.ok(jakartaBearing !== null && jakartaBearing >= 290 && jakartaBearing <= 300, `Jakarta bearing got ${jakartaBearing}`);

  // Kaaba self
  assert.equal(qibla.computeQiblaBearing(qibla.KAABA_LAT, qibla.KAABA_LNG), 0);

  // Heading delta
  const aligned = qibla.computeHeadingDelta(176, 173);
  assert.equal(aligned.isAligned, true);
  assert.equal(aligned.signed, 3);
  const off = qibla.computeHeadingDelta(10, 350);
  assert.equal(off.clockwise, 20);
  assert.equal(off.signed, 20);
  assert.equal(off.isAligned, false);

  const guide = qibla.getCalibrationGuide();
  assert.ok(Array.isArray(guide) && guide.length >= 3);
});

test('TZ-13 D2/D7: IqraPlatform exposes 16-row capability matrix, file validation, safeWakeLock, safeBadging, and probeCompass', async () => {
  let badgeValue: number | null = -1;
  let released = false;
  const mockNavigator = {
    userAgent: 'Mozilla/5.0 (Linux; Android 14)',
    setAppBadge(n: number) { badgeValue = n; return Promise.resolve(); },
    clearAppBadge() { badgeValue = 0; return Promise.resolve(); },
    wakeLock: {
      request() {
        return Promise.resolve({
          addEventListener() {},
          release() { released = true; return Promise.resolve(); }
        });
      }
    }
  };
  const { mod: platform } = loadModule('js/core/platform.js', {
    navigator: mockNavigator,
    DeviceOrientationEvent: function () {},
    Notification: function () {},
    Blob: class {},
    URL: { createObjectURL() { return 'blob:1'; } },
    FileReader: function () {},
    matchMedia: () => ({ matches: false })
  });

  const matrix = platform.getCapabilityMatrix();
  assert.equal(matrix.length, 16);
  const requiredIds = [
    'webShare', 'notifications', 'icsCalendar', 'geolocation', 'compass',
    'vibrate', 'wakeLock', 'clipboard', 'files', 'mediaSession',
    'badging', 'shortcuts', 'install', 'passkeys', 'systemPrefs', 'storagePersist'
  ];
  for (const id of requiredIds) {
    const row = matrix.find((r: any) => r.id === id);
    assert.ok(row, `Missing capability row ${id}`);
    assert.ok(row.fallback && row.fallback.length > 5, `Row ${id} missing fallback`);
    assert.equal(row.fiqhStatus, 'pending', `Row ${id} must remain fiqh pending`);
  }

  // File validation guards size & extension
  assert.equal(platform.validateImportFile(null, 1024).ok, false);
  assert.equal(platform.validateImportFile({ name: 'bad.exe', size: 100 }, 1024).ok, false);
  assert.equal(platform.validateImportFile({ name: 'big.json', size: 2048 }, 1024).ok, false);
  assert.equal(platform.validateImportFile({ name: 'iqra-backup.json', size: 512 }, 1024).ok, true);

  // Badging wrapper
  assert.equal(platform.safeBadging.isSupported(), true);
  platform.safeBadging.set(3);
  assert.equal(badgeValue, 3);
  platform.safeBadging.clear();
  assert.equal(badgeValue, 0);

  // Compass probe
  const comp = platform.probeCompass();
  assert.equal(comp.supported, true);

  // WakeLock multi-owner handling (audio + tasbih)
  await platform.safeWakeLock.acquire('tasbih');
  assert.equal(platform.safeWakeLock.isActive(), true);
  await platform.safeWakeLock.acquire('audio');
  platform.safeWakeLock.release('tasbih');
  assert.equal(released, false, 'WakeLock must stay held while audio owner remains');
  platform.safeWakeLock.release('audio');
  assert.equal(released, true, 'WakeLock releases once last owner releases');
});

test('TZ-13 Fiqh Gate & Runtime Wiring: DRAFT_FLAGS stay false, badgeNotify & shortcut params wired cleanly', () => {
  const { mod: access } = loadModule('js/core/feature-flags.js');
  assert.equal(access.DRAFT_FLAGS.prayerTimes, false);
  assert.equal(access.DRAFT_FLAGS.qibla, false);
  assert.equal(access.isDraftEnabled('prayerTimes'), false);
  assert.equal(access.isDraftEnabled('qibla'), false);

  const storageSrc = fs.readFileSync(path.join(IQRA_ROOT, 'js/storage.js'), 'utf8');
  assert.ok(storageSrc.includes('badgeNotify: false'), 'defaultSettings must default badgeNotify to false');

  const settingsSrc = fs.readFileSync(path.join(IQRA_ROOT, 'js/components/settings.js'), 'utf8');
  assert.ok(settingsSrc.includes("'badgeNotify'"), 'sanitizeSettings must sanitize badgeNotify');
  assert.ok(settingsSrc.includes('openPlatformCapabilitiesModal'));
  assert.ok(settingsSrc.includes('openQiblaDraftModal'));
  assert.ok(settingsSrc.includes('validateImportFile'));

  const appSrc = fs.readFileSync(path.join(IQRA_ROOT, 'js/app.js'), 'utf8');
  assert.ok(appSrc.includes("qs2.get('continue')"), '_boot must support ?continue=1');
  assert.ok(appSrc.includes("qs2.get('tab')"), '_boot must support ?tab=');
  assert.ok(appSrc.includes('syncAppBadge'), 'app.js must call syncAppBadge');

  const audioSrc = fs.readFileSync(path.join(IQRA_ROOT, 'js/components/audio.js'), 'utf8');
  assert.ok(audioSrc.includes('setPositionState'), 'audio.js must sync MediaSession position state');
  assert.ok(audioSrc.includes('_syncAudioWakeLock'), 'audio.js must manage WakeLock during playback');

  const html = fs.readFileSync(path.join(IQRA_ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes('id="opt-badge-notify"'), 'index.html must include opt-badge-notify switch');
  assert.ok(html.includes('id="settings-capabilities-btn"'), 'index.html must include capabilities matrix button');
  assert.ok(html.includes('./js/core/qibla.js'), 'index.html must load qibla.js');
  assert.ok(html.includes('./js/core/dev-access.js'), 'index.html must load dev-access.js');

  const helpJs = fs.readFileSync(path.join(IQRA_ROOT, 'js/components/help-center.js'), 'utf8');
  assert.ok(helpJs.includes("id: 'device-capabilities'"), 'help-center must document device capabilities');
  assert.ok(helpJs.includes("WHATS_NEW_VERSION = 'v507'"), 'WHATS_NEW_VERSION must be updated to v507');
});
