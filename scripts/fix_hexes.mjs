import fs from 'node:fs';
import path from 'node:path';

const cssDir = 'css';
const files = fs.readdirNames ? [] : fs.readdirSync(cssDir).filter(f => f.endsWith('.css')).map(f => path.join(cssDir, f));

for (const file of files) {
  let content = fs.readFileSync(file, 'utf8');
  if (file.includes('tokens.css')) continue;

  // Replace common raw hexes with semantic variables
  content = content.replace(/#1c1917\b/gi, 'var(--btn-text)');
  content = content.replace(/#ff4d4d\b/gi, 'var(--danger-bright)');
  content = content.replace(/#0a0a0a\b/gi, 'var(--btn-ink-dark)');
  content = content.replace(/#c96a5a\b/gi, 'var(--danger-soft)');
  content = content.replace(/#7cff7c\b/gi, 'var(--debug-fg)');
  content = content.replace(/#7d5a0b\b/gi, 'var(--gold-text-shade)');
  content = content.replace(/#e2c063\b/gi, 'var(--tafsir-gold-soft)');
  content = content.replace(/#000000\b/gi, 'var(--black)');
  content = content.replace(/#000\b/gi, 'var(--black)');

  fs.writeFileSync(file, content, 'utf8');
}
console.log('Hex cleanup complete.');
