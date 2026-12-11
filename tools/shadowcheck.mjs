// Moving-shadow check: walks up to a district doorway in small steps (and turns the head) and saves each
// frame, with ambient occlusion on and off, so ghost shadows that slide with the camera show up.
// Usage (with `npm run dev` running): node tools/shadowcheck.mjs <outDir> [buildingId]   env: Q (default high)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] || 'shots/round5/shadows', id = process.argv[3] || 'nursery';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto(`http://127.0.0.1:5210/?shot&q=${process.env.Q || 'high'}`);
await page.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 180000 });
const b = await page.evaluate((id) => window.__app.building(id), id);
const [cx, , cz] = b.center, [dx, , dz] = b.door;
let vx = dx - cx, vz = dz - cz; const l = Math.hypot(vx, vz); vx /= l; vz /= l;
const yaw0 = Math.atan2(vx, vz); // walk yaw looks along -(sin, cos): this faces the building
const steps = [[3.5, 0], [2.5, 0], [2.5, 0.12], [1.5, 0], [1.5, -0.12], [-1, 0]];
for (const ao of [true, false]) {
  await page.evaluate((on) => { window.__app.post.ao.enabled = on; }, ao);
  let n = 0;
  for (const [d, turn] of steps) {
    await page.evaluate(([x, z, yaw, y]) => window.__app.walk(x, z, yaw, -0.15, y), [dx + vx * d, dz + vz * d, yaw0 + turn, b.base + 0.3]);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${out}/${id}-${ao ? 'ao' : 'noao'}-${n++}.png` });
  }
}
await browser.close();
