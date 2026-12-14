// Frame-rate benchmark: every view at every quality level, with vsync off so we see the real cost.
// Usage (with `npm run dev` running):  node tools/perf.mjs [label]
// env: URL, W, H, DPR (defaults match Steve's laptop: 1536x760 CSS px at 250% scaling), VIEWS, QS, SECS
import { chromium } from 'playwright-core';

const label = process.argv[2] || 'run';
const base = process.env.URL || 'http://127.0.0.1:5210/';
const W = +(process.env.W || 1536), H = +(process.env.H || 760), DPR = +(process.env.DPR || 2.5);
// default list (round 7): the round 6 views plus jelly 3, tunnel 2, the temple and its shrines
const VIEWS = (process.env.VIEWS || 'wide,front,interior,town,streets,hall,tower,jellies,all,tunnel,inTunnel,tunnel2,inTunnel2,plaza,assembly,assemblyHall,gallery,council,temple,templePlaza,climb,altar,offering,bellringer,pilgrims,censers,tidewatch,tunnel3,inTunnel3,playPlaza,playFrame,playground,ballpitHall,puppet,snacks,familya,familyb,minders,toyshop,tunnel4,inTunnel4,bazaarSquare,marketLane,bazaar,teahallIn,guild,weighhouse,lanternmaker,clothhouse,curios,porters,tunnel5,inTunnel5,tunnel6,inTunnel6,growingCourt,hatchery,nurseryIn,greenhouseIn,keeper,seedvault,pottingshed,sporelab,roost').split(',');
const QS = (process.env.QS || 'low,medium,high').split(',');
const SECS = +(process.env.SECS || 3);
// the bed view: standing in the main room looking through the arch into the sleeping pod
const SPECIAL = { bed: { walk: [0.3, -2.4, -1.18, -0.2] }, hall: { inside: 'hearth' }, tower: { inside: 'stargazer' },
  // round 6: the Assembly Bell (jelly 2) and the tunnel
  gallery: { gallery: 'assembly' }, council: { inside: 'council' },
  // round 7: the Temple of the Tide (jelly 3): the shrines from just inside their doors, climbing the spiral
  offering: { inside: 'offering' }, bellringer: { inside: 'bellringer' }, pilgrims: { inside: 'pilgrims' }, censers: { inside: 'censers' }, tidewatch: { inside: 'tidewatch' },
  climb: { climb: 0.45 },
  // round 9: the Drift Bazaar's rooms (teahallIn is a view of its own)
  guild: { inside: 'guild' }, weighhouse: { inside: 'weighhouse' }, lanternmaker: { inside: 'lanternmaker' }, clothhouse: { inside: 'clothhouse' }, curios: { inside: 'curios' }, porters: { inside: 'porters' },
  // round 10: the Hatchery Garden's rooms (nurseryIn and greenhouseIn are views of their own)
  keeper: { inside: 'keeper' }, seedvault: { inside: 'seedvault' }, pottingshed: { inside: 'pottingshed' }, sporelab: { inside: 'sporelab' }, roost: { inside: 'roost' },
  // round 8: the Playground Bell's rooms
  puppet: { inside: 'puppet' }, snacks: { inside: 'snacks' }, familya: { inside: 'familya' }, familyb: { inside: 'familyb' }, minders: { inside: 'minders' }, toyshop: { inside: 'toyshop' } };

const browser = await chromium.launch({
  channel: process.env.CHANNEL || 'msedge', headless: true,
  args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit', ...(process.env.IGPU ? ['--force_low_power_gpu'] : [])],
});
const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR });
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));

const rows = [];
for (const q of QS) {
  await page.goto(`${base}?shot&sync&q=${q}${process.env.X ? '&' + process.env.X : ''}`);
  await page.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 180000 });
  const gpu = await page.evaluate(() => window.__app.gpu?.() || '?');
  if (q === QS[0]) console.log(`GPU: ${gpu}  viewport ${W}x${H} @${DPR}x`);
  for (const v of VIEWS) {
    const sp = SPECIAL[v];
    if (sp?.walk) await page.evaluate((w) => window.__app.walk(...w), sp.walk);
    else if (sp?.inside) await page.evaluate((id) => { // just inside a district building's door, looking in
      const b = window.__app.building(id), [cx, , cz] = b.center, [dx, , dz] = b.door, l = Math.hypot(dx - cx, dz - cz);
      const vx = (dx - cx) / l, vz = (dz - cz) / l;
      window.__app.walk(cx + vx * l * 0.55, cz + vz * l * 0.55, Math.atan2(vx, vz), -0.1, b.base + 0.3);
    }, sp.inside);
    else if (sp?.gallery) await page.evaluate((id) => { // the Assembly Hall's back gallery, looking across the tiers
      const b = window.__app.building(id), [cx, , cz] = b.center, [dx, , dz] = b.door, l = Math.hypot(dx - cx, dz - cz);
      const vx = (dx - cx) / l, vz = (dz - cz) / l;
      window.__app.walk(cx - vx * 12.2 + vz * 2, cz - vz * 12.2 - vx * 2, Math.atan2(-vx, -vz) + 0.15, -0.12, b.base + 2.6);
    }, sp.gallery);
    else if (sp?.climb) await page.evaluate((f) => { // on the temple's spiral ramp, looking up the climb
      const j = window.__app.jellies[2], b = j.buildings.find((x) => x.tower?.spiral), T = b.tower, o = j.group.position;
      const at = (f, dr = 0, dth = 0) => b.toWorld(T.a0 + f * T.sweep + dth, (T.ri + T.roAt(T.hAt(f))) / 2 + dr, b.base + T.hAt(f)).add(o);
      const p = at(f), q = at(f + 0.05, -0.4, 0.2);
      window.__app.walk(p.x, p.z, Math.atan2(-(q.x - p.x), -(q.z - p.z)), 0.12, p.y + 0.3);
    }, sp.climb);
    else await page.evaluate((k) => window.__app.view(k), v);
    await page.waitForFunction(() => window.__app.switching?.() !== true, null, { timeout: 60000 }); // a jelly's town still building
    // round 14: the residents of a jelly appear once its walk grid is laid (a few frames after its town is ready)
    await page.waitForFunction(() => { const r = window.__app.residents; if (!r || !r.crowd) return true; const J = window.__app.jellies[window.__app.activeJelly()]; return !J.townReady || r.grids.has(J); }, null, { timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(1500); // let shaders compile and shadows settle
    const r = await page.evaluate(async (secs) => {
      const t = []; let last = performance.now(); const end = last + secs * 1000;
      while (performance.now() < end) { await new Promise(requestAnimationFrame); const n = performance.now(); t.push(n - last); last = n; }
      t.sort((a, b) => a - b);
      const med = t[Math.floor(t.length / 2)], p95 = t[Math.floor(t.length * 0.95)];
      const rs = window.__app.residents?.stats;
      return { fps: +(1000 / med).toFixed(0), ms: +med.toFixed(1), p95: +p95.toFixed(1), ...window.__app.info(), res: rs ? `${rs.visible}/${(rs.tris / 1000).toFixed(1)}k` : '-' };
    }, SECS);
    rows.push({ q, view: v, ...r });
    console.log(`${q.padEnd(6)} ${v.padEnd(9)} ${String(r.fps).padStart(4)} fps  ${String(r.ms).padStart(5)} ms (p95 ${r.p95})  calls ${r.calls}  tris ${r.tris}  tex ${r.textures}  progs ${r.programs}  lights ${r.lights ?? '-'}  residents ${r.res}`);
  }
}
console.log(`\n| quality | view | fps | frame ms | draw calls | triangles |\n|---|---|---|---|---|---|`);
for (const r of rows) console.log(`| ${r.q} | ${r.view} | ${r.fps} | ${r.ms} | ${r.calls} | ${(r.tris / 1000).toFixed(0)}k |`);
if (logs.length) console.log('\nconsole errors:\n' + logs.slice(0, 20).join('\n'));
await browser.close();
