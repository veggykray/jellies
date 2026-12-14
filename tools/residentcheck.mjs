// Round 14: run the residents for a few simulated minutes in every jelly and tunnel and prove none of them ever
//   - stands where the player couldn't (NavWorld.canStand: walls, railings, furniture, edges, low ceilings),
//   - floats above or sinks into the floor (feet within 0.35 m of NavWorld.groundAt),
//   - walks a step the player couldn't (the halfway point of every step standable too),
//   - goes inside a building (residents keep to the streets; a climbing pest stays outside the shell),
//   - goes through a closed iris door, leaves a tunnel's walkable strip, or falls (a sudden drop).
// Usage (with `npm run dev` running):  node tools/residentcheck.mjs [minutes=5] [quality=medium]
import { chromium } from 'playwright-core';
const MIN = +(process.argv[2] || 5), Q = process.argv[3] || 'medium';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
const logs = []; page.on('pageerror', (e) => logs.push(e.stack));
page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
await page.goto(`http://127.0.0.1:5210/?shot&q=${Q}&still${process.env.SEED ? '&resseed=' + process.env.SEED : ''}`); // ?still: the page's own frames don't move them; we step them here
await page.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 240000 });
await page.evaluate(async () => { for (let i = 0; i < window.__app.jellies.length; i++) await window.__app.ensureTown(i); });
console.log('grids', await page.evaluate(() => { const n = window.__app.residents.buildAllGrids(); return n + ' ' + JSON.stringify(window.__app.residents.stats.gridMs); }));
const res = await page.evaluate(({ MIN }) => {
  const app = window.__app, R = app.residents, nav = app.nav;
  const out = { minutes: MIN, steps: 0, agentSteps: 0, people: 0, pests: 0, fails: {}, examples: [], trips: 0, wallClimbs: 0, walked: 0, maxStep: 0 };
  const fail = (k, a, extra) => { out.fails[k] = (out.fails[k] || 0) + 1; if (out.examples.length < 25) out.examples.push({ k, who: a.sp.file, jelly: a.J.cfg.id, T: a.T ? app.tunnels.indexOf(a.T) + 1 : null, s: a.s, state: a.state, ...extra }); };
  const prev = new Map(), wasT = new Map(), wasWall = new Map(), seen = new Set();
  const doorClosedPass = (a, s0, s1) => { for (const dr of a.T.doors) if ((s0 - dr.s) * (s1 - dr.s) < 0 && dr.open < 0.8) return true; return false; };
  for (const a of R.agents) a.d = 0; // treat everyone as in sight: they must wait for the irises
  const lastOpen = new Map(); out.doorOpenings = 0;
  const check = (t, agents) => {
    out.steps++;
    for (const T of app.tunnels) for (const dr of T.doors) { const o = lastOpen.get(dr) ?? dr.open; if (o < 0.5 && dr.open >= 0.5) out.doorOpenings++; lastOpen.set(dr, dr.open); }
    for (const a of agents) {
      a.d = 0; seen.add(a);
      out.agentSteps++;
      const p = prev.get(a), inT = !!a.T;
      if (a.T) {
        // the tunnel's walkable strip (people 0.95 m either side of the middle, jetties 0.84 m)
        if (Math.abs(a.lane) > 0.8 || a.s < -1e-6 || a.s > 1 + 1e-6) fail('offTunnelStrip', a, { lane: a.lane });
        if (p && p.T === a.T && doorClosedPass(a, p.s, a.s)) fail('throughClosedDoor', a, { s0: p.s, s1: a.s });
        if (a.s > 0.002 && a.s < 0.998 && a.T.surfaces[0](a.T.routeAt(a.s).x, a.T.routeAt(a.s).z) === null) fail('tunnelNoFloor', a, {});
        prev.set(a, { T: a.T, s: a.s });
      } else if (a.wall) {
        const W = a.wall, b = W.b, o = a.J.group.position, wp = R.worldOf(a, t);
        const L = b.local(wp.x - o.x, wp.z - o.z), y = wp.y - o.y - b.base;
        if (y > 0.05 && y < b.H && L.d < b.car.radiusAt(L.th, Math.min(b.H - 0.05, Math.max(0.05, y))) - 0.02) fail('insideBuilding(pest)', a, { y, d: L.d });
        if (W.k >= 1 && !W.leaving) { const th = W.th, h = W.h; if (Math.abs(Math.atan2(Math.sin(th), Math.cos(th))) < 0.8) fail('pestOnDoor', a, { th }); }
        const gy = nav.groundAt(wp.x, wp.z, wp.y + 0.5); if (wp.y < gy - 0.08) fail('pestBelowGround', a, { wy: wp.y, gy });
        if (!wasWall.get(a)) out.wallClimbs++;
        prev.set(a, null);
      } else {
        const o = a.J.group.position, wx = a.x + o.x, wy = a.y + o.y, wz = a.z + o.z;
        if (!nav.canStand(wx, wz, wy)) fail('cantStand', a, { x: +a.x.toFixed(2), z: +a.z.toFixed(2), y: +a.y.toFixed(2) });
        const gy = nav.groundAt(wx, wz, wy); if (Math.abs(gy - wy) > 0.35) fail('offFloor', a, { dy: +(wy - gy).toFixed(2) });
        for (const b of a.J.buildings) { const L = b.local(a.x, a.z); if (L.d < b.R0 - 0.1 && a.y > b.base - 0.5 && a.y < b.base + b.H) fail('insideBuilding', a, { b: b.spec.id }); }
        if (p && p.J === a.J && !p.T && !wasT.get(a)) {
          const d = Math.hypot(a.x - p.x, a.z - p.z); out.walked += d; out.maxStep = Math.max(out.maxStep, d);
          if (d > 0.05) { const mx = (a.x + p.x) / 2 + o.x, mz = (a.z + p.z) / 2 + o.z; if (!nav.canStand(mx, mz, (a.y + p.y) / 2 + o.y)) fail('stepThroughBlocker', a, { x: +a.x.toFixed(2), z: +a.z.toFixed(2) }); }
          if (Math.abs(a.y - p.y) > 0.5) fail('fall', a, { dy: a.y - p.y });
          if (d > 1.0) fail('teleport', a, { d });
        }
        if (wasT.get(a)) out.trips++;
        prev.set(a, { J: a.J, x: a.x, y: a.y, z: a.z });
      }
      wasT.set(a, inT); wasWall.set(a, !!a.wall);
    }
  };
  const t0 = performance.now();
  try { R.simulate(MIN * 60, 1 / 30, check); } catch (e) { out.crash = e.stack; }
  out.ms = Math.round(performance.now() - t0);
  out.people = [...seen].filter((a) => !a.pest).length; out.pests = [...seen].filter((a) => a.pest).length;
  out.walked = Math.round(out.walked); out.maxStep = +out.maxStep.toFixed(3);
  out.now = { inJellies: R.agents.filter((a) => !a.T).length, inTunnels: R.agents.filter((a) => a.T).length, onWalls: R.agents.filter((a) => a.wall).length };
  return out;
}, { MIN });
console.log(JSON.stringify(res, null, 1));
const nf = Object.values(res.fails).reduce((s, n) => s + n, 0);
console.log(`${res.people} people and ${res.pests} pests, ${res.minutes} simulated minutes (${res.agentSteps} resident-steps), ${res.trips} tunnel trips finished, ${res.doorOpenings} irises opened for them, ${res.wallClimbs} wall climbs: ${nf ? 'PROBLEMS ' + JSON.stringify(res.fails) : 'RESIDENTS OK (never off a walkable floor, through a wall or door, inside a building, or falling)'}`);
if (logs.length) console.log(logs.slice(0, 10).join('\n'));
await browser.close();
