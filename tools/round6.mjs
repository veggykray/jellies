// Round 6 screenshots: both jellies with the tunnel, inside the tunnel, the Assembly Bell's plaza and
// hall, and every building's interior in jelly 2. Usage (with `npm run dev` running):
//   node tools/round6.mjs <outDir> [names...]      env: Q (quality, default high), W, H
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] || 'shots/round6', only = process.argv.slice(3);
mkdirSync(out, { recursive: true });
const base = process.env.URL || 'http://127.0.0.1:5210/';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +(process.env.W || 1600), height: +(process.env.H || 900) } });
const logs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(m.type() + ': ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.stack));
await page.goto(`${base}?shot&q=${process.env.Q || 'high'}`);
await page.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 180000 });
const want = (n) => !only.length || only.includes(n);
const snap = async (name, fn, args, wait = 2200) => {
  if (!want(name)) return;
  await page.evaluate(fn, args);
  await page.waitForTimeout(wait);
  await page.screenshot({ path: `${out}/${name}.png` });
  const info = await page.evaluate(() => ({ ...window.__app.info(), jelly: window.__app.activeJelly(), active: window.__app.activeInterior() }));
  console.log(name, JSON.stringify(info));
};
const view = (k) => window.__app.view(k);
const walk = ([x, z, yaw, pitch, y]) => window.__app.walk(x, z, yaw, pitch, y);
// outside: both jellies, the tunnel from outside and inside
await snap('jellies', view, 'jellies', 3000);
await snap('tunnel', view, 'tunnel', 3000);
await snap('in-tunnel', view, 'inTunnel', 3000);
// walk the tunnel: at the jelly-1 door, the middle, and arriving at jelly 2
const T = await page.evaluate(() => { const t = window.__app.tunnels[0]; return { a: t.a.door.toArray(), b: t.b.door.toArray(), ad: t.a.dir.toArray(), bd: t.b.dir.toArray() }; });
const yawTo = (from, to) => Math.atan2(-(to[0] - from[0]), -(to[2] - from[2]));
{ const p = [T.a[0] - T.ad[0] * 3, T.a[2] - T.ad[2] * 3]; await snap('tunnel-door-j1', walk, [p[0], p[1], yawTo([p[0], 0, p[1]], T.b), 0.05, T.a[1] + 0.5], 3500); }
{ const m = [(T.a[0] + T.b[0]) / 2, (T.a[2] + T.b[2]) / 2]; await snap('tunnel-walk', walk, [m[0] - (T.b[0] - T.a[0]) * 0.2, m[1] - (T.b[2] - T.a[2]) * 0.2, yawTo(T.a, T.b), 0.0, T.a[1]], 3500); }
// jelly 2: wait until its town is ready
await page.evaluate(() => window.__app.ensureTown(1));
await page.waitForTimeout(1500);
{ const p = [T.b[0] + T.bd[0] * 5, T.b[2] + T.bd[2] * 5]; await snap('tunnel-door-j2', walk, [p[0], p[1], yawTo([p[0], 0, p[1]], T.a), 0.05, T.b[1] + 0.5], 3500); }
await snap('assembly', view, 'assembly', 3500);
await snap('plaza', view, 'plaza', 3500);
await snap('hall', view, 'assemblyHall', 3500);
// the hall from inside, walking: from the aisle mouth and from the gallery
{ const b = await page.evaluate(() => window.__app.building('assembly'));
  const [cx, , cz] = b.center, [dx, , dz] = b.door; let vx = dx - cx, vz = dz - cz; const l = Math.hypot(vx, vz); vx /= l; vz /= l;
  await snap('hall-aisle', walk, [cx + vx * 9, cz + vz * 9, Math.atan2(vx, vz), 0.12, b.base + 0.3], 3500);
  await snap('hall-gallery', walk, [cx - vx * 12.2 + vz * 2, cz - vz * 12.2 - vx * 2, Math.atan2(-vx, -vz) + 0.15, -0.12, b.base + 2.6], 3500);
  await snap('hall-dais', walk, [cx - vx * 4.6, cz - vz * 4.6, Math.atan2(-vx, -vz), -0.05, b.base + 0.8], 3500);
}
for (const id of ['spire', 'cloakroom', 'greeting', 'scribes', 'archive', 'council', 'refectory']) {
  if (!want(id)) continue;
  const b = await page.evaluate((id) => window.__app.building(id), id);
  const [cx, , cz] = b.center, [dx, , dz] = b.door;
  let vx = dx - cx, vz = dz - cz; const l = Math.hypot(vx, vz); vx /= l; vz /= l;
  const R = l - 0.3;
  const sx = cx + vx * R * 0.62 + vz * R * 0.15, sz = cz + vz * R * 0.62 - vx * R * 0.15;
  await snap(id, walk, [sx, sz, Math.atan2(vx, vz) - 0.15, -0.12, b.base + 0.3]);
  await snap(`${id}-b`, walk, [cx - vx * R * 0.45 - vz * R * 0.2, cz - vz * R * 0.45 + vx * R * 0.2, Math.atan2(-vx, -vz) + 0.3, -0.2, b.base + 0.3]);
  if (b.type === 'tower') await snap(`${id}-upper`, walk, [cx + vx * R * 0.5, cz + vz * R * 0.5, Math.atan2(vx, vz) + 0.25, -0.22, b.base + b.H1 + 0.3]);
}
// back to jelly 1 by key
if (want('back-j1')) { await page.keyboard.press('1'); await page.waitForTimeout(3000); await page.screenshot({ path: `${out}/back-j1.png` }); console.log('back-j1', JSON.stringify(await page.evaluate(() => ({ ...window.__app.info(), jelly: window.__app.activeJelly() })))); }
console.log(JSON.stringify(await page.evaluate(() => window.__app.interiorStats())));
console.log(logs.slice(0, 30).join('\n'));
await browser.close();
