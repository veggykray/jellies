// Moving-shadow check (round 7). For each place, walks the camera a few small steps (and turns the head),
// saving a frame at each step, once per variant (everything on / sun shadows off / ambient occlusion off /
// post-processing off / environment reflections off). Ghost shadows that slide with the camera show up as
// shapes that change between neighbouring frames in one variant and are missing in another.
// It also measures "staleness": at every step it redraws the sun's shadow map and compares the frame before
// and after. A stale shadow map (something moved but the map wasn't redrawn) gives a big difference.
//
// Usage (with `npm run dev` running):
//   node tools/shadowcheck.mjs [outDir] [places] [variants]
//   places:   comma list (default: all) from PLACES below
//   variants: comma list (default: all,noshadow,noao,nopost,noenv)
//   env: Q (default high)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] || 'shots/round8/shadows';
const want = (process.argv[3] || '').split(',').filter(Boolean);
const variants = (process.argv[4] || 'all,noshadow,noao,nopost,noenv').split(',');
const Q = process.env.Q || 'high';
mkdirSync(out, { recursive: true });

// each place: (app) => { jelly, x, z, yaw, pitch, y, dx, dz } evaluated in the page
const PLACES = {
  // Steve's spot: the Assembly Hall floor beside the tiers, the pool rim on the right
  assemblyFloor: `(() => { const b = __app.building('assembly'); const [cx,,cz] = b.center, [dx,,dz] = b.door; let vx = dx-cx, vz = dz-cz; const l = Math.hypot(vx,vz); vx/=l; vz/=l;
    const sx = -vz, sz = vx; return { jelly: 1, x: cx + vx*5.0 + sx*1.0, z: cz + vz*5.0 + sz*1.0, yaw: Math.atan2(sx, sz) + 0.35, pitch: -0.32, y: b.base + 0.3, mx: -sx*0.25, mz: -sz*0.25 }; })()`,
  assemblyPlaza: `(() => { const J = __app.jellies[1], c = J.group.position, sp = J.cfg.spawn; const x = c.x + Math.sin(sp.th)*sp.d, z = c.z + Math.cos(sp.th)*sp.d;
    return { jelly: 1, x, z, yaw: sp.th + 0.5, pitch: -0.25, y: Infinity, mx: -Math.sin(sp.th)*0.3, mz: -Math.cos(sp.th)*0.3 }; })()`,
  nursery: `(() => { const b = __app.building('nursery'); const [cx,,cz] = b.center, [dx,,dz] = b.door; let vx = dx-cx, vz = dz-cz; const l = Math.hypot(vx,vz); vx/=l; vz/=l;
    return { jelly: 0, x: cx + vx*l*0.45, z: cz + vz*l*0.45, yaw: Math.atan2(vx, vz), pitch: -0.3, y: b.base + 0.3, mx: -vx*0.2, mz: -vz*0.2 }; })()`,
  hearth: `(() => { const b = __app.building('hearth'); const [cx,,cz] = b.center, [dx,,dz] = b.door; let vx = dx-cx, vz = dz-cz; const l = Math.hypot(vx,vz); vx/=l; vz/=l;
    return { jelly: 0, x: cx + vx*l*0.5, z: cz + vz*l*0.5, yaw: Math.atan2(vx, vz) + 0.3, pitch: -0.3, y: b.base + 0.3, mx: -vx*0.2, mz: -vz*0.2 }; })()`,
  hero: `({ jelly: 0, x: 0.6, z: 0.2, yaw: 0.2, pitch: -0.3, y: 1.5, mx: -0.05, mz: -0.25 })`,
  tunnel1: `(() => { const t = __app.tunnels[0], p = t.at(0.3).p, q = t.at(0.36).p; return { jelly: -1, x: p.x, z: p.z, yaw: Math.atan2(-(q.x-p.x), -(q.z-p.z)), pitch: -0.25, y: p.y + 0.5, mx: (q.x-p.x)*0.05, mz: (q.z-p.z)*0.05 }; })()`,
  templeFloor: `(() => { const b = __app.building('temple'); if (!b) return null; const [cx,,cz] = b.center, [dx,,dz] = b.door; let vx = dx-cx, vz = dz-cz; const l = Math.hypot(vx,vz); vx/=l; vz/=l;
    return { jelly: 2, x: cx + vx*l*0.55, z: cz + vz*l*0.55, yaw: Math.atan2(vx, vz) + 0.25, pitch: -0.3, y: b.base + 0.3, mx: -vx*0.25, mz: -vz*0.25 }; })()`,
  templePlaza: `(() => { const J = __app.jellies[2]; if (!J) return null; const c = J.group.position, sp = J.cfg.spawn; const x = c.x + Math.sin(sp.th)*sp.d, z = c.z + Math.cos(sp.th)*sp.d;
    return { jelly: 2, x, z, yaw: sp.th + 0.4, pitch: -0.25, y: Infinity, mx: -Math.sin(sp.th)*0.3, mz: -Math.cos(sp.th)*0.3 }; })()`,
  // round 8: the Playground plaza, its biggest room (the Ball-Pit Hall), tunnel 3, and inside the play frame
  playPlaza: `(() => { const J = __app.jellies[3]; if (!J) return null; const c = J.group.position, sp = J.cfg.spawn; const x = c.x + Math.sin(sp.th)*sp.d, z = c.z + Math.cos(sp.th)*sp.d;
    return { jelly: 3, x, z, yaw: sp.th + 0.3, pitch: -0.2, y: Infinity, mx: -Math.sin(sp.th)*0.3, mz: -Math.cos(sp.th)*0.3 }; })()`,
  ballpit: `(() => { const b = __app.building('ballpit'); if (!b) return null; const [cx,,cz] = b.center, [dx,,dz] = b.door; let vx = dx-cx, vz = dz-cz; const l = Math.hypot(vx,vz); vx/=l; vz/=l;
    return { jelly: 3, x: cx + vx*l*0.6, z: cz + vz*l*0.6, yaw: Math.atan2(vx, vz) + 0.2, pitch: -0.3, y: b.base + 0.3, mx: -vx*0.2, mz: -vz*0.2 }; })()`,
  playFrame: `(() => { const J = __app.jellies[3]; if (!J || !J.play) return null; const c = J.group.position, a = J.cfg.play.entry + 0.25 * Math.PI * 2;
    return { jelly: 3, x: c.x + Math.sin(a)*3.3, z: c.z + Math.cos(a)*3.3, yaw: a + Math.PI / 2, pitch: -0.2, y: c.y + J.play.Y0 + 1.2, mx: Math.cos(a)*0.15, mz: -Math.sin(a)*0.15 }; })()`,
  // round 9: the Drift Bazaar (under the Grand Awning, looking across the food court), the biggest room (the Tea & Food Hall), tunnel 4
  bazaarPlaza: `(() => { const J = __app.jellies[4]; if (!J) return null; const c = J.group.position, a = J.cfg.market.entry, Y0 = J.play ? J.play.Y0 : -9.8;
    return { jelly: 4, x: c.x + Math.sin(a)*8, z: c.z + Math.cos(a)*8, yaw: a, pitch: -0.15, y: c.y + Y0 + 0.3, mx: Math.cos(a)*0.2, mz: -Math.sin(a)*0.2 }; })()`,
  teahall: `(() => { const b = __app.building('teahall'); if (!b) return null; const [cx,,cz] = b.center, [dx,,dz] = b.door; let vx = dx-cx, vz = dz-cz; const l = Math.hypot(vx,vz); vx/=l; vz/=l;
    return { jelly: 4, x: cx + vx*l*0.6, z: cz + vz*l*0.6, yaw: Math.atan2(vx, vz) + 0.2, pitch: -0.3, y: b.base + 0.3, mx: -vx*0.2, mz: -vz*0.2 }; })()`,
  tunnel4: `(() => { const t = __app.tunnels[3]; if (!t) return null; const p = t.at(0.6).p, q = t.at(0.66).p; return { jelly: -1, x: p.x, z: p.z, yaw: Math.atan2(-(q.x-p.x), -(q.z-p.z)), pitch: -0.25, y: p.y + 0.5, mx: (q.x-p.x)*0.05, mz: (q.z-p.z)*0.05 }; })()`,
  // round 10: the Hatchery Garden (the Growing Court, the biggest room: the Greenhouse Dome), tunnels 5 and 6
  growingCourt: `(() => { const J = __app.jellies[5]; if (!J) return null; const c = J.group.position, a = J.cfg.garden.nursery.th;
    return { jelly: 5, x: c.x + Math.sin(a)*9.3, z: c.z + Math.cos(a)*9.3, yaw: a + Math.PI + 0.4, pitch: -0.18, y: c.y - 9.76 + 0.3, mx: Math.cos(a)*0.2, mz: -Math.sin(a)*0.2 }; })()`,
  greenhouse: `(() => { const b = __app.building('greenhouse'); if (!b) return null; const [cx,,cz] = b.center, [dx,,dz] = b.door; let vx = dx-cx, vz = dz-cz; const l = Math.hypot(vx,vz); vx/=l; vz/=l;
    return { jelly: 5, x: cx + vx*l*0.6, z: cz + vz*l*0.6, yaw: Math.atan2(vx, vz) + 0.2, pitch: -0.3, y: b.base + 0.3, mx: -vx*0.2, mz: -vz*0.2 }; })()`,
  tunnel5: `(() => { const t = __app.tunnels[4]; if (!t) return null; const p = t.at(0.4).p, q = t.at(0.46).p; return { jelly: -1, x: p.x, z: p.z, yaw: Math.atan2(-(q.x-p.x), -(q.z-p.z)), pitch: -0.25, y: p.y + 0.5, mx: (q.x-p.x)*0.05, mz: (q.z-p.z)*0.05 }; })()`,
  tunnel6: `(() => { const t = __app.tunnels[5]; if (!t) return null; const p = t.at(0.6).p, q = t.at(0.66).p; return { jelly: -1, x: p.x, z: p.z, yaw: Math.atan2(-(q.x-p.x), -(q.z-p.z)), pitch: -0.25, y: p.y + 0.5, mx: (q.x-p.x)*0.05, mz: (q.z-p.z)*0.05 }; })()`,
  tunnel3: `(() => { const t = __app.tunnels[2]; if (!t) return null; const p = t.at(0.3).p, q = t.at(0.36).p; return { jelly: -1, x: p.x, z: p.z, yaw: Math.atan2(-(q.x-p.x), -(q.z-p.z)), pitch: -0.25, y: p.y + 0.5, mx: (q.x-p.x)*0.05, mz: (q.z-p.z)*0.05 }; })()`,
};
// round 12: the hub. The new doorways (standing on the jetty 4 m inside the doorway, looking out at the iris) and the
// middle of each new tunnel
const doorPlace = (ti, end) => `(() => { const t = __app.tunnels[${ti}]; if (!t) return null; const D = t.${end}, j = __app.jellies.indexOf(D.jelly), p = D.atR(41.6, -5.4);
  return { jelly: j, x: p.x, z: p.z, yaw: Math.atan2(-D.dir.x, -D.dir.z) + 0.15, pitch: -0.2, y: D.door.y + 0.5, mx: D.dir.x * 0.2, mz: D.dir.z * 0.2 }; })()`;
const midPlace = (ti, u) => `(() => { const t = __app.tunnels[${ti}]; if (!t) return null; const p = t.at(${u}).p, q = t.at(${u + 0.06}).p; return { jelly: -1, x: p.x, z: p.z, yaw: Math.atan2(-(q.x-p.x), -(q.z-p.z)), pitch: -0.25, y: p.y + 0.5, mx: (q.x-p.x)*0.05, mz: (q.z-p.z)*0.05 }; })()`;
Object.assign(PLACES, {
  hubDoor8: doorPlace(7, 'a'), hubDoor9: doorPlace(8, 'a'), hubDoor10: doorPlace(9, 'a'),
  chitinDoor7: doorPlace(6, 'b'), templeDoor7: doorPlace(6, 'a'), playDoor8: doorPlace(7, 'b'), bazaarDoor9: doorPlace(8, 'b'), hatchDoor10: doorPlace(9, 'b'),
  tunnel7: midPlace(6, 0.4), tunnel8: midPlace(7, 0.5), tunnel9: midPlace(8, 0.3), tunnel10: midPlace(9, 0.6),
});
const STEPS = [[0, 0], [1, 0.04], [2, 0.08], [3, 0.12], [4, 0.16]];

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
// Steve's laptop: 1536 x 760 CSS pixels at 250% (the AO squares only showed at this real resolution)
const ctx = await browser.newContext({ viewport: { width: 1536, height: 760 }, deviceScaleFactor: +(process.env.DPR || 2.5) });
const page = await ctx.newPage();
const logs = []; page.on('pageerror', (e) => logs.push(e.stack)); page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
await page.goto(`http://127.0.0.1:5210/?fixedres&q=${Q}${process.env.URLQ || ''}`); // URLQ (round 14): e.g. &still or &nores // not ?shot: the normal app, as Steve runs it
await page.addStyleTag({ content: '#ui, #hint, #toast, #stats { display: none !important; }' });
await page.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 180000 });
const report = [];
for (const [name, expr] of Object.entries(PLACES)) {
  if (want.length && !want.includes(name)) continue;
  const P = await page.evaluate(`(async () => { const P0 = ${expr}; if (!P0) return null; if (P0.jelly >= 0) await __app.ensureTown(P0.jelly); return ${expr}; })()`);
  if (!P) { console.log(name, 'not present'); continue; }
  for (const v of variants) {
    await page.evaluate((v) => {
      const A = window.__app;
      A.setVariant(v);
    }, v);
    const diffs = [];
    for (const [i, turn] of STEPS) {
      await page.evaluate(([P, i, turn]) => window.__app.walk(P.x + P.mx * i, P.z + P.mz * i, P.yaw + turn, P.pitch, P.y), [P, i, turn]);
      await page.waitForFunction(() => window.__app.switching?.() !== true, null, { timeout: 60000 });
      await page.waitForTimeout(900);
      await page.screenshot({ path: `${out}/${name}-${Q}-${v}-${i}.png`, scale: 'css' });
      diffs.push(await page.evaluate(() => window.__app.staleCheck()));
    }
    const line = `${name.padEnd(14)} ${Q} ${v.padEnd(8)} stale-diff ${diffs.map((d) => d.toFixed(2)).join(' ')}`;
    console.log(line); report.push(line);
  }
}
await page.evaluate(() => window.__app.setVariant('all'));
console.log(logs.join('\n'));
await browser.close();
