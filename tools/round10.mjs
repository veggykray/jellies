// Round 10 screenshots: the ring of six from several angles, tunnels 5 and 6 (outside, inside, both iris doors),
// the Hatchery Garden (outside, the Growing Court, beds, pods, trees, flocks) and every hatchery room.
// Usage (with `npm run dev` running):
//   node tools/round10.mjs <outDir> [names...]      env: Q (quality, default high), W, H
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] || 'shots/round10', only = process.argv.slice(3);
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



// ---- the ring of six: the default view, then orbiting round the centre of the ring
await snap('ring-default', view, 'all', 4000);
const RING = await page.evaluate(() => { const js = window.__app.jellies.map((j) => j.group.position); const c = js.reduce((a, p) => [a[0] + p.x / js.length, a[1] + p.y / js.length, a[2] + p.z / js.length], [0, 0, 0]); return c; });
for (const [i, a] of [0.6, 2.2, 3.8, 5.2].entries()) await snap(`ring-${i + 1}`, ([c, a]) => window.__app.cam(c[0] + Math.sin(a) * 900, c[1] + 380, c[2] + Math.cos(a) * 900, c[0], c[1] - 30, c[2]), [RING, a], 3500);
await snap('ring-top', ([c]) => window.__app.cam(c[0] + 1, c[1] + 1250, c[2] + 1, c[0], c[1], c[2]), [RING], 3500);
const TT = await page.evaluate(() => window.__app.tunnels.map((t) => ({ a: t.a.door.toArray(), b: t.b.door.toArray(), ad: t.a.dir.toArray(), bd: t.b.dir.toArray(), mid: t.routeAt(0.5).toArray(), m2: t.routeAt(0.56).toArray(), from: t.cfg.from[0], to: t.cfg.to[0] })));
for (const n of [5, 6]) {
  const T = TT[n - 1];
  await snap(`tunnel${n}-outside`, view, `tunnel${n}`, 3000);
  if (want(`tunnel${n}-door-a`) || want(`tunnel${n}-inside`)) await page.evaluate((j) => window.__app.gotoJelly(j), T.from);
  { const p = [T.a[0] - T.ad[0] * 3, T.a[2] - T.ad[2] * 3]; await snap(`tunnel${n}-door-a`, walk, [p[0], p[1], yawTo([p[0], 0, p[1]], T.b), 0.04, T.a[1] + 0.5], 3500); }
  await snap(`tunnel${n}-inside`, walk, [T.mid[0], T.mid[2], yawTo(T.mid, T.m2), 0.0, T.mid[1] + 1], 3500);
  if (want(`tunnel${n}-door-b`)) await page.evaluate((j) => window.__app.ensureTown(j), T.to);
  { const p = [T.b[0] - T.bd[0] * 3, T.b[2] - T.bd[2] * 3]; await snap(`tunnel${n}-door-b`, walk, [p[0], p[1], yawTo([p[0], 0, p[1]], T.a), 0.04, T.b[1] + 0.5], 3500); }
}
// ---- the Hatchery Garden
await page.evaluate(() => window.__app.gotoJelly(5)); await settle();
await snap('hatchery-outside', view, 'hatchery', 3500);
await snap('growing-court', view, 'growingCourt', 3500);
if (want('hatchery-key6')) { await page.keyboard.press('6'); await settle(); await page.waitForTimeout(3000); await page.screenshot({ path: `${out}/hatchery-key6.png` }); console.log('hatchery-key6', JSON.stringify(await page.evaluate(() => ({ ...window.__app.info(), jelly: window.__app.activeJelly() })))); }
const GD = await page.evaluate(() => { const j = window.__app.jellies[5], c = j.group.position, g = j.cfg.garden, n = g.nursery.th, Y0 = -9.76;
  const pol = (th, r, y) => [c.x + Math.sin(th) * r, c.y + y, c.z + Math.cos(th) * r];
  return { bedWalk: pol(n + 1.2, 9.3, Y0), bedWalkT: pol(n + 0.7, 9.3, Y0 + 0.6), tree: pol(n + 2.4, 5.2, Y0), treeT: pol(0, 0, Y0 + 8), pods: pol(n - 1.0, 9.3, Y0), podsT: pol(n - 1.5, 9.3, Y0 + 1.5),
    perch: pol(n, 12.0, Y0), perchT: pol(n + 0.3, 14.3, Y0 + 2.4), flock: pol(n, 20, Y0), flockT: pol(n, 30, Y0 + 12), terrace: pol(n + 2.0, 18.5, Y0), terraceT: pol(n + 1.6, 15.8, Y0 + 0.5),
    door5: pol(g.entry, 24, Y0), door5T: pol(g.entry, 3, Y0 + 3), door6: pol(g.second, 24, Y0), door6T: pol(g.second, 3, Y0 + 3) }; });
const look = (name, p, q, y = 0.3) => snap(name, walk, [p[0], p[2], yawTo(p, q), Math.atan2(q[1] - (p[1] + y + 1.6), Math.hypot(q[0] - p[0], q[2] - p[2])), p[1] + y], 3200);
await look('bed-walk', GD.bedWalk, GD.bedWalkT);
await look('mother-tree', GD.tree, GD.treeT);
await look('spore-pods', GD.pods, GD.podsT);
await look('roost-perches', GD.perch, GD.perchT);
await look('nursery-flock', GD.flock, GD.flockT);
await look('terrace', GD.terrace, GD.terraceT);
await look('from-door5', GD.door5, GD.door5T);
await look('from-door6', GD.door6, GD.door6T);
const IDS = ['hatchnursery', 'greenhouse', 'keeper', 'seedvault', 'pottingshed', 'sporelab', 'roost'];
for (const id of IDS) {
  const b = await page.evaluate((id) => window.__app.building(id), id);
  const [cx, , cz] = b.center, [dx, , dz] = b.door;
  let vx = dx - cx, vz = dz - cz; const l = Math.hypot(vx, vz); vx /= l; vz /= l;
  const R = l - 0.3;
  await snap(`room-${id}`, walk, [cx + vx * R * 0.62 + vz * R * 0.15, cz + vz * R * 0.62 - vx * R * 0.15, Math.atan2(vx, vz) - 0.15, -0.14, b.base + 0.3]);
  await snap(`room-${id}-b`, walk, [cx - vx * R * 0.45 - vz * R * 0.2, cz - vz * R * 0.45 + vx * R * 0.2, Math.atan2(-vx, -vz) + 0.3, -0.2, b.base + 0.3]);
  if (b.type === 'tower') await snap(`room-${id}-upper`, walk, [cx + vx * R * 0.5, cz + vz * R * 0.5, Math.atan2(vx, vz) + 0.25, -0.22, b.base + b.H1 + 0.3]);
  await snap(`outside-${id}`, walk, [dx + vx * 9, dz + vz * 9, Math.atan2(-vx, -vz), 0.12, b.base + 0.3]);
}
console.log(JSON.stringify(await page.evaluate((ids) => window.__app.interiorStats().filter((s) => ids.includes(s.id)), IDS)));
console.log(logs.slice(0, 30).join('\n'));
await browser.close();
