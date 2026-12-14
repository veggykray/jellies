// Round 14: what do the residents cost? Same page, same view, median frame time with the residents (the crowd's
// one batched draw and its contact shadows) shown and hidden, alternating (A B A B) so the GPU's clock state affects
// both alike. vsync off, ?sync on. Also reports their CPU time per frame (walking, paths, LOD and matrices).
// Usage (with `npm run dev` running):  node tools/rescost.mjs   env: Q (default medium), VIEWS, SECS
import { chromium } from 'playwright-core';
const Q = process.env.Q || 'medium', SECS = +(process.env.SECS || 2.5);
const VIEWS = (process.env.VIEWS || 'all,front,town,streets,assembly,assemblyHall,templePlaza,playPlaza,bazaarSquare,marketLane,growingCourt,hatchery,offering,inTunnel,tunnel7').split(',');
const browser = await chromium.launch({ channel: 'msedge', headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const page = await (await browser.newContext({ viewport: { width: 1536, height: 760 }, deviceScaleFactor: 2.5 })).newPage();
await page.goto(`http://127.0.0.1:5210/?shot&sync&q=${Q}`);
await page.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 180000 });
await page.evaluate(() => { window.__app.motion.reduce = false; });
const set = (on) => page.evaluate((on) => window.__app.setResidentsShown(on), on);
const measure = () => page.evaluate(async (secs) => {
  const t = [], sim = []; let last = performance.now(); const end = last + secs * 1000;
  while (performance.now() < end) { await new Promise(requestAnimationFrame); const n = performance.now(); t.push(n - last); last = n; sim.push(window.__app.residents.stats.cpuMs ?? 0); }
  t.sort((a, b) => a - b); sim.sort((a, b) => a - b);
  const rs = window.__app.residents.stats;
  return { ms: t[Math.floor(t.length / 2)], sim: sim[Math.floor(sim.length / 2)], shown: rs.visible, rtris: rs.tris, ...window.__app.info() };
}, SECS);
console.log(`quality ${Q}; median frame ms, residents shown vs hidden (2 rounds each)`);
let worst = 0, worstV = '';
for (const v of VIEWS) {
  await page.evaluate((k) => window.__app.view(k), v);
  await page.waitForFunction(() => window.__app.switching?.() !== true, null, { timeout: 90000 });
  await page.evaluate(() => window.__app.residents.buildAllGrids());
  await page.waitForTimeout(2000);
  const on = [], off = []; let ci = null, co = null;
  for (let r = 0; r < 2; r++) {
    await set(true); await page.waitForTimeout(200); const a = await measure(); on.push(a.ms); ci = a;
    await set(false); await page.waitForTimeout(200); const b = await measure(); off.push(b.ms); co = b;
  }
  await set(true);
  const avg = (x) => x.reduce((s, y) => s + y, 0) / x.length, d = avg(on) - avg(off); if (d > worst) { worst = d; worstV = v; }
  console.log(`${v.padEnd(13)} on ${avg(on).toFixed(2)} ms  off ${avg(off).toFixed(2)} ms  cost ${d >= 0 ? '+' : ''}${d.toFixed(2)} ms   shown ${ci.shown} (${(ci.rtris / 1000).toFixed(1)}k tris)  cpu ${ci.sim.toFixed(2)} ms   calls ${co.calls} -> ${ci.calls}  tris ${co.tris} -> ${ci.tris}`);
}
console.log(`worst cost ${worst.toFixed(2)} ms (${worstV})`);
await browser.close();
