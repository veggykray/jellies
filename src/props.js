// Alien street props in the chitin + bioluminescent style. Each builder pushes geometry (already in
// world space) into a shared "bag" of lists, one list per material, so a whole street of props merges
// into a handful of meshes:
//   bag.body  chitin body shell       bag.plate iridescent roof-plate (needs vertex colours)
//   bag.rib   bronze rib / horn       bag.nacre mother-of-pearl
//   bag.pod   glowing seed-pod skin   bag.glowT / bag.glowP / bag.glowW  teal / pink / warm glow
import * as THREE from 'three';
import { materials } from './materials/library.js';
import { plateColor } from './materials/chitin.js';
import { merge, tube, gridGeometry, tint, lerp } from './util.js';

const TAU = Math.PI * 2;
const UP = new THREE.Vector3(0, 1, 0);

export function newBag() { return { body: [], plate: [], rib: [], nacre: [], pod: [], glowT: [], glowP: [], glowW: [] }; }

// merge a bag into meshes (one per material); returns a Group
export function bagMeshes(bag, name = 'props') {
  const M = materials(), g = new THREE.Group(); g.name = name;
  const mat = { body: M.bodyFine, plate: M.plate, rib: M.rib, nacre: M.nacre, pod: M.podSkin, glowT: M.glowTeal, glowP: M.glowPink, glowW: M.glowWarm };
  for (const [k, list] of Object.entries(bag)) {
    if (!list.length) continue;
    const m = new THREE.Mesh(merge(list, k === 'plate'), mat[k]); m.name = name + ':' + k;
    m.castShadow = false; m.receiveShadow = true; // small props never cast shadows
    g.add(m);
  }
  return g;
}

const xf = (g, m) => { g.applyMatrix4(m); return g; };

/* ------------------------------------------------------------------ sealed seed pod (replaces crates)
 * An egg-shaped chitin case with fluted sides, a glowing seal band and a lid of overlapping
 * iridescent petal plates meeting at a little horn. */
export function seedPod(bag, pos, s, R, { rotY = 0, tilt = 0, glow = 'glowT' } = {}) {
  const m = new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, rotY, tilt * 0.5)), new THREE.Vector3(s, s, s));
  const flutes = 9;
  const prof = [[0, 0], [0.2, 0.0], [0.32, 0.06], [0.41, 0.2], [0.44, 0.36], [0.42, 0.52], [0.37, 0.63], [0.345, 0.665]].map(([r, y]) => new THREE.Vector2(r, y));
  const body = new THREE.LatheGeometry(prof, 45);
  { const p = body.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(x, z), k = 1 + 0.05 * Math.cos(a * flutes) - 0.03 * Math.pow(Math.abs(Math.sin(a * flutes / 2)), 12); p.setX(i, x * k); p.setZ(i, z * k); } body.computeVertexNormals(); }
  bag.body.push(xf(body, m));
  // fluting ribs down the sides
  for (let k = 0; k < flutes; k++) {
    const a = (k / flutes) * TAU + Math.PI / flutes, pts = prof.slice(1).map((v) => new THREE.Vector3(Math.sin(a) * v.x * 0.965, v.y, Math.cos(a) * v.x * 0.965));
    bag.rib.push(xf(tube(pts, 0.018, 16, 4, false, (t) => 0.6 + Math.sin(t * Math.PI) * 0.7), m));
  }
  // glowing seal between body and lid
  const seal = new THREE.TorusGeometry(0.35, 0.022, 6, 48); seal.rotateX(Math.PI / 2); seal.translate(0, 0.665, 0);
  bag[glow].push(xf(seal, m));
  // lid: overlapping petal plates
  const n = 6, col = plateColor(R, R() * 0.6);
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * TAU + R() * 0.05, da = TAU / n;
    const petal = gridGeometry(8, 8, (u, v) => {
      const ang = a0 + (u - 0.5) * da * 1.12 * (1 - v * 0.15), phi = 0.08 + v * 1.38;
      const r = 0.37 * (1 + 0.05 * Math.sin(u * Math.PI)) + v * v * 0.02 + k * 0.002;
      return new THREE.Vector3(Math.sin(phi) * Math.sin(ang) * r, 0.64 + Math.cos(phi) * r * 0.72, Math.sin(phi) * Math.cos(ang) * r);
    });
    tint(petal, col.clone().offsetHSL((R() - 0.5) * 0.08, 0, (R() - 0.5) * 0.1));
    bag.plate.push(xf(petal, m));
    // rolled seam rib along the petal edge
    const seam = []; for (let i = 0; i <= 8; i++) { const phi = 0.08 + (i / 8) * 1.38, ang = a0 - da * 0.5; seam.push(new THREE.Vector3(Math.sin(phi) * Math.sin(ang) * 0.385, 0.64 + Math.cos(phi) * 0.385 * 0.72, Math.sin(phi) * Math.cos(ang) * 0.385)); }
    bag.rib.push(xf(tube(seam, 0.014, 12, 4), m));
  }
  const horn = tube([new THREE.Vector3(0, 0.9, 0), new THREE.Vector3(0.02, 1.0, 0), new THREE.Vector3(0.06, 1.08, 0.01)], 0.04, 8, 6, false, (t) => Math.max(0.05, 1 - t));
  bag.rib.push(xf(horn, m));
}

/* ------------------------------------------------------------------ tendril lamp (replaces lamp posts)
 * A segmented stalk with splayed roots that rises and curls over like a fern crook; from the tip
 * hangs a glowing bulb ringed by a little anemone of glowing tendrils. */
/** detail < 1 (e.g. 0.5 for street lamps you mostly see from a distance) uses fewer segments and fronds */
export function tendrilLamp(bag, x, z, rotY, h, R, ground = 0, detail = 1) {
  const sg = (n, min = 3) => Math.max(min, Math.round(n * detail));
  const d = new THREE.Vector3(Math.sin(rotY), 0, Math.cos(rotY));
  const base = new THREE.Vector3(x, ground, z), pts = [];
  const side = new THREE.Vector3().crossVectors(UP, d);
  for (let i = 0; i <= 8; i++) { const f = i / 8; pts.push(base.clone().addScaledVector(UP, f * h).addScaledVector(side, Math.sin(f * Math.PI * 1.5) * 0.12).addScaledVector(d, -Math.sin(f * Math.PI) * 0.1)); }
  const T = pts[pts.length - 1], rc = 0.42, C = T.clone().addScaledVector(d, rc);
  for (let i = 1; i <= 14; i++) {
    const f = i / 14, phi = f * Math.PI * 1.32, r = rc * (1 - f * 0.28);
    pts.push(C.clone().addScaledVector(d, -Math.cos(phi) * r).addScaledVector(UP, Math.sin(phi) * r));
  }
  bag.rib.push(tube(pts, 0.085, sg(72), sg(8, 5), false, (t) => (1.25 - t * 0.6) * (1 + 0.16 * Math.pow(Math.abs(Math.sin(t * 44)), 8))));
  // splayed roots
  for (let k = 0; k < 4; k++) {
    const a = rotY + (k / 4) * TAU + 0.4, o = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
    bag.rib.push(tube([base.clone().add(new THREE.Vector3(0, 0.45, 0)), base.clone().addScaledVector(o, 0.2).add(new THREE.Vector3(0, 0.15, 0)), base.clone().addScaledVector(o, 0.42).add(new THREE.Vector3(0, -0.02, 0))], 0.06, sg(12), sg(6, 4), false, (t) => 1.1 - t * 0.75));
  }
  // bulb hanging from the crook tip, with an iridescent cap
  const tip = pts[pts.length - 1], bulbC = tip.clone().add(new THREE.Vector3(0, -0.24, 0));
  bag.rib.push(tube([tip, tip.clone().add(new THREE.Vector3(0, -0.08, 0))], 0.03, 4, 5));
  const cap = new THREE.SphereGeometry(0.24, sg(20, 10), sg(8, 5), 0, TAU, 0, Math.PI * 0.42); cap.translate(bulbC.x, bulbC.y + 0.05, bulbC.z);
  tint(cap, plateColor(R, 0.4)); bag.plate.push(cap);
  const bulb = new THREE.SphereGeometry(0.2, sg(20, 10), sg(14, 8)); bulb.scale(1, 1.3, 1); bulb.translate(bulbC.x, bulbC.y - 0.08, bulbC.z); bag.pod.push(bulb);
  // two smaller side tendrils curling off the stalk, each with its own little glowing bud
  for (const [f, sd, L] of [[0.45, 1, 0.75], [0.7, -1, 0.55]]) {
    const b0 = pts[Math.round(f * 8)], o = side.clone().multiplyScalar(sd);
    const sp = [b0, b0.clone().addScaledVector(o, L * 0.3).add(new THREE.Vector3(0, L * 0.35, 0)), b0.clone().addScaledVector(o, L * 0.62).add(new THREE.Vector3(0, L * 0.5, 0)), b0.clone().addScaledVector(o, L * 0.82).add(new THREE.Vector3(0, L * 0.38, 0)), b0.clone().addScaledVector(o, L * 0.88).add(new THREE.Vector3(0, L * 0.22, 0))];
    bag.rib.push(tube(sp, 0.035, sg(24), sg(6, 4), false, (t) => 1.1 - t * 0.6));
    const e = sp[sp.length - 1], bud = new THREE.SphereGeometry(0.075, sg(12, 6), sg(10, 5)); bud.scale(1, 1.3, 1); bud.translate(e.x, e.y - 0.08, e.z);
    (sd > 0 ? bag.glowT : bag.glowP).push(bud);
  }
  // anemone fronds around the bulb's lower half
  const nf = Math.round(11 * Math.max(0.6, detail));
  for (let k = 0; k < nf; k++) {
    const a = (k / nf) * TAU + R() * 0.3, o = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)), L = 0.3 + R() * 0.18;
    const p0 = bulbC.clone().addScaledVector(o, 0.14).add(new THREE.Vector3(0, -0.16, 0));
    const fp = [p0, p0.clone().addScaledVector(o, L * 0.5).add(new THREE.Vector3(0, -L * 0.4, 0)), p0.clone().addScaledVector(o, L * 0.8).add(new THREE.Vector3(0, -L * 0.6, 0)), p0.clone().addScaledVector(o, L * 0.95).add(new THREE.Vector3(0, -L * 0.45, 0))];
    bag.rib.push(tube(fp, 0.016, sg(10), 4, false, (t) => 1.2 - t * 0.6));
    const b = new THREE.SphereGeometry(0.034, sg(8, 5), sg(6, 4)); const e = fp[3]; b.translate(e.x, e.y, e.z); (k % 2 ? bag.glowP : bag.glowT).push(b);
  }
}

/* ------------------------------------------------------------------ coral / ribcage balustrade (replaces railings)
 * stations: [{ p: base point (y = ground), o: outward unit vector }] spaced ~0.42 m apart.
 * A woven diamond lattice of thin ribs, a beaded rolled handrail, a curb rib, and curling horn
 * posts with glowing tips. */
export function balustrade(bag, stations, R, { height = 1.0, postEvery = 6 } = {}) {
  const n = stations.length;
  // handrail swoops up into a low arch between each pair of horn posts
  const railY = (i) => height + 0.13 * Math.sin(Math.PI * ((i % postEvery) / postEvery));
  const top = stations.map(({ p }, i) => p.clone().add(new THREE.Vector3(0, railY(i), 0)));
  const tan = stations.map((_, i) => stations[Math.min(i + 1, n - 1)].p.clone().sub(stations[Math.max(i - 1, 0)].p).setY(0).normalize());
  bag.rib.push(tube(top, 0.055, n * 4, 8, false, (t) => 1 + 0.35 * Math.pow(Math.abs(Math.sin(t * n * Math.PI)), 6)));
  bag.rib.push(tube(stations.map(({ p, o }) => p.clone().addScaledVector(o, 0.06).add(new THREE.Vector3(0, 0.05, 0))), 0.07, n * 2, 6));
  // a skirt of overlapping iridescent scale plates along the foot
  for (let i = 0; i < n; i++) {
    const { p, o } = stations[i], t = tan[i], col = plateColor(R, 0.1 + (i / n) * 1.5 % 0.8);
    const lean = 0.0 + (i % 2) * 0.012;
    const plate = gridGeometry(4, 5, (u, v) => {
      const w = v < 0.4 ? 1 : Math.pow(Math.max(0, 1 - Math.pow((v - 0.4) / 0.6, 2.2)), 0.6);
      // upright scale: broad foot on the curb, rounded tip rising toward the rail, leaning out a touch
      return p.clone().addScaledVector(t, (u - 0.5) * 0.58 * w).add(new THREE.Vector3(0, 0.03 + v * (0.62 + (i % 2) * 0.08), 0))
        .addScaledVector(o, 0.05 + lean + v * v * 0.1 + Math.sin(v * Math.PI) * 0.03 - Math.pow(Math.abs(u - 0.5) * 2, 2) * 0.035);
    });
    tint(plate, col); bag.plate.push(plate);
  }
  // bowed ribs, like a ribcage, from the plates up to the rail
  for (let i = 0; i < n; i++) {
    const { p, o } = stations[i];
    bag.rib.push(tube([p.clone().add(new THREE.Vector3(0, 0.5, 0)).addScaledVector(o, 0.05), p.clone().add(new THREE.Vector3(0, 0.5 + (railY(i) - 0.5) * 0.5, 0)).addScaledVector(o, 0.16), top[i]], 0.03, 6, 5, false, (t) => 1.35 - t * 0.55));
  }
  for (let i = 0; i < n; i += postEvery) {
    const { p, o } = stations[Math.min(i, n - 1)], pts = [];
    for (let k = 0; k <= 8; k++) { const f = k / 8; pts.push(p.clone().add(new THREE.Vector3(0, f * (height + 0.5), 0)).addScaledVector(o, Math.pow(f, 3) * 0.26 - Math.sin(f * Math.PI) * 0.04)); }
    const last = pts[pts.length - 1]; pts.push(last.clone().addScaledVector(o, 0.12).add(new THREE.Vector3(0, -0.06, 0)));
    bag.rib.push(tube(pts, 0.085, 20, 8, false, (t) => Math.max(0.12, (1.25 - t) * (1 + 0.22 * Math.pow(Math.abs(Math.sin(t * 20)), 6)))));
    const g = new THREE.SphereGeometry(0.06, 10, 8); const e = pts[pts.length - 1]; g.translate(e.x, e.y, e.z);
    (i / postEvery) % 2 ? bag.glowP.push(g) : bag.glowT.push(g);
    const boss = new THREE.SphereGeometry(0.17, 14, 8, 0, TAU, 0, Math.PI / 2); boss.scale(1, 0.8, 1); boss.translate(p.x, p.y + 0.02, p.z);
    tint(boss, plateColor(R, 0.2)); bag.plate.push(boss);
  }
}

// resample a polyline into stations ~step apart; outFn(point) -> outward unit vector
export function stationsAlong(pts, step, outFn) {
  const out = [];
  let acc = 0;
  out.push({ p: pts[0].clone(), o: outFn(pts[0]) });
  for (let i = 1; i < pts.length; i++) {
    let d = pts[i].distanceTo(pts[i - 1]);
    acc += d;
    if (acc >= step) { acc = 0; out.push({ p: pts[i].clone(), o: outFn(pts[i]) }); }
  }
  const last = pts[pts.length - 1];
  if (out[out.length - 1].p.distanceTo(last) > step * 0.4) out.push({ p: last.clone(), o: outFn(last) });
  return out;
}

/* ------------------------------------------------------------------ fluted shell pot (lathe), local space */
export function shellPotGeometry(s = 1) {
  const prof = [[0, 0], [0.15, 0], [0.2, 0.04], [0.25, 0.14], [0.27, 0.26], [0.25, 0.33], [0.27, 0.36], [0.29, 0.37], [0.27, 0.385], [0.22, 0.36], [0, 0.33]].map(([x, y]) => new THREE.Vector2(x * s, y * s));
  const g = new THREE.LatheGeometry(prof, 60);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = p.getY(i) / s, a = Math.atan2(x, z);
    const k = 1 + 0.07 * Math.pow(Math.abs(Math.cos(a * 5)), 0.6) * Math.sin(Math.min(1, y / 0.33) * Math.PI) + (y > 0.34 ? 0.05 * Math.cos(a * 10) : 0);
    p.setX(i, x * k); p.setZ(i, z * k);
  }
  g.computeVertexNormals();
  return g;
}

export { lerp };
