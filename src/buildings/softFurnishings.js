// Soft furnishings for chitin interiors: velvet fabric materials, puffy cushions with piping and
// tufting, and the sleeping pod (a sculpted chitin bed with a scale-plate hood, layered bedding and a
// bioluminescent bedside lamp). Everything is procedural geometry in local space; callers position it.
import * as THREE from 'three';
import { materials, GLOW } from '../materials/library.js';
import { plateColor } from '../materials/chitin.js';
import { fabricTextures, membraneTexture } from '../materials/textures.js';
import { buildPlates } from './carapace.js';
import { merge, tube, gridGeometry, tint, lerp, clamp, rng } from '../util.js';
import { GlowSprites, caster } from '../optimize.js';

const TAU = Math.PI * 2;
const spow = (x, e) => Math.sign(x) * Math.pow(Math.abs(x), e);

/* ------------------------------------------------------------------ fabrics */
const fabricCache = new Map();
/** velvet-like fabric: deep colour, bright sheen at grazing angles, fine weave + quilt bump */
export function fabric(name, color, sheenColor, { repeat = 3, quilt = true, rough = 0.78 } = {}) {
  const key = name + repeat + quilt;
  if (fabricCache.has(key)) return fabricCache.get(key);
  const T = fabricTextures(256);
  const map = T.map.clone(), bump = T.bump.clone();
  for (const t of [map, bump]) { t.repeat.set(repeat, repeat); t.needsUpdate = true; }
  const m = new THREE.MeshPhysicalMaterial({
    name: 'fabric-' + name, color, map, normalMap: bump, normalScale: new THREE.Vector2(quilt ? 0.9 : 0.35, quilt ? 0.9 : 0.35),
    roughness: rough, metalness: 0, sheen: 1, sheenColor, sheenRoughness: 0.32, envMapIntensity: 0.35,
  });
  fabricCache.set(key, m);
  return m;
}

export const FABRICS = () => ({
  teal: fabric('teal', new THREE.Color(0.04, 0.26, 0.27), new THREE.Color(0.35, 0.95, 0.85)),
  emerald: fabric('emerald', new THREE.Color(0.05, 0.22, 0.1), new THREE.Color(0.5, 1.0, 0.6)),
  plum: fabric('plum', new THREE.Color(0.26, 0.05, 0.2), new THREE.Color(1.0, 0.45, 0.8)),
  violet: fabric('violet', new THREE.Color(0.14, 0.07, 0.3), new THREE.Color(0.7, 0.55, 1.0)),
  gold: fabric('gold', new THREE.Color(0.5, 0.3, 0.07), new THREE.Color(1.0, 0.85, 0.45)),
  pearl: fabric('pearl', new THREE.Color(0.72, 0.62, 0.58), new THREE.Color(1.0, 0.85, 0.95), { repeat: 5, quilt: false, rough: 0.7 }),
  pipingGold: fabric('pipingGold', new THREE.Color(0.6, 0.38, 0.1), new THREE.Color(1.0, 0.9, 0.5), { repeat: 1, quilt: false, rough: 0.5 }),
});

/* ------------------------------------------------------------------ soft shapes */
/**
 * Superellipsoid "soft box": w/h/d half-sizes, e1 vertical roundness, e2 plan roundness (0 boxy .. 1 round).
 * deform(p, x01, y01) can push vertices (tufts, puff, pinch).
 */
export function softBox({ w, h, d, e1 = 0.4, e2 = 0.4, nu = 56, nv = 28, deform = null }) {
  return gridGeometry(nu, nv, (u, v) => {
    const om = u * TAU - Math.PI, et = (v - 0.5) * Math.PI;
    const ce = spow(Math.cos(et), e1), se = spow(Math.sin(et), e1);
    const p = new THREE.Vector3(w * ce * spow(Math.cos(om), e2), h * se, d * ce * spow(Math.sin(om), e2));
    if (deform) deform(p, u, v);
    return p;
  }, { closeU: true });
}
/** the seam line round a soft box's middle (for piping) */
export function softBoxEquator({ w, d, e2 = 0.4 }, y = 0, n = 96, grow = 1.0) {
  const pts = [];
  for (let i = 0; i < n; i++) { const om = (i / n) * TAU - Math.PI; pts.push(new THREE.Vector3(w * grow * spow(Math.cos(om), e2), y, d * grow * spow(Math.sin(om), e2))); }
  return pts;
}

/**
 * Puffy seat cushion: rounded, domed top, a sunken tuft button at the centre (and a ring of smaller
 * tufts), corded piping round the seam. Returns a Group in local space (sits on y = 0).
 */
export function seatCushion({ r = 0.38, h = 0.09, fab, piping, button }) {
  const g = new THREE.Group();
  const tufts = [[0, 0, 0.05, 0.07]];
  for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; tufts.push([Math.sin(a) * r * 0.55, Math.cos(a) * r * 0.55, 0.025, 0.05]); }
  const geo = softBox({ w: r, h, d: r, e1: 0.55, e2: 1, nu: 48, nv: 24, deform: (p) => {
    const q = 1 - (p.x * p.x + p.z * p.z) / (r * r);
    if (p.y > 0) {
      p.y *= 1 + 0.9 * Math.max(0, q);             // dome
      for (const [tx, tz, dep, s] of tufts) p.y -= dep * Math.exp(-((p.x - tx) ** 2 + (p.z - tz) ** 2) / (s * s)) * Math.min(1, p.y / h);
      p.y += 0.006 * Math.sin(Math.atan2(p.x, p.z) * 12) * (1 - q); // slight gathers toward the seam
    } else p.y *= 1 + 0.25 * Math.max(0, q);
  } });
  geo.translate(0, h, 0);
  const c = new THREE.Mesh(geo, fab); c.castShadow = c.receiveShadow = true;
  const pipe = new THREE.Mesh(tube(softBoxEquator({ w: r, d: r, e2: 1 }, h, 96, 1.005), 0.014, 96, 6, true), piping);
  g.add(c, pipe);
  for (const [tx, tz, dep] of tufts) {
    // a button sitting in each dimple
    const b = new THREE.Mesh(new THREE.SphereGeometry(dep > 0.03 ? 0.022 : 0.012, 10, 8), button);
    const q = 1 - (tx * tx + tz * tz) / (r * r);
    b.position.set(tx, h + h * (1 + 0.9 * q) - dep * 0.95, tz);
    g.add(b);
  }
  return g;
}

/** a plump pillow: pinched corners, swollen middle, piped seam */
export function pillowGeometry({ w = 0.38, h = 0.1, d = 0.24, pinch = 0.6 }) {
  return softBox({ w, h, d, e1: 0.7, e2: 0.25, nu: 48, nv: 20, deform: (p) => {
    const ex = Math.abs(p.x) / w, ez = Math.abs(p.z) / d, e = Math.max(ex, ez);
    p.y *= 1 - pinch * e * e;
    p.y += Math.sin(p.x * 18) * 0.004 * (1 - e);       // soft creases
    p.x *= 1 + 0.06 * (1 - ez * ez);                    // swell
    p.z *= 1 + 0.08 * (1 - ex * ex);
  } });
}

/* ------------------------------------------------------------------ surface helper */
// wrap a param surface f(a, b) -> Vector3 into S(a, b, off) with an outward (or inward) normal offset
function surface(f, centre, inward = false) {
  const e = 1e-3, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3();
  return (a, b, off = 0, out = new THREE.Vector3()) => {
    out.copy(f(a, b));
    if (!off) return out;
    A.copy(f(a + e, b)).sub(out); B.copy(f(a, b + e)).sub(out);
    N.crossVectors(A, B).normalize();
    C.copy(out).sub(centre);
    if ((N.dot(C) < 0) !== inward) N.negate();
    return out.addScaledVector(N, off);
  };
}

/* ------------------------------------------------------------------ the sleeping pod */
/**
 * Bed in local space: head at +z, foot at -z, floor at y = 0.
 * Returns { group, light, blockR, update }.
 */
export function chitinBed({ seed = 5 } = {}) {
  const M = materials(), F = FABRICS(), R = rng(seed);
  const g = new THREE.Group(); g.name = 'chitinBed';
  const W = 0.78, L = 1.12, LIP = 0.56;
  const outline = (u, k = 1) => { const a = u * TAU; return [W * k * spow(Math.cos(a), 0.5), L * k * spow(Math.sin(a), 0.5)]; };

  /* hull: fluted boat-shaped shell that tucks in toward the floor */
  const hullF = (u, v) => {
    const k = (1 + 0.07 * Math.sin(v * Math.PI * 0.9) - 0.2 * Math.pow(v, 2.4)) * (1 + 0.018 * Math.cos(u * TAU * 36) * Math.sin(v * Math.PI));
    const [x, z] = outline(u, k);
    return new THREE.Vector3(x, LIP - v * 0.46, z);
  };
  const hull = gridGeometry(108, 14, hullF, { flip: true, closeU: true, uvScale: [6, 1] });
  const hullMesh = caster(new THREE.Mesh(hull, M.lacquer)); hullMesh.receiveShadow = true;
  // inner wall of the hull (seen above the mattress edge) + base
  const inner = gridGeometry(96, 3, (u, v) => { const [x, z] = outline(u, 0.965); return new THREE.Vector3(x, LIP - v * 0.2, z); }, { closeU: true });
  const ribs = [];
  // rolled, beaded lip
  { const pts = []; for (let i = 0; i < 160; i++) { const [x, z] = outline(i / 160, 1.0); pts.push(new THREE.Vector3(x, LIP + 0.012, z)); }
    ribs.push(tube(pts, 0.042, 200, 8, true, (t) => 1 + 0.18 * Math.pow(Math.abs(Math.sin(t * 40 * Math.PI)), 6))); }
  // keel band near the floor
  { const pts = []; for (let i = 0; i < 120; i++) pts.push(hullF(i / 120, 0.86).multiplyScalar(1)); ribs.push(tube(pts, 0.028, 120, 6, true)); }
  // curled horn feet
  for (const u of [0.125, 0.375, 0.625, 0.875]) {
    const p = hullF(u, 0.8), o = new THREE.Vector3(p.x, 0, p.z).normalize();
    ribs.push(tube([p, p.clone().addScaledVector(o, 0.08).setY(0.06), p.clone().addScaledVector(o, 0.16).setY(0.0), p.clone().addScaledVector(o, 0.2).setY(0.05)], 0.05, 14, 6, false, (t) => Math.max(0.2, 1.1 - t * 0.9)));
  }
  // carved detail: two staggered rows of small iridescent scale plates round the hull
  const hullS = surface(hullF, new THREE.Vector3(0, 0.25, 0));
  const hullPlates = [];
  for (const [row, n, b0, b1, ph] of [[0, 26, 0.08, 0.5, 0], [1, 26, 0.36, 0.8, 0.5]]) {
    for (let i = 0; i < n; i++) hullPlates.push({ a: (i + ph) / n, da: (1 / n) * 1.25, b0, b1, lift: 0.025, curl: 0.012, base: 0.008 + row * 0.004, color: plateColor(R, 0.15 + (i / n) * 0.5), spine: 0, ribScale: 1 });
  }
  const HP = buildPlates(hullS, hullPlates, { nu: 6, nv: 6, ribRadius: 0.011, ribSegs: 14, ribRadial: 3 });

  /* hood: a pram-hood canopy of overlapping scale plates over the head end, lined with glowing membrane */
  const y0 = LIP, zB = L - 0.02, rx = W + 0.02, ry = 1.7, bMax = 0.92;
  const hoodF = (a, b) => {
    const al = clamp(a, 0, Math.PI), be = b * bMax, yy = ry * Math.sin(al);
    return new THREE.Vector3(rx * Math.cos(al), y0 + yy * Math.cos(be), zB - yy * Math.sin(be) + 0.12 * Math.sin(al) * (1 - b));
  };
  const hoodS = surface(hoodF, new THREE.Vector3(0, y0 + 0.2, zB - 0.4));
  const hoodPlates = [];
  const rowsH = [[7, 0.0, 0.34], [8, 0.24, 0.6], [9, 0.5, 0.84], [10, 0.74, 1.04]];
  rowsH.forEach(([n, b0, b1], r) => {
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5 + (r % 2) * 0.25) / n) * Math.PI * 0.98;
      hoodPlates.push({ a, da: (Math.PI / n) * 1.3, b0, b1, lift: 0.05, curl: 0.03, base: 0.012 + r * 0.006, color: plateColor(R, 0.1 + r * 0.18 + i * 0.02), spine: 0, ribScale: 1 });
    }
  });
  const HH = buildPlates(hoodS, hoodPlates, { nu: 8, nv: 8, ribRadius: 0.016, ribSegs: 24, ribRadial: 4 });
  const lining = gridGeometry(48, 20, (u, v) => hoodS(lerp(0.02, Math.PI - 0.02, u), v * 0.99, -0.07), { uvScale: [3, 2] });
  const veins = membraneTexture(512).clone(); veins.repeat.set(3, 2); veins.needsUpdate = true;
  const liningMat = new THREE.MeshStandardMaterial({ name: 'hoodLining', color: new THREE.Color(0.55, 0.25, 0.3), roughness: 0.45, emissive: new THREE.Color(1.0, 0.42, 0.45), emissiveMap: veins, emissiveIntensity: GLOW.shell * 1.4, side: THREE.DoubleSide });
  // the hood's ribbed front edge, side hinges and a crest
  { const pts = []; for (let i = 0; i <= 48; i++) pts.push(hoodS((i / 48) * Math.PI, 1.0, 0.03)); ribs.push(tube(pts, 0.035, 64, 8, false, (t) => 0.8 + 0.4 * Math.sin(t * Math.PI))); }
  { const pts = []; for (let i = 0; i <= 30; i++) pts.push(hoodS(Math.PI / 2, i / 30, 0.07)); ribs.push(tube(pts, 0.03, 60, 6)); }
  for (const al of [0, Math.PI]) { const s = new THREE.SphereGeometry(0.09, 16, 12); const p = hoodF(al, 0.5); s.translate(p.x * 1.04, p.y + 0.02, p.z); ribs.push(s); }
  // carved fan headboard filling the back of the hood: corrugated pearl shell with radial ribs
  const fan = gridGeometry(64, 12, (u, v) => {
    const al = u * Math.PI, r = 0.06 + v * 0.94;
    return new THREE.Vector3(rx * Math.cos(al) * r, y0 + ry * Math.sin(al) * r, zB + 0.05 + 0.12 * Math.sin(al) * r + 0.025 * Math.cos(al * 18) * v);
  }, { flip: true, uvScale: [4, 1] });
  for (let k = 1; k < 9; k++) {
    const al = (k / 9) * Math.PI, pts = [];
    for (let i = 0; i <= 8; i++) { const r = 0.1 + (i / 8) * 0.88; pts.push(new THREE.Vector3(rx * Math.cos(al) * r, y0 + ry * Math.sin(al) * r, zB + 0.02 + 0.12 * Math.sin(al) * r)); }
    ribs.push(tube(pts, 0.016, 16, 5, false, (t) => 0.6 + t * 0.6));
  }
  { const boss = new THREE.SphereGeometry(0.11, 18, 10, 0, TAU, 0, Math.PI / 2); boss.rotateX(-Math.PI / 2); boss.translate(0, y0 + 0.02, zB + 0.02); ribs.push(boss); }
  // glowing beads along the hood's front edge
  const beads = [];
  for (let i = 1; i < 14; i++) { const p = hoodS((i / 14) * Math.PI, 1.0, -0.09); const s = new THREE.SphereGeometry(0.024, 10, 8); s.translate(p.x, p.y - 0.02, p.z); beads.push(s); }

  /* bedding */
  const wm = W - 0.07, dm = L - 0.08, MY = 0.5, MH = 0.13;
  const mattress = new THREE.Mesh(softBox({ w: wm, h: MH, d: dm, e1: 0.3, e2: 0.22, nu: 48, nv: 16, deform: (p) => { if (p.y > 0) p.y += 0.02 * (1 - (p.x / wm) ** 2) * (1 - (p.z / dm) ** 2); } }), F.pearl);
  mattress.position.y = MY; caster(mattress); mattress.receiveShadow = true;
  const mTop = MY + MH;           // top of mattress
  // main blanket: quilted velvet with folds, drapes over the sides and foot
  const drape = (x, z, extra, z0) => {
    const ax = Math.abs(x) - (wm - 0.1), az = -(z + dm - 0.1);
    let y = mTop + 0.065 + extra;
    if (ax > 0) y -= Math.pow(ax / 0.14, 2) * 0.16;
    if (az > 0) y -= Math.pow(az / 0.14, 2) * 0.16;
    y = Math.max(y, LIP - 0.01);
    // folds: long soft ridges, crumpling toward the turned-down edge
    y += 0.018 * Math.sin(x * 7.5 + z * 2.2) * (0.6 + 0.4 * Math.sin(z * 3)) + 0.01 * Math.sin(x * 15 - z * 6);
    y += 0.03 * Math.exp(-((z - z0) ** 2) / 0.01);
    return y;
  };
  const bz1 = 0.28;
  // keep cloth inside the hull's rounded outline so it tucks in under the rolled lip
  const tuck = (x, z, k = 0.955) => { const sp = Math.pow(Math.abs(x) / W, 4) + Math.pow(Math.abs(z) / L, 4), lim = Math.pow(k, 4); if (sp <= lim) return [x, z, 0]; const f = k / Math.pow(sp, 0.25); return [x * f, z * f, 1 - f]; };
  const blanketF = (u, v) => { const [x, z, over] = tuck(lerp(-wm - 0.1, wm + 0.1, u), lerp(-dm - 0.1, bz1, v)); return new THREE.Vector3(x * (1 + 0.02 * Math.sin(z * 9)), drape(x, z, 0, bz1) - over * 0.6, z); };
  const blanket = gridGeometry(48, 40, blanketF, { uvScale: [1, 1.3] });
  const blanketMesh = new THREE.Mesh(blanket, F.plum); blanketMesh.castShadow = blanketMesh.receiveShadow = true;
  blanketMesh.material.side = THREE.DoubleSide;
  const hems = [];
  { const pts = []; for (let i = 0; i <= 64; i++) pts.push(blanketF(0, i / 64)); for (let i = 1; i <= 64; i++) pts.push(blanketF(i / 64, 0)); for (let i = 1; i <= 64; i++) pts.push(blanketF(1, 1 - i / 64));
    hems.push(tube(pts.map((p) => p.add(new THREE.Vector3(0, -0.01, 0))), 0.022, 200, 6)); }
  // the turned-down cuff: pale sheet folded back over the blanket top, with a rolled edge
  const cuffF = (u, v) => { const x = lerp(-wm - 0.08, wm + 0.08, u), z = lerp(bz1 + 0.04, bz1 - 0.2, v); return new THREE.Vector3(x, drape(x, bz1, 0.035, bz1) + Math.sin(v * Math.PI) * 0.012 - v * 0.01 + 0.012 * Math.sin(x * 11), z); };
  const cuff = gridGeometry(48, 8, cuffF, { flip: true });
  const roll = []; for (let i = 0; i <= 48; i++) roll.push(cuffF(i / 48, 0).add(new THREE.Vector3(0, -0.02, -0.005)));
  const cuffMesh = new THREE.Mesh(merge([cuff, tube(roll, 0.035, 64, 8)]), F.pearl); cuffMesh.castShadow = true; cuffMesh.material.side = THREE.DoubleSide;
  // a folded gold throw across the foot, draping off both sides
  const throwF = (u, v) => { const [x, z, over] = tuck(lerp(-wm - 0.12, wm + 0.12, u), lerp(-dm + 0.04, -dm + 0.5, v) + 0.03 * Math.sin(u * Math.PI * 1.3), 0.965); return new THREE.Vector3(x, drape(x, z, 0.04, 99) - over * 0.6 + 0.02 * Math.sin(v * Math.PI) + 0.008 * Math.sin(x * 20 + v * 3), z); };
  const thr = gridGeometry(56, 14, throwF, { uvScale: [2, 0.6] });
  const thrPts = []; for (let i = 0; i <= 56; i++) thrPts.push(throwF(i / 56, 0)); const thrPts2 = []; for (let i = 0; i <= 56; i++) thrPts2.push(throwF(i / 56, 1));
  const throwMesh = new THREE.Mesh(merge([thr, tube(thrPts, 0.016, 64, 5), tube(thrPts2, 0.016, 64, 5)]), F.gold); throwMesh.castShadow = throwMesh.receiveShadow = true; throwMesh.material.side = THREE.DoubleSide;
  // fringe of little glowing tassels on the throw's ends
  const tassels = [];
  for (const u of [0, 1]) for (let i = 0; i < 6; i++) { const p = throwF(u, (i + 0.5) / 6); const s = new THREE.SphereGeometry(0.014, 8, 6); s.translate(p.x + (u ? 0.02 : -0.02), p.y - 0.05, p.z); tassels.push(s); }

  // pillows: two big ones leaning on the hood, one teal bolster in front
  const pillows = new THREE.Group();
  const pg = pillowGeometry({ w: 0.33, h: 0.11, d: 0.22 });
  const pipeG = tube(softBoxEquator({ w: 0.33 * 1.0, d: 0.22, e2: 0.25 }, 0, 120, 1.07), 0.012, 100, 6, true);
  [[-0.33, F.violet, 0.12], [0.33, F.teal, -0.1]].forEach(([x, fab, yaw]) => {
    const p = new THREE.Group();
    const m = new THREE.Mesh(pg, fab); m.castShadow = m.receiveShadow = true;
    p.add(m, new THREE.Mesh(pipeG, F.pipingGold));
    p.position.set(x, mTop + 0.17, dm - 0.24); p.rotation.set(-1.05, yaw, 0);
    pillows.add(p);
  });
  {
    const bol = new THREE.Group();
    const bg = softBox({ w: 0.3, h: 0.08, d: 0.13, e1: 0.8, e2: 0.6, nu: 48, nv: 20, deform: (p) => { p.y *= 1 - 0.35 * (p.x / 0.3) ** 4; } });
    const m = new THREE.Mesh(bg, F.gold); m.castShadow = m.receiveShadow = true;
    bol.add(m, new THREE.Mesh(tube(softBoxEquator({ w: 0.3, d: 0.13, e2: 0.6 }, 0, 96, 1.04), 0.01, 80, 5, true), F.plum));
    bol.position.set(0.02, mTop + 0.14, dm - 0.55); bol.rotation.set(-0.5, 0.06, 0);
    pillows.add(bol);
  }

  const plateMesh = caster(new THREE.Mesh(merge([HP.plates, HH.plates], true), M.plate)); plateMesh.receiveShadow = true;
  const ribMesh = new THREE.Mesh(merge([...ribs, ...HP.ribs, ...HH.ribs, ...HH.spines]), M.rib); ribMesh.castShadow = true;
  const innerMesh = new THREE.Mesh(inner, M.bodyFine);
  const fanMesh = new THREE.Mesh(fan, M.nacre); fanMesh.receiveShadow = true;
  const liningMesh = caster(new THREE.Mesh(lining, liningMat)); liningMesh.receiveShadow = true;
  const glowMesh = new THREE.Mesh(merge([...beads, ...tassels]), M.glowPink);
  g.add(hullMesh, innerMesh, fanMesh, plateMesh, ribMesh, liningMesh, glowMesh, mattress, blanketMesh, new THREE.Mesh(merge(hems), F.plum), cuffMesh, throwMesh, pillows);

  /* bedside light: a fluted shell stand holding a membrane dome full of glowing pods */
  const stand = new THREE.Group(); stand.name = 'bedsideLight';
  const prof = [[0, 0], [0.2, 0], [0.22, 0.04], [0.1, 0.1], [0.07, 0.42], [0.1, 0.5], [0.24, 0.56], [0.25, 0.6], [0, 0.59]].map(([x, y]) => new THREE.Vector2(x, y));
  const ped = new THREE.LatheGeometry(prof, 40);
  { const p = ped.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), a = Math.atan2(x, z), k = 1 + 0.08 * Math.cos(a * 8); p.setX(i, x * k); p.setZ(i, z * k); } ped.computeVertexNormals(); }
  const pedM = new THREE.Mesh(ped, M.nacre); pedM.castShadow = true;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 12, 0, TAU, 0, Math.PI * 0.62), new THREE.MeshStandardMaterial({ name: 'lampDome', color: new THREE.Color(1, 0.8, 0.7), roughness: 0.1, transparent: true, opacity: 0.22, depthWrite: false, emissive: new THREE.Color(0.18, 0.07, 0.05), side: THREE.DoubleSide }));
  dome.position.y = 0.6; dome.scale.y = 1.25;
  const pods = [];
  for (const [x, y, z, r] of [[0, 0.7, 0, 0.07], [0.07, 0.65, 0.04, 0.05], [-0.06, 0.66, -0.04, 0.05], [0.02, 0.78, -0.05, 0.04]]) { const s = new THREE.SphereGeometry(r, 16, 12); s.scale(1, 1.3, 1); s.translate(x, y, z); pods.push(s); }
  const podsM = new THREE.Mesh(merge(pods), M.podSkin);
  const tendr = [];
  for (let k = 0; k < 9; k++) { const a = (k / 9) * TAU, o = new THREE.Vector3(Math.sin(a), 0, Math.cos(a)); const b = new THREE.Vector3(0, 0.6, 0).addScaledVector(o, 0.2); tendr.push(tube([b, b.clone().addScaledVector(o, 0.05).add(new THREE.Vector3(0, -0.06, 0)), b.clone().addScaledVector(o, 0.06).add(new THREE.Vector3(0, -0.14, 0))], 0.008, 8, 4, false, (t) => 1.2 - t * 0.8)); }
  stand.add(pedM, dome, podsM, new THREE.Mesh(merge(tendr), M.rib));
  stand.position.set(W + 0.42, 0, L - 0.32);
  g.add(stand);

  // no real lights here: glow halos for the bedside lamp and the hood lining (the pod's one real
  // lamp is placed by the interior builder)
  const glows = new GlowSprites(4);
  const lampGlow = glows.add(new THREE.Vector3(W + 0.42, 0.72, L - 0.32), new THREE.Color(1.0, 0.55, 0.3), 0.55, 1.0);
  glows.add(new THREE.Vector3(0, 1.3, L - 0.45), new THREE.Color(1.0, 0.42, 0.55), 0.9, 0.35);
  g.add(glows);

  return {
    group: g, lights: [],
    update: (t) => { glows.setStrength(lampGlow, 1.0 * (1 + 0.06 * Math.sin(t * 1.1) + 0.03 * Math.sin(t * 2.9))); liningMat.emissiveIntensity = GLOW.shell * (1.35 + 0.15 * Math.sin(t * 0.8)); },
  };
}
