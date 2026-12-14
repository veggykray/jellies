// Round 14: pictures of the residents. Usage (with `npm run dev` running):
//   node tools/round14.mjs [outDir] [mode]     env: Q (default high)
// modes:
//   shots    (default) every jelly's streets / plaza with its people (camera on an open walkable spot, turned to where
//            most of them are), the hub busy, close-ups (adult, young), a pest on a wall, people walking a tunnel, and
//            3-frame sequences (same view, 2.5 s apart) of the hub, a plaza and the tunnel
//   quality  the same hub view at Low, Medium and High (?still: everyone frozen where they first stand, so the three
//            pictures differ only by quality)
//   clip     numbered frames of people walking (0.1 s apart) in <outDir>/clip/ (then tools/round11-sheets.py makes
//            clip.gif and a contact sheet)
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
const out = process.argv[2] || 'shots/round14', mode = process.argv[3] || 'shots', Q = process.env.Q || 'high';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const logs = [];
async function open(q, extra = '', jelly = 2) {
  const page = await browser.newPage({ viewport: { width: 1536, height: 760 } });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', (e) => logs.push('pageerror: ' + e.stack));
  await page.goto(`http://127.0.0.1:5210/?shot&q=${q}&jelly=${jelly}${extra}`);
  await page.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 240000 });
  await page.evaluate(() => { window.__app.motion.reduce = false; });
  return page;
}
const goJelly = async (page, i) => {
  await page.evaluate((i) => window.__app.gotoJelly(i, 'none'), i);
  await page.waitForFunction(() => window.__app.switching() !== true, null, { timeout: 120000 });
  await page.evaluate(() => window.__app.residents.buildAllGrids());
};
// a walkable spot 1.7 m up, facing where most residents of jelly i are (4-22 m away, a clear line to each)
const bestCam = (page, i, opts = {}) => page.evaluate(({ i, opts }) => {
  const app = window.__app, R = app.residents, J = app.jellies[i], g = R.grids.get(J), o = J.group.position;
  const ppl = R.agents.filter((a) => a.J === J && !a.T && !a.wall && (opts.pests || !a.pest));
  let best = null;
  for (let k = 0; k < 500; k++) {
    const c = g.cells[Math.floor(Math.random() * g.cells.length)]; if (g.flags[c]) continue;
    const x = g.x(c), z = g.z(c);
    const near = ppl.filter((a) => { const d = Math.hypot(a.x - x, a.z - z); return d > (opts.min ?? 4) && d < (opts.max ?? 22) && g.clear(x, z, a.x, a.z); });
    for (const p of near) {
      const ang = Math.atan2(p.x - x, p.z - z);
      const inCone = near.filter((q) => Math.abs(Math.atan2(Math.sin(Math.atan2(q.x - x, q.z - z) - ang), Math.cos(Math.atan2(q.x - x, q.z - z) - ang))) < 0.42);
      if (!best || inCone.length > best.n) {
        const cx = inCone.reduce((s, q) => s + q.x, 0) / inCone.length, cz = inCone.reduce((s, q) => s + q.z, 0) / inCone.length, cy = inCone.reduce((s, q) => s + q.y, 0) / inCone.length;
        best = { n: inCone.length, pos: [x + o.x, g.y(c) + o.y + (opts.eye ?? 1.7), z + o.z], target: [cx + o.x, cy + o.y + 1.0, cz + o.z] };
      }
    }
  }
  if (best) app.cam(...best.pos, ...best.target);
  return best;
}, { i, opts });
const shot = async (page, name, wait = 900) => { await page.waitForTimeout(wait); await page.screenshot({ path: `${out}/${name}.png` }); const s = await page.evaluate(() => ({ ...window.__app.info(), res: window.__app.residents.stats })); console.log(name, JSON.stringify({ calls: s.calls, tris: s.tris, shown: s.res.visible, lods: s.res.lods, resTris: s.res.tris })); return s; };
const seq = async (page, name, n = 3, gap = 2500) => { for (let k = 1; k <= n; k++) { await shot(page, `${name}-${k}`, k === 1 ? 900 : gap); } };
const NAMES = ['chitin-quarter', 'assembly-bell', 'temple', 'playground', 'bazaar', 'hatchery'];

if (mode === 'shots') {
  const page = await open(Q);
  // 1. every jelly's people
  for (let i = 0; i < 6; i++) {
    await goJelly(page, i);
    await page.waitForTimeout(4000); // let them get walking
    const b = await bestCam(page, i); console.log(NAMES[i], 'camera sees', b?.n, 'residents');
    await shot(page, `plaza-j${i + 1}-${NAMES[i]}`);
    if (i === 0) await seq(page, 'seq-quarter');
  }
  // 2. the hub, busy (from a little higher, wider)
  await goJelly(page, 1); await page.waitForTimeout(3000);
  const hb = await bestCam(page, 1, { min: 8, max: 30, eye: 4.5 }); console.log('hub camera sees', hb?.n);
  await shot(page, 'hub-busy');
  await seq(page, 'seq-hub');
  // 3. close-ups: an adult and a young one, about 3 m away at eye level
  for (const kind of ['adult', 'young']) {
    const r = await page.evaluate((kind) => {
      const app = window.__app, R = app.residents, J = app.jellies[1], g = R.grids.get(J), o = J.group.position;
      const list = R.agents.filter((a) => a.J === J && !a.T && !a.pest && a.sp.kind === kind);
      for (const a of list) for (let k = 0; k < 60; k++) {
        const ang = a.yaw + (Math.random() - 0.5) * 1.4, d = kind === 'young' ? 2.4 : 3.2; // in front of them, so we see faces
        const c = g.nearest(a.x + Math.sin(ang) * d, a.z + Math.cos(ang) * d, 1);
        if (c < 0 || !g.clear(g.x(c), g.z(c), a.x, a.z)) continue;
        a.state = 'idle'; a.timer = 30; // hold still for the picture
        const h = a.sp.height * a.scale;
        app.cam(g.x(c) + o.x, g.y(c) + o.y + (kind === 'young' ? 1.2 : 1.6), g.z(c) + o.z, a.x + o.x, a.y + o.y + h * 0.62, a.z + o.z);
        return a.sp.file;
      }
      return null;
    }, kind);
    console.log('close-up', kind, r);
    await shot(page, `close-${kind}`, 1500);
  }
  // 4. a pest on a wall
  const pw = await page.evaluate(() => { const app = window.__app, J = app.jellies[1], r = app.residents.debugWall(J, 0, 25); if (r) app.cam(...r.cam, ...r.at); return r; });
  console.log('pest on wall', JSON.stringify(pw));
  await shot(page, 'pest-wall', 1500);
  // 5. people walking a tunnel (tunnel 1: Chitin Quarter - Assembly Bell), seen from inside the tube
  const tw = await page.evaluate(() => {
    const app = window.__app, T = app.tunnels[0], R = app.residents, s = T.tubeEnd - 30 / T.length; // 30 m into the tube from the hub end
    R.debugTunnel(T, s, 4);
    const t = app.time(), c = T.floorPoint(s - 14 / T.length, 0, t), f = T.floorPoint(s + 4 / T.length, 0, t);
    app.cam(c.x, c.y + 1.65, c.z, f.x, f.y + 1.1, f.z);
    return true;
  });
  await seq(page, 'tunnel-walkers', 3, 2000);
  await page.close();
}

if (mode === 'quality') {
  let cam = null;
  for (const q of ['low', 'medium', 'high']) {
    const page = await open(q, '&still');
    await page.evaluate(() => window.__app.residents.buildAllGrids());
    if (!cam) cam = await bestCam(page, 1, { max: 30, eye: 2.2 });
    else await page.evaluate((c) => window.__app.cam(...c.pos, ...c.target), cam);
    await shot(page, `quality-${q}`, 2500);
    await page.close();
  }
}

if (mode === 'clip') {
  mkdirSync(`${out}/clip`, { recursive: true });
  const page = await open(Q);
  await page.evaluate(() => window.__app.residents.buildAllGrids());
  await page.waitForTimeout(5000);
  const b = await bestCam(page, 1, { min: 5, max: 18 }); console.log('clip camera sees', b?.n);
  await page.evaluate(() => window.__app.hold(0));
  const step = (dt) => page.evaluate((dt) => new Promise((r) => { window.__app.hold(dt); requestAnimationFrame(() => { window.__app.hold(0); requestAnimationFrame(() => r()); }); }), dt);
  for (let i = 0; i < 50; i++) { await step(0.1); await page.waitForTimeout(120); await page.screenshot({ path: `${out}/clip/${String(i).padStart(3, '0')}.png` }); }
  await page.evaluate(() => window.__app.hold(null));
  console.log('50 frames, 0.1 s apart');
}
writeFileSync(`${out}/round14-${mode}-log.txt`, logs.join('\n'));
console.log(logs.length ? logs.slice(0, 20).join('\n') : 'no console errors or warnings');
await browser.close();
