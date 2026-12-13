// Round 13 screenshots: the drifting clouds. Each view is shot 3 times, a few (tool-stepped) seconds apart, so the
// drift shows; plus a Reduce-motion pair, Low / Medium / High, and an optional clip (numbered frames).
// Usage (with `npm run dev` running):  node tools/round13.mjs <outDir> [names...]   env: Q (default high), GAP (s, default 4)
//   names: hub, plaza, out, tunnel, bellWall, up, down, reduce, quality, clip   (default: all but clip)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] || 'shots/round13', only = process.argv.slice(3);
mkdirSync(out, { recursive: true });
const base = process.env.URL || 'http://127.0.0.1:5210/', GAP = +(process.env.GAP || 4);
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: +(process.env.W || 1600), height: +(process.env.H || 900) } });
const logs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(m.type() + ': ' + m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.stack));
await page.goto(`${base}?shot&q=${process.env.Q || 'high'}`);
await page.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 180000 });
await page.evaluate(() => { window.__app.motion.reduce = false; });
const want = (n) => (!only.length && n !== 'clip') || only.includes(n);
const settle = () => page.waitForFunction(() => window.__app.switching?.() !== true, null, { timeout: 90000 });
// advance the world by `secs` in exact 0.1 s frames (the movement clock clamps a frame to 0.1 s), then freeze
const advance = (secs) => page.evaluate((n) => new Promise((r) => {
  window.__app.hold(0.1); let k = 0;
  const f = () => { if (++k >= n) { window.__app.hold(0); requestAnimationFrame(() => requestAnimationFrame(r)); } else requestAnimationFrame(f); };
  requestAnimationFrame(f);
}), Math.round(secs * 10));
const info = () => page.evaluate(() => ({ ...window.__app.info(), jelly: window.__app.activeJelly() + 1 }));
/** set up a view, let it settle in real time, then 3 frames GAP seconds apart */
async function seq(name, fn, args, n = 3) {
  if (!want(name.split('-')[0])) return;
  await page.evaluate(() => window.__app.hold(null));
  await page.evaluate(fn, args); await settle(); await page.waitForTimeout(3000);
  await page.evaluate(() => window.__app.hold(0)); await page.waitForTimeout(300);
  for (let i = 0; i < n; i++) {
    if (i) await advance(GAP);
    await page.waitForTimeout(250);
    await page.screenshot({ path: `${out}/${name}-${i + 1}.png` });
  }
  console.log(name, JSON.stringify(await info()));
}
const view = (k) => window.__app.view(k);
const walk = ([x, z, yaw, pitch, y]) => window.__app.walk(x, z, yaw, pitch, y);
const cam = ([x, y, z, tx, ty, tz]) => window.__app.cam(x, y, z, tx, ty, tz);
const J = await page.evaluate(() => window.__app.jellies.map((j) => j.group.position.toArray()));
const HUB = J[1];

await seq('hub', view, 'all');
// direction from jelly 1 to the hub, and its side
const D = [HUB[0] - J[0][0], HUB[2] - J[0][2]], DL = Math.hypot(...D), U = [D[0] / DL, D[1] / DL], S = [-U[1], U[0]];
// the hub's plaza, near the bell wall, looking out (away from jelly 1) across the ring
if (want('plaza')) { await page.evaluate(() => window.__app.gotoJelly(1)); await settle(); }
await seq('plaza', cam, [HUB[0] + S[0] * 24, HUB[1] + 4, HUB[2] + S[1] * 24, HUB[0] + S[0] * 400, HUB[1] - 30, HUB[2] + S[1] * 400]);
await seq('tunnel', view, 'inTunnel2');
// inside jelly 1's bell, close to the wall, looking out through it towards the hub
if (want('bellWall')) { await page.evaluate(() => window.__app.gotoJelly(0)); await settle(); }
await seq('bellWall', cam, [J[0][0] + U[0] * 20 - S[0] * 18, J[0][1] + 14, J[0][2] + U[1] * 20 - S[1] * 18, J[0][0] + U[0] * 300 - S[0] * 120, J[0][1] - 10, J[0][2] + U[1] * 300 - S[1] * 120]);
// inside jelly 1, looking up through the crown at the high cloud
await seq('up', cam, [J[0][0] - U[0] * 10, J[0][1] + 8, J[0][2] - U[1] * 10, J[0][0] + U[0] * 30, J[0][1] + 80, J[0][2] + U[1] * 30]);
// out in the open beside tunnel 1, looking down at the sea of clouds
const M = [(HUB[0] + J[0][0]) / 2 + S[0] * 110, 40, (HUB[2] + J[0][2]) / 2 + S[1] * 110];
await seq('down', cam, [M[0], M[1], M[2], M[0] + S[0] * 200 + U[0] * 120, -235, M[2] + S[1] * 200 + U[1] * 120]);
// out in the open between the jellies, looking across the ring (the wisps against the bells)
await seq('open', cam, [M[0], 10, M[2], HUB[0], HUB[1] - 10, HUB[2]]);
// Reduce motion: the same hub view, GAP s apart, with the clouds slowed right down
if (want('reduce')) {
  await page.evaluate(() => { window.__app.motion.reduce = true; });
  await seq('reduce', view, 'all', 2);
  await page.evaluate(() => { window.__app.motion.reduce = false; });
}
if (want('quality')) for (const q of ['low', 'medium', 'high']) {
  await page.evaluate((q) => window.__app.quality(q), q);
  await seq(`quality-${q}`, view, 'all', 1);
}
if (want('clip')) {
  mkdirSync(`${out}/clip`, { recursive: true });
  await page.evaluate(() => window.__app.hold(null)); await page.evaluate(view, 'all'); await settle(); await page.waitForTimeout(3000);
  await page.evaluate(() => window.__app.hold(0));
  for (let i = 0; i < 48; i++) { await advance(0.5); await page.waitForTimeout(120); await page.screenshot({ path: `${out}/clip/${String(i).padStart(3, '0')}.png` }); }
  console.log('clip: 48 frames, 0.5 s apart');
}
await page.evaluate(() => window.__app.hold(null));
console.log(logs.length ? logs.slice(0, 20).join('\n') : 'no console errors');
await browser.close();
