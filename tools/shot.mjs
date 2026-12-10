// Headless Edge screenshots (real GPU via ANGLE/D3D11), adapted from Hebbleford's tools/shot.mjs.
// Usage (with `npm run dev` running):
//   node tools/shot.mjs shots front roof wide            preset views
//   node tools/shot.mjs shots name=px,py,pz,tx,ty,tz     custom orbit camera
//   node tools/shot.mjs shots walk:name=x,z,yaw,pitch    first-person
// env: URL (default http://127.0.0.1:5210/), W, H, Q (quality: low|medium|high), WAIT (ms)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';

const [out = 'shots', ...views] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const base = process.env.URL || 'http://127.0.0.1:5210/';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +(process.env.W || 1600), height: +(process.env.H || 900) } });
const logs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(m.type() + ': ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.stack));
const t0 = Date.now();
await page.goto(`${base}?shot&q=${process.env.Q || 'high'}${process.env.X ? '&' + process.env.X : ''}`);
try { await page.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 180000 }); }
catch { console.log('TIMEOUT\n' + logs.join('\n')); await browser.close(); process.exit(1); }
console.log('loaded in', ((Date.now() - t0) / 1000).toFixed(1), 's');
for (const v of views.length ? views : ['front']) {
  let name = v;
  if (v.startsWith('walk:')) {
    const [n, spec] = v.slice(5).split('='); name = n;
    const [x, z, yaw, pitch] = spec.split(',').map(Number);
    await page.evaluate(([x, z, yaw, pitch]) => window.__app.walk(x, z, yaw, pitch), [x, z, yaw, pitch || 0]);
  } else if (v.includes('=')) {
    const [n, spec] = v.split('='); name = n;
    const c = spec.split(',').map(Number);
    await page.evaluate((c) => window.__app.cam(...c), c);
  } else {
    await page.evaluate((k) => window.__app.view(k), v);
  }
  await page.waitForTimeout(+(process.env.WAIT || 1800));
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log(name, JSON.stringify(await page.evaluate(() => window.__app.info())));
}
if (process.env.PERF) {
  const r = await page.evaluate(async () => { const t = []; let last = performance.now(); for (let i = 0; i < 120; i++) { await new Promise(requestAnimationFrame); const n = performance.now(); t.push(n - last); last = n; } t.sort((a, b) => a - b); return { median: t[60].toFixed(1), p95: t[114].toFixed(1) }; });
  console.log('perf ms/frame', JSON.stringify(r));
}
console.log(logs.slice(0, 30).join('\n'));
await browser.close();
