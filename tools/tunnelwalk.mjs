// Walks through a tunnel with the keyboard (W + Shift) from one jellyfish's jetty to the next and
// reports position, which jellyfish is active, how the eye rides the swaying floor, and frame times
// along the way (to catch hitches at the midpoint swap).
// Usage (with `npm run dev` running): node tools/tunnelwalk.mjs [outDir] [tunnel 1|2] [back]
//   env: Q (default medium).  "back" walks it the other way (from the far end).
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] || 'shots/round7/walk'; mkdirSync(out, { recursive: true });
const TI = (+process.argv[3] || 1) - 1, BACK = process.argv[4] === 'back';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const logs = []; page.on('pageerror', (e) => logs.push(e.stack)); page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
await page.goto(`http://127.0.0.1:5210/?shot&fixedres&q=${process.env.Q || 'medium'}${process.env.URLQ || ''}`); // URLQ: extra query, e.g. &still
await page.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 180000 });
// start in the right jellyfish, on its jetty foot, facing along the tunnel
await page.evaluate(async ([ti, back]) => {
  const t = window.__app.tunnels[ti], from = back ? t.cfg.to[0] : t.cfg.from[0];
  await window.__app.gotoJelly(from);
  const a = back ? t.b : t.a, p = a.jettyStart, d = a.dir;
  window.__app.walk(p.x - d.x * 2, p.z - d.z * 2, Math.atan2(-d.x, -d.z), 0, p.y + 0.5);
  window.__ft = []; window.__long = []; let last = performance.now(), progs = window.__app.renderer.info.programs.length;
  window.__dy = 0; window.__dyRate = 0; let lastY = null;
  const loop = () => { const n = performance.now(), dt = n - last; window.__ft.push(dt); last = n;
    // round 11: the largest frame-to-frame change in the eye's height (and that change per second)
    { const y = window.__app.camera.position.y; if (lastY !== null && window.__app.controls.mode === 'walk') { const d = Math.abs(y - lastY); if (d > window.__dy) { window.__dy = d; window.__dyAt = [Math.round(window.__app.camera.position.x), Math.round(y * 100) / 100, Math.round(window.__app.camera.position.z), Math.round(dt)]; } if (dt > 0 && d / (dt / 1000) > window.__dyRate) window.__dyRate = d / (dt / 1000); } lastY = y; }
    // round 8: note every long frame with where you were and whether new shader programs appeared
    const pr = window.__app.renderer.info.programs.length;
    if (dt > 45) { const A = window.__app, c = A.camera.position; window.__long.push({ ms: Math.round(dt), newProgs: pr - progs, names: pr > progs ? window.__app.renderer.info.programs.slice(progs - pr).map((x) => (() => { const all = window.__app.renderer.info.programs, k = x.cacheKey.split(','); const sib = all.filter((y) => y !== x).map((y) => { const q = y.cacheKey.split(','); const d = []; for (let i = 0; i < Math.max(k.length, q.length); i++) if (k[i] !== q[i]) d.push(i + ':' + String(q[i]).slice(0, 20) + '>' + String(k[i]).slice(0, 20)); return { n: y.name, d }; }).sort((a, b) => a.d.length - b.d.length)[0]; return x.name + ' nearest ' + sib.n + ' diff ' + sib.d.slice(0, 8).join(' '); })()) : undefined, jelly: A.activeJelly(), interior: A.activeInterior(), building: A.jellies[A.activeJelly()].interiors.pending?.slot.id, at: [Math.round(c.x), Math.round(c.y), Math.round(c.z)] }); }
    progs = pr; requestAnimationFrame(loop); }; requestAnimationFrame(loop);
}, [TI, BACK]);
await page.waitForFunction(() => window.__app.switching?.() !== true, null, { timeout: 90000 });
await page.keyboard.down('Shift'); await page.keyboard.down('w');
const rows = [], t0 = Date.now();
let arrived = 0, shots = 0, worstAll = 0, swapAt = null, maxRide = 0;
for (let i = 0; i < 150; i++) {
  await page.waitForTimeout(1000);
  const r = await page.evaluate(([ti, back]) => {
    const A = window.__app, t = A.tunnels[ti], cam = A.camera.position, q = t.param(cam);
    const s = back ? 1 - q.s : q.s; // progress along the walk
    if (s < 0.99 && q.s >= 0) { const target = t.routeAt(back ? q.s - 0.04 : q.s + 0.04); A.setYaw(Math.atan2(-(target.x - cam.x), -(target.z - cam.z))); }
    const ft = window.__ft.splice(0), worst = Math.max(...ft);
    const c = A.controls, ride = c.ride ? c.ride(cam.x, cam.z, c.footY, performance.now() / 1000) : null;
    return { s: +s.toFixed(3), d: +q.d.toFixed(2), eye: +(cam.y - q.y).toFixed(2), ride: ride ? +ride.length().toFixed(2) : 0, jelly: A.activeJelly(), doors: t.doors.map((d) => +d.open.toFixed(2)), worstMs: Math.round(worst), avgMs: +(ft.reduce((a, b) => a + b, 0) / ft.length).toFixed(1) };
  }, [TI, BACK]);
  rows.push(r);
  worstAll = Math.max(worstAll, r.worstMs); maxRide = Math.max(maxRide, r.ride);
  if (swapAt === null && rows.length > 1 && r.jelly !== rows[0].jelly) swapAt = r.s;
  if (i % 5 === 0 || r.s > 0.98) console.log(`${String(Math.round((Date.now() - t0) / 1000)).padStart(3)} s  ` + JSON.stringify(r));
  // (NOSHOTS=1: no pictures; a headless screenshot reads the frame back and can stall a frame by itself)
  for (const f of [0.15, 0.5, 0.85]) if (!process.env.NOSHOTS && shots < 3 && r.s >= f && shots === [0.15, 0.5, 0.85].indexOf(f)) { await page.screenshot({ path: `${out}/tunnel${TI + 1}${BACK ? '-back' : ''}-${Math.round(f * 100)}.png` }); shots++; }
  if (r.s >= 0.995 || (r.s < 0 && i > 10)) { if (++arrived > 6) break; }
}
await page.keyboard.up('w'); await page.keyboard.up('Shift');
const last = rows[rows.length - 1];
const dy = await page.evaluate(() => [window.__dy, window.__dyRate, window.__dyAt]);
console.log('largest eye step at (x, y, z, frame ms): ' + JSON.stringify(dy[2]));
console.log(`\nwalk time ${rows.length} s, jellyfish swapped at s=${swapAt}, ended in jelly ${last.jelly + 1}, worst frame ${worstAll} ms, biggest sway ride ${maxRide} m, largest eye-height step ${dy[0].toFixed(3)} m in one frame (fastest ${dy[1].toFixed(2)} m/s)`);
const longs = await page.evaluate(() => window.__long);
console.log('shader warm-ups: ' + JSON.stringify(await page.evaluate(() => window.__warmLog)));
console.log('long frames (> 45 ms): ' + (longs.length ? '\n' + longs.map((l) => '  ' + JSON.stringify(l)).join('\n') : 'none'));
console.log(logs.join('\n'));
if (process.env.DUMPKEYS) console.log(await page.evaluate(() => { const A = window.__app, R = A.renderer; let m; A.scene.traverse((o) => { if (o.name === "basinWater") m = o.material; }); const pr = R.properties.get(m).programs; return "basin keys:\n" + (pr ? [...pr.keys()] : []).map((k) => k.split(",").slice(0, 56).join(",")).join("\n"); }));
await browser.close();
