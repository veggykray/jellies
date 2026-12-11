// Round 5 screenshots: every district interior (both floors of the towers), the worst glow spots up close,
// and a few outdoor views. Usage (with `npm run dev` running): node tools/round5.mjs <outDir> [ids...]
// env: Q (quality, default high), W, H
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] || 'shots/round5', only = process.argv.slice(3);
mkdirSync(out, { recursive: true });
const base = process.env.URL || 'http://127.0.0.1:5210/';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +(process.env.W || 1600), height: +(process.env.H || 900) } });
const logs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(m.type() + ': ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.stack));
await page.goto(`${base}?shot&q=${process.env.Q || 'high'}`);
await page.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 180000 });
const snap = async (name, fn, args, wait = 2200) => {
  await page.evaluate(fn, args);
  await page.waitForTimeout(wait);
  await page.screenshot({ path: `${out}/${name}.png` });
  const info = await page.evaluate(() => ({ ...window.__app.info(), active: window.__app.activeInterior() }));
  console.log(name, JSON.stringify(info));
};
const walk = ([x, z, yaw, pitch, y]) => window.__app.walk(x, z, yaw, pitch, y);
const want = (n) => !only.length || only.includes(n);
const ids = ['lookout', 'brood', 'workshop', 'stargazer', 'elder', 'hearth', 'lampkeeper', 'nursery', 'hermit', 'rookery', 'weaver', 'trading'];
for (const id of ids) {
  if (!want(id) && !want('glow-' + id)) continue;
  const b = await page.evaluate((id) => window.__app.building(id), id);
  const [cx, , cz] = b.center, [dx, , dz] = b.door;
  let vx = dx - cx, vz = dz - cz; const l = Math.hypot(vx, vz); vx /= l; vz /= l;
  const R = l - 0.3;
  if (want(id)) {
    const sx = cx + vx * R * 0.62 + vz * R * 0.15, sz = cz + vz * R * 0.62 - vx * R * 0.15;
    await snap(`${id}`, walk, [sx, sz, Math.atan2(vx, vz) - 0.15, -0.12, b.base + 0.3]);
    // a second angle: from the back of the room looking toward the door side
    await snap(`${id}-b`, walk, [cx - vx * R * 0.45 - vz * R * 0.2, cz - vz * R * 0.45 + vx * R * 0.2, Math.atan2(-vx, -vz) + 0.3, -0.2, b.base + 0.3]);
    if (b.type === 'tower') await snap(`${id}-upper`, walk, [cx + vx * R * 0.5, cz + vz * R * 0.5, Math.atan2(vx, vz) + 0.25, -0.22, b.base + b.H1 + 0.3]);
  }
  // the worst glow offender: face the great lamp from close up (the feedback screenshot)
  if (id === 'lampkeeper' && (want('glow-lampkeeper') || want(id)))
    await snap('glow-lampkeeper', walk, [cx + vx * 1.7, cz + vz * 1.7, Math.atan2(vx, vz), -0.05, b.base + b.H1 + 0.3]);
  if (id === 'hearth' && (want('glow-hearth') || want(id)))
    await snap('glow-hearth', walk, [cx + vx * 2.4, cz + vz * 2.4, Math.atan2(vx, vz), -0.25, b.base + 0.3]);
}
for (const v of ['interior', 'bed', 'front', 'streets', 'town', 'wide']) if (want(v)) {
  if (v === 'bed') await snap(v, walk, [0.3, -2.4, -1.18, -0.2]);
  else await snap(v, (k) => window.__app.view(k), v);
}
console.log(JSON.stringify(await page.evaluate(() => window.__app.interiorStats())));
console.log(logs.slice(0, 20).join('\n'));
await browser.close();
