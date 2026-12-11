// Frame-rate benchmark: every view at every quality level, with vsync off so we see the real cost.
// Usage (with `npm run dev` running):  node tools/perf.mjs [label]
// env: URL, W, H, DPR (defaults match Steve's laptop: 1536x760 CSS px at 250% scaling), VIEWS, QS, SECS
import { chromium } from 'playwright-core';

const label = process.argv[2] || 'run';
const base = process.env.URL || 'http://127.0.0.1:5210/';
const W = +(process.env.W || 1536), H = +(process.env.H || 760), DPR = +(process.env.DPR || 2.5);
const VIEWS = (process.env.VIEWS || 'wide,front,interior,bed,town,streets,hall,tower').split(',');
const QS = (process.env.QS || 'low,medium,high').split(',');
const SECS = +(process.env.SECS || 3);
// the bed view: standing in the main room looking through the arch into the sleeping pod
const SPECIAL = { bed: { walk: [0.3, -2.4, -1.18, -0.2] }, hall: { inside: 'hearth' }, tower: { inside: 'stargazer' },
  // round 6: the Assembly Bell (jelly 2) and the tunnel
  gallery: { gallery: 'assembly' }, council: { inside: 'council' } };

const browser = await chromium.launch({
  channel: process.env.CHANNEL || 'msedge', headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit', ...(process.env.IGPU ? ['--force_low_power_gpu'] : [])],
});
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR });
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));

const rows = [];
for (const q of QS) {
  await page.goto(`${base}?shot&sync&q=${q}`);
  await page.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 180000 });
  const gpu = await page.evaluate(() => window.__app.gpu?.() || '?');
  if (q === QS[0]) console.log(`GPU: ${gpu}  viewport ${W}x${H} @${DPR}x`);
  for (const v of VIEWS) {
    const sp = SPECIAL[v];
    if (sp?.walk) await page.evaluate((w) => window.__app.walk(...w), sp.walk);
    else if (sp?.inside) await page.evaluate((id) => { // just inside a district building's door, looking in
      const b = window.__app.building(id), [cx, , cz] = b.center, [dx, , dz] = b.door, l = Math.hypot(dx - cx, dz - cz);
      const vx = (dx - cx) / l, vz = (dz - cz) / l;
      window.__app.walk(cx + vx * l * 0.55, cz + vz * l * 0.55, Math.atan2(vx, vz), -0.1, b.base + 0.3);
    }, sp.inside);
    else if (sp?.gallery) await page.evaluate((id) => { // the Assembly Hall's back gallery, looking across the tiers
      const b = window.__app.building(id), [cx, , cz] = b.center, [dx, , dz] = b.door, l = Math.hypot(dx - cx, dz - cz);
      const vx = (dx - cx) / l, vz = (dz - cz) / l;
      window.__app.walk(cx - vx * 12.2 + vz * 2, cz - vz * 12.2 - vx * 2, Math.atan2(-vx, -vz) + 0.15, -0.12, b.base + 2.6);
    }, sp.gallery);
    else await page.evaluate((k) => window.__app.view(k), v);
    await page.waitForFunction(() => window.__app.switching?.() !== true, null, { timeout: 60000 }); // a jelly's town still building
    await page.waitForTimeout(1500); // let shaders compile and shadows settle
    const r = await page.evaluate(async (secs) => {
      const t = []; let last = performance.now(); const end = last + secs * 1000;
      while (performance.now() < end) { await new Promise(requestAnimationFrame); const n = performance.now(); t.push(n - last); last = n; }
      t.sort((a, b) => a - b);
      const med = t[Math.floor(t.length / 2)], p95 = t[Math.floor(t.length * 0.95)];
      return { fps: +(1000 / med).toFixed(0), ms: +med.toFixed(1), p95: +p95.toFixed(1), ...window.__app.info() };
    }, SECS);
    rows.push({ q, view: v, ...r });
    console.log(`${q.padEnd(6)} ${v.padEnd(9)} ${String(r.fps).padStart(4)} fps  ${String(r.ms).padStart(5)} ms (p95 ${r.p95})  calls ${r.calls}  tris ${r.tris}  tex ${r.textures}  progs ${r.programs}  lights ${r.lights ?? '-'}`);
  }
}
console.log(`\n| quality | view | fps | frame ms | draw calls | triangles |\n|---|---|---|---|---|---|`);
for (const r of rows) console.log(`| ${r.q} | ${r.view} | ${r.fps} | ${r.ms} | ${r.calls} | ${(r.tris / 1000).toFixed(0)}k |`);
if (logs.length) console.log('\nconsole errors:\n' + logs.slice(0, 20).join('\n'));
await browser.close();
