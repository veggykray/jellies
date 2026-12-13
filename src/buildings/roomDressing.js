// Room dressing: the lived-in layer for district interiors. After a room's recipe has placed its big
// furniture, dressRoom() fills what's left with clutter that suits the building's function: sacks and
// chests along the walls, pots and fungi, mats and seating clusters on open floor, tapestries and
// plaques on bare wall, bundles and garlands hanging from the ceiling.
//
// Everything goes through the RoomKit's per-material lists, so it merges into the room's existing draw
// calls (a theme may add one or two materials at most). Placement keeps clear: the doorway and a lane to
// the middle of the room, the tower stairs (clutter only tucks UNDER the high part of the flight), the
// stairwell and the landing upstairs, and every piece of furniture already placed.
import * as THREE from 'three';
import { scallop, item, table, pouf, basket, rug, storage } from './interiorKit.js';
import { softBox, pillowGeometry } from './softFurnishings.js';
import { shellPotGeometry } from '../props.js';
import { plateColor } from '../materials/chitin.js';
import { tube, gridGeometry, tint, lerp, clamp } from '../util.js';
import { WALL } from './districtBuilding.js';

const TAU = Math.PI * 2, PI = Math.PI;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
/** a copy of a thin sheet facing the other way (cloth seen from both sides) */
function backFace(g) {
  const c = (g.index ? g.toNonIndexed() : g.clone()), p = c.attributes.position, uv = c.attributes.uv;
  for (let i = 0; i < p.count; i += 3) for (const a of [p, uv]) if (a) { for (let j = 0; j < a.itemSize; j++) { const t = a.array[(i + 1) * a.itemSize + j]; a.array[(i + 1) * a.itemSize + j] = a.array[(i + 2) * a.itemSize + j]; a.array[(i + 2) * a.itemSize + j] = t; } }
  c.deleteAttribute('normal'); c.computeVertexNormals();
  return c;
}

/* ================================================================== props (local space: floor y = 0, front = +z) */

/** a lumpy tied sack (grain, feed, fibre) */
function sack(k, p, rot, { s = 1, fab = 0 } = {}) {
  const R = k.R, ph = R() * 6;
  const g = new THREE.SphereGeometry(0.26, 12, 9), q = g.attributes.position;
  for (let i = 0; i < q.count; i++) {
    let x = q.getX(i), y = q.getY(i), z = q.getZ(i);
    const up = (y + 0.26) / 0.52; // 0 bottom .. 1 top
    const squash = 1 + 0.25 * (1 - up) - 0.55 * Math.max(0, up - 0.7) / 0.3;
    x *= squash; z *= squash * 0.85;
    const lump = 1 + 0.07 * Math.sin(x * 19 + ph) * Math.cos(z * 17 + y * 9);
    q.setXYZ(i, x * lump, y < -0.2 ? -0.2 + (y + 0.2) * 0.2 : y * 1.15, z * lump);
  }
  g.computeVertexNormals(); g.translate(0, 0.25, 0); g.scale(s, s, s);
  k.put(k.fab(fab), g, p, rot);
  k.put('stem', new THREE.CylinderGeometry(0.05 * s, 0.07 * s, 0.1 * s, 8).translate(0, 0.58 * s, 0), p, rot);
  k.put('rib', new THREE.TorusGeometry(0.055 * s, 0.014 * s, 4, 10).rotateX(PI / 2).translate(0, 0.56 * s, 0), p, rot);
  if (R() < 0.5) { // a spill of whatever's inside
    for (let i = 0; i < 4; i++) k.put('nacreLight', new THREE.SphereGeometry(0.035, 6, 4).translate(0.25 * s + R() * 0.15, 0.03, 0.15 + (R() - 0.5) * 0.2), p, rot);
  }
}

/** a lidded shell chest with rib straps; sometimes open with goods showing */
function chest(k, p, rot, { s = 1, open = false, y = 0 } = {}) {
  const w = 0.32 * s, h = 0.2 * s, d = 0.22 * s;
  k.put('lacquer', softBox({ w, h, d, e1: 0.2, e2: 0.18, nu: 16, nv: 6 }).translate(0, y + h, 0), p, rot);
  for (const x of [-w * 0.55, w * 0.55]) k.put('rib', new THREE.BoxGeometry(0.035, h * 2 + 0.02, d * 2 + 0.03).translate(x, y + h, 0), p, rot);
  if (open) {
    k.put('lacquerBronze', softBox({ w, h: 0.035 * s, d, e1: 0.3, e2: 0.18, nu: 12, nv: 4 }).rotateX(-1.2).translate(0, y + h * 2 + d * 0.8, -d * 0.95), p, rot);
    item(k, V(0, y + h * 1.6, 0).applyAxisAngle(V(0, 1, 0), rot).add(p), rot, 'goods');
  } else {
    k.put('lacquerBronze', softBox({ w: w * 1.03, h: 0.045 * s, d: d * 1.03, e1: 0.3, e2: 0.18, nu: 12, nv: 4 }).translate(0, y + h * 2, 0), p, rot);
    k.put('metal', new THREE.TorusGeometry(0.03 * s, 0.008, 4, 10).translate(0, y + h * 1.7, d + 0.01), p, rot);
  }
}

/** two or three chests stacked */
function chestStack(k, p, rot) {
  const R = k.R, s1 = 1.1 + R() * 0.2;
  chest(k, p, rot, { s: s1 });
  const top = p.clone().add(V((R() - 0.5) * 0.08, 0, (R() - 0.5) * 0.06));
  chest(k, top, rot + (R() - 0.5) * 0.4, { s: 0.85, y: 0.49 * s1, open: R() < 0.4 });
}

/** big floor jars: storage pots of different sizes, one with a lid */
function jarGroup(k, p, rot) {
  const R = k.R, n = 2 + Math.floor(R() * 2);
  for (let i = 0; i < n; i++) {
    const s = 1.1 + R() * 0.8, a = rot + i * 2.1, d = i ? 0.25 + R() * 0.08 : 0;
    const q = p.clone().add(V(Math.sin(a) * d, 0, Math.cos(a) * d));
    k.put('nacre', shellPotGeometry(s), q, R() * TAU);
    if (i === 0) k.put('lacquerBronze', new THREE.SphereGeometry(0.2 * s, 12, 4, 0, TAU, 0, PI / 2).scale(1, 0.35, 1).translate(0, 0.37 * s, 0), q, 0);
  }
}

/** a clump of fungi: pale stalks, flat ruffled caps, a few with softly glowing gills */
function fungi(k, p, rot, { n = 5, s = 1 } = {}) {
  const R = k.R;
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, d = R() * 0.22 * s, h = (0.12 + R() * 0.3) * s, cr = (0.06 + R() * 0.08) * s;
    const x = Math.sin(a) * d, z = Math.cos(a) * d;
    k.put('stem', new THREE.CylinderGeometry(cr * 0.25, cr * 0.38, h, 6).translate(x, h / 2, z), p, rot);
    const cap = new THREE.SphereGeometry(cr, 10, 4, 0, TAU, 0, PI * 0.45); cap.scale(1, 0.55, 1);
    { const q = cap.attributes.position; for (let j = 0; j < q.count; j++) { const ang = Math.atan2(q.getX(j), q.getZ(j)); q.setY(j, q.getY(j) + Math.sin(ang * 7 + i) * cr * 0.06); } cap.computeVertexNormals(); }
    k.put('nacreLight', cap.translate(x, h - cr * 0.1, z), p, rot);
    if (i % 2 === 0) k.put('glowTeal', new THREE.CircleGeometry(cr * 0.8, 8).rotateX(PI / 2).translate(x, h - cr * 0.12, z), p, rot);
  }
}

/** a pile of rolled scrolls and stacked tablets */
function scrollPile(k, p, rot) {
  const R = k.R;
  for (let i = 0; i < 5; i++) {
    const L = 0.35 + R() * 0.2, g = new THREE.CylinderGeometry(0.035, 0.035, L, 8); g.rotateZ(PI / 2); g.rotateY((R() - 0.5) * 0.6);
    g.translate((R() - 0.5) * 0.15, 0.035 + Math.floor(i / 2) * 0.06, (i % 2) * 0.08 - 0.04);
    k.put('pipingGold', g, p, rot);
    k.put('lacquerBronze', new THREE.CylinderGeometry(0.04, 0.04, 0.02, 8).rotateZ(PI / 2).translate(L / 2, 0, 0).applyMatrix4(new THREE.Matrix4().makeRotationY((R() - 0.5) * 0.6)).translate((R() - 0.5) * 0.15, 0.035 + Math.floor(i / 2) * 0.06, (i % 2) * 0.08 - 0.04), p, rot);
  }
  for (let i = 0; i < 3; i++) k.put(i % 2 ? 'lacquer' : 'rib', new THREE.BoxGeometry(0.26, 0.03, 0.2).rotateY((R() - 0.5) * 0.5).translate(0.32, 0.015 + i * 0.032, 0), p, rot);
}

/** bolts of cloth lying in a stack, one unrolled a little */
function clothBolts(k, p, rot) {
  const R = k.R;
  for (let i = 0; i < 4; i++) {
    const g = new THREE.CylinderGeometry(0.09, 0.09, 0.55, 12); g.rotateZ(PI / 2);
    const row = i < 3 ? 0 : 1, x = 0, z = row ? 0 : (i - 1) * 0.185;
    g.translate(x, 0.09 + row * 0.16, z + (row ? 0 : 0)); k.put(k.fab(i + 1), g, p, rot);
  }
  const tail = gridGeometry(6, 8, (u, v) => V(lerp(-0.26, 0.26, u), 0.18 * (1 - v) + 0.008, 0.27 + v * 0.45 + Math.sin(v * 5) * 0.01));
  k.put(k.fab(4), tail, p, rot);
}

/** tall tools leaning against the wall: poles with hooked, scoop and blade heads */
function leaningTools(k, p, rot) {
  const R = k.R;
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * 0.16, L = 1.3 + R() * 0.4, lean = 0.22 + R() * 0.08;
    const top = V(x + (R() - 0.5) * 0.1, L, -lean), bot = V(x, 0, 0.12);
    k.put('rib', tube([bot, top], 0.022, 2, 5), p, rot);
    const h = i % 3;
    if (h === 0) k.put('nacreLight', scallop(0.16, 7, 0.7, 0.2).rotateX(-PI / 2 + 0.3).translate(bot.x, 0.06, bot.z + 0.05), p, rot);
    else if (h === 1) k.put('metal', tube([top, top.clone().add(V(0.12, 0.05, 0)), top.clone().add(V(0.15, -0.12, 0))], 0.018, 6, 4), p, rot);
    else k.put('metal', new THREE.ConeGeometry(0.05, 0.22, 6).translate(top.x, top.y + 0.1, top.z), p, rot);
  }
}

/** coiled rope on the floor */
function ropeCoil(k, p, rot) {
  for (let i = 0; i < 4; i++) k.put('stem', new THREE.TorusGeometry(0.2 - i * 0.012, 0.025, 5, 22).rotateX(PI / 2).translate(0, 0.025 + i * 0.045, 0), p, rot);
  k.put('stem', tube([V(0.19, 0.2, 0), V(0.3, 0.1, 0.1), V(0.42, 0.02, 0.15)], 0.025, 6, 5), p, rot);
}

/** a stack of finished roof plates (shellwright's work in progress) */
function plateStack(k, p, rot) {
  const R = k.R;
  for (let i = 0; i < 5; i++) {
    const pl = scallop(0.38, 9, 0.75, 0.18); pl.rotateX(-PI / 2 + 0.04); pl.rotateY((R() - 0.5) * 0.5); pl.translate(0, 0.04 + i * 0.05, 0.05);
    tint(pl, plateColor(R, i * 0.13)); k.put('plate', pl, p, rot);
  }
}

/** rib offcuts in a bundle tied with cord, leaning */
function ribBundle(k, p, rot) {
  const R = k.R;
  for (let i = 0; i < 6; i++) { const x = (R() - 0.5) * 0.16, z = (R() - 0.5) * 0.12, L = 0.9 + R() * 0.5; const pts = []; for (let j = 0; j <= 4; j++) { const f = j / 4; pts.push(V(x + Math.sin(f * 2) * 0.05, f * L, z - f * 0.2)); } k.put('rib', tube(pts, 0.022, 6, 4), p, rot); }
  k.put('stem', new THREE.TorusGeometry(0.11, 0.015, 4, 14).rotateX(PI / 2 - 0.2).translate(0, 0.45, -0.08), p, rot);
}

/** a three-legged stool */
function stool(k, p, rot, { h = 0.45, fab = -1 } = {}) {
  k.put('lacquerBronze', new THREE.CylinderGeometry(0.18, 0.16, 0.05, 14).translate(0, h, 0), p, rot);
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; k.put('rib', tube([V(Math.sin(a) * 0.17, 0, Math.cos(a) * 0.17), V(Math.sin(a) * 0.1, h - 0.02, Math.cos(a) * 0.1)], 0.022, 3, 4), p, rot); }
  if (fab >= 0) k.put(k.fab(fab), softBox({ w: 0.16, h: 0.035, d: 0.16, e1: 0.4, e2: 0.9, nu: 14, nv: 5 }).translate(0, h + 0.05, 0), p, rot);
}

/** a heap of floor cushions */
function cushionHeap(k, p, rot) {
  const R = k.R;
  for (let i = 0; i < 3; i++) { const pg = pillowGeometry({ w: 0.24, h: 0.08, d: 0.2, pinch: 0.5 }); pg.rotateY(R() * 2); pg.rotateX((R() - 0.5) * 0.4); pg.translate((R() - 0.5) * 0.25, 0.08 + i * 0.1, (R() - 0.5) * 0.2); k.put(k.fab(i), pg, p, rot); }
}

/** toys: little balls, blocks, a rolling hoop, a soft beastie */
function toys(k, p, rot) {
  const R = k.R;
  for (let i = 0; i < 4; i++) k.put(k.fab(i), new THREE.SphereGeometry(0.05 + R() * 0.04, 8, 6).translate((R() - 0.5) * 0.6, 0.06, (R() - 0.5) * 0.5), p, rot);
  for (let i = 0; i < 5; i++) k.put(i % 2 ? 'lacquer' : 'nacreLight', new THREE.BoxGeometry(0.08, 0.08, 0.08).rotateY(R()).translate((R() - 0.5) * 0.4 + 0.2, 0.04 + (i === 4 ? 0.08 : 0), (R() - 0.5) * 0.3), p, rot);
  k.put('rib', new THREE.TorusGeometry(0.16, 0.015, 4, 20).rotateY(0.3).translate(-0.25, 0.16, 0.1), p, rot);
  k.put(k.fab(2), softBox({ w: 0.1, h: 0.08, d: 0.14, e1: 0.8, e2: 0.8, nu: 10, nv: 6 }).translate(0.1, 0.08, -0.2), p, rot);
  for (const x of [-0.05, 0.05]) k.put('nacre', new THREE.SphereGeometry(0.03, 6, 4).translate(0.1 + x, 0.17, -0.12), p, rot);
}

/** a water jar: tall nacre amphora on a ring stand with a ladle */
function waterJar(k, p, rot) {
  const prof = [[0, 0], [0.12, 0], [0.2, 0.08], [0.24, 0.3], [0.2, 0.55], [0.11, 0.68], [0.12, 0.74], [0.1, 0.74], [0, 0.7]].map(([x, y]) => new THREE.Vector2(x, y));
  k.put('nacre', new THREE.LatheGeometry(prof, 16), p, rot);
  k.put('rib', new THREE.TorusGeometry(0.17, 0.025, 5, 18).rotateX(PI / 2).translate(0, 0.06, 0), p, rot);
  k.put('lacquerBronze', tube([V(0.04, 0.72, 0), V(0.1, 0.95, 0.02), V(0.14, 0.98, 0.03)], 0.012, 6, 4), p, rot);
}

/** a nest heap of fronds and soft fibre with an egg or two */
function nestHeap(k, p, rot) {
  const R = k.R;
  k.put(k.fab(3), new THREE.TorusGeometry(0.22, 0.09, 6, 16).rotateX(PI / 2).scale(1, 0.7, 1).translate(0, 0.07, 0), p, rot);
  for (let i = 0; i < 10; i++) { const a = R() * TAU, L = 0.25 + R() * 0.2; k.put('stem', tube([V(Math.sin(a) * 0.15, 0.04, Math.cos(a) * 0.15), V(Math.sin(a) * (0.15 + L), 0.02 + R() * 0.15, Math.cos(a) * (0.15 + L))], 0.01, 2, 3), p, rot); }
  for (let i = 0; i < 2; i++) k.put('nacre', new THREE.SphereGeometry(0.06, 10, 8).scale(1, 1.3, 1).translate((i - 0.5) * 0.1, 0.1, 0), p, rot);
}

/** an orrery: the stargazer's model of the sky; nested rings round a softly glowing core */
function orrery(k, p, rot) {
  k.put('lacquerBronze', new THREE.CylinderGeometry(0.3, 0.42, 0.18, 20).translate(0, 0.09, 0), p, rot);
  k.put('rib', tube([V(0, 0.18, 0), V(0, 0.95, 0)], 0.035, 3, 6), p, rot);
  k.put('egg', new THREE.SphereGeometry(0.13, 16, 12).translate(0, 1.15, 0), p, rot);
  [[0.34, 0.3, 0.0], [0.52, -0.5, 1.2], [0.7, 0.15, 2.4]].forEach(([r, tilt, ph], i) => {
    k.put('metal', new THREE.TorusGeometry(r, 0.012, 4, 40).rotateX(PI / 2 + tilt).rotateY(ph).translate(0, 1.15, 0), p, rot);
    const a = ph + 1.0, b = V(Math.cos(a) * r, 0, Math.sin(a) * r).applyAxisAngle(V(1, 0, 0), tilt).applyAxisAngle(V(0, 1, 0), ph);
    k.put(i === 1 ? 'glowTeal' : 'nacre', new THREE.SphereGeometry(0.04 + i * 0.012, 10, 8).translate(b.x, 1.15 + b.y, b.z), p, rot);
  });
  k.put('metal', tube([V(0, 0.95, 0), V(0.4, 1.0, 0), V(0.75, 1.1, 0)], 0.01, 6, 3).rotateY(0.6), p, rot);
}

/** a chart table: drawings held flat with weights, rolled charts, a lens on a stand */
function chartTable(k, p, rot) {
  const R = k.R;
  k.put('lacquer', softBox({ w: 0.6, h: 0.035, d: 0.4, e1: 0.2, e2: 0.15, nu: 16, nv: 4 }).translate(0, 0.8, 0), p, rot);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.put('rib', tube([V(x * 0.5, 0, z * 0.33), V(x * 0.46, 0.78, z * 0.3)], 0.03, 3, 5), p, rot);
  k.put('pearl', new THREE.PlaneGeometry(0.75, 0.5).rotateX(-PI / 2).rotateY(0.1).translate(0, 0.84, 0), p, rot);
  k.put('chart', new THREE.CircleGeometry(0.16, 20).rotateX(-PI / 2).translate(0.2, 0.842, 0.05), p, rot);
  for (const [x, z] of [[-0.32, -0.2], [0.33, -0.2], [-0.3, 0.2]]) k.put('lacquerBronze', new THREE.SphereGeometry(0.035, 8, 6).translate(x, 0.86, z), p, rot);
  for (let i = 0; i < 3; i++) k.put('pearl', new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8).rotateZ(PI / 2).rotateY((R() - 0.5) * 0.3).translate(0, 0.33, (i - 1) * 0.08), p, rot);
  k.put('lacquerBronze', new THREE.BoxGeometry(0.9, 0.025, 0.55).translate(0, 0.28, 0), p, rot);
}

/** a low prep / work table with goods on it */
function workTable(k, p, rot, goods = 'pots') {
  const R = k.R;
  k.put('lacquerBronze', softBox({ w: 0.55, h: 0.04, d: 0.32, e1: 0.2, e2: 0.15, nu: 16, nv: 4 }).translate(0, 0.72, 0), p, rot);
  for (const x of [-0.45, 0.45]) k.put('rib', tube([V(x, 0, -0.25), V(x, 0.7, 0), V(x, 0, 0.25)], 0.03, 6, 5), p, rot);
  k.put('rib', tube([V(-0.45, 0.3, 0), V(0.45, 0.3, 0)], 0.025, 3, 5), p, rot);
  const m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), rot), V(1, 1, 1));
  for (let i = 0; i < 3; i++) item(k, V(-0.35 + i * 0.35, 0.76, (R() - 0.5) * 0.2).applyMatrix4(m), rot + R(), goods);
}

/** a raised fungus garden: a ring planter of shell with fungi and glow fronds (hermit's focal piece) */
function fungusGarden(k, p, rot) {
  const prof = [[0.55, 0], [0.62, 0.02], [0.64, 0.38], [0.6, 0.42], [0.55, 0.4], [0.55, 0.3]].map(([x, y]) => new THREE.Vector2(x, y));
  k.put('bodyFine', new THREE.LatheGeometry(prof, 28), p, rot);
  k.put('rib', new THREE.TorusGeometry(0.62, 0.035, 6, 36).rotateX(PI / 2).translate(0, 0.41, 0), p, rot);
  k.put('stem', new THREE.CircleGeometry(0.56, 24).rotateX(-PI / 2).translate(0, 0.33, 0), p, rot);
  const R = k.R;
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + R(), d = 0.25 + R() * 0.12; fungi(k, p.clone().add(V(Math.sin(a) * d, 0.33, Math.cos(a) * d)), R() * TAU, { n: 5, s: 1.2 }); }
  fungi(k, p.clone().add(V(0, 0.33, 0)), 0, { n: 3, s: 2.0 });
}

/** a cart loaded with spare lamp pods (lamp-keeper's focal on the ground floor) */
function lampCart(k, p, rot) {
  const R = k.R;
  k.put('lacquer', softBox({ w: 0.55, h: 0.12, d: 0.35, e1: 0.15, e2: 0.2, nu: 16, nv: 4 }).translate(0, 0.42, 0), p, rot);
  for (const x of [-0.42, 0.42]) { k.put('rib', new THREE.TorusGeometry(0.2, 0.03, 5, 18).rotateY(PI / 2).translate(x, 0.2, 0.36), p, rot); k.put('rib', new THREE.TorusGeometry(0.2, 0.03, 5, 18).rotateY(PI / 2).translate(x, 0.2, -0.36), p, rot); }
  k.put('rib', tube([V(-0.55, 0.45, 0), V(-0.95, 0.75, 0)], 0.025, 3, 5), p, rot);
  for (let i = 0; i < 7; i++) { const s = 0.07 + R() * 0.03; k.put(i % 3 ? 'nacreLight' : 'egg', new THREE.SphereGeometry(s, 10, 8).scale(1, 1.3, 1).translate((R() - 0.5) * 0.8, 0.56 + s, (R() - 0.5) * 0.45), p, rot); }
}

/* ---------------------------------------------------------------- wall decor (placed at a wall point, facing in) */

/** a woven hanging following the curve of the wall, on a rod */
function tapestry(k, th, y, level, { w = 0.9, h = 1.1, fab = 0 } = {}) {
  const r0 = k.wallR(th, level + y) - 0.05, half = w / 2 / r0;
  const g = gridGeometry(10, 8, (u, v) => {
    const a = th + (u - 0.5) * 2 * half, yy = level + y - v * h;
    return k.P(a, k.wallR(a, yy) - 0.05 - 0.02 * Math.sin(u * PI * 5) * v, yy);
  }, { flip: true });
  k.add(k.fab(fab), g); k.add(k.fab(fab), backFace(g));
  const rod = []; for (let i = 0; i <= 6; i++) { const a = th + ((i / 6) - 0.5) * 2 * half * 1.12; rod.push(k.P(a, k.wallR(a, level + y + 0.04) - 0.07, level + y + 0.04)); }
  k.add('rib', tube(rod, 0.022, 10, 5));
  // a fringe of beads along the hem
  for (let i = 0; i < 5; i++) { const a = th + ((i + 0.5) / 5 - 0.5) * 2 * half; const q = k.P(a, k.wallR(a, level + y - h) - 0.08, level + y - h - 0.05); k.add('nacre', new THREE.SphereGeometry(0.025, 6, 4).translate(q.x, q.y, q.z)); }
}

/** a scalloped shell plaque on the wall */
function plaque(k, th, y, level) {
  const p = k.P(th, k.wallR(th, level + y) - 0.06, level + y), n = k.b.car.N(th, k.b.car.tAtY(level + y)).negate();
  const g = scallop(0.26, 9, 1.4, 0.15); g.lookAt(n); g.translate(p.x, p.y, p.z); tint(g, plateColor(k.R, k.R()));
  k.add('plate', g);
}

/** a bundle (dried fronds, herbs, or a skein) hanging from a peg in the wall */
function wallBundle(k, th, y, level, kind = 'herbs') {
  const p = k.P(th, k.wallR(th, level + y) - 0.12, level + y), R = k.R;
  k.add('rib', tube([k.P(th, k.wallR(th, level + y) + 0.02, level + y), p], 0.018, 2, 4));
  if (kind === 'skein') { for (let i = 0; i < 3; i++) { const t = new THREE.TorusGeometry(0.08, 0.025, 5, 12).scale(1, 2.2, 1); t.rotateY(R() * 3); t.translate(p.x + (i - 1) * 0.04, p.y - 0.18, p.z); k.add(k.fab(i + 1), t); } return; }
  for (let i = 0; i < 7; i++) { const a = R() * TAU, L = 0.3 + R() * 0.25; k.add('stem', tube([p, p.clone().add(V(Math.sin(a) * 0.08, -L, Math.cos(a) * 0.08))], 0.011, 2, 3)); }
  k.add('stem', new THREE.TorusGeometry(0.035, 0.015, 4, 8).rotateX(PI / 2).translate(p.x, p.y - 0.04, p.z));
}

/** a short single shelf board with a few things on it */
function wallShelf(k, th, y, level, goods) {
  const r0 = k.wallR(th, level + y), half = 0.4 / r0;
  const slab = gridGeometry(8, 1, (u, v) => { const a = lerp(th - half, th + half, u); return k.P(a, k.wallR(a, level + y) - 0.02 - v * 0.26, level + y); }, { flip: true });
  k.add('lacquer', slab);
  const lip = []; for (let i = 0; i <= 6; i++) { const a = lerp(th - half, th + half, i / 6); lip.push(k.P(a, k.wallR(a, level + y) - 0.28, level + y - 0.02)); }
  k.add('rib', tube(lip, 0.022, 10, 4));
  for (let i = 0; i < 3; i++) { const a = lerp(th - half * 0.7, th + half * 0.7, i / 2); item(k, k.P(a, k.wallR(a, level + y) - 0.15, level + y), k.face(a), goods); }
}

/* ---------------------------------------------------------------- hanging from the ceiling */

/** a garland drooping between two ceiling points, hung with pennants or beads */
function garland(k, a, b, { pennants = true } = {}) {
  const pts = []; for (let i = 0; i <= 12; i++) { const f = i / 12; pts.push(a.clone().lerp(b, f).add(V(0, -Math.sin(f * PI) * 0.35, 0))); }
  k.add('stem', tube(pts, 0.008, 16, 3));
  for (let i = 1; i < 12; i++) {
    const q = pts[i];
    if (pennants) { const g = new THREE.BufferGeometry().setFromPoints([V(-0.06, 0, 0), V(0.06, 0, 0), V(0, -0.14, 0)]); g.computeVertexNormals(); const dir = b.clone().sub(a).setY(0).normalize(); g.rotateY(Math.atan2(dir.x, dir.z) + PI / 2); g.translate(q.x, q.y, q.z); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 0.5, 1]), 2)); k.add(k.fab(i), g); k.add(k.fab(i), backFace(g)); }
    else if (i % 2) k.add('nacre', new THREE.SphereGeometry(0.03, 6, 4).translate(q.x, q.y - 0.03, q.z));
  }
}

/** a bunch of dried fronds / pods hanging on a cord */
function ceilingBundle(k, top, y, kind) {
  const R = k.R, p = V(top.x, y, top.z);
  k.add('metal', tube([top, p], 0.006, 2, 3));
  if (kind === 'pods') { for (let i = 0; i < 4; i++) { const q = p.clone().add(V((R() - 0.5) * 0.12, -0.08 - i * 0.07, (R() - 0.5) * 0.12)); k.add('nacreLight', new THREE.SphereGeometry(0.05, 8, 6).scale(1, 1.4, 1).translate(q.x, q.y, q.z)); } return; }
  if (kind === 'cloth') { const g = gridGeometry(4, 8, (u, v) => V(p.x + (u - 0.5) * 0.3, p.y - v * 0.7, p.z + Math.sin(v * 6 + u) * 0.03)); const f = Math.floor(R() * 5); k.add(k.fab(f), g); k.add(k.fab(f), backFace(g)); return; }
  for (let i = 0; i < 8; i++) { const a = R() * TAU, L = 0.25 + R() * 0.3; k.add('stem', tube([p, p.clone().add(V(Math.sin(a) * 0.1, -L, Math.cos(a) * 0.1))], 0.01, 2, 3)); }
  k.add('rib', new THREE.TorusGeometry(0.04, 0.012, 4, 8).rotateX(PI / 2).translate(p.x, p.y - 0.03, p.z));
}

/* ================================================================== themes: what each kind of building collects */
// wall: pieces that stand against the wall [fn, radius, height, weight]
// floor: clusters for open floor; decor: wall decorations; hang: ceiling bundles
const P_ = (fn, r, h, w = 1) => ({ fn, r, h, w });
const COMMON = {
  sack: P_((k, p, rot) => sack(k, p, rot, { s: 0.9 + k.R() * 0.3, fab: Math.floor(k.R() * 5) }), 0.32, 0.65),
  sacks: P_((k, p, rot) => { sack(k, p, rot, { fab: 1 }); sack(k, p.clone().add(V(Math.cos(rot) * 0.38, 0, -Math.sin(rot) * 0.38)), rot + 1, { s: 0.8, fab: 3 }); }, 0.5, 0.65),
  chest: P_((k, p, rot) => chest(k, p, rot, { s: 1.1, open: k.R() < 0.35 }), 0.38, 0.5),
  chests: P_(chestStack, 0.42, 0.9),
  jars: P_(jarGroup, 0.45, 0.75),
  fungi: P_((k, p, rot) => fungi(k, p, rot, { n: 5 + Math.floor(k.R() * 3), s: 1.1 }), 0.3, 0.45),
  basket: P_((k, p) => basket(k, p, { s: 1.0 + k.R() * 0.3, fill: ['nacre', 'podSkin', 'nacreLight'][Math.floor(k.R() * 3)] }), 0.33, 0.4),
  scrolls: P_(scrollPile, 0.45, 0.25),
  bolts: P_(clothBolts, 0.4, 0.35),
  tools: P_(leaningTools, 0.35, 1.6),
  rope: P_(ropeCoil, 0.3, 0.2),
  plates: P_(plateStack, 0.42, 0.3),
  ribs: P_(ribBundle, 0.28, 1.4),
  stool: P_((k, p, rot) => stool(k, p, rot, { fab: k.R() < 0.5 ? Math.floor(k.R() * 5) : -1 }), 0.25, 0.5),
  cushions: P_(cushionHeap, 0.38, 0.35),
  toys: P_(toys, 0.4, 0.25),
  water: P_(waterJar, 0.3, 1.0),
  nest: P_(nestHeap, 0.42, 0.2),
};
const W = (k, n) => ({ ...COMMON[k], w: n });

// floor clusters: { r: clear radius needed, fn(k, p, rotY toward the room centre) }
const SEATING = { r: 1.05, fn: (k, p, rot) => { rug(k, p, 0.9); table(k, p, { r: 0.32, h: 0.42, fruit: k.R() < 0.6, seed: Math.floor(k.R() * 999) }); for (let i = 0; i < 2; i++) { const a = rot + (i ? 1.2 : -1.2); pouf(k, p.clone().add(V(Math.sin(a) * 0.68, 0, Math.cos(a) * 0.68)), { r: 0.26, fab: i + 2 }); } } };
const MAT_TOYS = { r: 0.95, fn: (k, p, rot) => { rug(k, p, 0.85); toys(k, p, rot); cushionHeap(k, p.clone().add(V(Math.sin(rot) * 0.45, 0, Math.cos(rot) * 0.45)), rot); } };
const PREP = { r: 0.85, fn: (k, p, rot) => { workTable(k, p, rot + PI / 2, 'pots'); stool(k, p.clone().add(V(Math.sin(rot) * 0.55, 0, Math.cos(rot) * 0.55)), rot); } };
const GOODS_TABLE = { r: 0.85, fn: (k, p, rot) => { workTable(k, p, rot + PI / 2, 'goods'); basket(k, p.clone().add(V(Math.sin(rot) * 0.6, 0, Math.cos(rot) * 0.6)), { s: 0.9, fill: 'podSkin' }); } };
const PLATE_WORK = { r: 0.9, fn: (k, p, rot) => { workTable(k, p, rot + PI / 2, 'pots'); plateStack(k, p.clone().add(V(Math.sin(rot) * 0.6, 0, Math.cos(rot) * 0.6)), rot); } };
const CHART = { r: 0.95, fn: (k, p, rot) => { chartTable(k, p, rot + PI / 2); stool(k, p.clone().add(V(Math.sin(rot) * 0.6, 0, Math.cos(rot) * 0.6)), rot, { fab: 1 }); } };
const ORRERY = { r: 0.95, fn: (k, p, rot) => orrery(k, p, rot) };
const GARDEN = { r: 0.95, fn: (k, p, rot) => fungusGarden(k, p, rot) };
const CART = { r: 0.95, fn: (k, p, rot) => lampCart(k, p, rot + PI / 2) };
const NESTS = { r: 0.8, fn: (k, p, rot) => { nestHeap(k, p, rot); nestHeap(k, p.clone().add(V(0.45, 0, 0.2)), rot + 1); } };
const READING = { r: 0.9, fn: (k, p, rot) => { rug(k, p, 0.75); cushionHeap(k, p, rot); scrollPile(k, p.clone().add(V(Math.sin(rot + 1.3) * 0.5, 0, Math.cos(rot + 1.3) * 0.5)), rot); } };

const THEMES = {
  family: { wall: [W('cushions', 2), W('toys', 2), W('basket', 2), W('chest', 1.5), W('jars', 1), W('fungi', 1), W('sack', 1)], floor: [MAT_TOYS, SEATING], decor: ['tapestry', 'plaque', 'herbs', 'shelf'], hang: 'cloth', garland: true, goods: 'curios' },
  elder: { wall: [W('scrolls', 2), W('jars', 2), W('chests', 1.5), W('fungi', 2), W('stool', 1), W('basket', 1), W('water', 1)], floor: [READING, SEATING], decor: ['tapestry', 'plaque', 'shelf', 'herbs'], hang: 'herbs', garland: false, goods: 'curios' },
  nursery: { wall: [W('toys', 3), W('cushions', 3), W('basket', 2), W('chest', 1.5), W('bolts', 1)], floor: [MAT_TOYS, MAT_TOYS], decor: ['tapestry', 'plaque', 'shelf'], hang: 'pods', garland: true, goods: 'curios' },
  single: { wall: [W('scrolls', 3), W('fungi', 2), W('jars', 1.5), W('chest', 1), W('stool', 1), W('water', 1)], floor: [GARDEN, READING], decor: ['shelf', 'herbs', 'plaque', 'tapestry'], hang: 'herbs', garland: false, goods: 'scrolls', focal: GARDEN },
  weaver: { wall: [W('bolts', 3), W('basket', 2.5), W('sacks', 1.5), W('stool', 1), W('chest', 1), W('cushions', 1)], floor: [GOODS_TABLE, SEATING], decor: ['tapestry', 'skein', 'tapestry', 'skein'], hang: 'cloth', garland: true, goods: 'goods' },
  workshop: { wall: [W('plates', 2), W('ribs', 2), W('chests', 2), W('tools', 2), W('sacks', 1), W('jars', 1), W('rope', 1)], floor: [PLATE_WORK, PLATE_WORK], decor: ['plaque', 'shelf', 'plaque'], hang: 'pods', garland: false, goods: 'jars' },
  kitchen: { wall: [W('sacks', 3), W('jars', 2.5), W('basket', 2), W('water', 1.5), W('chest', 1), W('fungi', 1)], floor: [PREP, PREP], decor: ['herbs', 'shelf', 'herbs'], hang: 'herbs', garland: false, goods: 'pots' },
  trading: { wall: [W('chests', 2.5), W('sacks', 2.5), W('basket', 2), W('bolts', 2), W('jars', 2)], floor: [GOODS_TABLE, GOODS_TABLE], decor: ['tapestry', 'shelf', 'skein'], hang: 'cloth', garland: true, goods: 'goods' },
  stargazer: { wall: [W('scrolls', 3), W('chests', 1.5), W('jars', 1), W('stool', 1), W('basket', 1)], floor: [ORRERY, CHART], decor: ['plaque', 'shelf', 'tapestry'], hang: 'pods', garland: false, goods: 'scrolls', focal: ORRERY },
  lampkeeper: { wall: [W('chests', 2), W('basket', 2), W('jars', 2), W('sacks', 1), W('tools', 1)], floor: [CART, PREP], decor: ['shelf', 'plaque'], hang: 'pods', garland: false, goods: 'pods', focal: CART },
  lookout: { wall: [W('rope', 2), W('chests', 2), W('water', 1.5), W('sacks', 1.5), W('tools', 1)], floor: [CHART, SEATING], decor: ['plaque', 'herbs', 'shelf'], hang: 'cloth', garland: true, goods: 'scrolls', focal: CHART },
  rookery: { wall: [W('sacks', 3), W('nest', 2.5), W('basket', 1.5), W('rope', 1)], floor: [NESTS, NESTS], decor: ['herbs', 'plaque'], hang: 'herbs', garland: false, goods: 'curios' },
  // the Assembly Bell's civic rooms
  speaker: { wall: [W('scrolls', 3), W('chests', 2), W('cushions', 1), W('water', 1), W('stool', 1)], floor: [READING, SEATING], decor: ['tapestry', 'plaque', 'shelf'], hang: 'cloth', garland: true, goods: 'scrolls', focal: READING },
  cloakroom: { wall: [W('bolts', 2.5), W('basket', 2), W('chest', 2), W('stool', 1.5), W('cushions', 1)], floor: [SEATING], decor: ['tapestry', 'plaque', 'tapestry'], hang: 'cloth', garland: true, goods: 'goods' },
  greeting: { wall: [W('jars', 2), W('basket', 2), W('fungi', 2), W('water', 1.5), W('stool', 1), W('cushions', 1)], floor: [GOODS_TABLE, SEATING], decor: ['tapestry', 'shelf', 'herbs', 'plaque'], hang: 'pods', garland: true, goods: 'pots' },
  scribes: { wall: [W('scrolls', 3), W('chests', 2), W('jars', 1.5), W('stool', 1), W('basket', 1)], floor: [CHART, READING], decor: ['shelf', 'plaque', 'tapestry'], hang: 'pods', garland: false, goods: 'scrolls', focal: CHART },
  archive: { wall: [W('scrolls', 3), W('chests', 2.5), W('jars', 1)], floor: [READING, CHART], decor: ['shelf', 'plaque'], hang: 'pods', garland: false, goods: 'scrolls', focal: CHART },
  // the Temple of the Tide's shrines (round 7)
  offering: { wall: [W('jars', 2.5), W('basket', 2), W('fungi', 1.5), W('water', 1.5), W('cushions', 1)], floor: [SEATING], decor: ['tapestry', 'plaque', 'herbs'], hang: 'pods', garland: true, goods: 'curios' },
  bellringer: { wall: [W('rope', 3), W('chests', 2), W('stool', 1), W('basket', 1)], floor: [SEATING], decor: ['plaque', 'shelf'], hang: 'cloth', garland: false, goods: 'curios' },
  pilgrims: { wall: [W('sacks', 3), W('basket', 2), W('water', 1.5), W('bolts', 1), W('stool', 1)], floor: [SEATING], decor: ['tapestry', 'herbs', 'plaque'], hang: 'herbs', garland: true, goods: 'pots' },
  censers: { wall: [W('jars', 3), W('chests', 2), W('sacks', 1.5), W('basket', 1)], floor: [PREP], decor: ['herbs', 'shelf'], hang: 'herbs', garland: false, goods: 'jars' },
  tidewatch: { wall: [W('rope', 2), W('scrolls', 2), W('water', 1.5), W('chests', 1)], floor: [CHART, READING], decor: ['plaque', 'shelf'], hang: 'cloth', garland: false, goods: 'scrolls', focal: CHART },
  // round 8: the Playground Bell
  ballpit: { wall: [W('cushions', 3), W('toys', 3), W('basket', 2), W('rope', 1.5), W('chest', 1)], floor: [MAT_TOYS, SEATING], decor: ['tapestry', 'plaque', 'shelf'], hang: 'pods', garland: true, goods: 'curios' },
  puppet: { wall: [W('toys', 2), W('cushions', 2.5), W('chest', 1.5), W('bolts', 1.5), W('basket', 1)], floor: [MAT_TOYS], decor: ['tapestry', 'tapestry', 'plaque'], hang: 'cloth', garland: true, goods: 'curios' },
  snacks: { wall: [W('sacks', 3), W('jars', 3), W('basket', 2), W('water', 1.5)], floor: [PREP], decor: ['herbs', 'shelf', 'herbs'], hang: 'herbs', garland: true, goods: 'pots' },
  playfamily: { wall: [W('toys', 3), W('cushions', 2), W('basket', 2), W('chest', 1.5), W('jars', 1)], floor: [MAT_TOYS, SEATING], decor: ['tapestry', 'plaque', 'shelf', 'herbs'], hang: 'cloth', garland: true, goods: 'curios' },
  minders: { wall: [W('chests', 2), W('basket', 2), W('water', 1.5), W('toys', 1.5), W('rope', 1)], floor: [SEATING, READING], decor: ['plaque', 'shelf', 'tapestry'], hang: 'pods', garland: false, goods: 'jars' },
  toyshop: { wall: [W('chests', 2), W('tools', 2), W('toys', 2.5), W('basket', 1.5), W('sacks', 1)], floor: [PLATE_WORK, MAT_TOYS], decor: ['shelf', 'plaque', 'skein'], hang: 'pods', garland: true, goods: 'curios' },
  // round 9: the Drift Bazaar
  teahall: { wall: [W('sacks', 3), W('jars', 2.5), W('basket', 2), W('water', 1), W('stool', 1.5)], floor: [SEATING, PREP], decor: ['herbs', 'tapestry', 'shelf'], hang: 'herbs', garland: true, goods: 'pots' },
  guild: { wall: [W('chests', 3), W('scrolls', 2.5), W('sacks', 1.5), W('stool', 1)], floor: [CHART, READING], decor: ['tapestry', 'plaque', 'shelf'], hang: 'cloth', garland: true, goods: 'scrolls', focal: CHART },
  weighhouse: { wall: [W('sacks', 3), W('chests', 2), W('basket', 1.5), W('tools', 1)], floor: [GOODS_TABLE], decor: ['plaque', 'shelf'], hang: 'pods', garland: false, goods: 'goods' },
  lanternmaker: { wall: [W('chests', 2), W('basket', 2), W('tools', 2), W('sacks', 1)], floor: [PLATE_WORK], decor: ['shelf', 'plaque'], hang: 'pods', garland: false, goods: 'pods' },
  clothhouse: { wall: [W('bolts', 3), W('basket', 2.5), W('sacks', 1.5), W('stool', 1)], floor: [GOODS_TABLE], decor: ['tapestry', 'skein', 'tapestry'], hang: 'cloth', garland: true, goods: 'goods' },
  curios: { wall: [W('chests', 2.5), W('jars', 2), W('fungi', 1.5), W('toys', 1), W('scrolls', 1)], floor: [GOODS_TABLE], decor: ['tapestry', 'shelf', 'plaque', 'herbs'], hang: 'pods', garland: true, goods: 'curios' },
  porters: { wall: [W('sacks', 3), W('chests', 2), W('rope', 2), W('basket', 1), W('water', 1)], floor: [SEATING], decor: ['plaque', 'herbs'], hang: 'herbs', garland: false, goods: 'pots' },
  // round 10: the Hatchery Garden
  hatchnursery: { wall: [W('cushions', 2), W('basket', 2), W('nest', 2), W('jars', 1), W('water', 1)], floor: [NESTS], decor: ['plaque', 'herbs', 'shelf'], hang: 'pods', garland: true, goods: 'pods' },
  greenhouse: { wall: [W('fungi', 3), W('basket', 2), W('jars', 1.5), W('water', 1.5), W('tools', 1)], floor: [GARDEN], decor: ['herbs', 'shelf', 'herbs'], hang: 'herbs', garland: true, goods: 'pods' },
  keeper: { wall: [W('scrolls', 2), W('jars', 2), W('fungi', 1), W('basket', 1), W('cushions', 1), W('chest', 1)], floor: [READING, SEATING], decor: ['tapestry', 'plaque', 'herbs', 'shelf'], hang: 'herbs', garland: false, goods: 'jars' },
  seedvault: { wall: [W('chests', 3), W('jars', 2), W('sacks', 2), W('scrolls', 1)], floor: [CHART], decor: ['plaque', 'shelf'], hang: 'pods', garland: false, goods: 'jars' },
  pottingshed: { wall: [W('tools', 3), W('sacks', 2.5), W('basket', 2), W('fungi', 1.5), W('water', 1)], floor: [GARDEN], decor: ['herbs', 'shelf'], hang: 'herbs', garland: false, goods: 'pots' },
  sporelab: { wall: [W('jars', 3), W('fungi', 2.5), W('scrolls', 1), W('chests', 1)], floor: [CHART, GARDEN], decor: ['shelf', 'plaque', 'herbs'], hang: 'pods', garland: false, goods: 'jars' },
  roost: { wall: [W('nest', 3), W('basket', 2), W('sacks', 1.5), W('ribs', 1), W('water', 1)], floor: [NESTS], decor: ['herbs', 'plaque'], hang: 'pods', garland: false, goods: 'pods' },
  council: { wall: [W('scrolls', 2), W('jars', 1.5), W('chests', 1.5), W('water', 1), W('cushions', 1), W('fungi', 1)], floor: [READING], decor: ['tapestry', 'plaque', 'tapestry', 'shelf'], hang: 'cloth', garland: true, goods: 'curios' },
};

/* ================================================================== placement */

export function dressRoom(k) {
  const b = k.b, fn = b.spec.fn, th0 = THEMES[fn] || THEMES.single, R = k.R, T = b.tower;
  const base = b.base;
  const levels = T ? [0, T.H1] : [0];
  const placed = { wall: 0, floor: 0, decor: 0, hang: 0 };

  // the room's free-space test --------------------------------------------------
  const lanes = []; // segments to keep clear, per level: [level, a, b, halfWidth]
  const cen = (lv) => k.P(0, 0, lv);
  const LW = T ? 0.6 : 0.8; // lane half-width (towers are small: narrower lanes)
  lanes.push([0, k.P(0, k.wallR(0) + 0.2), cen(0), LW]);
  if (T) {
    const ro = k.wallR(T.a0, 0.6) - 0.08;
    const foot = k.P(T.a0 - 0.12, (T.ri + ro) / 2, 0);
    lanes.push([0, cen(0), foot, LW], [0, k.P(0, k.wallR(0) * 0.6), foot, LW]);
    const land = k.P(T.a0 + T.sweep + 0.3, (T.ri + T.rU) / 2, T.H1);
    lanes.push([T.H1, land, cen(T.H1), LW]);
  }
  const segDist = (p, a, c) => { const ab = c.clone().sub(a).setY(0), ap = p.clone().sub(a).setY(0); const t = clamp(ap.dot(ab) / Math.max(ab.lengthSq(), 1e-6), 0, 1); return ap.sub(ab.multiplyScalar(t)).length(); };
  const free = (p, r, lv, { h = 1, under = false } = {}) => {
    const y = base + lv;
    for (const bl of k.blockers) if (Math.abs((bl.y ?? base) - y) < 1 && Math.hypot(p.x - bl.x, p.z - bl.z) < bl.r + r - 0.12) return false;
    for (const [l, a, c, w] of lanes) if (l === lv && segDist(p, a, c) < w + r * 0.6) return false;
    if (T) {
      const L = b.local(p.x, p.z), f = b.frac(L.th);
      if (lv === 0 && f <= 1.02 && L.d > T.ri - 0.35 - r * 0.5) { if (!under || f * T.H1 < 1.55 + h * 0.5) return false; }
      if (lv > 0 && (L.d > T.rU - 0.15 - r * 0.3 || (f <= 1.05 && f > T.holeF - 0.06 && L.d > T.ri - 0.3 - r))) return false;
    }
    return true;
  };
  const wallBusy = (th, y0, y1, lv, margin = 0.1) => k.wallUse.some((u) => u.level === lv && y0 < u.y1 && y1 > u.y0 && wrapA(th - u.th0) > -margin - 0.02 && wrapA(u.th1 - th) > -margin - 0.02);
  const opAt = (th, y, pad = 0.3) => b.openings.some((op) => {
    const d = Math.abs(wrapA(th - op.th)) * b.car.radiusAt(op.th, 1.2);
    return op.type === 'round' ? Math.hypot(d, y - op.y) < op.r + pad : d < op.w + pad && y < op.top + pad;
  });
  const pick = (list) => { let tot = 0; for (const e of list) tot += e.w; let x = R() * tot; for (const e of list) if ((x -= e.w) <= 0) return e; return list[0]; };

  for (const lv of levels) {
    const wallR = (th) => { const r = k.wallR(th, lv + 0.5); return T && lv > 0 ? Math.min(r, T.rU - 0.05) : r; };
    const R0 = wallR(PI);

    // 1. focal piece in the middle of the room (only if the recipe left the middle open)
    const spot = (r, tries = 40) => { // a random free spot for something of radius r on this level
      const dMax = T ? Math.max(0.3, Math.min(R0 * 0.75, R0 - r - 0.2)) : R0 * 0.62;
      for (let i = 0; i < tries; i++) { const a = R() * TAU, d = lerp(T ? 0.15 : R0 * 0.28, dMax, R()), p = k.P(a, d, lv); if (free(p, r, lv)) return p; }
      return null;
    };
    if (th0.focal && !placed.focal && (lv === 0 || T)) {
      const p = spot(th0.focal.r, 80);
      if (p) { th0.focal.fn(k, p, Math.atan2(cen(lv).x - p.x, cen(lv).z - p.z)); k.block(p, th0.focal.r * 0.75); placed.focal = 1; placed.floor++; }
    }

    // 2. against the walls, all the way round
    let th = R() * 0.5;
    const end = th + TAU;
    while (th < end) {
      const e = pick(th0.wall), rr = wallR(th) - e.r - 0.06, p = k.P(th, rr, lv);
      const ok = R() < 0.93 && free(p, e.r, lv, { h: e.h, under: true }) && !wallBusy(th, lv, lv + e.h + 0.1, lv, e.r / rr);
      if (ok) {
        e.fn(k, p, k.face(th) + (R() - 0.5) * 0.4);
        k.block(p, e.r * 0.85); placed.wall++;
        th += (e.r * 2 + 0.06 + R() * 0.15) / rr;
      } else th += 0.22 / Math.max(rr, 0.5);
    }

    // 3. open floor: one or two clusters where there's room
    let want = b.spec.type === 'hall' ? 3 : lv === 0 ? 2 : 1;
    for (let tries = 0; tries < 12 && want > 0 && th0.floor.length; tries++) {
      const cl = th0.floor[(placed.floor + tries) % th0.floor.length];
      const p = spot(T ? cl.r * 0.8 : cl.r, 10);
      if (!p) continue;
      cl.fn(k, p, Math.atan2(cen(lv).x - p.x, cen(lv).z - p.z));
      k.block(p, cl.r * 0.8); placed.floor++; want--;
    }

    // 4. small things in the gaps that are left (a second pass of little wall pieces)
    th = R();
    const smalls = th0.wall.filter((e) => e.r <= 0.35);
    if (smalls.length) while (th < R() + TAU) {
      const e = pick(smalls), rr = wallR(th) - e.r - 0.06, p = k.P(th, rr, lv);
      if (R() < 0.85 && free(p, e.r, lv, { h: e.h, under: true }) && !wallBusy(th, lv, lv + e.h + 0.1, lv, e.r / rr)) { e.fn(k, p, k.face(th) + (R() - 0.5) * 0.6); k.block(p, e.r * 0.8); placed.wall++; th += (e.r * 2 + 0.3) / rr; }
      else th += 0.3 / Math.max(rr, 0.5);
    }

    // 5. wall decor on bare wall
    const yD = 1.75;
    if (!(T && lv === 0)) {
      let i = 0;
      for (let a = 0.6 + R() * 0.3; a < TAU - 0.6; a += 0.95 / wallR(a) + R() * 0.2) {
        const tall = k.blockers.some((bl) => bl.r > 0.6 && Math.abs((bl.y ?? base) - base - lv) < 1 && Math.hypot(...['x', 'z'].map((c) => bl[c] - k.P(a, wallR(a) - 0.5, lv)[c])) < bl.r + 0.4);
        if (opAt(a, lv + yD, 0.45) || wallBusy(a, lv + yD - 0.9, lv + yD + 0.5, lv, 0.25) || tall) continue;
        const kind = th0.decor[i++ % th0.decor.length];
        if (kind === 'tapestry') tapestry(k, a, yD + 0.45, lv, { fab: i, w: 0.7 + R() * 0.3, h: 0.9 + R() * 0.3 });
        else if (kind === 'plaque') plaque(k, a, yD, lv);
        else if (kind === 'shelf') wallShelf(k, a, yD - 0.25, lv, th0.goods);
        else wallBundle(k, a, yD + 0.3, lv, kind === 'skein' ? 'skein' : 'herbs');
        k.useWall(a - 0.3, a + 0.3, lv + yD - 0.9, lv + yD + 0.5, lv);
        placed.decor++;
      }
    }

    // 6. hanging from the ceiling
    const ceilAt = (a, d) => { // height of the inside of the shell (or the floor above) over a spot
      if (T && lv === 0) return T.H1 - 0.16;
      let lo = lv + 1.5, hi = b.H - 0.3;
      for (let j = 0; j < 14; j++) { const mid = (lo + hi) / 2; if (k.wallR(a, mid) > d + 0.05) lo = mid; else hi = mid; }
      return lo;
    };
    const nH = T ? 3 : b.spec.type === 'hall' ? 6 : 4;
    for (let j = 0; j < nH * 3 && placed.hang < nH * (levels.indexOf(lv) + 1); j++) {
      const a = R() * TAU, d = R0 * (0.35 + R() * 0.45), c = ceilAt(a, d), y = Math.max(lv + 2.15, Math.min(c - 0.25, lv + 2.4 + R() * 0.4));
      if (c - lv < 2.45) continue;
      const q = k.P(a, d, lv);
      if (T && lv === 0) { const f = b.frac(a); if (f <= 1.05 && d > T.ri - 0.5) continue; }
      if (T && lv > 0) { const f = b.frac(a); if (f <= 1.05 && f > T.holeF - 0.06 && d > T.ri - 0.6) continue; }
      ceilingBundle(k, V(q.x, base + c, q.z), base + y, th0.hang);
      placed.hang++;
    }
    if (th0.garland && !(T && lv === 0)) {
      for (let j = 0; j < 2; j++) {
        const a0 = R() * TAU, a1 = a0 + 1.6 + R() * 0.8, y = lv + 2.35;
        const pa = k.P(a0, k.wallR(a0, y) - 0.15, y), pb = k.P(a1, k.wallR(a1, y) - 0.15, y);
        if (T && lv > 0 && (opAt(a0, y, 0.1) || opAt(a1, y, 0.1))) continue;
        garland(k, pa, pb, { pennants: j === 0 });
      }
    }
  }
  return placed;
}
