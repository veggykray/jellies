// Walkability check: flood-fill the layered walking rules from jelly 1's platform, through every tunnel
// into every jelly (round 10: six jellies, six tunnels in a ring), and report which buildings (ground floor and, for towers, the upper floor; for the
// Assembly Hall its gallery and dais) you can reach on foot.
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
const logs = []; page.on('pageerror', (e) => logs.push(e.stack));
await page.goto('http://127.0.0.1:5210/?shot&q=low');
await page.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 180000 });
await page.evaluate(async () => { for (let i = 1; i < window.__app.jellies.length; i++) await window.__app.ensureTown(i); }); // build every town
const res = await page.evaluate(() => {
  const app = window.__app, nav = app.nav;
  for (const t of app.tunnels) for (const d of t.doors) d.open = 1;
  for (const J of app.jellies) {
    for (const b of J.buildings) b.doorState.open = 1;
    // build every interior first, so their furniture and clutter count as obstacles
    for (const s of J.interiors.slots) J.interiors.ensure(s);
  }
  const G = 0.4, STEP = 0.6, key = (i, j, y) => i + ',' + j + ',' + Math.round(y * 4);
  const start = [2.6, 12.5], y0 = nav.groundAt(2.6, 12.5);
  const seen = new Set([key(Math.round(start[0] / G), Math.round(start[1] / G), y0)]);
  const q = [[Math.round(start[0] / G), Math.round(start[1] / G), y0]];
  const pts = [];
  while (q.length && seen.size < 2500000) {
    const [i, j, y] = q.pop(); pts.push([i * G, j * G, y]);
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = (i + di) * G, z = (j + dj) * G;
      // sub-steps like the controls (0.1 m)
      let ok = true, yy = y;
      for (let s = 1; s <= 4; s++) { const sx = i * G + di * G * s / 4, sz = j * G + dj * G * s / 4; if (!nav.canStand(sx, sz, yy)) { ok = false; break; } yy = nav.groundAt(sx, sz, yy); }
      if (!ok) continue;
      const k = key(i + di, j + dj, yy); if (seen.has(k)) continue; seen.add(k); q.push([i + di, j + dj, yy]);
    }
  }
  const out = {};
  for (const J of app.jellies) for (const b of J.buildings) {
    const o = J.group.position, c = b.center.clone().add(o), base = b.base + o.y;
    const hit = (yMin, yMax, rMin, rMax) => pts.some(([x, z, y]) => { const d = Math.hypot(x - c.x, z - c.z); return d >= rMin && d < rMax && y > yMin && y < yMax; });
    const big = b.spec.fn === 'assembly' || b.spec.fn === 'temple';
    const r = { ground: hit(base - 0.1, base + 0.3, big ? 3.4 : 0, big ? 6 : Math.max(1.6, b.R0 - 0.8)), upper: b.tower ? hit(base + b.tower.H1 - 0.2, base + b.tower.H1 + 0.3, 0, b.R0) : null };
    if (b.tower?.spiral) { const T = b.tower; for (const f of [0.25, 0.5, 0.75]) r['ramp' + f] = hit(base + T.hAt(f) - 0.3, base + T.hAt(f) + 0.3, T.ri, T.rU + 2); }
    if (b.spec.fn === 'assembly') { r.gallery = hit(base + 2.0, base + 2.2, 11.5, 14); r.dais = hit(base + 0.4, base + 0.6, 3.7, 6); r.topTier = hit(base + 1.6, base + 1.75, 10.3, 11.9); }
    out[b.spec.id] = r;
  }
  // round 8: the Playground's Great Play Frame (each landing, the look-out), both slides and the bouncy pads
  for (const J of app.jellies) if (J.play && J.cfg.play) {
    const o = J.group.position, Y0 = J.play.Y0 + o.y, a0 = J.play.a0, pc = (th, r) => [o.x + Math.sin(th) * r, o.z + Math.cos(th) * r];
    const hitAt = (th, r, y, rad = 1.0, dy = 0.3) => { const [cx, cz] = pc(th, r); return pts.some(([x, z, yy]) => Math.hypot(x - cx, z - cz) < rad && Math.abs(yy - y) < dy); };
    const lift = (u) => app.frameLift(u);
    const f = {};
    for (const u of [0.5, 1.0, 1.5, 2.0]) f['landing' + u] = hitAt(a0 + u * 2 * Math.PI, 3.6, Y0 + lift(u));
    f.lookout = hitAt(a0 + 2.35 * 2 * Math.PI, 3.3, Y0 + lift(2.35));
    f.slideA_top = hitAt(a0 + 0.02, 5.4, Y0 + lift(1.0), 0.8, 0.5); f.slideB_top = hitAt(a0 + Math.PI - 0.02, 5.4, Y0 + lift(1.5), 0.8, 0.5);
    f.pads = pts.some(([x, z, yy]) => yy > Y0 + 0.1 && yy < Y0 + 0.6 && Math.hypot(x - pc(a0 + 3.4, 14.5)[0], z - pc(a0 + 3.4, 14.5)[1]) < 4.5);
    out['playframe:' + J.cfg.id] = f;
  }
  // round 9: the Drift Bazaar: under the Grand Awning (the food court), each market lane, the outer walk, the jetty paths
  for (const J of app.jellies) if (J.cfg.market) {
    const o = J.group.position, Y0 = J.play.Y0 + o.y, a0 = J.cfg.market.entry, pc = (th, r) => [o.x + Math.sin(th) * r, o.z + Math.cos(th) * r];
    const hitAt = (th, r, rad = 1.0) => { const [cx, cz] = pc(th, r); return pts.some(([x, z, yy]) => Math.hypot(x - cx, z - cz) < rad && Math.abs(yy - Y0) < 0.4); };
    const m = { foodCourt: hitAt(a0, 4.2) && hitAt(a0 + Math.PI, 4.2) && hitAt(a0 + Math.PI / 2, 8.2), reservedGap: hitAt(J.cfg.market.reserved, 26) };
    const cuts = J.play.aves.map((a) => ((a - a0) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI)).sort((a, b) => a - b);
    cuts.forEach((c, i) => { const n = i + 1 < cuts.length ? cuts[i + 1] : cuts[0] + 2 * Math.PI; m['lane' + (i + 1)] = hitAt(a0 + (c + n) / 2, 15.0); m['outerWalk' + (i + 1)] = hitAt(a0 + (c + n) / 2, 20.7, 0.8); });
    out['market:' + J.cfg.id] = m;
  }
  // round 10: the Hatchery's Growing Court: the walk round the mound, between the bed rings, the outer walk, both door paths
  for (const J of app.jellies) if (J.cfg.garden) {
    const o = J.group.position, Y0 = J.play.Y0 + o.y, g = J.cfg.garden, pc = (th, r) => [o.x + Math.sin(th) * r, o.z + Math.cos(th) * r];
    const hitAt = (th, r, rad = 1.0) => { const [cx, cz] = pc(th, r); return pts.some(([x, z, yy]) => Math.hypot(x - cx, z - cz) < rad && Math.abs(yy - Y0) < 0.4); };
    const near = (th, r) => { const [cx, cz] = pc(th, r); let best = 1e9, by = 0; for (const [x, z, yy] of pts) { const d = Math.hypot(x - cx, z - cz); if (d < best) { best = d; by = yy; } } return [Math.round(best * 100) / 100, Math.round((by - Y0) * 100) / 100]; };
    out['garden-near:' + J.cfg.id] = { mound: near(g.nursery.th + 1.5, 4.6), bed: near(g.nursery.th + 1.5, 9.3), d5: near(g.entry, 11), inCourt: pts.filter(([x, z]) => Math.hypot(x - o.x, z - o.z) < 24).length };
    out['garden:' + J.cfg.id] = { moundWalk: hitAt(g.nursery.th + 1.5, 4.6), bedWalk: hitAt(g.nursery.th + 1.5, 9.3), outerWalk: hitAt(g.nursery.th + 1.5, 13.8, 0.6), door5Path: hitAt(g.entry, 11), door6Path: hitAt(g.second, 11), nurseryPath: hitAt(g.nursery.th, 7.1), ...Object.fromEntries((g.more || []).map((a, i) => ['spokePath' + (i || ''), hitAt(a, 11)])) };
  }
  // round 12: every tunnel door (10 tunnels, 20 doors): the paved path to its jetty foot, the top of the jetty just inside
  // the doorway, and the tube floor just outside it
  for (const [ti, T] of app.tunnels.entries()) {
    const r = {};
    for (const [end, D, s] of [['a', T.a, 0], ['b', T.b, 1]]) {
      const o = D.pos, J = D.jelly, by = J.group.position.y - J.restY; // (the jellies bob; pts were walked at this moment)
      const at = (rr, y, rad = 0.9, dy = 0.45) => { const cx = o.x + D.dir.x * rr, cz = o.z + D.dir.z * rr; return pts.some(([x, z, yy]) => Math.hypot(x - cx, z - cz) < rad && Math.abs(yy - y) < dy); };
      r[end + ':path'] = pts.some(([x, z]) => Math.hypot(x - (o.x + D.dir.x * 33), z - (o.z + D.dir.z * 33)) < 1.0);
      r[end + ':jettyTop'] = at(44.2, D.door.y + by, 0.9, 0.6);
      const f = T.routeAt(s === 0 ? 0.1 : 0.9); r[end + ':tube'] = pts.some(([x, z, yy]) => Math.hypot(x - f.x, z - f.z) < 1.0 && Math.abs(yy - f.y) < 3);
    }
    out['doors:' + T.cfg.name] = r;
  }
  const hc = app.jellies[0].house.main.center;
  out.hero = { ground: pts.some(([x, z, y]) => Math.hypot(x - hc.x, z - hc.z) < 1.5) };
  return { visited: pts.length, out };
});
console.log(JSON.stringify(res, null, 1)); console.log(logs.join('\n'));
// round 12: a one-line verdict (every true/false above must be true; the garden-near distances are information)
const fails = []; for (const [k, v] of Object.entries(res.out)) if (!k.startsWith('garden-near')) for (const [kk, vv] of Object.entries(v)) if (vv === false) fails.push(k + ' ' + kk);
console.log(`visited ${res.visited} spots; ${fails.length ? 'NOT REACHABLE: ' + fails.join(', ') : 'everything reachable (every door, floor, stair, jetty and tunnel)'}`);
await browser.close();
