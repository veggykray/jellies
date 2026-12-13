// What's inside each district building, chosen by its function (spec.fn). Every room is furnished
// from the interior kit (src/buildings/interiorKit.js); the building's seed varies colours, clutter
// and small layout choices, so no two rooms are the same. Angles are measured from the front door
// (th = 0) round the room; th = PI is the back wall.
import * as THREE from 'three';
import {
  RoomKit, shellRoom, shellRoomSteps, towerLevels, podBed, cradle, shellSeat, pouf, table, longTable, shelfArc, item,
  hangingPod, podCluster, sconce, rug, plant, storage, workbench, toolRack, hangingParts, hearth, hangingFood,
  counter, basket, loom, mobile, starLens, starCharts, greatLamp, perchTree, wallBench, spyglass, basin, scallop,
} from './interiorKit.js';
import { plateColor } from '../materials/chitin.js';
import { spiralLift, WALL } from './districtBuilding.js';
import { dressRoom } from './roomDressing.js';
import { tube, tint, gridGeometry, lerp, clamp } from '../util.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { softBox } from './softFurnishings.js';
import { gardenMaterials, sproutGeometry, hatchlingGeometry } from '../garden.js';

const PI = Math.PI;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** build the interior for a district building; returns { group, blockers, lights, update, stats } */
export function buildDistrictInterior(b) {
  const it = buildDistrictInteriorSteps(b);
  let r; while (!(r = it.next()).done);
  return r.value;
}

/** the same, in slices (round 7): a generator that yields between pieces of work, so the interior
 *  manager can spread a big room (the Spiral Temple) over several frames instead of one long hitch.
 *  Recipes may be generators too (yield inside them to slice further). */
export function* buildDistrictInteriorSteps(b) {
  const k = new RoomKit(b, b.spec.seed * 7 + 3);
  const big = b.spec.fn === 'assembly' || b.spec.fn === 'temple';
  yield* shellRoomSteps(k, { wallTop: b.spec.fn === 'assembly' ? 6.2 : b.spec.type === 'tower' ? b.tower.H1 + 2.6 : b.spec.type === 'hall' ? 2.5 : 2.55 });
  const recipe = RECIPES[b.spec.fn] || RECIPES.single;
  const r = recipe(k, b);
  if (r && typeof r.next === 'function') yield* r;
  yield;
  // the lived-in layer: clutter, wall decor and hanging things that suit the building's function
  // (the Assembly Hall is dressed by its own recipe: its floor is all tiers)
  if (!big) { k.dressing = dressRoom(k); yield; }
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
  *assembly(k, b) { // round 8: a generator, yielding between sections (it was one ~76 ms slice)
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
    for (const [i, [r0, r1, h]] of A.tiers.entries()) { ringSlab(r0, r1, h, i % 2 ? 'nacreLight' : 'lacquer'); yield; }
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
    yield;
    // ---- cushions on every step, each tier its own colour
    const cushion = new THREE.SphereGeometry(0.3, 8, 4); cushion.scale(1, 0.24, 0.72); cushion.translate(0, 0.07, 0);
    A.tiers.forEach(([r0, , h], i) => {
      const r = r0 + 0.42, a0 = aisleTh(r) + 0.12, n = Math.floor(((Math.PI * 2 - 2 * a0) * r) / 0.92);
      for (let j = 0; j <= n; j++) { const th = lerp(a0, Math.PI * 2 - a0, j / n); if (Math.abs(wrapA(th - Math.PI)) * r < 1.4 && i === 0) continue; k.put(k.fab(i + (j % 7 === 0 ? 2 : 0)), cushion.clone(), k.P(th, r, h), k.face(th)); }
    });
    // an aisle runner from the door to the pool
    { const len = k.wallR(0, 0.1) - A.pool - 0.4, g = new THREE.PlaneGeometry(2.0, len, 2, 12); g.rotateX(-Math.PI / 2); g.translate(0, 0.03, -(A.pool + 0.2 + len / 2));
      k.put('gold', g, k.P(0, 0), b.yaw + Math.PI); }
    yield;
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
    yield;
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
    yield;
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
    yield;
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
    yield;
    // ---- the vault: great meridian ribs from the gallery to the crown, two ring rafters
    const opAt = (th, y) => b.openings.some((op) => { const d = Math.abs(wrapA(th - op.th)) * b.car.radiusAt(op.th, 1.2); return op.type === 'round' ? Math.hypot(d, y - op.y) < op.r + 0.35 : d < op.w + 0.35 && y < op.top + 0.35; });
    for (let j = 0; j < 16; j++) {
      const th = (j / 16) * Math.PI * 2 + Math.PI / 16; let run = [];
      const flush = () => { if (run.length > 3) k.add('ribDark', tube(run, 0.2, run.length * 2, 8, false, (t) => 0.75 + 0.5 * Math.sin(t * Math.PI))); run = []; };
      for (let i = 0; i <= 60; i++) { const t = lerp(b.car.tAtY(A.gallery + 0.1), 0.01, i / 60), p = b.car.S(th, t, -0.3); if (opAt(th, p.y - base)) { flush(); continue; } run.push(p); }
      flush();
    }
    for (const y of [11.6, 14.6]) { const ring = []; const t = b.car.tAtY(y); for (let i = 0; i < 96; i++) ring.push(b.car.S((i / 96) * Math.PI * 2, t, -0.32)); k.add('ribDark', tube(ring, 0.16, 192, 8, true)); }
    yield;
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
Object.assign(RECIPES, RECIPES2, RECIPES3(), RECIPES4(), RECIPES5(), RECIPES6());

// the upper-floor window nearest to `want` that isn't over the stairwell
function pickUpperWindow(b, want) {
  const T = b.tower, ok = (th) => { const f = b.frac(th); return f > 1 || f < T.holeF - 0.05; };
  const ups = b.windows.filter((w) => w.y > T.H1 + 1 && w.y < T.H1 + 2.5).map((w) => w.th).filter(ok);
  if (!ups.length) return want;
  return ups.reduce((a, th) => (Math.abs(Math.atan2(Math.sin(th - want), Math.cos(th - want))) < Math.abs(Math.atan2(Math.sin(a - want), Math.cos(a - want))) ? th : a));
}

/* ======================================================================= jelly 3: the Temple of the Tide */

/** a hanging censer: a chain from above, a pierced shell cage round a bowl of glowing coals (subtle glow) */
function censer(k, p, top, { s = 1 } = {}) {
  k.add('metal', tube([top, p.clone().add(V(0, 0.42 * s, 0))], 0.012, 2, 3));
  const c = p.clone();
  // the bowl and its coals (dark crusts with glowing cracks: a shape, not a blob)
  const bowl = new THREE.SphereGeometry(0.2 * s, 14, 7, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2); bowl.translate(c.x, c.y, c.z); k.add('lacquerBronze', bowl);
  const coals = new THREE.CircleGeometry(0.17 * s, 14); coals.rotateX(-Math.PI / 2); coals.translate(c.x, c.y - 0.03 * s, c.z); k.add('fire', coals);
  // the cage: ribs from the rim up to a knob, two hoops
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, q = (r, y) => c.clone().add(V(Math.sin(a) * r * s, y * s, Math.cos(a) * r * s));
    k.add('rib', tube([q(0.2, 0), q(0.22, 0.14), q(0.14, 0.3), q(0.02, 0.4)], 0.012, 6, 3));
  }
  for (const [r, y] of [[0.21, 0.02], [0.19, 0.18]]) { const t = new THREE.TorusGeometry(r * s, 0.014, 4, 18); t.rotateX(Math.PI / 2); t.translate(c.x, c.y + y * s, c.z); k.add('rib', t); }
  const knob = new THREE.SphereGeometry(0.04 * s, 8, 6); knob.translate(c.x, c.y + 0.42 * s, c.z); k.add('lacquerBronze', knob);
  k.glow(c.clone().add(V(0, 0.08, 0)), new THREE.Color(1.0, 0.5, 0.2), 0.3 * s, 0.4);
}

/** a fresco: a curved patch of glowing vein pattern laid on the inside of the shell */
function fresco(k, th0, th1, y0, y1) {
  const b = k.b, car = b.car;
  k.add('fresco', gridGeometry(14, 10, (u, v) => car.S(lerp(th0, th1, u) + b.yaw * 0, car.tAtY(lerp(y1, y0, v)), -WALL - 0.035), { flip: false }));
  // a thin pearl frame round it
  const edge = []; for (const [u0, v0, u1, v1] of [[0, 0, 1, 0], [1, 0, 1, 1], [1, 1, 0, 1], [0, 1, 0, 0]]) for (let i = 0; i <= 8; i++) { const u = lerp(u0, u1, i / 8), v = lerp(v0, v1, i / 8); edge.push(car.S(lerp(th0, th1, u), car.tAtY(lerp(y1, y0, v)), -WALL - 0.05)); }
  k.add('rib', tube(edge, 0.025, edge.length * 2, 4));
}

/** a shrine alcove on the wall: a pointed shell arch, a small figure on a plinth, an offering pod, a cushion */
function alcove(k, th, level) {
  const b = k.b, car = b.car, ro = k.wallR(th, level + 1);
  const arch = []; for (let i = 0; i <= 20; i++) { const a = (i / 20) * Math.PI, x = Math.cos(a) * 0.55, y = Math.sin(a) ** 0.7 * 1.9; arch.push(car.S(th + x / ro, car.tAtY(level + 0.05 + y), -WALL - 0.04)); }
  k.add('rib', tube(arch, 0.06, 40, 6));
  // the niche's back: a darker inlay of fresco
  k.add('fresco', gridGeometry(8, 8, (u, v) => { const x = (u - 0.5) * 1.0, top = Math.sqrt(Math.max(0, 1 - (2 * x / 1.1) ** 2)) ** 0.7 * 1.85; return car.S(th + x / ro, car.tAtY(level + 0.05 + (1 - v) * top), -WALL - 0.03); }, { flip: false }));
  const p = k.P(th, ro - 0.32, level);
  k.add('lacquer', new THREE.CylinderGeometry(0.2, 0.24, 0.55, 14).translate(p.x, p.y + 0.275, p.z));
  // the figure: a stack of smooth pearl forms (a little tide spirit)
  for (const [r, y] of [[0.13, 0.68], [0.1, 0.86], [0.075, 1.0]]) k.add('pearl', new THREE.SphereGeometry(r, 14, 10).translate(p.x, p.y + y, p.z));
  const pod = k.P(th, ro - 0.75, level);
  k.add('egg', new THREE.SphereGeometry(0.09, 14, 10).translate(pod.x, pod.y + 0.12, pod.z));
  k.add('nacre', new THREE.TorusGeometry(0.1, 0.025, 6, 16).rotateX(Math.PI / 2).translate(pod.x, pod.y + 0.05, pod.z));
  k.glow(pod.clone().add(V(0, 0.15, 0)), new THREE.Color(1.0, 0.6, 0.3), 0.22, 0.45);
  k.blockers.push({ x: p.x, z: p.z, r: 0.35, y: b.base + level });
}

function RECIPES3() { return {
  /* the Spiral Temple: a wide ramp winding 2.4 turns up the wall past shrine alcoves and frescos, censers
     hanging in the open middle, a tide font on the ground, and the altar on the top floor under a lens */
  *temple(k, b) {
    const T = b.tower, S = T.spiral, H1 = T.H1, base = b.base, R = k.R;
    const nA = Math.round(S.turns * 72);
    const at = (i) => { const f = i / nA; return { f, th: S.a0 + f * T.sweep, h: T.hAt(f) }; };
    // ---- the ramp: top (shell lacquer, landings paved), underside, inner fascia, rolled lip, handrail
    const top = [], land = [];
    for (let i = 0; i < nA; i++) {
      const A = at(i), B = at(i + 1), isLand = S.landings.some((L) => Math.abs((A.f + B.f) / 2 - L) < S.landHalf);
      const g = gridGeometry(1, 3, (u, v) => { const P = u < 0.5 ? A : B, ro = T.roAt(P.h); return k.P(P.th, lerp(T.ri, ro, v), P.h + 0.01); }, { flip: true });
      (isLand ? land : top).push(g);
    }
    for (const g of top) k.add('nacreLight', g);
    for (const g of land) k.add('floor', g);
    k.add('lacquer', gridGeometry(nA, 3, (u, v) => { const P = at(Math.round(u * nA)), ro = T.roAt(P.h); return k.P(P.th, lerp(T.ri, ro, v), P.h - 0.22 - 0.1 * Math.sin(v * Math.PI)); }));
    k.add('body', gridGeometry(nA, 1, (u, v) => { const P = at(Math.round(u * nA)); return k.P(P.th, T.ri, P.h - lerp(0.25, 0, v)); }, { flip: true }));
    const lip = [], hand = [];
    for (let i = 0; i <= nA; i++) { const P = at(i); lip.push(k.P(P.th, T.ri + 0.03, P.h - 0.02)); if (P.f > 0.02) hand.push(k.P(P.th, T.ri + 0.06, P.h + 1.0)); }
    k.add('rib', tube(lip, 0.06, nA * 2, 6)); k.add('rib', tube(hand, 0.04, nA * 2, 6));
    for (let i = 4; i < nA; i += 6) { const P = at(i); k.add('rib', tube([k.P(P.th, T.ri + 0.06, P.h), k.P(P.th, T.ri + 0.06, P.h + 1.0)], 0.025, 2, 4)); }
    yield;
    // ---- the altar floor at the top: open where the ramp comes up through it, railed round the opening
    const inHole = (th, r) => r > T.ri - 0.18 && T.topAt(th) > H1 - 2.2 && T.topAt(th) < H1 - 0.05;
    const floorFn = (y) => (u, v) => k.P(u * Math.PI * 2, Math.max(0.01, v * T.rU), y);
    const skip = (u, v) => inHole(u * Math.PI * 2, v * T.rU);
    k.add('floor', gridGeometry(128, 14, floorFn(H1 + 0.01), { skip, flip: true }));
    k.add('lacquer', gridGeometry(128, 14, floorFn(H1 - 0.16), { skip }));
    const rim = []; for (let i = 0; i < 128; i++) rim.push(k.P((i / 128) * Math.PI * 2, T.rU - 0.02, H1 - 0.06)); k.add('rib', tube(rim, 0.08, 160, 6, true));
    { // railing round the opening (on its inner edge, open where you step off the ramp)
      const edge = []; for (let i = 0; i <= 64; i++) { const th = (i / 64) * Math.PI * 2; if (inHole(th, T.ri)) edge.push(k.P(th, T.ri - 0.2, H1)); else if (edge.length > 2) break; }
      let run = []; const flush = () => { if (run.length > 3) { k.add('rib', tube(run.map((p) => p.clone().setY(p.y + 0.95)), 0.045, run.length * 2, 6)); for (let i = 0; i < run.length; i += 3) k.add('rib', tube([run[i], run[i].clone().setY(run[i].y + 0.95)], 0.028, 2, 4)); } run = []; };
      for (let i = 0; i <= 96; i++) { const th = S.a0 + T.sweep - (i / 96) * Math.PI * 2 * 0.62; const p = k.P(th, T.ri - 0.2, H1); if (inHole(th, T.ri) && i > 3) run.push(p); }
      flush();
    }
    yield;
    // ---- ground floor: the tide font in the middle, kneeling cushions, offering tables, plants
    const c = k.P(0, 0);
    { const r = 1.25, prof = [[r - 0.15, 0.05], [r * 0.6, -0.25], [0, -0.32]].map(([x, y]) => new THREE.Vector2(x, y));
      k.add('nacre', new THREE.LatheGeometry(prof, 40).translate(c.x, c.y + 0.55, c.z));
      k.add('water', new THREE.CircleGeometry(r - 0.1, 40).rotateX(-Math.PI / 2).translate(c.x, c.y + 0.575, c.z));
      k.add('nacre', new THREE.TorusGeometry(r, 0.12, 8, 48).rotateX(Math.PI / 2).translate(c.x, c.y + 0.57, c.z));
      k.add('body', new THREE.CylinderGeometry(r * 0.55, r * 0.75, 0.5, 24, 1, true).translate(c.x, c.y + 0.25, c.z));
      k.blockers.push({ x: c.x, z: c.z, r: r + 0.3, y: base });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.5; pouf(k, c.clone().add(V(Math.sin(a) * 2.05, 0, Math.cos(a) * 2.05)), { r: 0.28, fab: i % 3 }); }
      rug(k, c, 2.6);
    }
    for (const th of [Math.PI - 0.6, Math.PI + 0.6]) { const p = k.P(th, T.ri - 0.55); table(k, p, { r: 0.38, h: 0.62, fruit: false, seed: 301 + Math.round(th) }); for (let i = 0; i < 3; i++) item(k, p.clone().add(V((R() - 0.5) * 0.35, 0.62, (R() - 0.5) * 0.35)), R() * 6, i ? 'curios' : 'jars'); }
    for (const sd of [-1, 1]) plant(k, k.P(sd * 0.45, k.wallR(0) - 0.9), 1.0);
    yield;
    // ---- censers hanging down the open middle from the altar floor's underside (subtle glow only)
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.3, r = 1.5 + (i % 2) * 0.6, y = 4.2 + (i * 1.55) % 6.5;
      const p = c.clone().add(V(Math.sin(a) * r, y, Math.cos(a) * r));
      censer(k, p, p.clone().setY(base + H1 - 0.18), { s: 1.1 });
    }
    yield;
    // ---- shrine alcoves at the landings and frescos along the climb
    for (const L of S.landings) { const th = S.a0 + L * T.sweep; alcove(k, th, T.hAt(L)); }
    for (let i = 0; i < 7; i++) {
      const f = 0.1 + i * 0.12; if (S.landings.some((L) => Math.abs(f - L) < 0.05)) continue;
      const th = S.a0 + f * T.sweep, y = T.hAt(f) + 1.0;
      if (b.openings.some((op) => op.type === 'round' && Math.abs(Math.atan2(Math.sin(op.th - th), Math.cos(op.th - th))) < 0.55 && Math.abs(op.y - (y + 0.8)) < 1.4)) continue;
      fresco(k, th - 0.32, th + 0.32, y, y + 1.6);
    }
    for (let i = 0; i < 4; i++) { const th = 1.0 + i * 1.4; fresco(k, th - 0.25, th + 0.25, H1 + 0.6, H1 + 2.0); }
    yield;
    // ---- the altar under the lens: a stepped round dais, an altar stone with a basin, a tide shell, candle pods
    const ac = k.P(Math.PI, 0.6, H1);
    k.add('lacquer', new THREE.CylinderGeometry(1.6, 1.7, 0.16, 40).translate(ac.x, ac.y + 0.08, ac.z));
    k.add('nacre', new THREE.TorusGeometry(1.62, 0.05, 6, 48).rotateX(Math.PI / 2).translate(ac.x, ac.y + 0.16, ac.z));
    k.add('lacquer', new THREE.CylinderGeometry(1.1, 1.15, 0.16, 40).translate(ac.x, ac.y + 0.24, ac.z));
    { // the altar stone: a fluted shell chalice, broad lip, on a twisted stem
      const prof = [[0.01, 0.32], [0.42, 0.32], [0.5, 0.36], [0.62, 0.48], [0.66, 0.66], [0.58, 0.8], [0.4, 0.86], [0.3, 0.9], [0.32, 0.95], [0.6, 1.05], [0.64, 1.12], [0.6, 1.16], [0.36, 1.15]].map(([r, y]) => new THREE.Vector2(r, y));
      const g = new THREE.LatheGeometry(prof, 48), P = g.attributes.position;
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i), a = Math.atan2(x, z), y = P.getY(i), f = 1 + 0.06 * Math.cos(a * 12) * Math.sin(Math.PI * clamp((y - 0.32) / 0.6, 0, 1)); P.setX(i, x * f); P.setZ(i, z * f); }
      g.computeVertexNormals(); g.translate(ac.x, ac.y, ac.z); k.add('nacreLight', g);
    }
    k.add('water', new THREE.CircleGeometry(0.3, 24).rotateX(-Math.PI / 2).translate(ac.x, ac.y + 1.17, ac.z));
    k.add('nacre', new THREE.TorusGeometry(0.31, 0.04, 6, 24).rotateX(Math.PI / 2).translate(ac.x, ac.y + 1.17, ac.z));
    { const sh = scallop(0.38, 11, 1.1, 0.12); sh.rotateX(-1.1); sh.rotateY(b.yaw + Math.PI); const q = k.P(Math.PI, 1.0, H1); sh.translate(q.x, q.y + 1.2, q.z); k.add('pearl', sh); }
    for (const sd of [-1, 1]) { const q = k.P(Math.PI + sd * 0.55, 0.85, H1); k.add('rib', tube([q.clone().setY(q.y + 0.32), q.clone().setY(q.y + 1.15)], 0.03, 2, 5)); k.add('egg', new THREE.SphereGeometry(0.08, 14, 10).translate(q.x, q.y + 1.25, q.z)); k.glow(q.clone().setY(q.y + 1.28), new THREE.Color(1.0, 0.6, 0.3), 0.25, 0.5); }
    k.blockers.push({ x: ac.x, z: ac.z, r: 1.25, y: base + H1 });
    for (let i = 0; i < 5; i++) { const a = b.yaw + (i - 2) * 0.5; pouf(k, k.P(Math.PI, 0.6, H1).add(V(Math.sin(a) * 2.2, 0, Math.cos(a) * 2.2)), { r: 0.26, fab: i % 4 }); }
    // the lens hanging high over the altar, in a pearl ring, on cables from the crown
    { const lc = k.P(0, 0, Math.min(b.H - 5.5, H1 + 7.5)), top = b.car.S(0, 0.004, -0.4);
      k.add('glass', new THREE.SphereGeometry(1.2, 32, 12).scale(1, 0.2, 1).translate(lc.x, lc.y, lc.z));
      for (const [rr, w, mat] of [[1.25, 0.1, 'rib'], [0.8, 0.03, 'lacquerBronze']]) k.add(mat, new THREE.TorusGeometry(rr, w, 8, 48).rotateX(Math.PI / 2).translate(lc.x, lc.y, lc.z));
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; const q = lc.clone().add(V(Math.sin(a) * 1.25, 0, Math.cos(a) * 1.25)); k.add('metal', tube([q, top], 0.015, 2, 3)); }
      k.glow(lc, new THREE.Color(0.75, 0.7, 1.0), 0.8, 0.45);
    }
    yield;
    // ---- banners on the altar floor wall, sconces up the climb
    for (let i = 0; i < 3; i++) { const th = Math.PI + (i - 1) * 0.9; hangingCloth(k, k.P(th, T.rU - 0.25, H1 + 2.6), k.face(th) + Math.PI, { w: 0.7, h: 1.9, fab: ['violet', 'teal', 'violet'][i], point: true, seed: 40 + i }); }
    for (let i = 1; i < 9; i++) { const f = i / 9, th = S.a0 + f * T.sweep + 0.25; sconce(k, th, T.hAt(f) + 2.0); }
    // ---- light: one over the altar, one low over the font
    k.lights.push({ pos: k.P(0, 0, H1 + 4.5), intensity: 22, distance: 16 }, { pos: k.P(0, 0, 3.2), intensity: 14, distance: 13 });
  },

  offering(k, b) { // the Offering Shrine: an altar table heaped with gifts, kneeling cushions, jars of offerings
    const R = k.R;
    const ac = k.wall(Math.PI, 0.9, 0, 1.2);
    table(k, ac.p, { r: 0.62, h: 0.82, fruit: true, seed: 311 });
    for (let i = 0; i < 6; i++) item(k, ac.p.clone().add(V((R() - 0.5) * 0.7, 0.82, (R() - 0.5) * 0.7)), R() * 6, i % 2 ? 'curios' : 'jars');
    for (const sd of [-1, 1]) { const q = ac.p.clone().add(V(Math.sin(ac.rotY + sd * 1.2) * 0.9, 0, Math.cos(ac.rotY + sd * 1.2) * 0.9)); k.add('rib', tube([q, q.clone().setY(q.y + 1.5)], 0.03, 2, 5)); k.add('egg', new THREE.SphereGeometry(0.09, 14, 10).translate(q.x, q.y + 1.6, q.z)); k.glow(q.clone().setY(q.y + 1.62), new THREE.Color(1, 0.6, 0.3), 0.25, 0.5); k.block(q, 0.2); }
    for (let i = 0; i < 4; i++) pouf(k, k.P(Math.PI + (i - 1.5) * 0.35, k.wallR(Math.PI) - 2.1), { r: 0.25, fab: i });
    fresco(k, Math.PI - 0.5, Math.PI + 0.5, 1.4, 2.5);
    shelfArc(k, 1.3, 1.9, [0.8, 1.4, 2.0], { goods: 'jars' }); shelfArc(k, -1.3, -1.9, [0.8, 1.4], { goods: 'curios' });
    plant(k, k.wall(0.62, 0.45).p, 0.85); plant(k, k.wall(-0.62, 0.45).p, 0.85);
    rug(k, k.P(0, 0.5), 1.6);
    censer(k, k.P(0, 0.6, 2.2), k.P(0, 0.6, 3.6));
    lightsDome(k, b, ac.p.clone().setY(b.base + 2.2));
  },
  bellringer(k, b) { // the Bell-Ringer's Pod: a great bronze bell on the upper floor, ropes down the stairwell
    const R = k.R, T = b.tower, H1 = T.H1;
    towerLevels(k);
    const bc = k.P(0, 0.2, H1);
    { const prof = [[0.05, 1.5], [0.35, 1.45], [0.5, 1.1], [0.58, 0.5], [0.75, 0.08], [0.78, 0]].map(([r, y]) => new THREE.Vector2(r, y));
      k.add('lacquerBronze', new THREE.LatheGeometry(prof, 32).translate(bc.x, bc.y + 0.9, bc.z));
      k.add('rib', new THREE.TorusGeometry(0.76, 0.04, 6, 32).rotateX(Math.PI / 2).translate(bc.x, bc.y + 0.92, bc.z));
      k.add('rib', tube([bc.clone().setY(bc.y + 2.4), bc.clone().setY(bc.y + 3.6)], 0.05, 2, 6));
      k.add('lacquer', new THREE.SphereGeometry(0.12, 10, 8).translate(bc.x, bc.y + 1.05, bc.z));
      k.blockers.push({ x: bc.x, z: bc.z, r: 0.85, y: b.base + H1 }); }
    for (let i = 0; i < 3; i++) { const p = k.P(i * 0.7 - 0.7, 0.55); k.add('pearl', tube([p.clone().setY(b.base + H1 + 1.0), p.clone().setY(b.base + 0.9)], 0.02, 6, 4)); k.add('lacquerBronze', new THREE.SphereGeometry(0.05, 8, 6).translate(p.x, b.base + 0.88, p.z)); }
    gong(k, k.P(pickUpperWindow(b, 2.5) + 0.8, T.rU - 0.85, H1), k.face(pickUpperWindow(b, 2.5) + 0.8) + Math.PI, { r: 0.42 }); k.blockers[k.blockers.length - 1].y = b.base + H1;
    wallBench(k, Math.PI - 0.6, Math.PI + 0.3, { fab: 1 });
    storage(k, k.P(-1.6, T.ri + 0.4), { n: 2, s: 0.6 });
    pouf(k, k.P(0, 0.4), { fab: 2 });
    podCluster(k, k.P(0, 0, 2.6), { n: 3 });
    k.lights.push({ pos: k.P(0, 0, 2.3), intensity: 2.4, distance: 6 }, { pos: k.P(0, 0, H1 + 2.6), intensity: 4, distance: 8 });
  },
  pilgrims(k, b) { // the Pilgrims' Rest: sleeping pods along the walls, a long table, a wash basin, packs
    const R = k.R;
    for (const th of [1.55, 2.3, -1.55, -2.3]) { const { p, rotY } = k.wall(th, 1.0, 0, 1.6); podBed(k, p, rotY, { w: 0.6, l: 0.92, canopy: R() < 0.6, fab: Math.round(th * 3), seed: 320 + Math.round(th * 10) }); }
    const tc = k.P(0.1, 0.9);
    longTable(k, tc, b.yaw + Math.PI / 2, { len: 2.6 });
    for (let i = 0; i < 4; i++) item(k, tc.clone().add(V((R() - 0.5) * 1.6, 0.74, (R() - 0.5) * 0.3)), R() * 6, i % 2 ? 'pots' : 'curios');
    { const { p } = k.wall(Math.PI, 0.85); basin(k, p); }
    cloakRack(k, Math.PI - 0.75, { n: 3 }); cloakRack(k, Math.PI + 0.75, { n: 3 });
    plant(k, k.wall(0.62, 0.45).p, 0.8);
    sconce(k, 1.9, 2.1); sconce(k, -1.9, 2.1);
    podCluster(k, k.P(0, 0.4, 2.9), { n: 4 });
    k.lights.push({ pos: k.P(0, 0.4, 2.8), intensity: 6, distance: 10 }, { pos: k.P(Math.PI, 2.0, 2.0), intensity: 1.6, distance: 5 });
  },
  censers(k, b) { // the Censer Store: rows of censers hanging from rails, shelves of incense jars, a filling bench
    const R = k.R;
    for (let i = 0; i < 7; i++) { const th = Math.PI + (i - 3) * 0.42, r = k.wallR(th) - 0.75 - (i % 2) * 0.35, y = 1.75 + (i % 3) * 0.12; censer(k, k.P(th, r, y), k.P(th, r, 3.1), { s: 0.9 }); }
    { const rail = []; for (let i = 0; i <= 24; i++) { const th = Math.PI + (i / 24 - 0.5) * 2.6; rail.push(k.P(th, k.wallR(th) - 0.9, 3.1)); } k.add('rib', tube(rail, 0.04, 48, 5)); }
    shelfArc(k, 1.2, 1.85, [0.7, 1.25, 1.8], { goods: 'jars' }); shelfArc(k, -1.2, -1.85, [0.7, 1.25, 1.8], { goods: 'jars' });
    const wb = k.wall(-0.95, 0.75, 0, 0.9); workbench(k, wb.p, wb.rotY, { len: 1.2 });
    for (let i = 0; i < 3; i++) basket(k, k.P(0.9 + i * 0.25, k.wallR(0.9) - 0.5 - (i % 2) * 0.3), { s: 0.9, fill: ['podSkin', 'nacre', 'podSkin'][i] });
    rug(k, k.P(0, 0.4), 1.4);
    lightsDome(k, b, k.P(Math.PI, k.wallR(Math.PI) - 1.5, 2.2));
  },
  tidewatch(k, b) { // the Tide-Watcher's Hut: a bed and kettle below; up top a spyglass and charts of the cloud tides
    const R = k.R, T = b.tower, H1 = T.H1;
    towerLevels(k);
    { const { p, rotY } = k.wall(Math.PI + 0.5, 0.9, 0, 1.4); podBed(k, p, rotY, { w: 0.6, l: 0.9, canopy: false, fab: 1, seed: 331 }); }
    const tc = k.P(0, 0.3); table(k, tc, { r: 0.45, h: 0.6, seed: 332 }); pouf(k, tc.clone().add(V(0.6, 0, 0.2)), { fab: 0 });
    storage(k, k.P(-1.5, T.ri + 0.4), { n: 2, s: 0.6 });
    const wt = pickUpperWindow(b, 0.4);
    spyglass(k, k.P(wt, T.rU - 0.8, H1), k.face(wt) + Math.PI); k.blockers[k.blockers.length - 1].y = b.base + H1;
    starCharts(k, [wt + 1.2, wt - 1.2], 1.4, H1);
    pouf(k, k.P(0, 0.3, H1), { fab: 2 });
    podCluster(k, k.P(0, 0, H1 + 2.8), { n: 3 });
    k.lights.push({ pos: k.P(0, 0, 2.3), intensity: 2.4, distance: 6 }, { pos: k.P(0, 0, H1 + 2.4), intensity: 4, distance: 7 });
  },
}; }


/* ================================================================== jelly 4: The Playground Bell (round 8) */
const BALL_FABS = ['teal', 'plum', 'gold', 'emerald', 'violet'];
/** a little stool: a shell seat on three curved legs */
function playStool(k, p, { h = 0.5, fab = 0 } = {}) {
  k.put('lacquerBronze', new THREE.CylinderGeometry(0.2, 0.17, 0.06, 14).translate(0, h, 0), p);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; k.put('rib', tube([V(Math.sin(a) * 0.18, 0, Math.cos(a) * 0.18), V(Math.sin(a) * 0.1, h - 0.02, Math.cos(a) * 0.1)], 0.024, 3, 4), p); }
  k.put(k.fab(fab), softBox({ w: 0.17, h: 0.035, d: 0.17, e1: 0.4, e2: 0.9, nu: 14, nv: 5 }).translate(0, h + 0.05, 0), p);
  k.block(p, 0.25);
}
/** a puppet: a soft body on a stick, a nacre head with bead eyes, a tuft of tendrils */
function puppet(k, p, rot, fab, R) {
  k.put(fab, new THREE.ConeGeometry(0.11, 0.3, 10).translate(0, -0.15, 0), p, rot);
  k.put('nacreLight', new THREE.SphereGeometry(0.075, 12, 10).scale(1, 1.15, 1).translate(0, 0.07, 0), p, rot);
  for (const x of [-0.028, 0.028]) k.put('ribDark', new THREE.SphereGeometry(0.014, 6, 4).translate(x, 0.09, 0.066), p, rot);
  for (let i = 0; i < 3; i++) k.put('stem', tube([V(0, 0.14, 0), V((i - 1) * 0.05, 0.2, -0.02), V((i - 1) * 0.08, 0.24 + R() * 0.04, -0.04)], 0.007, 3, 3), p, rot);
  k.put('rib', new THREE.CylinderGeometry(0.008, 0.008, 0.3, 4).translate(0, -0.42, 0), p, rot);
}
/** a half-made toy on a bench: a spinning top, a wheeled shell beastie, or a rattle */
function toyPiece(k, p, rot, kind, R) {
  if (kind === 0) { k.put('lacquer', new THREE.ConeGeometry(0.08, 0.14, 12).rotateX(Math.PI).translate(0, 0.08, 0), p, rot); k.put(k.fab(R() * 5 | 0), new THREE.CylinderGeometry(0.085, 0.085, 0.03, 14).translate(0, 0.13, 0), p, rot); k.put('rib', new THREE.CylinderGeometry(0.01, 0.01, 0.1, 5).translate(0, 0.19, 0), p, rot); }
  else if (kind === 1) { const sh = scallop(0.12, 7, 1.0, 0.06); sh.translate(0, 0.08, 0); tint(sh, plateColor(R, R())); k.put('plate', sh, p, rot); for (const [x, z] of [[-0.1, -0.06], [0.1, -0.06], [-0.1, 0.06], [0.1, 0.06]]) k.put('ribDark', new THREE.TorusGeometry(0.03, 0.01, 4, 10).rotateY(Math.PI / 2).translate(x, 0.03, z), p, rot); }
  else { k.put('nacre', new THREE.SphereGeometry(0.06, 10, 8).translate(0, 0.16, 0), p, rot); k.put('rib', new THREE.CylinderGeometry(0.012, 0.012, 0.14, 5).translate(0, 0.07, 0), p, rot); for (let i = 0; i < 3; i++) k.put('glowTeal', new THREE.SphereGeometry(0.012, 5, 4).translate(Math.sin(i * 2.1) * 0.07, 0.17, Math.cos(i * 2.1) * 0.07), p, rot); }
}
function RECIPES4() { return {
  ballpit(k, b) { // the Ball-Pit Hall: a sunken pit of soft shell beads, a climbing net, a chute, cushions round it
    const R = k.R, c = k.P(Math.PI, 0.8), pitR = 2.55;
    // the pit: a padded rim round a sea of soft beads (a few glow at the subtle level)
    { const prof = [[pitR - 0.15, 0.0], [pitR, 0.05], [pitR + 0.3, 0.42], [pitR + 0.55, 0.46], [pitR + 0.7, 0.3], [pitR + 0.75, 0]].map(([x, y]) => new THREE.Vector2(x, y));
      k.put('nacre', new THREE.LatheGeometry(prof, 48), c);
      k.put('rib', new THREE.TorusGeometry(pitR + 0.42, 0.05, 6, 64).rotateX(Math.PI / 2).translate(0, 0.47, 0), c); }
    k.put('lacquer', new THREE.CircleGeometry(pitR, 40).rotateX(-Math.PI / 2).translate(0, 0.06, 0), c); // the pit floor under the beads
    for (let i = 0; i < 420; i++) {
      const a = R() * Math.PI * 2, d = Math.sqrt(R()) * (pitR - 0.12), r = 0.1 + R() * 0.04, y = 0.1 + (i < 200 ? 0 : 0.14) + R() * 0.2 * (1 - (d / pitR) ** 3);
      const key = i % 47 === 0 ? 'glowTeal' : BALL_FABS[i % 5];
      k.add(key, new THREE.SphereGeometry(r, 8, 6).translate(c.x + Math.sin(a) * d, c.y + y, c.z + Math.cos(a) * d));
    }
    k.blockers.push({ x: c.x, z: c.z, r: pitR + 0.7, y: b.base });
    // a chute down into the pit from a little platform, and a rope climbing net on the back wall
    { const st = k.P(Math.PI - 1.0, k.wallR(Math.PI - 1.0) - 1.1), toward = c.clone().sub(st).setY(0).normalize();
      k.put('lacquer', new THREE.CylinderGeometry(0.55, 0.6, 1.1, 20).translate(0, 0.55, 0), st);
      k.put('rib', new THREE.TorusGeometry(0.58, 0.05, 6, 24).rotateX(Math.PI / 2).translate(0, 1.12, 0), st);
      const pts = []; for (let i = 0; i <= 12; i++) { const f = i / 12; pts.push(st.clone().addScaledVector(toward, 0.4 + f * 1.6).setY(b.base + lerp(1.1, 0.45, f * f * (3 - 2 * f)))); }
      const side = new THREE.Vector3(-toward.z, 0, toward.x);
      k.add('nacre', gridGeometry(6, 12, (u, v) => { const i = Math.round(v * 12), ang = lerp(-1.2, 1.2, u); return pts[i].clone().addScaledVector(side, Math.sin(ang) * 0.4).add(V(0, 0.4 - Math.cos(ang) * 0.4, 0)); }, { flip: true }));
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; k.put('rib', tube([V(Math.sin(a) * 0.3, 1.1, Math.cos(a) * 0.3), V(Math.sin(a) * 0.28, 1.9, Math.cos(a) * 0.28)], 0.03, 3, 4), st); }
      k.block(st, 0.75); }
    { const th0 = Math.PI + 0.45, th1 = Math.PI + 1.25, rows = 7, cols = 9;
      for (let j = 0; j <= rows; j++) { const y = 0.3 + (j / rows) * 2.1, pts = []; for (let i = 0; i <= cols; i++) { const th = lerp(th0, th1, i / cols); pts.push(k.P(th, k.wallR(th, y) - 0.25 - 0.05 * Math.sin(i * 1.3), y + 0.04 * Math.sin(i * 2))); } k.add('rib', tube(pts, 0.022, cols * 3, 4)); }
      for (let i = 0; i <= cols; i++) { const th = lerp(th0, th1, i / cols), pts = []; for (let j = 0; j <= rows; j++) { const y = 0.3 + (j / rows) * 2.1; pts.push(k.P(th, k.wallR(th, y) - 0.25 - 0.05 * Math.sin(i * 1.3), y + 0.04 * Math.sin(i * 2))); } k.add('rib', tube(pts, 0.022, rows * 3, 4)); }
      k.useWall(th0, th1, 0, 2.6); }
    // cushions and seats round the hall for the minders, a basket of spare beads, toys
    for (let i = 0; i < 5; i++) pouf(k, k.P(0.95 + i * 0.32 * (i % 2 ? 1 : -1) * (i > 2 ? 1.6 : 1), 2.6 + R() * 0.5), { r: 0.26 + R() * 0.1, fab: i });
    shellSeat(k, k.wall(1.75, 0.8).p, k.face(1.75), { fab: 1 }); shellSeat(k, k.wall(-1.75, 0.8).p, k.face(-1.75), { fab: 3 });
    for (let i = 0; i < 3; i++) basket(k, k.P(-1.3 - i * 0.22, k.wallR(-1.3) - 0.55 - (i % 2) * 0.3), { s: 1.0, fill: i === 1 ? 'glowTeal' : 'podSkin' });
    shelfArc(k, 2.15, 2.6, [0.8, 1.4], { goods: 'curios' });
    plant(k, k.wall(0.62, 0.45).p, 0.85); plant(k, k.wall(-0.62, 0.45).p, 0.85);
    podCluster(k, c.clone().setY(b.base + 3.0), { n: 5, spread: 0.8 });
    k.lights.push({ pos: c.clone().setY(b.base + 2.9), intensity: 5.5, distance: 9 }, { pos: k.P(0, 1.2, 2.2), intensity: 1.8, distance: 6 });
  },
  puppet(k, b) { // the Puppet & Story Pod: a little curtained stage, puppets on hooks, a story-teller's chair, cushion rows
    const R = k.R, st = k.wall(Math.PI, 1.0, 0, 1.5);
    const sp = st.p, rot = st.rotY;
    k.put('lacquer', softBox({ w: 0.95, h: 0.22, d: 0.5, e1: 0.25, e2: 0.25, nu: 16, nv: 6 }).translate(0, 0.22, 0), sp, rot);
    k.put('rib', tube([V(-1.0, 0, 0.45), V(-1.05, 1.4, 0.45), V(-0.6, 2.25, 0.45), V(0, 2.45, 0.45), V(0.6, 2.25, 0.45), V(1.05, 1.4, 0.45), V(1.0, 0, 0.45)], 0.07, 48, 7), sp, rot);
    const off = V(Math.sin(rot), 0, Math.cos(rot)), sd = V(Math.cos(rot), 0, -Math.sin(rot));
    for (const s2 of [-1, 1]) hangingCloth(k, sp.clone().addScaledVector(sd, s2 * 0.72).addScaledVector(off, 0.42).setY(b.base + 1.25), rot, { w: 0.55, h: 1.8, fab: 'plum', seed: s2 * 3 });
    hangingCloth(k, sp.clone().addScaledVector(off, 0.44).setY(b.base + 2.05), rot, { w: 1.7, h: 0.35, fab: 'gold', point: true, seed: 2 });
    for (let i = 0; i < 3; i++) puppet(k, sp.clone().addScaledVector(sd, (i - 1) * 0.42).addScaledVector(off, 0.1).setY(b.base + 0.95), rot, k.fab(i), R);
    k.block(sp, 1.05);
    // puppets hanging from a rail along the side wall
    for (const s2 of [1, -1]) { const th0 = s2 * 1.6, th1 = s2 * 2.35, rail = [];
      for (let i = 0; i <= 10; i++) { const th = lerp(th0, th1, i / 10); rail.push(k.P(th, k.wallR(th, 1.9) - 0.25, 1.95)); }
      k.add('rib', tube(rail, 0.025, 20, 5)); k.useWall(th0, th1, 1.2, 2.2);
      for (let i = 0; i < 4; i++) { const q = rail[1 + i * 3].clone(); q.y -= 0.42; puppet(k, q, k.face(lerp(th0, th1, (1 + i * 3) / 10)), k.fab(i + 1), R); } }
    // the story-teller's chair beside the stage, and rows of cushions facing it
    const ch = k.P(Math.PI - 0.75, k.wallR(Math.PI - 0.75) - 1.0); shellSeat(k, ch, Math.atan2(k.P(0, 0.5).x - ch.x, k.P(0, 0.5).z - ch.z), { fab: 2, s: 1.15 });
    for (let row = 0; row < 2; row++) for (let i = 0; i < 4 - row; i++) pouf(k, k.P((i - (3 - row) / 2) * 0.42, 0.7 + row * 0.9), { r: 0.24, fab: i + row });
    rug(k, k.P(0, 1.0), 1.5);
    { const sh = k.wall(-0.75, 0.4); storage(k, sh.p, { n: 1, s: 0.6 }); }
    plant(k, k.wall(0.7, 0.45).p, 0.75);
    sconce(k, Math.PI - 0.55, 2.2); sconce(k, Math.PI + 0.55, 2.2);
    podCluster(k, k.P(0, 0.6, 3.1), { n: 3 });
    k.lights.push({ pos: sp.clone().addScaledVector(off, 1.4).setY(b.base + 2.3), intensity: 3.2, distance: 6 }, { pos: k.P(0, 0.6, 2.8), intensity: 2.2, distance: 7 });
  },
  snacks(k, b) { // the Snack Stall: a counter round a griddle, jars of treats, hanging dried fruit, stools
    const R = k.R;
    counter(k, Math.PI - 1.0, Math.PI + 1.0, k.wallR(Math.PI) - 1.15);
    const gp = k.P(Math.PI, k.wallR(Math.PI) - 0.45);
    // the griddle: a dark plate over a bed of coals in a shell ring (the fire glow level)
    k.put('bodyFine', new THREE.CylinderGeometry(0.42, 0.48, 0.75, 20).translate(0, 0.375, 0), gp);
    k.put('fire', new THREE.CircleGeometry(0.36, 20).rotateX(-Math.PI / 2).translate(0, 0.76, 0), gp);
    k.put('metal', new THREE.CylinderGeometry(0.4, 0.4, 0.025, 24).translate(0, 0.86, 0), gp);
    for (let i = 0; i < 4; i++) k.put('nacreLight', new THREE.CylinderGeometry(0.06, 0.07, 0.02, 10).translate((R() - 0.5) * 0.4, 0.885, (R() - 0.5) * 0.4), gp);
    k.block(gp, 0.55);
    for (let i = 0; i < 12; i++) { const th = Math.PI + (i / 11 - 0.5) * 1.8; item(k, k.P(th, k.wallR(Math.PI) - 1.15 + (R() - 0.5) * 0.3, 1.0), R() * 6, i % 3 ? 'jars' : 'pots'); }
    shelfArc(k, Math.PI - 1.2, Math.PI - 0.55, [0.9, 1.45, 2.0], { goods: 'jars' }); shelfArc(k, Math.PI + 0.55, Math.PI + 1.2, [0.9, 1.45, 2.0], { goods: 'jars' });
    hangingFood(k, k.P(Math.PI, k.wallR(Math.PI) - 1.0), { r: 0.75, y: 2.1 });
    for (let i = 0; i < 4; i++) playStool(k, k.P(Math.PI + (i - 1.5) * 0.42, k.wallR(Math.PI) - 2.0), { fab: i });
    // a little table by the door for eating at, with two more stools
    const tc = k.P(1.4, k.wallR(1.4) - 1.1); table(k, tc, { r: 0.42, h: 0.62, seed: 421 }); playStool(k, tc.clone().add(V(0.6, 0, 0.2)), { h: 0.45, fab: 2 });
    for (let i = 0; i < 3; i++) basket(k, k.P(-1.35 - i * 0.25, k.wallR(-1.35) - 0.5 - (i % 2) * 0.25), { s: 0.9, fill: 'podSkin' });
    rug(k, k.P(0, 0.4), 1.2);
    k.lights.push({ pos: gp.clone().setY(b.base + 2.2), intensity: 3.0, distance: 6 }, { pos: k.P(0, 0.4, 2.4), intensity: 2.0, distance: 6 });
  },
  playfamily(k, b) { // a playground family house: bunks for the young, toy shelves, a family table, the parents' bed
    const R = k.R, flip = R() < 0.5 ? 1 : -1;
    { const { p, rotY } = k.wall(flip * 2.5, 1.2, 0, 2); podBed(k, p, rotY, { w: 0.9, l: 1.1, fab: 0, seed: b.spec.seed + 1 }); }
    // the bunks: two pod beds stacked on four posts, with a little ladder
    { const { p, rotY } = k.wall(-flip * 2.2, 0.95, 0, 2.4);
      podBed(k, p, rotY, { w: 0.55, l: 0.85, canopy: false, fab: 2, seed: b.spec.seed + 2 });
      podBed(k, p.clone().setY(p.y + 1.15), rotY, { w: 0.55, l: 0.85, canopy: false, fab: 3, seed: b.spec.seed + 3 });
      for (const [x, z] of [[-0.62, -0.92], [0.62, -0.92], [-0.62, 0.92], [0.62, 0.92]]) k.put('rib', tube([V(x, 0, z), V(x, 2.05, z)], 0.045, 3, 6), p, rotY);
      for (let i = 0; i < 5; i++) k.put('ribDark', new THREE.CylinderGeometry(0.025, 0.025, 0.4, 5).rotateZ(Math.PI / 2).translate(0, 0.25 + i * 0.3, 1.0), p, rotY);
      for (const x of [-0.2, 0.2]) k.put('rib', tube([V(x, 0, 1.0), V(x, 1.6, 1.0)], 0.03, 3, 5), p, rotY); }
    const tc = k.P(Math.PI, 0.35); table(k, tc, { r: 0.62, seed: b.spec.seed + 4 }); seatsAround(k, tc, 4, 1.15, Math.PI / 4, 1); rug(k, tc, 1.7); // set back, so no seat ends up in the doorway
    shelfArc(k, flip * 1.1, flip * 1.62, [0.6, 1.15, 1.7]); // toys and curios on the shelves
    for (let i = 0; i < 6; i++) toyPiece(k, k.P(flip * lerp(1.15, 1.55, R()), k.wallR(1.4) - 0.3, [0.6, 1.15][i % 2] + 0.02), R() * 6, i % 3, R);
    storage(k, k.wall(0.62, 0.55).p, { n: 2, s: 0.7 });
    plant(k, k.wall(-0.62, 0.45).p, 0.8);
    sconce(k, flip * Math.PI, 2.2); sconce(k, -flip * 1.9, 2.2);
    mobile(k, k.P(-flip * 2.2, k.wallR(2.2) - 1.0, 2.6), { r: 0.32, speed: 0.25 });
    podCluster(k, k.P(0, 0, 3.4), { n: 4 });
    lightsDome(k, b, k.P(flip * 2.5, k.wallR(2.5) - 1.4, 2.3));
  },
  minders(k, b) { // the Minders' Lodge: a first-aid shelf and lost-and-found below; up top a watch post over the frame
    const R = k.R, T = b.tower, H1 = T.H1;
    towerLevels(k);
    // first-aid: a shelf of jars and rolled bandage-fronds under a softly glowing teal emblem
    shelfArc(k, Math.PI + 0.35, Math.PI + 1.05, [0.8, 1.3, 1.8], { goods: 'jars' });
    { const th = Math.PI + 0.7, p = k.P(th, k.wallR(th, 2.3) - 0.06, 2.35), rot = k.face(th);
      k.put('glowTeal', new THREE.TorusGeometry(0.16, 0.035, 6, 24), p, rot); k.put('glowTeal', new THREE.CylinderGeometry(0.03, 0.03, 0.26, 6), p, rot); k.put('glowTeal', new THREE.CylinderGeometry(0.03, 0.03, 0.26, 6).rotateZ(Math.PI / 2), p, rot); }
    { const cot = k.wall(Math.PI - 0.55, 0.85, 0, 1.4); podBed(k, cot.p, cot.rotY, { w: 0.5, l: 0.85, canopy: false, fab: 1, seed: 461 }); }
    // the lost-and-found: an open chest spilling toys
    { const ch = k.P(-1.5, T.ri + 0.55); k.put('lacquer', softBox({ w: 0.38, h: 0.22, d: 0.28, e1: 0.2, e2: 0.2, nu: 12, nv: 6 }).translate(0, 0.22, 0), ch, k.face(-1.5));
      k.put('lacquerBronze', new THREE.BoxGeometry(0.8, 0.04, 0.3).rotateX(-1.1).translate(0, 0.55, -0.32), ch, k.face(-1.5));
      for (let i = 0; i < 5; i++) toyPiece(k, ch.clone().add(V((R() - 0.5) * 0.5, 0.36 + R() * 0.05, (R() - 0.5) * 0.4)), R() * 6, i % 3, R);
      k.block(ch, 0.5); }
    const tc = k.P(0.35, 0.4); table(k, tc, { r: 0.42, h: 0.7, fruit: false, seed: 462 }); playStool(k, tc.clone().add(V(0.55, 0, 0.1)), { fab: 0 });
    for (let i = 0; i < 3; i++) item(k, tc.clone().add(V((R() - 0.5) * 0.4, 0.7, (R() - 0.5) * 0.4)), R() * 6, 'scrolls');
    // up top: benches under the windows that look out over the Great Play Frame, a spyglass, a speaking-shell
    const wt = pickUpperWindow(b, Math.PI);
    spyglass(k, k.P(wt, T.rU - 0.8, H1), k.face(wt) + Math.PI); k.blockers[k.blockers.length - 1].y = b.base + H1;
    wallBench(k, wt + 0.7, wt + 1.6, { level: H1, fab: 1 });
    gong(k, k.P(wt - 1.3, T.rU - 0.85, H1), k.face(wt - 1.3) + Math.PI, { r: 0.32 }); k.blockers[k.blockers.length - 1].y = b.base + H1;
    pouf(k, k.P(0, 0.3, H1), { fab: 2 });
    podCluster(k, k.P(0, 0, H1 + 2.8), { n: 3 });
    k.lights.push({ pos: k.P(0, 0, 2.3), intensity: 2.4, distance: 6 }, { pos: k.P(0, 0, H1 + 2.4), intensity: 4, distance: 7 });
  },
  toyshop(k, b) { // the Toy Workshop: two benches of half-made toys, racks of tools, mobiles turning overhead
    const R = k.R;
    for (const th of [Math.PI - 0.55, Math.PI + 0.55]) {
      const wb = k.wall(th, 0.75, 0, 0.9); workbench(k, wb.p, wb.rotY, { len: 1.5 });
      for (let i = 0; i < 4; i++) toyPiece(k, wb.p.clone().add(V((R() - 0.5) * 0.9, 0.9, (R() - 0.5) * 0.3)), R() * 6, i % 3, R);
      playStool(k, k.P(th, k.wallR(th) - 1.55), { fab: Math.round(th * 2) });
    }
    toolRack(k, Math.PI, 1.6, { width: 1.0 });
    // a big toy in the middle being finished: a shell rocking-beast on curved runners
    { const c = k.P(0, 1.2), rot = b.yaw + Math.PI / 2;
      for (const sd of [-1, 1]) k.put('rib', tube([V(-0.75, 0.12, sd * 0.25), V(0, 0.0, sd * 0.25), V(0.75, 0.12, sd * 0.25)], 0.04, 12, 6), c, rot);
      const body = softBox({ w: 0.45, h: 0.2, d: 0.18, e1: 0.7, e2: 0.8, nu: 16, nv: 8 }); body.translate(0, 0.42, 0); k.put('lacquerBronze', body, c, rot);
      const sh = scallop(0.38, 9, 1.0, 0.12); sh.translate(0, 0.62, 0); tint(sh, plateColor(R, 0.4)); k.put('plate', sh, c, rot);
      k.put('nacreLight', new THREE.SphereGeometry(0.14, 14, 10).translate(0.5, 0.7, 0), c, rot);
      for (const z of [-0.06, 0.06]) k.put('ribDark', new THREE.SphereGeometry(0.025, 6, 4).translate(0.62, 0.74, z), c, rot);
      for (const x of [-0.25, 0.25]) for (const sd of [-1, 1]) k.put('rib', tube([V(x, 0.1, sd * 0.25), V(x, 0.3, sd * 0.12)], 0.03, 3, 4), c, rot);
      k.block(c, 0.85); }
    // mobiles of shells and beads turning overhead, shelves of finished toys, baskets of parts
    for (let i = 0; i < 3; i++) mobile(k, k.P(Math.PI + (i - 1) * 0.9, k.wallR(Math.PI) - 2.2, 2.55), { r: 0.3 + R() * 0.1, speed: 0.2 + R() * 0.2 });
    shelfArc(k, 1.3, 1.95, [0.7, 1.25, 1.8]); shelfArc(k, -1.3, -1.95, [0.7, 1.25, 1.8]);
    for (let i = 0; i < 8; i++) { const th = (i < 4 ? 1 : -1) * lerp(1.35, 1.9, (i % 4) / 3); toyPiece(k, k.P(th, k.wallR(th, 1.25) - 0.25, [0.7, 1.25][i % 2] + 0.02), R() * 6, i % 3, R); }
    for (let i = 0; i < 3; i++) basket(k, k.P(0.95 + i * 0.22, k.wallR(0.95) - 0.5 - (i % 2) * 0.3), { s: 0.9, fill: i === 1 ? 'nacre' : 'podSkin' });
    plant(k, k.wall(-0.65, 0.45).p, 0.8);
    rug(k, k.P(0, 1.2), 1.4);
    podCluster(k, k.P(0, 0.8, 3.4), { n: 4 });
    k.lights.push({ pos: k.P(Math.PI, 2.0, 2.4), intensity: 4.5, distance: 8 }, { pos: k.P(0, 1.2, 2.4), intensity: 2.0, distance: 6 });
  },
}; }


/* ================================================================== jelly 5: The Drift Bazaar (round 9) */
// a squat teapot (lacquered bronze, pearl lid) and cups round it on a tabletop at p (p.y = the table top)
function teaSet(k, p, R, n = 3) {
  const pot = new THREE.SphereGeometry(0.12, 14, 10); pot.scale(1, 0.8, 1); pot.translate(0, 0.1, 0); k.put('lacquerBronze', pot, p);
  k.put('nacreLight', new THREE.SphereGeometry(0.06, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.18, 0), p);
  k.put('lacquerBronze', tube([V(0.1, 0.08, 0), V(0.18, 0.12, 0), V(0.22, 0.18, 0)], 0.02, 6, 5, false, (t) => 1 - 0.5 * t), p, R() * 6);
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + R(); k.put('nacreLight', new THREE.CylinderGeometry(0.045, 0.034, 0.08, 10).translate(Math.sin(a) * 0.28, 0.04, Math.cos(a) * 0.28), p); }
}
// a big kettle on a ring stand over a small hearth
function kettleHearth(k, p, { r = 0.6, s = 1 } = {}) {
  hearth(k, p, { r });
  const kt = new THREE.LatheGeometry([[0, 0], [0.3, 0.03], [0.42, 0.22], [0.4, 0.45], [0.26, 0.58], [0.2, 0.64], [0.22, 0.7], [0, 0.7]].map(([a, b]) => new THREE.Vector2(a * s, b * s)), 20);
  kt.translate(0, 0.62, 0); k.put('lacquerBronze', kt, p);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; k.put('metal', tube([V(Math.sin(a) * r * 0.95, 0, Math.cos(a) * r * 0.95), V(Math.sin(a) * 0.38 * s, 0.6, Math.cos(a) * 0.38 * s)], 0.03, 6, 5), p); }
  k.put('lacquerBronze', tube([V(0.38 * s, 0.95, 0), V(0.6 * s, 1.02, 0), V(0.7 * s, 1.18, 0)], 0.045, 8, 6, false, (t) => 1 - 0.5 * t), p);
}
// a wire lantern frame (dark metal meridians round an egg); lit = a small glowing pod inside (lamp level, small)
function wireLantern(k, p, { s = 1, lit = false, rot = 0 } = {}) {
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, pts = []; for (let j = 0; j <= 8; j++) { const f = j / 8, r = Math.sin(f * Math.PI) * 0.15 * s; pts.push(V(Math.sin(a) * r, f * 0.34 * s, Math.cos(a) * r)); } k.put('metal', tube(pts, 0.008, 12, 3), p, rot); }
  k.put('lacquerBronze', new THREE.ConeGeometry(0.08 * s, 0.07 * s, 8).translate(0, 0.37 * s, 0), p, rot);
  if (lit) k.put('podSkin', new THREE.SphereGeometry(0.07 * s, 10, 8).scale(1, 1.25, 1).translate(0, 0.16 * s, 0), p, rot);
}
// bolts of cloth lying on a rack of shelves following the wall between two angles
function boltRack(k, th0, th1, heights, { level = 0 } = {}) {
  const R = k.R;
  k.useWall(th0, th1, level + Math.min(...heights) - 0.15, level + Math.max(...heights) + 0.4, level);
  for (const h of heights) {
    const y = level + h, rr = (th, d) => k.wallR(th, y) - 0.02 - d;
    k.add('lacquer', gridGeometry(20, 1, (u, v) => k.P(lerp(th0, th1, u), rr(lerp(th0, th1, u), v * 0.42), y), { flip: true }));
    const lip = []; for (let i = 0; i <= 10; i++) { const th = lerp(th0, th1, i / 10); lip.push(k.P(th, rr(th, 0.42), y - 0.02)); } k.add('rib', tube(lip, 0.026, 20, 5));
    let th = th0 + 0.06;
    while (th < th1 - 0.05) {
      const rb = 0.075 + R() * 0.03, p = k.P(th, rr(th, 0.21), y + rb);
      k.put(k.fab(Math.floor(R() * 5)), new THREE.CylinderGeometry(rb, rb, 0.42, 12).rotateX(Math.PI / 2), p, k.face(th));
      th += (rb * 2 + 0.03) / k.wallR(th, y);
    }
  }
  for (const th of [th0, th1]) k.add('rib', tube([k.P(th, k.wallR(th, 1) - 0.05, level), k.P(th, k.wallR(th, 2) - 0.05, level + Math.max(...heights) + 0.1)], 0.035, 4, 5));
}
// a drying line across the room with cloths hanging from it
function dryingLine(k, a, b, y, n, R) {
  const pts = []; for (let i = 0; i <= 10; i++) { const f = i / 10; pts.push(a.clone().lerp(b, f).setY(y - Math.sin(f * Math.PI) * 0.12)); }
  k.add('rib', tube(pts, 0.012, 20, 3));
  const dir = b.clone().sub(a).setY(0).normalize(), rot = Math.atan2(dir.z, -dir.x) + Math.PI / 2;
  for (let i = 0; i < n; i++) { const f = (i + 0.5) / n, q = a.clone().lerp(b, f); q.y = y - Math.sin(f * Math.PI) * 0.12 - 0.42; hangingCloth(k, q, rot, { w: 0.42, h: 0.8, fab: k.fab(i), seed: i * 2 + R() }); }
}
function RECIPES5() { return {
  teahall(k, b) { // the Tea & Food Hall: two long tables, a kettle bar, hanging lamps, the kitchen behind
    const R = k.R, rotAx = b.yaw - Math.PI / 2;
    for (const sd of [-1, 1]) {
      const tc = k.P(sd * Math.PI / 2, 2.35); longTable(k, tc, rotAx, { len: 3.4 });
      for (const f of [-0.33, 0.33]) teaSet(k, tc.clone().add(V(Math.sin(b.yaw) * f * 3.4, 0.81, Math.cos(b.yaw) * f * 3.4)), R, 3);
      for (const f of [-0.42, 0, 0.42]) hangingPod(k, tc.clone().add(V(Math.sin(b.yaw) * f * 3.0, 2.55, Math.cos(b.yaw) * f * 3.0)), { cord: 0.6, r: 0.12 });
    }
    // the kettle bar across the back, the kitchen behind it: a hearth with a great kettle, pots, hanging food
    const rb = k.wallR(Math.PI) - 1.55;
    counter(k, Math.PI - 0.62, Math.PI + 0.62, rb);
    for (let i = 0; i < 4; i++) teaSet(k, k.P(Math.PI + (i - 1.5) * 0.3, rb, 1.02), R, 2);
    kettleHearth(k, k.P(Math.PI, k.wallR(Math.PI) - 0.65), { r: 0.5, s: 0.9 });
    hangingFood(k, k.P(Math.PI + 0.55, k.wallR(Math.PI) - 0.9), { r: 0.55, y: 2.2 });
    shelfArc(k, Math.PI - 1.15, Math.PI - 0.62, [0.95, 1.5, 2.05], { goods: 'pots' }); shelfArc(k, Math.PI + 0.75, Math.PI + 1.15, [0.95, 1.5], { goods: 'jars' });
    for (let i = 0; i < 4; i++) shellSeat(k, k.P(Math.PI + (i - 1.5) * 0.3, rb - 0.75), k.face(Math.PI + (i - 1.5) * 0.3) + Math.PI, { fab: i, s: 0.75 });
    // sacks of tea leaves and baskets by the door
    for (let i = 0; i < 3; i++) basket(k, k.P(1.05 + i * 0.18, k.wallR(1.1) - 0.5 - (i % 2) * 0.3), { s: 0.9, fill: i === 1 ? 'nacre' : 'podSkin' });
    plant(k, k.wall(-0.9, 0.5).p, 0.8);
    rug(k, k.P(0, 0.6), 1.3);
    k.lights.push({ pos: k.P(Math.PI, 1.8, 2.4), intensity: 4.2, distance: 8 }, { pos: k.P(0, 1.5, 2.4), intensity: 2.6, distance: 7 });
  },
  guild(k, b) { // the Traders' Guild House: a ledger hall with a stamp-and-seal desk below; a gallery of ledgers up top; banners
    const R = k.R, T = b.tower, H1 = T.H1;
    towerLevels(k);
    // the stamp-and-seal desk: a lacquered desk with stamps, wax pots, a seal press and open ledgers
    { const dp = k.P(0.35, 0.45), rot = k.face(0.35);
      k.put('lacquer', softBox({ w: 0.65, h: 0.06, d: 0.38, e1: 0.2, e2: 0.15, nu: 16, nv: 4 }).translate(0, 0.76, 0), dp, rot);
      for (const sx of [-1, 1]) k.put('lacquerBronze', softBox({ w: 0.14, h: 0.36, d: 0.32, e1: 0.25, e2: 0.2, nu: 10, nv: 6 }).translate(sx * 0.5, 0.36, 0), dp, rot);
      for (let i = 0; i < 4; i++) { k.put('lacquerBronze', new THREE.CylinderGeometry(0.03, 0.04, 0.09, 8).translate(-0.4 + i * 0.1, 0.87, 0.18), dp, rot); k.put('nacre', new THREE.SphereGeometry(0.03, 8, 6).translate(-0.4 + i * 0.1, 0.94, 0.18), dp, rot); }
      k.put('metal', tube([V(0.35, 0.82, -0.15), V(0.35, 1.15, -0.15), V(0.2, 1.2, -0.05)], 0.03, 8, 5), dp, rot); // the seal press
      k.put('lacquerBronze', new THREE.CylinderGeometry(0.08, 0.08, 0.05, 12).translate(0.2, 1.05, -0.05), dp, rot);
      k.put('nacreLight', new THREE.BoxGeometry(0.4, 0.015, 0.28).rotateY(0.15).translate(-0.05, 0.83, -0.05), dp, rot); // an open ledger
      k.put('glowWarm', new THREE.SphereGeometry(0.035, 8, 6).translate(-0.55, 0.86, -0.15), dp, rot); // a sealing-wax lamp
      shellSeat(k, dp.clone().add(V(Math.sin(rot) * -0.75, 0, Math.cos(rot) * -0.75)), rot, { fab: 1, s: 0.85 });
      k.block(dp, 0.8); }
    shelfArc(k, Math.PI + 0.35, Math.PI + 1.05, [0.8, 1.3, 1.8], { goods: 'scrolls' });
    storage(k, k.P(-1.5, T.ri + 0.45), { n: 2, s: 0.65 });
    // banners of the trading houses on the walls, below and above
    for (const [th, lvl] of [[Math.PI - 0.5, 0], [-1.0, H1], [1.0, H1], [Math.PI, H1]]) { const p = k.P(th, k.wallR(th, lvl + 1.6) - 0.12, lvl + 1.7); hangingCloth(k, p, k.face(th) + Math.PI, { w: 0.5, h: 1.3, fab: k.fab(Math.round(th * 3) & 3), point: true, seed: th }); k.useWall(th - 0.2, th + 0.2, lvl + 0.9, lvl + 2.4, lvl); }
    // up top: the ledger gallery, walls of ledgers, a long reading bench and a chart table of trade routes
    shelfArc(k, 0.55, 1.4, [0.7, 1.2, 1.7], { goods: 'scrolls', level: H1 }); shelfArc(k, -1.4, -0.55, [0.7, 1.2, 1.7], { goods: 'scrolls', level: H1 });
    wallBench(k, Math.PI - 0.7, Math.PI + 0.3, { level: H1, fab: 2 });
    { const tc = k.P(0, 0.35, H1); table(k, tc, { r: 0.55, h: 0.72, fruit: false, seed: 522 }); for (let i = 0; i < 4; i++) item(k, tc.clone().add(V((R() - 0.5) * 0.5, 0.74, (R() - 0.5) * 0.5)), R() * 6, 'scrolls'); k.blockers[k.blockers.length - 1].y = b.base + H1; }
    podCluster(k, k.P(0, 0, H1 + 2.9), { n: 3 });
    k.lights.push({ pos: k.P(0, 0.4, 2.3), intensity: 2.6, distance: 6 }, { pos: k.P(0, 0, H1 + 2.4), intensity: 4, distance: 7 });
  },
  weighhouse(k, b) { // the Weigh-House: a great balance in the middle, weights in racks, a tally wall, sacks waiting
    const R = k.R, c = k.P(0, 0.2);
    // the great balance: a ribbed pillar, a bronze beam, two pans on chains (tilted a little: something is being weighed)
    k.put('nacre', new THREE.CylinderGeometry(0.55, 0.65, 0.18, 24).translate(0, 0.09, 0), c);
    k.put('rib', tube([V(0, 0.15, 0), V(0.05, 1.2, 0), V(0, 2.45, 0)], 0.1, 12, 8, false, (t) => 1.4 - 0.5 * t), c, b.yaw);
    const tilt = 0.08, beam = (x) => V(x * Math.cos(tilt), 2.5 + x * Math.sin(tilt), 0);
    k.put('lacquerBronze', tube([beam(-1.15), beam(0), beam(1.15)], 0.045, 16, 6), c, b.yaw + Math.PI / 2);
    k.put('nacre', new THREE.SphereGeometry(0.12, 12, 8).translate(0, 2.5, 0), c);
    k.put('lacquerBronze', tube([V(0, 2.5, 0), V(0, 2.95, 0)], 0.03, 3, 5).translate(0, 0, 0), c); k.put('lacquerBronze', new THREE.ConeGeometry(0.06, 0.25, 8).translate(0, 3.05, 0), c);
    for (const sd of [-1, 1]) {
      const top = beam(sd * 1.1), panY = top.y - 1.35;
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; k.put('metal', tube([top, V(top.x + Math.sin(a) * 0.38, panY + 0.06, Math.cos(a) * 0.38)], 0.008, 3, 3), c, b.yaw + Math.PI / 2); }
      k.put('lacquerBronze', new THREE.SphereGeometry(0.42, 18, 6, 0, Math.PI * 2, Math.PI * 0.72, Math.PI * 0.28).rotateX(Math.PI).translate(top.x, panY + 0.36, 0), c, b.yaw + Math.PI / 2);
      if (sd < 0) k.put('bodyFine', new THREE.SphereGeometry(0.22, 10, 8).scale(1, 0.8, 1).translate(top.x, panY + 0.16, 0), c, b.yaw + Math.PI / 2); // a sack being weighed
      else for (let i = 0; i < 3; i++) k.put('metal', new THREE.CylinderGeometry(0.07 - i * 0.015, 0.07 - i * 0.015, 0.07, 10).translate(top.x, panY + 0.1 + i * 0.07, 0), c, b.yaw + Math.PI / 2);
    }
    k.block(c, 1.4);
    // racks of graduated weights along the walls (bronze and dark metal, biggest at the bottom)
    for (const [th0, th1] of [[Math.PI - 1.15, Math.PI - 0.45], [Math.PI + 0.45, Math.PI + 1.15]]) {
      k.useWall(th0, th1, 0.2, 1.6);
      for (const [h, s0] of [[0.35, 1.0], [0.85, 0.7], [1.3, 0.45]]) {
        const rr = (th) => k.wallR(th, h) - 0.25;
        k.add('lacquer', gridGeometry(16, 1, (u, v) => k.P(lerp(th0, th1, u), rr(lerp(th0, th1, u)) + 0.22 - v * 0.44, h), { flip: true }));
        for (let th = th0 + 0.06; th < th1 - 0.04; th += (0.22 * s0 + 0.05) / rr(th)) { const wgt = new THREE.CylinderGeometry(0.1 * s0, 0.11 * s0, 0.14 * s0, 12); wgt.translate(0, h + 0.07 * s0, 0); k.put(R() < 0.5 ? 'metal' : 'lacquerBronze', wgt, k.P(th, rr(th)).setY(b.base)); }
      }
    }
    // the tally wall: a pale panel of glowing tally marks in fives (the subtle level)
    { const th0 = -1.25, th1 = -0.6, y0 = 0.9, y1 = 2.1;
      k.add('nacreLight', gridGeometry(12, 4, (u, v) => k.P(lerp(th0, th1, u), k.wallR(lerp(th0, th1, u), lerp(y0, y1, v)) - 0.03, lerp(y0, y1, v)), { flip: true }));
      for (let row = 0; row < 5; row++) for (let g = 0; g < 4; g++) for (let m = 0; m < 5; m++) {
        if (R() < 0.12 && g === 3) continue;
        const u = 0.06 + (g * 0.24 + m * 0.04), th = lerp(th0, th1, u), y = lerp(y0 + 0.12, y1 - 0.14, row / 4), rr = k.wallR(th, y) - 0.05;
        const mk = m < 4 ? new THREE.BoxGeometry(0.012, 0.14, 0.01) : new THREE.BoxGeometry(0.012, 0.21, 0.01).rotateZ(1.1).translate(-0.06, 0, 0);
        k.put('thread', mk, k.P(th, rr, y), k.face(th));
      }
      k.useWall(th0, th1, y0, y1); }
    // sacks and crates waiting to be weighed, a clerk's stool and a ledger lectern
    for (let i = 0; i < 5; i++) { const th = 0.75 + i * 0.16, p = k.P(th, k.wallR(th) - 0.45 - (i % 2) * 0.35); k.put('bodyFine', new THREE.SphereGeometry(0.24, 10, 8).scale(1, 1.2, 0.9).translate(0, 0.27, 0), p, R() * 6); k.block(p, 0.35); }
    storage(k, k.wall(-1.75, 0.5).p, { n: 2, s: 0.7 });
    lectern(k, k.P(-0.95, k.wallR(-0.95) - 1.3), k.face(-0.95) + Math.PI);
    sconce(k, Math.PI, 2.2); sconce(k, -1.9, 2.2);
    podCluster(k, k.P(0, 0.3, 3.6), { n: 4 });
    lightsDome(k, b, k.P(-0.9, k.wallR(-0.9) - 1.3, 2.3));
  },
  lanternmaker(k, b) { // the Lantern-Maker's: shelves of lantern stock (few lit), wire frames on the bench, the furnace corner
    const R = k.R;
    // the furnace corner: a hearth under a flared bronze hood, tongs and a quench tub
    { const fp = k.P(Math.PI - 0.6, k.wallR(Math.PI - 0.6) - 0.75);
      hearth(k, fp, { r: 0.5 });
      k.put('bodyFine', new THREE.CylinderGeometry(0.18, 0.62, 0.7, 18, 1, true).translate(0, 1.85, 0), fp);
      k.put('bodyFine', new THREE.CylinderGeometry(0.16, 0.18, 1.4, 12, 1, true).translate(0, 2.9, 0), fp);
      const tub = k.P(Math.PI - 1.15, k.wallR(Math.PI - 1.15) - 0.55); k.put('bodyFine', new THREE.CylinderGeometry(0.3, 0.26, 0.5, 16).translate(0, 0.25, 0), tub); k.put('water', new THREE.CircleGeometry(0.27, 16).rotateX(-Math.PI / 2).translate(0, 0.49, 0), tub); k.block(tub, 0.4); }
    // the bench of wire frames being made
    { const wb = k.wall(Math.PI + 0.55, 0.75, 0, 0.9); workbench(k, wb.p, wb.rotY, { len: 1.5 });
      for (let i = 0; i < 4; i++) wireLantern(k, wb.p.clone().add(V((R() - 0.5) * 0.9, 0.9, (R() - 0.5) * 0.25)), { s: 0.7 + R() * 0.3, lit: false, rot: R() * 6 });
      shellSeat(k, k.P(Math.PI + 0.55, k.wallR(Math.PI + 0.55) - 1.55), k.face(Math.PI + 0.55) + Math.PI, { fab: 1, s: 0.8 }); }
    // shelves of lantern stock: most dark, one in four softly lit
    for (const [th0, th1] of [[1.0, 1.75], [-1.75, -1.0]]) {
      k.useWall(th0, th1, 0.6, 2.3);
      for (const h of [0.7, 1.3, 1.9]) {
        const rr = (th) => k.wallR(th, h) - 0.24;
        k.add('lacquer', gridGeometry(16, 1, (u, v) => k.P(lerp(th0, th1, u), rr(lerp(th0, th1, u)) + 0.2 - v * 0.4, h), { flip: true }));
        let i = 0; for (let th = th0 + 0.07; th < th1 - 0.05; th += 0.36 / rr(th), i++) wireLantern(k, k.P(th, rr(th), h), { s: 0.8, lit: i % 4 === 1, rot: k.face(th) });
      }
    }
    // lanterns hanging from the ceiling on cords, a few lit
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + 0.3, p = k.P(a, 1.3 + (i % 2) * 0.7, 2.2 + (i % 3) * 0.2);
      k.add('rib', tube([p.clone().setY(b.base + 3.3), p.clone().setY(p.y + 0.38)], 0.01, 2, 3)); wireLantern(k, p, { s: 1.0, lit: i % 3 === 0 }); }
    // spools of wire, sheets of nacre for the panels
    for (let i = 0; i < 3; i++) { const p = k.P(0.75 + i * 0.12, k.wallR(0.75) - 0.45); k.put('metal', new THREE.TorusGeometry(0.12, 0.06, 6, 14).rotateX(Math.PI / 2).translate(0, 0.07 + i * 0.13, 0), p); }
    k.block(k.P(0.87, k.wallR(0.75) - 0.45), 0.3);
    storage(k, k.wall(-0.7, 0.5).p, { n: 1, s: 0.6 });
    rug(k, k.P(0, 0.4), 1.2);
    k.lights.push({ pos: k.P(Math.PI - 0.6, 1.5, 2.2), intensity: 3.6, distance: 7 }, { pos: k.P(0, 0.5, 2.5), intensity: 2.2, distance: 6.5 });
  },
  clothhouse(k, b) { // the Dye & Cloth House: bolts on racks, three dye vats, drying lines overhead, a loom
    const R = k.R;
    boltRack(k, Math.PI - 1.25, Math.PI - 0.45, [0.5, 1.05, 1.6]); boltRack(k, Math.PI + 0.45, Math.PI + 1.25, [0.5, 1.05, 1.6]);
    // the dye vats: shell tubs of glossy dye (saffron, plum, teal), a stirring paddle in one
    const dyes = [new THREE.Color(0.95, 0.62, 0.08), new THREE.Color(0.5, 0.1, 0.35), new THREE.Color(0.08, 0.45, 0.5)];
    for (let i = 0; i < 3; i++) {
      const th = 1.1 + i * 0.55, p = k.P(th, k.wallR(th) - 1.05);
      k.put('bodyFine', new THREE.CylinderGeometry(0.45, 0.4, 0.62, 20, 1, true).translate(0, 0.31, 0), p);
      k.put('rib', new THREE.TorusGeometry(0.45, 0.05, 6, 24).rotateX(Math.PI / 2).translate(0, 0.62, 0), p);
      k.put('plate', tint(new THREE.CircleGeometry(0.43, 20).rotateX(-Math.PI / 2).translate(0, 0.55, 0), dyes[i]), p);
      if (i === 1) k.put('rib', tube([V(0.1, 0.4, 0), V(0.25, 1.0, 0.1), V(0.35, 1.35, 0.15)], 0.025, 6, 4), p);
      k.block(p, 0.6);
    }
    // a loom against the side wall
    { const lm = k.wall(-1.35, 0.75, 0, 1.8); loom(k, lm.p, lm.rotY, { w: 1.3, h: 1.7 }); }
    // drying lines across the room with cloths hanging from them
    for (const f of [-0.8, 0.6]) {
      const a = k.P(Math.PI / 2 + f * 0.6, k.wallR(Math.PI / 2, 2.3) - 0.2, 2.35), bb = k.P(-Math.PI / 2 - f * 0.6, k.wallR(-Math.PI / 2, 2.3) - 0.2, 2.35);
      dryingLine(k, a, bb, 2.35, 5, R);
    }
    // a cutting table with a bolt unrolled on it
    { const tc = k.P(0, 1.0); longTable(k, tc, b.yaw - Math.PI / 2, { len: 1.8, benches: false });
      k.put(k.fab(2), new THREE.BoxGeometry(1.4, 0.01, 0.6).translate(0, 0.82, 0), tc, b.yaw - Math.PI / 2);
      k.put(k.fab(2), new THREE.CylinderGeometry(0.08, 0.08, 0.6, 12).rotateX(Math.PI / 2).translate(0.72, 0.9, 0), tc, b.yaw - Math.PI / 2); }
    for (let i = 0; i < 3; i++) basket(k, k.P(-0.85 - i * 0.18, k.wallR(-0.85) - 0.5 - (i % 2) * 0.3), { s: 0.9, fill: 'nacre' });
    podCluster(k, k.P(0, 0.5, 3.3), { n: 4 });
    k.lights.push({ pos: k.P(Math.PI, 2.0, 2.4), intensity: 4.0, distance: 8 }, { pos: k.P(0, 1.2, 2.4), intensity: 2.4, distance: 7 });
  },
  curios(k, b) { // the Curio Shop: crowded shelves all round, cabinets, a counter at the back
    const R = k.R;
    counter(k, Math.PI - 0.75, Math.PI + 0.75, k.wallR(Math.PI) - 1.15);
    for (let i = 0; i < 10; i++) item(k, k.P(Math.PI + (i / 9 - 0.5) * 1.3, k.wallR(Math.PI) - 1.15 + (R() - 0.5) * 0.25, 1.0), R() * 6, 'curios');
    shelfArc(k, Math.PI - 1.35, Math.PI - 0.8, [0.7, 1.2, 1.7, 2.2]); shelfArc(k, Math.PI + 0.8, Math.PI + 1.35, [0.7, 1.2, 1.7, 2.2]);
    shelfArc(k, 0.75, 1.3, [0.6, 1.1, 1.6], { goods: 'goods' }); shelfArc(k, -1.3, -0.75, [0.6, 1.1, 1.6], { goods: 'goods' });
    // glass-fronted cabinets of small treasures
    for (const th of [1.55, -1.55]) { const { p, rotY } = k.wall(th, 0.4, 0, 1.6);
      k.put('lacquer', softBox({ w: 0.4, h: 0.85, d: 0.22, e1: 0.15, e2: 0.15, nu: 12, nv: 8 }).translate(0, 0.85, 0), p, rotY);
      k.put('glass', new THREE.PlaneGeometry(0.66, 1.3).translate(0, 0.95, 0.23), p, rotY);
      for (let i = 0; i < 6; i++) k.put(['glowTeal', 'nacre', 'podSkin', 'nacreLight'][i % 4], new THREE.SphereGeometry(0.05, 8, 6).translate((i % 3 - 1) * 0.2, 0.55 + Math.floor(i / 3) * 0.5, 0.08), p, rotY);
      k.block(p, 0.5); }
    // a stuffed skyray hanging from the ceiling, and mobiles of shells
    { const p = k.P(0.3, 0.6, 2.9), wing = gridGeometry(10, 4, (u, v) => V((u - 0.5) * 1.6, -Math.abs(u - 0.5) * 0.3 + Math.sin(u * Math.PI) * 0.08, (v - 0.5) * 0.5 * (1 - Math.abs(u - 0.5) * 1.4)));
      tint(wing, new THREE.Color(0.4, 0.55, 0.6)); k.put('plate', wing, p, b.yaw + 0.4); k.put('rib', tube([V(0, 0, 0.25), V(0, -0.05, -0.5), V(0, 0, -1.0)], 0.02, 8, 4), p, b.yaw + 0.4);
      k.add('rib', tube([p.clone().setY(p.y + 0.6), p], 0.008, 2, 3)); }
    mobile(k, k.P(-0.6, 1.2, 2.6), { r: 0.32, speed: 0.2 });
    storage(k, k.P(0.95, k.wallR(0.95) - 1.05), { n: 2, s: 0.6 });
    rug(k, k.P(0, 0.5), 1.15);
    sconce(k, Math.PI - 0.5, 2.3); sconce(k, Math.PI + 0.5, 2.3);
    podCluster(k, k.P(0, 0.3, 3.4), { n: 3 });
    k.lights.push({ pos: k.P(Math.PI, 1.4, 2.4), intensity: 3.0, distance: 6.5 }, { pos: k.P(0, 0.6, 2.4), intensity: 2.0, distance: 6 });
  },
  porters(k, b) { // the Porters' Rest: a stove, packs piled and hung, benches below; bunks up top
    const R = k.R, T = b.tower, H1 = T.H1;
    towerLevels(k);
    kettleHearth(k, k.P(0.35, 0.55), { r: 0.42, s: 0.7 });
    k.block(k.P(0.35, 0.55), 0.6);
    // packs: humped sacks with strap rings, a pile by the wall and more on pegs
    for (let i = 0; i < 5; i++) { const p = k.P(-1.4 + (R() - 0.5) * 0.3, T.ri + 0.4 + (i % 2) * 0.25); const s = 0.8 + R() * 0.4;
      k.put('bodyFine', new THREE.SphereGeometry(0.22 * s, 10, 8).scale(1, 1.35, 0.8).translate(0, 0.28 * s + (i > 2 ? 0.35 : 0), 0), p, R() * 6);
      k.put('rib', new THREE.TorusGeometry(0.12 * s, 0.018, 4, 12).translate(0, 0.42 * s + (i > 2 ? 0.35 : 0), 0.15 * s), p, R() * 6); }
    k.block(k.P(-1.4, T.ri + 0.5), 0.55);
    shelfArc(k, Math.PI + 0.35, Math.PI + 1.05, [0.9, 1.5], { goods: 'pots' });
    { const wb = k.wall(Math.PI - 0.55, 0.45, 0, 1.0); k.put('lacquerBronze', softBox({ w: 0.7, h: 0.04, d: 0.2, e1: 0.25, e2: 0.2, nu: 16, nv: 4 }).translate(0, 0.45, 0), wb.p, wb.rotY); k.block(wb.p, 0.6); }
    // up top: three bunks round the wall, each with a pack at its foot, a lamp pod between
    for (const [i, th] of [Math.PI - 0.6, Math.PI + 0.6, 1.25].entries()) {
      const { p, rotY } = k.wall(th, 0.85, H1, 1.4); podBed(k, p, rotY, { w: 0.55, l: 0.9, canopy: false, fab: i, seed: 571 + i }); k.blockers[k.blockers.length - 1].y = b.base + H1;
      const q = k.P(th + 0.35, k.wallR(th + 0.35, H1 + 1) - 0.4, H1); k.put('bodyFine', new THREE.SphereGeometry(0.2, 10, 8).scale(1, 1.3, 0.8).translate(0, 0.26, 0), q, R() * 6);
    }
    pouf(k, k.P(0, 0.3, H1), { fab: 2 });
    podCluster(k, k.P(0, 0, H1 + 2.6), { n: 3 });
    k.lights.push({ pos: k.P(0.35, 0.5, 2.0), intensity: 2.8, distance: 6 }, { pos: k.P(0, 0, H1 + 2.3), intensity: 3.5, distance: 7 });
  },
}; }

/* ================================================================== jelly 6: The Hatchery Garden (round 10) */
// the garden's soft lime glow (the shared "subtle" level): a room collects its glowing bits here and adds them
// as one mesh at the end
function softGlow(k) { return k._soft ||= []; }
function finishGlow(k) {
  if (!k._soft?.length) return;
  const g = k._soft.map((q) => { for (const a of Object.keys(q.attributes)) if (!['position', 'normal'].includes(a)) q.deleteAttribute(a); return q.index ? q.toNonIndexed() : q; });
  const m = new THREE.Mesh(mergeGeometries(g, false), gardenMaterials().bulb); m.name = 'softGlow'; m.castShadow = false; m.receiveShadow = false;
  k.group.add(m); k._soft = null;
}
const at = (p, x, y, z) => p.clone().add(V(x, y, z));
// an egg pod in a pearly nest cup on a short stem; glow = a soft lime inner light, otherwise pearly
function eggPod(k, p, { s = 1, glow = false, R = k.R } = {}) {
  k.put('rib', tube([V(0, 0, 0), V(0.02, 0.22 * s, 0), V(0, 0.42 * s, 0)], 0.035 * s, 6, 5, false, (t) => 1.3 - 0.4 * t), p);
  const cup = new THREE.SphereGeometry(0.17 * s, 14, 6, 0, Math.PI * 2, Math.PI * 0.55, Math.PI * 0.45); cup.rotateX(Math.PI); cup.translate(0, 0.58 * s, 0); k.put('nacre', cup, p);
  const egg = new THREE.SphereGeometry(0.12 * s, 14, 10); egg.scale(1, 1.32, 1); egg.translate(0, 0.62 * s, 0);
  if (glow) { egg.translate(p.x, p.y, p.z); softGlow(k).push(egg); } else k.put('nacreLight', egg, p, R() * 6);
}
// a warming plate: a low bronze disc with a dark coil, a pearly lid half-open over a clutch of eggs
function warmingPlate(k, p, rot, R) {
  k.put('lacquerBronze', new THREE.CylinderGeometry(0.42, 0.46, 0.08, 24).translate(0, 0.62, 0), p);
  for (let i = 0; i < 4; i++) k.put('lacquerBronze', tube([V(Math.sin(i * 1.57) * 0.36, 0.6, Math.cos(i * 1.57) * 0.36), V(Math.sin(i * 1.57) * 0.42, 0, Math.cos(i * 1.57) * 0.42)], 0.03, 4, 5), p);
  const coil = []; for (let i = 0; i <= 60; i++) { const f = i / 60, a = f * Math.PI * 6, r = 0.06 + f * 0.3; coil.push(V(Math.cos(a) * r, 0.67, Math.sin(a) * r)); } k.put('ribDark', tube(coil, 0.012, 90, 3), p);
  for (let i = 0; i < 4; i++) { const a = i * 1.6 + R(); const e = new THREE.SphereGeometry(0.075, 12, 8); e.scale(1, 1.3, 1); e.translate(Math.sin(a) * 0.17, 0.75, Math.cos(a) * 0.17); if (i % 2) { e.translate(p.x, p.y, p.z); softGlow(k).push(e); } else k.put('nacreLight', e, p); }
  k.put('rib', new THREE.TorusGeometry(0.43, 0.03, 6, 32).rotateX(Math.PI / 2).translate(0, 0.67, 0), p); // a rolled rim; the eggs sit open on the coil
  k.block(p, 0.55);
}
// a climbing vine up the wall from the floor: a wandering stem with pairs of leaves
function wallVine(k, th, { h = 2.4, level = 0, R = k.R } = {}) {
  const pts = []; for (let i = 0; i <= 10; i++) { const f = i / 10, y = level + f * h, t = th + Math.sin(f * 7 + th * 3) * 0.06; pts.push(k.P(t, k.wallR(t, y - level + 0.01) - 0.06, y)); }
  k.add('stem', tube(pts, 0.022, 20, 4));
  for (let i = 1; i < 20; i++) { const q = new THREE.CatmullRomCurve3(pts).getPoint(i / 20), s = 0.07 + R() * 0.06;
    for (const sg of [-1, 1]) { const lf = gridGeometry(1, 2, (u, v) => V(sg * v * s * 1.8, (u - 0.5) * s * Math.sin(v * Math.PI) * 1.2 - v * v * s * 0.6, v * s * 0.4)); lf.rotateY(k.face(th) + Math.PI + (R() - 0.5) * 0.6); lf.translate(q.x, q.y, q.z); k.add('stem', lf); } }
  k.useWall(th - 0.12, th + 0.12, level, level + h, level);
}
// a tray of seedlings (sprouts on loam in a lacquered tray) at p (p.y = the surface it sits on)
function seedTray(k, p, rot, R, { w = 0.5, d = 0.32 } = {}) {
  k.put('lacquer', softBox({ w: w / 2, h: 0.03, d: d / 2, e1: 0.2, e2: 0.2, nu: 10, nv: 4 }).translate(0, 0.035, 0), p, rot);
  const soil = new THREE.BoxGeometry(w - 0.04, 0.02, d - 0.04); soil.translate(0, 0.06, 0); k.put('bodyFine', soil, p, rot);
  for (let i = 0; i < 6; i++) { const g = sproutGeometry(); g.scale(0.6, 0.6, 0.6); g.rotateY(R() * 6); g.translate((i % 3 - 1) * w * 0.3, 0.07, (Math.floor(i / 3) - 0.5) * d * 0.45); k.put('stem', g, p, rot); }
}
// a wall of small seed drawers between two angles (lacquer fronts with pearl knobs, a few soft-glowing labels)
function drawerWall(k, th0, th1, y0, y1, { level = 0, R = k.R } = {}) {
  k.useWall(th0, th1, level + y0, level + y1, level);
  const rows = Math.round((y1 - y0) / 0.24);
  for (let j = 0; j < rows; j++) {
    const y = level + y0 + (j + 0.5) * (y1 - y0) / rows, rr = (th) => k.wallR(th, y - level) - 0.16;
    for (let th = th0 + 0.04; th < th1 - 0.04;) {
      const w = 0.26, p = k.P(th, rr(th), y);
      k.put(j % 3 === 1 ? 'lacquerBronze' : 'lacquer', softBox({ w: w / 2 - 0.01, h: 0.1, d: 0.14, e1: 0.3, e2: 0.2, nu: 8, nv: 4 }), p, k.face(th));
      const kn = new THREE.SphereGeometry(0.018, 6, 4); kn.translate(0, 0, 0.15); k.put('nacre', kn, p, k.face(th) + Math.PI);
      if (R() < 0.12) { const lb = new THREE.BoxGeometry(0.1, 0.04, 0.01); lb.translate(0, 0.05, 0.15); lb.applyMatrix4(new THREE.Matrix4().makeRotationY(k.face(th) + Math.PI)); lb.translate(p.x, p.y, p.z); softGlow(k).push(lb); }
      th += (w + 0.02) / rr(th);
    }
  }
}
// a leaning ladder against the wall at angle th
function ladder(k, th, { h = 2.6, level = 0 } = {}) {
  const foot = (sx) => k.P(th + sx, k.wallR(th + sx, 0.5) - 0.65, level), top = (sx) => k.P(th + sx, k.wallR(th + sx, h - 0.2) - 0.08, level + h);
  const dx = 0.09; for (const sx of [-dx, dx]) k.add('rib', tube([foot(sx), top(sx)], 0.025, 4, 5));
  for (let i = 1; i < 9; i++) { const f = i / 9; k.add('rib', tube([foot(-dx).lerp(top(-dx), f), foot(dx).lerp(top(dx), f)], 0.018, 2, 4)); }
}
// a glass jar on the shelf/bench at p with a few spores or a sprout inside
function specimenJar(k, p, R, s = 1) {
  k.put('glass', new THREE.LatheGeometry([[0, 0], [0.08, 0], [0.09, 0.05], [0.09, 0.2], [0.06, 0.25], [0.06, 0.28], [0, 0.28]].map(([x, y]) => new THREE.Vector2(x * s, y * s)), 12), p);
  k.put('lacquerBronze', new THREE.CylinderGeometry(0.065 * s, 0.065 * s, 0.03 * s, 10).translate(0, 0.29 * s, 0), p);
  if (R() < 0.4) { const g = new THREE.SphereGeometry(0.035 * s, 7, 5); g.translate(p.x, p.y + 0.1 * s, p.z); softGlow(k).push(g); }
  else k.put('podSkin', new THREE.SphereGeometry(0.04 * s, 8, 6).translate(0, 0.07 * s, 0), p);
}

function RECIPES6() { return {
  hatchnursery(k, b) { // the Nursery Dome: rows of egg pods with a soft inner light, warming plates, tiny cradles, the keeper's stool
    const R = k.R;
    // two curved rows of egg pods round the room, every other one softly glowing
    for (const [r, n, off] of [[k.wallR(Math.PI, 0.6) - 0.65, 11, 0], [k.wallR(Math.PI, 0.6) - 1.45, 8, 0.12]]) for (let i = 0; i < n; i++) {
      const th = 0.75 + off + (i / (n - 1)) * (Math.PI * 2 - 1.5 - off * 2), p = k.P(th, r);
      eggPod(k, p, { s: 1.15 + R() * 0.3, glow: (i + (off ? 1 : 0)) % 2 === 0 }); k.block(p, 0.25);
    }
    // warming plates in the middle, under a hanging cluster of lamp pods
    warmingPlate(k, k.P(Math.PI / 2, 1.0), k.face(Math.PI / 2), R); warmingPlate(k, k.P(-Math.PI / 2, 1.0), k.face(-Math.PI / 2), R);
    podCluster(k, k.P(0, 0, 3.4), { n: 4, drop: 1.0 });
    // tiny cradles by the door side and the keeper's stool and a basket of soft nesting fluff
    cradle(k, k.P(0.55, k.wallR(0.55) - 0.75), k.face(0.55), { s: 0.42, fab: 0 }); cradle(k, k.P(-0.55, k.wallR(-0.55) - 0.75), k.face(-0.55), { s: 0.42, fab: 2 });
    shellSeat(k, k.P(Math.PI, 0.7), k.face(Math.PI) + Math.PI, { fab: 1, s: 0.7 });
    basket(k, k.P(Math.PI + 0.35, 1.0), { s: 0.8, fill: 'nacre' });
    rug(k, k.P(0, 0.2), 1.1);
    k.lights.push({ pos: k.P(0, 0.3, 2.6), intensity: 2.6, distance: 7 }, { pos: k.P(Math.PI, 1.6, 1.8), intensity: 1.8, distance: 5 });
    finishGlow(k);
  },
  greenhouse(k, b) { // the Greenhouse Dome: a central tree, vines climbing every wall, potting benches, watering tendrils
    const R = k.R, c = k.P(0, 0);
    // the central tree: a twisting trunk in a raised round bed, boughs of leaf clusters (glow plants) up top
    k.put('lacquerBronze', new THREE.CylinderGeometry(1.0, 1.08, 0.42, 28, 1, true).translate(0, 0.21, 0), c);
    k.put('bodyFine', new THREE.CircleGeometry(1.0, 28).rotateX(-Math.PI / 2).translate(0, 0.4, 0), c);
    k.put('rib', new THREE.TorusGeometry(1.04, 0.05, 6, 40).rotateX(Math.PI / 2).translate(0, 0.43, 0), c);
    const trunk = []; for (let i = 0; i <= 10; i++) { const f = i / 10; trunk.push(V(Math.sin(f * 5) * 0.12, 0.4 + f * 3.1, Math.cos(f * 4) * 0.1)); } k.put('rib', tube(trunk, 0.16, 24, 8, false, (t) => 1.4 - 0.6 * t), c);
    for (let j = 0; j < 6; j++) { const a = j * 1.05 + R() * 0.3, y0 = 2.0 + (j % 3) * 0.45, L2 = 0.9 + R() * 0.5, pts = [];
      for (let i = 0; i <= 6; i++) { const f = i / 6; pts.push(V(Math.sin(a) * f * L2, y0 + Math.sin(f * Math.PI) * 0.3, Math.cos(a) * f * L2)); }
      k.put('rib', tube(pts, 0.05, 12, 5, false, (t) => 1.2 - 0.6 * t), c);
      const e = pts[6]; plant(k, c.clone().add(V(e.x, e.y - 0.2, e.z)), 0.75); k.blockers.pop(); }
    plant(k, c.clone().add(V(0.3, 0.42, 0.2)), 0.7); plant(k, c.clone().add(V(-0.35, 0.42, -0.1)), 0.6);
    k.block(c, 1.25);
    // vines up the walls between the windows
    for (let i = 0; i < 9; i++) wallVine(k, 0.6 + (i / 8) * (Math.PI * 2 - 1.2), { h: 2.0 + R() * 0.9 });
    // potting benches along the back with trays of seedlings and pots
    for (const th of [Math.PI - 0.7, Math.PI + 0.7]) { const p = k.P(th, k.wallR(th) - 0.75); workbench(k, p, k.face(th) + Math.PI / 2, { len: 1.3 });
      for (const f of [-0.35, 0.35]) seedTray(k, at(p, Math.cos(k.face(th)) * f, 0.9, -Math.sin(k.face(th)) * f), k.face(th), R); }
    for (let i = 0; i < 5; i++) item(k, k.P(Math.PI + (i - 2) * 0.16, k.wallR(Math.PI) - 0.35), R() * 6, 'pots');
    // watering tendrils hanging from the crown, a glass bead of water at each tip
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2, top = k.P(a, 1.6, 3.6), tip = k.P(a + 0.2, 1.9, 2.3 + R() * 0.4);
      k.add('stem', tube([top, top.clone().lerp(tip, 0.5).add(V(0, -0.1, 0)), tip], 0.02, 10, 4, false, (t) => 1 - 0.6 * t));
      const d = new THREE.SphereGeometry(0.045, 8, 6); d.scale(1, 1.4, 1); d.translate(tip.x, tip.y - 0.05, tip.z); k.add('glass', d); }
    for (let i = 0; i < 3; i++) basket(k, k.P(1.1 + i * 0.25, k.wallR(1.2) - 0.5), { s: 0.85, fill: 'podSkin' });
    k.lights.push({ pos: k.P(0, 0.2, 3.0), intensity: 3.4, distance: 8 }, { pos: k.P(Math.PI, 2.0, 1.9), intensity: 2.0, distance: 6 });
    finishGlow(k);
  },
  keeper(k, b) { // the Keeper's House: a lived-in home below (table, notebooks, seed jars); bed and a look-out up top
    const R = k.R, T = b.tower, H1 = T.H1;
    towerLevels(k);
    { const tc = k.P(0.2, 0.35); table(k, tc, { r: 0.55, h: 0.72, fruit: true, seed: 611 }); seatsAround(k, tc, 2, 0.95, 0.4, 1);
      for (let i = 0; i < 3; i++) item(k, tc.clone().add(V((R() - 0.5) * 0.45, 0.74, (R() - 0.5) * 0.45)), R() * 6, 'scrolls'); }
    kettleHearth(k, k.P(Math.PI + 0.9, T.ri - 0.75), { r: 0.42, s: 0.65 }); k.block(k.P(Math.PI + 0.9, T.ri - 0.75), 0.55);
    shelfArc(k, Math.PI + 0.3, Math.PI + 1.3, [0.8, 1.3, 1.8], { goods: 'jars' });
    for (let i = 0; i < 4; i++) specimenJar(k, k.P(Math.PI + 0.45 + i * 0.22, k.wallR(Math.PI + 0.45 + i * 0.22, 1.3) - 0.2, 1.31), R, 0.9);
    plant(k, k.P(-1.2, T.ri - 0.5), 0.7);
    // up top: the bed, a wall of notebooks, and the look-out: a bench under the windows and a spyglass
    { const { p, rotY } = k.wall(Math.PI, 0.85, H1, 1.4); podBed(k, p, rotY, { w: 0.6, l: 1.0, canopy: true, fab: 2, seed: 612 }); k.blockers[k.blockers.length - 1].y = b.base + H1; }
    shelfArc(k, Math.PI + 0.7, Math.PI + 1.5, [0.7, 1.2, 1.7], { goods: 'scrolls', level: H1 });
    // (the stair comes up at about 5.9 rad and turns toward 0, so the look-out sits round the other side, clear of it)
    wallBench(k, 1.0, 1.9, { level: H1, fab: 1 });
    spyglass(k, k.P(2.35, k.wallR(2.35, H1 + 1.2) - 0.7, H1), k.face(2.35) + Math.PI);
    podCluster(k, k.P(0, 0, H1 + 2.6), { n: 3 });
    k.lights.push({ pos: k.P(0.2, 0.4, 2.2), intensity: 2.6, distance: 6 }, { pos: k.P(0, 0, H1 + 2.3), intensity: 3.2, distance: 7 });
    finishGlow(k);
  },
  seedvault(k, b) { // the Seed Vault: dark and cool, walls of seed drawers, a ladder, a few soft glowing labels
    const R = k.R, T = b.tower, H1 = T.H1;
    towerLevels(k);
    drawerWall(k, Math.PI + 0.25, Math.PI + 1.6, 0.35, 1.95); drawerWall(k, Math.PI - 1.5, Math.PI - 0.95, 0.35, 1.35);
    ladder(k, Math.PI + 0.9, { h: 2.2 });
    storage(k, k.P(-1.2, T.ri - 0.4), { n: 2, s: 0.6 });
    { const tc = k.P(0.3, 0.3); table(k, tc, { r: 0.5, h: 0.72, fruit: false, seed: 621 }); for (let i = 0; i < 5; i++) specimenJar(k, tc.clone().add(V((R() - 0.5) * 0.5, 0.74, (R() - 0.5) * 0.5)), R, 0.7); shellSeat(k, tc.clone().add(V(0.7, 0, 0.2)), 0, { fab: 3, s: 0.7 }); }
    for (let i = 0; i < 4; i++) basket(k, k.P(Math.PI + 1.75 + i * 0.2, T.ri - 0.2), { s: 0.7, fill: 'nacre' });
    // up top: more drawers all round, sacks of seed, a sorting bench
    drawerWall(k, 0.6, 2.2, 0.35, 1.7, { level: H1 }); drawerWall(k, -2.2, -0.6, 0.35, 1.7, { level: H1 });
    { const p = k.P(Math.PI, k.wallR(Math.PI, H1 + 1) - 0.8, H1); workbench(k, p, k.face(Math.PI) + Math.PI / 2, { len: 1.2 }); k.blockers[k.blockers.length - 1].y = b.base + H1;
      for (const f of [-0.3, 0.3]) seedTray(k, at(p, Math.cos(k.face(Math.PI)) * f, 0.9, -Math.sin(k.face(Math.PI)) * f), k.face(Math.PI), R); }
    podCluster(k, k.P(0, 0, H1 + 2.6), { n: 2 });
    k.lights.push({ pos: k.P(0.3, 0.3, 2.1), intensity: 1.8, distance: 5.5 }, { pos: k.P(0, 0, H1 + 2.2), intensity: 2.2, distance: 6 });
    finishGlow(k);
  },
  pottingshed(k, b) { // the Potting Shed: tools on the walls, sacks of soil, trays of seedlings on benches
    const R = k.R;
    for (const sd of [-1, 1]) { const th = sd * Math.PI / 2, p = k.P(th, k.wallR(th) - 0.8); workbench(k, p, k.face(th) + Math.PI / 2, { len: 1.8 });
      for (const f of [-0.55, 0, 0.55]) seedTray(k, at(p, Math.cos(k.face(th)) * f, 0.9, -Math.sin(k.face(th)) * f), k.face(th), R); }
    toolRack(k, Math.PI - 0.55, 1.6, { width: 1.3 }); toolRack(k, Math.PI + 0.55, 1.6, { width: 1.3 });
    // sacks of loam slumped by the back wall, one spilling
    for (let i = 0; i < 6; i++) { const th = Math.PI + (i - 2.5) * 0.17, p = k.P(th, k.wallR(th) - 0.55 - (i % 2) * 0.25), s2 = 0.85 + R() * 0.35;
      k.put('bodyFine', new THREE.SphereGeometry(0.26 * s2, 12, 8).scale(1, 1.25, 0.85).translate(0, 0.3 * s2, 0), p, R() * 6);
      k.put('rib', new THREE.TorusGeometry(0.1 * s2, 0.02, 4, 10).rotateX(Math.PI / 2).translate(0, 0.62 * s2, 0), p); k.block(p, 0.35); }
    { const sp = k.P(Math.PI + 0.75, k.wallR(Math.PI + 0.75) - 1.1); k.put('bodyFine', new THREE.SphereGeometry(0.42, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.25, 1), sp); }
    // stacks of empty shell pots, a watering pod, a big trough of seedlings in the middle
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) k.put('nacre', new THREE.CylinderGeometry(0.11, 0.08, 0.14, 10, 1, true).translate(0, 0.07 + j * 0.06, 0), k.P(0.8 + i * 0.16, k.wallR(0.9) - 0.4));
    { const tc = k.P(0, 1.0); k.put('lacquerBronze', softBox({ w: 0.8, h: 0.25, d: 0.32, e1: 0.25, e2: 0.2, nu: 14, nv: 6 }).translate(0, 0.28, 0), tc, b.yaw + Math.PI / 2);
      for (let i = 0; i < 4; i++) seedTray(k, at(tc, Math.sin(b.yaw + Math.PI / 2) * (i - 1.5) * 0.4, 0.5, Math.cos(b.yaw + Math.PI / 2) * (i - 1.5) * 0.4), b.yaw, R, { w: 0.36 }); k.block(tc, 0.9); }
    hangingFood(k, k.P(Math.PI, 1.6), { r: 0.5, y: 2.3 }); // bunches of drying herbs
    k.lights.push({ pos: k.P(0, 1.0, 2.2), intensity: 2.8, distance: 7 }, { pos: k.P(Math.PI, 2.0, 2.0), intensity: 2.0, distance: 6 });
    finishGlow(k);
  },
  sporelab(k, b) { // the Spore Lab: shelves of glass jars, a great lens on a stand, drying racks of spore discs
    const R = k.R;
    shelfArc(k, Math.PI - 1.2, Math.PI - 0.35, [0.9, 1.4, 1.9], { goods: 'jars' });
    for (let i = 0; i < 8; i++) { const th = Math.PI + 0.35 + (i % 4) * 0.2, y = i < 4 ? 0.91 : 1.41; specimenJar(k, k.P(th, k.wallR(th, y) - 0.2, y), R, 0.85); }
    k.useWall(Math.PI + 0.25, Math.PI + 1.2, 0.8, 1.6); shelfArc(k, Math.PI + 0.25, Math.PI + 1.2, [0.9, 1.4], { goods: 'pods', depth: 0.3 });
    // the great lens: a bronze stand with a ring of nacre round a glass disc, over a tray of spores
    { const p = k.P(0.95, 1.5), rot = k.face(0.95); workbench(k, p, rot + Math.PI / 2, { len: 1.3 }); starLens(k, at(p, 0, 0.88, 0), rot, { s: 0.55 });
      for (let i = 0; i < 4; i++) specimenJar(k, at(p, Math.cos(rot) * (i - 1.5) * 0.25, 0.88, -Math.sin(rot) * (i - 1.5) * 0.25 + 0.15), R, 0.6); }
    // drying racks: tall frames with shelves of spore discs
    for (const th of [-1.0, -1.7]) { const p = k.P(th, k.wallR(th) - 0.6), rot = k.face(th);
      for (const sx of [-0.4, 0.4]) k.put('rib', tube([V(sx, 0, 0), V(sx, 1.9, 0)], 0.03, 4, 5), p, rot);
      for (let j = 0; j < 5; j++) { const y = 0.3 + j * 0.36; k.put('lacquer', new THREE.BoxGeometry(0.85, 0.02, 0.4).translate(0, y, 0), p, rot);
        for (let i = 0; i < 3; i++) k.put(i % 2 ? 'nacre' : 'plate', tint(new THREE.CylinderGeometry(0.1, 0.1, 0.015, 12).translate((i - 1) * 0.26, y + 0.02, 0), plateColor(R, 0.3)), p, rot); }
      k.block(p, 0.5); }
    // a big glass vessel in the middle with spores drifting inside (a few soft lime motes, still)
    { const c = k.P(0, 0.6); k.put('lacquerBronze', new THREE.CylinderGeometry(0.42, 0.5, 0.3, 20).translate(0, 0.15, 0), c);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, rr = (y) => 0.44 * Math.sin(Math.min(1, (y + 0.1) / 1.1) * Math.PI * 0.9) + 0.06; const pts = []; for (let j = 0; j <= 8; j++) { const y = j / 8 * 1.2; pts.push(V(Math.sin(a) * rr(y), 0.3 + y, Math.cos(a) * rr(y))); } k.put('lacquerBronze', tube(pts, 0.018, 12, 4), c); }
      k.put('lacquerBronze', new THREE.TorusGeometry(0.47, 0.03, 6, 28).rotateX(Math.PI / 2).translate(0, 0.85, 0), c); // a ribbed bronze cage round the drifting spores
      for (let i = 0; i < 9; i++) { const g = new THREE.SphereGeometry(0.025 + R() * 0.02, 6, 4); g.translate(c.x + (R() - 0.5) * 0.5, c.y + 0.5 + R() * 0.7, c.z + (R() - 0.5) * 0.5); softGlow(k).push(g); }
      k.block(c, 0.65); }
    shellSeat(k, k.P(1.3, 1.0), k.face(1.3) + Math.PI, { fab: 2, s: 0.75 });
    k.lights.push({ pos: k.P(0.95, 1.4, 2.0), intensity: 2.6, distance: 6 }, { pos: k.P(Math.PI, 1.0, 2.2), intensity: 2.2, distance: 6 });
    finishGlow(k);
  },
  roost(k, b) { // the Hatchling Roost: perch trees, nests and feed bins below; up top perches round the windows, hatchlings resting
    const R = k.R, T = b.tower, H1 = T.H1;
    towerLevels(k);
    perchTree(k, k.P(0, 0.2), { h: 2.4, nests: 3, seed: 631 }); k.block(k.P(0, 0.2), 0.5);
    for (let i = 0; i < 3; i++) { const p = k.P(Math.PI + 0.6 + i * 0.45, T.ri - 0.35); basket(k, p, { s: 0.9, fill: i === 1 ? 'nacre' : 'podSkin' }); }
    storage(k, k.P(-1.3, T.ri - 0.4), { n: 2, s: 0.6 });
    const perched = (p, rot) => { const g = hatchlingGeometry(new THREE.Color(0.8, 0.95, 0.7)); g.deleteAttribute('color'); g.applyMatrix4(new THREE.Matrix4().makeRotationX(-0.25)); g.scale(1.1, 1.1, 1.1); k.put('nacreLight', g, p, rot); };
    // hatchlings resting on the tree's boughs and on the nests
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; perched(k.P(0, 0.2).add(V(Math.sin(a) * 0.55, 1.2 + i * 0.32, Math.cos(a) * 0.55)), a + Math.PI / 2); }
    // up top: a ring of perch rails under the windows, nests along a shelf, more hatchlings
    for (const th of [0.5, Math.PI / 2 + 0.4, Math.PI, -Math.PI / 2 - 0.4, -0.5]) {
      const a = k.P(th - 0.25, k.wallR(th - 0.25, H1 + 1.1) - 0.35, H1 + 1.1), c2 = k.P(th + 0.25, k.wallR(th + 0.25, H1 + 1.1) - 0.35, H1 + 1.1);
      k.add('rib', tube([a, a.clone().lerp(c2, 0.5).add(V(0, -0.05, 0)), c2], 0.03, 10, 5));
      for (const f of [0.3, 0.7]) if (R() < 0.75) perched(a.clone().lerp(c2, f).add(V(0, 0.07, 0)), k.face(th) + Math.PI);
    }
    for (let i = 0; i < 4; i++) { const th = Math.PI + 0.7 + i * 0.25, p = k.P(th, k.wallR(th, H1 + 0.5) - 0.4, H1); const nest = new THREE.TorusGeometry(0.17, 0.07, 6, 16); nest.rotateX(Math.PI / 2); nest.translate(0, 0.08, 0); k.put(k.fab(3), nest, p);
      eggPod(k, p.clone().add(V(0, -0.45, 0)), { s: 0.7, glow: i % 2 === 0 }); }
    podCluster(k, k.P(0, 0, H1 + 2.6), { n: 3 });
    k.lights.push({ pos: k.P(0, 0.6, 2.4), intensity: 2.6, distance: 6 }, { pos: k.P(0, 0, H1 + 2.3), intensity: 3.0, distance: 7 });
    finishGlow(k);
  },
}; }
