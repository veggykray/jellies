// The street inside the bell: a paved island platform with a curved lip and a root-veined underside,
// rooted down to the jellyfish floor; a ribbed arching bridge with railings to a small round platform
// carrying an open plated shelter with a glowing seed lantern; lamps, crates, urns, glow plants and coral.
import * as THREE from 'three';
import { materials, planarUV } from './materials/library.js';
import { plateColor } from './materials/chitin.js';
import { makeCarapace, buildPlates, carapacePlates } from './buildings/carapace.js';
import { glowPlant } from './buildings/chitinInterior.js';
import { FLOOR_Y } from './jellyfish.js';
import { rng, merge, tube, gridGeometry, lerp, clamp } from './util.js';

const TAU = Math.PI * 2;

export const MAIN_R = (th) => 15.5 + 1.0 * Math.sin(3 * th + 1) + 0.5 * Math.sin(5 * th + 2);
const POD_C = new THREE.Vector3(25.5, 0, 11.5);
const POD_R = (th) => 4.7 + 0.2 * Math.sin(3 * th + 0.5);
const BRIDGE_TH = 1.25, BRIDGE_HALF = 1.3;

export function buildPlatform() {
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
      roots.push(tube(pts, rad * (0.7 + R() * 0.6), 32, 8, false, (t) => Math.max(0.05, 1 - t ** 0.8)));
    }
  };
  dangle(0, 0, 14, 2, 9, -3.5, 5, 0.55);
  dangle(POD_C.x, POD_C.z, 6, 0.8, 2.5, -2.5, 3.5, 0.35);
  const rootMesh = new THREE.Mesh(merge(roots), M.body); rootMesh.castShadow = true; rootMesh.receiveShadow = true; rootMesh.name = 'platformRoots';
  group.add(rootMesh);

  /* ---------------- bridge */
  const bridge = buildBridge(M);
  group.add(bridge.group);

  /* ---------------- railings around both islands, gaps where the bridge lands */
  const bridgeEndA = bridge.at(0.0), bridgeEndB = bridge.at(1.0);
  const rails = [];
  railing(new THREE.Vector3(0, 0, 0), MAIN_R, angleOf(bridgeEndA, new THREE.Vector3()), 0.14, 2.3, rails);
  railing(POD_C, POD_R, angleOf(bridgeEndB, POD_C), 0.42, 1.6, rails);
  const railMesh = new THREE.Mesh(merge(rails), M.ribDark); railMesh.castShadow = true; railMesh.name = 'railings';
  group.add(railMesh);

  /* ---------------- lamps */
  const lampGeo = [], lampGlow = [];
  const lamp = (x, z, rotY, h = 3.4) => {
    const pts = [], up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(Math.sin(rotY), 0, Math.cos(rotY));
    for (let i = 0; i <= 10; i++) {
      const f = i / 10, a = f * f * 2.2;
      pts.push(new THREE.Vector3(x, 0, z).addScaledVector(up, Math.sin(Math.min(a, Math.PI / 2)) * 0 + f * h - Math.max(0, f - 0.8) * 1.6).addScaledVector(d, Math.max(0, f - 0.65) * 2.2));
    }
    lampGeo.push(tube(pts, 0.07, 40, 6, false, (t) => 1.5 - t * 0.8));
    const base = new THREE.CylinderGeometry(0.18, 0.28, 0.25, 12); base.translate(x, 0.12, z); lampGeo.push(base);
    const tip = pts[pts.length - 1];
    const cap = new THREE.ConeGeometry(0.16, 0.14, 12); cap.translate(tip.x, tip.y - 0.1, tip.z); lampGeo.push(cap);
    const bulb = new THREE.SphereGeometry(0.15, 16, 12); bulb.scale(1, 1.4, 1); bulb.translate(tip.x, tip.y - 0.35, tip.z); lampGlow.push(bulb);
    blockers.push({ x, z, r: 0.35 });
  };
  for (const th of [0.72, -0.55, -1.6, 2.5, -2.6, BRIDGE_TH + 0.22, BRIDGE_TH - 0.22]) {
    const r = MAIN_R(th) - 0.7; lamp(Math.sin(th) * r, Math.cos(th) * r, th + Math.PI * 0.9);
  }
  lamp(POD_C.x + 3.4, POD_C.z - 2.4, -2.2, 3.0);
  const lm = new THREE.Mesh(merge(lampGeo), M.ribDark); lm.castShadow = true;
  const lg = new THREE.Mesh(merge(lampGlow), M.podSkin);
  group.add(lm, lg);

  /* ---------------- clutter: crates, urns, sacks, plants, coral, glow bulbs, bench */
  const crateGeo = [], crateTrim = [];
  const crate = (x, y, z, s, rot) => {
    const b = new THREE.BoxGeometry(s, s * 0.8, s * 0.9); b.rotateY(rot); b.translate(x, y + s * 0.4, z); planarUVBox(b, s); crateGeo.push(b);
    for (const k of [-1, 1]) for (const j of [-1, 1]) { const e = new THREE.BoxGeometry(0.06, s * 0.82, 0.06); e.translate(k * s / 2, 0, j * s * 0.45); e.rotateY(rot); e.translate(x, y + s * 0.4, z); crateTrim.push(e); }
  };
  crate(6.2, 0, 7.0, 0.9, 0.3); crate(7.1, 0, 6.6, 0.8, -0.2); crate(6.6, 0.72, 6.8, 0.7, 0.6); crate(6.8, 0, 8.0, 0.75, 1.0);
  crate(-7.4, 0, 3.2, 0.85, -0.4); crate(-7.9, 0, 4.1, 0.7, 0.2);
  blockers.push({ x: 6.7, z: 7.2, r: 1.3 }, { x: -7.6, z: 3.6, r: 0.95 });
  const cm = new THREE.Mesh(merge(crateGeo), M.plank); cm.castShadow = cm.receiveShadow = true;
  const ct = new THREE.Mesh(merge(crateTrim), M.ribDark); ct.castShadow = true;
  group.add(cm, ct);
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
  const coralMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(0.75, 0.3, 0.45), roughness: 0.5, sheen: 1, sheenColor: new THREE.Color(1, 0.6, 0.8), emissive: new THREE.Color(0.18, 0.03, 0.08) });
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
  const bsm = new THREE.Mesh(merge(bulbStalks), new THREE.MeshStandardMaterial({ color: 0x2a3b2c, roughness: 0.7 }));
  const bbm = new THREE.Mesh(merge(bulbs), M.glowTeal);
  group.add(bsm, bbm);
  // a shell bench at the front-left looking out over the clouds
  {
    const bx = -9.5, bz = 8.6, rot = Math.atan2(-bx, -bz) + Math.PI;
    const g = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.1, 0.55), M.plank); seat.position.y = 0.48; seat.castShadow = seat.receiveShadow = true;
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

  /* ---------------- shelter on the small platform (re-uses the carapace kit) */
  const shelter = buildShelter(M, R);
  group.add(shelter.group);
  blockers.push(...shelter.blockers);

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
  return { group, walkable, groundAt, blocked, bridge, shelter, podCenter: POD_C };
}

function angleOf(p, c) { return Math.atan2(p.x - c.x, p.z - c.z); }

function planarUVBox(g, s) {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, uv.getX(i), uv.getY(i));
  return g;
}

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
  const underMesh = new THREE.Mesh(under, M.body); underMesh.castShadow = true; underMesh.receiveShadow = true;
  // a polished rim rib right at the lip
  const rim = [];
  for (let i = 0; i < N; i++) { const th = (i / N) * TAU, r = rFn(th) - 0.02; rim.push(new THREE.Vector3(c.x + Math.sin(th) * r, c.y - 0.05, c.z + Math.cos(th) * r)); }
  const rimMesh = new THREE.Mesh(tube(rim, 0.16, N * 2, 8, true), M.rib); rimMesh.castShadow = true;
  g.add(topMesh, underMesh, rimMesh);
  return g;
}

function railing(c, rFn, gapTh, gapHalf, spacing, out) {
  // posts along the edge and a handrail, broken at the bridge gap
  const segs = [];
  let cur = [];
  const N = 360;
  for (let i = 0; i <= N; i++) {
    const th = gapTh + gapHalf + (i / N) * (TAU - 2 * gapHalf);
    const r = rFn(th) - 0.32;
    cur.push(new THREE.Vector3(c.x + Math.sin(th) * r, 0, c.z + Math.cos(th) * r));
  }
  segs.push(cur);
  for (const s of segs) {
    let acc = 0;
    const top = s.map((p) => p.clone().setY(1.02)), mid = s.map((p) => p.clone().setY(0.55));
    out.push(tube(top.filter((_, i) => i % 3 === 0 || i === top.length - 1), 0.045, s.length, 6), tube(mid.filter((_, i) => i % 3 === 0 || i === mid.length - 1), 0.025, s.length, 5));
    for (let i = 0; i < s.length; i++) {
      if (i > 0) acc += s[i].distanceTo(s[i - 1]);
      if (i === 0 || i === s.length - 1 || acc >= spacing) {
        acc = 0;
        const p = s[i];
        out.push(tube([p.clone().setY(0), p.clone().setY(0.35).add(new THREE.Vector3(0.03, 0, 0.03)), p.clone().setY(0.8), p.clone().setY(1.08)], 0.045, 10, 6, false, (t) => 1.4 - t * 0.6));
        const knob = new THREE.SphereGeometry(0.075, 10, 8); knob.translate(p.x, 1.1, p.z); out.push(knob);
      }
    }
  }
}

function buildBridge(M) {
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
  const beamMesh = new THREE.Mesh(beam, M.body); beamMesh.castShadow = beamMesh.receiveShadow = true;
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
    rails.push(tube(top, 0.05, 120, 6), tube(midR, 0.028, 120, 5));
    const n = Math.round(len / 1.3);
    for (let i = 0; i <= n; i++) {
      const { p, side } = frame(lerp(0.06, 0.94, i / n)), b = p.clone().addScaledVector(side, sd * 1.22);
      rails.push(tube([b, b.clone().add(new THREE.Vector3(0, 0.5, 0)).addScaledVector(side, sd * 0.04), b.clone().add(new THREE.Vector3(0, 1.08, 0))], 0.04, 8, 5, false, (t) => 1.3 - t * 0.5));
    }
  }
  const ribMesh = new THREE.Mesh(merge(ribs), M.rib); ribMesh.castShadow = true;
  const railMesh = new THREE.Mesh(merge(rails), M.ribDark); railMesh.castShadow = true;
  g.add(ribMesh, railMesh);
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
  const roof = new THREE.Mesh(P.plates, M.plate); roof.castShadow = true; roof.receiveShadow = true;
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
  const light = new THREE.PointLight(new THREE.Color(1.0, 0.6, 0.35), 4, 7, 2); light.position.set(c.x, 1.5, c.z);
  // a ring of glow bulbs around the pedestal
  g.add(roof, legMesh, orb, light);
  blockers.push({ x: c.x, z: c.z, r: 0.75 });
  return { group: g, blockers, light };
}
