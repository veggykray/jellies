// Walkability check: flood-fill the layered walking rules from the platform and report which
// buildings (ground floor and, for towers, the upper floor) you can reach on foot.
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
const logs = []; page.on('pageerror', (e) => logs.push(e.stack));
await page.goto('http://127.0.0.1:5210/?shot&q=low');
await page.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 180000 });
const res = await page.evaluate(() => {
  const app = window.__app, nav = app.nav, J = app.jellies[0];
  for (const b of J.district.buildings) b.doorState.open = 1;
  // build every interior first, so their furniture and clutter count as obstacles
  for (const s of J.interiors.slots) J.interiors.ensure(s);
  const G = 0.4, STEP = 0.6, key = (i, j, y) => i + ',' + j + ',' + Math.round(y * 4);
  const start = [2.6, 12.5], y0 = nav.groundAt(2.6, 12.5);
  const seen = new Set([key(Math.round(start[0] / G), Math.round(start[1] / G), y0)]);
  const q = [[Math.round(start[0] / G), Math.round(start[1] / G), y0]];
  const pts = [];
  while (q.length && seen.size < 400000) {
    const [i, j, y] = q.pop(); pts.push([i * G, j * G, y]);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = (i + di) * G, z = (j + dj) * G;
      // sub-steps like the controls (0.1 m)
      let ok = true, yy = y;
      for (let s = 1; s <= 4; s++) { const sx = i * G + di * G * s / 4, sz = j * G + dj * G * s / 4; if (!nav.canStand(sx, sz, yy)) { ok = false; break; } yy = nav.groundAt(sx, sz, yy); }
      if (!ok) continue;
      const k = key(i + di, j + dj, yy); if (seen.has(k)) continue; seen.add(k); q.push([i + di, j + dj, yy]);
    }
  }
  const out = {};
  for (const b of J.district.buildings) {
    const c = b.center, hit = (yMin, yMax, rMax) => pts.some(([x, z, y]) => Math.hypot(x - c.x, z - c.z) < rMax && y > yMin && y < yMax);
    out[b.spec.id] = { ground: hit(b.base - 0.1, b.base + 0.3, 1.6), upper: b.tower ? hit(b.base + b.tower.H1 - 0.2, b.base + b.tower.H1 + 0.3, b.R0) : null };
  }
  const hc = J.house.main.center;
  out.hero = { ground: pts.some(([x, z, y]) => Math.hypot(x - hc.x, z - hc.z) < 1.5) };
  return { visited: pts.length, out };
});
console.log(JSON.stringify(res, null, 1)); console.log(logs.join('\n'));
await browser.close();
