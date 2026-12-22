// Initial-bundle budget (RNF-05): the JS and CSS that firebase/dist/hub/index.html loads before any lazy chunk
// (entry script, modulepreloads, stylesheets) must stay under 300 KB gzip. Run after `npm run build`.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const BUDGET_BYTES = 300 * 1024;
const dist = join(import.meta.dirname, '..', 'firebase', 'dist', 'hub');

let html: string;
try {
  html = readFileSync(join(dist, 'index.html'), 'utf8');
} catch {
  console.error('✗ firebase/dist/hub/index.html not found. Run `npm run build` first.');
  process.exit(1);
}

const assets = new Set<string>();
for (const match of html.matchAll(/<(?:script|link)\b[^>]*?(?:src|href)="\/(assets\/[^"]+\.(?:js|css))"/g)) {
  if (match[1]) assets.add(match[1]);
}
if (assets.size === 0) {
  console.error('✗ No assets found in firebase/dist/hub/index.html.');
  process.exit(1);
}

let total = 0;
for (const asset of [...assets].sort()) {
  const size = gzipSync(readFileSync(join(dist, asset)), { level: 9 }).length;
  total += size;
  console.log(`  ${(size / 1024).toFixed(1).padStart(7)} KB  ${asset}`);
}

const line = `${(total / 1024).toFixed(1)} KB gzip of ${BUDGET_BYTES / 1024} KB`;
if (total > BUDGET_BYTES) {
  console.error(`✗ Initial bundle is ${line} (RNF-05). Split the new code into a lazy chunk.`);
  process.exit(1);
}
console.log(`✓ Initial bundle: ${line}.`);
