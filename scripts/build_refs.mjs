#!/usr/bin/env node
/**
 * scripts/build_refs.mjs — Offline citation index builder for Tafsir (RU & AR)
 * Emits /data/tafsir/refs/{ru,ar}/s<NNN>.json without modifying any sacred corpus file.
 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

function loadTafsirRefs() {
  const sandbox = { console, Math, JSON, Number, String, Array, Object, RegExp, module: { exports: {} } };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js/core/tafsir-refs.js'), 'utf8'), sandbox, { filename: 'js/core/tafsir-refs.js' });
  return sandbox.IqraTafsirRefs || sandbox.module.exports;
}

const TafsirRefs = loadTafsirRefs();

function buildForFile(filePath, lang) {
  const doc = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  const surah = Number(doc.surah);
  const fragments = Array.isArray(doc.fragments) ? doc.fragments : [];
  const outFragments = [];
  let refsCount = 0;

  for (const frag of fragments) {
    const text = String(frag.text || '');
    const refs = TafsirRefs.parseRefs(text, lang).map((r) => ({
      start: r.start,
      end: r.end,
      type: r.type,
      surah: r.surah,
      ayah_from: r.ayah_from,
      ayah_to: r.ayah_to
    }));

    // Verify 100% verbatim invariant
    const rendered = TafsirRefs.renderTextWithCitations(text, { lang });
    const stripped = TafsirRefs.stripCitationMarkup(rendered);
    if (stripped !== text) {
      throw new Error(`Verbatim invariant failed for ${lang} s${surah} fragment ${frag.id}`);
    }

    refsCount += refs.length;
    outFragments.push({
      fragment_id: frag.id,
      ayah_start: frag.ayah_start,
      ayah_end: frag.ayah_end,
      source_text_hash: TafsirRefs.computeSourceHash(text),
      refs
    });
  }

  return {
    schema_version: 1,
    surah,
    lang,
    total_fragments: outFragments.length,
    total_refs: refsCount,
    fragments: outFragments
  };
}

function run() {
  let totalFrags = 0;
  let totalRefs = 0;

  for (const lang of ['ru', 'ar']) {
    const srcDir = path.join(ROOT, 'data/tafsir', lang, 'ibn_kathir');
    const outDir = path.join(ROOT, 'data/tafsir/refs', lang);
    if (!fs.existsSync(srcDir)) continue;
    fs.mkdirSync(outDir, { recursive: true });

    const files = fs.readdirSync(srcDir).filter((f) => /^s\d{3}\.json$/.test(f)).sort();
    for (const fn of files) {
      const built = buildForFile(path.join(srcDir, fn), lang);
      fs.writeFileSync(path.join(outDir, fn), JSON.stringify(built, null, 2) + '\n', 'utf8');
      totalFrags += built.total_fragments;
      totalRefs += built.total_refs;
      console.log(`✓ refs/${lang}/${fn}: ${built.total_fragments} fragments, ${built.total_refs} verified refs`);
    }
  }

  // Also verify inline tafsirs.json + tafsir_fatiha.json RU & AR verbatim parity
  for (const rel of ['data/tafsirs_fatiha.json', 'data/tafsirs.json']) {
    const doc = JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
    for (const t of doc.tafsirs || []) {
      if (t.status === 'placeholder') continue;
      if (t.tafsir_text) {
        const renderedRu = TafsirRefs.renderTextWithCitations(t.tafsir_text, { lang: 'ru' });
        if (TafsirRefs.stripCitationMarkup(renderedRu) !== t.tafsir_text) {
          throw new Error(`Verbatim invariant failed for ${rel} ${t.surah}:${t.ayah} RU`);
        }
      }
      const arTxt = t.secondary_arabic_ibn_kathir && t.secondary_arabic_ibn_kathir.text;
      if (arTxt) {
        const renderedAr = TafsirRefs.renderTextWithCitations(arTxt, { lang: 'ar' });
        if (TafsirRefs.stripCitationMarkup(renderedAr) !== arTxt) {
          throw new Error(`Verbatim invariant failed for ${rel} ${t.surah}:${t.ayah} AR`);
        }
      }
    }
  }

  console.log(`\n✓ Built tafsir refs index: ${totalFrags} fragments, ${totalRefs} citation links, 100% verbatim invariant verified.`);
}

run();
