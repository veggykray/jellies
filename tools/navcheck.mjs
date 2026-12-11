// Walkability check: flood-fill the layered walking rules from jelly 1's platform, through the tunnel
// into jelly 2, and report which buildings (ground floor and, for towers, the upper floor; for the
// Assembly Hall its gallery and dais) you can reach on foot.
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
const logs = []; page.on('pageerror', (e) => logs.push(e.stack));
await page.goto('http://127.0.0.1:5210/?shot&q=low');
await page.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 180000 });
await page.evaluate(() => window.__app.ensureTown(1)); // build jelly 2's town too
const res = await page.evaluate(() => {
  const app = window.__app, nav = app.nav;
  for (const t of app.tunnels) for (const d of t.doors) d.open = 1;
  for (const J of app.jellies) {
    for (const b of J.buildings) b.doorState.open = 1;
    // build every interior first, so their furniture and clutter count as obstacles
    for (const s of J.interiors.slots) J.interiors.ensure(s);
  }
  const G = 0.4, STEP = 0.6, key = (i, j, y) => i + ',' + j + ',' + Math.round(y * 4);
  const start = [2.6, 12.5], y0 = nav.groundAt(2.6, 12.5);
  const seen = new Set([key(Math.round(start[0] / G), Math.round(start[1] / G), y0)]);
  const q = [[Math.round(start[0] / G), Math.round(start[1] / G), y0]];
  const pts = [];
  while (q.length && seen.size < 900000) {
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
  for (const J of app.jellies) for (const b of J.buildings) {
    const o = J.group.position, c = b.center.clone().add(o), base = b.base + o.y;
    const hit = (yMin, yMax, rMin, rMax) => pts.some(([x, z, y]) => { const d = Math.hypot(x - c.x, z - c.z); return d >= rMin && d < rMax && y > yMin && y < yMax; });
    const r = { ground: hit(base - 0.1, base + 0.3, b.spec.fn === 'assembly' ? 3.4 : 0, b.spec.fn === 'assembly' ? 6 : 1.6), upper: b.tower ? hit(base + b.tower.H1 - 0.2, base + b.tower.H1 + 0.3, 0, b.R0) : null };
    if (b.spec.fn === 'assembly') { r.gallery = hit(base + 2.0, base + 2.2, 11.5, 14); r.dais = hit(base + 0.4, base + 0.6, 3.7, 6); r.topTier = hit(base + 1.6, base + 1.75, 10.3, 11.9); }
    out[b.spec.id] = r;
  }
  const hc = app.jellies[0].house.main.center;
  out.hero = { ground: pts.some(([x, z, y]) => Math.hypot(x - hc.x, z - hc.z) < 1.5) };
  return { visited: pts.length, out };
});
console.log(JSON.stringify(res, null, 1)); console.log(logs.join('\n'));
await browser.close();
