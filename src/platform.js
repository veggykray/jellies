// The street inside the bell: a paved island platform with a curved lip and a root-veined underside,
// rooted down to the jellyfish floor; a ribbed arching bridge with railings to a small round platform
// carrying an open plated shelter with a glowing seed lantern; lamps, crates, urns, glow plants and coral.
import * as THREE from 'three';
import { materials, planarUV } from './materials/library.js';
import { plateColor } from './materials/chitin.js';
import { makeCarapace, buildPlates, carapacePlates } from './buildings/carapace.js';
import { glowPlant } from './buildings/chitinInterior.js';
import { FLOOR_Y, makeTendrils } from './jellyfish.js';
import { newBag, bagMeshes, seedPod, tendrilLamp, balustrade, stationsAlong } from './props.js';
import { rng, merge, tube, gridGeometry, lerp, clamp } from './util.js';
import { caster, bakeStatic, GlowSprites } from './optimize.js';

const TAU = Math.PI * 2;

export const MAIN_R = (th) => 15.5 + 1.0 * Math.sin(3 * th + 1) + 0.5 * Math.sin(5 * th + 2);
const POD_C = new THREE.Vector3(25.5, 0, 11.5);
const POD_R = (th) => 4.7 + 0.2 * Math.sin(3 * th + 0.5);
const BRIDGE_TH = 1.25, BRIDGE_HALF = 1.3;

export function buildPlatform({ gaps = [] } = {}) {
  const M = materials();
  const R = rng(4242);
  const group = new THREE.Group(); group.name = 'platform';
  const blockers = [];

  /* ---------------- island platforms */
  const islandA = island(new THREE.Vector3(0, 0, 0), MAIN_R, 8.5, M, R);
  const islandB = island(POD_C, POD_R, 4.5, M, R);
  group.add(islandA, islandB);
  // roots from the underside down to the jellyfish floor
  const roots = [];
  // dangling roots that curl under the island (it floats; nothing holds it up but the jelly)
  const dangle = (cx, cz, n, rMin, rMax, y0, len, rad) => {
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU + R() * 0.5, r0 = lerp(rMin, rMax, R()), L = len * (0.6 + R() * 0.6), pts = [];
      for (let i = 0; i <= 8; i++) {
        const f = i / 8, r = r0 * (1 - f * 0.4) + Math.sin(f * 4 + k) * 0.6, aa = a + f * 0.8;
        pts.push(new THREE.Vector3(cx + Math.sin(aa) * r, y0 - (r0 / rMax) * 2 - f * L, cz + Math.cos(aa) * r));
      }
      roots.push(tube(pts, rad * (0.7 + R() * 0.6), 20, 8, false, (t) => Math.max(0.05, 1 - t ** 0.8)));
    }
  };
  dangle(0, 0, 14, 2, 9, -3.5, 5, 0.55);
  dangle(POD_C.x, POD_C.z, 6, 0.8, 2.5, -2.5, 3.5, 0.35);
  const rootMesh = caster(new THREE.Mesh(merge(roots), M.body)); rootMesh.receiveShadow = true; rootMesh.name = 'platformRoots';
  group.add(rootMesh);

  /* ---------------- bridge */
  const bag = newBag();
  const bridge = buildBridge(M, bag, R);
  group.add(bridge.group);

  /* ---------------- coral-rib balustrades around both islands, gaps where the bridge lands */
  const bridgeEndA = bridge.at(0.0), bridgeEndB = bridge.at(1.0);
  edgeBalustrade(bag, new THREE.Vector3(0, 0, 0), MAIN_R, [{ th: angleOf(bridgeEndA, new THREE.Vector3()), half: 0.14 }, ...gaps], R);
  edgeBalustrade(bag, POD_C, POD_R, [{ th: angleOf(bridgeEndB, POD_C), half: 0.42 }], R);

  /* ---------------- glowing tendrils trailing under the island edges */
  const tendrilCol = new THREE.Color(1.0, 0.62, 0.82);
  group.add(makeTendrils({ n: 60, center: new THREE.Vector3(0, 0, 0), rMin: 11, rMax: 15.2, y0: -0.8, lenMin: 5, lenMax: 16, radius: 0.07, color: tendrilCol, alpha: 0.5, seed: 91 }));
  group.add(makeTendrils({ n: 22, center: POD_C.clone(), rMin: 2.5, rMax: 4.5, y0: -0.6, lenMin: 3, lenMax: 9, radius: 0.06, color: new THREE.Color(0.6, 1.0, 0.92), alpha: 0.5, seed: 92 }));

  /* ---------------- tendril lamps (curling stalks with anemone bulbs) */
  const lamp = (x, z, rotY, h = 3.0) => { tendrilLamp(bag, x, z, rotY, h, R); blockers.push({ x, z, r: 0.4 }); };
  for (const th of [0.72, -0.55, -1.6, 2.5, -2.6, BRIDGE_TH + 0.22, BRIDGE_TH - 0.22]) {
    const r = MAIN_R(th) - 0.85; lamp(Math.sin(th) * r, Math.cos(th) * r, th + Math.PI, 2.9 + R() * 0.6);
  }
  lamp(POD_C.x + 3.2, POD_C.z - 2.3, -2.2 + Math.PI, 2.6);

  /* ---------------- clutter: sealed seed pods, urns, plants, coral, glow bulbs, bench */
  const pod = (x, z, s, o = {}) => seedPod(bag, new THREE.Vector3(x, o.y ?? 0, z), s, R, { rotY: R() * TAU, ...o });
  pod(6.2, 7.0, 1.25); pod(7.1, 6.5, 1.05, { glow: 'glowP' }); pod(6.9, 7.9, 0.95); pod(5.7, 7.9, 0.7, { glow: 'glowW' });
  pod(7.75, 7.3, 0.8, { tilt: 0.55, y: 0.12 });
  pod(-7.4, 3.2, 1.15, { glow: 'glowP' }); pod(-7.9, 4.1, 0.9); pod(-6.9, 2.6, 0.65, { glow: 'glowW' });
  blockers.push({ x: 6.7, z: 7.2, r: 1.3 }, { x: -7.6, z: 3.6, r: 0.95 });
  // shell urns with stoppers
  const urnProf = [[0, 0], [0.16, 0], [0.22, 0.08], [0.3, 0.3], [0.28, 0.5], [0.16, 0.66], [0.12, 0.72], [0.15, 0.76], [0.0, 0.78]].map(([x, y]) => new THREE.Vector2(x, y));
  const urns = [], stoppers = [];
  for (const [x, z, s] of [[5.3, 8.2, 1.0], [5.0, 7.3, 0.8], [-6.6, 4.5, 0.9], [-8.4, 2.4, 0.75]]) {
    const u = new THREE.LatheGeometry(urnProf, 24); u.scale(s, s, s); u.translate(x, 0, z); urns.push(u); blockers.push({ x, z, r: 0.45 * s });
    const st = new THREE.SphereGeometry(0.1 * s, 10, 8); st.translate(x, 0.8 * s, z); stoppers.push(st);
    const ring = new THREE.TorusGeometry(0.29 * s, 0.025 * s, 6, 24); ring.rotateX(Math.PI / 2); ring.translate(x, 0.3 * s, z); stoppers.push(ring);
  }
  const urnMesh = new THREE.Mesh(merge(urns), M.bodyFine); urnMesh.castShadow = urnMesh.receiveShadow = true;
  group.add(urnMesh, new THREE.Mesh(merge(stoppers), M.rib));
  // urns with glowing plants by the steps and around the plinth
  for (const [x, z, s] of [[-3.5, 4.1, 1.15], [3.6, 4.0, 1.05], [-6.0, -0.8, 1.2], [9.6, -3.2, 1.0], [-2.0, 9.5, 0.9]]) {
    group.add(glowPlant(new THREE.Vector3(x, 0, z), R, M, s)); blockers.push({ x, z, r: 0.45 * s });
  }
  // coral growths along the edge
  const coralBranches = [], coralTips = [];
  for (const th of [-0.95, 2.15, -2.3, 0.75, 3.05]) {
    const r = MAIN_R(th) - 1.0, cx = Math.sin(th) * r, cz = Math.cos(th) * r;
    coral(cx, cz, R, coralBranches, coralTips);
    blockers.push({ x: cx, z: cz, r: 0.9 });
  }
  const coralMat = new THREE.MeshStandardMaterial({ name: 'coral', color: new THREE.Color(0.8, 0.34, 0.5), roughness: 0.5, emissive: new THREE.Color(0.2, 0.04, 0.1) });
  const corm = new THREE.Mesh(merge(coralBranches), coralMat); corm.castShadow = true;
  const cort = new THREE.Mesh(merge(coralTips), M.glowPink);
  group.add(corm, cort);
  // clusters of glow bulbs at the plinth foot
  const bulbStalks = [], bulbs = [];
  for (const [x, z] of [[-4.6, 1.5], [5.9, 0.6], [-5.5, -6.5], [2.0, -10.4], [9.0, -6.5], [-1.5, 6.2]]) {
    for (let i = 0; i < 6; i++) {
      const a = R() * TAU, d = R() * 0.45, h = 0.15 + R() * 0.45, px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
      bulbStalks.push(tube([new THREE.Vector3(px, 0, pz), new THREE.Vector3(px + 0.03, h * 0.6, pz), new THREE.Vector3(px, h, pz + 0.02)], 0.015, 6, 4));
      const b = new THREE.SphereGeometry(0.05 + R() * 0.05, 10, 8); b.translate(px, h + 0.04, pz); bulbs.push(b);
    }
  }
  const bsm = new THREE.Mesh(merge(bulbStalks), new THREE.MeshStandardMaterial({ name: 'bulbStalk', color: 0x2a3b2c, roughness: 0.7 }));
  const bbm = new THREE.Mesh(merge(bulbs), M.glowTeal);
  group.add(bsm, bbm);
  // a shell bench at the front-left looking out over the clouds
  {
    const bx = -9.5, bz = 8.6, rot = Math.atan2(-bx, -bz) + Math.PI;
    const g = new THREE.Group();
    const seatG = new THREE.SphereGeometry(1, 40, 12); seatG.scale(1.08, 0.07, 0.32);
    const seat = new THREE.Mesh(seatG, M.nacre); seat.position.y = 0.5; seat.castShadow = seat.receiveShadow = true;
    const legs = [];
    for (const x of [-0.8, 0.8]) legs.push(tube([new THREE.Vector3(x, 0, -0.2), new THREE.Vector3(x * 1.05, 0.25, 0), new THREE.Vector3(x, 0.45, 0.15)], 0.05, 10, 6));
    const backPts = []; for (let i = 0; i <= 12; i++) { const f = i / 12; backPts.push(new THREE.Vector3(lerp(-1.0, 1.0, f), 0.95 + Math.sin(f * Math.PI) * 0.18, -0.3)); }
    legs.push(tube(backPts, 0.06, 24, 6));
    for (const x of [-0.95, 0, 0.95]) legs.push(tube([new THREE.Vector3(x, 0.5, -0.22), new THREE.Vector3(x, 0.75, -0.3), new THREE.Vector3(x, 1.0, -0.3)], 0.04, 8, 5));
    const lgm = new THREE.Mesh(merge(legs), M.rib); lgm.castShadow = true;
    g.add(seat, lgm); g.position.set(bx, 0, bz); g.rotation.y = rot;
    group.add(g);
    blockers.push({ x: bx, z: bz, r: 1.05 });
  }

  group.add(bagMeshes(bag, 'streetProps'));

  /* ---------------- shelter on the small platform (re-uses the carapace kit) */
  const shelter = buildShelter(M, R);
  group.add(shelter.group);
  blockers.push(...shelter.blockers);

  /* ---------------- merge static pieces: one draw call per material for the whole street */
  const stats = bakeStatic(group, { name: 'platform' });

  /* ---------------- navigation */
  const walkable = (x, z) => {
    const th = Math.atan2(x, z), d = Math.hypot(x, z);
    if (d < MAIN_R(th) - 0.55) return true;
    const px = x - POD_C.x, pz = z - POD_C.z;
    if (Math.hypot(px, pz) < POD_R(Math.atan2(px, pz)) - 0.55) return true;
    return bridge.near(x, z).d < BRIDGE_HALF - 0.42;
  };
  const groundAt = (x, z) => {
    const b = bridge.near(x, z);
    if (b.d < BRIDGE_HALF + 0.1) return Math.max(0, b.y);
    return 0;
  };
  const blocked = (x, z) => blockers.some((b) => (x - b.x) ** 2 + (z - b.z) ** 2 < b.r * b.r);
  return { group, walkable, groundAt, blocked, bridge, shelter, podCenter: POD_C, stats };
}

function angleOf(p, c) { return Math.atan2(p.x - c.x, p.z - c.z); }

// an island slab: paved top inside rFn, rounded lip, tapering lumpy underside
function island(c, rFn, depth, M, R) {
  const g = new THREE.Group();
  const N = 160;
  const pts = [];
  for (let i = 0; i < N; i++) { const th = (i / N) * TAU, r = rFn(th); pts.push(new THREE.Vector2(c.x + Math.sin(th) * r, -(c.z + Math.cos(th) * r))); }
  const top = new THREE.ShapeGeometry(new THREE.Shape(pts), 1); top.rotateX(-Math.PI / 2); top.translate(0, c.y, 0); planarUV(top, 2.6);
  const topMesh = new THREE.Mesh(top, M.paving); topMesh.receiveShadow = true; topMesh.name = 'paving';
  const under = gridGeometry(N, 40, (u, v) => {
    const th = u * TAU, r0 = rFn(th);
    let r, y;
    if (v < 0.12) { const a = (v / 0.12) * Math.PI / 2; r = r0 - 0.18 + Math.sin(a) * 0.3; y = -0.18 + Math.cos(a) * 0.18 - (v / 0.12) * 0.3; }
    else { const k = (v - 0.12) / 0.88; r = (r0 + 0.12) * (1 - Math.pow(k, 1.5) * 0.96); y = -0.48 - k * depth; }
    r *= 1 + 0.05 * Math.sin(th * 7 + v * 6) * v + 0.035 * Math.sin(th * 13 - v * 9) * v;
    return new THREE.Vector3(c.x + Math.sin(th) * r, c.y + y, c.z + Math.cos(th) * r);
  }, { closeU: true, uvScale: [24, 4] });
  const underMesh = caster(new THREE.Mesh(under, M.body)); underMesh.receiveShadow = true; // shades the jellyfish floor
  // a polished rim rib right at the lip
  const rim = [];
  for (let i = 0; i < N; i++) { const th = (i / N) * TAU, r = rFn(th) - 0.02; rim.push(new THREE.Vector3(c.x + Math.sin(th) * r, c.y - 0.05, c.z + Math.cos(th) * r)); }
  const rimMesh = new THREE.Mesh(tube(rim, 0.16, N * 2, 8, true), M.rib); rimMesh.castShadow = true;
  g.add(topMesh, underMesh, rimMesh);
  return g;
}

// coral-rib balustrade round an island edge, leaving gaps (where the bridge lands, where ramps leave)
function edgeBalustrade(bag, c, rFn, gaps, R) {
  const N = 1440, inGap = (th) => gaps.some((g) => Math.abs(Math.atan2(Math.sin(th - g.th), Math.cos(th - g.th))) < g.half);
  const g0 = gaps[0].th + gaps[0].half + 1e-3; // start just after the first gap so runs don't wrap
  let pts = [];
  const flush = () => { if (pts.length > 8) balustrade(bag, stationsAlong(pts, 0.42, (p) => new THREE.Vector3(p.x - c.x, 0, p.z - c.z).normalize()), R, { postEvery: 6 }); pts = []; };
  for (let i = 0; i <= N; i++) {
    const th = g0 + (i / N) * TAU;
    if (inGap(th)) { flush(); continue; }
    const r = rFn(th) - 0.32;
    pts.push(new THREE.Vector3(c.x + Math.sin(th) * r, 0, c.z + Math.cos(th) * r));
  }
  flush();
}

function buildBridge(M, bag, R) {
  const start = new THREE.Vector3(Math.sin(BRIDGE_TH) * MAIN_R(BRIDGE_TH), 0, Math.cos(BRIDGE_TH) * MAIN_R(BRIDGE_TH));
  const dirA = start.clone().normalize();
  const toPod = POD_C.clone().sub(start).normalize();
  const P0 = start.clone().addScaledVector(dirA, -0.9);
  const endEdge = POD_C.clone().addScaledVector(toPod, -POD_R(0) + 0.0);
  const P2 = POD_C.clone().addScaledVector(toPod, -POD_R(0) + 0.9);
  const mid = P0.clone().lerp(P2, 0.5), perp = new THREE.Vector3(-toPod.z, 0, toPod.x);
  const P1 = mid.addScaledVector(perp, -2.6);
  const curve = new THREE.QuadraticBezierCurve3(P0, P1, P2);
  const H = 1.1;
  const yAt = (s) => Math.sin(Math.PI * s) * H;
  const frame = (s) => {
    const p = curve.getPoint(s); p.y = yAt(s);
    const t = curve.getTangent(s).setY(0).normalize(), side = new THREE.Vector3(-t.z, 0, t.x);
    return { p, t, side };
  };
  const at = (s) => frame(s).p;
  const len = curve.getLength();
  const segs = 90;
  // cross-section of the beam under the deck (x across, y up)
  const prof = [[-1.38, 0], [-1.48, -0.16], [-1.3, -0.48], [-0.65, -0.86], [0, -1.0], [0.65, -0.86], [1.3, -0.48], [1.48, -0.16], [1.38, 0]];
  const beam = gridGeometry(prof.length - 1, segs, (u, v) => {
    const k = Math.round(u * (prof.length - 1)), { p, side } = frame(v), [x, y] = prof[k];
    const bulge = 1 + Math.sin(v * Math.PI) * 0.1;
    return p.clone().addScaledVector(side, x).add(new THREE.Vector3(0, y * bulge - 0.04, 0));
  }, { uvScale: [1, len / 2] });
  const deck = gridGeometry(4, segs, (u, v) => { const { p, side } = frame(v); return p.clone().addScaledVector(side, (u - 0.5) * 2 * BRIDGE_HALF).add(new THREE.Vector3(0, 0.01, 0)); }, { flip: true });
  planarUV(deck, 2.6);
  const g = new THREE.Group(); g.name = 'bridge';
  const beamMesh = caster(new THREE.Mesh(beam, M.body)); beamMesh.receiveShadow = true;
  const deckMesh = new THREE.Mesh(deck, M.paving); deckMesh.receiveShadow = true;
  g.add(beamMesh, deckMesh);
  // ribs hooped around the belly + rolled edges + railings
  const ribs = [], rails = [];
  for (let s = 0.04; s <= 0.96; s += 0.9 / len) {
    const { p, side } = frame(s), pts = prof.map(([x, y]) => p.clone().addScaledVector(side, x * 1.04).add(new THREE.Vector3(0, y * 1.06 - 0.04, 0)));
    ribs.push(tube(pts, 0.06, 24, 5));
  }
  for (const sd of [-1, 1]) {
    const edge = [], top = [], midR = [];
    for (let i = 0; i <= 60; i++) { const { p, side } = frame(i / 60); edge.push(p.clone().addScaledVector(side, sd * 1.4).add(new THREE.Vector3(0, -0.02, 0))); top.push(p.clone().addScaledVector(side, sd * 1.22).add(new THREE.Vector3(0, 1.05, 0))); midR.push(p.clone().addScaledVector(side, sd * 1.22).add(new THREE.Vector3(0, 0.55, 0))); }
    ribs.push(tube(edge, 0.12, 120, 8));
    // coral-rib balustrade along each side of the deck
    const n = Math.max(8, Math.round(len / 0.42)), st = [];
    for (let i = 0; i <= n; i++) { const { p, side } = frame(lerp(0.03, 0.97, i / n)); st.push({ p: p.clone().addScaledVector(side, sd * 1.22), o: side.clone().multiplyScalar(sd) }); }
    balustrade(bag, st, R, { postEvery: 7 });
  }
  const ribMesh = new THREE.Mesh(merge(ribs), M.rib); ribMesh.castShadow = true;
  g.add(ribMesh);
  // nearest point on the deck centreline (for walking)
  const samples = [];
  for (let i = 0; i <= 120; i++) { const s = i / 120; samples.push({ s, p: at(s) }); }
  const near = (x, z) => {
    let best = 1e9, bs = 0;
    for (const { s, p } of samples) { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < best) { best = d; bs = s; } }
    return { d: Math.sqrt(best), s: bs, y: yAt(bs) };
  };
  return { group: g, at, near, curve, endEdge };
}

function coral(cx, cz, R, branches, tips) {
  const n = 5 + Math.floor(R() * 5);
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, h = 0.6 + R() * 1.1, lean = 0.2 + R() * 0.35, pts = [];
    const x0 = cx + Math.sin(a) * R() * 0.3, z0 = cz + Math.cos(a) * R() * 0.3;
    for (let k = 0; k <= 5; k++) { const f = k / 5; pts.push(new THREE.Vector3(x0 + Math.sin(a) * lean * f * f + Math.sin(f * 5 + i) * 0.05, f * h, z0 + Math.cos(a) * lean * f * f)); }
    branches.push(tube(pts, 0.06, 16, 6, false, (t) => 1.3 - t * 0.7));
    // a side branch
    const m = pts[3], b2 = [m, m.clone().add(new THREE.Vector3(Math.cos(a) * 0.2, 0.25, -Math.sin(a) * 0.2)), m.clone().add(new THREE.Vector3(Math.cos(a) * 0.25, 0.45, -Math.sin(a) * 0.25))];
    branches.push(tube(b2, 0.035, 8, 5, false, (t) => 1.2 - t * 0.6));
    for (const e of [pts[5], b2[2]]) { const s = new THREE.SphereGeometry(0.07 + R() * 0.04, 10, 8); s.translate(e.x, e.y, e.z); tips.push(s); }
  }
}

// open shelter on the round platform: a small carapace roof of plates on curved rib legs
function buildShelter(M, R) {
  const g = new THREE.Group(); g.name = 'shelter';
  const c = POD_C.clone().add(new THREE.Vector3(0.6, 0, 0.6));
  const car = makeCarapace({ center: c, profile: [[0, 4.4], [0.3, 4.15], [1.0, 3.75], [1.8, 3.2], [2.45, 2.55], [2.75, 2.15]], asym: (th) => 1 + 0.05 * Math.sin(2 * th) });
  const rows = [{ n: 5, s0: 0, s1: 0.36, lift: 0.08 }, { n: 7, s0: 0.25, s1: 0.66, lift: 0.1, spine: 0.14 }, { n: 9, s0: 0.55, s1: 1.04, lift: 0.18 }];
  const plates = carapacePlates(car, rows, 1, R, (r, i, a) => plateColor(R, 0.55 + (a / TAU) * 0.6), { scale: 0.6 });
  const P = buildPlates(car.S, plates, { nu: 10, nv: 12, ribRadius: 0.04 });
  const roof = caster(new THREE.Mesh(P.plates, M.plate)); roof.receiveShadow = true;
  const legs = [...P.ribs, ...P.spines];
  const blockers = [];
  for (let k = 0; k < 5; k++) {
    const th = (k / 5) * TAU + 0.3, top = car.S(th, 0.97, -0.05), pts = [];
    for (let i = 0; i <= 6; i++) { const f = i / 6; const p = top.clone().lerp(new THREE.Vector3(c.x + Math.sin(th) * 2.25, 0, c.z + Math.cos(th) * 2.25), f); p.x += Math.sin(th) * Math.sin(f * Math.PI) * 0.25; p.z += Math.cos(th) * Math.sin(f * Math.PI) * 0.25; pts.push(p); }
    legs.push(tube(pts, 0.1, 20, 8, false, (t) => 0.8 + t * 0.6));
    blockers.push({ x: c.x + Math.sin(th) * 2.25, z: c.z + Math.cos(th) * 2.25, r: 0.4 });
  }
  // glowing seed lantern on a pedestal in the middle
  const ped = new THREE.LatheGeometry([[0, 0], [0.45, 0], [0.5, 0.08], [0.2, 0.2], [0.14, 0.8], [0.32, 0.95], [0.36, 1.02], [0, 1.0]].map(([x, y]) => new THREE.Vector2(x, y)), 24);
  ped.translate(c.x, 0, c.z); legs.push(ped);
  const legMesh = new THREE.Mesh(merge(legs), M.rib); legMesh.castShadow = true;
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 16), M.podSkin); orb.position.set(c.x, 1.32, c.z); orb.scale.y = 1.2;
  // the seed lantern glows (halo) instead of being a real light
  const glows = new GlowSprites(2); glows.add(new THREE.Vector3(c.x, 1.32, c.z), new THREE.Color(1.0, 0.6, 0.35), 1.1, 1.0);
  g.add(roof, legMesh, orb, glows);
  blockers.push({ x: c.x, z: c.z, r: 0.75 });
  return { group: g, blockers };
}
