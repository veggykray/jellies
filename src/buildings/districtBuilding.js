// An ordinary district building (dome home, tower or hall), built from the same carapace kit as the
// hero house. It returns plain geometry lists (already in jelly space) for three detail sets:
//   always: the plinth and steps (cheap, drawn at every distance)
//   near:   real doorway and round windows cut through the shell, framed openings, amber glass,
//           overlapping plates with rolled rims and spines, a plated brow over the door, crown horn
//   far:    the old cheap stand-in (no openings, glowing discs for windows)
// plus the door (a separate moving part), the shape data the interior needs, and walking rules.
// src/district.js packs every building's geometry into a handful of shared batched meshes.
import * as THREE from 'three';
import { makeCarapace, buildShell, buildPlates, carapacePlates, openingPath, grownOpening } from './carapace.js';
import { plateColor } from '../materials/chitin.js';
import { planarUV } from '../materials/library.js';
import { floorAt } from '../jellyfish.js';
import { rng, tube, gridGeometry, lerp, clamp, smoothstep } from '../util.js';

const TAU = Math.PI * 2;
export const WALL = 0.22;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Shapes. profile = [radius, height] from crown to base (scaled by the building's size s).
// windows: bands of round windows; th range is measured from the door (0) round the shell.
export const TYPES = {
  dome: {
    profile: [[0, 8.2], [0.3, 7.85], [1.1, 7.2], [2.2, 6.3], [3.2, 5.1], [3.9, 3.7], [4.2, 2.4], [4.2, 1.0], [4.05, 0]], eave: 2.6,
    rows: [{ n: 5, s0: 0, s1: 0.3, lift: 0.12 }, { n: 7, s0: 0.2, s1: 0.5, lift: 0.15, spine: 0.2, spineEvery: 2 }, { n: 9, s0: 0.4, s1: 0.72, lift: 0.17 }, { n: 11, s0: 0.62, s1: 1.08, lift: 0.32, spine: 0.22, spineEvery: 3, rib: 1.25 }],
    door: { w: 0.72, spring: 1.45, top: 2.3 },
    windows: [{ y: 1.62, n: 5, r: 0.36, from: 0.75, to: TAU - 0.75 }],
  },
  tower: {
    profile: [[0, 15], [0.3, 14.4], [1.1, 13.3], [1.9, 11.8], [2.3, 10], [2.45, 7], [2.75, 4], [3.15, 1.2], [3.25, 0]], eave: 8.5,
    rows: [{ n: 4, s0: 0, s1: 0.3, lift: 0.1 }, { n: 6, s0: 0.2, s1: 0.55, lift: 0.12, spine: 0.18, spineEvery: 2 }, { n: 7, s0: 0.45, s1: 0.8, lift: 0.14 }, { n: 8, s0: 0.7, s1: 1.08, lift: 0.25, spine: 0.2, spineEvery: 2, rib: 1.2 }],
    door: { w: 0.66, spring: 1.4, top: 2.2 },
    upper: 4.4, // height of the upper floor (x s)
    windows: [{ y: 1.6, n: 2, r: 0.3, from: 3.6, to: 5.4 }, { up: 1.45, n: 4, r: 0.34, from: 0.5, to: TAU - 0.5 }, { up: 3.4, n: 3, r: 0.2, from: 1.0, to: TAU - 1.0 }],
  },
  hall: {
    profile: [[0, 6.6], [0.6, 6.4], [2.0, 5.9], [3.6, 5.0], [4.8, 3.8], [5.4, 2.6], [5.6, 1.2], [5.55, 0]], eave: 2.6,
    rows: [{ n: 6, s0: 0, s1: 0.3, lift: 0.12 }, { n: 9, s0: 0.2, s1: 0.5, lift: 0.14, spine: 0.2, spineEvery: 3 }, { n: 12, s0: 0.4, s1: 0.74, lift: 0.17 }, { n: 14, s0: 0.64, s1: 1.08, lift: 0.3, spine: 0.22, spineEvery: 2, rib: 1.25 }],
    door: { w: 0.92, spring: 1.6, top: 2.6 },
    windows: [{ y: 1.7, n: 7, r: 0.4, from: 0.8, to: TAU - 0.8 }],
  },
  // the Assembly Hall (jelly 2): a hall kept as the 'hall' type for rooms and walking, but a taller,
  // wider vault with five rows of plates, a grand door and two bands of high windows (the lower
  // walls are hidden behind the tiered seating inside)
  assembly: {
    profile: [[0, 6.9], [0.5, 6.8], [1.6, 6.45], [2.9, 5.85], [4.0, 5.0], [4.85, 3.95], [5.35, 2.85], [5.6, 1.7], [5.65, 0.6], [5.6, 0]], eave: 2.95,
    rows: [{ n: 7, s0: 0, s1: 0.22, lift: 0.1 }, { n: 12, s0: 0.15, s1: 0.4, lift: 0.12, spine: 0.16, spineEvery: 2 }, { n: 18, s0: 0.32, s1: 0.6, lift: 0.14 }, { n: 24, s0: 0.52, s1: 0.82, lift: 0.16, spine: 0.16, spineEvery: 3 }, { n: 30, s0: 0.74, s1: 1.06, lift: 0.28, spine: 0.2, spineEvery: 2, rib: 1.2 }],
    door: { w: 1.35, spring: 2.3, top: 3.9 },
    windows: [{ y: 5.0, n: 11, r: 0.85, from: 0.55, to: TAU - 0.55 }],
    nu: 260, nv: 110,
    ribs: 11, // great buttress ribs from the ground up under the plates, between the windows
  },
  // the Spiral Temple (jelly 3, round 7): a tall conch-like spire. Its plate rows twist round as they
  // rise, a great rolled rib spirals up the outside, and inside a wide ramp winds 2.4 turns up the wall to
  // the altar floor (sizes are absolute: s = 1). Windows follow the ramp, a ring of tall ones lights the
  // altar floor.
  temple: {
    profile: [[0, 30], [0.35, 29.2], [1.1, 27.4], [2.0, 25], [2.9, 22], [3.8, 18.5], [4.6, 15], [5.3, 11.5], [5.95, 7.5], [6.45, 4], [6.7, 1.6], [6.75, 0.5], [6.65, 0]], eave: 17.5,
    rows: [{ n: 5, s0: 0, s1: 0.16, lift: 0.1 }, { n: 7, s0: 0.1, s1: 0.3, lift: 0.12, spine: 0.22, spineEvery: 2, phase: 0.18 }, { n: 9, s0: 0.24, s1: 0.45, lift: 0.14, phase: 0.36 },
      { n: 11, s0: 0.39, s1: 0.6, lift: 0.15, spine: 0.24, spineEvery: 3, phase: 0.54 }, { n: 13, s0: 0.54, s1: 0.76, lift: 0.17, phase: 0.72 }, { n: 15, s0: 0.7, s1: 0.9, lift: 0.18, phase: 0.9 }, { n: 17, s0: 0.84, s1: 1.07, lift: 0.3, spine: 0.24, spineEvery: 2, rib: 1.2, phase: 1.08 }],
    door: { w: 1.05, spring: 2.2, top: 3.35 },
    skirt: { y0: 4.6, y1: 0.25, n: 21 }, // a second, low band of plates round the foot (open at the door)
    upper: 14.2,
    spiral: { turns: 2.4, ri: 2.75, a0: 0.8, landings: [0.36, 0.68], landHalf: 0.028 },
    windows: [{ up: 1.7, n: 6, r: 0.5, from: 0.5, to: TAU - 0.5 }], // round the altar floor; the ramp windows are added along the spiral
    nu: 220, nv: 170,
  },
};

/** the temple ramp: height fraction (0..1 of H1) at spiral fraction f (0..1), flat at the landings */
export function spiralLift(S, f) {
  let m = f;
  for (const L of S.landings) m -= clamp(f - (L - S.landHalf), 0, 2 * S.landHalf);
  return clamp(m / (1 - 2 * S.landHalf * S.landings.length), 0, 1);
}

/** spec: { id, type, shape?, fn, th, d, s, seed } in jelly space (shape picks the profile; default = type) */
export function buildDistrictBuilding(spec) {
  const R = rng(spec.seed);
  const T = TYPES[spec.shape || spec.type], s = spec.s;
  const profile = T.profile.map(([r, y]) => [r * s, y * s]);
  const R0 = profile[profile.length - 1][0];
  const cx = Math.sin(spec.th) * spec.d, cz = Math.cos(spec.th) * spec.d;
  // plinth top = ground floor level: above the jelly floor everywhere under the building (the floor
  // rises toward the bell wall, so the back edge sets it), with more steps at the front if needed
  let base = -Infinity;
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; base = Math.max(base, floorAt(Math.hypot(cx + Math.sin(a) * (R0 + 0.6), cz + Math.cos(a) * (R0 + 0.6)))); }
  base += 0.32;
  const yaw = spec.th + Math.PI + (R() - 0.5) * 0.08; // door faces the jelly centre (and the ring street)
  const car = makeCarapace({
    center: new THREE.Vector3(cx, base, cz), profile, yaw,
    lean: [(R() - 0.5) * 0.4 * s, (R() - 0.5) * 0.4 * s],
    asym: ((p) => (a) => 1 + 0.04 * Math.sin(a + p) + 0.025 * Math.cos(2 * a + p))(R() * 6),
  });
  const H = profile[0][1];
  const cyw = Math.cos(yaw), syw = Math.sin(yaw);
  // local (theta from the door, radius) -> jelly space
  const toWorld = (th, r, y = base) => new THREE.Vector3(cx + Math.sin(th + yaw) * r, y, cz + Math.cos(th + yaw) * r);
  const local = (x, z) => { const dx = x - cx, dz = z - cz, lx = dx * cyw - dz * syw, lz = dx * syw + dz * cyw; return { th: Math.atan2(lx, lz), d: Math.hypot(lx, lz) }; };

  /* ---------------- openings: arched door + round windows */
  const door = { type: 'arch', th: 0, base: 0, ...T.door };
  const H1 = T.upper ? T.upper * s : 0;
  const windows = [];
  for (const band of T.windows) {
    const y = band.up !== undefined ? H1 + band.up : band.y;
    for (let k = 0; k < band.n; k++) {
      const f = band.n === 1 ? 0.5 : k / (band.n - 1);
      const th = lerp(band.from, band.to, f) + (R() - 0.5) * 0.12;
      windows.push({ type: 'round', th: wrap(th), y: y + (R() - 0.5) * 0.12, r: band.r * (0.9 + R() * 0.2) });
    }
  }
  if (T.spiral) {
    // small round windows climbing with the ramp (1.7 m above it), away from the door
    const S = T.spiral, sweep = S.turns * TAU, H1s = T.upper * s;
    for (let a = S.a0 + 0.9; a < S.a0 + sweep - 0.4; a += 0.95) {
      const y = spiralLift(S, (a - S.a0) / sweep) * H1s + 1.75, th = wrap(a);
      if (y < 4 || Math.abs(th) * 6 < 1.6 && y < 5) continue;
      windows.push({ type: 'round', th, y, r: 0.34 + (R() - 0.5) * 0.04 });
    }
  }
  const openings = [door, ...windows];

  /* ---------------- plates */
  const tE = car.tAtY(T.eave * s), bias = R();
  const colorFn = (r, i, a) => plateColor(R, bias + (a / TAU) * 0.5 + r * 0.1);
  const lastRow = T.rows.length - 1;
  const rows = T.skirt ? [...T.rows, { n: T.skirt.n, s0: car.tAtY(T.skirt.y0 * s) / tE, s1: car.tAtY(T.skirt.y1 * s) / tE, lift: 0.34, spine: 0.3, spineEvery: 3, rib: 1.3, phase: 0.5, skirt: true }] : T.rows;
  const plates = carapacePlates(car, rows, tE, R, colorFn, { scale: s })
    .filter((pl) => !(pl.row === lastRow && T.eave * s < 4 && Math.abs(wrap(pl.a)) < 0.42)) // keep the door clear
    .filter((pl) => !(T.skirt && pl.row === rows.length - 1 && Math.abs(wrap(pl.a)) < 0.4));
  const near = { body: [], plate: [], rib: [], ribDark: [], glass: [] };
  const far = { body: [], plate: [], rib: [], glowWarm: [] };
  const always = { paving: [], body: [], rib: [] };

  const PN = buildPlates(car.S, plates, { nu: 9, nv: 10, ribRadius: 0.05 * s, ribSegs: 26, ribRadial: 5 });
  near.plate.push(PN.plates); near.rib.push(...PN.ribs); near.ribDark.push(...PN.spines);
  const PF = buildPlates(car.S, plates.map((p) => ({ ...p, spine: 0 })), { nu: 8, nv: 8, ribRadius: 0.05 * s, ribSegs: 10, ribRadial: 3 }); // round 7: lighter rims (halls were 16 k, guide 15 k)
  far.plate.push(PF.plates); far.rib.push(...PF.ribs);

  /* ---------------- stand-in level (round 7): what another jellyfish's town looks like from 100+ m away.
     Plates as simple curved scales (no rims or spines), a coarse shell, a plain plinth disc; ~2 k triangles a
     building, so a whole town's stand-in stays well under the 60 k guide. */
  const stand = { body: [], plate: [], paving: [], glowWarm: [], rib: [] };
  stand.plate.push(buildPlates(car.S, plates.map((p) => ({ ...p, spine: 0, rib: false })), { nu: 3, nv: 3 }).plates);
  stand.body.push(buildShell(car, { nu: T.nu ? 40 : 20, nv: spec.type === 'tower' ? 14 : T.nu ? 14 : 9, t0: Math.max(0.002, tE * 0.6) }));

  /* ---------------- shell */
  near.body.push(buildShell(car, { openings, nu: T.nu ?? (spec.type === 'hall' ? 150 : 128), nv: T.nv ?? (spec.type === 'tower' ? 96 : 56) }));
  far.body.push(buildShell(car, { nu: T.nu ? 64 : 40, nv: spec.type === 'tower' ? 34 : T.nu ? 30 : 22, t0: Math.max(0.002, tE * 0.6) }));

  /* ---------------- framed openings, glass, spokes */
  near.rib.push(tube(openingPath(car, grownOpening(door, 0.07), -WALL / 2, 64), 0.18, 64, 10, false));
  near.rib.push(tube(openingPath(car, grownOpening(door, 0.25), 0.03, 48), 0.06, 48, 6, false));
  for (const op of windows) {
    near.rib.push(tube(openingPath(car, grownOpening(op, 0.06), -WALL / 2, 40), 0.12, 40, 8, true));
    near.rib.push(tube(openingPath(car, grownOpening(op, 0.19), 0.03, 40), 0.045, 40, 6, true));
    near.ribDark.push(...windowSpokes(car, op));
    const t = car.tAtY(op.y), c = car.S(op.th, t, -WALL / 2 - 0.02), n = car.N(op.th, t);
    const g = new THREE.CircleGeometry(op.r + 0.05, 24); g.lookAt(n); g.translate(c.x, c.y, c.z); near.glass.push(g);
    const gf = new THREE.CircleGeometry(op.r * 0.95, 14), cf = car.S(op.th, t, 0.04); gf.lookAt(n); gf.translate(cf.x, cf.y, cf.z); far.glowWarm.push(gf);
    const gs = new THREE.CircleGeometry(op.r * 0.95, 6); gs.lookAt(n); gs.translate(cf.x, cf.y, cf.z); stand.glowWarm.push(gs);
  }
  { // far: a glowing doorway shape
    const t0 = car.tAtY(1.1), dp = car.S(0, t0, 0.05), dn = car.N(0, t0);
    const shape = new THREE.Shape(), w = door.w, h0 = -1.1, sp = door.spring - 1.1, tp = door.top - 1.1;
    shape.moveTo(-w, h0); shape.lineTo(-w, sp); shape.absellipse(0, sp, w, tp - sp, Math.PI, 0, true); shape.lineTo(w, h0);
    const dg = new THREE.ShapeGeometry(shape, 8); dg.lookAt(dn); dg.translate(dp.x, dp.y, dp.z); far.glowWarm.push(dg);
  }

  /* ---------------- crown horn, buttress roots, brow over the door */
  near.ribDark.push(...crown(car, 1.2 * s, 0.1 * s, R));
  far.rib.push(crown(car, 1.2 * s, 0.1 * s, R)[0]);
  stand.rib.push(crownLite(car, 1.2 * s, 0.1 * s));
  if (T.ribs) {
    // a big-span vault: great ribs rise from the plinth, between the windows, and run up under the plates
    for (let k = 0; k <= T.ribs; k++) {
      const th = lerp(0.55, TAU - 0.55, (k - 0.5) / (T.ribs - 1));
      if (k === 0 || k === T.ribs) continue;
      const pts = []; for (let i = 0; i <= 24; i++) pts.push(car.S(th, lerp(0.995, tE * 0.85, i / 24), 0.1 + 0.12 * Math.sin((i / 24) * Math.PI)));
      const g = tube(pts, 0.26 * s / 2.45 * 1.6, 48, 9, false, (t) => 1.25 - t * 0.55);
      near.rib.push(g); far.rib.push(tube(pts, 0.26 * s / 2.45 * 1.6, 16, 6, false, (t) => 1.25 - t * 0.55));
      near.body.push(buttress(car, th, 1.6));
    }
    for (const th of [-0.42, 0.42]) near.body.push(buttress(car, th, 1.4));
  } else for (const th of [0.75, -0.8, 2.0, -2.1, 3.1]) near.body.push(buttress(car, th + (R() - 0.5) * 0.3, 0.75 + s * 0.2));
  if (T.spiral) {
    // two great ribs twisting round the outside (half a turn apart), from the plinth to under the crown
    // plates, with little horn spines along them: the spire reads as a twisted conch
    const turns = 1.6, yTop = T.eave * s + 0.6;
    for (const ph of [1.4, 1.4 + Math.PI]) {
      const pts = [], ptsF = [], spines = [];
      for (let i = 0; i <= 260; i++) {
        const f = i / 260, y = lerp(0.5, yTop, f), a = ph + f * turns * TAU;
        const p = car.S(a, car.tAtY(y), 0.2 + 0.05 * Math.sin(f * 40) + 0.25 * smoothstep(0.9, 1, f)); pts.push(p); if (i % 5 === 0) ptsF.push(p);
        if (i % 13 === 6 && f > 0.06 && f < 0.94) { const n = car.N(a, car.tAtY(y)), up = n.clone().lerp(new THREE.Vector3(0, 1, 0), 0.45).normalize(); spines.push(tube([p, p.clone().addScaledVector(up, 0.32), p.clone().addScaledVector(up, 0.62).addScaledVector(n, 0.12)], 0.09, 5, 5, false, (q) => Math.max(0.05, 1 - q))); }
      }
      const w = ph > 2 ? 0.22 : 0.3;
      near.rib.push(tube(pts, w, 520, 10, false, (t) => 1.25 - t * 0.5)); near.ribDark.push(...spines);
      far.rib.push(tube(ptsF, w, 120, 5, false, (t) => 1.25 - t * 0.5));
      stand.rib.push(tube(ptsF, w, 52, 3, false, (t) => 1.25 - t * 0.5));
    }
  }
  const brow = doorBrow(car, door, R);
  near.body.push(...brow.body); near.plate.push(brow.plates); near.rib.push(...brow.ribs);

  /* ---------------- plinth with a rounded lip, a curb and fan steps down to the floor */
  const plinth = buildPlinth({ car, local, toWorld, base, yaw, cx, cz, R0, s });
  always.paving.push(...plinth.paving); always.body.push(...plinth.body); always.rib.push(...plinth.rib);
  stand.paving.push(plinth.lite);

  /* ---------------- the door leaf (moves) */
  const doorParts = buildDoorParts(car, door, base);

  /* ---------------- tower: spiral stair up the wall to an upper floor */
  let tower = null;
  if (T.spiral) {
    // a ramp winding several turns up the wall (the temple): ri inner edge, roAt(y) outer edge
    const S = T.spiral, sweep = S.turns * TAU;
    const roAt = (y) => car.radiusAt(0, y + 0.4) - WALL - 0.08;
    const rU = car.radiusAt(0, H1 + 0.2) - WALL - 0.03;
    tower = { spiral: S, H1, n: 0, a0: S.a0, sweep, ri: S.ri, roAt, roN: roAt(0), rU, holeF: 1, turns: Math.ceil(S.turns),
      hAt: (f) => spiralLift(S, f) * H1,
      // at angle th: the highest ramp height there (for the hole in the altar floor)
      topAt: (th) => { const t0 = (((th - S.a0) % TAU) + TAU) % TAU; let k = Math.floor((sweep - t0) / TAU); return spiralLift(S, (t0 + k * TAU) / sweep) * H1; } };
  } else if (spec.type === 'tower') {
    const n = Math.ceil(H1 / 0.19), a0 = 0.62, sweep = 5.25;
    const rAt = (y) => car.radiusAt(0, y); // radius ignoring asymmetry, for layout
    const roN = Math.min(...[0.5, 0.25, 0.75].map((f) => rAt(f * H1 + 0.6))) - WALL - 0.08;
    const ri = roN - 0.95;
    const rU = rAt(H1 + 0.2) - WALL - 0.03;
    const holeF = clamp((H1 - 2.15) / H1, 0.3, 0.85);
    tower = { H1, n, a0, sweep, ri, roN, rU, holeF };
  }

  /* ---------------- walking: plinth, steps, (tower) stairs and upper floor; walls with a door gap */
  const frac = (th) => tower ? (((th - tower.a0) % TAU) + TAU) % TAU / tower.sweep : 0;
  const surfaces = [plinth.surface];
  if (tower?.spiral) {
    const tw = tower;
    // one walking surface per turn of the ramp (a point can be on several turns, one above the other)
    for (let k = 0; k < tw.turns; k++) surfaces.push((x, z) => {
      const L = local(x, z), t0 = (((L.th - tw.a0) % TAU) + TAU) % TAU, f = (t0 + k * TAU) / tw.sweep;
      if (f > 1 || L.d < tw.ri - 0.05) return null;
      const h = tw.hAt(f);
      if (L.d > tw.roAt(h) + 0.3) return null;
      return base + h;
    });
    surfaces.push((x, z) => { // the altar floor, open where the ramp comes up through it
      const L = local(x, z);
      if (L.d > tw.rU - 0.1) return null;
      if (L.d > tw.ri - 0.18 && tw.topAt(L.th) > tw.H1 - 2.2 && tw.topAt(L.th) < tw.H1 - 0.05) return null;
      return base + tw.H1;
    });
  } else if (tower) {
    const tw = tower;
    surfaces.push((x, z) => { // the stair band
      const L = local(x, z), f = frac(L.th);
      if (f > 1 || L.d < tw.ri - 0.05 || L.d > tw.roN + 0.3) return null;
      return base + f * tw.H1;
    });
    surfaces.push((x, z) => { // the upper floor, open above the top of the stairs
      const L = local(x, z);
      if (L.d > tw.rU - 0.1) return null;
      const f = frac(L.th);
      if (f <= 1 && f > tw.holeF && L.d > tw.ri - 0.18) return null;
      return base + tw.H1;
    });
  }
  const doorState = { open: 0 };
  const blocked = (x, z, g) => {
    const yRel = g - base + 0.45; // hip height (tower walls lean in, so head height would pinch the top of the stairs)
    if (yRel < -0.6 || yRel > H - 0.3) return false;
    const L = local(x, z), Rw = car.radiusAt(L.th, clamp(yRel, 0.05, H - 0.4)), m = 0.24;
    if (L.d > Rw + m || L.d < Rw - WALL - m) return false;
    if (g < base + 0.4 && doorState.open > 0.7 && Math.abs(wrap(L.th - door.th)) * Rw < door.w - m * 0.8) return false;
    return true;
  };

  const doorPoint = toWorld(0, car.radiusAt(0, 1) + 0.3, base);
  return {
    spec, car, base, H, R0, yaw, center: new THREE.Vector3(cx, base, cz), door, windows, openings, tE, plates,
    tower, local, toWorld, frac, near, far, always, stand, doorParts, doorState, doorPoint,
    stepFoot: plinth.stepFoot,
    nav: { surfaces, blocked },
  };
}

/* ======================================================================= pieces */

function windowSpokes(car, op) {
  const t = car.tAtY(op.y), c = car.S(op.th, t, -WALL / 2), n = car.N(op.th, t);
  const out = [], R0 = car.radiusAt(op.th, op.y);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + 0.3, pts = [];
    for (let i = 0; i <= 4; i++) {
      const r = (i / 4) * (op.r + 0.04), s = Math.cos(a) * r, y = op.y + Math.sin(a) * r;
      pts.push(car.S(op.th + s / R0, car.tAtY(y), -WALL / 2 + 0.03 * Math.sin((i / 4) * Math.PI)));
    }
    out.push(tube(pts, 0.02, 8, 4, false, (q) => 1.2 - q * 0.5));
  }
  const boss = new THREE.SphereGeometry(0.06, 10, 6); boss.translate(c.x + n.x * 0.04, c.y + n.y * 0.04, c.z + n.z * 0.04);
  out.push(boss);
  return out;
}

function crown(car, len, rad, R) {
  const top = car.S(0, 0.0, 0), out = [], pts = [];
  for (let i = 0; i <= 8; i++) {
    const f = i / 8;
    pts.push(new THREE.Vector3(top.x + Math.sin(f * 4) * 0.08 * len + f * f * 0.25 * len, top.y - 0.15 + f * len, top.z + Math.cos(f * 4) * 0.06 * len - f * f * 0.12 * len));
  }
  out.push(tube(pts, rad * 1.6, 24, 7, false, (t) => Math.max(0.04, (1 - t) ** 0.8)));
  for (let k = 0; k < 6; k++) {
    const th = (k / 6) * TAU + R() * 0.3, t = 0.05 + R() * 0.02;
    const p = car.S(th, t, 0.08), n = car.N(th, t), up = new THREE.Vector3(0, 1, 0).lerp(n, 0.6).normalize();
    const L = len * 0.28 * (0.7 + R() * 0.5);
    out.push(tube([p, p.clone().addScaledVector(up, L * 0.5).addScaledVector(n, L * 0.1), p.clone().addScaledVector(up, L)], rad * 0.75, 6, 4, false, (q) => Math.max(0.05, 1 - q)));
  }
  return out;
}

// the crown horn as one thin cone-ish tube, for the stand-in
function crownLite(car, len, rad) {
  const top = car.S(0, 0.0, 0), pts = [];
  for (let i = 0; i <= 3; i++) { const f = i / 3; pts.push(new THREE.Vector3(top.x + f * f * 0.25 * len, top.y - 0.15 + f * len, top.z - f * f * 0.12 * len)); }
  return tube(pts, rad * 1.6, 4, 4, false, (t) => Math.max(0.04, 1 - t));
}

function buttress(car, th, s) {
  const pts = [];
  for (let i = 0; i <= 6; i++) {
    const f = i / 6, y = lerp(1.5 * s, 0.0, f), off = lerp(0.0, 0.5 * s, f * f) + 0.05, tw = Math.sin(f * 3 + th) * 0.05;
    pts.push(car.S(th + tw / car.radiusAt(th, y), car.tAtY(Math.max(0.02, y)), off));
  }
  pts[pts.length - 1].y = car.center.y - 0.05;
  return tube(pts, 0.15 * s, 18, 7, false, (t) => 0.55 + t * 0.9);
}

// a plated brow over the door: scale plates fanning out from the arch, a rolled lip, a soffit
function doorBrow(car, door, R) {
  const arch = openingPath(car, grownOpening(door, 0.3), 0.04, 48);
  const curve = new THREE.CatmullRomCurve3(arch);
  const t = car.tAtY(1.2), nOut = car.N(door.th, t).setY(0).normalize();
  const ctr = car.S(door.th, car.tAtY(door.spring), 0.04);
  const D = 0.7;
  const _t = new THREE.Vector3();
  const S = (a, b, off = 0, out = new THREE.Vector3()) => {
    const P = curve.getPointAt(clamp(a, 0, 1));
    const rad = P.clone().sub(ctr); rad.addScaledVector(nOut, -rad.dot(nOut)); rad.normalize();
    return out.copy(P).addScaledVector(nOut, b * D).addScaledVector(rad, 0.05 + b * 0.1 - b * b * 0.12 + off);
  };
  const a0 = 0.2, a1 = 0.8, n = 7, pls = [];
  for (let i = 0; i < n; i++) {
    const a = lerp(a0, a1, (i + 0.5) / n);
    pls.push({ a, da: ((a1 - a0) / n) * 1.35, b0: 0.0, b1: 1.0, lift: 0.07, curl: 0.03, base: 0.02 + (i % 2) * 0.012, color: plateColor(R, 0.2 + i * 0.06), spine: 0, ribScale: 0.8 });
  }
  const P = buildPlates(S, pls, { nu: 6, nv: 6, ribRadius: 0.035, ribSegs: 18, ribRadial: 4 });
  const lip = []; for (let i = 0; i <= 30; i++) lip.push(S(lerp(a0 - 0.04, a1 + 0.04, i / 30), 1.02, 0.02));
  P.ribs.push(tube(lip, 0.06, 48, 6));
  const soffitA = gridGeometry(30, 5, (u, v) => S(lerp(a0 - 0.03, a1 + 0.03, u), v, -0.02));
  const soffitB = gridGeometry(30, 5, (u, v) => S(lerp(a0 - 0.03, a1 + 0.03, u), v, -0.02), { flip: true });
  return { plates: P.plates, ribs: P.ribs, body: [soffitA, soffitB] };
}

function buildPlinth({ car, local, toWorld, base, yaw, cx, cz, R0, s }) {
  const N = 72, Rp = (th) => car.radiusAt(th, 0.05) + 0.85;
  const outline = []; for (let i = 0; i < N; i++) { const th = (i / N) * TAU; outline.push(toWorld(th, Rp(th))); }
  const top = new THREE.ShapeGeometry(new THREE.Shape(outline.map((p) => new THREE.Vector2(p.x, -p.z))), 1);
  top.rotateX(-Math.PI / 2); top.translate(0, base, 0); planarUV(top, 2.6);
  const side = gridGeometry(N, 6, (u, v) => {
    const th = u * TAU, rr = Rp(th), rad = 0.12;
    let r, y;
    if (v < 0.5) { const a = v * Math.PI; r = rr - rad + Math.sin(a) * rad; y = base - rad + Math.cos(a) * rad; }
    else { const p = toWorld(th, rr); r = rr + (v - 0.5) * 0.3; y = lerp(base - rad, floorAt(Math.hypot(p.x, p.z)) - 0.35, (v - 0.5) * 2); }
    return toWorld(th, r, y);
  }, { closeU: true, uvScale: [24, 1] });
  // fan steps in front of the door, down to the floor
  const stepC = toWorld(0, Rp(0) - 0.55);
  const floorF = floorAt(Math.hypot(stepC.x, stepC.z) - 1.2);
  const drop = Math.max(0.2, base - floorF), n = clamp(Math.ceil(drop / 0.24), 1, 7);
  const steps = [], stepR = [], stepH = [];
  for (let k = 1; k <= n; k++) {
    const yTop = base - (k * drop) / (n + 1), r = 1.25 + k * 0.42;
    const g = new THREE.CylinderGeometry(r, r + 0.03, yTop - (floorF - 0.25), 40, 1, false, yaw - Math.PI / 2, Math.PI);
    g.translate(stepC.x, (yTop + floorF - 0.25) / 2, stepC.z); planarUV(g, 2.6);
    steps.push(g); stepR.push(r); stepH.push(yTop);
  }
  // curb along the top edge, open at the steps
  const curb = [];
  for (let i = 0; i <= N; i++) { const th = (i / N) * TAU; if (Math.abs(wrap(th)) < 0.42) continue; curb.push(toWorld(th, Rp(th) - 0.1, base + 0.02)); }
  const dir = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
  const surface = (x, z) => {
    const L = local(x, z);
    if (L.d < Rp(L.th) - 0.05) return base;
    const rx = x - stepC.x, rz = z - stepC.z;
    if (rx * dir.x + rz * dir.z > 0) { const d = Math.hypot(rx, rz); for (let k = 0; k < n; k++) if (d < stepR[k]) return stepH[k]; }
    return null;
  };
  const stepFoot = stepC.clone().addScaledVector(dir, stepR[n - 1] + 0.3).setY(floorF);
  // stand-in plinth: a coarse disc with a short skirt (seen from another jellyfish)
  const NL = 16, lite = gridGeometry(NL, 2, (u, v) => { const th = u * TAU, rr = Rp(th); return v < 0.5 ? toWorld(th, rr * v * 2, base) : toWorld(th, rr, lerp(base, base - 0.8, (v - 0.5) * 2)); }, { closeU: true, flip: true });
  return { paving: [top, ...steps], body: [side], rib: [tube(curb, 0.08, curb.length * 2, 6)], surface, stepFoot, lite };
}

// the door leaf: an arch-shaped shell leaf with ribs, a glowing porthole boss and a knob,
// in hinge space (hinge at x = 0, leaf toward +x, outside face toward +z)
function buildDoorParts(car, op, base) {
  const t = car.tAtY(1.2), c = car.S(op.th, t, -WALL / 2);
  const w = op.w - 0.03, sp = op.spring, top = op.top - 0.03;
  const shape = new THREE.Shape();
  shape.moveTo(-w, 0); shape.lineTo(-w, sp); shape.absellipse(0, sp, w, top - sp, Math.PI, 0, true); shape.lineTo(w, 0); shape.lineTo(-w, 0);
  const leaf = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 1, curveSegments: 14 });
  leaf.translate(w, 0, -0.035);
  const trim = [];
  for (const x of [-0.42, 0, 0.42]) {
    const h = x === 0 ? top - 0.15 : sp + Math.sqrt(Math.max(0, 1 - (x / w) ** 2)) * (top - sp) - 0.2;
    trim.push(tube([new THREE.Vector3(x + w, 0.12, 0.06), new THREE.Vector3(x + w, h * 0.5, 0.08), new THREE.Vector3(x + w, h, 0.06)], 0.028, 10, 5));
  }
  const ring = new THREE.TorusGeometry(0.17, 0.035, 6, 20); ring.translate(w, sp + 0.15, 0.06); trim.push(ring);
  const knob = new THREE.SphereGeometry(0.055, 10, 6); knob.translate(2 * w - 0.13, 1.0, 0.09); trim.push(knob);
  const port = new THREE.CircleGeometry(0.15, 16); port.translate(w, sp + 0.15, 0.075);
  const dir = car.N(op.th, t); dir.y = 0; dir.normalize();
  const left = new THREE.Vector3(-dir.z, 0, dir.x);
  const pos = new THREE.Vector3(c.x + left.x * w, base, c.z + left.z * w);
  return { leaf, trim, port, pos, baseYaw: Math.atan2(dir.x, dir.z) };
}
