import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

interface ScreenAuditMetrics {
  label: string;
  theme: string;
  width: number;
  height: number;
  horizontalOverflowPx: number;
  distinctFontSizes: number;
  fontSizesList: string[];
  sub12pxCount: number;
  sub12pxSamples: Array<{ tag: string; text: string; fontSize: string }>;
  smallTapTargetsCount: number;
  smallTapTargetsSamples: Array<{ tag: string; text: string; w: number; h: number }>;
  distinctBorderRadii: number;
  distinctBoxShadows: number;
  distinctFontWeights: number;
  zIndexOver70Count: number;
  maxZIndex: number;
  lowContrastCount: number;
  lowContrastSamples: Array<{ text: string; ratio: number; required: number; fg: string; bg: string }>;
}

const args = process.argv.slice(2);
const MODE = args.includes('--baseline') ? 'baseline' : (args.includes('--all') ? 'all' : 'uikit');
const BASE_URL = process.env.IQRA_URL || 'http://localhost:3000';
const JSON_OUT = args.includes('--json');

function runPlaywrightAudit(url: string, stepsJs: string): any {
  const session = `dl_${process.pid}_${Date.now()}`;
  try {
    execFileSync('playwright-cli', [`-s=${session}`, 'open', '--browser=chromium', url], {
      stdio: 'pipe',
      timeout: 30000,
    });
    const out = execFileSync('playwright-cli', [`-s=${session}`, 'run-code', stepsJs], {
      encoding: 'utf8',
      timeout: 90000,
      maxBuffer: 10 * 1024 * 1024,
    });
    const marker = '### Result';
    const rIdx = out.indexOf(marker);
    if (rIdx === -1) {
      throw new Error(`Could not find ### Result in playwright-cli output:\n${out.slice(-1500)}`);
    }
    const afterMarker = out.slice(rIdx + marker.length).trim();
    const firstLine = afterMarker.split('\n')[0].trim();
    const unquoted = firstLine.startsWith('"') ? JSON.parse(firstLine) : firstLine;
    if (typeof unquoted === 'string' && unquoted.startsWith('DESIGN_LINT_RESULT::')) {
      return JSON.parse(unquoted.slice('DESIGN_LINT_RESULT::'.length));
    }
    return typeof unquoted === 'string' ? JSON.parse(unquoted) : unquoted;
  } finally {
    spawnSync('playwright-cli', [`-s=${session}`, 'close'], { stdio: 'pipe', timeout: 10000 });
  }
}

const IN_PAGE_INSPECTOR_FN = `
  function inspectCurrentScreen(label, theme, width, height) {
    function parseRgba(str) {
      if (!str || str === 'transparent') return [0, 0, 0, 0];
      const m = str.match(/rgba?\\(([^)]+)\\)/i);
      if (!m) return [0, 0, 0, 0];
      const parts = m[1].split(',').map((s) => parseFloat(s.trim()));
      return [parts[0] || 0, parts[1] || 0, parts[2] || 0, parts.length > 3 ? parts[3] : 1];
    }
    function blendOver(fg, bg) {
      const a = fg[3];
      return [
        fg[0] * a + bg[0] * (1 - a),
        fg[1] * a + bg[1] * (1 - a),
        fg[2] * a + bg[2] * (1 - a),
        1
      ];
    }
    function effectiveBg(el) {
      const chain = [];
      let cur = el;
      while (cur && cur.nodeType === 1) {
        const bg = parseRgba(getComputedStyle(cur).backgroundColor);
        if (bg[3] > 0.01) chain.push(bg);
        cur = cur.parentElement;
      }
      const rootBg = parseRgba(getComputedStyle(document.documentElement).backgroundColor);
      let acc = rootBg[3] > 0 ? rootBg : [255, 255, 255, 1];
      for (let i = chain.length - 1; i >= 0; i--) {
        acc = blendOver(chain[i], acc);
      }
      return acc;
    }
    function relLum(rgb) {
      const lin = rgb.slice(0, 3).map((c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    }
    function contrast(fg, bg) {
      const L1 = relLum(fg);
      const L2 = relLum(bg);
      return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
    }

    const activeScreen = document.querySelector('.screen.active') || document.body;
    const scopeEls = Array.from(activeScreen.querySelectorAll('*'));
    const navEl = document.getElementById('nav');
    if (navEl && getComputedStyle(navEl).display !== 'none') {
      scopeEls.push(...Array.from(navEl.querySelectorAll('*')));
    }

    const fontSizes = new Set();
    const fontWeights = new Set();
    const borderRadii = new Set();
    const boxShadows = new Set();
    const sub12pxSamples = [];
    const smallTapTargetsSamples = [];
    const lowContrastSamples = [];
    let maxZ = 0;
    let zOver70 = 0;

    function isVisible(el) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0.5 && r.height > 0.5;
    }

    for (const el of scopeEls) {
      if (!isVisible(el)) continue;
      const cs = getComputedStyle(el);
      const rect = el.getBoundingClientRect();

      if (cs.zIndex && cs.zIndex !== 'auto') {
        const z = parseInt(cs.zIndex, 10);
        if (!Number.isNaN(z)) {
          if (z > maxZ) maxZ = z;
          if (z > 70) zOver70++;
        }
      }
      if (cs.borderRadius && cs.borderRadius !== '0px') borderRadii.add(cs.borderRadius);
      if (cs.boxShadow && cs.boxShadow !== 'none') boxShadows.add(cs.boxShadow);

      const hasDirectText = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent && n.textContent.trim().length > 0);
      if (hasDirectText) {
        fontSizes.add(cs.fontSize);
        fontWeights.add(cs.fontWeight);
        const fsPx = parseFloat(cs.fontSize);
        if (fsPx < 12) {
          sub12pxSamples.push({ tag: el.tagName.toLowerCase(), text: el.textContent.trim().slice(0, 32), fontSize: cs.fontSize });
        }
        // Contrast check (skip elements inside .tafsir-text gradients or disabled buttons)
        const isDisabled = el.disabled || el.getAttribute('aria-disabled') === 'true' || el.closest('[disabled],[aria-disabled="true"]');
        if (!isDisabled && parseFloat(cs.opacity) >= 0.9 && !cs.backgroundImage.includes('gradient')) {
          const fg = parseRgba(cs.color);
          const bg = effectiveBg(el);
          const ratio = contrast(blendOver(fg, bg), bg);
          const weightNum = parseInt(cs.fontWeight, 10) || 400;
          const isLarge = fsPx >= 24 || (fsPx >= 18.67 && weightNum >= 700);
          const req = isLarge ? 3.0 : 4.5;
          if (ratio < req) {
            lowContrastSamples.push({
              text: el.textContent.trim().slice(0, 36),
              ratio: Number(ratio.toFixed(2)),
              required: req,
              fg: cs.color,
              bg: 'rgb(' + Math.round(bg[0]) + ',' + Math.round(bg[1]) + ',' + Math.round(bg[2]) + ')'
            });
          }
        }
      }

      const tag = el.tagName.toUpperCase();
      const isInteractive = tag === 'BUTTON' || tag === 'A' || tag === 'SELECT' ||
        (tag === 'INPUT' && el.type !== 'checkbox' && el.type !== 'radio') ||
        el.getAttribute('role') === 'button' || el.classList.contains('toggle') ||
        el.tagName.toUpperCase() === 'SUMMARY';
      if (isInteractive) {
        const isInlineTextRef = el.classList.contains('tafsir-ayah-link') ||
          el.classList.contains('scholar-link') ||
          el.classList.contains('plans-privacy-link') ||
          !!el.closest('p');
        if (!isInlineTextRef && (rect.width < 43.5 || rect.height < 43.5)) {
          smallTapTargetsSamples.push({
            tag: el.tagName.toLowerCase() + (el.className ? '.' + String(el.className).split(' ').slice(0,2).join('.') : ''),
            text: (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 28),
            w: Math.round(rect.width),
            h: Math.round(rect.height)
          });
        }
      }
    }

    return {
      label,
      theme,
      width,
      height,
      horizontalOverflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      distinctFontSizes: fontSizes.size,
      fontSizesList: Array.from(fontSizes).sort((a, b) => parseFloat(a) - parseFloat(b)),
      sub12pxCount: sub12pxSamples.length,
      sub12pxSamples: sub12pxSamples.slice(0, 10),
      smallTapTargetsCount: smallTapTargetsSamples.length,
      smallTapTargetsSamples: smallTapTargetsSamples.slice(0, 12),
      distinctBorderRadii: borderRadii.size,
      distinctBoxShadows: boxShadows.size,
      distinctFontWeights: fontWeights.size,
      zIndexOver70Count: zOver70,
      maxZIndex: maxZ,
      lowContrastCount: lowContrastSamples.length,
      lowContrastSamples: lowContrastSamples.slice(0, 12)
    };
  }
`;

const widthsToTest = MODE === 'baseline' ? [360, 390, 430] : [360, 390, 430, 768, 1024, 1440];
const themesToTest = MODE === 'baseline' ? ['dark', 'light'] : ['light', 'dark', 'mono'];

const targetUrl = MODE === 'uikit' ? `${BASE_URL}/?autostart=1#/ui-kit` : `${BASE_URL}/?autostart=1`;

const runCodeScript = `async (page) => {
  await page.waitForFunction(() => typeof window.state !== 'undefined' && window.state && window.state.settings, { timeout: 15000 });
  await page.waitForTimeout(350);

  const results = [];
  const mode = ${JSON.stringify(MODE)};
  const themes = ${JSON.stringify(themesToTest)};
  const widths = ${JSON.stringify(widthsToTest)};

  const runInPage = async (label, theme, w, h) => {
    return await page.evaluate(({ label, theme, w, h }) => {
      ${IN_PAGE_INSPECTOR_FN}
      return inspectCurrentScreen(label, theme, w, h);
    }, { label, theme, w, h });
  };

  if (mode === 'uikit') {
    await page.evaluate(() => window.openUiKit && window.openUiKit());
    await page.waitForFunction(() => !!document.querySelector('#screen-ui-kit.active'), { timeout: 10000 });
    for (const theme of themes) {
      await page.evaluate((t) => window.setTheme && window.setTheme(t), theme);
      await page.waitForTimeout(120);
      for (const w of widths) {
        const h = w >= 1024 ? 900 : 844;
        await page.setViewportSize({ width: w, height: h });
        await page.waitForTimeout(80);
        results.push(await runInPage('ui-kit', theme, w, h));
      }
    }
  } else {
    const screens = [
      { name: 'dashboard', fn: 'goHome' },
      { name: 'settings', fn: 'openSettings' },
      { name: 'quran-detail', fn: 'openQuran', arg: 'q2' }
    ];
    for (const theme of themes) {
      await page.evaluate((t) => window.setTheme && window.setTheme(t), theme);
      await page.waitForTimeout(120);
      for (const sc of screens) {
        await page.evaluate(({ fn, arg }) => {
          if (typeof window[fn] === 'function') window[fn](arg);
        }, sc);
        await page.waitForTimeout(250);
        for (const w of widths) {
          await page.setViewportSize({ width: w, height: 844 });
          await page.waitForTimeout(80);
          results.push(await runInPage(sc.name, theme, w, 844));
        }
      }
    }
  }

  return 'DESIGN_LINT_RESULT::' + JSON.stringify(results);
}`;

const results: ScreenAuditMetrics[] = runPlaywrightAudit(targetUrl, runCodeScript);

if (JSON_OUT) {
  console.log(JSON.stringify(results, null, 2));
} else {
  console.log(`\n=== Computed Design Lint (${MODE}) ===`);
  for (const r of results) {
    console.log(
      `[${r.label} | ${r.theme} | ${r.width}x${r.height}] ` +
      `overflow=${r.horizontalOverflowPx}px | <12px=${r.sub12pxCount} | ` +
      `<44pxHit=${r.smallTapTargetsCount} | lowContrast=${r.lowContrastCount} | ` +
      `z>70=${r.zIndexOver70Count} | fs=${r.distinctFontSizes} | r=${r.distinctBorderRadii} | sh=${r.distinctBoxShadows}`
    );
    if (r.smallTapTargetsCount > 0 && MODE === 'uikit') {
      console.log('   smallHit:', r.smallTapTargetsSamples);
    }
    if (r.lowContrastCount > 0 && MODE === 'uikit') {
      console.log('   lowContrast:', r.lowContrastSamples);
    }
    if (r.sub12pxCount > 0 && MODE === 'uikit') {
      console.log('   sub12px:', r.sub12pxSamples);
    }
  }
}

if (MODE === 'uikit') {
  const failures = results.filter((r) =>
    r.horizontalOverflowPx > 0 ||
    r.sub12pxCount > 0 ||
    r.smallTapTargetsCount > 0 ||
    r.lowContrastCount > 0 ||
    r.zIndexOver70Count > 0
  );
  if (failures.length > 0) {
    console.error(`\nUI KIT DESIGN LINT FAILED (${failures.length} viewport/theme matrix checks had violations).`);
    process.exit(1);
  }
  console.log('\nUI KIT DESIGN LINT PASSED across all 6 widths × 3 themes (18 checks).');
}
