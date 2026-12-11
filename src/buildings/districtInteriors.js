// What's inside each district building, chosen by its function (spec.fn). Every room is furnished
// from the interior kit (src/buildings/interiorKit.js); the building's seed varies colours, clutter
// and small layout choices, so no two rooms are the same. Angles are measured from the front door
// (th = 0) round the room; th = PI is the back wall.
import * as THREE from 'three';
import {
  RoomKit, shellRoom, towerLevels, podBed, cradle, shellSeat, pouf, table, longTable, shelfArc, item,
  hangingPod, podCluster, sconce, rug, plant, storage, workbench, toolRack, hangingParts, hearth, hangingFood,
  counter, basket, loom, mobile, starLens, starCharts, greatLamp, perchTree, wallBench, spyglass, basin, scallop,
} from './interiorKit.js';
import { plateColor } from '../materials/chitin.js';
import { dressRoom } from './roomDressing.js';
import { tube, tint, gridGeometry, lerp, clamp } from '../util.js';
import { softBox } from './softFurnishings.js';

const PI = Math.PI;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** build the interior for a district building; returns { group, blockers, lights, update, stats } */
export function buildDistrictInterior(b) {
  const k = new RoomKit(b, b.spec.seed * 7 + 3);
  const big = b.spec.fn === 'assembly';
  shellRoom(k, { wallTop: big ? 6.2 : b.spec.type === 'tower' ? b.tower.H1 + 2.6 : b.spec.type === 'hall' ? 2.5 : 2.55 });
  const recipe = RECIPES[b.spec.fn] || RECIPES.single;
  recipe(k, b);
  // the lived-in layer: clutter, wall decor and hanging things that suit the building's function
  // (the Assembly Hall is dressed by its own recipe: its floor is all tiers)
  if (!big) k.dressing = dressRoom(k);
  const out = k.finish();
  out.nav = k.nav || null; // extra walking surfaces (the hall's tiers and dais)
  return out;
}

const seatsAround = (k, c, n, dist, a0 = 0, fab = 0) => {
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * Math.PI * 2, p = c.clone().add(V(Math.sin(a) * dist, 0, Math.cos(a) * dist));
    shellSeat(k, p, Math.atan2(c.x - p.x, c.z - p.z), { fab: fab + i });
  }
};
const lightsDome = (k, b, second) => {
  const R = k.wallR(PI, 1);
  k.lights.push({ pos: k.P(0, 0, Math.min(3.2, b.H * 0.42)), intensity: 2.0 * R * R * 0.32, distance: R * 2.3 });
  k.lights.push({ pos: second, intensity: 1.3, distance: 4.8 });
};

const RECIPES = {
  /* ---------------------------------------------------------------- domes: homes */
  family(k, b) { // the big family: parents' bed, two children's beds, a table for five
    const R = k.R, flip = R() < 0.5 ? 1 : -1;
    { const { p, rotY } = k.wall(flip * 2.55, 1.25, 0, 2); podBed(k, p, rotY, { w: 0.9, l: 1.15, fab: 0, seed: 11 }); }
    { const { p, rotY } = k.wall(-flip * 2.55, 0.95, 0, 1.6); podBed(k, p, rotY, { w: 0.55, l: 0.85, fab: 2, seed: 12 }); }
    { const { p, rotY } = k.wall(-flip * 1.35, 0.95, 0, 1.6); podBed(k, p, rotY, { w: 0.55, l: 0.85, fab: 3, seed: 13 }); }
    const tc = k.P(0.2, 0.9);
    table(k, tc, { r: 0.72, seed: 14 }); seatsAround(k, tc, 4, 1.3, R(), 1); rug(k, tc, 1.9);
    shelfArc(k, flip * 1.12, flip * 1.6, [0.85, 1.45, 2.05]);
    storage(k, k.wall(0.62, 0.55).p, { n: 2, s: 0.75 });
    plant(k, k.wall(-0.62, 0.45).p, 0.8);
    sconce(k, flip * PI, 2.2); sconce(k, -flip * 1.95, 2.25);
    podCluster(k, k.P(0, 0, 3.4), { n: 4 });
    lightsDome(k, b, k.P(flip * 2.55, k.wallR(2.55) - 1.4, 2.3));
  },
  elder(k, b) { // the elder: one grand bed, a rocking seat, shelves crowded with a long life's curios
    const R = k.R, flip = R() < 0.5 ? 1 : -1;
    { const { p, rotY } = k.wall(flip * 2.55, 1.3, 0, 2); podBed(k, p, rotY, { w: 0.95, l: 1.2, fab: 0, seed: 21 }); }
    const sc = k.P(-flip * 2.2, k.wallR(2.2) - 1.6);
    shellSeat(k, sc, Math.atan2(-sc.x + k.P(0, 0).x, -sc.z + k.P(0, 0).z), { fab: 2 });
    table(k, k.P(-flip * 1.75, k.wallR(1.75) - 1.6), { r: 0.42, h: 0.6, seed: 22 });
    shelfArc(k, flip * 1.1, flip * 1.62, [0.8, 1.35, 1.9, 2.4]);
    shelfArc(k, -flip * 1.1, -flip * 1.55, [0.8, 1.35, 1.9]);
    { const { p } = k.wall(PI, 0.85); basin(k, p); }
    plant(k, k.wall(0.62, 0.45).p, 0.9); plant(k, k.wall(-0.65, 0.45).p, 0.7); plant(k, k.wall(-flip * 2.85, 0.5).p, 1.0);
    rug(k, k.P(0, 0.4), 2.1);
    pouf(k, k.P(0.4, 1.4), { fab: 3 });
    sconce(k, flip * 1.95, 2.2); sconce(k, -flip * 1.95, 2.2);
    hangingPod(k, k.P(0, 0.2, 3.0), { cord: 2.0, r: 0.16 });
    lightsDome(k, b, k.P(flip * 2.55, k.wallR(2.55) - 1.5, 2.3));
  },
  nursery(k, b) { // young ones: a ring of rocking cradles with turning mobiles, soft play cushions
    const R = k.R;
    const ths = [PI, PI - 0.95, PI + 0.95, PI - 1.85, PI + 1.85];
    ths.forEach((th, i) => {
      const r = k.wallR(th) - 0.8, p = k.P(th, r);
      cradle(k, p, k.face(th) + Math.PI / 2 + (R() - 0.5) * 0.3, { s: 0.55 + R() * 0.12, fab: i });
      if (i < 3) mobile(k, p.clone().setY(b.base + 1.65 + R() * 0.2), { r: 0.32 + R() * 0.1, speed: 0.2 + R() * 0.25 });
    });
    for (let i = 0; i < 4; i++) { const a = R() * Math.PI * 2, d = 0.4 + R() * 0.7; pouf(k, k.P(0, 0.6).add(V(Math.sin(a) * d * 1.3, 0, Math.cos(a) * d)), { r: 0.24 + R() * 0.12, fab: i }); }
    rug(k, k.P(0, 0.4), 2.0);
    shellSeat(k, k.wall(1.3, 0.75).p, k.face(1.3), { fab: 1 });
    shelfArc(k, -1.12, -1.6, [0.9, 1.5]);
    for (let i = 0; i < 5; i++) { const p = k.P(R() * 6, 0.8 + R() * 1.6); item(k, p, R() * 6, 'curios'); }
    storage(k, k.wall(0.62, 0.5).p, { n: 1, s: 0.7 });
    podCluster(k, k.P(0, 0, 3.0), { n: 5, spread: 0.6 });
    lightsDome(k, b, k.P(PI, k.wallR(PI) - 1.6, 2.0));
  },
  single(k, b) { // a single dweller: one bed, a writing table, a quiet chair, collections
    const R = k.R, flip = R() < 0.5 ? 1 : -1;
    { const { p, rotY } = k.wall(flip * 2.55, 1.05, 0, 1.8); podBed(k, p, rotY, { w: 0.72, l: 1.0, fab: 0, seed: 31 }); }
    const dk = k.wall(-flip * 1.4, 0.75, 0, 0.8);
    table(k, dk.p, { r: 0.5, h: 0.72, fruit: false, seed: 32 });
    for (let i = 0; i < 3; i++) item(k, dk.p.clone().add(V((R() - 0.5) * 0.5, 0.72, (R() - 0.5) * 0.5)), R() * 6, 'scrolls');
    const sp = k.P(-flip * 1.4, k.wallR(1.4) - 1.65);
    shellSeat(k, sp, Math.atan2(dk.p.x - sp.x, dk.p.z - sp.z), { fab: 1 });
    shelfArc(k, flip * 1.12, flip * 1.6, [0.9, 1.5, 2.05]);
    shelfArc(k, PI - 0.3, PI + 0.3, [1.0, 2.15], { goods: 'jars' });
    plant(k, k.wall(0.62, 0.45).p, 0.75);
    storage(k, k.wall(-0.62, 0.55).p, { n: 1, s: 0.7 });
    rug(k, k.P(0, 0.5), 1.4);
    hangingPod(k, k.P(0, 0.4, 2.7), { cord: 2.2, r: 0.14 });
    sconce(k, flip * 1.95, 2.15);
    lightsDome(k, b, dk.p.clone().setY(b.base + 2.1));
  },
  weaver(k, b) { // a weaver's family: a loom at the back, baskets of glowing fibre, cloth everywhere
    const R = k.R, flip = R() < 0.5 ? 1 : -1;
    const lm = k.wall(PI, 1.0, 0, 1.8);
    loom(k, lm.p, lm.rotY, { w: 1.4, h: 1.85 });
    shellSeat(k, k.P(PI, k.wallR(PI) - 2.2), lm.rotY + PI, { fab: 1, s: 0.85 });
    for (let i = 0; i < 3; i++) basket(k, k.P(PI + (i - 1) * 0.55 + 0.25 * (i === 1 ? 1 : 0), k.wallR(PI) - 0.55 - (i === 1 ? 0.0 : 0.3)), { s: 1 + R() * 0.3, fill: i % 2 ? 'glowTeal' : 'podSkin' });
    { const { p, rotY } = k.wall(flip * 1.7, 0.95, 0, 1.4); podBed(k, p, rotY, { w: 0.65, l: 0.95, canopy: R() < 0.5, fab: 2, seed: 41 }); }
    shelfArc(k, -flip * 1.12, -flip * 1.62, [0.9, 1.5], { goods: 'jars' });
    // lengths of finished cloth hanging from the ceiling rafters
    for (let i = 0; i < 4; i++) {
      const th = -flip * (2.2 + i * 0.25), p = k.P(th, k.wallR(th) - 1.0 - (i % 2) * 0.4, 2.0);
      // draped over a rod: soft folds across, a gentle sway down, flaring a little at the hem
      const g = new THREE.PlaneGeometry(0.45, 1.3, 8, 12), pos = g.attributes.position;
      for (let j = 0; j < pos.count; j++) {
        const x = pos.getX(j), y = pos.getY(j), down = (0.65 - y) / 1.3;
        pos.setX(j, x * (1 + down * 0.12));
        pos.setZ(j, Math.sin(y * 4 + i) * 0.04 + Math.sin(x * 28 + i) * 0.018 * (0.4 + down));
      }
      g.computeVertexNormals();
      const rot = k.face(th) + 0.6;
      k.put(k.fab(i + 2), g, p, rot);
      const rod = new THREE.CylinderGeometry(0.018, 0.018, 0.56, 6); rod.rotateZ(Math.PI / 2); rod.translate(0, 0.66, 0);
      k.put('rib', rod, p, rot);
      k.useWall(th - 0.25, th + 0.25, 1.2, 2.8);
      k.add('metal', tube([p.clone().add(V(0, 0.66, 0)), p.clone().add(V(0, 1.6, 0))], 0.006, 2, 3));
    }
    rug(k, k.P(0, 0.4), 1.6);
    plant(k, k.wall(0.62, 0.45).p, 0.75);
    storage(k, k.wall(-0.62, 0.55).p, { n: 2, s: 0.65 });
    hangingPod(k, k.P(PI, k.wallR(PI) - 1.6, 2.4), { cord: 1.6, r: 0.13 });
    podCluster(k, k.P(0, 0, 3.1), { n: 3 });
    lightsDome(k, b, lm.p.clone().setY(b.base + 2.2));
  },

  /* ---------------------------------------------------------------- halls */
  workshop(k, b) { // shellwrights: workbenches and tool racks, a half-built pod-boat on a cradle
    const R = k.R;
    for (const sd of [-1, 1]) {
      const { p, rotY } = k.wall(sd * 1.97, 0.55, 0, 1);
      workbench(k, p, rotY, { len: 1.6 });
      toolRack(k, sd * 1.97, 1.75);
    }
    // the project in the middle: ribs of a pod-boat on trestles, a few plates fitted
    const c = k.P(PI, 1.2), rot = k.face(PI) + Math.PI / 2;
    const m = new THREE.Matrix4().compose(c, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), rot), V(1, 1, 1));
    const L = 1.8, Wd = 0.75;
    const keel = []; for (let i = 0; i <= 12; i++) { const f = i / 12 * 2 - 1; keel.push(V(f * L, 0.55 + f * f * 0.35, 0)); }
    k.add('rib', tube(keel, 0.06, 24, 6).applyMatrix4(m));
    for (let j = 0; j < 7; j++) {
      const x = (j / 6 * 2 - 1) * L * 0.85, s = Math.sqrt(1 - (x / L) ** 2), pts = [];
      for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI; pts.push(V(x, 0.55 + (x / L) ** 2 * 0.35 + (1 - Math.sin(a)) * 0.75 * s, Math.cos(a) * Wd * s)); }
      k.add('rib', tube(pts, 0.035, 16, 5).applyMatrix4(m));
    }
    for (let j = 0; j < 5; j++) {
      const x = (j / 4 * 2 - 1) * L * 0.6, pl = scallop(0.45, 9, 0.7, 0.2);
      pl.rotateX(Math.PI / 2 + 0.6); pl.translate(x, 0.75, -Wd * 0.75); tint(pl, plateColor(R, j * 0.15));
      k.add('plate', pl.applyMatrix4(m));
    }
    // A-frame trestles of bent rib under the keel
    for (const sd of [-1, 1]) {
      const x = sd * L * 0.6, top = 0.6 + (0.6) ** 2 * 0.35 - 0.06;
      for (const zz of [-1, 1]) k.add('rib', tube([V(x - 0.25, 0, zz * 0.5), V(x - 0.04, top, zz * 0.08), V(x + 0.04, top, zz * 0.08), V(x + 0.25, 0, zz * 0.5)], 0.035, 10, 5).applyMatrix4(m));
      k.add('ribDark', tube([V(x, top, -0.18), V(x, top, 0.18)], 0.05, 3, 6).applyMatrix4(m));
      k.add('ribDark', tube([V(x - 0.15, 0.25, -0.33), V(x - 0.15, 0.25, 0.33)], 0.025, 3, 5).applyMatrix4(m));
    }
    k.blockers.push({ x: c.x, z: c.z, r: 1.5, y: b.base }, { ...k.P(PI, 0.0), r: 1.1, y: b.base }, { ...k.P(PI, 2.4), r: 1.1, y: b.base });
    hangingParts(k, k.P(PI, 1.2), { n: 7, spread: 1.6, low: 2.4 });
    shelfArc(k, 2.52, 2.98, [0.9, 1.5, 2.0], { goods: 'jars' });
    shelfArc(k, -2.52, -2.98, [0.9, 1.5]);
    storage(k, k.wall(1.19, 0.6).p, { n: 2, s: 0.8 }); storage(k, k.wall(-1.19, 0.6).p, { n: 3, s: 0.75 });
    for (let i = 0; i < 4; i++) basket(k, k.P(-2.2 + i * 0.15, k.wallR(2.2) - 1.5 - i * 0.2), { s: 0.9, fill: 'nacre' });
    podCluster(k, k.P(0, 0, 3.0), { n: 5, spread: 0.8 });
    sconce(k, PI, 2.1);
    k.lights.push({ pos: k.P(0, 0.4, 3.2), intensity: 8, distance: 11 }, { pos: k.P(PI, 1.2, 2.2), intensity: 1.8, distance: 5 });
  },
  kitchen(k, b) { // the hearth hall: a fire in the middle, a long table, pots and hanging food
    const R = k.R;
    const hc = k.P(0, 0.3);
    hearth(k, hc, { r: 0.85 });
    hangingFood(k, hc, { r: 1.35, y: 2.15 });
    const tp = k.P(PI, k.wallR(PI) - 1.8);
    longTable(k, tp, k.face(PI) + Math.PI / 2, { len: 3.2 });
    for (let i = 0; i < 6; i++) item(k, tp.clone().add(V((R() - 0.5) * 2.2, 0.78, (R() - 0.5) * 0.4).applyAxisAngle(V(0, 1, 0), 0)), R() * 6, R() < 0.5 ? 'pots' : 'goods');
    for (const sd of [-1, 1]) {
      const { p, rotY } = k.wall(sd * 1.97, 0.5, 0, 1);
      workbench(k, p, rotY, { len: 1.5 });
      shelfArc(k, sd * 1.75, sd * 2.2, [1.55, 2.1], { goods: 'pots' });
      storage(k, k.wall(sd * 1.19, 0.6).p, { n: 2, s: 0.8 });
    }
    { const { p } = k.wall(2.75, 0.8); basin(k, p); }
    for (let i = 0; i < 3; i++) basket(k, k.P(-2.75 + (i - 1) * 0.3, k.wallR(2.75) - 0.6 - (i % 2) * 0.3), { s: 1.1, fill: i % 2 ? 'glowPink' : 'podSkin' });
    rug(k, k.P(PI, k.wallR(PI) - 1.8), 2.0);
    sconce(k, 2.75, 2.1); sconce(k, -2.75, 2.1);
    podCluster(k, k.P(PI, k.wallR(PI) - 1.8, 2.9), { n: 3, spread: 0.7 });
    k.lights.push({ pos: k.P(0, 0.3, 1.6), intensity: 5.5, distance: 10 }, { pos: k.P(PI, k.wallR(PI) - 1.8, 2.3), intensity: 2, distance: 5.5 });
  },
  trading(k, b) { // a small shop: a curved counter, shelves of goods, baskets out front
    const R = k.R;
    const rc = k.wallR(PI) - 1.55;
    counter(k, PI - 0.75, PI + 0.75, rc);
    pouf(k, k.P(PI, k.wallR(PI) - 0.7), { r: 0.32, fab: 2 });
    for (const sd of [-1, 1]) {
      shelfArc(k, sd * 1.72, sd * 2.22, [0.6, 1.2, 1.8], { goods: 'goods' });
      shelfArc(k, sd * 2.5, sd * 3.0, [0.9, 1.5, 2.1], { goods: 'goods' });
    }
    for (let i = 0; i < 5; i++) { const th = PI + (i - 2) * 0.32, p = k.P(th, rc - 1.0 - (i % 2) * 0.25); basket(k, p, { s: 0.9 + R() * 0.3, fill: ['podSkin', 'glowTeal', 'glowPink', 'nacre', 'podSkin'][i] }); }
    storage(k, k.wall(1.19, 0.55).p, { n: 2, s: 0.7 }); plant(k, k.wall(-1.19, 0.45).p, 0.8);
    rug(k, k.P(0, 0.6), 1.5);
    for (let i = 0; i < 3; i++) hangingPod(k, k.P(PI + (i - 1) * 0.6, rc, 2.6), { cord: 1.0, r: 0.12 });
    k.lights.push({ pos: k.P(0, 0.4, 2.9), intensity: 5.5, distance: 9 }, { pos: k.P(PI, rc, 2.2), intensity: 1.8, distance: 5 });
  },

  /* ---------------------------------------------------------------- towers (two floors) */
  stargazer(k, b) { // charts below; up top, the great lens aimed out of a window and star charts on the walls
    const R = k.R, T = b.tower, H1 = T.H1;
    towerLevels(k);
    const tc = k.P(0, 0.2);
    table(k, tc, { r: 0.6, fruit: false, seed: 51 });
    for (let i = 0; i < 4; i++) item(k, tc.clone().add(V((R() - 0.5) * 0.6, 0.74, (R() - 0.5) * 0.6)), R() * 6, i % 2 ? 'scrolls' : 'jars');
    shellSeat(k, k.P(PI * 0.9, 1.35), k.face(PI * 0.9) + PI, { fab: 1, s: 0.85 });
    starCharts(k, [PI], 1.5);
    storage(k, k.P(-1.6, T.ri + 0.4), { n: 2, s: 0.65 });
    const win = b.windows.filter((w) => w.y > H1).map((w) => w.th).find((th) => T.frac ? true : true) ?? 2.2;
    const lensTh = pickUpperWindow(b, 2.2);
    starLens(k, k.P(lensTh, T.rU - 1.0, H1), k.face(lensTh) + PI, { s: 1.0 });
    starCharts(k, [lensTh + 1.2, lensTh - 1.1].filter((th) => !b.frac || b.frac(th) > 1 || b.frac(th) < T.holeF), 1.55, H1);
    pouf(k, k.P(lensTh + 0.4, T.rU - 2.0, H1), { fab: 2 }); pouf(k, k.P(0, 0.3, H1), { r: 0.3, fab: 3 });
    podCluster(k, k.P(0, 0, H1 + 3.0), { n: 3 });
    k.lights.push({ pos: k.P(0, 0, 2.3), intensity: 2.6, distance: 6 }, { pos: k.P(0, 0, H1 + 2.4), intensity: 4, distance: 7 });
    void win;
  },
  lampkeeper(k, b) { // racks of glow pods and a bench of lamp parts below; the great lamp up top
    const T = b.tower, H1 = T.H1;
    towerLevels(k);
    workbench(k, k.P(0, 0.1), k.face(PI) + PI / 2, { len: 1.2 });
    storage(k, k.P(-2.0, T.ri + 0.45), { n: 3, s: 0.6 });
    for (let i = 0; i < 3; i++) basket(k, k.P(-1.2 - i * 0.35, T.ri + 0.4), { s: 0.8, fill: 'podSkin' });
    greatLamp(k, k.P(0, 0, H1), { r: 0.55 });
    const okTh = (th) => b.frac(th) > 1 || b.frac(th) < T.holeF;
    const a0 = [0.9, 1.7].filter(okTh);
    if (a0.length === 2) shelfArc(k, 0.85, 1.75, [0.7, 1.3], { level: H1, goods: 'pods', depth: 0.3 });
    hangingPod(k, k.P(2.4, T.rU - 0.6, H1 + 2.2), { cord: 1.0, r: 0.12 });
    k.lights.push({ pos: k.P(0, 0, 2.3), intensity: 2.2, distance: 6 }, { pos: k.P(0, 0, H1 + 2.9), intensity: 3, distance: 7 });
  },
  lookout(k, b) { // a watch post: benches round the top under the windows, a spyglass on a tripod
    const T = b.tower, H1 = T.H1;
    towerLevels(k);
    table(k, k.P(0, 0.1), { r: 0.45, h: 0.65, seed: 61 });
    shellSeat(k, k.P(PI, 1.2), k.face(PI) + PI, { fab: 0, s: 0.85 });
    storage(k, k.P(-1.7, T.ri + 0.45), { n: 2, s: 0.65 });
    toolRack(k, PI, 1.45, { width: 1.0 });
    wallBench(k, 0.55, 2.0, { level: H1, fab: 1 });
    const wt = pickUpperWindow(b, 2.26);
    spyglass(k, k.P(wt, T.rU - 0.75, H1), k.face(wt) + PI);
    pouf(k, k.P(0, 0.2, H1), { fab: 3 });
    podCluster(k, k.P(0, 0, H1 + 3.0), { n: 3 });
    k.lights.push({ pos: k.P(0, 0, 2.3), intensity: 2.2, distance: 6 }, { pos: k.P(0, 0, H1 + 2.3), intensity: 4, distance: 7 });
  },
  rookery(k, b) { // the skyray rookery: perch trees with nests and eggs, sacks of feed
    const R = k.R, T = b.tower, H1 = T.H1;
    towerLevels(k);
    perchTree(k, k.P(0.4, 0.6), { h: 2.0, nests: 1, seed: 71 });
    for (let i = 0; i < 3; i++) basket(k, k.P(-1.5 - i * 0.4, T.ri + 0.35), { s: 0.9, fill: 'nacre' });
    storage(k, k.P(-2.4, T.ri + 0.4), { n: 2, s: 0.6 });
    perchTree(k, k.P(1.6, 1.2, H1), { h: 2.4, nests: 2, seed: 72 });
    perchTree(k, k.P(0, 0.0, H1), { h: 2.8, nests: 3, seed: 73 });
    basket(k, k.P(2.3, T.rU - 0.6, H1), { s: 1.1, fill: 'podSkin' });
    for (let i = 0; i < 6; i++) { const p = k.P(R() * 6, 0.4 + R() * 0.8, H1); k.put('nacre', new THREE.SphereGeometry(0.05, 8, 6).scale(1, 1.3, 1).translate(0, 0.05, 0), p); }
    podCluster(k, k.P(0, 0, H1 + 3.4), { n: 3 });
    k.lights.push({ pos: k.P(0, 0, 2.3), intensity: 2.2, distance: 6 }, { pos: k.P(0, 0, H1 + 2.4), intensity: 4, distance: 7 });
  },
};

/* ================================================================== the Assembly Bell (jelly 2) */
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// a robe or banner of cloth hanging from a rod: folds across, sway down, a pointed or flared hem
function hangingCloth(k, p, rot, { w = 0.45, h = 1.3, fab = 'teal', point = false, seed = 0 } = {}) {
  const g = new THREE.PlaneGeometry(w, h, 8, Math.max(8, Math.round(h * 6))), pos = g.attributes.position;
  for (let j = 0; j < pos.count; j++) {
    const x = pos.getX(j), y = pos.getY(j), down = (h / 2 - y) / h;
    let yy = y; if (point) yy -= (1 - Math.abs(x) / (w / 2)) * 0.18 * w * (down > 0.97 ? 1 : 0) * 2;
    pos.setX(j, x * (1 + down * 0.1)); pos.setY(j, yy);
    pos.setZ(j, Math.sin(y * 3.2 + seed) * 0.04 * h + Math.sin(x * 22 + seed) * 0.02 * (0.4 + down));
  }
  g.computeVertexNormals();
  k.put(fab, g, p, rot);
  const rod = new THREE.CylinderGeometry(0.022, 0.022, w + 0.14, 6); rod.rotateZ(Math.PI / 2); rod.translate(0, h / 2 + 0.02, 0);
  k.put('rib', rod, p, rot);
  for (const sd of [-1, 1]) { const knob = new THREE.SphereGeometry(0.04, 8, 6); knob.translate(sd * (w / 2 + 0.08), h / 2 + 0.02, 0); k.put('rib', knob, p, rot); }
}
function lectern(k, p, rotY) {
  const g = []; // a curved shell stem with a slanted reading plate
  k.put('rib', tube([V(0, 0, 0), V(0.05, 0.5, 0.02), V(0, 1.0, 0.04)], 0.07, 12, 6, false, (t) => 1.3 - t * 0.6), p, rotY);
  const top = scallop(0.32, 9, 0.9, 0.12); top.rotateX(-0.45); top.translate(0, 1.08, 0.04); tint(top, plateColor(k.R, 0.35));
  k.put('plate', top, p, rotY);
  k.put('nacre', new THREE.CylinderGeometry(0.28, 0.34, 0.08, 20).translate(0, 0.04, 0), p, rotY);
  k.put('pipingGold', new THREE.CylinderGeometry(0.03, 0.03, 0.34, 8).rotateZ(Math.PI / 2).translate(0, 1.13, 0.1), p, rotY);
  k.block(p, 0.4); void g;
}
function gong(k, p, rotY, { r = 0.55 } = {}) {
  const sp = r + 0.18;
  for (const sd of [-1, 1]) k.put('rib', tube([V(sd * sp, 0, 0), V(sd * sp * 1.02, r + 0.5, 0), V(sd * sp * 0.92, 2 * r + 0.55, 0)], 0.05, 10, 6), p, rotY);
  k.put('rib', tube([V(-sp * 0.95, 2 * r + 0.5, 0), V(0, 2 * r + 0.68, 0), V(sp * 0.95, 2 * r + 0.5, 0)], 0.05, 12, 6), p, rotY);
  const disc = new THREE.CylinderGeometry(r, r, 0.04, 32); disc.rotateX(Math.PI / 2); disc.translate(0, r + 0.32, 0);
  k.put('lacquerBronze', disc, p, rotY);
  const boss = new THREE.SphereGeometry(r * 0.25, 16, 8); boss.scale(1, 1, 0.4); boss.translate(0, r + 0.32, 0.03); k.put('nacre', boss, p, rotY);
  const rim = new THREE.TorusGeometry(r, 0.03, 6, 40); rim.translate(0, r + 0.32, 0); k.put('pipingGold', rim, p, rotY);
  k.block(p, sp);
}
function mirror(k, p, rotY) {
  const g = new THREE.CircleGeometry(0.42, 32); g.scale(1, 1.6, 1); g.translate(0, 1.2, 0.02); k.put('water', g, p, rotY);
  const fr = []; for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 2; fr.push(V(Math.cos(a) * 0.46, 1.2 + Math.sin(a) * 0.72, 0)); }
  k.put('rib', tube(fr, 0.045, 60, 6, true), p, rotY);
  k.put('rib', tube([V(-0.25, 0, -0.15), V(-0.2, 0.5, 0), V(0, 0.48, 0)], 0.035, 8, 5), p, rotY);
  k.put('rib', tube([V(0.25, 0, -0.15), V(0.2, 0.5, 0), V(0, 0.48, 0)], 0.035, 8, 5), p, rotY);
  k.block(p, 0.4);
}
// a rack of cloaks along the wall: a rod on two posts with three or four robes hanging from it
function cloakRack(k, th, { n = 4, level = 0 } = {}) {
  const r = k.wallR(th, level + 1.5) - 0.42, p = k.P(th, r, level), rot = k.face(th) + Math.PI;
  const w = n * 0.42;
  for (const sd of [-1, 1]) k.put('rib', tube([V(sd * w / 2, 0, 0), V(sd * w / 2, 1.85, 0)], 0.035, 4, 5), p, rot);
  k.put('rib', tube([V(-w / 2 - 0.05, 1.85, 0), V(w / 2 + 0.05, 1.85, 0)], 0.03, 4, 5), p, rot);
  for (let i = 0; i < n; i++) {
    const x = (i - (n - 1) / 2) * 0.42, fab = k.fab(i + 1), cp = p.clone().add(V(Math.cos(-rot) * x, 1.12, Math.sin(-rot) * x));
    hangingCloth(k, cp, rot, { w: 0.36, h: 1.35, fab, seed: i * 1.7 });
  }
  k.useWall(th - w / 2 / r - 0.08, th + w / 2 / r + 0.08, level, level + 2.0, level);
  k.blockers.push({ ...p, r: w / 2 + 0.1, y: k.b.base + level });
}

const ASSEMBLY = {
  // amphitheatre steps round the pool: [inner radius, outer radius, height]
  tiers: [[6.2, 7.6, 0.42], [7.6, 9.0, 0.84], [9.0, 10.4, 1.26], [10.4, 11.8, 1.68]],
  gallery: 2.1, aisle: 1.6, pool: 3.2,
  dais: { r0: 3.75, r1: 5.85, half: 0.5, h: 0.5 },
};

const RECIPES2 = {
  /* the great hall: tiers of shell seating in a ring round a glowing pool, the voice lens over it,
     a speaker's dais, tall banners between the windows, a ribbed vault overhead */
  assembly(k, b) {
    const A = ASSEMBLY, R = k.R, base = b.base;
    const wallAt = (th, y) => k.wallR(th, y) - 0.06;
    const aisleTh = (r) => (A.aisle / r);
    const tierH = (d) => { for (const [r0, r1, h] of A.tiers) if (d >= r0 && d < r1) return h; return d >= A.tiers[A.tiers.length - 1][1] ? A.gallery : null; };
    // ---- tiers: top, front riser, aisle-side faces; a rolled pearl lip on every step
    const ringSlab = (r0, r1, h, mat) => {
      const nu = 160;
      k.add(mat, gridGeometry(nu, 2, (u, v) => { const r = lerp(r0, r1, v), a = aisleTh(r) + 0.01; return k.P(lerp(a, Math.PI * 2 - a, u), r, h); }, { flip: false }));
      k.add('body', gridGeometry(nu, 1, (u, v) => { const a = aisleTh(r0) + 0.01; return k.P(lerp(a, Math.PI * 2 - a, u), r0, lerp(0, h, v)); }, { flip: true }));
      for (const sd of [-1, 1]) k.add('body', gridGeometry(4, 1, (u, v) => { const r = lerp(r0, r1, u), a = sd * (aisleTh(r) + 0.01); return k.P(a, r, lerp(0, h, v)); }, { flip: sd > 0 }));
      const lip = []; for (let i = 0; i <= 120; i++) { const a0 = aisleTh(r0) + 0.01; lip.push(k.P(lerp(a0, Math.PI * 2 - a0, i / 120), r0 + 0.03, h - 0.02)); }
      k.add('rib', tube(lip, 0.045, 240, 6));
    };
    A.tiers.forEach(([r0, r1, h], i) => ringSlab(r0, r1, h, i % 2 ? 'nacreLight' : 'lacquer'));
    // the gallery: from the top step to the wall
    { const r0 = A.tiers[A.tiers.length - 1][1], h = A.gallery;
      k.add('floor', gridGeometry(200, 3, (u, v) => { const a = aisleTh(r0) + 0.01, th = lerp(a, Math.PI * 2 - a, u); return k.P(th, lerp(r0, wallAt(th, h + 0.3) + 0.05, v), h); }, { flip: false }));
      k.add('body', gridGeometry(200, 1, (u, v) => { const a = aisleTh(r0) + 0.01; return k.P(lerp(a, Math.PI * 2 - a, u), r0, lerp(0, h, v)); }, { flip: true }));
      for (const sd of [-1, 1]) k.add('body', gridGeometry(4, 1, (u, v) => { const r = lerp(r0, wallAt(sd, h) + 0.05, u), a = sd * (aisleTh(r) + 0.01); return k.P(a, r, lerp(0, h, v)); }, { flip: sd > 0 }));
      // a low rail along the gallery's edge, open at the aisle
      const rail = []; for (let i = 0; i <= 160; i++) { const a0 = aisleTh(r0) + 0.04; rail.push(k.P(lerp(a0, Math.PI * 2 - a0, i / 160), r0 + 0.12, h + 0.62)); }
      k.add('rib', tube(rail, 0.04, 320, 5));
      for (let i = 0; i <= 40; i++) { const a0 = aisleTh(r0) + 0.04, th = lerp(a0, Math.PI * 2 - a0, i / 40); k.add('rib', tube([k.P(th, r0 + 0.12, h), k.P(th, r0 + 0.12, h + 0.62)], 0.03, 2, 4)); }
    }
    // ---- cushions on every step, each tier its own colour
    const cushion = new THREE.SphereGeometry(0.3, 8, 4); cushion.scale(1, 0.24, 0.72); cushion.translate(0, 0.07, 0);
    A.tiers.forEach(([r0, , h], i) => {
      const r = r0 + 0.42, a0 = aisleTh(r) + 0.12, n = Math.floor(((Math.PI * 2 - 2 * a0) * r) / 0.92);
      for (let j = 0; j <= n; j++) { const th = lerp(a0, Math.PI * 2 - a0, j / n); if (Math.abs(wrapA(th - Math.PI)) * r < 1.4 && i === 0) continue; k.put(k.fab(i + (j % 7 === 0 ? 2 : 0)), cushion.clone(), k.P(th, r, h), k.face(th)); }
    });
    // an aisle runner from the door to the pool
    { const len = k.wallR(0, 0.1) - A.pool - 0.4, g = new THREE.PlaneGeometry(2.0, len, 2, 12); g.rotateX(-Math.PI / 2); g.translate(0, 0.03, -(A.pool + 0.2 + len / 2));
      k.put('gold', g, k.P(0, 0), b.yaw + Math.PI); }
    // ---- the pool: a nacre basin with a glowing surface, and a rolled rim
    const c = k.P(0, 0);
    { const prof = [[A.pool - 0.25, 0.05], [A.pool * 0.6, -0.35], [0, -0.45]].map(([r, y]) => new THREE.Vector2(r, y));
      const basinG = new THREE.LatheGeometry(prof, 48); basinG.translate(c.x, c.y + 0.3, c.z); k.add('nacre', basinG);
      const water = new THREE.CircleGeometry(A.pool - 0.2, 48); water.rotateX(-Math.PI / 2); water.translate(c.x, c.y + 0.2, c.z); k.add('water', water);
      const rim = new THREE.TorusGeometry(A.pool, 0.2, 10, 64); rim.rotateX(Math.PI / 2); rim.translate(c.x, c.y + 0.32, c.z); k.add('nacre', rim);
      const wall = new THREE.CylinderGeometry(A.pool + 0.12, A.pool + 0.16, 0.32, 64, 1, true); wall.translate(c.x, c.y + 0.16, c.z); k.add('body', wall);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.3; k.glow(c.clone().add(V(Math.sin(a) * 1.6, 0.35, Math.cos(a) * 1.6)), new THREE.Color(0.3, 1.0, 0.85), 0.9, 0.5); }
      k.blockers.push({ x: c.x, z: c.z, r: A.pool + 0.35, y: base });
    }
    // ---- the voice lens hanging over the pool: a great clear lens in a pearl ring, a glowing heart,
    // concentric bronze rings, cables up to the crown
    { const y = 8.6, lc = c.clone().setY(base + y);
      const lens = new THREE.SphereGeometry(1.7, 40, 16); lens.scale(1, 0.22, 1); lens.translate(lc.x, lc.y, lc.z); k.add('glass', lens);
      for (const [rr, w, mat] of [[1.75, 0.13, 'rib'], [1.25, 0.035, 'lacquerBronze'], [0.85, 0.035, 'lacquerBronze'], [0.45, 0.03, 'pipingGold']]) { const t = new THREE.TorusGeometry(rr, w, 8, 64); t.rotateX(Math.PI / 2); t.translate(lc.x, lc.y, lc.z); k.add(mat, t); }
      const heart = new THREE.SphereGeometry(0.32, 24, 16); heart.translate(lc.x, lc.y, lc.z); k.add('egg', heart);
      k.glow(lc, new THREE.Color(1.0, 0.7, 0.4), 1.2, 0.7);
      const top = b.car.S(0, 0.004, -0.4);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const q = lc.clone().add(V(Math.sin(a) * 1.75, 0, Math.cos(a) * 1.75)); k.add('metal', tube([q, q.clone().lerp(top, 0.5).add(V(0, 0.4, 0)), top], 0.02, 8, 3)); }
      // spokes in the lens
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; k.add('lacquerBronze', tube([lc.clone().add(V(Math.sin(a) * 0.45, 0, Math.cos(a) * 0.45)), lc.clone().add(V(Math.sin(a) * 1.72, 0, Math.cos(a) * 1.72))], 0.025, 3, 4)); }
    }
    // ---- the speaker's dais at the back of the pool: a raised half-moon with two steps and a lectern
    { const D = A.dais;
      k.add('lacquer', gridGeometry(40, 2, (u, v) => k.P(Math.PI + lerp(-D.half, D.half, u), lerp(D.r0, D.r1, v), D.h), { flip: false }));
      k.add('body', gridGeometry(40, 1, (u, v) => k.P(Math.PI + lerp(-D.half, D.half, u), D.r0, lerp(0, D.h, v)), { flip: true }));
      for (const sd of [-1, 1]) k.add('body', gridGeometry(4, 1, (u, v) => k.P(Math.PI + sd * D.half, lerp(D.r0, D.r1, u), lerp(0, D.h, v)), { flip: sd < 0 }));
      const lip = []; for (let i = 0; i <= 30; i++) lip.push(k.P(Math.PI + lerp(-D.half, D.half, i / 30), D.r0 + 0.03, D.h - 0.02)); k.add('rib', tube(lip, 0.05, 60, 6));
      lectern(k, k.P(Math.PI, D.r0 + 0.7, D.h), k.face(Math.PI) + Math.PI);
      k.blockers[k.blockers.length - 1].y = base + D.h;
      // banners on tall poles either side
      for (const sd of [-1, 1]) {
        const pp = k.P(Math.PI + sd * (D.half - 0.08), D.r1 - 0.35, D.h);
        k.add('rib', tube([pp, pp.clone().add(V(0, 4.2, 0))], 0.05, 4, 6));
        k.add('rib', new THREE.SphereGeometry(0.11, 10, 8).translate(pp.x, pp.y + 4.28, pp.z));
        hangingCloth(k, pp.clone().add(V(0, 2.95, 0)), k.face(Math.PI) + Math.PI, { w: 0.75, h: 2.3, fab: sd > 0 ? 'teal' : 'gold', point: true, seed: sd });
        k.blockers.push({ ...pp, r: 0.25, y: base + D.h });
      }
      k.glow(k.P(Math.PI, D.r0 + 0.7, D.h + 1.25), new THREE.Color(1.0, 0.65, 0.35), 0.4, 0.6);
    }
    // ---- banners between the high windows, a ring of sconces along the gallery wall
    const ops = b.openings.filter((o) => o.type === 'round');
    const gaps = ops.map((o) => o.th).sort((x, y) => x - y);
    for (let i = 0; i < gaps.length - 1; i += 1) {
      const th = (gaps[i] + gaps[i + 1]) / 2, y = 6.4;
      const p = k.P(th, wallAt(th, y) - 0.2, y);
      hangingCloth(k, p, k.face(th) + Math.PI, { w: 1.0, h: 3.4, fab: ['teal', 'violet', 'gold', 'plum'][i % 4], point: true, seed: i });
    }
    for (let i = 0; i < 12; i++) { const th = 0.55 + (i / 11) * (Math.PI * 2 - 1.1); sconce(k, th, 1.5, A.gallery); }
    for (const th of [-0.5, 0.5]) sconce(k, th, 2.4, 0);
    // ---- the vault: great meridian ribs from the gallery to the crown, two ring rafters
    const opAt = (th, y) => b.openings.some((op) => { const d = Math.abs(wrapA(th - op.th)) * b.car.radiusAt(op.th, 1.2); return op.type === 'round' ? Math.hypot(d, y - op.y) < op.r + 0.35 : d < op.w + 0.35 && y < op.top + 0.35; });
    for (let j = 0; j < 16; j++) {
      const th = (j / 16) * Math.PI * 2 + Math.PI / 16; let run = [];
      const flush = () => { if (run.length > 3) k.add('ribDark', tube(run, 0.2, run.length * 2, 8, false, (t) => 0.75 + 0.5 * Math.sin(t * Math.PI))); run = []; };
      for (let i = 0; i <= 60; i++) { const t = lerp(b.car.tAtY(A.gallery + 0.1), 0.01, i / 60), p = b.car.S(th, t, -0.3); if (opAt(th, p.y - base)) { flush(); continue; } run.push(p); }
      flush();
    }
    for (const y of [11.6, 14.6]) { const ring = []; const t = b.car.tAtY(y); for (let i = 0; i < 96; i++) ring.push(b.car.S((i / 96) * Math.PI * 2, t, -0.32)); k.add('ribDark', tube(ring, 0.16, 192, 8, true)); }
    // ---- clusters of lamp pods hanging over the tiers
    for (let i = 0; i < 5; i++) { const th = 0.9 + i * 1.12; podCluster(k, k.P(th, 8.6, 7.2), { n: 4, drop: 1.6, spread: 0.6 }); }
    // ---- planters and urns at the aisle mouth, a few scroll stands on the gallery
    for (const sd of [-1, 1]) { plant(k, k.P(sd * 0.32, A.tiers[0][0] - 0.6), 1.1); }
    for (let i = 0; i < 6; i++) { const th = 0.9 + i * 0.9 + R() * 0.2, r = wallAt(th, A.gallery + 0.6) - 0.6; storage(k, k.P(th, r, A.gallery), { n: 1, s: 0.6 }); k.blockers[k.blockers.length - 1].y = base + A.gallery; }
    // ---- light: one high over the pool, one on the dais
    k.lights.push({ pos: k.P(0, 0, 7.2), intensity: 70, distance: 30 }, { pos: k.P(Math.PI, A.dais.r0 + 0.8, 3.2), intensity: 6, distance: 10 });
    // ---- walking: the tiers, the gallery and the dais are floors; the pool rim is a blocker (above)
    k.nav = {
      surface: (x, z) => {
        const L = b.local(x, z);
        if (L.d > b.car.radiusAt(L.th, 1) - 0.1) return null;
        const D = A.dais;
        if (L.d > D.r0 && L.d < D.r1 && Math.abs(wrapA(L.th - Math.PI)) < D.half) return base + D.h;
        if (Math.abs(wrapA(L.th)) * L.d < A.aisle) return null;
        const h = tierH(L.d); return h === null ? null : base + h;
      },
      blocked: () => false,
    };
  },

  speaker(k, b) { // the Speaker's Spire: a robing room below; up top a speaking balcony with a lectern and a gong
    const R = k.R, T = b.tower, H1 = T.H1;
    towerLevels(k);
    const tc = k.P(0, 0.25);
    table(k, tc, { r: 0.55, fruit: false, seed: 81 });
    for (let i = 0; i < 4; i++) item(k, tc.clone().add(V((R() - 0.5) * 0.5, 0.74, (R() - 0.5) * 0.5)), R() * 6, 'scrolls');
    mirror(k, k.P(-1.9, T.ri + 0.45), k.face(-1.9) + Math.PI);
    storage(k, k.P(-1.2, T.ri + 0.4), { n: 2, s: 0.6 });
    const wt = pickUpperWindow(b, 0.3);
    lectern(k, k.P(wt, T.rU - 1.1, H1), k.face(wt) + Math.PI); k.blockers[k.blockers.length - 1].y = b.base + H1;
    gong(k, k.P(wt + 1.9, T.rU - 0.9, H1), k.face(wt + 1.9) + Math.PI, { r: 0.5 }); k.blockers[k.blockers.length - 1].y = b.base + H1;
    const okTh = (th) => b.frac(th) > 1 || b.frac(th) < T.holeF;
    if (okTh(wt - 1.4) && okTh(wt - 0.9)) shelfArc(k, wt - 1.45, wt - 0.85, [0.7, 1.3], { level: H1, goods: 'scrolls', depth: 0.3 });
    pouf(k, k.P(0, 0.4, H1), { fab: 2 });
    hangingCloth(k, k.P(wt, T.rU - 0.35, H1 + 2.2), k.face(wt) + Math.PI, { w: 0.7, h: 1.2, fab: 'teal', point: true });
    podCluster(k, k.P(0, 0, H1 + 3.4), { n: 4 });
    k.lights.push({ pos: k.P(0, 0, 2.3), intensity: 2.4, distance: 6 }, { pos: k.P(0, 0, H1 + 2.6), intensity: 4, distance: 8 });
  },
  cloakroom(k, b) { // the Cloak Pod: racks of robes for members, benches to change on, a long mirror
    const R = k.R, flip = R() < 0.5 ? 1 : -1;
    cloakRack(k, Math.PI, { n: 5 });
    cloakRack(k, flip * 2.2, { n: 3 });
    wallBench(k, -flip * 1.55, -flip * 2.35, { fab: 1 });
    mirror(k, k.wall(flip * 1.35, 0.4).p, k.face(flip * 1.35));
    for (let i = 0; i < 3; i++) basket(k, k.P(-flip * (2.75 + i * 0.22), k.wallR(2.75) - 0.5 - (i % 2) * 0.35), { s: 0.9, fill: ['podSkin', 'glowTeal', 'nacre'][i] });
    storage(k, k.wall(0.62, 0.55).p, { n: 2, s: 0.7 }); plant(k, k.wall(-0.62, 0.45).p, 0.8);
    rug(k, k.P(0, 0.4), 1.5);
    hangingPod(k, k.P(Math.PI, 1.0, 2.7), { cord: 2.0, r: 0.15 });
    sconce(k, flip * 1.95, 2.2); sconce(k, -flip * 1.0, 2.15);
    lightsDome(k, b, k.P(Math.PI, k.wallR(Math.PI) - 1.4, 2.2));
  },
  greeting(k, b) { // the Greeting Pod: a welcome counter, a ring of seats for waiting, refreshments
    const R = k.R;
    counter(k, Math.PI - 0.7, Math.PI + 0.7, k.wallR(Math.PI) - 1.45);
    pouf(k, k.P(Math.PI, k.wallR(Math.PI) - 0.65), { r: 0.3, fab: 3 });
    const tc = k.P(0.3, 0.9);
    table(k, tc, { r: 0.5, h: 0.5, seed: 91 }); seatsAround(k, tc, 3, 1.05, R(), 0); rug(k, tc, 1.6);
    for (const sd of [-1, 1]) plant(k, k.wall(sd * 0.6, 0.45).p, 0.9);
    shelfArc(k, 1.6, 2.15, [0.9, 1.5], { goods: 'jars' });
    hangingCloth(k, k.P(Math.PI, k.wallR(Math.PI, 2.2) - 0.2, 2.25), k.face(Math.PI) + Math.PI, { w: 1.1, h: 0.8, fab: 'gold', point: true });
    podCluster(k, k.P(0, 0, 3.0), { n: 5, spread: 0.6 });
    sconce(k, 2.4, 2.1); sconce(k, -2.4, 2.1);
    lightsDome(k, b, k.P(Math.PI, k.wallR(Math.PI) - 1.5, 2.2));
  },
  scribes(k, b) { // the Scribes' Room: rows of writing desks, walls of scroll shelves
    const R = k.R;
    for (const sd of [-1, 1]) for (let i = 0; i < 2; i++) {
      const th = sd * (1.55 + i * 0.75), dk = k.wall(th, 0.95, 0, 0.8);
      table(k, dk.p, { r: 0.42, h: 0.72, fruit: false, seed: 101 + i });
      for (let j = 0; j < 3; j++) item(k, dk.p.clone().add(V((R() - 0.5) * 0.35, 0.72, (R() - 0.5) * 0.35)), R() * 6, j ? 'scrolls' : 'jars');
      const sp = k.P(th, k.wallR(th) - 1.75); shellSeat(k, sp, Math.atan2(dk.p.x - sp.x, dk.p.z - sp.z), { fab: i + (sd > 0 ? 0 : 2), s: 0.8 });
      sconce(k, th, 2.0);
    }
    shelfArc(k, Math.PI - 0.55, Math.PI + 0.55, [0.6, 1.15, 1.7, 2.25], { goods: 'scrolls' });
    shelfArc(k, 0.75, 1.15, [0.9, 1.5], { goods: 'scrolls' }); shelfArc(k, -0.75, -1.15, [0.9, 1.5], { goods: 'jars' });
    hangingParts(k, k.P(Math.PI, 1.6), { n: 4, spread: 1.2, low: 2.5 });
    k.lights.push({ pos: k.P(0, 0.4, 3.0), intensity: 6, distance: 10 }, { pos: k.P(Math.PI, 2.0, 2.2), intensity: 1.8, distance: 5 });
  },
  archive(k, b) { // the Record Tower: a reading table below, shelves of records round the top floor
    const R = k.R, T = b.tower, H1 = T.H1;
    towerLevels(k);
    const tc = k.P(0, 0.2);
    table(k, tc, { r: 0.55, fruit: false, seed: 111 });
    for (let i = 0; i < 5; i++) item(k, tc.clone().add(V((R() - 0.5) * 0.6, 0.74, (R() - 0.5) * 0.6)), R() * 6, 'scrolls');
    shellSeat(k, k.P(PI * 0.85, 1.3), k.face(PI * 0.85) + PI, { fab: 2, s: 0.85 });
    storage(k, k.P(-1.7, T.ri + 0.4), { n: 3, s: 0.6 });
    const okTh = (th) => b.frac(th) > 1 || b.frac(th) < T.holeF - 0.04;
    const arcs = [[0.35, 0.95], [1.05, 1.65], [1.8, 2.4], [2.5, 3.05]].filter(([a, c]) => okTh(a) && okTh(c) && okTh((a + c) / 2));
    for (const [a, c] of arcs) shelfArc(k, a, c, [0.6, 1.15, 1.7, 2.25], { level: H1, goods: 'scrolls', depth: 0.3 });
    pouf(k, k.P(0, 0.3, H1), { fab: 1 });
    podCluster(k, k.P(0, 0, H1 + 3.0), { n: 3 });
    k.lights.push({ pos: k.P(0, 0, 2.3), intensity: 2.4, distance: 6 }, { pos: k.P(0, 0, H1 + 2.4), intensity: 4, distance: 7 });
  },
  council(k, b) { // the Council Pod: a round table for the elders of the Assembly, a staff of office
    const R = k.R;
    const tc = k.P(0, 0.4);
    table(k, tc, { r: 0.95, fruit: false, seed: 121 }); seatsAround(k, tc, 6, 1.55, R(), 0); rug(k, tc, 2.3);
    for (let i = 0; i < 6; i++) item(k, tc.clone().add(V((R() - 0.5) * 1.0, 0.74, (R() - 0.5) * 1.0)), R() * 6, i % 2 ? 'scrolls' : 'curios');
    { const sp = k.wall(Math.PI, 0.5).p; k.add('rib', tube([sp, sp.clone().add(V(0, 2.1, 0))], 0.05, 6, 6)); k.add('egg', new THREE.SphereGeometry(0.13, 16, 12).translate(sp.x, sp.y + 2.22, sp.z)); k.glow(sp.clone().add(V(0, 2.22, 0)), new THREE.Color(1, 0.6, 0.3), 0.35, 0.6); k.block(sp, 0.3); }
    shelfArc(k, 1.6, 2.2, [0.9, 1.5, 2.05], { goods: 'scrolls' }); shelfArc(k, -1.6, -2.2, [0.9, 1.5], { goods: 'curios' });
    plant(k, k.wall(0.62, 0.45).p, 0.8); storage(k, k.wall(-0.62, 0.55).p, { n: 2, s: 0.7 });
    podCluster(k, k.P(0, 0.4, 3.2), { n: 5, spread: 0.55 });
    lightsDome(k, b, k.P(Math.PI, k.wallR(Math.PI) - 1.6, 2.3));
  },
};
Object.assign(RECIPES, RECIPES2);

// the upper-floor window nearest to `want` that isn't over the stairwell
function pickUpperWindow(b, want) {
  const T = b.tower, ok = (th) => { const f = b.frac(th); return f > 1 || f < T.holeF - 0.05; };
  const ups = b.windows.filter((w) => w.y > T.H1 + 1 && w.y < T.H1 + 2.5).map((w) => w.th).filter(ok);
  if (!ups.length) return want;
  return ups.reduce((a, th) => (Math.abs(Math.atan2(Math.sin(th - want), Math.cos(th - want))) < Math.abs(Math.atan2(Math.sin(a - want), Math.cos(a - want))) ? th : a));
}
