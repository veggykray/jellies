// Background district: lower-detail chitin houses and towers standing on the jellyfish floor around
// the platform, so the bell reads as a whole neighbourhood like the reference. They reuse the same
// carapace kit and materials as the hero house (one mesh per material for all of them).
import * as THREE from 'three';
import { materials } from './materials/library.js';
import { plateColor } from './materials/chitin.js';
import { makeCarapace, buildPlates, carapacePlates, buildShell } from './buildings/carapace.js';
import { FLOOR_Y } from './jellyfish.js';
import { rng, merge, tube } from './util.js';
import { caster } from './optimize.js';

const TAU = Math.PI * 2;

const TYPES = {
  dome: { profile: [[0, 8.2], [0.3, 7.85], [1.1, 7.2], [2.2, 6.3], [3.2, 5.1], [3.9, 3.7], [4.2, 2.4], [4.2, 1.0], [4.05, 0]], eave: 2.6,
    rows: [{ n: 5, s0: 0, s1: 0.3, lift: 0.12 }, { n: 7, s0: 0.2, s1: 0.5, lift: 0.15 }, { n: 9, s0: 0.4, s1: 0.72, lift: 0.17 }, { n: 11, s0: 0.62, s1: 1.08, lift: 0.32 }] },
  tower: { profile: [[0, 15], [0.3, 14.4], [1.1, 13.3], [1.9, 11.8], [2.3, 10], [2.4, 7], [2.6, 4], [3.0, 1.2], [3.1, 0]], eave: 8.5,
    rows: [{ n: 4, s0: 0, s1: 0.3, lift: 0.1 }, { n: 6, s0: 0.2, s1: 0.55, lift: 0.12 }, { n: 7, s0: 0.45, s1: 0.8, lift: 0.14 }, { n: 8, s0: 0.7, s1: 1.08, lift: 0.25 }] },
  hall: { profile: [[0, 6.6], [0.6, 6.4], [2.0, 5.9], [3.6, 5.0], [4.8, 3.8], [5.4, 2.6], [5.6, 1.2], [5.55, 0]], eave: 2.6,
    rows: [{ n: 6, s0: 0, s1: 0.3, lift: 0.12 }, { n: 9, s0: 0.2, s1: 0.5, lift: 0.14 }, { n: 12, s0: 0.4, s1: 0.74, lift: 0.17 }, { n: 14, s0: 0.64, s1: 1.08, lift: 0.3 }] },
};

// [azimuth around the platform, distance, type, scale]
const SPOTS = [
  [-0.35, 27, 'tower', 1.0], [-0.9, 31, 'dome', 1.15], [-1.5, 29, 'hall', 1.0], [-2.1, 33, 'tower', 1.25],
  [-2.6, 27, 'dome', 1.3], [3.0, 31, 'hall', 1.15], [2.45, 33, 'tower', 0.9], [2.0, 30, 'dome', 1.0],
  [0.25, 34, 'dome', 0.9], [-1.2, 39, 'tower', 0.8], [2.8, 39, 'dome', 0.8], [-0.6, 38, 'hall', 0.75],
];

export function buildDistrict() {
  const M = materials();
  const R = rng(321);
  const plateGeos = [], ribGeos = [], coreGeos = [], glowGeos = [];
  for (const [th, d, type, s] of SPOTS) {
    const T = TYPES[type];
    const c = new THREE.Vector3(Math.sin(th) * d, FLOOR_Y + 0.1, Math.cos(th) * d);
    const car = makeCarapace({
      center: c, profile: T.profile.map(([r, y]) => [r * s, y * s]), yaw: th + Math.PI + (R() - 0.5) * 0.5,
      lean: [(R() - 0.5) * 0.6 * s, (R() - 0.5) * 0.6 * s], asym: ((p) => (a) => 1 + 0.05 * Math.sin(a + p) + 0.03 * Math.cos(2 * a + p))(R() * 6),
    });
    const tE = car.tAtY(T.eave * s), bias = R();
    const plates = carapacePlates(car, T.rows, tE, R, (r, i, a) => plateColor(R, bias + (a / TAU) * 0.5 + r * 0.1), { scale: s });
    const P = buildPlates(car.S, plates, { nu: 5, nv: 6, ribRadius: 0.05 * s, ribSegs: 12, ribRadial: 3 });
    plateGeos.push(P.plates); ribGeos.push(...P.ribs, ...P.spines);
    coreGeos.push(buildShell(car, { nu: 40, nv: 22, t0: Math.max(0.002, tE * 0.6) }));
    // crown horn
    const top = car.S(0, 0, 0);
    ribGeos.push(tube([top.clone().add(new THREE.Vector3(0, -0.2, 0)), top.clone().add(new THREE.Vector3(0.1, 0.6 * s, 0)), top.clone().add(new THREE.Vector3(0.25, 1.2 * s, -0.1))], 0.1 * s, 10, 5, false, (t) => Math.max(0.05, 1 - t)));
    // glowing windows and a lit doorway facing the platform
    const wallY = Math.min(T.eave * s - 0.8, 2.2 * s);
    for (let k = 0; k < 4 + Math.floor(R() * 3); k++) {
      const a = (R() - 0.5) * 3.2, y = (0.9 + R() * 0.4) * Math.min(wallY, 2.0 * s) + (type === 'tower' ? R() * 4 * s : 0);
      const t = car.tAtY(Math.min(y, T.eave * s - 0.3)), p = car.S(a, t, 0.04), n = car.N(a, t);
      const g = new THREE.CircleGeometry((0.28 + R() * 0.12) * s, 16); g.lookAt(n); g.translate(p.x, p.y, p.z); glowGeos.push(g);
    }
    const t0 = car.tAtY(0.9 * s), dp = car.S(0, t0, 0.05), dn = car.N(0, t0);
    const shape = new THREE.Shape(); const w = 0.65 * s, h = 1.9 * s;
    shape.moveTo(-w, -0.9 * s); shape.lineTo(-w, h - w - 0.9 * s); shape.absarc(0, h - w - 0.9 * s, w, Math.PI, 0, true); shape.lineTo(w, -0.9 * s);
    const dg = new THREE.ShapeGeometry(shape, 8); dg.lookAt(dn); dg.translate(dp.x, dp.y, dp.z); glowGeos.push(dg);
  }
  const group = new THREE.Group(); group.name = 'district';
  const mk = (geos, mat, color = false) => { const m = new THREE.Mesh(merge(geos, color), mat); m.receiveShadow = false; group.add(m); return m; };
  // they shade the jellyfish floor; free per frame because the shadow map is only drawn once
  caster(mk(plateGeos, M.plate, true)); mk(ribGeos, M.rib); caster(mk(coreGeos, M.body)); mk(glowGeos, M.glowWarm);
  return { group };
}
