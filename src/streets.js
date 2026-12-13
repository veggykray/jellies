// Streets on the jellyfish floor: a spiral ramp that leaves the platform through a gap in the
// coral balustrade and winds down to the floor, a ring street round the floor under the platform's
// rim, and a winding path from the ring to every building's fan steps. Tendril lamps, glowing path
// beads and seed pods line the way. Everything static merges into one mesh per material.
import * as THREE from 'three';
import { materials, planarUV } from './materials/library.js';
import { floorAt } from './jellyfish.js';
import { MAIN_R } from './platform.js';
import { newBag, bagMeshes, seedPod, tendrilLamp, balustrade, stationsAlong } from './props.js';
import { glowPlant } from './buildings/chitinInterior.js';
import { rng, merge, tube, gridGeometry, lerp, clamp, smoothstep } from './util.js';
import { caster, bakeStatic, GlowSprites } from './optimize.js';

const TAU = Math.PI * 2;
const RAMP_HALF = 1.3, RAMP_WALK = 0.92;
export const JETTY_R0 = 35.5; // tunnel jetties start this far from the middle of a jellyfish (see tunnel.js)
const pol = (th, r, y = 0) => new THREE.Vector3(Math.sin(th) * r, y, Math.cos(th) * r);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// the reflecting basin's water: dark and glassy, mirroring the golden sky (shared, made once)
let POOL = null;
export function poolMaterial() {
  return POOL ||= new THREE.MeshPhysicalMaterial({ name: 'basinWater', color: new THREE.Color(0.05, 0.04, 0.1), roughness: 0.04, metalness: 0.1, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.5, iridescence: 0.5, iridescenceIOR: 1.25, iridescenceThicknessRange: [200, 500] });
}

/** the angular half-width of the gap the ramp needs in the platform balustrade */
export const rampGap = (ramp) => ({ th: ramp.th0, half: (RAMP_HALF + 0.35) / MAIN_R(ramp.th0) });

/**
 * ramp: { th0, sweep, r1 } or null (no platform above);  ring: { r, half } (a ring street) or null;
 * plaza: { r } (a paved plaza from the middle out to r) or null;  exits: angles where a paved path runs
 * out to a tunnel jetty at the bell wall
 */
export function buildStreets(opts) { const it = buildStreetsSteps(opts); let r; while (!(r = it.next()).done); return r.value; }

/** the same in slices (round 7): yields between pieces of work, so a town's streets can be laid over
 *  several frames when you first arrive in a jellyfish (instead of one ~130 ms hitch) */
export function* buildStreetsSteps({ ramp = null, ring = null, plaza = null, exits = [], buildings, seed = 7 }) {
  const M = materials(), R = rng(seed);
  const group = new THREE.Group(); group.name = 'streets';
  const bag = newBag();
  const blockers = []; // { x, z, r, y }
  const glows = new GlowSprites(120);
  const beadsPlaza = [];
  const lampGlow = new THREE.Color(1.0, 0.62, 0.38);

  const ribs = [];
  let rampSurface = null, rampOut = {}, rampFootTh = null, TH0 = 0;
  /* ================================================================ the spiral ramp */
  if (ramp) {
  TH0 = ramp.th0; const Redge = MAIN_R(TH0);
  const ctrl = [pol(TH0, Redge - 1.6), pol(TH0, Redge + 0.6), pol(TH0 - 0.06, Redge + 2.2), pol(TH0 - 0.2, 18.6)];
  for (let k = 0; k <= 8; k++) ctrl.push(pol(TH0 - 0.4 - (ramp.sweep - 0.4) * (k / 8), lerp(19.6, ramp.r1, k / 8)));
  ctrl.push(pol(TH0 - ramp.sweep - 0.06, ramp.r1));
  const curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal');
  const N = 420, pts = curve.getSpacedPoints(N), L = curve.getLength();
  const yEnd = floorAt(ramp.r1) + 0.04;
  const uFlat = (Redge + 1.2 - (Redge - 1.6)) / L;
  const ease = (t, e = 0.12) => t <= e ? (t * t) / (2 * e * (1 - e)) : t >= 1 - e ? 1 - ((1 - t) ** 2) / (2 * e * (1 - e)) : (t - e / 2) / (1 - e);
  const yAt = (u) => u <= uFlat ? 0 : yEnd * ease(clamp((u - uFlat) / (1 - uFlat), 0, 1));
  const frame = (u) => {
    const p = curve.getPointAt(clamp(u, 0, 1)); p.y = yAt(u);
    const t = curve.getTangentAt(clamp(u, 0, 1)).setY(0).normalize();
    return { p, t, side: new THREE.Vector3(-t.z, 0, t.x) };
  };
  // the visible deck starts just inside the platform lip
  let uVis = 0; for (let i = 0; i <= N; i++) if (Math.hypot(pts[i].x, pts[i].z) < Redge - 0.45) uVis = i / N;
  const segs = 260;
  const uv = (v) => lerp(uVis, 1, v);
  const deck = gridGeometry(4, segs, (a, v) => { const { p, side } = frame(uv(v)); return p.clone().addScaledVector(side, (a - 0.5) * 2 * RAMP_HALF).add(new THREE.Vector3(0, 0.02, 0)); }, { flip: true });
  planarUV(deck, 2.6);
  const prof = [[-1.38, 0], [-1.5, -0.16], [-1.3, -0.5], [-0.65, -0.9], [0, -1.05], [0.65, -0.9], [1.3, -0.5], [1.5, -0.16], [1.38, 0]];
  const beam = gridGeometry(prof.length - 1, segs, (a, v) => {
    const k = Math.round(a * (prof.length - 1)), u = uv(v), { p, side } = frame(u), [x, y] = prof[k];
    const depth = lerp(0.25, 1, smoothstep(uVis, uVis + 0.08, u)) * (1 - 0.6 * smoothstep(0.9, 1, u));
    return p.clone().addScaledVector(side, x).add(new THREE.Vector3(0, y * depth - 0.03, 0));
  }, { uvScale: [1, L / 2] });
  const deckMesh = new THREE.Mesh(deck, M.paving); deckMesh.receiveShadow = true;
  const beamMesh = caster(new THREE.Mesh(beam, M.body)); beamMesh.receiveShadow = true;
  group.add(deckMesh, beamMesh);
  for (const sd of [-1, 1]) {
    const edge = []; for (let i = 0; i <= 120; i++) { const { p, side } = frame(uv(i / 120)); edge.push(p.clone().addScaledVector(side, sd * 1.42).add(new THREE.Vector3(0, -0.02, 0))); }
    ribs.push(tube(edge, 0.12, 240, 8));
    const n = Math.round((L * (1 - uVis)) / 0.42), st = [];
    for (let i = 0; i <= n; i++) { const { p, side } = frame(lerp(uVis + 0.02, 0.985, i / n)); st.push({ p: p.clone().addScaledVector(side, sd * 1.22), o: side.clone().multiplyScalar(sd) }); }
    balustrade(bag, st, R, { postEvery: 7 });
  }
  // hoops round the belly every metre or so
  for (let u = uVis + 0.03; u < 0.97; u += 1.1 / L) {
    const { p, side } = frame(u), dep = lerp(0.25, 1, smoothstep(uVis, uVis + 0.08, u)) * (1 - 0.6 * smoothstep(0.9, 1, u));
    ribs.push(tube(prof.map(([x, y]) => p.clone().addScaledVector(side, x * 1.04).add(new THREE.Vector3(0, y * dep * 1.06 - 0.03, 0))), 0.055, 16, 5));
  }
  // root pillars from the belly down to the floor
  const roots = [];
  for (const u of [0.3, 0.45, 0.6, 0.75]) {
    const { p } = frame(u), fy = floorAt(Math.hypot(p.x, p.z)), top = p.y - 0.9;
    if (top - fy < 2.2) continue;
    const pts2 = []; for (let i = 0; i <= 8; i++) { const f = i / 8; pts2.push(new THREE.Vector3(p.x + Math.sin(f * 5 + u * 9) * 0.15, lerp(top, fy - 0.1, f), p.z + Math.cos(f * 4 + u * 7) * 0.15)); }
    roots.push(tube(pts2, 0.42, 24, 9, false, (t) => 0.8 + 0.6 * t * t));
    for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + u * 3, o = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)); roots.push(tube([new THREE.Vector3(p.x, fy + 1.2, p.z), new THREE.Vector3(p.x, fy + 0.35, p.z).addScaledVector(o, 0.6), new THREE.Vector3(p.x, fy - 0.05, p.z).addScaledVector(o, 1.25)], 0.2, 12, 6, false, (t) => 1.1 - t * 0.7)); }
    blockers.push({ x: p.x, z: p.z, r: 0.9, y: fy });
  }
  const rootMesh = caster(new THREE.Mesh(merge(roots), M.bodyFine)); rootMesh.receiveShadow = true;
  group.add(rootMesh);
  // lamps at the top and the foot of the ramp
  for (const [u, sd] of [[Math.max(0, uVis - 0.025), 1], [Math.max(0, uVis - 0.025), -1], [0.985, 1], [0.985, -1]]) {
    const { p, side, t } = frame(u), q = p.clone().addScaledVector(side, sd * 1.95);
    const ground = u < 0.5 ? 0 : floorAt(Math.hypot(q.x, q.z));
    if (u < 0.5 && Math.hypot(q.x, q.z) > MAIN_R(Math.atan2(q.x, q.z)) - 0.5) continue;
    lamp(q.x, q.z, Math.atan2(-side.x * sd, -side.z * sd), 3.1, ground);
  }
  rampFootTh = Math.atan2(curve.getPointAt(1).x, curve.getPointAt(1).z);
  const samples = pts.map((p, i) => ({ u: i / N, x: p.x, z: p.z }));
  rampSurface = (x, z) => {
    let best = 1e9, bu = 0;
    for (let i = 0; i < samples.length; i += 3) { const s = samples[i], d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < best) { best = d; bu = i; } }
    for (let i = Math.max(0, bu - 3); i <= Math.min(samples.length - 1, bu + 3); i++) { const s = samples[i], d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < best) { best = d; bu = i; } }
    if (Math.sqrt(best) > RAMP_WALK) return null;
    return yAt(samples[bu].u);
  };
  rampOut = { rampCurve: curve, rampYAt: yAt, rampTop: frame(uVis + 0.03).p, rampFoot: frame(1).p };
  yield;
  }

  /* ================================================================ the ring street, or a plaza */
  const RR = ring ? ring.r : plaza.r, RH = ring ? ring.half : 0;
  const pave = [];
  if (ring) {
    const ringGeo = gridGeometry(300, 3, (u, v) => { const th = u * TAU, r = RR + (v - 0.5) * 2 * RH; return pol(th, r, floorAt(r) + 0.035); }, { closeU: true });
    planarUV(ringGeo, 2.6); pave.push(ringGeo);
  }
  if (plaza) {
    // a round plaza: paving from under the middle building out to the edge, with a ring of inlaid
    // glowing studs, planters of glow plants and seed pods, and lamps round the rim
    const r0 = plaza.basin ? plaza.basin.r1 + 0.55 : (plaza.r0 ?? 8);
    const pg = gridGeometry(200, 8, (u, v) => { const th = u * TAU, r = lerp(r0, RR, v); return pol(th, r, floorAt(r) + 0.035); }, { closeU: true });
    planarUV(pg, 2.6); pave.push(pg);
    for (const rs of [RR - 2.2]) for (let i = 0; i < 64; i++) { const th = (i / 64) * TAU, q = pol(th, rs, floorAt(rs) + 0.05); const st = new THREE.SphereGeometry(0.07, 8, 5); st.scale(1, 0.5, 1); st.translate(q.x, q.y, q.z); beadsPlaza.push(st); }
  }

  /* ================================================================ the reflecting basin (jelly 3) */
  // a sunken ring of still, mirror-dark water round the middle building, between a paved walk round its
  // plinth (r < r0) and the plaza (r > r1): a causeway crosses it to the door, stepping stones elsewhere
  const B = plaza?.basin;
  let basinSurface = null;
  if (B) {
    const W = poolMaterial(), wy = Math.max(floorAt(B.r0), floorAt(B.r1)) + 0.28; // a raised pool (the floor membrane is under it)
    const ring = gridGeometry(200, 6, (u, v) => pol(u * TAU, lerp(B.r0, B.r1, v), wy), { closeU: true });
    const water = new THREE.Mesh(ring, W); water.receiveShadow = true; water.name = 'basinWater'; group.add(water);
    pave.push(gridGeometry(160, 3, (u, v) => { const r = lerp(6.9, B.r0, v); return pol(u * TAU, r, floorAt(r) + 0.035); }, { closeU: true }));
    // the basin's walls and floor (dark nacre), and rolled rims at both edges
    const walls = [];
    for (const r of [B.r0, B.r1]) walls.push(gridGeometry(200, 2, (u, v) => pol(u * TAU, r + (r === B.r0 ? -0.12 : 0.12) * v, lerp(wy + 0.1, floorAt(r) - 0.05, v)), { closeU: true, flip: r === B.r0 }));
    const wm = new THREE.Mesh(merge(walls), M.body); wm.receiveShadow = true; group.add(wm);
    const cw = B.causeway, CH = 1.7;
    for (const r of [B.r0, B.r1]) {
      let run = []; const flush = () => { if (run.length > 3) ribs.push(tube(run, 0.11, run.length * 2, 6)); run = []; };
      for (let i = 0; i <= 240; i++) { const th = (i / 240) * TAU; if (Math.abs(wrap(th - cw)) * r < CH + 0.1) { flush(); continue; } run.push(pol(th, r, wy + 0.1)); }
      flush();
    }
    // the causeway: a gently arched paved deck on a nacre beam, glowing bead kerbs, a low rail each side
    // ramps up from the paving at both ends (1.6 m long), a gentle arch over the water
    const RA = 1.6, cA = B.r1 + RA, cB = B.r0 - RA;
    const cy = (r) => { const f = clamp((cA - r) / (cA - cB), 0, 1), top = wy + 0.2 + 0.2 * Math.sin(Math.PI * f);
      const up = smoothstep(cA, B.r1, r) * smoothstep(cB, B.r0, r); return lerp(floorAt(r) + 0.045, top, up); };
    const cAt = (r, x, dy = 0) => pol(cw, r, cy(r) + dy).addScaledVector(pol(cw + Math.PI / 2, 1), x);
    const deck = gridGeometry(4, 48, (a, v) => cAt(lerp(cA, cB, v), (a - 0.5) * 2 * CH), { flip: true }); planarUV(deck, 2.6); pave.push(deck);
    const beam = gridGeometry(6, 48, (a, v) => { const r = lerp(cA, cB, v), x = Math.cos(a * Math.PI) * CH * 1.02; return cAt(r, x, -Math.sin(a * Math.PI) * 0.6 - 0.02); });
    group.add(new THREE.Mesh(beam, M.nacre));
    for (const sd of [-1, 1]) {
      const st = []; for (let i = 0; i <= 18; i++) { const r = lerp(B.r1 + 0.1, B.r0 - 0.1, i / 18); st.push({ p: cAt(r, sd * (CH - 0.12)), o: pol(cw + Math.PI / 2, sd) }); }
      balustrade(bag, st, R, { height: 0.75, postEvery: 6 });
      for (let i = 1; i < 14; i++) { const q = cAt(lerp(B.r1, B.r0, i / 14), sd * (CH - 0.35), 0.03); const g = new THREE.SphereGeometry(0.06, 8, 6); g.scale(1, 0.7, 1); g.translate(q.x, q.y, q.z); beadsPlaza.push(g); }
    }
    // stepping stones: three rows of shell discs across the water, a little higgledy-piggledy
    const stones = [];
    for (const off of [Math.PI, Math.PI - 1.75, Math.PI + 1.75]) {
      const th0 = cw + off, n = 6;
      for (let i = 0; i < n; i++) {
        const r = lerp(B.r0 + 0.85, B.r1 - 0.85, i / (n - 1)), th = th0 + (R() - 0.5) * 0.04 + Math.sin(i * 1.7) * 0.025, rad = 0.55 + R() * 0.12;
        const p = pol(th, r, wy + 0.14);
        const g = new THREE.CylinderGeometry(rad, rad * 1.1, 0.34, 18); g.translate(p.x, wy - 0.03, p.z); planarUV(g, 2.6); pave.push(g);
        const lip = new THREE.TorusGeometry(rad, 0.045, 5, 20); lip.rotateX(Math.PI / 2); lip.translate(p.x, wy + 0.13, p.z); ribs.push(lip);
        stones.push({ x: p.x, z: p.z, r: rad + 0.08, y: wy + 0.14 });
      }
    }
    // a few glowing tide-lilies drifting on the water (subtle level, part of the bead mesh)
    for (let i = 0; i < 22; i++) {
      const th = R() * TAU, r = lerp(B.r0 + 0.6, B.r1 - 0.6, R());
      if (Math.abs(wrap(th - cw)) * r < CH + 0.6 || stones.some((st) => Math.hypot(st.x - Math.sin(th) * r, st.z - Math.cos(th) * r) < 1.1)) continue;
      const p = pol(th, r, wy + 0.02), pad = new THREE.CircleGeometry(0.32 + R() * 0.15, 10); pad.rotateX(-Math.PI / 2); pad.translate(p.x, p.y, p.z);
      ribs.push(pad);
      const bud = new THREE.SphereGeometry(0.07, 8, 6); bud.translate(p.x, p.y + 0.06, p.z); beadsPlaza.push(bud);
    }
    basinSurface = (x, z) => {
      const d = Math.hypot(x, z);
      const th = Math.atan2(x, z), onC = Math.abs(wrap(th - cw)) * d < CH - 0.25;
      if (onC && d > cB && d < cA) return cy(d); // the causeway and its end ramps
      if (d < B.r0 - 0.05 || d > B.r1 + 0.05) return undefined; // not over the water: the floor decides
      if (Math.abs(wrap(th - cw)) * d < CH - 0.25) return cy(d);
      for (const st of stones) if ((x - st.x) ** 2 + (z - st.z) ** 2 < st.r * st.r) return st.y;
      return null; // water
    };
    yield;
  }

  /* ================================================================ paths to every door */
  const spurAngles = [];
  const beads = [];
  for (const b of buildings) {
    const B = b.stepFoot.clone(), thB = Math.atan2(B.x, B.z);
    const A = pol(thB, RR + RH * 0.3);
    const perp = new THREE.Vector3(B.z - A.z, 0, -(B.x - A.x)).normalize(), sway = (R() - 0.5) * 1.4;
    const at = (t) => { const p = A.clone().lerp(B, t).addScaledVector(perp, Math.sin(t * Math.PI) * sway); p.y = floorAt(Math.hypot(p.x, p.z)) + 0.045; return p; };
    const HW = 1.15;
    const g = gridGeometry(3, 30, (a, v) => {
      const p = at(v), t2 = at(Math.min(1, v + 0.02)).sub(at(Math.max(0, v - 0.02))).setY(0).normalize(), sd = new THREE.Vector3(-t2.z, 0, t2.x);
      const w = HW * (1 + 0.5 * smoothstep(0.75, 1, v) + 0.35 * (1 - smoothstep(0, 0.15, v)));
      return p.addScaledVector(sd, (a - 0.5) * 2 * w);
    }, { flip: true });
    planarUV(g, 2.6); pave.push(g);
    spurAngles.push({ th: thB, half: (HW + 0.6) / RR });
    // glowing bead kerbs along both sides, and a lamp by the steps
    for (let k = 1; k < 12; k++) for (const sd of [-1, 1]) {
      const v = k / 12, p = at(v), t2 = at(Math.min(1, v + 0.02)).sub(at(Math.max(0, v - 0.02))).setY(0).normalize();
      const q = p.addScaledVector(new THREE.Vector3(-t2.z, 0, t2.x), sd * (HW + 0.12) * (1 + 0.35 * smoothstep(0.75, 1, v)));
      const s2 = new THREE.SphereGeometry(0.06, 8, 6); s2.scale(1, 0.7, 1); s2.translate(q.x, q.y + 0.02, q.z); beads.push(s2);
    }
    const dirAB = B.clone().sub(A).setY(0).normalize(), sideAB = new THREE.Vector3(-dirAB.z, 0, dirAB.x);
    const lSide = R() < 0.5 ? -1 : 1;
    const lp = at(0.72).addScaledVector(sideAB, lSide * (HW + 0.9));
    lamp(lp.x, lp.z, Math.atan2(-sideAB.x, -sideAB.z), 2.7 + R() * 0.5, floorAt(Math.hypot(lp.x, lp.z)));
    // a cluster of seed pods or a glow plant beside the path
    const cp = at(0.35 + R() * 0.2).addScaledVector(sideAB, -lSide * (HW + 1.6));
    const cy = floorAt(Math.hypot(cp.x, cp.z));
    if (R() < 0.6) {
      seedPod(bag, new THREE.Vector3(cp.x, cy, cp.z), 0.9 + R() * 0.3, R, { rotY: R() * TAU, glow: R() < 0.5 ? 'glowT' : 'glowW' });
      seedPod(bag, new THREE.Vector3(cp.x + 0.7, cy, cp.z + 0.3), 0.6 + R() * 0.2, R, { rotY: R() * TAU, glow: 'glowP' });
      blockers.push({ x: cp.x + 0.3, z: cp.z + 0.1, r: 0.95, y: cy });
    } else {
      group.add(glowPlant(new THREE.Vector3(cp.x, cy, cp.z), R, M, 1.1));
      blockers.push({ x: cp.x, z: cp.z, r: 0.5, y: cy });
    }
    if (buildings.indexOf(b) % 4 === 3) yield;
  }
  /* ================================================================ paths out to the tunnel jetties */
  const exitSpurs = [];
  for (const th of exits) {
    const r1 = JETTY_R0 + 0.4, A = pol(th, RR + RH * 0.3), B = pol(th, r1), HW = 1.3;
    const at = (t) => { const p = A.clone().lerp(B, t); p.y = floorAt(Math.hypot(p.x, p.z)) + 0.045; return p; };
    const g = gridGeometry(3, 30, (a, v) => { const p = at(v), sd = pol(th + Math.PI / 2, 1); return p.addScaledVector(sd, (a - 0.5) * 2 * HW * (1 + 0.3 * smoothstep(0.8, 1, v))); }, { flip: true });
    planarUV(g, 2.6); pave.push(g);
    exitSpurs.push({ th, half: (HW + 0.6) / RR });
    for (let k = 1; k < 16; k++) for (const sd of [-1, 1]) {
      const q = at(k / 16).addScaledVector(pol(th + Math.PI / 2, 1), sd * (HW + 0.12));
      const s2 = new THREE.SphereGeometry(0.06, 8, 6); s2.scale(1, 0.7, 1); s2.translate(q.x, q.y + 0.02, q.z); beads.push(s2);
    }
    if (plaza?.processional) {
      // the processional way: railings both sides, and lamps in pairs all along
      for (const sd of [-1, 1]) {
        const st = []; for (let i = 0; i <= 16; i++) st.push({ p: at(lerp(0.1, 0.97, i / 16)).addScaledVector(pol(th + Math.PI / 2, 1), sd * (HW + 0.35)), o: pol(th + Math.PI / 2, sd) });
        balustrade(bag, st, R, { height: 0.95, postEvery: 4 });
      }
      for (const f of [0.22, 0.55, 0.88]) for (const sd of [-1, 1]) { const q = at(f).addScaledVector(pol(th + Math.PI / 2, 1), sd * (HW + 1.0)); lamp(q.x, q.z, th + Math.PI / 2 * (sd > 0 ? -1 : 1), 3.3, floorAt(Math.hypot(q.x, q.z))); }
    } else for (const sd of [-1, 1]) { const q = at(0.5).addScaledVector(pol(th + Math.PI / 2, 1), sd * (HW + 0.9)); lamp(q.x, q.z, th + Math.PI / 2 * (sd > 0 ? -1 : 1), 3.0, floorAt(Math.hypot(q.x, q.z))); }
  }
  spurAngles.push(...exitSpurs);
  yield;

  const paveMesh = new THREE.Mesh(merge(pave), M.paving); paveMesh.receiveShadow = true; paveMesh.name = 'streetPaving';
  group.add(paveMesh, new THREE.Mesh(merge([...beads, ...beadsPlaza]), M.glowTeal));

  // curbs round the ring (or the plaza's edge), open where paths and the ramp join
  const open = (th, r) => spurAngles.some((s) => r > RR && Math.abs(wrap(th - s.th)) < s.half) || (rampFootTh !== null && r < RR && Math.abs(wrap(th - (rampFootTh + 0.2))) < 0.45);
  for (const r of ring ? [RR - RH - 0.05, RR + RH + 0.05] : [RR + 0.05]) {
    let run = [];
    const flush = () => { if (run.length > 3) ribs.push(tube(run, 0.07, run.length * 2, 6)); run = []; };
    for (let i = 0; i <= 360; i++) { const th = (i / 360) * TAU; if (open(th, r)) { flush(); continue; } run.push(pol(th, r, floorAt(r) + 0.05)); }
    flush();
  }
  // lamps round the ring, alternating sides (round a plaza: just inside its edge), skipping paths and the ramp foot
  for (let k = 0; k < 22; k++) {
    const th = (k / 22) * TAU + 0.07, out = ring ? k % 2 === 0 : false, r = out ? RR + RH + 0.75 : RR - RH - 0.75;
    if (open(th, out ? RR + 0.1 : RR - 0.1) || spurAngles.some((s) => Math.abs(wrap(th - s.th)) < s.half + 0.05)) continue;
    if (ramp && !out && Math.abs(wrap(th - (TH0 - ramp.sweep * 0.7))) < ramp.sweep * 0.45) continue; // under the ramp
    const p = pol(th, r);
    lamp(p.x, p.z, th + (out ? Math.PI : 0), 2.8 + R() * 0.5, floorAt(r));
  }
  // plaza planters: glow plants and seed pods in pairs between the lamps
  if (plaza && !plaza.market && !plaza.garden) for (let k = 0; k < 11; k++) {
    const th = (k / 11) * TAU + 0.21, r = RR - 3.6;
    if (spurAngles.some((s) => Math.abs(wrap(th - s.th)) < s.half + 0.12)) continue;
    const p = pol(th, r), y = floorAt(r);
    const ring2 = new THREE.TorusGeometry(0.75, 0.1, 6, 24); ring2.rotateX(Math.PI / 2); ring2.translate(p.x, y + 0.12, p.z); ribs.push(ring2);
    if (k % 2) group.add(glowPlant(new THREE.Vector3(p.x, y, p.z), R, M, 1.0));
    else { seedPod(bag, new THREE.Vector3(p.x, y, p.z), 0.8, R, { rotY: R() * TAU, glow: k % 4 ? 'glowT' : 'glowP' }); }
    blockers.push({ x: p.x, z: p.z, r: 0.9, y });
  }

  yield;
  group.add(new THREE.Mesh(merge(ribs), M.rib));
  yield;
  group.add(bagMeshes(bag, 'streetProps'));
  group.add(glows);
  yield;
  bakeStatic(group, { name: 'streets' });

  function lamp(x, z, rotY, h, ground) {
    tendrilLamp(bag, x, z, rotY, h, R, ground, 0.5);
    const d = new THREE.Vector3(Math.sin(rotY), 0, Math.cos(rotY));
    glows.add(new THREE.Vector3(x, ground + h - 0.57, z).addScaledVector(d, 0.58), lampGlow, 0.7, 0.8);
    blockers.push({ x, z, r: 0.45, y: ground });
  }

  /* ================================================================ walking */
  const rMin = ramp ? 17.5 : 0; // under the platform the floor is out of reach
  const floorSurface = (x, z) => {
    if (basinSurface) { const h = basinSurface(x, z); if (h !== undefined) return h; }
    const d = Math.hypot(x, z); return d > rMin && d < 41 ? floorAt(d) : null;
  };
  const blocked = (x, z, g) => {
    for (const b of blockers) if (Math.abs(g - b.y) < 1.2 && (x - b.x) ** 2 + (z - b.z) ** 2 < b.r * b.r) return true;
    return false;
  };
  return { group, surfaces: [rampSurface, floorSurface].filter(Boolean), blocked, ...rampOut };
}
