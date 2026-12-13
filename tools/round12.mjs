// Round 12 screenshots: the hub (default view, from above, from the side, matching the "before" shots of the old
// ring), every tunnel door from inside its bell (on the jetty foot, looking out) and from outside, the new tunnels
// 7-10 from outside and inside, Walk mode in a narrowed tunnel, and each jelly's arrival.
// Usage (with `npm run dev` running):  node tools/round12.mjs <outDir> [names...]   env: Q (default high), W, H
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] || 'shots/round12', only = process.argv.slice(3);
mkdirSync(out, { recursive: true });
const base = process.env.URL || 'http://127.0.0.1:5210/';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +(process.env.W || 1600), height: +(process.env.H || 900) } });
const logs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(m.type() + ': ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.stack));
await page.goto(`${base}?shot&q=${process.env.Q || 'high'}`);
await page.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 180000 });
const want = (n) => !only.length || only.some((o) => n === o || (o.endsWith('*') && n.startsWith(o.slice(0, -1))));
const settle = () => page.waitForFunction(() => window.__app.switching?.() !== true, null, { timeout: 90000 });
const snap = async (name, fn, args, wait = 2400) => {
  if (!want(name)) return;
  await page.evaluate(fn, args);
  await settle();
  await page.waitForTimeout(wait);
  await page.screenshot({ path: `${out}/${name}.png` });
  const info = await page.evaluate(() => ({ ...window.__app.info(), jelly: window.__app.activeJelly() + 1 }));
  console.log(name, JSON.stringify(info));
};
const view = (k) => window.__app.view(k);
const walk = ([x, z, yaw, pitch, y]) => window.__app.walk(x, z, yaw, pitch, y);
const yawTo = (from, to) => Math.atan2(-(to[0] - from[0]), -(to[2] - from[2]));

// ---- the hub
const C = await page.evaluate(() => { const js = window.__app.jellies.map((j) => j.group.position); return js.reduce((a, p) => [a[0] + p.x / js.length, a[1] + p.y / js.length, a[2] + p.z / js.length], [0, 0, 0]); });
const HUB = await page.evaluate(() => window.__app.jellies[1].group.position.toArray());
await snap('hub-default', view, 'all', 4000);
await snap('hub-top', (c) => window.__app.cam(c[0] + 1, c[1] + 1250, c[2] + 1, c[0], c[1], c[2]), C, 3500); // same camera as before/ring-top
await snap('hub-side', (c) => window.__app.cam(c[0] + 700, c[1] + 140, c[2] - 500, c[0], c[1] - 20, c[2]), C, 3500); // same as before/ring-side
await snap('hub-side-low', (h) => window.__app.cam(h[0] - 620, h[1] + 25, h[2] - 330, h[0], h[1] - 10, h[2]), HUB, 3500);
await snap('hub-close', (h) => window.__app.cam(h[0] + 95, h[1] + 70, h[2] - 120, h[0], h[1] - 8, h[2]), HUB, 3500);

// ---- every door, from inside its bell (on the jetty foot, looking out) and from outside
const TT = await page.evaluate(() => window.__app.tunnels.map((t) => ({ name: t.cfg.name, a: t.a.door.toArray(), b: t.b.door.toArray(), ad: t.a.dir.toArray(), bd: t.b.dir.toArray(), ja: t.a.jettyStart.toArray(), jb: t.b.jettyStart.toArray(), mid: t.routeAt(0.5).toArray(), m2: t.routeAt(0.53).toArray(), from: t.cfg.from[0], to: t.cfg.to[0] })));
for (const [i, T] of TT.entries()) {
  const n = i + 1;
  for (const [end, J, door, dir, jetty] of [['a', T.from, T.a, T.ad, T.ja], ['b', T.to, T.b, T.bd, T.jb]]) {
    const nm = `door-t${n}-j${J + 1}`;
    if (!want(nm + '-in') && !want(nm + '-out')) continue;
    await page.evaluate((j) => window.__app.gotoJelly(j), J); await settle();
    // inside: stand 9 m back from the jetty foot towards the middle, looking out along the jetty to the door
    const p = [jetty[0] - dir[0] * 9, jetty[2] - dir[2] * 9];
    await snap(nm + '-in', walk, [p[0], p[1], yawTo([p[0], 0, p[1]], door), 0.12, jetty[1] + 1], 3000);
    // outside: hovering beside the doorway, looking back at it and the bell
    const side = [-dir[2], dir[0]], q = [door[0] + dir[0] * 22 + side[0] * 12, door[1] + 7, door[2] + dir[2] * 22 + side[1] * 12];
    await snap(nm + '-out', ([q, d]) => window.__app.cam(q[0], q[1], q[2], d[0], d[1] + 1, d[2]), [q, door], 3000);
  }
}
// ---- the new tunnels from outside and inside, and Walk mode in a narrowed tunnel
for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]) {
  const T = TT[n - 1];
  await snap(`tunnel${n}-outside`, view, n === 1 ? 'tunnel' : `tunnel${n}`, 3000);
  if (want(`tunnel${n}-walk`)) { await page.evaluate((j) => window.__app.gotoJelly(j), T.from); await settle(); }
  await snap(`tunnel${n}-walk`, walk, [T.mid[0], T.mid[2], yawTo(T.mid, T.m2), 0.0, T.mid[1] + 1], 3000);
}
// ---- each jelly's arrival (the jump keys 1-6)
for (let k = 1; k <= 6; k++) if (want(`key${k}`)) { await page.keyboard.press(String(k)); await settle(); await page.waitForTimeout(3000); await page.screenshot({ path: `${out}/key${k}.png` }); console.log(`key${k}`, JSON.stringify(await page.evaluate(() => ({ ...window.__app.info(), jelly: window.__app.activeJelly() + 1 })))); }
console.log(logs.length ? logs.slice(0, 20).join('\n') : 'no console errors');
await browser.close();
