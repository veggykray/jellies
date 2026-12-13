// Round 11 proof: the bells pulse, the jellies bob, the tunnels flex. Time is stepped by the tool (__app.hold), so
// every clip advances in even steps whatever the GPU is doing; each clip is a numbered frame sequence (stitched into
// a GIF and a contact sheet by tools/round11-sheets.py).
// Usage (with `npm run dev` running): node tools/round11.mjs [outDir] [only clip names, comma-separated]   env: Q (default high)
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
const out = process.argv[2] || 'shots/round11'; mkdirSync(out, { recursive: true });
const only = (process.argv[3] || '').split(',').filter(Boolean), want = (n) => !only.length || only.includes(n);
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
const logs = []; page.on('pageerror', (e) => logs.push(e.stack)); page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
await page.goto(`http://127.0.0.1:5210/?shot&fixedres&q=${process.env.Q || 'high'}`);
await page.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 180000 });
const settle = () => page.waitForFunction(() => window.__app.switching?.() !== true, null, { timeout: 120000 });
const A = (f, a) => page.evaluate(f, a);
await A(() => { window.__app.motion.reduce = false; window.__app.hold(0); });
/** advance the world exactly dt seconds (one frame), then hold still */
const step = (dt) => A((dt) => new Promise((r) => { window.__app.hold(dt); requestAnimationFrame(() => { window.__app.hold(0); requestAnimationFrame(() => r()); }); }), dt);
const settleFrames = () => page.waitForTimeout(250); // let the hold(0) frame finish drawing
const state = (i) => A((i) => ({ ...window.__app.motion.jelly(i), y: window.__app.jellies[i].group.position.y, cam: window.__app.camera.position.toArray() }), i);
const report = {};
async function clip(name, frames, dt, perFrame = null, force = false) {
  if (!force && !want(name)) return;
  mkdirSync(`${out}/${name}`, { recursive: true });
  const rows = [];
  for (let f = 0; f < frames; f++) {
    if (perFrame) await perFrame(f);
    await settleFrames();
    await page.screenshot({ path: `${out}/${name}/${String(f).padStart(3, '0')}.png` });
    rows.push(await A(() => ({ t: +window.__app.motion.jelly(0).bob.toFixed(3), ...Object.fromEntries(window.__app.jellies.map((j, i) => ['j' + (i + 1), { bob: +window.__app.motion.jelly(i).bob.toFixed(3), pulse: +window.__app.motion.jelly(i).pulse.toFixed(4) }])) })));
    await step(dt);
  }
  report[name] = rows;
  console.log(name, frames, 'frames');
}

// ---- 1. pulse from inside: jelly 1, standing in the street looking up at the ceiling (one full 7 s cycle and a bit)
if (want('pulse-inside')) {
  await A(() => window.__app.walk(2.6, 4, Math.PI, 0.75));
  await clip('pulse-inside', 40, 0.2);
}
// ---- 2. pulse from outside: the Playground Bell (6 s), seen from beside it
if (want('pulse-outside')) {
  await A(() => window.__app.gotoJelly(3)); await settle();
  await A(() => { const c = window.__app.jellies[3].group.position; window.__app.cam(c.x + 120, c.y + 25, c.z + 75, c.x, c.y + 12, c.z); });
  await clip('pulse-outside', 36, 0.2);
}
// ---- 3. bob: jelly 1 and jelly 4 and tunnel 3 between them, side on (they bob out of step); 26 s
if (want('bob-pair')) {
  await A(() => window.__app.gotoJelly(0)); await settle();
  await A(() => { const T = window.__app.tunnels[2], a = T.a.door, b = T.b.door, m = a.clone().lerp(b, 0.5), d = b.clone().sub(a).setY(0).normalize(), s = { x: -d.z, z: d.x };
    window.__app.cam(m.x + s.x * 330, m.y + 30, m.z + s.z * 330, m.x, m.y - 5, m.z); });
  await clip('bob-pair', 52, 0.5);
}
// ---- 4. bob, close: tunnel 3's mouth at the Playground Bell from outside: the iris frame stays glued to the doorway
if (want('bob-door')) {
  await A(() => window.__app.gotoJelly(3)); await settle();
  await A(() => { const T = window.__app.tunnels[2], D = T.b, p = D.door, d = D.dir, s = { x: -d.z, z: d.x };
    window.__app.cam(p.x + d.x * 14 + s.x * 9, p.y + 3.5, p.z + d.z * 14 + s.z * 9, p.x, p.y + 1.2, p.z); });
  await clip('bob-door', 40, 0.4);
}
// ---- 5. walking through tunnel 3 in Walk mode (the eye rides the flexing, swaying floor)
if (want('walk-tunnel')) {
  await A(() => window.__app.gotoJelly(0)); await settle();
  await A(() => { const T = window.__app.tunnels[2], p = T.routeAt(0.36), q = T.routeAt(0.4); window.__app.walk(p.x, p.z, Math.atan2(-(q.x - p.x), -(q.z - p.z)), 0, p.y + 0.6); });
  await page.keyboard.down('w');
  let maxJump = 0, last = null;
  await clip('walk-tunnel', 50, 0.1, async () => { const c = (await state(0)).cam[1]; if (last !== null) maxJump = Math.max(maxJump, Math.abs(c - last)); last = c; });
  await page.keyboard.up('w');
  report.walkTunnelMaxEyeStep = +maxJump.toFixed(4);
}
// ---- 6. Reduce motion off / on: the same ceiling, one cycle each; and the ease when it is switched
if (want('reduce')) {
  await A(() => window.__app.gotoJelly(0)); await settle();
  await A(() => window.__app.walk(2.6, 4, Math.PI, 0.75));
  for (const on of [false, true]) {
    await A((on) => { window.__app.motion.reduce = on; }, on);
    for (let k = 0; k < 40; k++) await step(0.1); // let the ease settle
    await clip(on ? 'reduce-on' : 'reduce-off', 24, 0.35, null, true);
  }
  // the ease: switch on, sample the factors every 0.1 s for 2 s
  await A(() => { window.__app.motion.reduce = false; }); for (let k = 0; k < 40; k++) await step(0.1);
  await A(() => { window.__app.motion.reduce = true; });
  const ease = []; for (let k = 0; k <= 20; k++) { ease.push(await A(() => window.__app.motion.factors)); await step(0.1); }
  report.reduceEase = ease.map((f, k) => `${(k / 10).toFixed(1)} s: bob ${f.bob.toFixed(2)} pulse ${f.pulse.toFixed(2)} speed ${f.speed.toFixed(2)}`);
  await A(() => { window.__app.motion.reduce = false; });
}
// ---- 7. every jelly relaxed and contracted (before/after), from inside its plaza looking up and across
if (want('jellies')) {
  for (let i = 0; i < 6; i++) {
    await A((i) => window.__app.gotoJelly(i), i); await settle();
    await A((i) => { const J = window.__app.jellies[i], c = J.group.position; window.__app.cam(c.x + 52, c.y + 6, c.z + 30, c.x, c.y + 14, c.z); }, i);
    const amp = (await A((i) => [0.034, 0.030, 0.028, 0.038, 0.032, 0.033][i], i));
    for (const [name, ok] of [['relaxed', (s) => s.pulse < amp * 0.01], ['contracted', (s) => s.pulse > amp * 0.985]]) {
      for (let k = 0; k < 200; k++) { if (ok(await state(i))) break; await step(0.05); }
      await settleFrames(); await page.screenshot({ path: `${out}/jelly${i + 1}-${name}.png` });
    }
  }
  await A(() => window.__app.view('all')); await step(0.1); await settleFrames(); await page.screenshot({ path: `${out}/all-six.png` });
}
// ---- 8. a borrowed interior light stays put in its room while the two jellies bob out of step
if (want('lights')) {
  await A(() => window.__app.gotoJelly(1)); await settle();
  const b = await A(() => window.__app.building('cloakroom'));
  await A(([b]) => { const [cx, , cz] = b.center; window.__app.walk(cx, cz, 0, 0, b.base + 0.3); }, [b]);
  for (let k = 0; k < 30; k++) await step(0.1);
  const rel = [];
  for (let k = 0; k < 30; k++) { rel.push(await A(() => { const A = window.__app, J = A.jellies[1], L = A.jellies[0].heroInterior.lights[0]; L.updateWorldMatrix(true, false); const e = L.matrixWorld.elements; return [+(e[12] - J.group.position.x).toFixed(4), +(e[13] - J.group.position.y).toFixed(4), +(e[14] - J.group.position.z).toFixed(4), A.activeInterior()]; })); await step(0.3); }
  const ys = rel.map((r) => r[1]);
  report.borrowedLight = { room: rel[0][3], relYmin: Math.min(...ys), relYmax: Math.max(...ys), samples: rel.length };
}
writeFileSync(`${out}/round11-report.json`, JSON.stringify(report, null, 1));
await A(() => window.__app.hold(null));
console.log(JSON.stringify({ walkTunnelMaxEyeStep: report.walkTunnelMaxEyeStep, borrowedLight: report.borrowedLight }));
console.log((report.reduceEase || []).join('\n'));
console.log(logs.slice(0, 20).join('\n') || 'no page errors');
await browser.close();
