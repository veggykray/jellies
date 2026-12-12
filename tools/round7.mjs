// Round 7 screenshots: all three jellies, both long tunnels from outside and inside (and their iris
// doors), the Temple of the Tide (outside, the basin plaza, climbing the spiral, the altar), the
// processional path and every shrine interior. Usage (with `npm run dev` running):
//   node tools/round7.mjs <outDir> [names...]      env: Q (quality, default high), W, H
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] || 'shots/round7', only = process.argv.slice(3);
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
const settle = () => page.waitForFunction(() => window.__app.switching?.() !== true, null, { timeout: 90000 });
const snap = async (name, fn, args, wait = 2400) => {
  if (!want(name)) return;
  await page.evaluate(fn, args);
  await settle();
  await page.waitForTimeout(wait);
  await page.screenshot({ path: `${out}/${name}.png` });
  const info = await page.evaluate(() => ({ ...window.__app.info(), jelly: window.__app.activeJelly(), active: window.__app.activeInterior() }));
  console.log(name, JSON.stringify(info));
};
const view = (k) => window.__app.view(k);
const walk = ([x, z, yaw, pitch, y]) => window.__app.walk(x, z, yaw, pitch, y);
const yawTo = (from, to) => Math.atan2(-(to[0] - from[0]), -(to[2] - from[2]));

// ---- outside: all three, both tunnels
await snap('three-jellies', view, 'three', 3500);
await snap('both-jellies', view, 'jellies', 3000);
await snap('tunnel1-outside', view, 'tunnel', 3000);
await snap('tunnel2-outside', view, 'tunnel2', 3000);

// ---- tidy-up: the Assembly Bell's and the Temple's stand-ins (simple far versions), seen from 230 m
for (const [n, j] of [['tidy-standin-assembly', 1], ['tidy-standin-temple', 2]]) {
  if (!want(n)) continue;
  await page.evaluate(() => window.__app.gotoJelly(0)); await settle();
  await snap(n, (j) => { const A = window.__app, c = A.jellies[j].group.position, o = A.jellies[0].group.position; const d = c.clone().sub(o).setY(0).normalize();
    const p = c.clone().addScaledVector(d, -230).setY(c.y + 25); A.cam(p.x, p.y, p.z, c.x, c.y - 2, c.z); }, j, 3000);
}
// ---- the tunnels: each iris door (looking in from the jetty) and walking the middle
const TT = await page.evaluate(() => window.__app.tunnels.map((t) => ({ a: t.a.door.toArray(), b: t.b.door.toArray(), ad: t.a.dir.toArray(), bd: t.b.dir.toArray(), mid: t.routeAt(0.5).toArray(), m2: t.routeAt(0.56).toArray(), from: t.cfg.from[0], to: t.cfg.to[0] })));
for (const [i, T] of TT.entries()) {
  const n = i + 1;
  if (want(`tunnel${n}-door-a`) || want(`tunnel${n}-inside`) || want(`tunnel${n}-door-b`)) await page.evaluate((j) => window.__app.gotoJelly(j), T.from);
  { const p = [T.a[0] - T.ad[0] * 3, T.a[2] - T.ad[2] * 3]; await snap(`tunnel${n}-door-a`, walk, [p[0], p[1], yawTo([p[0], 0, p[1]], T.b), 0.04, T.a[1] + 0.5], 3500); }
  await snap(`tunnel${n}-inside`, walk, [T.mid[0], T.mid[2], yawTo(T.mid, T.m2), 0.0, T.mid[1] + 1], 3500);
  if (want(`tunnel${n}-door-b`)) { await page.evaluate((j) => window.__app.ensureTown(j), T.to); }
  { const p = [T.b[0] - T.bd[0] * 3, T.b[2] - T.bd[2] * 3]; await snap(`tunnel${n}-door-b`, walk, [p[0], p[1], yawTo([p[0], 0, p[1]], T.a), 0.04, T.b[1] + 0.5], 3500); }
}

// ---- the Temple of the Tide
await page.evaluate(() => window.__app.gotoJelly(2));
await settle();
await snap('temple-outside', view, 'temple', 3500);
await snap('temple-plaza', view, 'templePlaza', 3500);
{ // the basin from the causeway head (where key 3 drops you)
  if (want('basin-causeway')) { await page.keyboard.press('3'); await settle(); await page.waitForTimeout(3000); await page.screenshot({ path: `${out}/basin-causeway.png` }); console.log('basin-causeway', JSON.stringify(await page.evaluate(() => ({ ...window.__app.info(), jelly: window.__app.activeJelly() })))); }
}
// the processional path: from the tunnel jetty looking in toward the temple
{ const T = TT[1]; const p = [T.b[0] + T.bd[0] * 4, T.b[2] + T.bd[2] * 4];
  const c = await page.evaluate(() => window.__app.building('temple').center);
  await snap('processional', walk, [p[0], p[1], yawTo([p[0], 0, p[1]], c), 0.02, T.b[1] + 0.5], 3500); }
const tb = await page.evaluate(() => window.__app.building('temple'));
const spiral = await page.evaluate(() => { const j = window.__app.jellies[2], b = j.buildings.find((x) => x.tower?.spiral), T = b.tower, o = j.group.position;
  const at = (f, dr = 0, dth = 0, dy = 0) => b.toWorld(T.a0 + f * T.sweep + dth, (T.ri + T.roAt(T.hAt(f))) / 2 + dr, b.base + T.hAt(f) + dy).add(o).toArray();
  return { at: [0.12, 0.3, 0.55, 0.8].map((f) => ({ p: at(f), q: at(Math.min(1, f + 0.05), -0.4, 0.2, 1.5) })), H1: T.H1 }; });
for (const [i, s] of spiral.at.entries()) await snap(`temple-climb-${i + 1}`, walk, [s.p[0], s.p[2], yawTo(s.p, s.q), 0.12, s.p[1] + 0.3], 3200);
{ // the ground floor from just inside the door, and looking up the open middle
  const [cx, , cz] = tb.center, [dx, , dz] = tb.door; let vx = dx - cx, vz = dz - cz; const l = Math.hypot(vx, vz); vx /= l; vz /= l;
  await snap('temple-ground', walk, [cx + vx * (l - 1.6), cz + vz * (l - 1.6), Math.atan2(vx, vz), 0.25, tb.base + 0.3], 3200);
  await snap('temple-lookup', walk, [cx + vx * 3.2, cz + vz * 3.2, Math.atan2(vx, vz), 1.05, tb.base + 0.3], 3200);
  await snap('temple-altar', walk, [cx + vx * 3.6 - vz * 1.2, cz + vz * 3.6 + vx * 1.2, Math.atan2(vx, vz) + 0.15, -0.18, tb.base + tb.H1 + 0.3], 3200);
}
// ---- every shrine (ground floor; towers also upstairs)
for (const id of ['offering', 'bellringer', 'pilgrims', 'censers', 'tidewatch']) {
  const b = await page.evaluate((id) => window.__app.building(id), id);
  const [cx, , cz] = b.center, [dx, , dz] = b.door;
  let vx = dx - cx, vz = dz - cz; const l = Math.hypot(vx, vz); vx /= l; vz /= l;
  const R = l - 0.3;
  await snap(`shrine-${id}`, walk, [cx + vx * R * 0.62 + vz * R * 0.15, cz + vz * R * 0.62 - vx * R * 0.15, Math.atan2(vx, vz) - 0.15, -0.14, b.base + 0.3]);
  await snap(`shrine-${id}-b`, walk, [cx - vx * R * 0.45 - vz * R * 0.2, cz - vz * R * 0.45 + vx * R * 0.2, Math.atan2(-vx, -vz) + 0.3, -0.2, b.base + 0.3]);
  if (b.type === 'tower') await snap(`shrine-${id}-upper`, walk, [cx + vx * R * 0.5, cz + vz * R * 0.5, Math.atan2(vx, vz) + 0.25, -0.22, b.base + b.H1 + 0.3]);
}
console.log(JSON.stringify(await page.evaluate(() => window.__app.interiorStats().filter((s) => ['temple', 'offering', 'bellringer', 'pilgrims', 'censers', 'tidewatch'].includes(s.id)))));
console.log(logs.slice(0, 30).join('\n'));
await browser.close();
