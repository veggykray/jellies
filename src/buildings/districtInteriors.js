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
import { tube, tint } from '../util.js';

const PI = Math.PI;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** build the interior for a district building; returns { group, blockers, lights, update, stats } */
export function buildDistrictInterior(b) {
  const k = new RoomKit(b, b.spec.seed * 7 + 3);
  shellRoom(k, { wallTop: b.spec.type === 'tower' ? b.tower.H1 + 2.6 : b.spec.type === 'hall' ? 2.5 : 2.55 });
  const recipe = RECIPES[b.spec.fn] || RECIPES.single;
  recipe(k, b);
  // the lived-in layer: clutter, wall decor and hanging things that suit the building's function
  k.dressing = dressRoom(k);
  return k.finish();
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

// the upper-floor window nearest to `want` that isn't over the stairwell
function pickUpperWindow(b, want) {
  const T = b.tower, ok = (th) => { const f = b.frac(th); return f > 1 || f < T.holeF - 0.05; };
  const ups = b.windows.filter((w) => w.y > T.H1 + 1 && w.y < T.H1 + 2.5).map((w) => w.th).filter(ok);
  if (!ups.length) return want;
  return ups.reduce((a, th) => (Math.abs(Math.atan2(Math.sin(th - want), Math.cos(th - want))) < Math.abs(Math.atan2(Math.sin(a - want), Math.cos(a - want))) ? th : a));
}
