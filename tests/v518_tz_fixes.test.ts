import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('v518: Dua tab has no FSEM notice or openSourcesPolicyModal button', () => {
  const src = read('js/components/dua.js');
  assert.ok(!/ФСЭМ/.test(src), 'dua.js must not mention ФСЭМ inside the content tab');
  assert.ok(!/openSourcesPolicyModal/.test(src), 'dua.js must not link to openSourcesPolicyModal');
});

test('v518: navigator.vibrate is centralized exclusively in js/core/platform.js', () => {
  function walkJs(dir: string): string[] {
    const out: string[] = [];
    for (const ent of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const rel = path.join(dir, ent.name);
      if (ent.isDirectory()) out.push(...walkJs(rel));
      else if (rel.endsWith('.js')) out.push(rel);
    }
    return out;
  }
  const offenders: string[] = [];
  for (const rel of walkJs('js')) {
    if (rel === path.join('js', 'core', 'platform.js')) continue;
    const src = read(rel);
    if (/navigator\.vibrate/.test(src)) offenders.push(rel);
  }
  assert.deepEqual(offenders, [], `Found stray navigator.vibrate outside platform.js: ${offenders.join(', ')}`);
});

test('v518: IqraPlatform.getHapticsStatus honestly reports iOS limitation & safeVibrate falls back to visual pulse', () => {
  const src = read('js/core/platform.js');

  function loadWith(nav: Record<string, unknown>, st?: Record<string, unknown>) {
    const ctx = {
      navigator: nav,
      window: undefined as unknown,
      globalThis: {} as Record<string, unknown>,
      state: st || { settings: { vibrate: true } },
      module: { exports: {} as Record<string, any> },
      console,
      setTimeout,
      clearTimeout
    };
    ctx.window = ctx;
    vm.createContext(ctx);
    vm.runInContext(src, ctx);
    return ctx.module.exports;
  }

  // iOS Safari/PWA (no navigator.vibrate)
  const iosPlat = loadWith({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)', platform: 'iPhone', maxTouchPoints: 5 });
  const iosStatus = iosPlat.getHapticsStatus();
  assert.equal(iosStatus.supported, false);
  assert.equal(iosStatus.iosWebLimitation, true);
  assert.equal(iosStatus.mode, 'ios-switch-and-visual');
  assert.ok(/iOS/.test(iosStatus.label));

  let pulsed = 0;
  iosPlat.setVisualPulseHandler(() => { pulsed += 1; });
  iosPlat.safeVibrate(20);
  assert.equal(pulsed, 1, 'safeVibrate should trigger visual pulse when vibration API is absent');

  // Android with vibrate API
  let vibCalls = 0;
  const androidPlat = loadWith({ userAgent: 'Mozilla/5.0 (Linux; Android 14)', vibrate: () => { vibCalls += 1; return true; } });
  const andStatus = androidPlat.getHapticsStatus();
  assert.equal(andStatus.supported, true);
  assert.equal(andStatus.iosWebLimitation, false);
  assert.equal(andStatus.mode, 'vibration');
  assert.equal(androidPlat.safeVibrate(20), true);
  assert.equal(vibCalls, 1);

  // Respect user setting vibrate: false
  const disabledPlat = loadWith({ userAgent: 'Mozilla/5.0 (Linux; Android 14)', vibrate: () => { vibCalls += 1; return true; } }, { settings: { vibrate: false } });
  assert.equal(disabledPlat.safeVibrate(20), false);
  assert.equal(vibCalls, 1);
});

test('v518: #read-mode.fullscreen guards safe-area while absolute .fs-header avoids double stacking and landscape insets exist', () => {
  const css = read('css/layout.css');
  const match = css.match(/#read-mode\.fullscreen\s*\{([^}]*)\}/);
  assert.ok(match, '#read-mode.fullscreen rule must exist');
  assert.ok(/padding-top:\s*env\(safe-area-inset-top,\s*0px\)\s*;/.test(match[1]), '#read-mode.fullscreen must guard top safe-area for scrolled Focus Mode');
  const hdr = css.match(/#read-mode > \.fs-header\s*\{([^}]*)\}/);
  assert.ok(hdr && /position:\s*absolute/.test(hdr[1]) && /top:\s*0/.test(hdr[1]), '#read-mode > .fs-header must be position: absolute; top: 0 to avoid double padding');
  assert.ok(/env\(safe-area-inset-left/.test(css), 'layout.css should handle safe-area-inset-left for landscape');
  assert.ok(/env\(safe-area-inset-right/.test(css), 'layout.css should handle safe-area-inset-right for landscape');
});

test('v518: renderTafsirReturnBanner deduplicates banner node and avoids bare duplicate Назад label', () => {
  const src = read('js/app.js');
  const start = src.indexOf('function renderTafsirReturnBanner(');
  assert.ok(start > -1, 'renderTafsirReturnBanner must exist');
  const body = src.slice(start, start + 1400);
  assert.ok(/existing\.remove\(\)|removeChild/.test(body), 'must remove existing banner before inserting');
  assert.ok(/Вернуться к предыдущему месту/.test(body), 'must provide descriptive return label');
});

test('v518: tasbihs.json preserves 5 defaults and expands presets to 14 verified adhkar', () => {
  const doc = JSON.parse(read('data/tasbihs.json'));
  assert.equal(doc.defaults.length, 5, 'defaults must remain 5 (graph.test.ts invariant)');
  assert.ok(Array.isArray(doc.presets) && doc.presets.length === 14, `expected 14 presets, got ${doc.presets?.length}`);
  for (const [i, p] of doc.presets.entries()) {
    assert.ok(p.ar && String(p.ar).trim().length > 0, 'preset must have Arabic text');
    assert.ok(p.tr && String(p.tr).trim().length > 0, 'preset must have transcription');
    assert.ok(p.trn && String(p.trn).trim().length > 0, 'preset must have Russian translation');
    assert.ok(Number.isFinite(p.target) && p.target > 0, 'preset must have positive numeric target');
    if (i >= 9) {
      assert.ok(p.dalil && String(p.dalil).trim().length > 0, 'newly added v518 preset must have dalil reference');
    }
  }
});

test('v518: audio player adds real progress bar, detail highlight mirror, and toggleAudioHighlight at locked 1.0x speed', () => {
  const src = read('js/components/audio.js');
  assert.ok(/rab-progress-fill/.test(src), 'audio player must render progress bar');
  assert.ok(/q-detail-ayah-/.test(src), 'audio player must mirror active ayah highlight to surah detail');
  assert.ok(/function toggleAudioHighlight/.test(src), 'audio player must define toggleAudioHighlight');
  assert.ok(/audioFollowHighlight/.test(src), 'audio player must respect audioFollowHighlight setting');
  const rateAssignments = src.match(/playbackRate\s*=\s*([^;\n]+)/g) || [];
  for (const a of rateAssignments) {
    assert.match(a, /=\s*1\b/, `Audio speed must stay locked at 1.0x, found: ${a}`);
  }
});

test('v518: diagnostics module scrubs secrets/emails and produces safe report object', () => {
  const src = read('js/components/diagnostics.js');
  const ctx: Record<string, any> = {
    window: undefined,
    globalThis: {},
    module: { exports: {} },
    console,
    navigator: { userAgent: 'TestAgent' },
    document: undefined,
    state: { settings: { theme: 'dark', quranTranslator: 'kuliev' }, quran: [] }
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  const diag = ctx.module.exports;

  const fakeClassic = 'ghp_' + '1234567890abcdef1234567890';
  const fakeFine = 'github_pat_' + '1234567890abcdef';
  const dirty = fakeClassic + ' Bearer abcdefghij12345 token=mysecret123 user@example.com ' + fakeFine;
  const clean = diag.scrub(dirty);
  assert.ok(!clean.includes(fakeClassic), 'must scrub ghp_ token');
  assert.ok(!clean.includes(fakeFine), 'must scrub github_pat_ token');
  assert.ok(!clean.includes('abcdefghij12345'), 'must scrub Bearer token');
  assert.ok(!clean.includes('mysecret123'), 'must scrub token= value');
  assert.ok(!clean.includes('user@example.com'), 'must scrub email');

  const rep = diag.buildReportObject('Ошибка при открытии user@example.com');
  assert.equal(rep.app, 'Iqra');
  assert.ok(!rep.note.includes('user@example.com'));
  assert.ok(Array.isArray(rep.checks) && rep.checks.length >= 10);
  const md = diag.formatReportMarkdown(rep);
  assert.ok(md.includes('Диагностический отчёт «Икра»'));
});

test('v518: actions, sw.js, and perf-budget.mjs wire new actions & lazy diagnostics module', () => {
  const actions = read('js/actions.js');
  assert.ok(actions.includes("'toggleAudioHighlight'"));
  assert.ok(actions.includes("'openAppDiagnostics'"));

  const sw = read('sw.js');
  assert.ok(sw.includes("'./js/components/diagnostics.js'"));

  const budget = read('scripts/perf-budget.mjs');
  assert.ok(budget.includes("'diagnostics.js'"));
});
