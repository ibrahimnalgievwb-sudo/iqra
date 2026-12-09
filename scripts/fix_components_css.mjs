import fs from 'node:fs';

const file = 'css/components.css';
let content = fs.readFileSync(file, 'utf8');

// Replace font-size < 12px
content = content.replace(/font-size\s*:\s*(?:10|11)(?:\.\d+)?px/gi, 'font-size: var(--fs-xs)');
content = content.replace(/font-size\s*:\s*9(?:\.\d+)?px/gi, 'font-size: var(--fs-xs)');

// Replace z-index > 70
content = content.replace(/z-index\s*:\s*(?:[8-9]\d{1,4}|[1-9]\d{3,5})\b/gi, 'z-index: var(--z-toast)');

fs.writeFileSync(file, content, 'utf8');
console.log('components.css cleaned successfully.');
