// Interior kit: reusable, parameterised alien furniture and fittings for every district interior,
// built from the house's existing language (lacquered chitin, nacre, membrane, puffy tufted fabric,
// scale plates, tendril glows, ribbed walls). A RoomKit collects geometry per shared material while a
// room is being furnished, then merges it into roughly one draw call per material.
// Every piece takes a seeded random source, so no two rooms come out alike.
import * as THREE from 'three';
import { materials, planarUV, GLOW, glowCore } from '../materials/library.js';
import { plateColor, fakeFilm, PLATE_HUES } from '../materials/chitin.js';
import { shellWallTextures, membraneTexture, pavingTextures, rugTexture } from '../materials/textures.js';
import { FABRICS, softBox, pillowGeometry } from './softFurnishings.js';
import { buildShell, buildPlates } from './carapace.js';
import { WALL } from './districtBuilding.js';
import { newBag, bagMeshes, seedPod, shellPotGeometry } from '../props.js';
import { glowPlant } from './chitinInterior.js';
import { bakeStatic, dynamic, GlowSprites } from '../optimize.js';
import { rng, merge, tube, gridGeometry, lerp, clamp, tint } from '../util.js';

const TAU = Math.PI * 2;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* ------------------------------------------------------------------ shared kit materials (made once) */
let KM = null;
/* An invisible, light-proof lining just inside the walls and under the roof: it draws nothing on screen
   (no colour, no depth) but does go into the sun's shadow map. Without it the low sun
   slips in through the closed door, the windows and seams in the shell, leaving stray sun patches and thin
   shadows on the floor that jump whenever the (rarely redrawn) shadow map updates. Rooms are lit by their
   own lamps; this keeps direct sun out completely. One cheap draw call. */
const linerMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, depthWrite: false });
function sunLiner(b) {
  const N = 28, ys = [0.02, 0.6, 1.4, 2.4, 3.6, 5, 6.5, 8.5, 11, 14].filter((y) => y < b.H - 0.15).concat([b.H - 0.15]);
  const pos = [], idx = [], ring = ys.length;
  for (let i = 0; i < N; i++) {
    const th = (i / N) * Math.PI * 2;
    for (const y of ys) { const p = b.toWorld(th, b.car.radiusAt(th, y) - WALL - 0.04, b.base + y); pos.push(p.x, p.y, p.z); }
  }
  const top = pos.length / 3, c = b.toWorld(0, 0, b.base + b.H - 0.1); pos.push(c.x, c.y, c.z);
  for (let i = 0; i < N; i++) {
    const a = i * ring, n = ((i + 1) % N) * ring;
    for (let j = 0; j < ring - 1; j++) idx.push(a + j, n + j, a + j + 1, n + j, n + j + 1, a + j + 1);
    idx.push(a + ring - 1, n + ring - 1, top); // the cap
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, linerMat);
  m.name = 'sunLiner'; m.castShadow = true; m.receiveShadow = false; m.userData.caster = true;
  return m;
}

export function kitMaterials() {
  if (KM) return KM;
  const WT = shellWallTextures(1024, 512, { cols: 8, rows: 3 });
  const rep = (t, x, y = 1) => { const c = t.clone(); c.repeat.set(x, y); c.needsUpdate = true; return c; };
  const pave = pavingTextures(1024);
  const veins = rep(membraneTexture(512), 20, 5);
  KM = {
    wall: fakeFilm(new THREE.MeshStandardMaterial({ name: 'kitWall', color: new THREE.Color(0.62, 0.44, 0.34), map: rep(WT.map, 3), normalMap: rep(WT.normal, 3), normalScale: new THREE.Vector2(1.4, 1.4),
      emissive: new THREE.Color(1, 1, 1), emissiveMap: rep(WT.emissive, 3), emissiveIntensity: GLOW.shell * 1.3, roughness: 0.28, metalness: 0.3, envMapIntensity: 0.4 }), 0.7, { phase: 0.55 }),
    ceiling: new THREE.MeshStandardMaterial({ name: 'kitCeiling', color: new THREE.Color(0.2, 0.12, 0.08), emissiveMap: ceilingGlowTexture(), emissive: new THREE.Color(1, 1, 1), emissiveIntensity: GLOW.shell * 1.2,
      bumpMap: veins, bumpScale: 2.5, roughness: 0.24, metalness: 0.3, envMapIntensity: 0.35 }),
    floor: new THREE.MeshStandardMaterial({ name: 'kitFloor', map: pave.map, normalMap: pave.normal, roughness: 0.38, metalness: 0.05, color: new THREE.Color(1.0, 0.86, 0.72), envMapIntensity: 0.4 }),
    rug: new THREE.MeshStandardMaterial({ name: 'kitRug', map: rugTexture(512), roughness: 0.95, alphaTest: 0.5, side: THREE.DoubleSide }),
    lining: new THREE.MeshStandardMaterial({ name: 'kitLining', color: new THREE.Color(0.55, 0.25, 0.3), roughness: 0.45, emissive: new THREE.Color(1.0, 0.42, 0.45), emissiveMap: rep(membraneTexture(512), 3, 2), emissiveIntensity: GLOW.shell * 1.4, side: THREE.DoubleSide }),
    // a bed of coals: dark crusts with glowing cracks between them (not a flat white pool)
    fire: new THREE.MeshStandardMaterial({ name: 'kitFire', color: new THREE.Color(0.12, 0.03, 0.015), roughness: 0.9, emissive: new THREE.Color(1.0, 0.3, 0.06), emissiveMap: rep(membraneTexture(512), 2, 2), emissiveIntensity: GLOW.fire * 1.4 }),
    // flame tongues: hot core, cooler red edges (so flames read as shapes, not white cones)
    flame: glowCore(new THREE.MeshStandardMaterial({ name: 'kitFlame', color: 0x000000, emissive: new THREE.Color(1.0, 0.3, 0.05), emissiveIntensity: GLOW.fire * 0.85 }), { rim: 0.4, power: 2.0 }),
    water: new THREE.MeshStandardMaterial({ name: 'kitWater', color: 0x000000, emissive: new THREE.Color(0.05, 0.7, 0.6), emissiveIntensity: GLOW.subtle * 1.4, roughness: 0.05 }),
    thread: new THREE.MeshStandardMaterial({ name: 'kitThread', color: 0x000000, emissive: new THREE.Color(0.4, 0.95, 0.85), emissiveIntensity: GLOW.subtle }),
    chart: new THREE.MeshStandardMaterial({ name: 'kitChart', color: new THREE.Color(0.06, 0.05, 0.12), roughness: 0.4, metalness: 0.3, emissive: new THREE.Color(1, 1, 1), emissiveMap: starChartTexture(), emissiveIntensity: GLOW.lamp }),
    // lamp pods and the great lamp: a glowing skin with darker veins and growth bands, so up close you
    // see a living egg-lamp with a surface, not a smooth white ball
    egg: glowCore(new THREE.MeshStandardMaterial({ name: 'lampEgg', color: new THREE.Color(0.4, 0.26, 0.15), roughness: 0.35,
      emissive: new THREE.Color(1.0, 0.52, 0.2), emissiveMap: eggVeinTexture(), emissiveIntensity: GLOW.lamp * 1.15 }), { rim: 0.25, power: 1.2 }),
    // temple wall frescos (round 7): faint silver-violet vein patterns glowing in the shell, at the shared
    // subtle level (dimmed further by the dark base, so they read as patterns, not lamps)
    // round 8: real murals (tide spirals, wave bands, shell fans in an arched border over a faint vein net),
    // still at the shared subtle level: the colour lives in the texture, the emissive only scales it down
    fresco: new THREE.MeshStandardMaterial({ name: 'kitFresco', color: new THREE.Color(0.1, 0.07, 0.14), roughness: 0.35, metalness: 0.3, emissive: new THREE.Color(0.62, 0.6, 0.78),
      emissiveMap: frescoTexture(), emissiveIntensity: GLOW.subtle, side: THREE.DoubleSide, envMapIntensity: 0.4 }),
    stem: new THREE.MeshStandardMaterial({ name: 'plantStem2', color: new THREE.Color(0.12, 0.3, 0.22), roughness: 0.6, emissive: new THREE.Color(0.02, 0.12, 0.1) }),
  };
  return KM;
}

// the shell seen from inside, generic for every building: rows of plates glowing with the roof's
// colours where the sun shines through (u = round the room, v = crown -> eaves)
function ceilingGlowTexture() {
  const W = 1024, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), R = rng(77);
  g.fillStyle = '#1a0f0a'; g.fillRect(0, 0, W, H);
  const rows = [[5, 0, 0.3], [7, 0.2, 0.5], [9, 0.4, 0.72], [11, 0.62, 1.05]];
  for (let r = rows.length - 1; r >= 0; r--) {
    const [n, v0, v1] = rows[r];
    for (let i = 0; i < n; i++) {
      const cx = ((i + (r % 2) * 0.5) / n) * W, w = (W / n) * 0.66, y0 = v0 * H, y1 = v1 * H;
      const c = PLATE_HUES[Math.floor(R() * PLATE_HUES.length)].clone().lerp(new THREE.Color(0.9, 0.55, 0.25), 0.45);
      const lit = 0.45 + R() * 0.85, col = (k) => `rgb(${Math.round(clamp(c.r * k, 0, 1) * 255)},${Math.round(clamp(c.g * k, 0, 1) * 255)},${Math.round(clamp(c.b * k, 0, 1) * 255)})`;
      for (const sh of [-W, 0, W]) {
        g.beginPath(); g.moveTo(cx + sh - w * 0.35, y0);
        g.quadraticCurveTo(cx + sh - w * 1.05, (y0 + y1) / 2, cx + sh, y1);
        g.quadraticCurveTo(cx + sh + w * 1.05, (y0 + y1) / 2, cx + sh + w * 0.35, y0); g.closePath();
        const gr = g.createRadialGradient(cx + sh, (y0 + y1) / 2, 2, cx + sh, (y0 + y1) / 2, w);
        gr.addColorStop(0, col(lit * 1.3)); gr.addColorStop(0.6, col(lit * 0.7)); gr.addColorStop(1, col(lit * 0.25));
        g.fillStyle = gr; g.fill();
        g.save(); g.clip(); g.strokeStyle = 'rgba(10,4,2,0.28)'; g.lineWidth = 1.2;
        for (let k = 0; k <= 18; k++) { g.beginPath(); g.moveTo(cx + sh, y0 - 10); g.lineTo(cx + sh + (k / 18 - 0.5) * w * 2.2, y1 + 6); g.stroke(); }
        g.restore(); g.lineWidth = 4; g.strokeStyle = 'rgba(14,7,3,0.9)'; g.stroke();
      }
    }
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

// a temple mural (round 8): canvas top = top of the fresco (flipY off). Faint vein net behind; a pointed arch
// border with a bead line; a tide spiral in the middle, wave bands across the foot, scallop-shell fans in the
// upper corners and little drifting spores. Silver-violet with teal accents.
function frescoTexture() {
  const W = 1024, H = 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), R = rng(311);
  g.fillStyle = '#05040a'; g.fillRect(0, 0, W, H);
  // the vein net, very faint
  g.strokeStyle = 'rgba(120,110,170,0.22)'; g.lineWidth = 1.5;
  for (let i = 0; i < 70; i++) { let x = R() * W, y = R() * H; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (R() - 0.5) * 90; y += (R() - 0.5) * 60; g.lineTo(x, y); } g.stroke(); }
  // arch border: a pointed arch inside a frame, with a bead line
  const arch = (inset) => { g.beginPath(); const l = 40 + inset, r = W - 40 - inset, b = H - 18 - inset, sp = 190 + inset * 0.5, top = 22 + inset;
    g.moveTo(l, b); g.lineTo(l, sp); g.quadraticCurveTo(l, top + 30, W / 2, top); g.quadraticCurveTo(r, top + 30, r, sp); g.lineTo(r, b); };
  g.lineWidth = 7; g.strokeStyle = 'rgba(205,200,240,0.85)'; arch(0); g.stroke();
  g.lineWidth = 2.5; g.strokeStyle = 'rgba(150,230,220,0.6)'; arch(16); g.stroke();
  for (let i = 0; i < 46; i++) { const t = i / 45, x = lerp(64, W - 64, t), y = H - 40; g.fillStyle = 'rgba(210,205,245,0.7)'; g.beginPath(); g.arc(x, y, 3, 0, TAU); g.fill(); }
  // wave bands across the foot
  for (let k = 0; k < 4; k++) { g.beginPath(); g.lineWidth = 3 - k * 0.5; g.strokeStyle = k % 2 ? 'rgba(140,225,215,0.65)' : 'rgba(200,190,245,0.7)';
    for (let x = 70; x <= W - 70; x += 6) { const y = H - 70 - k * 22 + Math.sin(x * 0.035 + k * 1.3) * 9 + Math.sin(x * 0.011) * 5; x === 70 ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); }
  // curling wave crests on the top band
  for (let x = 110; x < W - 90; x += 120) { g.beginPath(); g.lineWidth = 2.5; g.strokeStyle = 'rgba(210,205,250,0.75)'; for (let a = 0; a < 5.5; a += 0.15) { const r = 4 + a * 3.2; g.lineTo(x + Math.cos(a + 3.6) * r, H - 140 + Math.sin(a + 3.6) * r * 0.8); } g.stroke(); }
  // the tide spiral in the middle (logarithmic), with a softer echo
  for (const [w, c, sc] of [[5, 'rgba(225,220,255,0.9)', 1], [2, 'rgba(140,230,220,0.6)', 1.12]]) {
    g.beginPath(); g.lineWidth = w; g.strokeStyle = c;
    for (let a = 0; a < 4.6 * Math.PI; a += 0.04) { const r = 6 * Math.exp(0.2 * a) * sc; g.lineTo(W / 2 + Math.cos(a) * r, 215 + Math.sin(a) * r * 0.8); } g.stroke();
  }
  // scallop-shell fans in the upper corners
  for (const [cx, flip] of [[175, 1], [W - 175, -1]]) {
    for (let k = 0; k <= 8; k++) { const a = Math.PI * (0.15 + 0.7 * k / 8); g.beginPath(); g.lineWidth = 2.5; g.strokeStyle = 'rgba(205,200,245,0.75)'; g.moveTo(cx, 300); g.lineTo(cx + Math.cos(a) * 85 * flip, 300 - Math.sin(a) * 85); g.stroke(); }
    g.beginPath(); g.lineWidth = 3; for (let k = 0; k <= 8; k++) { const a = Math.PI * (0.15 + 0.7 * k / 8), a2 = Math.PI * (0.15 + 0.7 * (k + 0.5) / 8); const p = [cx + Math.cos(a) * 85 * flip, 300 - Math.sin(a) * 85], q = [cx + Math.cos(a2) * 98 * flip, 300 - Math.sin(a2) * 98]; k === 0 ? g.moveTo(...p) : g.lineTo(...p); if (k < 8) g.quadraticCurveTo(q[0], q[1], cx + Math.cos(Math.PI * (0.15 + 0.7 * (k + 1) / 8)) * 85 * flip, 300 - Math.sin(Math.PI * (0.15 + 0.7 * (k + 1) / 8)) * 85); } g.stroke();
  }
  // drifting spores
  for (let i = 0; i < 40; i++) { const x = lerp(80, W - 80, R()), y = lerp(70, H - 170, R()); g.fillStyle = `rgba(${R() < 0.5 ? '150,230,220' : '215,210,250'},${0.35 + R() * 0.4})`; g.beginPath(); g.arc(x, y, 1.5 + R() * 3, 0, TAU); g.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8;
  return t;
}

function eggVeinTexture() {
  const memb = membraneTexture(512), src = memb.image.data, S = memb.image.width;
  const out = new Uint8Array(src.length);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const k = (y * S + x) * 4, v = y / S, vein = src[k] / 255;
    const band = 0.85 + 0.15 * Math.sin(v * 38 + Math.sin(x / S * TAU * 3) * 0.8); // growth rings
    const pole = 0.55 + 0.45 * Math.sin(v * Math.PI); // dimmer toward the stalk and the tip
    const e = Math.max(0, (1 - vein * 0.75) * band * pole);
    out[k] = out[k + 1] = out[k + 2] = Math.round(e * 255); out[k + 3] = 255;
  }
  const t = new THREE.DataTexture(out, S, S, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

function starChartTexture() {
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'), R = rng(5);
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
  g.strokeStyle = 'rgba(120,220,210,0.55)'; g.lineWidth = 1.2;
  for (const r of [40, 75, 110]) { g.beginPath(); g.arc(S / 2, S / 2, r, 0, TAU); g.stroke(); }
  const stars = [];
  for (let i = 0; i < 60; i++) { const x = R() * S, y = R() * S; stars.push([x, y]); g.fillStyle = `rgba(255,${200 + R() * 55},${150 + R() * 100},1)`; g.beginPath(); g.arc(x, y, 0.8 + R() * 2.2, 0, TAU); g.fill(); }
  g.strokeStyle = 'rgba(255,190,120,0.5)';
  for (let c = 0; c < 6; c++) { g.beginPath(); const k = Math.floor(R() * 50); g.moveTo(...stars[k]); for (let j = 1; j < 4; j++) g.lineTo(...stars[(k + j * 3) % 60]); g.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ------------------------------------------------------------------ the kit */
export class RoomKit {
  /** b: a district building (from buildDistrictBuilding) */
  constructor(b, seed) {
    this.b = b; this.R = rng(seed);
    this.M = materials(); this.K = kitMaterials(); this.F = FABRICS();
    this.group = new THREE.Group(); this.group.name = 'interior:' + b.spec.id;
    this.lists = {}; this.bag = newBag();
    this.blockers = []; this.glows = new GlowSprites(72); this.anim = []; this.lights = [];
    this.wallUse = []; // stretches of wall already used by shelves, racks, charts: { th0, th1, y0, y1, level }
    const fabs = ['teal', 'plum', 'gold', 'emerald', 'violet'];
    for (let i = fabs.length - 1; i > 0; i--) { const j = Math.floor(this.R() * (i + 1)); [fabs[i], fabs[j]] = [fabs[j], fabs[i]]; }
    this.fabs = fabs; // this room's colour scheme
  }
  mat(k) { return this.K[k] || this.M[k] || this.F[k]; }
  add(k, g) { (this.lists[k] ||= []).push(g); return g; }
  /** add a local-space geometry at a floor position with a yaw */
  put(k, g, p, rotY = 0, s = 1) { const m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), rotY), V(s, s, s)); g.applyMatrix4(m); return this.add(k, g); }
  block(p, r) { this.blockers.push({ x: p.x, z: p.z, r, y: p.y }); }
  /** mark a stretch of wall as used (angles from the door, heights above the level's floor) */
  useWall(th0, th1, y0, y1, level = 0) { if (th0 > th1) [th0, th1] = [th1, th0]; this.wallUse.push({ th0, th1, y0, y1, level }); }
  glow(p, color = new THREE.Color(1.0, 0.6, 0.3), size = 0.45, strength = 0.8) { return this.glows.add(p, color, size, strength); }
  fab(i) { return this.fabs[i % this.fabs.length]; }

  /* placement in the building's own frame: th = angle from the door, r = distance from the centre */
  P(th, r, y = 0) { return this.b.toWorld(th, r, this.b.base + y); }
  wallR(th, y = 1) { return this.b.car.radiusAt(th, y) - WALL; }
  /** yaw so a piece standing at angle th faces the middle of the room */
  face(th) { return th + this.b.yaw + Math.PI; }
  /** a spot against the wall: { p, rotY } with the piece's back to the wall */
  wall(th, depth, y = 0, h = 1) { return { p: this.P(th, this.wallR(th, y + h) - depth, y), rotY: this.face(th) }; }

  finish() {
    for (const [k, list] of Object.entries(this.lists)) {
      if (!list.length) continue;
      const m = new THREE.Mesh(merge(list, k === 'plate'), this.mat(k)); m.name = k; m.receiveShadow = true; m.castShadow = false;
      if (k === 'rug') m.renderOrder = 1;
      this.group.add(m);
    }
    this.group.add(bagMeshes(this.bag, 'kitPods'));
    this.group.add(this.glows);
    bakeStatic(this.group, { name: this.group.name });
    let tris = 0, calls = 0;
    this.group.traverse((o) => { if (o.isMesh) { calls++; if (o.geometry.index) tris += o.geometry.index.count / 3; else if (o.geometry.attributes.position) tris += o.geometry.attributes.position.count / 3; } });
    this.group.add(sunLiner(this.b));
    const anim = this.anim;
    return { group: this.group, blockers: this.blockers, lights: this.lights, update: (t) => { for (const f of anim) f(t); }, stats: { calls, tris: Math.round(tris) } };
  }
}

/* ================================================================== the room itself */

/** inner shell (glowing plate ceiling + ribbed plate walls), floor, rafters, skirting and cornice */
export function shellRoom(k, opts) { const it = shellRoomSteps(k, opts); while (!it.next().done); }

/** the same in slices (round 7): yields after the ceiling, after each band of the wall, and at the end */
export function* shellRoomSteps(k, { wallTop = 2.6 } = {}) {
  const b = k.b, car = b.car;
  const tSplit = car.tAtY(Math.min(wallTop, b.H - 0.5));
  const n = b.spec.type === 'hall' ? 260 : 220;
  // very tall rooms (the temple) repeat the wall texture up the height instead of stretching it
  const vRep = wallTop > 8 ? Math.round(wallTop / 3.2) : 1, tall = wallTop > 8;
  k.add('ceiling', buildShell(car, { t0: 0.002, t1: tSplit, off: -WALL, inner: true, nu: n, nv: tall ? 90 : b.spec.type === 'tower' ? 50 : 30, uvScale: [tall ? 3 : 1, tall ? Math.round((b.H - wallTop) / 3.2) : 1] }));
  yield;
  { // the wall in bands (the same grid, cut into a few slices; the texture runs on across the joins)
    const nvW = tall ? 200 : b.spec.type === 'tower' ? 64 : 34, B = tall ? 5 : b.spec.type === 'tower' ? 2 : 1;
    for (let i = 0; i < B; i++) {
      const g = buildShell(car, { t0: lerp(tSplit, 1, i / B), t1: lerp(tSplit, 1, (i + 1) / B), off: -WALL, inner: true, openings: b.openings, nu: n, nv: nvW / B, uvScale: [tall ? 3 : 1, vRep / B] });
      const uv = g.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setY(j, uv.getY(j) + (i * vRep) / B);
      k.add('wall', g);
      yield;
    }
  }
  // inner reveal rings round the windows (hide the stepped edge of the cut and frame the view)
  for (const op of b.openings) {
    if (op.type !== 'round') continue;
    const Rw = car.radiusAt(op.th, op.y), ring = [];
    for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU, rr = op.r + 0.07; ring.push(car.S(op.th + (Math.cos(a) * rr) / Rw, car.tAtY(op.y + Math.sin(a) * rr), -WALL - 0.03)); }
    k.add('rib', tube(ring, 0.085, 56, 6, true));
  }
  // floor
  const pts = []; for (let i = 0; i < 72; i++) { const th = (i / 72) * TAU; const p = k.P(th, car.radiusAt(th, 0.05) - WALL + 0.02); pts.push(new THREE.Vector2(p.x, -p.z)); }
  const fl = new THREE.ShapeGeometry(new THREE.Shape(pts), 1); fl.rotateX(-Math.PI / 2); fl.translate(0, b.base + 0.012, 0); planarUV(fl, 1.6);
  k.add('floor', fl);
  // meridian ribs from the floor to the crown, broken at openings
  const opAt = (th, y) => b.openings.some((op) => {
    const d = Math.abs(Math.atan2(Math.sin(th - op.th), Math.cos(th - op.th))) * car.radiusAt(op.th, 1.2);
    return op.type === 'round' ? Math.hypot(d, y - op.y) < op.r + 0.25 : d < op.w + 0.25 && y < op.top + 0.25;
  });
  const nr = b.spec.type === 'hall' ? 14 : 10;
  for (let j = 0; j < nr; j++) {
    const th = (j / nr) * TAU + 0.31;
    let run = [];
    const flush = () => { if (run.length > 3) k.add('ribDark', tube(run, 0.075, run.length * 2, 6, false, (t) => 0.8 + 0.4 * Math.sin(t * Math.PI))); run = []; };
    for (let i = 0; i <= 40; i++) {
      const t = lerp(0.98, 0.02, i / 40), p = car.S(th, t, -WALL - 0.05), y = p.y - b.base;
      if (opAt(th, y)) { flush(); continue; }
      run.push(p);
    }
    flush();
  }
  // ring rafters across the ceiling
  for (const f of [0.35, 0.65]) {
    const t = tSplit * f, ring = []; for (let i = 0; i < 64; i++) ring.push(car.S((i / 64) * TAU, t, -WALL - 0.05));
    k.add('ribDark', tube(ring, 0.06, 96, 6, true));
  }
  const top = car.S(0, 0.004, -WALL - 0.1), rose = new THREE.TorusGeometry(0.3, 0.08, 8, 24); rose.rotateX(Math.PI / 2); rose.translate(top.x, top.y - 0.1, top.z); k.add('ribDark', rose);
  // skirting and cornice, open at the door
  for (const [y, r] of [[0.06, 0.06], [Math.min(wallTop, b.H - 0.5), 0.07]]) {
    let run = [];
    const flush = () => { if (run.length > 3) k.add('rib', tube(run, r, run.length * 2, 6)); run = []; };
    for (let i = 0; i <= 160; i++) { const th = (i / 160) * TAU; if (opAt(th, y)) { flush(); continue; } run.push(car.S(th, car.tAtY(y), -WALL - 0.02)); }
    flush();
  }
  yield;
}

/** tower: spiral stair round the wall up to an upper floor with a railed stairwell */
export function towerLevels(k) {
  const b = k.b, T = b.tower, base = b.base;
  const { n, a0, sweep, ri, H1, rU, holeF } = T;
  const steps = [], rails = [];
  const roAt = (y) => b.car.radiusAt(0, y + 0.4) - WALL - 0.08;
  const inner = [], outer = [], hand = [];
  for (let i = 0; i < n; i++) {
    const f0 = i / n, f1 = (i + 1) / n, th = a0 + (f0 + f1) / 2 * sweep, y = f1 * H1;
    const ro = roAt(y), rm = (ri + ro) / 2, w = ro - ri, dth = sweep / n;
    const g = softBox({ w: w / 2, h: 0.05, d: (dth * rm * 1.12) / 2, e1: 0.25, e2: 0.2, nu: 16, nv: 6 });
    const p = k.P(th, rm, y - 0.045);
    g.rotateY(th + b.yaw - Math.PI / 2); g.translate(p.x, p.y, p.z); steps.push(g);
    // a rounded nosing on each tread
    const nose = []; for (let j = 0; j <= 4; j++) nose.push(k.P(a0 + f1 * sweep, lerp(ri, ro, j / 4), y - 0.02));
    rails.push(tube(nose, 0.03, 6, 4));
  }
  for (let i = 0; i <= 48; i++) {
    const f = i / 48, th = a0 + f * sweep, y = f * H1;
    inner.push(k.P(th, ri + 0.02, y - 0.16)); outer.push(k.P(th, roAt(y) - 0.02, y - 0.16));
    if (f > 0.04) hand.push(k.P(th, ri + 0.05, y + 0.95));
  }
  rails.push(tube(inner, 0.08, 96, 6), tube(outer, 0.06, 96, 6), tube(hand, 0.04, 96, 6));
  for (let i = 3; i < n; i += 3) { const f = i / n, th = a0 + f * sweep; rails.push(tube([k.P(th, ri + 0.05, f * H1), k.P(th, ri + 0.05, f * H1 + 0.95)], 0.025, 3, 4)); }
  steps.forEach((g) => k.add('ribDark', g));
  rails.forEach((g) => k.add('rib', g));
  // the upper floor (open above the top of the stairs), its underside and rims
  const inHole = (th, r) => { const f = (((th - a0) % TAU) + TAU) % TAU / sweep; return f <= 1 && f > holeF && r > ri - 0.18; };
  const floorFn = (y) => (u, v) => { const th = u * TAU, r = Math.max(0.01, v * rU); return k.P(th, r, y); };
  const skip = (u, v) => inHole(u * TAU, v * rU);
  const top = gridGeometry(96, 12, floorFn(H1 + 0.01), { skip, flip: true }); planarUV(top, 1.6);
  const under = gridGeometry(96, 12, floorFn(H1 - 0.14), { skip });
  k.add('floor', top); k.add('lacquer', under);
  const rim = []; for (let i = 0; i < 96; i++) rim.push(k.P((i / 96) * TAU, rU - 0.02, H1 - 0.05));
  k.add('rib', tube(rim, 0.08, 128, 6, true));
  // railing round the stairwell edge
  const holeEdge = [];
  for (let i = 0; i <= 24; i++) holeEdge.push(k.P(a0 + lerp(holeF, 1, i / 24) * sweep, ri - 0.2, H1));
  const railTop = holeEdge.map((p) => p.clone().setY(p.y + 0.95));
  k.add('rib', tube(railTop, 0.045, 48, 6)); k.add('rib', tube(holeEdge.map((p) => p.clone().setY(p.y + 0.05)), 0.06, 48, 6));
  for (let i = 0; i <= 24; i += 3) k.add('rib', tube([holeEdge[i], railTop[i]], 0.028, 3, 4));
  const thH = a0 + holeF * sweep, radial = [k.P(thH, ri - 0.2, H1 + 0.95), k.P(thH, rU - 0.1, H1 + 0.95)];
  k.add('rib', tube(radial, 0.045, 8, 6)); k.add('rib', tube([k.P(thH, rU - 0.1, H1), radial[1]], 0.03, 3, 4));
  // railing doesn't need blockers: the walking rules already stop you stepping into the stairwell
  return { inHole };
}

/* ================================================================== furniture (local space: floor y = 0, front = +z) */

/** a shell-pod bed: fluted lacquer hull, mattress, blanket, pillows, and a plated canopy hood */
export function podBed(k, p, rotY, { w = 0.75, l = 1.1, canopy = true, fab = 0, seed = 1 } = {}) {
  const R = rng(seed), F = k.F;
  const outline = (u, s = 1) => { const a = u * TAU, c = Math.cos(a), sn = Math.sin(a); return [w * s * Math.sign(c) * Math.abs(c) ** 0.5, l * s * Math.sign(sn) * Math.abs(sn) ** 0.5]; };
  const hull = gridGeometry(64, 8, (u, v) => { const kk = 1 + 0.06 * Math.sin(v * Math.PI) - 0.2 * v * v; const [x, z] = outline(u, kk * (1 + 0.015 * Math.cos(u * TAU * 28))); return V(x, 0.5 - v * 0.45, z); }, { flip: true, closeU: true });
  k.put('lacquer', hull, p, rotY);
  const lip = []; for (let i = 0; i < 80; i++) { const [x, z] = outline(i / 80); lip.push(V(x, 0.51, z)); }
  k.put('rib', tube(lip, 0.04, 100, 6, true), p, rotY);
  k.put('pearl', softBox({ w: w - 0.07, h: 0.12, d: l - 0.08, e1: 0.3, e2: 0.22, nu: 28, nv: 10 }).translate(0, 0.5, 0), p, rotY);
  const bl = softBox({ w: w - 0.04, h: 0.06, d: (l - 0.1) * 0.55, e1: 0.4, e2: 0.25, nu: 24, nv: 8, deform: (q) => { q.y += 0.02 * Math.sin(q.x * 9) * (q.y > 0 ? 1 : 0); } });
  bl.translate(0, 0.6, l * 0.38); k.put(k.fab(fab), bl, p, rotY);
  for (const x of [-w * 0.42, w * 0.42]) { const pg = pillowGeometry({ w: w * 0.38, h: 0.09, d: 0.22, pinch: 0.5 }); pg.rotateX(-0.25); pg.translate(x * 0.9, 0.68, -l + 0.3); k.put(k.fab(fab + 1), pg, p, rotY); }
  if (canopy) {
    const rx = w + 0.02, ry = 1.35 + R() * 0.2, zB = -l + 0.04, y0 = 0.5;
    const S = (a, bb, off = 0, out = V()) => {
      const al = clamp(a, 0, Math.PI), be = bb * 0.85, yy = ry * Math.sin(al);
      const nx = Math.cos(al), ny = Math.sin(al) * Math.cos(be), nz = Math.sin(al) * Math.sin(be);
      return out.set(rx * Math.cos(al) + nx * off, y0 + yy * Math.cos(be) + ny * off, zB + yy * Math.sin(be) + 0.1 * Math.sin(al) * (1 - bb) + nz * off);
    };
    const pls = [];
    [[6, 0, 0.4], [7, 0.3, 0.72], [8, 0.62, 1.02]].forEach(([n, b0, b1], r) => {
      for (let i = 0; i < n; i++) pls.push({ a: ((i + 0.5 + (r % 2) * 0.25) / n) * Math.PI * 0.98, da: (Math.PI / n) * 1.3, b0, b1, lift: 0.04, curl: 0.03, base: 0.012 + r * 0.006, color: plateColor(R, 0.1 + r * 0.2 + i * 0.03), spine: 0, ribScale: 1 });
    });
    const HP = buildPlates(S, pls, { nu: 5, nv: 5, ribRadius: 0.014, ribSegs: 12, ribRadial: 3 });
    k.put('plate', HP.plates, p, rotY);
    HP.ribs.forEach((g) => k.put('rib', g, p, rotY));
    k.put('lining', gridGeometry(24, 10, (u, v) => S(lerp(0.02, Math.PI - 0.02, u), v * 0.99, -0.06)), p, rotY);
    const edge = []; for (let i = 0; i <= 30; i++) edge.push(S((i / 30) * Math.PI, 1.0, 0.03));
    k.put('rib', tube(edge, 0.035, 48, 6), p, rotY);
    const m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), rotY), V(1, 1, 1));
    for (let i = 2; i < 12; i += 3) { const q = S((i / 13) * Math.PI, 1.0, -0.09).applyMatrix4(m); const s = new THREE.SphereGeometry(0.03, 8, 6); s.translate(q.x, q.y - 0.02, q.z); k.add('glowWarm', s); }
    const top = S(Math.PI / 2, 0.55, -0.2).applyMatrix4(m);
    k.glow(top, new THREE.Color(1.0, 0.5, 0.45), 0.5, 0.5);
  }
  k.block(p, Math.max(w, l) * 0.95);
}

/** a little rocking cradle pod with a hoop and a hanging glow bead */
export function cradle(k, p, rotY, { s = 0.55, fab = 0 } = {}) {
  const hull = new THREE.SphereGeometry(1, 28, 10, 0, TAU, Math.PI * 0.5, Math.PI * 0.42); hull.scale(0.55 * s, 0.7 * s, 0.85 * s); hull.translate(0, 0.62 * s + 0.12, 0);
  k.put('nacreLight', hull, p, rotY);
  const lip = []; for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU; lip.push(V(Math.sin(a) * 0.55 * s, 0.62 * s + 0.12, Math.cos(a) * 0.85 * s)); }
  k.put('rib', tube(lip, 0.03, 48, 5, true), p, rotY);
  for (const x of [-0.4, 0.4]) { const rk = []; for (let i = 0; i <= 10; i++) { const z = lerp(-1, 1, i / 10) * 0.85 * s; rk.push(V(x * s, 0.04 + (z / (0.85 * s)) ** 2 * 0.12, z)); } k.put('rib', tube(rk, 0.03, 16, 5), p, rotY); }
  k.put('pearl', softBox({ w: 0.42 * s, h: 0.06, d: 0.7 * s, e1: 0.4, e2: 0.4, nu: 16, nv: 6 }).translate(0, 0.5 * s + 0.12, 0), p, rotY);
  k.put(k.fab(fab), softBox({ w: 0.44 * s, h: 0.05, d: 0.4 * s, e1: 0.4, e2: 0.4, nu: 16, nv: 6 }).translate(0, 0.56 * s + 0.12, 0.25 * s), p, rotY);
  const hoop = []; for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI; hoop.push(V(Math.cos(a) * 0.5 * s, 0.62 * s + 0.12 + Math.sin(a) * 0.7 * s, -0.6 * s)); }
  k.put('rib', tube(hoop, 0.025, 24, 5), p, rotY);
  const m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), rotY), V(1, 1, 1));
  const bead = V(0, 0.62 * s + 0.12 + 0.45 * s, -0.6 * s).applyMatrix4(m);
  const bs = new THREE.SphereGeometry(0.05, 10, 8); bs.translate(bead.x, bead.y, bead.z); k.add('glowPink', bs);
  k.add('metal', tube([bead.clone().setY(bead.y + 0.25 * s), bead], 0.006, 2, 3));
  k.glow(bead, new THREE.Color(1.0, 0.45, 0.7), 0.25, 0.6);
  k.block(p, 0.75 * s);
}

/** fluted scallop fan (seat backs, shell fragments) */
export function scallop(radius, flutes = 9, spread = 1.2, depth = 0.25) {
  return gridGeometry(28, 8, (u, v) => {
    const a = (u - 0.5) * 2 * spread, r = 0.06 + v * radius;
    const fl = Math.cos((u - 0.5) * flutes * Math.PI * 2) * 0.035 * radius * v;
    const bulge = Math.sin(v * Math.PI * 0.9) * depth * radius * Math.cos((u - 0.5) * Math.PI * 0.9);
    return V(Math.sin(a) * r, Math.cos(a) * r, -(bulge + fl));
  });
}

/** shell seat: scallop backrest, pedestal, puffy cushion and a pillow */
export function shellSeat(k, p, rotY, { fab = 0, s = 1 } = {}) {
  const back = scallop(0.8 * s, 11, 1.0, 0.3); back.rotateX(-0.25); back.translate(0, 0.32, -0.22 * s);
  k.put('nacreLight', back, p, rotY);
  const back2 = scallop(0.8 * s, 11, 1.0, 0.3); back2.scale(1, 1, 1.0); back2.translate(0, 0, -0.02); back2.rotateX(-0.25); back2.translate(0, 0.32, -0.22 * s);
  { const ix = back2.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } back2.computeVertexNormals(); }
  k.put('nacreLight', back2, p, rotY);
  k.put('rib', new THREE.CylinderGeometry(0.32 * s, 0.38 * s, 0.3, 18).translate(0, 0.15, 0), p, rotY);
  k.put(k.fab(fab), softBox({ w: 0.38 * s, h: 0.08, d: 0.36 * s, e1: 0.35, e2: 0.8, nu: 24, nv: 8, deform: (q) => { if (q.y > 0) q.y += 0.02 * (1 - (q.x / 0.38) ** 2); } }).translate(0, 0.37, 0), p, rotY);
  const pil = pillowGeometry({ w: 0.24, h: 0.1, d: 0.16, pinch: 0.4 }); pil.rotateX(-1.2); pil.translate(0, 0.62, -0.2 * s);
  k.put(k.fab(fab + 1), pil, p, rotY);
  k.block(p, 0.45 * s);
}

/** round tufted pouf */
export function pouf(k, p, { r = 0.38, fab = 0 } = {}) {
  k.put(k.fab(fab), softBox({ w: r, h: r * 0.45, d: r, e1: 0.5, e2: 1, nu: 24, nv: 10, deform: (q, u, v) => { q.y += 0.015 * Math.cos(u * TAU * 6) * Math.sin(v * Math.PI); } }).translate(0, r * 0.45, 0), p, 0);
  k.put('nacre', new THREE.SphereGeometry(0.03, 8, 6).translate(0, r * 0.92, 0), p, 0);
  k.block(p, r * 0.9);
}

/** scalloped table on a twisted root stem, with a bowl of glowing fruit */
export function table(k, p, { r = 0.75, h = 0.74, fruit = true, seed = 1 } = {}) {
  const R = rng(seed);
  k.put('lacquerBronze', gridGeometry(48, 4, (u, v) => { const a = u * TAU, rr = v * (r + Math.cos(a * 14) * 0.025); return V(Math.sin(a) * rr, h - v * v * 0.04, Math.cos(a) * rr); }, { closeU: true }), p);
  k.put('lacquerBronze', new THREE.CylinderGeometry(r, r * 0.78, 0.06, 32).translate(0, h - 0.05, 0), p);
  k.put('rib', new THREE.TorusGeometry(r + 0.01, 0.03, 6, 48).rotateX(Math.PI / 2).translate(0, h - 0.04, 0), p);
  for (let j = 0; j < 4; j++) {
    const a = (j / 4) * TAU, pts = [];
    for (let i = 0; i <= 5; i++) { const f = i / 5, rr = 0.1 + (1 - f) ** 3 * r * 0.5; pts.push(V(Math.sin(a + f * 1.8) * rr, f * (h - 0.06), Math.cos(a + f * 1.8) * rr)); }
    k.put('rib', tube(pts, 0.055, 14, 6, false, (t) => 1.2 - t * 0.4), p);
  }
  if (fruit) {
    k.put('nacreLight', new THREE.SphereGeometry(0.16, 14, 6, 0, TAU, Math.PI / 2, Math.PI / 2).scale(1, 0.55, 1).translate(0, h + 0.09, 0), p);
    for (let i = 0; i < 4; i++) k.put(i % 2 ? 'glowPink' : 'podSkin', new THREE.SphereGeometry(0.05, 10, 8).translate(Math.sin(i * 1.7) * 0.06, h + 0.09, Math.cos(i * 1.7) * 0.06), p);
    k.put('rib', new THREE.LatheGeometry([[0, 0], [0.05, 0], [0.06, 0.04], [0.055, 0.11], [0.05, 0.11]].map(([x, y]) => new THREE.Vector2(x, y)), 12).translate(r * 0.55, h, -r * 0.25), p, R() * TAU);
  }
  k.block(p, r + 0.1);
}

/** long trestle table with two benches */
export function longTable(k, p, rotY, { len = 3.2, benches = true } = {}) {
  k.put('lacquer', softBox({ w: len / 2, h: 0.05, d: 0.45, e1: 0.2, e2: 0.15, nu: 32, nv: 6 }).translate(0, 0.76, 0), p, rotY);
  for (const x of [-len / 2 + 0.3, len / 2 - 0.3]) for (const z of [-0.3, 0.3]) k.put('rib', tube([V(x, 0, z * 1.3), V(x, 0.4, z), V(x, 0.72, z * 0.9)], 0.05, 8, 6, false, (t) => 1.3 - t * 0.4), p, rotY);
  k.put('rib', tube([V(-len / 2 + 0.3, 0.3, 0), V(len / 2 - 0.3, 0.3, 0)], 0.04, 6, 6), p, rotY);
  if (benches) for (const z of [-0.85, 0.85]) {
    k.put('lacquerBronze', softBox({ w: len / 2 - 0.1, h: 0.04, d: 0.18, e1: 0.25, e2: 0.2, nu: 24, nv: 4 }).translate(0, 0.45, z), p, rotY);
    for (const x of [-len / 2 + 0.4, len / 2 - 0.4]) k.put('rib', tube([V(x, 0, z), V(x, 0.42, z)], 0.04, 3, 5), p, rotY);
  }
  const fw = V(Math.cos(rotY), 0, -Math.sin(rotY));
  for (let i = -1; i <= 1; i++) k.blockers.push({ x: p.x + fw.x * i * len * 0.33, z: p.z + fw.z * i * len * 0.33, r: benches ? 1.25 : 0.6, y: p.y });
}

/** shelves following the wall between two angles, stocked with curios (or goods) */
export function shelfArc(k, th0, th1, heights, { level = 0, goods = 'curios', depth = 0.34 } = {}) {
  const b = k.b, R = k.R;
  k.useWall(th0, th1, level + Math.min(...heights) - 0.15, level + Math.max(...heights) + 0.45, level);
  for (const h of heights) {
    const y = level + h;
    const rr = (th, d) => k.wallR(th, y) - 0.02 - d;
    const slab = gridGeometry(24, 1, (u, v) => k.P(lerp(th0, th1, u), rr(lerp(th0, th1, u), v * depth), y), { flip: true });
    const under = gridGeometry(24, 1, (u, v) => k.P(lerp(th0, th1, u), rr(lerp(th0, th1, u), v * depth), y - 0.04));
    k.add('lacquer', slab); k.add('lacquer', under);
    const lip = []; for (let i = 0; i <= 12; i++) { const th = lerp(th0, th1, i / 12); lip.push(k.P(th, rr(th, depth), y - 0.02)); }
    k.add('rib', tube(lip, 0.028, 24, 5));
    for (const th of [th0 + 0.04, th1 - 0.04]) {
      const pts = []; for (let i = 0; i <= 6; i++) { const f = i / 6, a = f * Math.PI * 1.2; pts.push(k.P(th, rr(th, Math.sin(a) * 0.2), y - 0.05 - (1 - Math.cos(a)) * 0.13)); }
      k.add('rib', tube(pts, 0.024, 10, 5, false, (t) => 1.2 - t * 0.6));
    }
    let th = th0 + 0.07;
    while (th < th1 - 0.06) {
      const p = k.P(th, rr(th, depth * 0.55), y), rot = k.face(th);
      item(k, p, rot, goods, R);
      th += (0.32 + R() * 0.3) / k.wallR(th, y);
    }
  }
}

/** one small thing on a shelf or table */
export function item(k, p, rot, goods = 'curios', R = k.R) {
  const pick = R();
  if (goods === 'pots' || (goods === 'curios' && pick < 0.25)) {
    const s = 0.35 + R() * 0.25; k.put('nacre', shellPotGeometry(s), p, rot);
    if (R() < 0.5) k.put('podSkin', new THREE.SphereGeometry(0.06 * s * 3, 8, 6).translate(0, 0.34 * s, 0), p, rot);
  } else if (goods === 'jars' || (goods === 'curios' && pick < 0.45)) {
    k.put('glass', new THREE.LatheGeometry([[0, 0], [0.07, 0], [0.08, 0.04], [0.08, 0.16], [0.05, 0.2], [0.05, 0.23], [0, 0.23]].map(([x, y]) => new THREE.Vector2(x, y)), 12), p, rot);
    k.put(R() < 0.5 ? 'glowTeal' : 'glowPink', new THREE.SphereGeometry(0.045, 8, 6).translate(0, 0.09, 0), p, rot);
  } else if (goods === 'pods') {
    const s = 0.08 + R() * 0.05; k.put('podSkin', new THREE.SphereGeometry(s, 12, 8).scale(1, 1.3, 1).translate(0, s * 1.3, 0), p, rot);
    k.put('rib', new THREE.ConeGeometry(s * 0.7, s * 0.6, 8).translate(0, s * 2.6, 0), p, rot);
  } else if (goods === 'scrolls' || (goods === 'curios' && pick < 0.65)) {
    for (let i = 0; i < 3; i++) k.put(i % 2 ? 'lacquer' : 'rib', new THREE.BoxGeometry(0.18, 0.04, 0.13).rotateY((R() - 0.5) * 0.4).translate(0, 0.02 + i * 0.045, 0), p, rot);
  } else if (goods === 'goods') {
    const c = R();
    if (c < 0.35) { k.put('nacre', shellPotGeometry(0.4 + R() * 0.2), p, rot); }
    else if (c < 0.7) { for (let i = 0; i < 3; i++) k.put(['glowPink', 'podSkin', 'glowTeal'][i], new THREE.SphereGeometry(0.06, 10, 8).translate((i - 1) * 0.09, 0.06, 0), p, rot); }
    else k.put(k.fab(Math.floor(R() * 5)), softBox({ w: 0.12, h: 0.08, d: 0.1, e1: 0.4, e2: 0.4, nu: 12, nv: 6 }).translate(0, 0.08, 0), p, rot);
  } else if (pick < 0.85) {
    const s = 0.09 + R() * 0.04, pts = [];
    for (let i = 0; i <= 24; i++) { const f = i / 24, a = f * Math.PI * 5, r = s * (1 - f * 0.9); pts.push(V(Math.cos(a) * r, s * 0.6 + f * s * 0.9, Math.sin(a) * r)); }
    k.put('nacre', tube(pts, s * 0.35, 36, 6, false, (t) => Math.max(0.08, 1 - t)), p, rot);
  } else {
    k.put(R() < 0.5 ? 'glowTeal' : 'glowWarm', new THREE.OctahedronGeometry(0.06 + R() * 0.03, 0).scale(1, 1.8, 1).translate(0, 0.09, 0), p, rot);
  }
}

/** a pod lamp on a cord (glow halo, no real light) */
export function hangingPod(k, p, { cord = 0.9, r = 0.13, color = new THREE.Color(1.0, 0.6, 0.3) } = {}) {
  k.add('metal', tube([p.clone().add(V(0, cord, 0)), p.clone().add(V(0, r * 1.2, 0))], 0.008, 2, 3));
  k.add('egg', new THREE.SphereGeometry(r, 14, 10).scale(1, 1.35, 1).translate(p.x, p.y, p.z));
  k.add('rib', new THREE.ConeGeometry(r * 0.75, r * 0.6, 10).translate(p.x, p.y + r * 1.25, p.z));
  k.glow(p, color, r * 3.5, 0.8);
}

/** a cluster of pod lamps hanging from the crown (stands in for the hero's chandelier) */
export function podCluster(k, c, { n = 4, drop = 1.5, spread = 0.45 } = {}) {
  const R = k.R, top = k.b.car.S(0, 0.03, -WALL - 0.1);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + R(), q = c.clone().add(V(Math.sin(a) * spread, (R() - 0.5) * 0.4, Math.cos(a) * spread));
    k.add('metal', tube([top, top.clone().lerp(q, 0.5).add(V(0, 0.1, 0)), q.clone().add(V(0, 0.15, 0))], 0.008, 8, 3));
    const r = 0.1 + R() * 0.07;
    k.add('egg', new THREE.SphereGeometry(r, 14, 10).scale(1, 1.35, 1).translate(q.x, q.y, q.z));
    k.add('rib', new THREE.ConeGeometry(r * 0.75, r * 0.6, 10).translate(q.x, q.y + r * 1.2, q.z));
    k.glow(q, new THREE.Color(1.0, 0.6, 0.3), r * 3.4, 0.75);
  }
}

/** a glowing pod in a shell cup on the wall */
export function sconce(k, th, y, level = 0) {
  const p = k.P(th, k.wallR(th, level + y) - 0.12, level + y), rot = k.face(th);
  k.useWall(th - 0.25, th + 0.25, level + y - 0.4, level + y + 0.4, level);
  k.put('rib', new THREE.SphereGeometry(0.15, 12, 6, 0, TAU, Math.PI * 0.45, Math.PI * 0.55), p, rot);
  k.put('egg', new THREE.SphereGeometry(0.09, 12, 8).scale(1, 1.4, 1).translate(0, 0.06, 0), p, rot);
  k.glow(p.clone().add(V(0, 0.08, 0)), new THREE.Color(1.0, 0.6, 0.3), 0.4, 0.75);
}

export function rug(k, p, r = 1.5) { const g = new THREE.CircleGeometry(r, 40); g.rotateX(-Math.PI / 2); g.translate(p.x, p.y + 0.025, p.z); k.add('rug', g); }

export function plant(k, p, s = 0.8) { k.group.add(glowPlant(p, k.R, k.M, s)); k.block(p, 0.35 * s + 0.05); }

/** sealed storage pods (the street's seed pods, smaller) */
export function storage(k, p, { n = 2, s = 0.7 } = {}) {
  const R = k.R;
  for (let i = 0; i < n; i++) {
    const q = p.clone().add(V((R() - 0.5) * 0.8 * (i > 0), 0, (R() - 0.5) * 0.8 * (i > 0)));
    seedPod(k.bag, q, s * (1 - i * 0.2), R, { rotY: R() * TAU, glow: ['glowT', 'glowW', 'glowP'][Math.floor(R() * 3)] });
  }
  k.block(p, 0.5 * s + (n > 1 ? 0.35 : 0));
}

/* ---------------------------------------------------------------- function-specific pieces */

/** workbench with a vise, lens, shell blanks and tools */
export function workbench(k, p, rotY, { len = 1.5 } = {}) {
  const R = k.R;
  k.put('lacquer', new THREE.BoxGeometry(len, 0.08, 0.7).translate(0, 0.86, 0), p, rotY);
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.put('rib', tube([V(x * len * 0.45, 0, z * 0.32), V(x * len * 0.43, 0.45, z * 0.28), V(x * len * 0.43, 0.84, z * 0.28)], 0.04, 8, 6, false, (t) => 1.3 - t * 0.4), p, rotY);
  k.put('lacquer', new THREE.BoxGeometry(len * 0.85, 0.04, 0.5).translate(0, 0.3, 0), p, rotY);
  k.put('metal', new THREE.BoxGeometry(0.16, 0.12, 0.2).translate(-len * 0.4, 0.96, 0.22), p, rotY);
  k.put('metal', new THREE.TorusGeometry(0.1, 0.014, 6, 18).translate(-len * 0.25, 1.15, 0), p, rotY + 0.5);
  k.put('glass', new THREE.CircleGeometry(0.1, 16).translate(-len * 0.25, 1.15, 0), p, rotY + 0.5);
  for (let i = 0; i < 4; i++) { const f = scallop(0.12 + R() * 0.06, 7, 0.9, 0.2); f.rotateX(-Math.PI / 2 + 0.1); f.rotateY(R() * TAU); f.translate((R() - 0.3) * len * 0.5, 0.91, (R() - 0.5) * 0.4); k.put('nacreLight', f, p, rotY); }
  for (let i = 0; i < 3; i++) k.put('metal', new THREE.CylinderGeometry(0.012, 0.012, 0.25, 5).rotateZ(Math.PI / 2).rotateY(R()).translate(len * 0.2 + i * 0.08, 0.915, 0.15), p, rotY);
  k.put('podSkin', new THREE.SphereGeometry(0.09, 12, 8).scale(1, 1.3, 1).translate(len * 0.42, 1.0, -0.2), p, rotY);
  const m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), rotY), V(1, 1, 1));
  k.glow(V(len * 0.42, 1.0, -0.2).applyMatrix4(m), new THREE.Color(1.0, 0.6, 0.3), 0.45, 0.85);
  const fw = V(Math.cos(rotY), 0, -Math.sin(rotY));
  for (const f of [-0.3, 0.3]) k.blockers.push({ x: p.x + fw.x * f * len, z: p.z + fw.z * f * len, r: 0.55, y: p.y });
}

/** tools hanging from a rail on the wall */
export function toolRack(k, th, y = 1.6, { width = 1.4, level = 0 } = {}) {
  const R = k.R, rW = k.wallR(th, level + y) - 0.1, half = width / 2 / rW;
  k.useWall(th - half, th + half, level + y - 0.7, level + y + 0.2, level);
  const rail = []; for (let i = 0; i <= 8; i++) rail.push(k.P(th - half + (i / 8) * 2 * half, rW, level + y));
  k.add('rib', tube(rail, 0.035, 16, 5));
  for (let i = 0; i < 6; i++) {
    const a = th - half + ((i + 0.5) / 6) * 2 * half, top = k.P(a, rW - 0.02, level + y), L = 0.3 + R() * 0.25;
    k.add('metal', tube([top, top.clone().add(V(0, -L, 0))], 0.012, 2, 4));
    const end = top.clone().add(V(0, -L, 0)), rot = k.face(a);
    if (i % 3 === 0) k.put('nacreLight', scallop(0.14, 7, 0.7, 0.15).rotateX(Math.PI).translate(0, 0.02, 0), end, rot);
    else if (i % 3 === 1) k.put('metal', new THREE.ConeGeometry(0.04, 0.2, 6).rotateX(Math.PI).translate(0, -0.08, 0), end, rot);
    else k.put('metal', new THREE.TorusGeometry(0.06, 0.012, 5, 14).translate(0, -0.05, 0), end, rot);
  }
}

/** shell parts and rib frames dangling from the ceiling on cords */
export function hangingParts(k, c, { n = 6, spread = 1.4, low = 2.6 } = {}) {
  const R = k.R;
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, d = R() * spread, x = c.x + Math.sin(a) * d, z = c.z + Math.cos(a) * d;
    const y = k.b.base + low + R() * 0.8;
    const topY = Math.min(k.b.base + k.b.H - 1.2, y + 1.6);
    k.add('metal', tube([V(x, topY, z), V(x, y + 0.2, z)], 0.008, 2, 3));
    const col = plateColor(R, R());
    if (i % 2 === 0) { const pl = scallop(0.3 + R() * 0.15, 9, 0.8, 0.25); tint(pl, col); k.put('plate', pl.rotateX(0.3), V(x, y, z), R() * TAU); }
    else { const pts = []; for (let j = 0; j <= 10; j++) { const f = j / 10; pts.push(V(Math.sin(f * Math.PI) * 0.35, f * 0.5 - 0.2, 0)); } k.put('rib', tube(pts, 0.03, 14, 5), V(x, y, z), R() * TAU); }
  }
}

/** a stone hearth with glowing coals, flames, a pot on a tripod and a flue rising to the crown */
export function hearth(k, p, { r = 0.8 } = {}) {
  const prof = [[0, 0], [r + 0.15, 0], [r + 0.18, 0.2], [r + 0.08, 0.38], [r - 0.04, 0.4], [r - 0.1, 0.25], [0, 0.22]].map(([x, y]) => new THREE.Vector2(x, y));
  const ring = new THREE.LatheGeometry(prof, 36); { const q = ring.attributes.position; for (let i = 0; i < q.count; i++) { const a = Math.atan2(q.getX(i), q.getZ(i)), s = 1 + 0.04 * Math.round(Math.sin(a * 9) * 2) / 2; q.setX(i, q.getX(i) * s); q.setZ(i, q.getZ(i) * s); } ring.computeVertexNormals(); }
  k.put('bodyFine', ring, p);
  k.put('fire', new THREE.CircleGeometry(r - 0.08, 28).rotateX(-Math.PI / 2).translate(0, 0.24, 0), p);
  const R = k.R;
  for (let i = 0; i < 7; i++) { const a = R() * TAU, d = R() * r * 0.5, h = 0.25 + R() * 0.3; k.put('flame', new THREE.ConeGeometry(0.06 + R() * 0.05, h, 7).translate(Math.sin(a) * d, 0.24 + h / 2, Math.cos(a) * d), p); }
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; k.put('metal', tube([V(Math.sin(a) * r * 0.85, 0.3, Math.cos(a) * r * 0.85), V(Math.sin(a) * 0.1, 1.15, Math.cos(a) * 0.1)], 0.018, 3, 4), p); }
  k.put('metal', new THREE.LatheGeometry([[0, 0], [0.2, 0.02], [0.27, 0.12], [0.26, 0.28], [0.22, 0.32], [0.24, 0.34]].map(([x, y]) => new THREE.Vector2(x, y)), 18).translate(0, 0.72, 0), p);
  k.put('water', new THREE.CircleGeometry(0.21, 16).rotateX(-Math.PI / 2).translate(0, 1.0, 0), p);
  // the hood and flue up into the crown
  const topY = k.b.H - 0.6;
  k.put('rib', new THREE.CylinderGeometry(0.22, r + 0.2, 0.7, 24, 1, false).translate(0, 2.45, 0), p);
  const flue = []; for (let i = 0; i <= 6; i++) { const f = i / 6; flue.push(V(Math.sin(f * 3) * 0.06, lerp(2.75, topY, f), 0)); }
  k.put('body', tube(flue, 0.22, 16, 10, false, (t) => 1 - t * 0.35), p);
  for (const y of [3.0, 3.6]) k.put('rib', new THREE.TorusGeometry(0.24, 0.035, 6, 20).rotateX(Math.PI / 2).translate(0, y, 0), p);
  const gi = k.glow(p.clone().add(V(0, 0.55, 0)), new THREE.Color(1.0, 0.45, 0.15), 1.2, 0.8);
  k.anim.push((t) => k.glows.setStrength(gi, 0.75 + Math.sin(t * 7.3) * 0.08 + Math.sin(t * 12.1) * 0.06));
  k.block(p, r + 0.35);
}

/** a ring rack with food hanging from it: glowing fruit pods, dried fronds, bundles */
export function hangingFood(k, c, { r = 0.9, y = 2.4 } = {}) {
  const R = k.R, p = c.clone().setY(k.b.base + y);
  k.add('rib', new THREE.TorusGeometry(r, 0.035, 6, 36).rotateX(Math.PI / 2).translate(p.x, p.y, p.z));
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; k.add('metal', tube([p.clone().add(V(Math.sin(a) * r, 0, Math.cos(a) * r)), p.clone().add(V(0, 1.2, 0))], 0.008, 2, 3)); }
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU + R() * 0.1, q = p.clone().add(V(Math.sin(a) * r, 0, Math.cos(a) * r)), L = 0.15 + R() * 0.35;
    k.add('stem', tube([q, q.clone().add(V(0, -L, 0))], 0.008, 2, 3));
    const e = q.clone().add(V(0, -L, 0));
    if (i % 3 === 0) k.add('podSkin', new THREE.SphereGeometry(0.07, 10, 8).scale(1, 1.4, 1).translate(e.x, e.y - 0.05, e.z));
    else if (i % 3 === 1) k.add('glowPink', new THREE.SphereGeometry(0.05, 8, 6).translate(e.x, e.y - 0.03, e.z));
    else for (let j = 0; j < 4; j++) k.add('stem', tube([e, e.clone().add(V(Math.sin(j * 1.6) * 0.08, -0.25, Math.cos(j * 1.6) * 0.08))], 0.012, 3, 3));
  }
}

/** a curved shop counter with a plated front and goods on top */
export function counter(k, th0, th1, r, { level = 0 } = {}) {
  const R = k.R, h = 1.0;
  k.add('lacquer', gridGeometry(32, 1, (u, v) => k.P(lerp(th0, th1, u), r + (v - 0.5) * 0.7, level + h), { flip: true }));
  for (const sd of [-1, 1]) {
    const edge = []; for (let i = 0; i <= 16; i++) edge.push(k.P(lerp(th0, th1, i / 16), r + sd * 0.35, level + h - 0.02));
    k.add('rib', tube(edge, 0.035, 32, 5));
  }
  k.add('bodyFine', gridGeometry(32, 4, (u, v) => k.P(lerp(th0, th1, u), r + 0.3, level + v * (h - 0.05)), { flip: false }));
  k.add('bodyFine', gridGeometry(32, 4, (u, v) => k.P(lerp(th0, th1, u), r - 0.3, level + v * (h - 0.05)), { flip: true }));
  const n = Math.round(((th1 - th0) * r) / 0.4);
  for (let i = 0; i < n; i++) {
    const th = lerp(th0, th1, (i + 0.5) / n), q = k.P(th, r - 0.33, level + 0.08), rot = k.face(th) + Math.PI;
    const pl = scallop(0.38, 9, 0.6, 0.2); pl.rotateX(Math.PI); pl.translate(0, 0.85, 0); tint(pl, plateColor(R, 0.1 + i * 0.08));
    k.put('plate', pl, q, rot);
  }
  // scales and goods
  const mid = (th0 + th1) / 2, sp = k.P(mid, r, level + h);
  k.put('metal', tube([V(0, 0, 0), V(0, 0.45, 0)], 0.02, 3, 4), sp);
  k.put('metal', tube([V(-0.3, 0.45, 0), V(0.3, 0.45, 0)], 0.015, 3, 4), sp, k.face(mid) + Math.PI / 2);
  for (const sd of [-1, 1]) { const pan = new THREE.SphereGeometry(0.12, 12, 4, 0, TAU, Math.PI * 0.6, Math.PI * 0.4); k.put('lacquerBronze', pan.translate(sd * 0.3, 0.4, 0), sp, k.face(mid) + Math.PI / 2); }
  for (let i = 0; i < 6; i++) { const th = lerp(th0 + 0.1, th1 - 0.1, R()); if (Math.abs(th - mid) < 0.15) continue; item(k, k.P(th, r + (R() - 0.5) * 0.3, level + h), k.face(th), 'goods'); }
  for (let i = 0; i <= 4; i++) { const th = lerp(th0, th1, i / 4); k.blockers.push({ ...k.P(th, r, level), r: 0.5, y: k.b.base + level }); }
}

/** a woven basket of goods */
export function basket(k, p, { s = 1, fill = 'podSkin' } = {}) {
  const prof = [[0, 0], [0.18, 0], [0.24, 0.06], [0.27, 0.22], [0.26, 0.3], [0.24, 0.3], [0, 0.2]].map(([x, y]) => new THREE.Vector2(x * s, y * s));
  const g = new THREE.LatheGeometry(prof, 20); { const q = g.attributes.position; for (let i = 0; i < q.count; i++) { const a = Math.atan2(q.getX(i), q.getZ(i)), y = q.getY(i), k2 = 1 + 0.03 * Math.sin(a * 16 + y * 60); q.setX(i, q.getX(i) * k2); q.setZ(i, q.getZ(i) * k2); } g.computeVertexNormals(); }
  k.put('lacquerBronze', g, p);
  const R = k.R;
  for (let i = 0; i < 5; i++) k.put(fill, new THREE.SphereGeometry(0.07 * s, 8, 6).translate((R() - 0.5) * 0.25 * s, 0.26 * s, (R() - 0.5) * 0.25 * s), p);
  k.block(p, 0.3 * s);
}

/** a loom: rib posts, beams, glowing warp threads and a growing woven cloth */
export function loom(k, p, rotY, { w = 1.4, h = 1.8 } = {}) {
  for (const x of [-w / 2, w / 2]) k.put('rib', tube([V(x, 0, -0.3), V(x, h * 0.5, -0.05), V(x, h, 0)], 0.06, 10, 6, false, (t) => 1.3 - t * 0.4), p, rotY);
  for (const y of [0.55, h - 0.05]) k.put('lacquerBronze', new THREE.CylinderGeometry(0.05, 0.05, w + 0.15, 10).rotateZ(Math.PI / 2).translate(0, y, 0), p, rotY);
  for (let i = 0; i < 22; i++) { const x = lerp(-w / 2 + 0.08, w / 2 - 0.08, i / 21); k.put('thread', new THREE.CylinderGeometry(0.004, 0.004, h - 0.6, 3).translate(x, (h + 0.5) / 2, 0), p, rotY); }
  const cloth = gridGeometry(16, 8, (u, v) => V(lerp(-w / 2 + 0.06, w / 2 - 0.06, u), lerp(0.58, 1.05, v), 0.01 * Math.sin(u * 40)));
  k.put(k.fab(1), cloth, p, rotY);
  k.put(k.fab(1), new THREE.CylinderGeometry(0.09, 0.09, w - 0.1, 12).rotateZ(Math.PI / 2).translate(0, 0.55, 0.02), p, rotY);
  k.put('rib', new THREE.BoxGeometry(w * 0.9, 0.05, 0.05).translate(0, 1.15, 0.03), p, rotY);
  k.block(p, w * 0.55);
}

/** a turning mobile of shells and glowing beads (moves, so it isn't merged) */
export function mobile(k, p, { r = 0.45, speed = 0.3 } = {}) {
  const M = k.M, g = dynamic(new THREE.Group()); g.name = 'mobile';
  const R = k.R;
  const arms = [];
  for (let i = 0; i < 2; i++) { const a = i * Math.PI / 2; arms.push(tube([V(Math.sin(a) * r, 0, Math.cos(a) * r), V(-Math.sin(a) * r, 0, -Math.cos(a) * r)], 0.012, 4, 4)); }
  const shells = [], beads = [], cords = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4 * 0, x = Math.sin(a) * r, z = Math.cos(a) * r, L = 0.25 + R() * 0.3;
    cords.push(tube([V(x, 0, z), V(x, -L, z)], 0.004, 2, 3));
    if (i % 2) { const c = [], n = 20; for (let j = 0; j <= n; j++) { const f = j / n, aa = f * Math.PI * 4, rr = 0.07 * (1 - f * 0.8); c.push(V(x + Math.cos(aa) * rr, -L - 0.05 + f * 0.12, z + Math.sin(aa) * rr)); } shells.push(tube(c, 0.025, 30, 5, false, (t) => Math.max(0.1, 1 - t))); }
    else { const b = new THREE.SphereGeometry(0.05, 10, 8); b.translate(x, -L - 0.05, z); beads.push(b); }
  }
  g.add(new THREE.Mesh(merge([...arms, ...cords]), M.metal), new THREE.Mesh(merge(shells), M.nacre), new THREE.Mesh(merge(beads), M.glowPink));
  g.position.copy(p);
  k.add('metal', tube([p.clone().add(V(0, 1.2, 0)), p], 0.006, 2, 3));
  k.group.add(g);
  const ph = R() * TAU;
  k.anim.push((t) => { g.rotation.y = ph + t * speed; });
}

/** the stargazer's great lens: a ringed glass disc on a tilting fork mount, aimed out of a window */
export function starLens(k, p, rotY, { s = 1 } = {}) {
  k.put('lacquerBronze', new THREE.CylinderGeometry(0.35 * s, 0.5 * s, 0.25, 20).translate(0, 0.12, 0), p, rotY);
  k.put('rib', tube([V(0, 0.2, 0), V(0, 0.8 * s, 0)], 0.07 * s, 6, 8), p, rotY);
  for (const x of [-0.5, 0.5]) k.put('rib', tube([V(0, 0.8 * s, 0), V(x * s, 1.0 * s, 0), V(x * s * 1.05, 1.45 * s, 0)], 0.045 * s, 10, 6), p, rotY);
  const ringG = new THREE.TorusGeometry(0.46 * s, 0.06 * s, 8, 36), glassG = new THREE.CircleGeometry(0.44 * s, 32);
  const tilt = -0.5;
  for (const g of [ringG, glassG]) { g.rotateX(tilt); g.translate(0, 1.45 * s, 0); }
  k.put('metal', ringG, p, rotY); k.put('glass', glassG, p, rotY);
  const eye = new THREE.CylinderGeometry(0.06 * s, 0.08 * s, 0.4 * s, 10); eye.rotateX(Math.PI / 2 + tilt); eye.translate(0, 1.45 * s - 0.48 * s * Math.sin(-tilt), -0.48 * s * Math.cos(tilt));
  k.put('lacquerBronze', eye, p, rotY);
  const m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), rotY), V(1, 1, 1));
  k.glow(V(0, 1.45 * s, 0.02).applyMatrix4(m), new THREE.Color(0.5, 0.9, 1.0), 0.6 * s, 0.35);
  k.block(p, 0.6 * s);
}

/** star charts: glowing discs set into the wall */
export function starCharts(k, ths, y, level = 0) {
  for (const th of ths) {
    const r = 0.38, p = k.P(th, k.wallR(th, level + y) - 0.04, level + y);
    k.useWall(th - 0.5 / k.wallR(th, level + y), th + 0.5 / k.wallR(th, level + y), level + y - 0.5, level + y + 0.5, level);
    const n = k.b.car.N(th, k.b.car.tAtY(level + y)).negate();
    const g = new THREE.CircleGeometry(r, 28); g.lookAt(n); g.translate(p.x, p.y, p.z); k.add('chart', g);
    const ring = []; for (let i = 0; i < 28; i++) { const a = (i / 28) * TAU; const q = new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0); q.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), n)); ring.push(q.add(p)); }
    k.add('rib', tube(ring, 0.03, 40, 5, true));
  }
}

/** the lamp-keeper's great lamp: a huge glowing seed in a ribbed cage */
export function greatLamp(k, p, { r = 0.55 } = {}) {
  k.put('egg', new THREE.SphereGeometry(r, 32, 24).scale(1, 1.25, 1).translate(0, r * 1.25 + 0.45, 0), p);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU, pts = [];
    for (let j = 0; j <= 10; j++) { const f = j / 10, ang = f * Math.PI; pts.push(V(Math.sin(a) * Math.sin(ang) * (r + 0.12), 0.45 + r * 1.25 - Math.cos(ang) * (r * 1.25 + 0.12), Math.cos(a) * Math.sin(ang) * (r + 0.12))); }
    k.put('rib', tube(pts, 0.035, 16, 5), p);
  }
  k.put('lacquerBronze', new THREE.CylinderGeometry(0.4, 0.55, 0.45, 20).translate(0, 0.22, 0), p);
  k.put('rib', new THREE.TorusGeometry(r + 0.14, 0.05, 6, 32).rotateX(Math.PI / 2).translate(0, 0.45 + r * 1.25, 0), p);
  const gi = k.glow(p.clone().add(V(0, 0.45 + r * 1.25, 0)), new THREE.Color(1.0, 0.65, 0.3), r * 3.0, 0.8);
  k.anim.push((t) => k.glows.setStrength(gi, 0.75 + Math.sin(t * 1.1) * 0.08));
  k.block(p, r + 0.3);
}

/** a perch tree for the skyrays: curling rib branches with woven nests and eggs */
export function perchTree(k, p, { h = 2.2, nests = 2, seed = 3 } = {}) {
  const R = rng(seed);
  const trunk = []; for (let i = 0; i <= 8; i++) { const f = i / 8; trunk.push(V(Math.sin(f * 4) * 0.08, f * h, Math.cos(f * 3) * 0.06)); }
  k.put('rib', tube(trunk, 0.07, 16, 7, false, (t) => 1.3 - t * 0.6), p);
  for (let j = 0; j < 4; j++) {
    const a = (j / 4) * TAU + R(), y0 = h * (0.4 + j * 0.15), L = 0.6 + R() * 0.4, pts = [];
    for (let i = 0; i <= 6; i++) { const f = i / 6; pts.push(V(Math.sin(a) * f * L, y0 + Math.sin(f * Math.PI) * 0.25 - f * f * 0.1, Math.cos(a) * f * L)); }
    k.put('rib', tube(pts, 0.035, 12, 5, false, (t) => 1.2 - t * 0.6), p);
    if (j < nests) {
      const e = pts[6], nest = new THREE.TorusGeometry(0.16, 0.06, 6, 16); nest.rotateX(Math.PI / 2); nest.translate(e.x, e.y + 0.04, e.z);
      k.put(k.fab(3), nest, p);
      for (let i = 0; i < 3; i++) k.put('nacre', new THREE.SphereGeometry(0.05, 10, 8).scale(1, 1.3, 1).translate(e.x + Math.sin(i * 2.1) * 0.05, e.y + 0.06, e.z + Math.cos(i * 2.1) * 0.05), p);
    } else {
      const e = pts[6]; k.put('glowTeal', new THREE.SphereGeometry(0.05, 8, 6).translate(e.x, e.y + 0.05, e.z), p);
    }
  }
  k.block(p, 0.4);
}

/** a curved bench following the wall, with cushions */
export function wallBench(k, th0, th1, { level = 0, fab = 0 } = {}) {
  const r = (th) => k.wallR(th, level + 0.6) - 0.3;
  k.useWall(th0, th1, level, level + 0.9, level);
  k.add('lacquer', gridGeometry(24, 1, (u, v) => k.P(lerp(th0, th1, u), r(lerp(th0, th1, u)) + (v - 0.5) * 0.5, level + 0.45), { flip: true }));
  const front = []; for (let i = 0; i <= 12; i++) { const th = lerp(th0, th1, i / 12); front.push(k.P(th, r(th) - 0.25, level + 0.43)); }
  k.add('rib', tube(front, 0.04, 24, 5));
  for (let i = 0; i <= 3; i++) { const th = lerp(th0 + 0.05, th1 - 0.05, i / 3); k.add('rib', tube([k.P(th, r(th) - 0.15, level), k.P(th, r(th) - 0.15, level + 0.43)], 0.04, 2, 5)); }
  const n = Math.max(1, Math.round(((th1 - th0) * r(th0)) / 0.7));
  for (let i = 0; i < n; i++) { const th = lerp(th0, th1, (i + 0.5) / n); k.put(k.fab(fab + i), softBox({ w: 0.3, h: 0.07, d: 0.22, e1: 0.35, e2: 0.6, nu: 16, nv: 6 }).translate(0, 0.53, 0), k.P(th, r(th), level), k.face(th)); }
  for (let i = 0; i <= 4; i++) { const th = lerp(th0, th1, i / 4); k.blockers.push({ ...k.P(th, r(th), level), r: 0.4, y: k.b.base + level }); }
}

/** a spyglass on a tripod */
export function spyglass(k, p, rotY) {
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; k.put('rib', tube([V(Math.sin(a) * 0.35, 0, Math.cos(a) * 0.35), V(0, 1.2, 0)], 0.022, 3, 4), p, rotY); }
  const g = new THREE.CylinderGeometry(0.05, 0.08, 0.9, 12); g.rotateX(Math.PI / 2 - 0.25); g.translate(0, 1.3, 0.1);
  k.put('lacquerBronze', g, p, rotY);
  k.put('metal', new THREE.TorusGeometry(0.085, 0.015, 5, 14).rotateX(-0.25).translate(0, 1.42, 0.52), p, rotY);
  k.block(p, 0.4);
}

/** a basin of glowing water with drifting motes */
export function basin(k, p) {
  const prof = [[0, 0], [0.3, 0], [0.32, 0.05], [0.13, 0.12], [0.09, 0.5], [0.15, 0.62], [0.48, 0.78], [0.53, 0.88], [0.5, 0.9], [0.43, 0.83], [0, 0.8]].map(([x, y]) => new THREE.Vector2(x, y));
  k.put('nacreLight', new THREE.LatheGeometry(prof, 28), p);
  k.put('water', new THREE.CircleGeometry(0.46, 28).rotateX(-Math.PI / 2).translate(0, 0.85, 0), p);
  const gi = k.glow(p.clone().add(V(0, 1.0, 0)), new THREE.Color(0.25, 1.0, 0.85), 0.9, 0.5);
  k.anim.push((t) => k.glows.setStrength(gi, 0.45 + Math.sin(t * 1.7) * 0.08));
  k.block(p, 0.6);
}
