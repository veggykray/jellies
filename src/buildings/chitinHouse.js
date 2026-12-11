// The basic chitin house: a lopsided beetle-shell dome of overlapping iridescent plates,
// a veined bronze lower wall, a deep flared arch porch over the door, round amber windows,
// a smaller side pod (sleeping alcove), a raised shell plinth with fan steps, buttress roots,
// a twisted crown horn and spines. Everything is generated here; the interior lives in chitinInterior.js.
import * as THREE from 'three';
import { makeCarapace, buildShell, buildPlates, carapacePlates, openingPath, grownOpening, openingTest } from './carapace.js';
import { materials, planarUV } from '../materials/library.js';
import { plateColor } from '../materials/chitin.js';
import { rng, merge, tube, gridGeometry, lerp, clamp, smoothstep } from '../util.js';
import { caster, dynamic, bakeStatic, GlowSprites } from '../optimize.js';

const TAU = Math.PI * 2;

// Placement: the house sits on its plinth, front door facing +z
export const HOUSE = { x: 0, z: -3, floor: 0.45 };

const MAIN_PROFILE = [[0, 8.6], [0.3, 8.25], [1.1, 7.65], [2.2, 6.8], [3.25, 5.7], [4.1, 4.4], [4.6, 3.1], [4.75, 2.0], [4.7, 1.0], [4.55, 0.3], [4.5, 0]];
const POD_PROFILE = [[0, 4.7], [0.25, 4.45], [0.9, 4.05], [1.6, 3.35], [2.15, 2.55], [2.45, 1.65], [2.5, 0.85], [2.42, 0.25], [2.38, 0]];
const POD_TH = 1.85, POD_DIST = 4.9;
const WALL = 0.22;

// Level of detail: past this distance (metres from the house) the simple version is drawn instead
export const HOUSE_LOD_DIST = 45;

export function buildChitinHouse() {
  const M = materials();
  const R = rng(1234);
  const group = new THREE.Group(); group.name = 'chitinHouse';
  const base = new THREE.Vector3(HOUSE.x, HOUSE.floor, HOUSE.z);

  /* ---------------- shells */
  const main = makeCarapace({
    center: base, profile: MAIN_PROFILE, lean: [-0.3, -0.35],
    asym: (th) => 1 + 0.05 * Math.sin(th + 0.6) + 0.035 * Math.cos(2 * th + 0.3),
  });
  const podC = new THREE.Vector3(HOUSE.x + Math.sin(POD_TH) * POD_DIST, HOUSE.floor, HOUSE.z + Math.cos(POD_TH) * POD_DIST);
  const pod = makeCarapace({
    center: podC, profile: POD_PROFILE, lean: [0.12, -0.1],
    asym: (th) => 1 + 0.04 * Math.sin(2 * th + 1.0),
  });

  const door = { type: 'arch', th: 0, w: 0.78, spring: 1.5, top: 2.35, base: 0 };
  const alcove = { type: 'arch', th: POD_TH, w: 0.95, spring: 1.25, top: 2.2, base: 0 };
  const mainWindows = [
    { type: 'round', th: -0.95, y: 1.6, r: 0.42 },
    { type: 'round', th: 0.82, y: 1.7, r: 0.34 },
    { type: 'round', th: -2.0, y: 1.65, r: 0.4 },
    { type: 'round', th: 2.75, y: 1.6, r: 0.4 },
    { type: 'round', th: -2.95, y: 1.75, r: 0.3 },
  ];
  const podWindows = [
    { type: 'round', th: POD_TH, y: 1.25, r: 0.32 },
    { type: 'round', th: POD_TH + 0.95, y: 1.2, r: 0.26 },
  ];
  const mainOpenings = [door, alcove, ...mainWindows];

  const tEave = main.tAtY(2.85), podEave = pod.tAtY(1.95);
  const inMain = (p) => main.inside(p, 0.02);

  // core outer walls + inner walls (the inner faces are styled by the interior module)
  const coreMain = buildShell(main, { openings: mainOpenings, nu: 240, nv: 110 });
  const corePod = buildShell(pod, { openings: podWindows, skip: inMain, nu: 90, nv: 44 });
  const core = caster(new THREE.Mesh(merge([coreMain, corePod]), M.body));
  core.receiveShadow = true; core.name = 'coreShell';
  group.add(core);

  /* ---------------- roof plates */
  const mainRows = [
    { n: 5, s0: 0.0, s1: 0.27, lift: 0.12, rib: 1.15 },
    { n: 7, s0: 0.17, s1: 0.44, lift: 0.15 },
    { n: 9, s0: 0.34, s1: 0.61, lift: 0.17, spine: 0.22 },
    { n: 11, s0: 0.51, s1: 0.78, lift: 0.18 },
    { n: 13, s0: 0.68, s1: 0.94, lift: 0.2, spine: 0.16, spineEvery: 3 },
    { n: 15, s0: 0.84, s1: 1.11, lift: 0.4, spine: 0.3, spineEvery: 2, rib: 1.35 },
  ];
  const colorFn = (r, i, a) => plateColor(R, (a / TAU) * 0.9 + r * 0.13);
  const mainPlates = carapacePlates(main, mainRows, tEave, R, colorFn, {
    skip: (p) => pod.inside(p, 0.25),
  }).filter((pl) => !(pl.row === 5 && Math.abs(Math.atan2(Math.sin(pl.a), Math.cos(pl.a))) < 0.3));
  const podRows = [
    { n: 4, s0: 0.0, s1: 0.3, lift: 0.08 },
    { n: 6, s0: 0.2, s1: 0.52, lift: 0.1 },
    { n: 8, s0: 0.42, s1: 0.77, lift: 0.12, spine: 0.13, spineEvery: 2 },
    { n: 10, s0: 0.66, s1: 1.1, lift: 0.24, rib: 1.2 },
  ];
  const podPlates = carapacePlates(pod, podRows, podEave, R, (r, i, a) => plateColor(R, 0.35 + (a / TAU) * 0.6 + r * 0.1), {
    skip: (p) => main.inside(p, -0.05), scale: 0.6,
  });
  const P1 = buildPlates(main.S, mainPlates, { nu: 12, nv: 16, ribRadius: 0.055, ribSegs: 36 });
  const P2 = buildPlates(pod.S, podPlates, { nu: 10, nv: 12, ribRadius: 0.036, ribSegs: 28 });

  /* ---------------- porch hood: a flared arch vault over the door */
  const hood = buildHood(main, M, R);
  group.add(hood.group);

  const plates = caster(new THREE.Mesh(merge([P1.plates, P2.plates, hood.plates], true), M.plate));
  plates.receiveShadow = true; plates.name = 'roofPlates';
  group.add(plates);

  /* ---------------- ribs, spines, frames, crown */
  const ribGeos = [...P1.ribs, ...P2.ribs, ...hood.ribs];
  const spineGeos = [...P1.spines, ...P2.spines];
  // opening frames: a fat rolled rim through the wall thickness + a thinner outer ring
  for (const op of mainOpenings) {
    const closed = op.type === 'round';
    ribGeos.push(tube(openingPath(main, grownOpening(op, 0.07), -WALL / 2, 72), op === door || op === alcove ? 0.19 : 0.14, 72, 10, closed));
    if (op.type === 'round') {
      ribGeos.push(tube(openingPath(main, grownOpening(op, 0.2), 0.04, 72), 0.055, 64, 8, true), tube(openingPath(main, grownOpening(op, 0.32), 0.02, 72), 0.035, 64, 6, true));
      spineGeos.push(...windowSpokes(main, op));
    }
  }
  for (const op of podWindows) {
    ribGeos.push(tube(openingPath(pod, grownOpening(op, 0.06), -WALL / 2, 64), 0.14, 80, 10, true));
    ribGeos.push(tube(openingPath(pod, grownOpening(op, 0.22), 0.04, 64), 0.06, 80, 8, true));
    spineGeos.push(...windowSpokes(pod, op));
  }
  // alcove arch also gets an outer ring where the pod meets the house
  // seam rib where the pod grows out of the main shell
  ribGeos.push(seamRib(main, pod));
  // crown horns
  spineGeos.push(...crown(main, 1.35, 0.11, R), ...crown(pod, 0.7, 0.06, R));
  // buttress roots flaring from the lower wall onto the plinth
  const roots = [];
  for (const th of [-0.55, -1.5, -2.5, 2.3, 3.12, 0.5, -3.6 + TAU]) roots.push(buttress(main, th, R));
  for (const th of [POD_TH + 0.55, POD_TH - 0.55 + 0.1, POD_TH + 1.6]) roots.push(buttress(pod, th, R, 0.6));
  const ribs = caster(new THREE.Mesh(merge(ribGeos), M.rib)); ribs.receiveShadow = true; ribs.name = 'ribs';
  const spines = caster(new THREE.Mesh(merge(spineGeos), M.ribDark)); spines.name = 'spines';
  const rootMesh = caster(new THREE.Mesh(merge(roots), M.bodyFine)); rootMesh.receiveShadow = true; rootMesh.name = 'roots';
  group.add(ribs, spines, rootMesh);

  /* ---------------- windows: amber glass discs */
  const glassGeos = [];
  for (const [car, op] of [...mainWindows.map((w) => [main, w]), ...podWindows.map((w) => [pod, w])]) {
    const t = car.tAtY(op.y), c = car.S(op.th, t, -WALL / 2 - 0.02), n = car.N(op.th, t);
    const g = new THREE.CircleGeometry(op.r + 0.05, 32);
    g.lookAt(n); g.translate(c.x, c.y, c.z);
    glassGeos.push(g);
  }
  const glass = new THREE.Mesh(merge(glassGeos), M.glass); glass.name = 'windowGlass'; glass.renderOrder = 2;
  group.add(glass);

  /* ---------------- plinth + fan steps */
  const plinth = buildPlinth(main, pod, M);
  group.add(plinth.group);

  /* ---------------- door */
  const doorObj = buildDoor(main, door, M);
  group.add(doorObj.pivot);

  /* ---------------- little touches: lantern under the hood (a glow halo instead of a real light) */
  group.add(hood.lantern);
  const glows = new GlowSprites(8);
  glows.add(hood.lanternPos, new THREE.Color(1.0, 0.6, 0.3), 0.6, 0.75);
  group.add(glows);

  /* ---------------- far version + merge: one draw call per material for the static parts */
  const low = buildLowDetail({ main, pod, mainPlates, podPlates, mainOpenings, podWindows, inMain, glassGeos, group, M });
  const stats = bakeStatic(group, { name: 'house' });
  const lod = new THREE.LOD(); lod.name = 'chitinHouseLOD';
  lod.addLevel(group, 0); lod.addLevel(low, HOUSE_LOD_DIST);

  return {
    group: lod, detail: group, low, stats, main, pod, door, alcove, mainWindows, podWindows, tEave, podEave,
    mainPlates, podPlates, hood, plinth, doorObj, WALL,
    // walking: is (x, z) blocked by the house shell? (doors and arches let you through)
    blocked: (x, z) => houseBlocked(main, pod, hood, door, alcove, doorObj, x, z),
    groundAt: (x, z) => plinth.heightAt(x, z),
  };
}

/* ======================================================================= far version */

// A cheap stand-in seen from far away (wide shots): the same shells, plates and frames at a fraction
// of the triangles, no interior, no door hardware. Every future building should have one of these.
function buildLowDetail({ main, pod, mainPlates, podPlates, mainOpenings, podWindows, inMain, glassGeos, group, M }) {
  const g = new THREE.Group(); g.name = 'chitinHouseFar';
  const core = new THREE.Mesh(merge([buildShell(main, { openings: mainOpenings, nu: 120, nv: 56 }), buildShell(pod, { openings: podWindows, skip: inMain, nu: 48, nv: 24 })]), M.body);
  const noSpine = (list) => list.map((p) => ({ ...p, spine: 0 }));
  const P1 = buildPlates(main.S, noSpine(mainPlates), { nu: 5, nv: 6, ribRadius: 0.06, ribSegs: 12, ribRadial: 3 });
  const P2 = buildPlates(pod.S, noSpine(podPlates), { nu: 4, nv: 5, ribRadius: 0.04, ribSegs: 10, ribRadial: 3 });
  const plates = new THREE.Mesh(merge([P1.plates, P2.plates], true), M.plate);
  const frames = mainOpenings.map((op) => tube(openingPath(main, grownOpening(op, 0.07), -WALL / 2, 24), op.type === 'round' ? 0.14 : 0.19, 24, 5, op.type === 'round'));
  const ribs = new THREE.Mesh(merge([...P1.ribs, ...P2.ribs, ...frames]), M.rib);
  const glass = new THREE.Mesh(merge(glassGeos.map((x) => x.clone())), M.glass); glass.renderOrder = 2;
  for (const m of [core, plates, ribs]) m.receiveShadow = true;
  g.add(core, plates, ribs, glass);
  // the plinth, porch hood and steps are cheap already: reuse copies of their geometry
  group.traverse((o) => { if (o.isMesh && /plinth|hoodShell/.test((o.parent?.name || '') + o.name)) { const c = new THREE.Mesh(o.geometry.clone(), o.material); c.receiveShadow = true; g.add(c); } });
  return g;
}

/* ======================================================================= helpers */

function windowSpokes(car, op) {
  // six radial mullions like an iris, plus a boss in the middle
  const t = car.tAtY(op.y), c = car.S(op.th, t, -WALL / 2), n = car.N(op.th, t);
  const out = [], R0 = car.radiusAt(op.th, op.y);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + 0.3, pts = [];
    for (let i = 0; i <= 6; i++) {
      const r = (i / 6) * (op.r + 0.04), s = Math.cos(a) * r, y = op.y + Math.sin(a) * r;
      pts.push(car.S(op.th + s / R0, car.tAtY(y), -WALL / 2 + 0.03 * Math.sin((i / 6) * Math.PI)));
    }
    out.push(tube(pts, 0.022, 12, 5, false, (q) => 1.2 - q * 0.5));
  }
  const boss = new THREE.SphereGeometry(0.07, 12, 8); boss.translate(c.x + n.x * 0.04, c.y + n.y * 0.04, c.z + n.z * 0.04);
  out.push(boss);
  return out;
}

function crown(car, len, rad, R) {
  // a twisted horn at the crown and a ring of small thorns around it
  const top = car.S(0, 0.0, 0), out = [];
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const f = i / 8;
    pts.push(new THREE.Vector3(top.x + Math.sin(f * 4) * 0.08 * len + f * f * 0.25 * len, top.y - 0.15 + f * len, top.z + Math.cos(f * 4) * 0.06 * len - f * f * 0.12 * len));
  }
  out.push(tube(pts, rad * 1.6, 32, 8, false, (t) => Math.max(0.04, (1 - t) ** 0.8)));
  // bead rings on the horn
  for (const f of [0.18, 0.4]) {
    const p = pts[Math.round(f * 8)], g = new THREE.TorusGeometry(rad * 1.8 * (1 - f), rad * 0.5, 6, 16);
    g.rotateX(Math.PI / 2); g.translate(p.x, p.y, p.z); out.push(g);
  }
  for (let k = 0; k < 7; k++) {
    const th = (k / 7) * TAU + R() * 0.3, t = 0.05 + R() * 0.02;
    const p = car.S(th, t, 0.08), n = car.N(th, t);
    const up = new THREE.Vector3(0, 1, 0).lerp(n, 0.6).normalize();
    const L = len * 0.28 * (0.7 + R() * 0.5);
    out.push(tube([p, p.clone().addScaledVector(up, L * 0.5).addScaledVector(n, L * 0.1), p.clone().addScaledVector(up, L)], rad * 0.75, 8, 5, false, (q) => Math.max(0.05, 1 - q)));
  }
  return out;
}

function buttress(car, th, R, s = 1) {
  // a root that leaves the wall at ~1.6 m and flares out onto the plinth
  const pts = [];
  for (let i = 0; i <= 6; i++) {
    const f = i / 6, y = lerp(1.7 * s, 0.0, f);
    const off = lerp(0.0, 0.55 * s, f * f) + 0.05;
    const tw = Math.sin(f * 3 + th) * 0.06;
    pts.push(car.S(th + tw / car.radiusAt(th, y), car.tAtY(Math.max(0.02, y)), off));
  }
  pts[pts.length - 1].y = car.center.y - 0.05;
  return tube(pts, 0.17 * s, 24, 8, false, (t) => 0.55 + t * 0.9);
}

function seamRib(main, pod) {
  // trace where the pod surface crosses the main wall: march pod azimuths, find the height band
  const pts = [];
  for (let k = 0; k <= 40; k++) {
    const th = POD_TH + Math.PI + (k / 40 - 0.5) * 2.4; // pod-side azimuths facing the house
    // binary search along t for the point where pod meets main
    let a = 0.02, b = 1, ok = false;
    const ins = (t) => main.inside(pod.S(th, t, 0), 0);
    if (ins(b) && !ins(a)) {
      ok = true;
      for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (ins(m)) b = m; else a = m; }
    }
    if (ok) pts.push(pod.S(th, (a + b) / 2, 0.03));
  }
  return pts.length > 3 ? tube(pts, 0.1, 64, 8, false, (t) => 0.5 + Math.sin(t * Math.PI) * 0.6) : new THREE.BufferGeometry();
}

/* ---------- the porch hood (flared arch vault) */
function buildHood(main, M, R) {
  const a = 1.22, hS = 1.45, b = 1.38, D = 1.25, flare = 0.16, TH = 0.28;
  const z0 = main.center.z + main.radiusAt(0, 1.2) - 0.32, x0 = main.center.x, y0 = main.center.y;
  const legL = hS, arcL = Math.PI * Math.sqrt((a * a + b * b) / 2), total = 2 * legL + arcL;
  const sA = legL / total, sB = (legL + arcL) / total;
  // 2D path + 2D outward normal at s
  const path = (s) => {
    if (s <= sA) { const f = s / sA; return [-a, f * hS, -1, 0]; }
    if (s >= sB) { const f = (s - sB) / (1 - sB); return [a, hS * (1 - f), 1, 0]; }
    const ang = Math.PI - ((s - sA) / (sB - sA)) * Math.PI;
    const x = Math.cos(ang) * a, y = hS + Math.sin(ang) * b;
    const nx = x / (a * a), ny = (y - hS) / (b * b), l = Math.hypot(nx, ny);
    return [x, y, nx / l, ny / l];
  };
  const S = (s, d, off = 0, out = new THREE.Vector3()) => {
    const [x, y, nx, ny] = path(clamp(s, 0, 1));
    const f = 1 + flare * d * d;
    const yy = y > hS ? hS + (y - hS) * (1 + flare * 0.6 * d * d) : y;
    return out.set(x0 + x * f + nx * off, y0 + yy + ny * off, z0 + d * D);
  };
  const outer = gridGeometry(90, 12, (u, v) => S(u, v, 0), { uvScale: [6, 1] });
  const inner = gridGeometry(90, 12, (u, v) => S(u, v, -TH), { flip: true, uvScale: [6, 1] });
  const shell = caster(new THREE.Mesh(merge([outer, inner]), M.body)); shell.receiveShadow = true; shell.name = 'hoodShell';
  // plates in two rows over the arch part, attached at the back and overlapping toward the front
  const plates = [];
  const rows = [{ n: 6, d0: -0.05, d1: 0.7, lift: 0.1 }, { n: 7, d0: 0.42, d1: 1.12, lift: 0.18 }];
  rows.forEach((row, r) => {
    const span = sB - sA, ds = span / row.n;
    for (let i = 0; i < row.n; i++) {
      plates.push({ a: sA + (i + 0.5) * ds + (r ? 0 : ds * 0.0), da: ds * 1.3, b0: row.d0, b1: row.d1, lift: row.lift, curl: 0.04, base: 0.03 + (i % 2) * 0.01 + r * 0.01, color: plateColor(R, 0.15 + i * 0.07 + r * 0.2), spine: 0, ribScale: 0.8 });
    }
  });
  const P = buildPlates(S, plates, { nu: 8, nv: 10, ribRadius: 0.045, ribSegs: 32 });
  // a fat rolled lip at the front and a second rib just behind it
  // layered moulding at the mouth: a fat rolled lip, a stepped inner ring and a thin outer bead
  const rings = [[1.02, -TH / 2, 0.17], [0.97, -TH - 0.1, 0.1], [0.9, -TH - 0.2, 0.065], [1.0, 0.07, 0.075], [0.06, -TH / 2, 0.13]];
  for (const [d, off, r] of rings) {
    const pts = []; for (let i = 0; i <= 60; i++) pts.push(S(i / 60, d, off));
    P.ribs.push(tube(pts, r, 120, 10, false));
  }
  // a glowing lantern pod hanging from the apex of the soffit
  const lantern = new THREE.Group(); lantern.name = 'hoodLantern';
  const apex = S(0.5, 0.6, -TH);
  const M2 = M;
  const cord = new THREE.Mesh(tube([apex, apex.clone().add(new THREE.Vector3(0, -0.35, 0))], 0.012, 4, 4), M2.metal);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 14), M2.podSkin); bulb.scale.set(1, 1.35, 1); bulb.position.copy(apex).add(new THREE.Vector3(0, -0.5, 0));
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.1, 12), M2.rib); cap.position.copy(apex).add(new THREE.Vector3(0, -0.34, 0));
  lantern.add(cord, bulb, cap);
  const group = new THREE.Group(); group.add(shell);
  return { group, plates: P.plates, ribs: P.ribs, lantern, lanternPos: bulb.position.clone(), S, a, hS, b, D, TH, z0, x0 };
}

/* ---------- plinth with rounded edge, curb and fan steps */
function buildPlinth(main, pod, M) {
  const g = new THREE.Group(); g.name = 'plinth';
  const H = main.center.y, cx = main.center.x, cz = main.center.z;
  // plinth outline: union of the main and pod footprints, grown by a terrace
  const N = 160, outline = [];
  const rMain = (th) => main.radiusAt(th, 0.05) + 1.35;
  const rPod = pod.center.clone().sub(main.center), podD = Math.hypot(rPod.x, rPod.z), podR = pod.radiusAt(0, 0.05) + 1.0;
  for (let i = 0; i < N; i++) {
    const th = (i / N) * TAU, dx = Math.sin(th), dz = Math.cos(th);
    let r = rMain(th);
    // ray-circle intersection with the pod terrace
    const b = dx * rPod.x + dz * rPod.z, c = podD * podD - podR * podR, disc = b * b - c;
    if (disc > 0) r = Math.max(r, b + Math.sqrt(disc));
    outline.push([th, r]);
  }
  const shape = new THREE.Shape(outline.map(([th, r]) => new THREE.Vector2(cx + Math.sin(th) * r, -(cz + Math.cos(th) * r))));
  const top = new THREE.ShapeGeometry(shape, 1); top.rotateX(-Math.PI / 2); top.translate(0, H, 0); planarUV(top, 2.6);
  // side wall with a rounded lip
  const side = gridGeometry(N, 8, (u, v) => {
    const k = Math.min(N - 1, Math.floor(u * N)), [th, r] = outline[k % N], [th2, r2] = outline[(k + 1) % N];
    const f = u * N - k, rr = lerp(r, r2, f), tt = u * TAU;
    const ang = v * Math.PI * 0.5, rad = 0.12;
    const R2 = v < 0.5 ? rr - rad + Math.sin(ang * 2) * rad : rr + (v - 0.5) * 0.18;
    const y = v < 0.5 ? H - rad + Math.cos(ang * 2) * rad : lerp(H - rad, -0.02, (v - 0.5) * 2);
    return new THREE.Vector3(cx + Math.sin(tt) * R2, y, cz + Math.cos(tt) * R2);
  }, { flip: false, uvScale: [40, 1] });
  side.computeVertexNormals();
  const plinthMesh = new THREE.Mesh(top, M.paving); plinthMesh.receiveShadow = true;
  const sideMesh = caster(new THREE.Mesh(side, M.body)); sideMesh.receiveShadow = true;
  g.add(plinthMesh, sideMesh);
  // fan steps at the front, stacked half-discs
  const frontR = outline[0][1], stepC = new THREE.Vector3(cx, 0, cz + frontR - 0.7);
  const steps = [];
  const stepRad = [2.05, 2.55, 3.05];
  for (let k = 0; k < 3; k++) {
    const yTop = H - (k + 1) * (H / 4), r = stepRad[k];
    const s = new THREE.CylinderGeometry(r, r + 0.03, yTop + 0.02 + 0.06, 56, 1, false, -Math.PI / 2, Math.PI);
    s.translate(stepC.x, (yTop + 0.02 - 0.06) / 2 + 0.03, stepC.z);
    planarUV(s, 2.6);
    steps.push(s);
  }
  const stepMesh = caster(new THREE.Mesh(merge(steps), M.paving)); stepMesh.receiveShadow = true;
  g.add(stepMesh);
  // curb rib around the plinth top edge (skip across the steps)
  const curb = [];
  for (let i = 0; i <= N; i++) {
    const [th, r] = outline[i % N];
    const a = Math.atan2(Math.sin(th), Math.cos(th));
    if (Math.abs(a) < 0.36) { if (curb.length) { g.add(curbMesh(curb, M)); curb.length = 0; } continue; }
    curb.push(new THREE.Vector3(cx + Math.sin(th) * (r - 0.1), H + 0.02, cz + Math.cos(th) * (r - 0.1)));
  }
  if (curb.length > 3) g.add(curbMesh(curb, M));
  const radiusAt = (th) => { const i = ((Math.round((th / TAU) * N) % N) + N) % N; return outline[i][1]; };
  const heightAt = (x, z) => {
    const dx = x - cx, dz = z - cz, th = Math.atan2(dx, dz), d = Math.hypot(dx, dz);
    if (d < radiusAt(th) - 0.05) return H;
    // steps
    const sx = x - stepC.x, sz = z - stepC.z, sd = Math.hypot(sx, sz);
    if (sz > 0) for (let k = 0; k < 3; k++) if (sd < stepRad[k]) return H - (k + 1) * (H / 4);
    return 0;
  };
  return { group: g, outline, radiusAt, heightAt, stepC, stepRad };
}

function curbMesh(pts, M) {
  const m = new THREE.Mesh(tube(pts.slice(), 0.09, Math.max(8, pts.length * 2), 8, false), M.rib);
  m.receiveShadow = true;
  return m;
}

/* ---------- the door: an arch-shaped shell leaf on a hinge, with a porthole and ribs */
function buildDoor(main, op, M) {
  const yC = 1.2, t = main.tAtY(yC), c = main.S(op.th, t, -WALL / 2), R0 = main.radiusAt(op.th, op.spring);
  const w = op.w - 0.03, sp = op.spring, top = op.top - 0.03;
  const shape = new THREE.Shape();
  shape.moveTo(-w, 0); shape.lineTo(-w, sp);
  shape.absellipse(0, sp, w, top - sp, Math.PI, 0, true);
  shape.lineTo(w, 0); shape.lineTo(-w, 0);
  const hole = new THREE.Path(); hole.absarc(0, 1.65, 0.2, 0, TAU, false); shape.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(shape, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 2, curveSegments: 24 });
  g.translate(w, 0, -0.035); // hinge on the left edge
  // uv: scale for the veined texture
  const leaf = caster(new THREE.Mesh(g, M.bodyFine)); leaf.receiveShadow = true;
  const extras = [];
  for (const x of [-0.45, 0, 0.45]) {
    const h = x === 0 ? top - 0.15 : sp + Math.sqrt(1 - (x / w) ** 2) * (top - sp) - 0.2;
    extras.push(tube([new THREE.Vector3(x + w, 0.12, 0.06), new THREE.Vector3(x + w, h * 0.5, 0.08), new THREE.Vector3(x + w, h, 0.06)], 0.03, 16, 6));
  }
  const ring = new THREE.TorusGeometry(0.22, 0.04, 8, 28); ring.translate(w, 1.65, 0.06); extras.push(ring);
  const knob = new THREE.SphereGeometry(0.06, 12, 8); knob.translate(2 * w - 0.14, 1.0, 0.09); extras.push(knob);
  const trim = new THREE.Mesh(merge(extras), M.rib);
  const port = new THREE.Mesh(new THREE.CircleGeometry(0.21, 24), M.glass); port.position.set(w, 1.65, 0);
  const pivot = dynamic(new THREE.Group()); pivot.name = 'door';
  pivot.add(leaf, trim, port);
  // place: hinge at the left jamb (seen from outside), on the wall's mid-plane, facing the door direction
  const dir = main.N(op.th, t); dir.y = 0; dir.normalize();
  const left = new THREE.Vector3(-dir.z, 0, dir.x); // left as seen from outside
  pivot.position.set(c.x + left.x * w, main.center.y, c.z + left.z * w);
  pivot.rotation.y = Math.atan2(dir.x, dir.z);
  const baseYaw = pivot.rotation.y;
  const obj = {
    pivot, open: 1, target: 1, w,
    // returns true while the door is still moving (so the caller can refresh the shadow map)
    update(dt) {
      const before = obj.open;
      obj.open += (obj.target - obj.open) * (1 - Math.exp(-dt * 4));
      pivot.rotation.y = baseYaw + obj.open * 1.75;
      return Math.abs(obj.open - before) > 1e-4;
    },
  };
  obj.update(1);
  return obj;
}

/* ---------- walking collision against the shells */
function houseBlocked(main, pod, hood, door, alcove, doorObj, x, z) {
  const p = new THREE.Vector3(x, main.center.y + 1.2, z), m = 0.32;
  const Lm = main.local(p), Rm = main.radiusAt(Lm.th, 1.2), Lp = pod.local(p), Rp = pod.radiusAt(Lp.th, 1.0);
  const inMainWall = Lm.d < Rm + m && Lm.d > Rm - WALL - m;
  const inPodWall = Lp.d < Rp + m && Lp.d > Rp - WALL - m && Lm.d > Rm - WALL - 0.05;
  if (inMainWall) {
    const sDoor = Math.atan2(Math.sin(Lm.th - door.th), Math.cos(Lm.th - door.th)) * Rm;
    const sAl = Math.atan2(Math.sin(Lm.th - alcove.th), Math.cos(Lm.th - alcove.th)) * Rm;
    const throughDoor = Math.abs(sDoor) < door.w - m * 0.8 && doorObj.open > 0.7;
    const throughAlcove = Math.abs(sAl) < alcove.w - m * 0.8;
    if (!throughDoor && !throughAlcove) return true;
  }
  if (inPodWall) return true;
  // the hood's legs
  const hx = x - hood.x0, hz = z - hood.z0;
  if (hz > -0.2 && hz < hood.D + 0.3 && Math.abs(Math.abs(hx) - (hood.a + 0.02)) < hood.TH / 2 + m) return true;
  return false;
}
