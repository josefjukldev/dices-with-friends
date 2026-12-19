// Runs Lighthouse (mobile) against the built app in dist/ and fails below the floors in
// 07_architecture_and_tech.md. Needs `npm run build` first. CHROMIUM_PATH overrides the browser.
import { spawn } from 'node:child_process';
import lighthouse from 'lighthouse';
import { launch } from 'chrome-launcher';

const PORT = 4174;
const MIN = { performance: 0.9, accessibility: 0.9, 'best-practices': 0.9 };

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' });
const stop = () => server.kill();
process.on('exit', stop);

async function waitUp() {
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(`http://localhost:${PORT}/`)).ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('preview server did not start');
}

let chrome;
let failed = false;
try {
  await waitUp();
  chrome = await launch({
    chromePath: process.env.CHROMIUM_PATH || undefined,
    chromeFlags: ['--headless', '--no-sandbox']
  });
  const result = await lighthouse(`http://localhost:${PORT}/`, {
    port: chrome.port,
    output: 'json',
    onlyCategories: Object.keys(MIN)
  });
  for (const [id, min] of Object.entries(MIN)) {
    const score = result.lhr.categories[id].score ?? 0;
    const ok = score >= min;
    if (!ok) failed = true;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${id}: ${Math.round(score * 100)} (min ${min * 100})`);
  }
} finally {
  await chrome?.kill();
  stop();
}
process.exit(failed ? 1 : 0);
