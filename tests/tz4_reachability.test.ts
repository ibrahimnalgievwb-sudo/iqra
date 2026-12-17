import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();

function loadQrModule() {
  const code = fs.readFileSync(path.join(ROOT, 'js/core/qr.js'), 'utf8');
  const ctx: Record<string, any> = {
    console,
    TextEncoder,
    Math,
    Array,
    Object,
    String,
    Error,
    module: { exports: {} }
  };
  ctx.window = ctx;
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(code, ctx, { filename: 'js/core/qr.js' });
  return ctx.IqraQR;
}

test('TZ-2 G-05: IqraQR produces deterministic ISO/IEC 18004 matrix and valid offline SVG for e-iqra.ru', () => {
  const qr = loadQrModule();
  const mat = qr.encodeMatrix('https://e-iqra.ru/');
  assert.equal(mat.version, 2, '19-byte URL fits Version 2-M (25x25)');
  assert.equal(mat.size, 25);
  assert.equal(mat.modules.length, 25);

  // Check 3 finder patterns corners (top-left, top-right, bottom-left center dark 3x3)
  assert.equal(mat.modules[0][0], true);
  assert.equal(mat.modules[3][3], true);
  assert.equal(mat.modules[0][24], true);
  assert.equal(mat.modules[3][21], true);
  assert.equal(mat.modules[24][0], true);
  assert.equal(mat.modules[21][3], true);
  // Dark module at (4*version + 9, 8) = (17, 8)
  assert.equal(mat.modules[17][8], true);

  const svg = qr.renderSvg('https://e-iqra.ru/', { size: 140, margin: 3 });
  assert.ok(svg.startsWith('<svg class="iqra-qr-svg"'), 'Must render SVG element');
  assert.ok(svg.includes('viewBox="0 0 31 31"'), 'Size 25 + 2*3 margin = 31');
  assert.ok(svg.includes('<path class="iqra-qr-fg" d="M'), 'Must emit module paths');
});

test('TZ-4 §5 Reachability: all index.html data-click/data-change actions are whitelisted and implemented', () => {
  const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const actionsSrc = fs.readFileSync(path.join(ROOT, 'js/actions.js'), 'utf8');
  const settingsSrc = fs.readFileSync(path.join(ROOT, 'js/components/settings.js'), 'utf8');
  const shareSrc = fs.readFileSync(path.join(ROOT, 'js/components/share.js'), 'utf8');
  const swSrc = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');

  // Parse ALLOWED_ACTIONS in actions.js
  const allowMatch = actionsSrc.match(/var\s+ALLOWED_ACTIONS\s*=\s*new\s+Set\(\[([\s\S]*?)\]\);/);
  assert.ok(allowMatch, 'ALLOWED_ACTIONS Set must exist in js/actions.js');
  const allowed = new Set(Array.from(allowMatch![1].matchAll(/'([^']+)'/g)).map((m) => m[1]));

  // Every data-click / data-change / data-input command in index.html must be in ALLOWED_ACTIONS (or @directive)
  const attrRe = /data-(?:click|change|input)=['"](\[\[[\s\S]*?\]\])['"]/g;
  let m: RegExpExecArray | null;
  let checkedCount = 0;
  while ((m = attrRe.exec(indexHtml)) !== null) {
    const steps = JSON.parse(m[1]);
    for (const step of steps) {
      if (typeof step === 'string' && step.startsWith('@')) continue;
      if (Array.isArray(step) && typeof step[0] === 'string') {
        if (step[0].startsWith('@')) continue;
        assert.ok(allowed.has(step[0]), `index.html action "${step[0]}" missing from ALLOWED_ACTIONS`);
        checkedCount++;
      }
    }
  }
  assert.ok(checkedCount >= 40, `Expected >=40 reachable UI actions in index.html, got ${checkedCount}`);

  // Key TZ-2 / TZ-7 / TZ-8 / TZ-13 modals & precache checks
  assert.ok(allowed.has('openInstallGuideModal'));
  assert.ok(allowed.has('openIqraPlusModal'));
  assert.ok(allowed.has('openTermsDraftModal'));
  assert.ok(allowed.has('openPlatformCapabilitiesModal'));
  assert.ok(allowed.has('openAccessCodeSheet'));
  assert.ok(shareSrc.includes('function openInstallGuideModal()'));
  assert.ok(shareSrc.includes('Аудио-декламация Корана'), 'N-09 audio source disclosure must exist in openSourcesTransparencyModal');
  assert.ok(settingsSrc.includes('settings-iqra-plus-btn'));
  assert.ok(swSrc.includes('./js/core/entitlements.js'));
  assert.ok(swSrc.includes('./js/core/qr.js'));
});
