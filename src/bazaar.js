// The Drift Bazaar's market (jelly 5, round 9), laid out round the middle of the plaza:
//
//   The Grand Awning: a huge canopy of overlapping shell plates (the hero plate material) on eight great
//     arching ribs over the central square. Open-sided below, so you walk straight in under it.
//   The food court under it: a round cook-stall (a ring counter round a bed of coals with a great kettle on a
//     tripod and pots hanging from a rail), and tables with shell stools all round it.
//   Lantern strings: from the awning's crown out to tall lantern poles at the lane corners, and from pole to
//     pole round the outside of the lanes. Each string (cord and lanterns) swings slowly about the line between
//     its two ends, in the vertex shader.
//   The market lanes: two rings of open stalls (an inner ring facing out, an outer ring facing in) with a
//     curved lane between them, cut into four lanes by avenues that run out to the doors. Six kinds of stall
//     (spice, cloth, glassware, curios, sweets, pots), each a counter, two horn posts, a swaying canopy plate
//     and hanging goods, with crates, barrels, sacks and baskets round them.
//
// Everything static is merged into one mesh per shared material. Everything that moves (stall canopies,
// hanging goods, cords) is ONE mesh in the shared playShell material (the playground's vertex motion), and
// the lanterns ONE mesh in one glowing swaying material. Nothing that moves casts a shadow.
import * as THREE from 'three';
import { materials, glowMaterial, glowCore, GLOW } from './materials/library.js';
import { plateColor } from './materials/chitin.js';
import { floorAt } from './jellyfish.js';
import { rng, merge, tube, gridGeometry, lerp, clamp, smoothstep, tint } from './util.js';
import { caster } from './optimize.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { playMaterials, motion, motionPatch } from './playground.js';
import { makeCarapace, carapacePlates, buildPlates } from './buildings/carapace.js';
import { softBox } from './buildings/softFurnishings.js';
import { kitMaterials } from './buildings/interiorKit.js';

const TAU = Math.PI * 2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const pol = (th, r, y = 0) => V(Math.sin(th) * r, y, Math.cos(th) * r);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const C = (r, g, b) => new THREE.Color(r, g, b);

/* ------------------------------------------------------------------ the market's numbers */
export const MARKET = {
  awning: { profile: [[0, 12.1], [1.0, 11.9], [2.6, 11.3], [4.6, 10.15], [6.6, 8.6], [8.4, 6.95], [9.9, 5.45], [11.2, 4.35]], legR: 9.55, legs: 8 },
  inner: 12.7, outer: 17.35,      // the two stall rings (stall centres)
  poleR: 19.35, poleH: 5.2,       // lantern poles round the outside of the lanes
  avenueHalf: 2.0,                // half-width of the avenues through the stall rings (m)
  tables: 6, tableR: 6.1,
};
const MK = MARKET;

/* ------------------------------------------------------------------ shared material (made once) */
let BM = null;
/** the lanterns: a warm glow at the shared lamp level (lamp-core shading, so they read as lanterns, not blobs),
 *  swinging with their strings (the playground's vertex motion) */
export function bazaarMaterials() {
  if (BM) return BM;
  const lantern = glowCore(new THREE.MeshStandardMaterial({ name: 'bazaarLantern', color: C(0.4, 0.24, 0.12), roughness: 0.35, emissive: C(1.0, 0.56, 0.2), emissiveMap: kitMaterials().egg.emissiveMap, emissiveIntensity: GLOW.lamp }), { rim: 0.25, power: 1.2 });
  lantern.userData.glowLevel = 'lamp';
  const prev = lantern.onBeforeCompile, key = lantern.customProgramCacheKey();
  lantern.onBeforeCompile = (sh, r) => { prev.call(lantern, sh, r); motionPatch(sh); };
  lantern.customProgramCacheKey = () => key + '|motion';
  return BM = { lantern };
}

// stall palettes (canopy plates and goods), by kind
const KINDS = ['spice', 'cloth', 'glass', 'curios', 'sweets', 'pots'];
const CANOPY = {
  spice: [C(0.95, 0.55, 0.12), C(0.8, 0.28, 0.1)], cloth: [C(0.55, 0.2, 0.6), C(0.2, 0.5, 0.65)], glass: [C(0.25, 0.75, 0.7), C(0.5, 0.85, 0.9)],
  curios: [C(0.6, 0.45, 0.2), C(0.35, 0.25, 0.5)], sweets: [C(0.95, 0.45, 0.6), C(0.6, 0.85, 0.45)], pots: [C(0.75, 0.42, 0.25), C(0.45, 0.6, 0.35)],
};

/**
 * Build the market (jelly space, centred on the jellyfish).
 * @param o.entry     angle of the arrival door (an avenue runs out to it; the cook-stall's open side faces it)
 * @param o.reserved  the reserved second door's angle (kept clear: an avenue)
 * @param o.avenues   angles of extra avenues through the stall rings
 * @returns generator yielding between pieces; returns { group, surfaces: [], blocked(x, z, g), Y0 }
 */
export function* buildBazaarSteps({ entry = 0, reserved = null, avenues = [], seed = 505 } = {}) {
  const M = materials(), P = playMaterials(), B = bazaarMaterials(), K = kitMaterials(), R = rng(seed);
  const group = new THREE.Group(); group.name = 'bazaar';
  const L = { rib: [], ribDark: [], body: [], bodyFine: [], nacre: [], nacreLight: [], lacquer: [], lacquerBronze: [], metal: [], plate: [], podSkin: [], egg: [], fire: [], glowWarm: [] };
  const moving = [], lanterns = [];
  const blockers = []; // { x, z, r, y }
  const Y0 = floorAt(0) + 0.04;
  const fy = (x, z) => floorAt(Math.hypot(x, z)) + 0.04;
  const put = (k, g, m4) => { if (m4) g.applyMatrix4(m4); L[k].push(g); return g; };
  const block = (p, r) => blockers.push({ x: p.x, z: p.z, r, y: fy(p.x, p.z) });
  // moving parts: rotate about pivot `piv` round axis `ax` by amp * sin(t * speed + phase)
  const mover = (g, color, piv, ax, amp, speed, phase) => moving.push(motion(g, { piv: piv.toArray(), ax: ax.clone().normalize().toArray(), sw: [amp, speed, phase, 0], color }));
  const stripes = (g, a, b, n) => { const p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = Math.floor((p.getX(i) / 0.3 + 0.5) * n * 0.999) % 2 ? b : a; c.set([k.r, k.g, k.b], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; };

  /* ================================================================ the Grand Awning */
  const A = MK.awning, crownY = Y0 + A.profile[0][1];
  {
    const car = makeCarapace({ center: V(0, Y0, 0), profile: A.profile, yaw: 0 });
    const rows = [
      { n: 6, s0: 0, s1: 0.22, lift: 0.14 }, { n: 10, s0: 0.15, s1: 0.4, lift: 0.18, spine: 0.32, spineEvery: 2 },
      { n: 15, s0: 0.33, s1: 0.6, lift: 0.22 }, { n: 20, s0: 0.52, s1: 0.8, lift: 0.26, spine: 0.34, spineEvery: 3 },
      { n: 26, s0: 0.72, s1: 1.0, lift: 0.42, spine: 0.4, spineEvery: 2, rib: 1.5 },
    ];
    // saffron, bronze and gold-green plates with the odd violet one: a market roof
    const hues = [C(1.0, 0.62, 0.15), C(0.85, 0.42, 0.12), C(0.95, 0.78, 0.3), C(0.55, 0.62, 0.2), C(0.9, 0.5, 0.3), C(0.75, 0.5, 0.18)]; // round 10: calmer (no violet, less rainbow)
    const plates = carapacePlates(car, rows, 1, R, (r, i) => { const c = hues[Math.floor(R() * hues.length)].clone(); return c.lerp(plateColor(R, 0.2), 0.12).multiplyScalar(0.85 + R() * 0.25); }, { scale: 2.2 });
    const pl = buildPlates(car.S, plates, { nu: 7, nv: 9, ribRadius: 0.1, ribSegs: 16, ribRadial: 4 });
    put('plate', pl.plates); L.rib.push(...pl.ribs); L.ribDark.push(...pl.spines);
    // a rolled lip all round the rim, and a crown: a nacre boss with a tall twisted horn and a ring of spines
    { const pts = []; for (let i = 0; i <= 120; i++) pts.push(car.S((i / 120) * TAU, 0.995, 0.3)); L.rib.push(tube(pts, 0.18, 150, 6, true)); }
    { const top = V(0, crownY + 0.35, 0);
      const boss = new THREE.SphereGeometry(1.0, 20, 12); boss.scale(1, 0.55, 1); boss.translate(0, top.y, 0); L.nacre.push(boss);
      const horn = []; for (let k = 0; k <= 10; k++) { const f = k / 10; horn.push(V(Math.sin(f * 5) * 0.25 * f, top.y + 0.3 + f * 3.4, Math.cos(f * 5) * 0.25 * f)); }
      L.rib.push(tube(horn, 0.32, 30, 8, false, (t) => Math.max(0.05, 1 - t)));
      for (let i = 0; i < 8; i++) { const a = entry + (i / 8) * TAU; const p0 = pol(a, 0.8, top.y + 0.2); L.ribDark.push(tube([p0, pol(a, 1.25, top.y + 0.55), pol(a, 1.5, top.y + 1.1)], 0.08, 6, 5, false, (t) => Math.max(0.1, 1 - t))); } }
    // the eight great legs: up from a rolled foot, out under the rim, then in along the underside to the crown
    for (let i = 0; i < A.legs; i++) {
      const a = entry + ((i + 0.5) / A.legs) * TAU; // never on the entry line
      const pts = [pol(a, A.legR, Y0 - 0.05), pol(a, A.legR + 0.15, Y0 + 2.2), pol(a, A.legR + 0.35, Y0 + 4.1)];
      for (const t of [0.86, 0.7, 0.52, 0.34, 0.18, 0.06]) pts.push(car.S(a + 0.06 * (1 - t), t, -0.32));
      L.rib.push(tube(pts, 0.3, 36, 7, false, (t) => 1.25 - 0.6 * t));
      const foot = new THREE.SphereGeometry(0.6, 14, 8, 0, TAU, 0, Math.PI / 2); foot.scale(1, 0.8, 1); const fp = pol(a, A.legR, Y0 - 0.04); foot.translate(fp.x, fp.y, fp.z); L.body.push(foot);
      // horn knuckles up the outside of the leg
      for (const y of [1.4, 2.8]) { const p = pol(a, A.legR + 0.38, Y0 + y), o = pol(a, 1); L.ribDark.push(tube([p, p.clone().addScaledVector(o, 0.3).setY(p.y + 0.1), p.clone().addScaledVector(o, 0.5).setY(p.y + 0.35)], 0.06, 6, 5, false, (t) => Math.max(0.1, 1 - t))); }
      block(fp, 0.62);
    }
    // a hoop binding the legs just under the rim
    { const pts = []; for (let i = 0; i <= 96; i++) pts.push(pol(entry + (i / 96) * TAU, A.legR + 0.42, Y0 + 4.0)); L.rib.push(tube(pts, 0.11, 120, 5, true)); }
    // a great cluster of lamp-pods under the crown (static, the lamp glow level)
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * TAU + 0.3, rr = i === 0 ? 0 : 0.9 + (i % 2) * 0.5, drop = 1.6 + (i % 3) * 0.55, top = crownY - 0.55;
      const p = i === 0 ? V(0, top - 2.3, 0) : pol(a, rr, top - drop);
      L.ribDark.push(tube([V(p.x * 0.3, top, p.z * 0.3), p.clone().setY(p.y + 0.3)], 0.025, 4, 4));
      const pod = new THREE.SphereGeometry(i === 0 ? 0.42 : 0.26, 14, 10); pod.scale(1, 1.35, 1); pod.translate(p.x, p.y, p.z); L.egg.push(pod);
      const cap = new THREE.SphereGeometry(i === 0 ? 0.3 : 0.19, 10, 5, 0, TAU, 0, Math.PI / 2); cap.translate(p.x, p.y + (i === 0 ? 0.48 : 0.3), p.z); L.lacquerBronze.push(cap);
    }
  }
  yield;

  /* ================================================================ the food court */
  {
    // the cook-stall: a ring counter round a bed of coals; a great bronze kettle on a tripod; pots on a rail
    const rC = 2.3, open = entry, gap = 0.55; // the counter's opening faces the arrival door
    const ring = (r, y, rad) => { const pts = []; for (let i = 0; i <= 64; i++) { const a = open + gap + (i / 64) * (TAU - 2 * gap); pts.push(pol(a, r, y)); } return pts; };
    { const prof = [[-0.3, 0], [0.3, 0], [0.36, 0.08], [0.36, 0.88], [0.3, 0.96], [-0.3, 0.96], [-0.36, 0.88], [-0.36, 0.08], [-0.3, 0]];
      L.lacquerBronze.push(gridGeometry(64, prof.length - 1, (u, v) => { const a = open + gap + u * (TAU - 2 * gap), [dr, y] = prof[Math.round(v * (prof.length - 1))]; return pol(a, rC + dr, Y0 + y); }));
      for (const a of [open + gap, open - gap]) { const e = new THREE.CylinderGeometry(0.36, 0.36, 0.96, 12, 1); e.translate(...pol(a, rC, Y0 + 0.48).toArray()); L.lacquerBronze.push(e); }
      // a band of small shell plates round the counter's outer face
      for (let i = 0; i < 30; i++) { const a = open + gap + ((i + 0.5) / 30) * (TAU - 2 * gap), c0 = pol(a, rC + 0.37, Y0 + 0.55);
        const sc = gridGeometry(4, 3, (u, v) => { const t = V(Math.cos(a), 0, -Math.sin(a)); return c0.clone().addScaledVector(t, (u - 0.5) * 0.36 * (1 - v * 0.45)).add(V(0, 0.18 - v * 0.34, 0)).addScaledVector(pol(a, 1), 0.02 + v * 0.05 - Math.abs(u - 0.5) * 0.04); });
        tint(sc, plateColor(R, 0.2)); L.plate.push(sc); } }
    L.nacre.push(gridGeometry(64, 2, (u, v) => { const a = open + gap + u * (TAU - 2 * gap); return pol(a, rC - 0.42 + v * 0.84, Y0 + 1.02 + Math.sin(v * Math.PI) * 0.03); }, { flip: true }));
    L.rib.push(tube(ring(rC + 0.42, Y0 + 1.0, 0), 0.05, 96, 5), tube(ring(rC - 0.42, Y0 + 1.0, 0), 0.05, 96, 5));
    for (let i = 0; i < 26; i++) { const a = open + gap + (i / 25) * (TAU - 2 * gap); block(pol(a, rC), 0.5); }
    // coals in a shell basin, the kettle over them
    { const basin = new THREE.CylinderGeometry(1.15, 1.25, 0.55, 28, 1, true); basin.translate(0, Y0 + 0.27, 0); L.body.push(basin);
      const coals = new THREE.CircleGeometry(1.12, 28); coals.rotateX(-Math.PI / 2); coals.translate(0, Y0 + 0.5, 0); L.fire.push(coals);
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; L.metal.push(tube([pol(a, 1.25, Y0), pol(a, 0.55, Y0 + 1.6), V(0, Y0 + 2.25, 0)], 0.045, 10, 5)); }
      const kettle = new THREE.LatheGeometry([[0, 0], [0.45, 0.04], [0.62, 0.3], [0.6, 0.62], [0.42, 0.82], [0.3, 0.9], [0.33, 0.98], [0, 0.98]].map(([r, y]) => new THREE.Vector2(r, y)), 24);
      kettle.translate(0, Y0 + 0.75, 0); L.lacquerBronze.push(kettle);
      L.metal.push(tube([V(0, Y0 + 1.73, 0), V(0, Y0 + 2.25, 0)], 0.025, 3, 4));
      L.lacquerBronze.push(tube([V(0.55, Y0 + 1.35, 0), V(0.9, Y0 + 1.45, 0.05), V(1.05, Y0 + 1.7, 0.1)], 0.06, 10, 6, false, (t) => 1 - 0.5 * t)); // spout
      block(V(0, 0, 0), 1.4); }
    // pots and ladles hanging from the rail over the counter
    for (let i = 0; i < 12; i++) {
      const a = open + gap + ((i + 0.5) / 12) * (TAU - 2 * gap), p = pol(a, rC, Y0 + 2.45);
      L.metal.push(tube([p, p.clone().setY(p.y - 0.4)], 0.012, 2, 3));
      const pot = new THREE.SphereGeometry(0.16 + R() * 0.06, 12, 7, 0, TAU, Math.PI * 0.35, Math.PI * 0.65); pot.translate(p.x, p.y - 0.38, p.z); (i % 3 ? L.lacquerBronze : L.metal).push(pot);
    }
    { const pts = ring(rC, Y0 + 2.45, 0); L.rib.push(tube(pts, 0.04, 96, 5)); for (const a of [open + gap, open - gap, open + Math.PI]) L.rib.push(tube([pol(a, rC + 0.3, Y0 + 1.0), pol(a, rC, Y0 + 2.5)], 0.06, 4, 6)); }
    // dishes and bowls along the counter
    for (let i = 0; i < 18; i++) { const a = open + gap + 0.1 + R() * (TAU - 2 * gap - 0.2), p = pol(a, rC + (R() - 0.5) * 0.5, Y0 + 1.05);
      const bowl = new THREE.SphereGeometry(0.11 + R() * 0.05, 10, 5, 0, TAU, Math.PI / 2, Math.PI / 2); bowl.rotateX(Math.PI); bowl.translate(p.x, p.y + 0.09, p.z); L.nacreLight.push(bowl); }
    // tables with shell stools round the cook-stall (none on the entry line)
    for (let i = 0; i < MK.tables; i++) {
      const a = entry + ((i + 0.5) / MK.tables) * TAU, c = pol(a, MK.tableR, Y0);
      const top = new THREE.CylinderGeometry(0.85, 0.8, 0.08, 28); top.translate(c.x, Y0 + 0.74, c.z); L.nacreLight.push(top);
      const rim = new THREE.TorusGeometry(0.84, 0.04, 5, 32); rim.rotateX(Math.PI / 2); rim.translate(c.x, Y0 + 0.77, c.z); L.rib.push(rim);
      L.rib.push(tube([c.clone().setY(Y0), c.clone().setY(Y0 + 0.35).add(V(0.08, 0, 0)), c.clone().setY(Y0 + 0.72)], 0.11, 6, 7, false, (t) => 1.6 - t));
      for (let k = 0; k < 4; k++) { const b = a + (k / 4) * TAU + 0.4, s = c.clone().add(pol(b, 1.3));
        const seat = new THREE.SphereGeometry(0.3, 14, 7, 0, TAU, Math.PI / 2, Math.PI / 2); seat.rotateX(Math.PI); seat.scale(1, 0.55, 1); seat.translate(s.x, Y0 + 0.47, s.z); tint(seat, plateColor(R, 0.15)); L.plate.push(seat);
        L.rib.push(tube([s.clone().setY(Y0), s.clone().setY(Y0 + 0.32)], 0.07, 2, 6)); }
      // bowls, a teapot and cups on the table
      for (let k = 0; k < 4; k++) { const q = c.clone().add(pol(R() * TAU, 0.3 + R() * 0.3)); const cup = new THREE.CylinderGeometry(0.055, 0.04, 0.1, 10); cup.translate(q.x, Y0 + 0.83, q.z); L.nacreLight.push(cup); }
      { const tp = new THREE.SphereGeometry(0.15, 12, 8); tp.scale(1, 0.85, 1); tp.translate(c.x, Y0 + 0.9, c.z); L.lacquerBronze.push(tp); }
      block(c, 1.65);
    }
  }
  yield;

  /* ================================================================ the stall rings */
  // avenues out to the doors and between the lanes: the arrival door, the reserved door, and the extra ones
  const aves = [entry, ...(reserved !== null ? [reserved] : []), ...avenues];
  const onAvenue = (th, r, pad = 0) => aves.some((a) => Math.abs(wrap(th - a)) * r < MK.avenueHalf + pad);
  const stalls = []; // { th, r, face (+1 out, -1 in), w, kind }
  const cuts = aves.map((a) => ((wrap(a - entry) % TAU) + TAU) % TAU).sort((a, b) => a - b);
  for (const [r, face] of [[MK.inner, 1], [MK.outer, -1]]) {
    // fill each free arc between two avenues with as many stalls (2.7 m wide, 0.35 m apart) as fit, centred
    const W = 2.7, G = 0.35, h = MK.avenueHalf / r;
    for (let i = 0; i < cuts.length; i++) {
      const a0 = cuts[i] + h, a1 = (i + 1 < cuts.length ? cuts[i + 1] : cuts[0] + TAU) - h;
      const len = (a1 - a0) * r, n = Math.floor((len + G) / (W + G));
      if (n < 1) continue;
      const start = a0 + (len - (n * W + (n - 1) * G)) / 2 / r;
      for (let k = 0; k < n; k++) stalls.push({ th: entry + start + (k * (W + G) + W / 2) / r, r, face, w: W, kind: null });
    }
  }
  stalls.forEach((s, i) => { s.kind = KINDS[(i * 7 + Math.floor(R() * 2)) % KINDS.length]; });
  for (const [i, s] of stalls.entries()) {
    buildStall(s, i);
    if (i % 8 === 7) yield;
  }
  yield;

  /* ================================================================ lantern poles and strings */
  {
    // a pole at each corner where a lane meets an avenue, on the outer side
    const poles = [];
    for (const a of aves) for (const sd of [-1, 1]) poles.push(a + sd * (MK.avenueHalf + 0.6) / MK.poleR);
    poles.sort((a, b) => wrap(a - entry) - wrap(b - entry));
    const tops = poles.map((a) => pol(a, MK.poleR, fy(Math.sin(a) * MK.poleR, Math.cos(a) * MK.poleR) + MK.poleH));
    for (const [i, a] of poles.entries()) {
      const f = pol(a, MK.poleR, fy(Math.sin(a) * MK.poleR, Math.cos(a) * MK.poleR)), o = pol(a, 1);
      L.rib.push(tube([f, f.clone().setY(f.y + 2.5).addScaledVector(o, 0.05), tops[i].clone().addScaledVector(o, -0.1), tops[i].clone().setY(tops[i].y + 0.35).addScaledVector(o, -0.4)], 0.13, 14, 6, false, (t) => 1.3 - 0.6 * t));
      const foot = new THREE.SphereGeometry(0.34, 12, 6, 0, TAU, 0, Math.PI / 2); foot.translate(f.x, f.y, f.z); L.body.push(foot);
      // a lantern hanging from the pole's curl
      lantern(tops[i].clone().setY(tops[i].y + 0.1).addScaledVector(o, -0.4), 1.1, null);
      block(f, 0.42);
    }
    const crown = V(0, crownY + 1.6, 0);
    // radial strings: crown -> every other pole (so they fan out evenly over the lanes)
    for (let i = 0; i < tops.length; i++) string(crown, tops[i], 0.7, 11.8);
    // ring strings: pole -> next pole round the outside of the lanes (skipping across the avenues)
    for (let i = 0; i < tops.length; i++) { const a = tops[i], b = tops[(i + 1) % tops.length]; if (a.distanceTo(b) > 6) string(a, b, 0.9, 0); }
  }
  yield;

  /* ================================================================ crowds of crates, sacks and baskets */
  // in clumps behind the outer stalls and at the lane ends (never on an avenue or the outer walkway)
  for (let i = 0; i < 40; i++) {
    const th = entry + R() * TAU, r = lerp(MK.outer + 1.0, MK.outer + 1.25, R());
    if (onAvenue(th, r, 0.6)) continue;
    clutter(pol(th, r), th + (R() - 0.5), 0.8);
  }
  yield;

  /* ================================================================ meshes */
  const MAT = { rib: M.rib, ribDark: M.ribDark, body: M.body, bodyFine: M.bodyFine, nacre: M.nacre, nacreLight: M.nacreLight, lacquer: M.lacquer, lacquerBronze: M.lacquerBronze,
    metal: M.metal, plate: M.plate, podSkin: M.podSkin, egg: K.egg, fire: K.fire, glowWarm: M.glowWarm };
  for (const [k, list] of Object.entries(L)) {
    if (!list.length) continue;
    const m = new THREE.Mesh(merge(list, k === 'plate'), MAT[k]); m.name = 'bazaar:' + k; m.receiveShadow = !['podSkin', 'egg', 'fire', 'glowWarm'].includes(k);
    group.add(m);
  }
  // only the awning (its plates, legs and crown) casts: that's the big shade over the food court
  for (const k of ['plate', 'rib']) caster(group.getObjectByName('bazaar:' + k));
  const mv = new THREE.Mesh(mergeGeometries(moving, false), P.shell); mv.name = 'bazaar:moving'; mv.receiveShadow = true; mv.frustumCulled = false;
  const ln = new THREE.Mesh(mergeGeometries(lanterns, false), B.lantern); ln.name = 'bazaar:lanterns'; ln.frustumCulled = false;
  group.add(mv, ln);
  yield;

  // the market has hundreds of little obstacles: bucket them on a 2 m grid so a step only checks its own cell
  const CELL = 2, cells = new Map(), ck = (i, j) => i * 4096 + j;
  for (const b of blockers) for (let i = Math.floor((b.x - b.r) / CELL); i <= Math.floor((b.x + b.r) / CELL); i++) for (let j = Math.floor((b.z - b.r) / CELL); j <= Math.floor((b.z + b.r) / CELL); j++) {
    const k = ck(i, j); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(b); }
  const blocked = (x, z, g) => { const c = cells.get(ck(Math.floor(x / CELL), Math.floor(z / CELL))); if (c) for (const b of c) if (Math.abs(g - b.y) < 1.2 && (x - b.x) ** 2 + (z - b.z) ** 2 < b.r * b.r) return true; return false; };
  return { group, surfaces: [], blocked, Y0, stalls, aves };

  /* ---------------------------------------------------------------- pieces */
  // a lantern: a ribbed glowing egg under a bronze cap, hung from `p`; moves with its string (sw) if given
  function lantern(p, s, sw) {
    const egg = new THREE.LatheGeometry([[0.0, -0.2], [0.07, -0.18], [0.13, -0.1], [0.15, 0.0], [0.13, 0.1], [0.08, 0.16], [0.0, 0.17]].map(([r, y]) => new THREE.Vector2(r * s, y * s)), 8);
    egg.translate(p.x, p.y - 0.26 * s, p.z);
    const cap = new THREE.ConeGeometry(0.1 * s, 0.1 * s, 8, 1, true); cap.translate(p.x, p.y - 0.06 * s, p.z);
    const hook = new THREE.CylinderGeometry(0.008, 0.008, 0.1 * s, 3); hook.translate(p.x, p.y, p.z);
    const piv = sw ? sw.piv : p, ax = sw ? sw.ax : V(1, 0, 0), amp = sw ? sw.amp : 0.05, spd = sw ? sw.speed : 0.9, ph = sw ? sw.phase : R() * TAU;
    lanterns.push(motion(egg, { piv: piv.toArray(), ax: ax.toArray(), sw: [amp, spd, ph, 0] }));
    mover(cap, C(0.3, 0.17, 0.07), piv, ax, amp, spd, ph); mover(hook, C(0.12, 0.08, 0.05), piv, ax, amp, spd, ph);
  }
  // a sagging string of lanterns from a to b; the whole string swings about the line a-b
  function string(a, b, sag, skipR) {
    const n = Math.max(8, Math.round(a.distanceTo(b) / 0.6)), pts = [];
    for (let i = 0; i <= n; i++) { const f = i / n; pts.push(a.clone().lerp(b, f).setY(lerp(a.y, b.y, f) - sag * 4 * f * (1 - f))); }
    const ax = b.clone().sub(a).normalize(), sw = { piv: a, ax, amp: 0.07 + R() * 0.04, speed: 0.55 + R() * 0.25, phase: R() * TAU };
    mover(tube(pts, 0.018, n, 3), C(0.16, 0.1, 0.06), a, ax, sw.amp, sw.speed, sw.phase);
    const len = a.distanceTo(b), k = Math.floor(len / 1.25);
    for (let i = 1; i < k; i++) {
      const f = i / k, q = a.clone().lerp(b, f).setY(lerp(a.y, b.y, f) - sag * 4 * f * (1 - f));
      if (Math.hypot(q.x, q.z) < skipR) continue; // over the awning: hidden by the plates
      lantern(q.setY(q.y - 0.04), 0.85 + (i % 3 === 0 ? 0.25 : 0), sw);
    }
  }
  // a clump of crates, barrels, sacks and baskets round p (ground level), facing rot
  function clutter(p, rot, s = 1) {
    const y = fy(p.x, p.z), m4 = new THREE.Matrix4().makeRotationY(rot).setPosition(p.x, y, p.z);
    const n = 2 + Math.floor(R() * 3);
    for (let i = 0; i < n; i++) {
      const q = V((R() - 0.5) * 1.1 * s, 0, (R() - 0.5) * 0.7 * s), kind = Math.floor(R() * 4);
      if (kind === 0) { // a crate (with a second on top, sometimes)
        const w = (0.28 + R() * 0.12) * s, h = w * (0.8 + R() * 0.3);
        put(R() < 0.5 ? 'lacquer' : 'lacquerBronze', softBox({ w, h: h / 2, d: w * 0.85, e1: 0.15, e2: 0.15, nu: 8, nv: 4 }).translate(q.x, h / 2, q.z).rotateY(R() * 0.3), m4);
        if (R() < 0.4) put('lacquer', softBox({ w: w * 0.8, h: h * 0.4, d: w * 0.7, e1: 0.15, e2: 0.15, nu: 8, nv: 4 }).rotateY(R()).translate(q.x, h * 1.4, q.z), m4);
      } else if (kind === 1) { // a barrel with rib hoops
        const r = (0.24 + R() * 0.08) * s, h = r * 2.6;
        put('bodyFine', new THREE.CylinderGeometry(r, r * 0.92, h, 12).translate(q.x, h / 2, q.z), m4);
        for (const f of [0.2, 0.8]) put('rib', new THREE.TorusGeometry(r * 1.01, 0.025, 4, 14).rotateX(Math.PI / 2).translate(q.x, h * f, q.z), m4);
      } else if (kind === 2) { // a sack, slumped
        const r = (0.22 + R() * 0.08) * s;
        put('bodyFine', new THREE.SphereGeometry(r, 10, 7).scale(1, 1.25, 0.9).translate(q.x, r * 1.05, q.z), m4);
        put('ribDark', new THREE.TorusGeometry(r * 0.35, 0.02, 3, 8).rotateX(Math.PI / 2).translate(q.x, r * 2.2, q.z), m4);
      } else { // a basket of produce: shell fruit or glowing pods
        const r = (0.24 + R() * 0.06) * s;
        put('rib', new THREE.CylinderGeometry(r, r * 0.8, r * 1.1, 12, 1, true).translate(q.x, r * 0.55, q.z), m4);
        for (let k = 0; k < 5; k++) put('plate', tint(new THREE.SphereGeometry(r * 0.32, 7, 5).translate(q.x + (R() - 0.5) * r, r * 1.05, q.z + (R() - 0.5) * r), plateColor(R, 0.5)), m4);
      }
    }
    blockers.push({ x: p.x, z: p.z, r: 0.75 * s, y });
  }

  // one open stall: counter, two horn posts, a swaying canopy plate, goods on the counter and hanging under the canopy
  function buildStall(st, idx) {
    const { th, r, face, w, kind } = st;
    const c = pol(th, r), y = fy(c.x, c.z);
    const zAx = pol(th, face), xAx = V(Math.cos(th), 0, -Math.sin(th)).multiplyScalar(face), yAx = V(0, 1, 0);
    const m4 = new THREE.Matrix4().makeBasis(xAx, yAx, zAx).setPosition(c.x, y, c.z);
    const W2 = w / 2, pal = CANOPY[kind], col = pal[idx % 2].clone().multiplyScalar(0.85 + R() * 0.3);
    const toW = (x, yy, z) => V(x, yy, z).applyMatrix4(m4);
    // the counter: a rounded lacquered front with a pearl top
    put(idx % 3 ? 'lacquer' : 'lacquerBronze', softBox({ w: W2 - 0.15, h: 0.46, d: 0.3, e1: 0.25, e2: 0.2, nu: 12, nv: 5 }).translate(0, 0.46, 0.35), m4);
    put('nacre', softBox({ w: W2 - 0.05, h: 0.05, d: 0.38, e1: 0.3, e2: 0.2, nu: 16, nv: 3 }).translate(0, 0.95, 0.37), m4);
    // a low back shelf
    put('lacquer', softBox({ w: W2 - 0.3, h: 0.35, d: 0.2, e1: 0.25, e2: 0.2, nu: 12, nv: 4 }).translate(0, 0.35, -0.75), m4);
    // two horn posts at the back corners, curving forward over the counter
    for (const sx of [-1, 1]) {
      const pts = [V(sx * (W2 - 0.1), 0, -0.85), V(sx * (W2 - 0.05), 1.4, -0.9), V(sx * W2, 2.5, -0.72), V(sx * (W2 + 0.03), 2.68, -0.3), V(sx * (W2 + 0.05), 2.62, 0.1)];
      put('rib', tube(pts, 0.075, 10, 5, false, (t) => 1.2 - 0.5 * t), m4);
      put('body', new THREE.SphereGeometry(0.16, 8, 5, 0, TAU, 0, Math.PI / 2).translate(sx * (W2 - 0.1), 0, -0.85), m4);
    }
    // the canopy plate: a broad curved shell from the post tops out over the counter, a rolled scalloped front
    // edge; it flaps very gently about its back edge
    const zB = -0.95, zF = 1.25, hB = 3.15, hF = 2.45;
    const can = gridGeometry(12, 8, (u, v) => {
      const x = (u - 0.5) * 2 * (W2 + 0.35), z = lerp(zB, zF, v), e = Math.abs(u - 0.5) * 2;
      const yy = lerp(hB, hF, v) + Math.sin(u * Math.PI) * 0.28 - e * e * 0.12 - (v > 0.85 ? Math.sin((v - 0.85) / 0.15 * Math.PI * 0.5) * 0.12 : 0) + Math.sin(u * Math.PI * 5) * 0.05 * v;
      return V(x, yy, z);
    });
    const edge = []; for (let i = 0; i <= 24; i++) { const u = i / 24, x = (u - 0.5) * 2 * (W2 + 0.35), e = Math.abs(u - 0.5) * 2; edge.push(V(x, hF + Math.sin(u * Math.PI) * 0.28 - e * e * 0.12 - 0.12 + Math.sin(u * Math.PI * 5) * 0.05 - 0.03, zF)); }
    const rim = tube(edge, 0.06, 20, 4);
    // a spine ridge down the middle of the plate
    const ridge = tube([V(0, hB + 0.3, zB), V(0, lerp(hB, hF, 0.5) + 0.33, (zB + zF) / 2), V(0, hF + 0.2, zF - 0.05)], 0.05, 10, 5);
    const piv = toW(0, hB, zB), ax = xAx.clone(), amp = 0.03 + R() * 0.015, spd = 0.7 + R() * 0.3, ph = R() * TAU;
    for (const g of [can, rim, ridge]) { g.applyMatrix4(m4); mover(g, g === can ? col : col.clone().multiplyScalar(0.55), piv, ax, amp, spd, ph); }
    // goods: hanging under the canopy's front edge (they swing on their own), and laid out on the counter
    const hang = (x, z, len, mk, color, amp2 = 0.09) => {
      const top = toW(x, hF + 0.05, z);
      const g = mk(len); g.applyMatrix4(m4.clone().setPosition(0, 0, 0)); g.translate(top.x, top.y, top.z);
      const ax2 = xAx.clone(); // swing toward / away from the lane
      mover(g, color, top, ax2, amp2, 1.1 + R() * 0.5, R() * TAU);
    };
    const nH = Math.round(w / 0.42);
    for (let i = 0; i < nH; i++) {
      const x = (i / (nH - 1) - 0.5) * 2 * (W2 - 0.15), z = zF - 0.18 + (i % 2) * 0.06, len = 0.6 + R() * 0.5;
      if (kind === 'spice' || kind === 'sweets') { // strings of dried fruit-shells / candied pods
        const n = 4 + Math.floor(R() * 3), cs = kind === 'spice' ? [C(0.7, 0.25, 0.08), C(0.85, 0.55, 0.15), C(0.45, 0.2, 0.1)] : [C(0.95, 0.5, 0.65), C(0.6, 0.9, 0.5), C(1.0, 0.8, 0.35)];
        hang(x, z, len, (L2) => { const gs = [tube([V(0, 0, 0), V(0, -L2, 0)], 0.008, 2, 3)]; for (let k = 0; k < n; k++) gs.push(new THREE.SphereGeometry(0.045 + R() * 0.025, 6, 4).scale(1, 1.4, 1).translate(0, -0.12 - (k / n) * (L2 - 0.1), 0)); return merge(gs); }, cs[i % 3]);
      } else if (kind === 'cloth') { // fabric panels
        if (i % 2) continue;
        const cs = [C(0.6, 0.12, 0.38), C(0.12, 0.42, 0.58), C(0.85, 0.58, 0.12), C(0.3, 0.55, 0.25), C(0.9, 0.85, 0.7)], ca = cs[Math.floor(R() * 4)], cb = R() < 0.5 ? cs[4] : cs[Math.floor(R() * 4)];
        hang(x, z, len, (L2) => { const g = gridGeometry(6, 6, (u, v) => V((u - 0.5) * 0.3, -v * (L2 + 0.3) - (v > 0.99 ? (0.5 - Math.abs(u - 0.5)) * 0.18 : 0), Math.sin(u * Math.PI * 2 + v * 2) * 0.03)); g.translate(0, 0, 0); return stripes(g.toNonIndexed(), ca, cb, 3); }, null, 0.06);
      } else if (kind === 'glass') { // glass floats in knotted cord
        const cc = [C(0.12, 0.55, 0.6), C(0.25, 0.32, 0.8), C(0.62, 0.72, 0.18), C(0.7, 0.35, 0.12)][i % 4];
        hang(x, z, len * 0.7, (L2) => merge([tube([V(0, 0, 0), V(0, -L2, 0)], 0.008, 2, 3), new THREE.SphereGeometry(0.13 + R() * 0.05, 9, 6).translate(0, -L2 - 0.1, 0)]), cc);
      } else if (kind === 'curios') { // cured tendrils and little shells
        const cc = [C(0.35, 0.2, 0.15), C(0.55, 0.45, 0.25)][i % 2];
        hang(x, z, len, (L2) => { const pts = []; for (let k = 0; k <= 6; k++) pts.push(V(Math.sin(k * 1.3) * 0.05, -k / 6 * L2, Math.cos(k * 1.1) * 0.04)); return tube(pts, 0.025, 10, 4, false, (t) => 1 - 0.7 * t); }, cc);
      } else { // pots: little shell pots in cord slings
        if (i % 2) continue;
        hang(x, z, len * 0.6, (L2) => merge([tube([V(0, 0, 0), V(0, -L2, 0)], 0.008, 2, 3), new THREE.LatheGeometry([[0, 0], [0.1, 0.02], [0.14, 0.12], [0.1, 0.22], [0.07, 0.26]].map(([a, b]) => new THREE.Vector2(a, b)), 10).translate(0, -L2 - 0.26, 0)]), C(0.7, 0.4, 0.25));
      }
    }
    // on the counter
    const top = 1.0;
    const onCounter = (n, mk) => { for (let i = 0; i < n; i++) { const x = (i / (n - 1) - 0.5) * 2 * (W2 - 0.4) + (R() - 0.5) * 0.1, z = 0.3 + (R() - 0.5) * 0.25; mk(x, z, i); } };
    if (kind === 'spice') onCounter(6, (x, z) => { // heaps of coloured spice in shell bowls
      put('nacre', new THREE.SphereGeometry(0.17, 12, 6, 0, TAU, Math.PI / 2, Math.PI / 2).rotateX(Math.PI).translate(x, top + 0.13, z), m4);
      put('plate', tint(new THREE.ConeGeometry(0.15, 0.17, 12).translate(x, top + 0.2, z), [C(0.9, 0.35, 0.05), C(0.95, 0.75, 0.1), C(0.55, 0.12, 0.08), C(0.4, 0.55, 0.15)][Math.floor(R() * 4)]), m4); });
    if (kind === 'cloth') onCounter(5, (x, z) => { // bolts of cloth lying on the counter
      put('plate', tint(new THREE.CylinderGeometry(0.1, 0.1, 0.6, 12).rotateX(Math.PI / 2).rotateY(0.2 * (R() - 0.5)).translate(x, top + 0.1, z), [C(0.55, 0.12, 0.35), C(0.12, 0.4, 0.55), C(0.8, 0.55, 0.12), C(0.3, 0.55, 0.25)][Math.floor(R() * 4)]), m4); });
    if (kind === 'glass') onCounter(8, (x, z, i) => { // bottles and flasks
      const h = 0.2 + R() * 0.18; put('nacreLight', new THREE.LatheGeometry([[0, 0], [0.07, 0.01], [0.08, h * 0.55], [0.03, h * 0.8], [0.025, h], [0, h]].map(([a, b]) => new THREE.Vector2(a, b)), 10).translate(x, top + 0.02, z), m4); });
    if (kind === 'curios') onCounter(6, (x, z, i) => { // shells, a little chest, odd things
      if (i % 3 === 0) put('lacquer', softBox({ w: 0.14, h: 0.08, d: 0.1, e1: 0.2, e2: 0.2, nu: 8, nv: 4 }).translate(x, top + 0.09, z), m4);
      else put('plate', tint(new THREE.SphereGeometry(0.1, 9, 6).scale(1.2, 0.6, 1).translate(x, top + 0.06, z), plateColor(R, 0.4)), m4); });
    if (kind === 'sweets') onCounter(5, (x, z) => { // trays of sweets
      put('nacreLight', new THREE.CylinderGeometry(0.2, 0.18, 0.04, 14).translate(x, top + 0.03, z), m4);
      for (let k = 0; k < 5; k++) put('plate', tint(new THREE.SphereGeometry(0.045, 6, 4).translate(x + (R() - 0.5) * 0.25, top + 0.08, z + (R() - 0.5) * 0.25), [C(0.95, 0.45, 0.6), C(0.6, 0.9, 0.45), C(1.0, 0.85, 0.35)][k % 3]), m4); });
    if (kind === 'pots') onCounter(5, (x, z) => { // shell pots
      const s2 = 0.8 + R() * 0.5; put('lacquerBronze', new THREE.LatheGeometry([[0, 0], [0.1, 0.02], [0.15, 0.12], [0.12, 0.24], [0.08, 0.28]].map(([a, b]) => new THREE.Vector2(a * s2, b * s2)), 12).translate(x, top + 0.01, z), m4); });
    // goods on the back shelf
    for (let i = 0; i < 4; i++) { const x = (i / 3 - 0.5) * 2 * (W2 - 0.5), g = new THREE.SphereGeometry(0.12, 8, 6).scale(1, 1.2, 1).translate(x, 0.82, -0.75); put(i % 2 ? 'bodyFine' : 'nacre', g, m4); }
    // a sack or a crate beside the stall, and blockers over its footprint
    if (R() < 0.6) clutter(toW((R() - 0.5) * W2, 0, -1.35), th, 0.6);
    for (const sx of [-0.55, 0.55]) { const q = toW(sx * W2, 0, 0.15); blockers.push({ x: q.x, z: q.z, r: W2 * 0.66, y }); }
  }
}

/** the market as seen from another jellyfish: the awning's dome of plates, its legs and the stall canopies (~2 k triangles) */
export function bazaarStandIn({ entry = 0 } = {}) {
  const Y0 = floorAt(0) + 0.04, out = { plate: [], rib: [], body: [] }, A = MK.awning;
  const prof = A.profile.map(([r, y]) => new THREE.Vector2(r, Y0 + y)).reverse();
  const dome = new THREE.LatheGeometry(prof, 16); tint(dome, C(0.95, 0.6, 0.2)); out.plate.push(dome);
  for (let i = 0; i < A.legs; i++) { const a = entry + ((i + 0.5) / A.legs) * TAU; out.rib.push(tube([pol(a, A.legR, Y0), pol(a, A.legR + 0.3, Y0 + 4.1)], 0.3, 2, 4)); }
  for (const [r, n] of [[MK.inner, 18], [MK.outer, 26]]) for (let i = 0; i < n; i++) {
    const a = entry + ((i + 0.5) / n) * TAU, c = pol(a, r, Y0 + 2.8), g = new THREE.PlaneGeometry(2.6, 2.0); g.rotateX(-Math.PI / 2 + 0.3); g.rotateY(a); g.translate(c.x, c.y, c.z);
    tint(g, CANOPY[KINDS[i % KINDS.length]][i % 2]); out.plate.push(g);
  }
  return out;
}

export function buildBazaar(opts) { const it = buildBazaarSteps(opts); let r; while (!(r = it.next()).done); return r.value; }
