// Round 9 screenshots: all five jellies, tunnel 4 (outside, inside, both iris doors), the Drift Bazaar
// (outside, the square under the Grand Awning, the market lanes, stalls) and every bazaar room.
// Usage (with `npm run dev` running):
//   node tools/round9.mjs <outDir> [names...]      env: Q (quality, default high), W, H
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] || 'shots/round9', only = process.argv.slice(3);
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


await snap('five-jellies', view, 'all', 3500);
await snap('tunnel4-outside', view, 'tunnel4', 3000);
const TT = await page.evaluate(() => window.__app.tunnels.map((t) => ({ a: t.a.door.toArray(), b: t.b.door.toArray(), ad: t.a.dir.toArray(), bd: t.b.dir.toArray(), mid: t.routeAt(0.5).toArray(), m2: t.routeAt(0.56).toArray(), from: t.cfg.from[0], to: t.cfg.to[0] })));
{ const T = TT[3];
  if (want('tunnel4-door-a') || want('tunnel4-inside')) await page.evaluate((j) => window.__app.gotoJelly(j), T.from);
  { const p = [T.a[0] - T.ad[0] * 3, T.a[2] - T.ad[2] * 3]; await snap('tunnel4-door-a', walk, [p[0], p[1], yawTo([p[0], 0, p[1]], T.b), 0.04, T.a[1] + 0.5], 3500); }
  await snap('tunnel4-inside', walk, [T.mid[0], T.mid[2], yawTo(T.mid, T.m2), 0.0, T.mid[1] + 1], 3500);
  if (want('tunnel4-door-b')) await page.evaluate((j) => window.__app.ensureTown(j), T.to);
  { const p = [T.b[0] - T.bd[0] * 3, T.b[2] - T.bd[2] * 3]; await snap('tunnel4-door-b', walk, [p[0], p[1], yawTo([p[0], 0, p[1]], T.a), 0.04, T.b[1] + 0.5], 3500); }
}
// ---- the Drift Bazaar
await page.evaluate(() => window.__app.gotoJelly(4)); await settle();
await snap('bazaar-outside', view, 'bazaar', 3500);
await snap('bazaar-square', view, 'bazaarSquare', 3500);
await snap('market-lane', view, 'marketLane', 3500);
if (want('bazaar-key5')) { await page.keyboard.press('5'); await settle(); await page.waitForTimeout(3000); await page.screenshot({ path: `${out}/bazaar-key5.png` }); console.log('bazaar-key5', JSON.stringify(await page.evaluate(() => ({ ...window.__app.info(), jelly: window.__app.activeJelly() })))); }
const BZ = await page.evaluate(() => { const j = window.__app.jellies[4], c = j.group.position, a0 = j.cfg.market.entry, Y0 = -9.76;
  const pol = (th, r, y) => [c.x + Math.sin(th) * r, c.y + y, c.z + Math.cos(th) * r];
  return { awningUp: pol(a0 + 0.3, 4, Y0), awningUpT: pol(a0 + 0.3, 1, Y0 + 9), lane2: pol(a0 + 2.6, 15, Y0), lane2T: pol(a0 + 2.2, 15.2, Y0 + 1.2), stall: pol(a0 - 1.2, 14.6, Y0), stallT: pol(a0 - 1.25, 17.4, Y0 + 1.4),
    avenue: pol(a0, 21, Y0), avenueT: pol(a0, 3, Y0 + 3), outerWalk: pol(a0 - 0.6, 20.6, Y0), outerWalkT: pol(a0 - 1.0, 20.6, Y0 + 1.5), reserved: pol(j.cfg.market.reserved, 26, Y0), reservedT: pol(j.cfg.market.reserved, 40, Y0 + 3) }; });
const look = (name, p, q, y = 0.3) => snap(name, walk, [p[0], p[2], yawTo(p, q), Math.atan2(q[1] - (p[1] + y + 1.6), Math.hypot(q[0] - p[0], q[2] - p[2])), p[1] + y], 3200);
await look('awning-underside', BZ.awningUp, BZ.awningUpT);
await look('market-lane-2', BZ.lane2, BZ.lane2T);
await look('stall-close', BZ.stall, BZ.stallT);
await look('avenue-to-awning', BZ.avenue, BZ.avenueT);
await look('outer-walk', BZ.outerWalk, BZ.outerWalkT);
await look('reserved-door-gap', BZ.reserved, BZ.reservedT);
const IDS = ['teahall', 'guild', 'weighhouse', 'lanternmaker', 'clothhouse', 'curios', 'porters'];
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
