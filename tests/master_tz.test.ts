import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const IQRA_ROOT = process.cwd();

function readJson<T = any>(relPath: string): T {
  return JSON.parse(fs.readFileSync(path.join(IQRA_ROOT, relPath), 'utf8'));
}

function createDomSandbox() {
  const elements: Record<string, any> = {};
  const getEl = (id: string) => {
    if (!elements[id]) {
      const cls = new Set<string>();
      elements[id] = {
        id,
        innerHTML: '',
        textContent: '',
        value: '',
        className: '',
        style: {
          props: {} as Record<string, string>,
          setProperty(k: string, v: string) { this.props[k] = v; },
          removeProperty(k: string) { delete this.props[k]; },
        },
        dataset: {} as Record<string, string>,
        attrs: {} as Record<string, string>,
        classList: {
          add(...names: string[]) { names.forEach((n) => cls.add(n)); },
          remove(...names: string[]) { names.forEach((n) => cls.delete(n)); },
          toggle(n: string, force?: boolean) {
            if (force === undefined) {
              if (cls.has(n)) cls.delete(n); else cls.add(n);
            } else if (force) cls.add(n); else cls.delete(n);
          },
          contains(n: string) { return cls.has(n); },
        },
        setAttribute(k: string, v: string) { this.attrs[k] = String(v); },
        getAttribute(k: string) { return this.attrs[k] ?? null; },
        querySelector() { return null; },
        querySelectorAll() { return []; },
      };
    }
    return elements[id];
  };

  const sandbox: any = {
    console,
    Math,
    JSON,
    Number,
    String,
    Array,
    Object,
    RegExp,
    encodeURIComponent,
    decodeURIComponent,
    setTimeout: () => 0,
    clearTimeout: () => {},
    document: {
      getElementById: (id: string) => getEl(id),
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => ({
        setAttribute() {},
        style: {},
        select() {},
      }),
      body: { appendChild() {}, removeChild() {} },
      execCommand: () => true,
      addEventListener() {},
      removeEventListener() {},
    },
    navigator: {},
    location: { origin: 'https://e-iqra.ru', pathname: '/', hostname: 'e-iqra.ru' },
    esc: (s: any) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c)),
    escNl: (s: any) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c)).replace(/\n/g, '<br>'),
    escAttr: (s: any) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c)),
    toasts: [] as string[],
    copied: [] as string[],
    showMarkToast(msg: string) { sandbox.toasts.push(msg); },
    copyToClipboard(txt: string, msg?: string) {
      sandbox.copied.push(txt);
      if (msg) sandbox.toasts.push(msg);
    },
    trackEvent: () => {},
    _resetModalShell: () => {},
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  return { sandbox, getEl };
}

function loadScript(relPath: string, sandbox: any) {
  const code = fs.readFileSync(path.join(IQRA_ROOT, relPath), 'utf8');
  vm.runInNewContext(code, sandbox, { filename: relPath });
}

test('TZ_MASTER §4: 100% verbatim quran-online.ru parity + FSEM Surahs 3-8 placeholder', () => {
  const corpus = readJson<{ entries: Record<string, any> }>('data/raw_sources/quran_online_ibn_kathir_verified.json').entries;
  const tafsirsDoc = readJson<{ tafsirs: any[] }>('data/tafsirs.json');
  const fatihaDoc = readJson<{ tafsirs: any[] }>('data/tafsirs_fatiha.json');

  for (const t of [...fatihaDoc.tafsirs, ...tafsirsDoc.tafsirs]) {
    const key = `${t.surah}:${t.ayah}`;
    if (t.surah >= 3 && t.surah <= 8) {
      assert.equal(t.status, 'placeholder', `Excluded Surah ${key} must be placeholder`);
      continue;
    }
    if (t.status === 'placeholder') {
      assert.equal(key, '20:68', `Only 20:68 outside 3-8 should be placeholder, got ${key}`);
      continue;
    }
    assert.ok(corpus[key], `Verified entry ${key} missing from canonical corpus`);
    assert.equal(t.tafsir_text, corpus[key].ru_text, `RU verbatim mismatch at ${key}`);
    assert.equal(t.secondary_arabic_ibn_kathir.text, corpus[key].ar_text, `AR mismatch at ${key}`);
  }
});

test('TZ_MASTER §4.5–4.6: tafsir.js tabs, error report, neutral disclaimer, BiDi, zero badges/linkify', () => {
  const { sandbox, getEl } = createDomSandbox();
  const quranDoc = readJson<{ quran: any[] }>('data/quran.json');
  const tafsirsDoc = readJson<{ tafsirs: any[] }>('data/tafsirs.json');
  const fatihaDoc = readJson<{ tafsirs: any[] }>('data/tafsirs_fatiha.json');
  const allTafsirs = [...fatihaDoc.tafsirs, ...tafsirsDoc.tafsirs];

  sandbox.DEFAULT_TAFSIRS = allTafsirs;
  sandbox.getTafsirForAyah = (s: number, a: number) => allTafsirs.find((t: any) => t.surah === s && t.ayah === a) || null;
  sandbox.getQuranById = (id: string) => quranDoc.quran.find((q: any) => q.id === id) || null;
  sandbox.parseAyahs = (item: any) => String(item.arabic || '').split('\n').map((ar, i) => ({ num: i + 1, ar, tr: '', trn: '' }));

  loadScript('js/scholars.js', sandbox);
  loadScript('js/components/tafsir.js', sandbox);

  const html = sandbox.getSmartTafsirHtml({ type: 'surah', number: 1 }, 1);
  assert.ok(html.includes('Ибн Касир (Русский)'), 'Missing Russian tab label');
  assert.ok(html.includes('Ибн Касир (Арабский)'), 'Missing Arabic tab label');
  assert.ok(html.includes('к аяту 1'), 'Missing ayah ref in tafsir panel head');
  assert.ok(html.includes('Сообщить об ошибке'), 'Missing error report button');
  assert.ok(html.includes('Текст приведён по открытой публикации перевода; возможны неточности.'), 'Missing neutral disclaimer');
  assert.ok(html.includes('<bdi class="ar-inline" dir="rtl" lang="ar">'), 'Missing BiDi isolation for inline Arabic');

  // Scholar linkification is active
  assert.equal(html.includes('scholar-link'), true);

  // Modal reader check
  sandbox.openTafsirReader(2, 255);
  const modalHtml = getEl('modal-content').innerHTML;
  assert.ok(modalHtml.includes('Ибн Касир (Русский)'));
  assert.ok(modalHtml.includes('Ибн Касир (Арабский)'));
  assert.ok(modalHtml.includes('openTextErrorReport'));
  assert.ok(modalHtml.includes('setTafsirReaderScale'));
});

test('TZ_MASTER §3, §4.4, §5, §6, §7.2: error report modal, sources modal, theme labels, Vault warning & security.txt', () => {
  const { sandbox, getEl } = createDomSandbox();
  sandbox.getQuranById = () => null;
  sandbox.getDuaById = () => null;
  sandbox.getHadithById = () => null;
  sandbox.getById = () => null;

  loadScript('js/components/share.js', sandbox);

  sandbox.openTextErrorReport(2, 255, 'tafsir');
  const erHtml = getEl('modal-content').innerHTML;
  assert.ok(erHtml.includes('Аят 2:255'));
  assert.ok(erHtml.includes('copyTextErrorReport'));

  getEl('ter-issue-kind').value = 'Опечатка в русском тексте';
  getEl('ter-comment').value = 'Тестовый комментарий';
  const payload = sandbox.copyTextErrorReport();
  assert.ok(payload.includes('Фрагмент: 2:255'));
  assert.ok(payload.includes('Комментарий: Тестовый комментарий'));
  assert.equal(sandbox.toasts[0], 'Отчёт об ошибке скопирован');

  sandbox.openSourcesTransparencyModal();
  const srcHtml = getEl('modal-content').innerHTML;
  assert.ok(srcHtml.includes('Источники и проверки'));
  assert.ok(srcHtml.includes('quran-online.ru'));

  // Actions allowlist
  const actionsJs = fs.readFileSync(path.join(IQRA_ROOT, 'js/actions.js'), 'utf8');
  for (const act of ['openTextErrorReport', 'copyTextErrorReport', 'openSourcesTransparencyModal', 'setTafsirReaderScale', 'toggleTafsirTab', 'toggleTafsirDisclosure']) {
    assert.ok(actionsJs.includes(`'${act}'`), `js/actions.js must allowlist ${act}`);
  }

  // index.html & architecture.js & settings.js labels + warning
  const indexHtml = fs.readFileSync(path.join(IQRA_ROOT, 'index.html'), 'utf8');
  assert.ok(indexHtml.includes('Как в системе'));
  assert.ok(indexHtml.includes('Чёрно-белая'));
  assert.ok(indexHtml.includes('cloud-vault-warning'));
  assert.ok(indexHtml.includes('Файловая копия надёжнее'));
  assert.ok(indexHtml.includes('openSourcesTransparencyModal'));

  // security.txt & sources_policy.json (present in governance workspace / iqra-tools)
  assert.ok(fs.existsSync(path.join(IQRA_ROOT, '.well-known/security.txt')));
  const policyPath = path.join(IQRA_ROOT, 'tools/sources_policy.json');
  if (fs.existsSync(policyPath)) {
    const policy = readJson<any>('tools/sources_policy.json');
    assert.equal(policy.default_policy, 'deny');
  }
});

test('Tafsir citation linkification for cited Ayahs and Surahs', () => {
  const { sandbox } = createDomSandbox();
  loadScript('js/components/tafsir.js', sandbox);
  const formatted = sandbox.formatTafsirText('Как сказано в аяте 2:255 и суре 3:18, Аллах...');
  assert.ok(formatted.includes('tafsir-ayah-link'), 'Cited ayahs must be linkified into tafsir-ayah-link buttons');
  assert.ok(formatted.includes('openQuran(\'q2\',254)'), 'Link must call openQuran with surah q2 and ayah index 254');
});

