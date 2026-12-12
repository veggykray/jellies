import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto('http://127.0.0.1:5210/?shot&fixedres&q=medium');
await p.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 120000 });
const r = await p.evaluate(async () => {
  const A = window.__app, R = A.renderer, names = () => R.info.programs.map((x) => x.name + '|' + x.cacheKey.slice(0, 50));
  const t = A.tunnels[0];
  await A.gotoJelly(1, 'none');
  const d = t.b.door; A.walk(d.x - t.b.dir.x * 1, d.z - t.b.dir.z * 1, 0, 0, d.y + 0.5);
  for (let i = 0; i < 600; i++) await new Promise(requestAnimationFrame); // 10 s: rooms build nearby
  const out = []; let before = new Set(names());
  const bb = A.building('assembly'), c = bb.center;
  // walk from the door point in to the middle over 120 frames
  for (let i = 0; i <= 160; i++) {
    const f = i / 160, x = d.x + (bb.door[0] + (c[0] - bb.door[0]) * 0.6 - d.x) * f, z = d.z + (bb.door[2] + (c[2] - bb.door[2]) * 0.6 - d.z) * f;
    A.walk(x, z, Math.atan2(-(c[0] - x), -(c[2] - z)), 0, Infinity);
    const t0 = performance.now(); await new Promise(requestAnimationFrame); const ms = performance.now() - t0;
    const nn = names().filter((n) => !before.has(n)); before = new Set(names());
    if (ms > 40 || nn.length) out.push({ i, ms: Math.round(ms), interior: A.activeInterior(), nn });
  }
  return out;
});
console.log(JSON.stringify(r, null, 1)); await b.close();
