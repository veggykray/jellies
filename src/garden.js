// The Hatchery Garden's Growing Court (jelly 6, round 10), laid out round the middle of the plaza:
//
//   The mother tree: a tall frond tree of braided ribbed tendrils on a mossy mound, its fronds drooping and
//     swaying, with a little flock of skyray hatchlings circling over it.
//   Two rings of glowing grow-beds: curved shell troughs of dark loam planted in rows of sprouts. A third of
//     them carry a softly glowing bulb (the shared "subtle" glow level). Paths cut through the rings to the
//     two tunnel doors, the Nursery Dome and the far side.
//   Spore pods: puffballs on stalks between the bed rings, each with a few motes drifting slowly round it.
//   Frond trees: five smaller frond trees round the outer walk.
//   The terrace: a low raised wall of shell plates with a planter on top, round the edge of the court, open
//     opposite every building and door.
//   Roost perches: horn perches near the Nursery with hatchlings perched on them; a second flock circles over
//     the Nursery Dome itself.
//
// Everything static is merged per shared material. Everything that moves (fronds, hatchlings) is ONE mesh in
// the garden's swaying leaf material or the shared playShell (the playground's vertex motion), the motes ONE
// mesh in one glowing drifting material. The sprouts and bulbs are two instanced meshes. Nothing that moves
// casts a shadow.
import * as THREE from 'three';
import { materials, glowMaterial } from './materials/library.js';
import { plateColor } from './materials/chitin.js';
import { floorAt } from './jellyfish.js';
import { rng, merge, tube, gridGeometry, lerp, tint } from './util.js';
import { caster } from './optimize.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { playMaterials, motion, motionPatch } from './playground.js';

const TAU = Math.PI * 2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const pol = (th, r, y = 0) => V(Math.sin(th) * r, y, Math.cos(th) * r);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const C = (r, g, b) => new THREE.Color(r, g, b);

/* ------------------------------------------------------------------ the court's numbers */
export const GARDEN = {
  moundR: 3.2,
  beds: [[6.0, 8.2], [10.4, 12.8]],   // the two grow-bed rings (inner, outer radius)
  terrace: [15.3, 16.4],              // the low planter wall round the court
  pathHalf: 1.35,                      // half-width of the paths through the bed rings (m)
  podR: 9.3,                           // the spore pods stand on the walk between the bed rings
  treeR: 14.1,                         // the smaller frond trees and the perches stand on the outer walk
};
const G = GARDEN;

/* ------------------------------------------------------------------ shared materials (made once) */
let GM = null;
export function gardenMaterials() {
  if (GM) return GM;
  // foliage: vertex-coloured greens, swaying in the playground's vertex motion (static parts just don't move)
  const leaf = new THREE.MeshStandardMaterial({ name: 'gardenLeaf', vertexColors: true, roughness: 0.55, metalness: 0.0, side: THREE.DoubleSide, envMapIntensity: 0.7 });
  leaf.onBeforeCompile = (sh) => motionPatch(sh);
  leaf.customProgramCacheKey = () => 'gardenLeaf';
  // the sprouts in the beds (instanced, still)
  const sprout = new THREE.MeshStandardMaterial({ name: 'gardenSprout', color: C(0.1, 0.26, 0.06), roughness: 0.6, side: THREE.DoubleSide, envMapIntensity: 0.6 });
  // dark loam in the beds and planters
  const soil = new THREE.MeshStandardMaterial({ name: 'gardenSoil', vertexColors: true, roughness: 1.0, envMapIntensity: 0.3 });
  // the glowing bulbs (instanced) and the drifting motes: the shared "subtle" level, lime
  const bulb = glowMaterial('gardenBulb', C(0.62, 1.0, 0.32), 'subtle');
  const mote = glowMaterial('gardenMote', C(0.75, 1.0, 0.45), 'subtle');
  const prev = mote.onBeforeCompile, key = mote.customProgramCacheKey();
  mote.onBeforeCompile = (sh, r) => { prev.call(mote, sh, r); motionPatch(sh); };
  mote.customProgramCacheKey = () => key + '|motion';
  return GM = { leaf, sprout, soil, bulb, mote };
}

/** one sprout: a short stem and three leaves (about 30 triangles), base at the origin */
export function sproutGeometry() {
  const parts = [new THREE.ConeGeometry(0.018, 0.22, 4, 1).translate(0, 0.11, 0)];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU;
    const lf = gridGeometry(2, 3, (u, v) => { const w = Math.sin(v * Math.PI) * 0.055 * (u - 0.5) * 2; return V(w, 0.08 + v * 0.1, 0.02 + v * 0.16 - v * v * 0.06); });
    lf.rotateY(a); parts.push(lf);
  }
  return merge(parts);
}

/** a skyray hatchling: a flat diamond of wing with a whip of tail, nose along +z (~70 triangles) */
export function hatchlingGeometry(col) {
  const wing = new THREE.SphereGeometry(1, 10, 4); wing.scale(0.26, 0.035, 0.15);
  const head = new THREE.SphereGeometry(0.05, 6, 4).scale(1, 0.8, 1.3).translate(0, 0.01, 0.13);
  const tail = new THREE.ConeGeometry(0.018, 0.34, 4, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.3);
  const g = merge([wing, head, tail]); tint(g, col); return g;
}

/**
 * Build the Growing Court (jelly space, centred on the jellyfish).
 * @param o.entry     angle of the first tunnel door (a path runs out to it)
 * @param o.second    angle of the second tunnel door (a path runs out to it too)
 * @param o.more      round 12: angles of any further tunnel doors (the spoke from the Assembly Bell)
 * @param o.nursery   { th, d, s } of the Nursery Dome (a path runs to it; a flock circles over it)
 * @param o.openings  angles of every building (the terrace wall is open opposite each)
 * @returns generator yielding between pieces; returns { group, surfaces: [], blocked(x, z, g), Y0, aves }
 */
export function* buildGardenSteps({ entry = 0, second = Math.PI, more = [], nursery = { th: 0, d: 30, s: 1 }, openings = [], seed = 606 } = {}) {
  const M = materials(), P = playMaterials(), GMt = gardenMaterials(), R = rng(seed);
  const group = new THREE.Group(); group.name = 'garden';
  const L = { rib: [], ribDark: [], body: [], bodyFine: [], nacre: [], nacreLight: [], lacquerBronze: [], plate: [], podSkin: [], soil: [] };
  const leaves = [], flyers = [], motes = [];
  const sprouts = [], bulbs = []; // instance matrices
  const blockers = []; // { x, z, r, y }
  const Y0 = floorAt(0) + 0.04;
  const fy = (x, z) => floorAt(Math.hypot(x, z)) + 0.04;
  const block = (p, r) => blockers.push({ x: p.x, z: p.z, r, y: fy(p.x, p.z) });
  // round 10: an arc-shaped obstacle (a bed, a terrace run) as two rows of small circles pulled in from the ends, so the
  // collision hugs the corners instead of one row of big circles bulging ~1.3 m out into the paths between beds
  const blockArc = (a0, a1, r0, r1, pad) => {
    const hw = (r1 - r0) / 2, rr = hw / 2 + pad + 0.05, rm = (r0 + r1) / 2;
    for (const rowR of [rm - hw / 2, rm + hw / 2]) {
      const ins = Math.max(0, rr - pad) / rowR, b0 = a0 + ins, b1 = a1 - ins;
      if (b1 <= b0) { block(pol((a0 + a1) / 2, rowR), rr); continue; }
      const k = Math.ceil((b1 - b0) * rowR / (rr * 0.9));
      for (let i = 0; i <= k; i++) block(pol(lerp(b0, b1, i / k), rowR), rr);
    }
  };
  const still = (g, color = null) => leaves.push(motion(g, { color }));
  const LOAM = C(0.13, 0.09, 0.06);
  const soil = (g, c = LOAM) => L.soil.push(tint(g, c.clone().multiplyScalar(0.9 + R() * 0.2)));
  // the paths through the bed rings: to both doors, to the Nursery and straight across from it
  // (round 12: plus the spoke door; the path straight across from the Nursery is dropped if a door path runs nearly there)
  const doorsAll = [entry, second, ...more], across = nursery.th + Math.PI;
  const aves = [...doorsAll, nursery.th, ...(doorsAll.some((a) => Math.abs(wrap(a - across)) < 0.3) ? [] : [across])];
  const onPath = (th, r, extra = 0) => aves.some((a) => Math.abs(wrap(th - a)) * r < G.pathHalf + extra);
  // free arcs of a ring at radius r between the paths: [[a0, a1], ...] (angles increasing)
  const freeArcs = (r, extra = 0) => {
    const cuts = aves.map((a) => ((a % TAU) + TAU) % TAU).sort((a, b) => a - b), out = [], half = (G.pathHalf + extra) / r;
    cuts.forEach((c, i) => { const n = i + 1 < cuts.length ? cuts[i + 1] : cuts[0] + TAU; if (n - half - (c + half) > 0.15) out.push([c + half, n - half]); });
    return out;
  };

  /* ================================================================ the mound and the mother tree */
  {
    const mound = new THREE.LatheGeometry([[0, 0.62], [1.2, 0.58], [2.2, 0.42], [2.9, 0.18], [G.moundR, 0.02], [G.moundR + 0.05, -0.05]].reverse().map(([r, y]) => new THREE.Vector2(r, Y0 + y)), 40);
    soil(mound, C(0.05, 0.09, 0.03));
    // a kerb of nacre stones round it
    for (let i = 0; i < 30; i++) { const a = (i / 30) * TAU, p = pol(a, G.moundR + 0.05, Y0); const st = new THREE.SphereGeometry(0.2 + R() * 0.08, 8, 5); st.scale(1.25, 0.5, 1); st.rotateY(a); st.translate(p.x, p.y + 0.05, p.z); L[i % 3 ? 'bodyFine' : 'nacre'].push(st); }
    block(V(0, 0, 0), G.moundR + 0.25);
    frondTree(V(0, Y0 + 0.5, 0), 10.5, 14, 1.0);
  }
  yield;

  /* ================================================================ a frond tree: braided trunk, drooping swaying fronds */
  function frondTree(base, H, nF, sc) {
    const top = base.clone().setY(base.y + H);
    // three ribbed tendrils braiding up the trunk, flaring at the foot
    for (let k = 0; k < 3; k++) {
      const pts = [];
      for (let i = 0; i <= 14; i++) { const f = i / 14, a = k * TAU / 3 + f * 3.2, rr = (0.55 - 0.38 * Math.sqrt(f)) * sc * (1 + (1 - f) ** 6 * 1.6); pts.push(V(base.x + Math.sin(a) * rr, base.y - 0.2 + f * H, base.z + Math.cos(a) * rr)); }
      const g = tube(pts, 0.17 * sc, 34, 6, false, (t) => 1.25 - 0.55 * t); still(g, C(0.05, 0.075, 0.025));
    }
    // a crown boss of lime pods where the fronds spring from
    { const b = new THREE.SphereGeometry(0.42 * sc, 12, 8); b.scale(1, 0.7, 1); b.translate(top.x, top.y, top.z); still(b, C(0.16, 0.24, 0.05)); }
    for (let i = 0; i < nF; i++) {
      const a = (i / nF) * TAU + R() * 0.3, len = (3.4 + R() * 1.4) * sc * (H / 10), up = 0.5 + R() * 0.5;
      const d = pol(a, 1), pts = [];
      for (let j = 0; j <= 8; j++) { const f = j / 8; pts.push(top.clone().addScaledVector(d, f * len).setY(top.y + Math.sin(f * Math.PI * 0.8) * up * len * 0.35 - f * f * len * 0.55)); }
      const parts = [tube(pts, 0.06 * sc, 12, 4, false, (t) => Math.max(0.15, 1 - t))];
      // leaflets along both sides of the frond, longest in the middle
      const side = V(Math.cos(a), 0, -Math.sin(a));
      for (let j = 1; j < 14; j++) {
        const f = j / 14, p = new THREE.CatmullRomCurve3(pts).getPoint(f), ll = Math.sin(f * Math.PI) * 0.75 * sc + 0.12;
        for (const sgn of [-1, 1]) parts.push(gridGeometry(1, 2, (u, v) => p.clone().addScaledVector(side, sgn * v * ll).add(V(0, -v * v * 0.28 * ll + (u - 0.5) * 0.09 * sc, 0)).addScaledVector(d, v * 0.12 + (u - 0.5) * 0.06)));
      }
      const g = merge(parts), c = C(0.07, 0.2, 0.04).lerp(C(0.2, 0.32, 0.05), R() * 0.7);
      // the whole frond nods about its root, across its own direction
      leaves.push(motion(g, { piv: top.toArray(), ax: side.toArray(), sw: [0.05 + R() * 0.04, 0.55 + R() * 0.35, R() * TAU, 0], color: c }));
    }
  }

  /* ================================================================ the grow-beds */
  const bedArcs = [];
  for (const [r0, r1] of G.beds) for (const [a0, a1] of freeArcs((r0 + r1) / 2, 0.15)) bedArcs.push({ r0, r1, a0, a1 });
  for (const b of bedArcs) {
    const n = Math.max(6, Math.round((b.a1 - b.a0) * (b.r0 + b.r1) / 2 / 0.5));
    // the trough: an outer and an inner shell wall with a rolled lip, rounded ends
    const prof = [[-0.08, 0], [0, 0.42], [0.06, 0.5], [0.16, 0.46], [0.18, 0]]; // across the wall (outward), up
    for (const [r, sgn] of [[b.r1, 1], [b.r0, -1]]) L.body.push(gridGeometry(n, prof.length - 1, (u, v) => { const a = lerp(b.a0, b.a1, u), [dr, y] = prof[Math.round(v * (prof.length - 1))]; return pol(a, r + sgn * dr, Y0 + y); }));
    for (const a of [b.a0, b.a1]) { const c = pol(a, (b.r0 + b.r1) / 2, Y0 + 0.24); const e = new THREE.CylinderGeometry(0.2, 0.22, 0.48, 10).scale(1, 1, 1); const wall = new THREE.BoxGeometry(b.r1 - b.r0 + 0.3, 0.46, 0.2); wall.rotateY(a); wall.translate(c.x, c.y, c.z); L.body.push(wall); e.translate(...pol(a, b.r1 + 0.05, Y0 + 0.24).toArray()); L.bodyFine.push(e); }
    // little plates set into the outer wall's face, every metre or so
    for (let i = 0; i < n; i += 2) { const a = lerp(b.a0, b.a1, (i + 0.5) / n), c0 = pol(a, b.r1 + 0.2, Y0 + 0.24), t = V(Math.cos(a), 0, -Math.sin(a)), o = pol(a, 1);
      const sc = gridGeometry(3, 2, (u, v) => c0.clone().addScaledVector(t, (u - 0.5) * 0.42 * (1 - v * 0.4)).add(V(0, 0.15 - v * 0.3, 0)).addScaledVector(o, 0.015 + v * 0.04 - Math.abs(u - 0.5) * 0.03));
      tint(sc, plateColor(R, 0.25)); L.plate.push(sc); }
    // the loam, a little mounded
    soil(gridGeometry(n, 4, (u, v) => { const a = lerp(b.a0, b.a1, u), r = lerp(b.r0 + 0.02, b.r1 - 0.02, v); return pol(a, r, Y0 + 0.36 + Math.sin(v * Math.PI) * 0.06); }));
    // rows of sprouts; one in three carries a glowing bulb
    for (const f of [0.22, 0.5, 0.78]) {
      const r = lerp(b.r0, b.r1, f), m = Math.floor((b.a1 - b.a0) * r / 0.44);
      for (let i = 0; i < m; i++) {
        const a = lerp(b.a0, b.a1, (i + 0.5) / m) + (R() - 0.5) * 0.012, p = pol(a, r + (R() - 0.5) * 0.08, Y0 + 0.38), s = 0.8 + R() * 0.7;
        sprouts.push(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), R() * TAU), V(s, s * (0.9 + R() * 0.5), s)));
        if (R() < 0.34) bulbs.push(new THREE.Matrix4().compose(p.clone().setY(p.y + 0.24 * s + 0.03), new THREE.Quaternion(), V(1, 1.25, 1).multiplyScalar(0.035 + R() * 0.025)));
      }
    }
    // blockers along the bed
    blockArc(b.a0, b.a1, b.r0, b.r1, 0.25);
  }
  yield;

  /* ================================================================ spore pods with drifting motes */
  {
    const spots = [];
    for (let i = 0; i < 14 && spots.length < 7; i++) { const a = entry + 0.35 + (i / 14) * TAU; if (!onPath(a, G.podR, 0.6)) spots.push([a, G.podR]); }
    for (let i = 0; i < 5; i++) { const a = nursery.th + 0.9 + i * 1.05; if (!onPath(a, 14.6, 0.8) && !openings.some((o) => Math.abs(wrap(a - o)) * 14.6 < 2.2)) spots.push([a, 14.6]); }
    for (const [a, r] of spots) {
      const p = pol(a, r, Y0), h = 1.3 + R() * 0.9, s = 0.75 + R() * 0.4;
      // a slightly bent stalk, a frill, and the puffball (the veined lamp-egg skin, unlit: podSkin)
      const st = [p.clone(), p.clone().add(V(0.08, h * 0.5, 0.04)), p.clone().add(V(0.02, h, -0.02))];
      L.bodyFine.push(tube(st, 0.09 * s, 10, 6, false, (t) => 1.3 - 0.5 * t));
      const top = st[2].clone();
      const frill = new THREE.ConeGeometry(0.42 * s, 0.22, 14, 1, true); frill.rotateX(Math.PI); frill.translate(top.x, top.y + 0.05, top.z); L.plate.push(tint(frill, C(0.25, 0.4, 0.1)));
      const ball = new THREE.SphereGeometry(0.5 * s, 16, 12); ball.scale(1, 0.85, 1); ball.translate(top.x, top.y + 0.42 * s, top.z); L.podSkin.push(ball);
      // little vents round the ball's crown
      for (let k = 0; k < 5; k++) { const va = (k / 5) * TAU, q = top.clone().add(V(Math.sin(va) * 0.3 * s, 0.75 * s, Math.cos(va) * 0.3 * s)); L.ribDark.push(new THREE.TorusGeometry(0.06 * s, 0.018, 4, 10).rotateX(Math.PI / 2).translate(q.x, q.y, q.z)); }
      block(p, 0.5 * s + 0.15);
      // motes drifting slowly round the pod on tilted loops
      for (let k = 0; k < 5; k++) {
        const rr = 0.6 + R() * 0.9, y = top.y + 0.2 + R() * 1.8, q = V(top.x + rr, y, top.z);
        const g = new THREE.SphereGeometry(0.022 + R() * 0.02, 5, 3); g.translate(q.x, q.y, q.z);
        const ax = V((R() - 0.5) * 0.5, 1, (R() - 0.5) * 0.5).normalize();
        motes.push(motion(g, { piv: [top.x, y, top.z], ax: ax.toArray(), sw: [0.25, 0.3 + R() * 0.3, R() * TAU, (R() < 0.5 ? -1 : 1) * (0.12 + R() * 0.15)] }));
      }
    }
  }
  yield;

  /* ================================================================ the smaller frond trees round the outer walk */
  {
    let made = 0;
    for (let i = 0; i < 12 && made < 5; i++) {
      const a = second + 0.55 + (i / 12) * TAU;
      if (onPath(a, G.treeR, 1.2) || openings.some((o) => Math.abs(wrap(a - o)) * G.treeR < 2.6)) continue;
      const p = pol(a, G.treeR, Y0);
      const pit = new THREE.CylinderGeometry(0.85, 0.95, 0.3, 16); pit.translate(p.x, p.y + 0.15, p.z); L.body.push(pit);
      const loam = new THREE.CircleGeometry(0.8, 16).rotateX(-Math.PI / 2).translate(p.x, p.y + 0.31, p.z); soil(loam);
      frondTree(p.clone().setY(p.y + 0.3), 5 + R() * 2, 9, 0.62);
      block(p, 1.0); made++;
    }
  }
  yield;

  /* ================================================================ the terrace: a low planter wall round the court */
  {
    const [rA, rB] = G.terrace, gapsAt = [...openings, ...doorsAll], half = 1.7;
    const cuts = gapsAt.map((a) => ((a % TAU) + TAU) % TAU).sort((a, b) => a - b), rm = (rA + rB) / 2;
    cuts.forEach((c, i) => {
      const nx = i + 1 < cuts.length ? cuts[i + 1] : cuts[0] + TAU, a0 = c + half / rm, a1 = nx - half / rm;
      if (a1 - a0 < 0.12) return;
      const n = Math.max(4, Math.round((a1 - a0) * rm / 0.45));
      // inner and outer faces (bronze-lacquered shell), a rolled cap, rounded ends
      for (const [r, sgn] of [[rA, -1], [rB, 1]]) L.lacquerBronze.push(gridGeometry(n, 1, (u, v) => pol(lerp(a0, a1, u), r, Y0 + v * 0.62), { flip: sgn < 0 }));
      { const cap = []; for (let k = 0; k <= n; k++) cap.push(pol(lerp(a0, a1, k / n), rB + 0.02, Y0 + 0.64)); L.rib.push(tube(cap, 0.08, n * 2, 5)); }
      for (const a of [a0, a1]) { const e = new THREE.CylinderGeometry((rB - rA) / 2 + 0.04, (rB - rA) / 2 + 0.06, 0.66, 12); e.translate(...pol(a, rm, Y0 + 0.33).toArray()); L.lacquerBronze.push(e); }
      // overlapping shell plates on the outer face
      for (let k = 0; k < n; k++) { const a = lerp(a0, a1, (k + 0.5) / n), c0 = pol(a, rB + 0.02, Y0 + 0.36), t = V(Math.cos(a), 0, -Math.sin(a)), o = pol(a, 1);
        const sc = gridGeometry(3, 3, (u, v) => c0.clone().addScaledVector(t, (u - 0.5) * 0.52 * (1 - v * 0.35)).add(V(0, 0.22 - v * 0.42, 0)).addScaledVector(o, 0.02 + v * 0.07 - Math.abs(u - 0.5) * 0.05));
        tint(sc, plateColor(R, 0.2).lerp(C(0.4, 0.62, 0.25), 0.3)); L.plate.push(sc); }
      // the planter on top: loam and a row of sprouts with the odd bulb
      soil(gridGeometry(n, 1, (u, v) => pol(lerp(a0, a1, u), lerp(rA + 0.04, rB - 0.04, v), Y0 + 0.6)));
      const m = Math.floor((a1 - a0) * rm / 0.38);
      for (let k = 0; k < m; k++) { const a = lerp(a0, a1, (k + 0.5) / m), p = pol(a, rm + (R() - 0.5) * 0.3, Y0 + 0.61), s = 1.0 + R() * 0.8;
        sprouts.push(new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), R() * TAU), V(s, s, s)));
        if (R() < 0.2) bulbs.push(new THREE.Matrix4().compose(p.clone().setY(p.y + 0.24 * s + 0.03), new THREE.Quaternion(), V(1, 1.25, 1).multiplyScalar(0.04))); }
      blockArc(a0, a1, rA, rB, 0.3);
    });
  }
  yield;

  /* ================================================================ hatchlings: two flocks circling, and some perched */
  const HC = [C(0.55, 0.95, 0.6), C(0.8, 1.0, 0.55), C(0.45, 0.85, 0.8), C(0.95, 0.95, 0.75)];
  const flock = (cx, cz, n, rMin, rMax, yMin, yMax) => {
    for (let i = 0; i < n; i++) {
      const r = lerp(rMin, rMax, R()), a = R() * TAU, y = lerp(yMin, yMax, R()), sp = (R() < 0.75 ? 1 : -1) * (0.35 + R() * 0.3) * (6 / r);
      const ax = V((R() - 0.5) * 0.25, 1, (R() - 0.5) * 0.25).normalize();
      const p = V(cx + Math.sin(a) * r, y, cz + Math.cos(a) * r), rad = p.clone().sub(V(cx, y, cz)).normalize();
      // nose along the direction of travel (ax x radius, flipped for the ones going the other way), banked inward
      const fwd = ax.clone().cross(rad).multiplyScalar(Math.sign(sp)).normalize();
      const m = new THREE.Matrix4().lookAt(V(0, 0, 0), fwd.clone().negate(), V(0, 1, 0));
      const g = hatchlingGeometry(HC[i % HC.length]); g.applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.sign(sp) * 0.3)); g.applyMatrix4(m); g.scale(1, 1, 1);
      const s = 1.4 + R() * 0.7; g.scale(s, s, s); g.translate(p.x, p.y, p.z); // a ~0.8 m wingspan: readable from the ground
      flyers.push(motion(g, { piv: [cx, y, cz], ax: ax.toArray(), sw: [0, 0, 0, sp] }));
    }
  };
  flock(0, 0, 16, 3.5, 7.5, Y0 + 10.5, Y0 + 13.5);                       // over the mother tree
  { const c = pol(nursery.th, nursery.d); flock(c.x, c.z, 22, 3.0, 6.5, Y0 + 11.5 * (nursery.s || 1), Y0 + 14.5 * (nursery.s || 1)); } // over the Nursery Dome
  // roost perches by the Nursery path: a horn post with a crossbar, two or three hatchlings perched along it
  for (const da of [-0.32, 0.32]) {
    const a = nursery.th + da, p = pol(a, G.treeR + 0.2, Y0), t = V(Math.cos(a), 0, -Math.sin(a));
    L.rib.push(tube([p, p.clone().add(V(0.05, 1.4, 0)), p.clone().add(V(-0.04, 2.6, 0.02))], 0.09, 10, 6, false, (q) => 1.3 - 0.5 * q));
    const top = p.clone().setY(Y0 + 2.6);
    L.rib.push(tube([top.clone().addScaledVector(t, -0.9).setY(top.y + 0.15), top.clone(), top.clone().addScaledVector(t, 0.9).setY(top.y + 0.15)], 0.045, 10, 5));
    for (const sgn of [-1, 1]) L.ribDark.push(tube([top.clone().addScaledVector(t, sgn * 0.9).setY(top.y + 0.15), top.clone().addScaledVector(t, sgn * 1.05).setY(top.y + 0.4)], 0.035, 4, 4, false, (q) => Math.max(0.1, 1 - q)));
    for (let k = 0; k < 3; k++) { const f = (k - 1) * 0.55 + (R() - 0.5) * 0.1, q = top.clone().addScaledVector(t, f).setY(top.y + 0.06 + Math.abs(f) * 0.15);
      const g = hatchlingGeometry(HC[k]); g.applyMatrix4(new THREE.Matrix4().makeRotationX(-0.25)); g.applyMatrix4(new THREE.Matrix4().makeRotationY(a + Math.PI + (R() - 0.5) * 0.8)); g.translate(q.x, q.y + 0.03, q.z); L.plate.push(g); }
    block(p, 0.35);
  }
  yield;

  /* ================================================================ meshes */
  const MAT = { rib: M.rib, ribDark: M.ribDark, body: M.body, bodyFine: M.bodyFine, nacre: M.nacre, nacreLight: M.nacreLight, lacquerBronze: M.lacquerBronze, plate: M.plate, podSkin: M.podSkin, soil: GMt.soil };
  for (const [k, list] of Object.entries(L)) {
    if (!list.length) continue;
    const m = new THREE.Mesh(merge(list, k === 'plate' || k === 'soil'), MAT[k]); m.name = 'garden:' + k; m.receiveShadow = k !== 'podSkin';
    group.add(m);
  }
  // the beds' walls, the terrace and the mound cast (still things); fronds, motes and hatchlings never do
  for (const k of ['body', 'lacquerBronze', 'soil']) { const m = group.getObjectByName('garden:' + k); if (m) caster(m); }
  const lv = new THREE.Mesh(mergeGeometries(leaves, false), GMt.leaf); lv.name = 'garden:leaves'; lv.receiveShadow = true; lv.frustumCulled = false;
  const fl = new THREE.Mesh(mergeGeometries(flyers, false), P.shell); fl.name = 'garden:hatchlings'; fl.frustumCulled = false;
  const mt = new THREE.Mesh(mergeGeometries(motes, false), GMt.mote); mt.name = 'garden:motes'; mt.frustumCulled = false;
  const sp = new THREE.InstancedMesh(sproutGeometry(), GMt.sprout, sprouts.length); sp.name = 'garden:sprouts'; sprouts.forEach((m, i) => sp.setMatrixAt(i, m)); sp.receiveShadow = true; sp.computeBoundingSphere();
  const bl = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 5), GMt.bulb, bulbs.length); bl.name = 'garden:bulbs'; bulbs.forEach((m, i) => bl.setMatrixAt(i, m)); bl.computeBoundingSphere();
  group.add(lv, fl, mt, sp, bl);
  yield;

  // bucket the obstacles on a 2 m grid so a step only checks its own cell
  const CELL = 2, cells = new Map(), ck = (i, j) => i * 4096 + j;
  for (const b of blockers) for (let i = Math.floor((b.x - b.r) / CELL); i <= Math.floor((b.x + b.r) / CELL); i++) for (let j = Math.floor((b.z - b.r) / CELL); j <= Math.floor((b.z + b.r) / CELL); j++) {
    const k = ck(i, j); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(b); }
  const blocked = (x, z, g) => { const c = cells.get(ck(Math.floor(x / CELL), Math.floor(z / CELL))); if (c) for (const b of c) if (Math.abs(g - b.y) < 1.2 && (x - b.x) ** 2 + (z - b.z) ** 2 < b.r * b.r) return true; return false; };
  return { group, surfaces: [], blocked, Y0, aves };
}

/** the court as seen from another jellyfish: the mound and mother tree, the bed rings and the terrace (~2 k triangles) */
export function gardenStandIn() {
  const Y0 = floorAt(0) + 0.04, out = { plate: [], rib: [], body: [] };
  const mound = new THREE.LatheGeometry([[0, 0.6], [2.2, 0.42], [G.moundR, 0]].reverse().map(([r, y]) => new THREE.Vector2(r, Y0 + y)), 12); tint(mound, C(0.05, 0.09, 0.03)); out.body.push(mound);
  out.rib.push(tube([V(0, Y0, 0), V(0, Y0 + 10.5, 0)], 0.45, 3, 5));
  const crown = new THREE.ConeGeometry(4.2, 3.2, 10, 1, true); crown.translate(0, Y0 + 9.4, 0); tint(crown, C(0.12, 0.26, 0.06)); out.plate.push(crown);
  for (const [r0, r1] of G.beds) { const g = new THREE.RingGeometry(r0, r1, 36, 1); g.rotateX(-Math.PI / 2); g.translate(0, Y0 + 0.4, 0); tint(g, C(0.12, 0.24, 0.06)); out.plate.push(g); }
  { const g = new THREE.CylinderGeometry(G.terrace[1], G.terrace[1], 0.62, 40, 1, true); g.translate(0, Y0 + 0.31, 0); tint(g, C(0.55, 0.4, 0.2)); out.plate.push(g); }
  return out;
}

export function buildGarden(opts) { const it = buildGardenSteps(opts); let r; while (!(r = it.next()).done); return r.value; }
