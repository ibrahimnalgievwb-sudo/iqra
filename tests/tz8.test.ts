import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';

const IQRA_ROOT = process.cwd();

function loadDevAccess(opts: { search?: string; storage?: Record<string, string>; ua?: string } = {}) {
  const storeData: Record<string, string> = { ...(opts.storage || {}) };
  const code = fs.readFileSync(path.join(IQRA_ROOT, 'js/core/dev-access.js'), 'utf8');
  const mod = { exports: {} as any };
  const ctx: any = {
    module: mod,
    exports: mod.exports,
    window: undefined as any,
    globalThis: undefined as any,
    crypto: {
      randomUUID: () => crypto.randomUUID(),
      getRandomValues: (arr: Uint8Array) => crypto.randomFillSync(arr)
    },
    localStorage: {
      getItem(k: string) { return Object.prototype.hasOwnProperty.call(storeData, k) ? storeData[k] : null; },
      setItem(k: string, v: string) { storeData[k] = String(v); },
      removeItem(k: string) { delete storeData[k]; }
    },
    location: { search: opts.search || '' },
    navigator: { userAgent: opts.ua || 'Mozilla/5.0' },
    document: undefined
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.runInNewContext(code, ctx, { filename: 'js/core/dev-access.js' });
  return { api: mod.exports, storeData };
}

test('TZ-8: IqraDevAccess installId persists random UUID and rotates cleanly without fingerprinting', () => {
  const { api, storeData } = loadDevAccess();
  const id1 = api.getInstallId();
  assert.match(id1, /^[a-f0-9-]{36}$/i);
  assert.equal(api.getInstallId(), id1, 'Subsequent getInstallId must return same persisted UUID');
  assert.equal(storeData.iqra_install_id, id1);

  const id2 = api.rotateInstallId();
  assert.match(id2, /^[a-f0-9-]{36}$/i);
  assert.notEqual(id2, id1, 'rotateInstallId must generate a fresh random UUID');
});

test('TZ-8: IqraDevAccess code syntax validator enforces 6x4 unambiguous characters without 0/O/I/l/1', () => {
  const { api } = loadDevAccess();

  assert.equal(api.validateAccessCodeSyntax('').valid, false);
  assert.equal(api.validateAccessCodeSyntax('').reason, 'empty');

  const valid = api.validateAccessCodeSyntax('abCD efGH jkMN pqRS tuVW 2345');
  assert.equal(valid.valid, true);
  assert.equal(valid.formatted, 'abCD-efGH-jkMN-pqRS-tuVW-2345');

  // Ambiguous characters 0, O, I, l, 1 must fail
  for (const ch of ['0', 'O', 'I', 'l', '1']) {
    const bad = 'ABCD-EFGH-JKMN-PQRS-TUVW-234' + ch;
    assert.equal(api.validateAccessCodeSyntax(bad).valid, false, `Ambiguous char ${ch} must be rejected`);
  }

  // Wrong length
  assert.equal(api.validateAccessCodeSyntax('ABCD-EFGH').valid, false);
});

test('TZ-8: Developer mode & analytics exclusion honor iqra_debug and ?debug=1, and disable cleanly', () => {
  const off = loadDevAccess();
  assert.equal(off.api.isDeveloperMode(), false);
  assert.equal(off.api.isAnalyticsExcluded(), false);

  const byStorage = loadDevAccess({ storage: { iqra_debug: '1' } });
  assert.equal(byStorage.api.isDeveloperMode(), true);
  assert.equal(byStorage.api.isAnalyticsExcluded(), true);

  byStorage.api.disableDeveloperMode();
  assert.equal(byStorage.api.isDeveloperMode(), false);
  assert.equal(byStorage.api.isAnalyticsExcluded(), false);

  const byQuery = loadDevAccess({ search: '?foo=1&debug=1' });
  assert.equal(byQuery.api.isDeveloperMode(), true);
  assert.equal(byQuery.api.isAnalyticsExcluded(), true);
});

test('TZ-8 Security: zero hardcoded dev codes/salts/hashes or client-side iqra_plus bypasses', () => {
  const devAccessSrc = fs.readFileSync(path.join(IQRA_ROOT, 'js/core/dev-access.js'), 'utf8');
  const devAccessCode = devAccessSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.equal(/IQRA_DEV_CODE_SECRET/.test(devAccessCode), false);
  assert.equal(/iqra_plus/.test(devAccessCode), false);
  assert.equal(/dev\s*:\s*true/.test(devAccessCode), false);

  const apiSrc = fs.readFileSync(path.join(IQRA_ROOT, 'js/api.js'), 'utf8');
  assert.ok(apiSrc.includes('isAnalyticsExcluded'), 'api.js must honor IqraDevAccess.isAnalyticsExcluded()');

  const html = fs.readFileSync(path.join(IQRA_ROOT, 'index.html'), 'utf8');
  assert.ok(html.includes('_isDebugAnalyticsExcluded'), 'index.html inline Umami guard must exclude developer mode');

  const settingsSrc = fs.readFileSync(path.join(IQRA_ROOT, 'js/components/settings.js'), 'utf8');
  assert.ok(settingsSrc.includes('settings-access-code-btn'), 'Settings must include neutral "У меня есть код" button');
  assert.ok(settingsSrc.includes('disableDeveloperMode'), 'Settings must allow turning off developer mode');
  assert.equal(/state\.settings\.iqraPlus\s*=\s*true/.test(settingsSrc), false, 'Client must never self-grant paid access');
});
