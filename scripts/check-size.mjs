// Fails when the JavaScript needed to open the app grows past the budget (gzipped).
// Counts the entry script and every module it preloads, as listed in dist/index.html.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { join } from 'node:path';

const BUDGET_KB = Number(process.env.FIRST_LOAD_BUDGET_KB ?? 140);
const dist = 'dist';
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const files = [...html.matchAll(/(?:src|href)="\.?\/?(assets\/[^"]+\.js)"/g)].map((m) => m[1]);
let total = 0;
for (const f of files) {
  const kb = gzipSync(readFileSync(join(dist, f))).length / 1024;
  total += kb;
  console.log(`${kb.toFixed(1).padStart(7)} KB  ${f}`);
}
console.log(`${total.toFixed(1).padStart(7)} KB  first load (gzipped), budget ${BUDGET_KB} KB`);
if (total > BUDGET_KB) {
  console.error(`First-load JavaScript is ${(total - BUDGET_KB).toFixed(1)} KB over budget.`);
  process.exit(1);
}
