// Round 13: what do the new cloud layers cost? Same page, same view, frame time with the mid wisps and the high
// cirrus shown and hidden, alternating (A B A B) so the GPU's clock state affects both alike. vsync off, ?sync on.
// Usage (with `npm run dev` running):  node tools/cloudcost.mjs   env: Q (default medium), VIEWS, SECS
import { chromium } from 'playwright-core';
const Q = process.env.Q || 'medium', SECS = +(process.env.SECS || 2.5);
const VIEWS = (process.env.VIEWS || 'all,front,offering,hatchery,plaza,assembly,inTunnel2,tunnel7,jellies,wide').split(',');
const browser = await chromium.launch({ channel: 'msedge', headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const page = await (await browser.newContext({ viewport: { width: 1536, height: 760 }, deviceScaleFactor: 2.5 })).newPage();
await page.goto(`http://127.0.0.1:5210/?shot&sync&q=${Q}`);
await page.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 180000 });
await page.evaluate(() => { window.__app.motion.reduce = false; });
const set = (on) => page.evaluate((on) => { for (const n of ['cloudWisps', 'cloudHigh']) window.__app.scene.getObjectByName(n).visible = on; }, on);
const measure = () => page.evaluate(async (secs) => {
  const t = []; let last = performance.now(); const end = last + secs * 1000;
  while (performance.now() < end) { await new Promise(requestAnimationFrame); const n = performance.now(); t.push(n - last); last = n; }
  t.sort((a, b) => a - b); return { ms: t[Math.floor(t.length / 2)], ...window.__app.info() };
}, SECS);
console.log(`quality ${Q}; median frame ms, new cloud layers on vs off (2 rounds each)`);
let worst = 0;
for (const v of VIEWS) {
  await page.evaluate((k) => window.__app.view(k), v);
  await page.waitForFunction(() => window.__app.switching?.() !== true, null, { timeout: 90000 });
  await page.waitForTimeout(1500);
  const on = [], off = []; let ci = null, co = null;
  for (let r = 0; r < 2; r++) {
    await set(true); await page.waitForTimeout(200); const a = await measure(); on.push(a.ms); ci = a;
    await set(false); await page.waitForTimeout(200); const b = await measure(); off.push(b.ms); co = b;
  }
  await set(true);
  const avg = (x) => x.reduce((s, y) => s + y, 0) / x.length, d = avg(on) - avg(off); worst = Math.max(worst, d);
  console.log(`${v.padEnd(10)} on ${avg(on).toFixed(2)} ms  off ${avg(off).toFixed(2)} ms  cost ${d >= 0 ? '+' : ''}${d.toFixed(2)} ms   calls ${co.calls} -> ${ci.calls}  tris ${co.tris} -> ${ci.tris}`);
}
console.log(`worst cost ${worst.toFixed(2)} ms`);
await browser.close();
