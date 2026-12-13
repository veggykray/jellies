// Door and spacing check (round 12): reads the running page and reports
//  1. every tunnel door: how far its path and jetty (a straight line from the plaza edge, r 20, out to the door,
//     r 45.6) pass from each building's footprint (perpendicular distance minus the footprint radius). Under 2.6 m
//     means the paved path (1.3 m half-width) or its lamps would touch the building.
//  2. doors of the same bell: the angle between neighbours (the jetties are 2.2 m wide, start at r 35.5).
//  3. spacing: the closest any two tunnels come (centre lines, outside the bells), the closest a tunnel passes
//     another jelly's bell (not its own ends), and the closest two bells are.
// Usage (with `npm run dev` running):  node tools/doorcheck.mjs <outDir>
import { chromium } from 'playwright-core';
import { mkdirSync, writeFileSync } from 'node:fs';
const out = process.argv[2] || 'shots/round12'; mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
const errs = []; page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
await page.goto('http://127.0.0.1:5210/?shot&q=low&still');
await page.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 180000 });
const D = await page.evaluate(() => {
  const A = window.__app;
  return {
    jellies: A.jellies.map((j) => ({ name: j.cfg.name, pos: j.group.position.toArray(), b: j.buildings.filter((b) => Math.hypot(b.center.x, b.center.z) > 5).map((b) => ({ id: b.spec.id, x: b.center.x, z: b.center.z, R0: b.R0 })) })),
    tunnels: A.tunnels.map((t) => ({ name: t.cfg.name, from: t.cfg.from, to: t.cfg.to, length: t.length, tube: t.tubeLength, pts: Array.from({ length: 121 }, (_, i) => t.routeAt(i / 120).toArray()) })),
  };
});
await browser.close();
const lines = [], say = (s) => { console.log(s); lines.push(s); };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
let worst = 1e9, ok = true;
say('1. door paths vs buildings (clearance in m; want >= 2.6)');
const doorsOf = D.jellies.map(() => []);
for (const t of D.tunnels) for (const [j, th] of [t.from, t.to]) doorsOf[j].push({ th, t: t.name });
D.jellies.forEach((J, j) => {
  for (const d of doorsOf[j]) {
    let best = 1e9, who = '';
    const ux = Math.sin(d.th), uz = Math.cos(d.th);
    for (const b of J.b) {
      const along = b.x * ux + b.z * uz; if (along < 15) continue;
      const perp = Math.abs(b.x * uz - b.z * ux) - b.R0; if (perp < best) { best = perp; who = b.id; }
    }
    worst = Math.min(worst, best); const good = best >= 2.6; ok &&= good;
    say(`  jelly ${j + 1} ${J.name}, ${d.t} door at ${d.th.toFixed(3)}: ${best.toFixed(1)} m from ${who} ${good ? 'OK' : 'TOO CLOSE'}`);
  }
  const s = doorsOf[j].map((d) => d.th).sort((a, b) => a - b), gaps = s.map((a, i) => wrap((s[(i + 1) % s.length]) - a + (i + 1 === s.length ? 0 : 0)));
  const minGap = Math.min(...s.map((a, i) => { const n = s[(i + 1) % s.length] + (i + 1 === s.length ? 2 * Math.PI : 0); return n - a; }));
  say(`  jelly ${j + 1}: ${s.length} doors, closest two ${(minGap * 180 / Math.PI).toFixed(0)} degrees apart`);
});
say('2. spacing');
const P = D.tunnels.map((t) => t.pts);
const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const outside = (p) => D.jellies.every((J) => Math.hypot(p[0] - J.pos[0], p[2] - J.pos[2]) > 60);
let tt = 1e9, tw = '';
for (let a = 0; a < P.length; a++) for (let b = a + 1; b < P.length; b++) for (const p of P[a]) { if (!outside(p)) continue; for (const q of P[b]) { if (!outside(q)) continue; const d = dist2(p, q); if (d < tt) { tt = d; tw = `${D.tunnels[a].name} / ${D.tunnels[b].name}`; } } }
say(`  closest two tunnels (outside every bell): ${tt.toFixed(0)} m (${tw})`);
let tb = 1e9, tbw = '';
D.tunnels.forEach((t, a) => D.jellies.forEach((J, j) => { if (j === t.from[0] || j === t.to[0]) return; for (const p of P[a]) { const d = Math.hypot(p[0] - J.pos[0], p[2] - J.pos[2]); if (d < tb) { tb = d; tbw = `${t.name} / jelly ${j + 1}`; } } }));
say(`  closest a tunnel passes another jelly's centre: ${tb.toFixed(0)} m (${tbw}; the bell is 46 m across the middle, tentacles spread ~60 m)`);
let bb = 1e9; for (let a = 0; a < D.jellies.length; a++) for (let b = a + 1; b < D.jellies.length; b++) bb = Math.min(bb, dist2(D.jellies[a].pos, D.jellies[b].pos));
say(`  closest two jellies (centres): ${bb.toFixed(0)} m`);
ok &&= tt > 40 && tb > 90;
say('3. tunnels (door to door along the floor, and the tube alone)');
for (const t of D.tunnels) say(`  ${t.name}: jelly ${t.from[0] + 1} <-> jelly ${t.to[0] + 1}: ${t.length.toFixed(0)} m jetty foot to jetty foot, tube ${t.tube.toFixed(0)} m`);
say(errs.length ? 'page errors:\n  ' + errs.slice(0, 5).join('\n  ') : 'no page errors');
say(ok && !errs.length ? 'DOORS OK' : 'DOOR PROBLEM');
writeFileSync(`${out}/doorcheck.txt`, lines.join('\n') + '\n');
