import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = process.cwd();

const IqraCryptoVault = require('../js/core/crypto-vault.js');
const IqraSnapshot = require('../js/core/storage-snapshot.js');

test('TZ-MASTER §7.3: generateRecoveryKey yields >=256-bit unambiguous 13x4 key', () => {
  const k1 = IqraCryptoVault.generateRecoveryKey();
  const k2 = IqraCryptoVault.generateRecoveryKey();
  assert.notEqual(k1, k2);
  const parts = k1.split('-');
  assert.equal(parts.length, 13, '13 groups of 4 chars = 52 chars * 5 bits = 260 bits');
  for (const p of parts) {
    assert.match(p, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/);
  }
  assert.equal(IqraCryptoVault.DEFAULT_KDF_ITERATIONS, 310000);
});

test('TZ-MASTER §7.3: AES-256-GCM + PBKDF2 roundtrip and AEAD tamper rejection', async () => {
  const sample = {
    schemaVersion: 1,
    app: 'iqra',
    tasbihs: [{ id: 'subhan', target: 33, total: 99, current: 5, cycles: 3 }],
    history: { '2026-12-17': { total: 99, byId: { subhan: 99 } } },
    settings: { theme: 'dark', arSize: 1.1, lastRead: { type: 'quran', id: 'q1', ts: 1765900000000 } },
    quranProgress: { q1: { learned: true, learnedAt: '2026-12-01' } },
    favorites: ['q1', 'dua_morning'],
    bookmarks: [{ id: 'bm_1', quranId: 'q1', ayahIdx: 2, label: 'Аль-Фатиха 3', ts: 1765900000000 }],
    reminders: [],
    duas: [],
    hadiths: [],
    migrations: { onboarded: true }
  };

  const secret = IqraCryptoVault.generateRecoveryKey();
  const envelope = await IqraCryptoVault.encryptSnapshot(sample, secret, { iterations: 10000 });
  assert.equal(envelope.format, 'iqravault');
  assert.equal(envelope.version, 1);
  assert.equal(envelope.kdf, 'PBKDF2-SHA256');
  assert.equal(envelope.iterations, 10000);

  // Verify default PBKDF2 iterations >= 310000 when omitted
  const defaultEnvelope = await IqraCryptoVault.encryptSnapshot(sample, secret);
  assert.equal(defaultEnvelope.iterations, 310000);

  // Roundtrip decrypt
  const decrypted = await IqraCryptoVault.decryptSnapshot(envelope, secret);
  assert.deepEqual(decrypted, sample);

  // Wrong secret must reject
  await assert.rejects(
    () => IqraCryptoVault.decryptSnapshot(envelope, 'WRONG-SECRET-KEY-9999'),
    /Неверный пароль/
  );

  // Tamper 1 byte in cipherB64 -> AEAD integrity must reject
  const cipherRaw = Buffer.from(envelope.cipherB64, 'base64');
  cipherRaw[0] = cipherRaw[0] ^ 0xff;
  await assert.rejects(
    () => IqraCryptoVault.decryptSnapshot({ ...envelope, cipherB64: cipherRaw.toString('base64') }, secret),
    /Неверный пароль/
  );

  // Tamper AAD -> AEAD integrity must reject
  const fakeAad = Buffer.from(JSON.stringify({ app: 'other', format: 'iqravault', v: 1 })).toString('base64');
  await assert.rejects(
    () => IqraCryptoVault.decryptSnapshot({ ...envelope, aadB64: fakeAad }, secret),
    /не принадлежат Икра/
  );

  // Tamper IV -> must reject
  const ivRaw = Buffer.from(envelope.ivB64, 'base64');
  ivRaw[ivRaw.length - 1] ^= 0x01;
  await assert.rejects(
    () => IqraCryptoVault.decryptSnapshot({ ...envelope, ivB64: ivRaw.toString('base64') }, secret),
    /Неверный пароль/
  );
});

test('TZ-MASTER §7.4 & §9.3: mergeSnapshots merges multi-device state without regression and guards schemaVersion', () => {
  const localSnap = {
    schemaVersion: 1,
    tasbihs: [
      { id: 't1', target: 33, total: 120, current: 4, cycles: 3 },
      { id: 't_local', target: 99, total: 15, current: 15, cycles: 0 }
    ],
    history: {
      '2026-12-16': { total: 66, byId: { t1: 66 } },
      '2026-12-17': { total: 54, byId: { t1: 54 } }
    },
    settings: { theme: 'dark', dailyGoal: 100, lastRead: { type: 'quran', id: 'q2', ts: 2000 } },
    quranProgress: { q1: { learned: true, learnedAt: '2026-12-05' } },
    favorites: ['q1'],
    bookmarks: [{ id: 'bm_a', quranId: 'q1', ayahIdx: 1, label: 'Аят 2', ts: 1000 }],
    reminders: [{ id: 'r1', time: '07:00', on: true }]
  };

  const incomingOlderSettings = {
    schemaVersion: 1,
    tasbihs: [
      { id: 't1', target: 33, total: 200, current: 10, cycles: 6 },
      { id: 't_remote', target: 100, total: 40, current: 40, cycles: 0 }
    ],
    history: {
      '2026-12-15': { total: 33, byId: { t1: 33 } },
      '2026-12-17': { total: 90, byId: { t1: 80, t_remote: 10 } }
    },
    settings: { theme: 'light', dailyGoal: 33, lastRead: { type: 'quran', id: 'q1', ts: 1000 } },
    quranProgress: {
      q1: { learned: true, learnedAt: '2026-12-02' },
      q112: { learned: true, learnedAt: '2026-12-10' }
    },
    favorites: ['q1', 'q112'],
    bookmarks: [
      { id: 'bm_a', quranId: 'q1', ayahIdx: 1, label: 'Обновл.', ts: 1500 },
      { id: 'bm_b', quranId: 'q112', ayahIdx: 0, label: 'Аль-Ихлас 1', ts: 1200 }
    ],
    reminders: []
  };

  const merged = IqraCryptoVault.mergeSnapshots(localSnap, incomingOlderSettings, { maxSchemaVersion: 2 });

  // Older settings timestamp (1000) must NOT overwrite newer local settings (2000)
  assert.equal(merged.settings.theme, 'dark');
  assert.equal(merged.settings.lastRead.id, 'q2');

  // Tasbihs & History union + max without losing either device
  assert.equal(merged.tasbihs.length, 3);
  assert.equal(merged.tasbihs.find((t: any) => t.id === 't1').total, 200);
  assert.equal(merged.history['2026-12-15'].total, 33);
  assert.equal(merged.history['2026-12-16'].total, 66);
  assert.equal(merged.history['2026-12-17'].total, 90);

  // Bookmarks, favorites, quranProgress union without losses
  assert.equal(merged.bookmarks.length, 2);
  assert.equal(merged.bookmarks.find((b: any) => b.id === 'bm_a').label, 'Обновл.');
  assert.deepEqual(merged.favorites.sort(), ['q1', 'q112']);
  assert.equal(merged.quranProgress.q1.learnedAt, '2026-12-02');
  assert.equal(merged.quranProgress.q112.learned, true);

  // Schema guard rejects future schemas
  assert.throws(
    () => IqraCryptoVault.mergeSnapshots(localSnap, { schemaVersion: 99 }, { maxSchemaVersion: 2 }),
    /schema_too_new/
  );
});

test('TZ-MASTER §6.5 & §7.3–7.4: HTML/Actions/SW/Settings wiring and legacy snapshot migration parity', () => {
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const swJs = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const actionsJs = fs.readFileSync(path.join(ROOT, 'js/actions.js'), 'utf8');
  const settingsJs = fs.readFileSync(path.join(ROOT, 'js/components/settings.js'), 'utf8');

  assert.ok(indexHtml.includes('id="settings-e2ee-backup-btn"'));
  assert.ok(indexHtml.includes('./js/core/crypto-vault.js'));
  assert.ok(swJs.includes('./js/core/crypto-vault.js'));
  assert.ok(actionsJs.includes('openEncryptedBackupModal'));
  assert.ok(actionsJs.includes('e2ee-import-file'));
  assert.ok(settingsJs.includes('window.openEncryptedBackupModal = openEncryptedBackupModal'));

  // Legacy flat snapshot compatibility via IqraSnapshot.unwrapEnvelope
  const legacyFlat = { __schema: 3, tasbihs: [{ id: 't1', target: 33, total: 10 }] };
  const unwrapped = IqraSnapshot.unwrapEnvelope(legacyFlat);
  assert.ok(unwrapped && Array.isArray(unwrapped.tasbihs));
});
