// Round 4 screenshots: the district from the platform, the streets, and every building's interior.
// Usage (with `npm run dev` running): node tools/round4.mjs [outDir] [ids...]
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] || 'shots/round4', only = process.argv.slice(3);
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
const ids = ['lookout', 'brood', 'workshop', 'stargazer', 'elder', 'hearth', 'lampkeeper', 'nursery', 'hermit', 'rookery', 'weaver', 'trading'];
for (const id of only.length ? only : ids) {
  const b = await page.evaluate((id) => window.__app.building(id), id);
  const [cx, , cz] = b.center, [dx, , dz] = b.door;
  let vx = dx - cx, vz = dz - cz; const l = Math.hypot(vx, vz); vx /= l; vz /= l;
  const R = l - 0.3;
  // stand inside just past the door, looking at the back of the room (a little to one side)
  const sx = cx + vx * R * 0.62 + vz * R * 0.15, sz = cz + vz * R * 0.62 - vx * R * 0.15;
  const yaw = Math.atan2(vx, vz) - 0.15;
  await snap(`${id}`, ([x, z, yaw, y]) => window.__app.walk(x, z, yaw, -0.12, y), [sx, sz, yaw, b.base + 0.3]);
  if (b.type === 'tower') {
    // upper floor: from beside the stair's top, looking across the room
    await snap(`${id}-upper`, ([x, z, yaw, y]) => window.__app.walk(x, z, yaw, -0.22, y), [cx + vx * R * 0.5, cz + vz * R * 0.5, Math.atan2(vx, vz) + 0.25, b.base + b.H1 + 0.3]);
  }
}
console.log(JSON.stringify(await page.evaluate(() => window.__app.interiorStats())));
console.log(logs.slice(0, 20).join('\n'));
await browser.close();
