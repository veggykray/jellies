// Organic tunnels between jellyfish. A tunnel is a long walkable translucent tube that leaves one bell through
// a round iris doorway at floor level, sags and curves gently across the open sky and enters the next bell
// the same way. Inside each bell a shell jetty ramps from the floor up to the doorway.
//
//   buildTunnel(fromDoor, toDoor, opts)
//     fromDoor / toDoor: { jelly, th }  (a jelly from buildJelly(), and the angle of the doorway round it)
//     opts: { seed, colorA, colorB, emissive, sag, bend, swayX, swayY }
//
// Round 7 (Steve: "a long bridge that sways", "all see through"):
//  - The floor is the membrane itself: the tube's cross-section is flattened at the bottom into a walkable
//    strip of the same translucent veined skin as the walls, so you see the clouds under your feet. Soft
//    glowing beads mark the edges. No stone anywhere in the tube.
//  - The whole tube, floor included, sways together in the vertex shader: a slow sideways swing plus a slow
//    bob, as gentle travelling waves along the span (zero at the doorways). swayAt() is the same formula on
//    the CPU, so the walking camera rides the moving floor exactly (see controls.js `ride`).
//  - Cheap: hoops, edge beads, jetties and both iris frames are ONE mesh (glowing parts via a per-vertex glow
//    attribute), both doors' petals one instanced mesh. Six draw calls per tunnel, no real lights.
import * as THREE from 'three';
import { materials, GLOW } from './materials/library.js';
import { membraneMaterial, makeTendrilsAt, jellyTime, floorAt } from './jellyfish.js';
import { JETTY_R0 } from './streets.js';
import { rng, tube, lerp, clamp, smoothstep, mergeGeometries } from './util.js';

const TAU = Math.PI * 2;
export const DECK_Y = -5.4;      // the doorway's floor, in jelly space (just above the rolled rim)
const DOOR_R = 45.6;             // the doorway ring stands just outside the bell wall
// round 12 (Steve: "reduce tunnel sizes by 20 percent"): the whole cross-section is scaled by TS, the tube, its
// floor, the door holes, iris frames and petals, and the jetties. Round 7-11: TR 2.3, CY 1.55, walk 1.2 m either side.
export const TS = 0.8;
const TR = 2.3 * TS, CY = 1.55 * TS; // tube radius; tube centre above the floor
const HW = Math.sqrt(TR * TR - CY * CY) - 0.05 * TS; // half-width of the flat membrane floor (1.31 m)
export const WALK = HW - 0.45 * TS; // how far from the middle you can walk (0.95 m either side; the eye clears the wall by ~0.85 m)
const JETTY_HW = 1.35 * TS, JETTY_WALK = 1.05 * TS;
const OPEN_DIST = 7;             // metres: the iris opens when you're this close
const W_SIDE = 0.42, W_BOB = 0.31; // sway speeds (rad/s): a sideways swing every ~15 s, a bob every ~20 s
// round 11: the share of the ends' bob taken out at the middle of the span (the middle already sways; together they
// stay under ~0.2 m/s^2 for a walker, see shots/round11/motion-table.txt)
export const END_MID = 0.5;

/* ------------------------------------------------------------------ sway shader (shared by every part) */
// aTun = (u: 0..1 along the tube between the doorways, hh: 0 at the floor .. 1 at the top)
// U = { uTunSide (vec3, the tunnel's sideways direction), uTunAmp (vec4: side metres, bob metres, side waves, bob waves),
//       uTunEnds (vec2, round 11: how far each end's jellyfish has bobbed: the whole tube follows, blended smoothly
//       along its length, so each end, its jetty and its iris frame stay pinned to their doorway) }
const SWAY_GLSL = /* glsl */`
  { float u = clamp(aTun.x, 0.0, 1.0), env = sin(3.14159 * u), hh = aTun.y;
    transformed.y += mix(uTunEnds.x, uTunEnds.y, u * u * (3.0 - 2.0 * u)) * (1.0 - ${END_MID.toFixed(3)} * env);
    transformed += uTunSide * env * (uTunAmp.x * sin(uTime * ${W_SIDE.toFixed(3)} + u * uTunAmp.z) + 0.1 * hh * sin(uTime * 0.9 + u * uTunAmp.z * 3.0));
    transformed.y += env * (uTunAmp.y * sin(uTime * ${W_BOB.toFixed(3)} + u * uTunAmp.w) + 0.05 * hh * sin(uTime * 0.8 - u * 60.0)); }`;
function swayPatch(sh, U, { declareTime = true, glow = null } = {}) {
  sh.uniforms.uTime = jellyTime; sh.uniforms.uTunSide = U.uTunSide; sh.uniforms.uTunAmp = U.uTunAmp; sh.uniforms.uTunEnds = U.uTunEnds;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec2 aTun; uniform vec3 uTunSide; uniform vec4 uTunAmp; uniform vec2 uTunEnds;' + (declareTime ? '\nuniform float uTime;' : '') + (glow ? '\nattribute float aGlow; varying float vGlow;' : ''))
    .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + SWAY_GLSL + (glow ? '\nvGlow = aGlow;' : ''));
  if (glow) {
    sh.uniforms.uGlowCol = { value: glow };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uGlowCol; varying float vGlow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uGlowCol * vGlow;\ndiffuseColor.rgb *= 1.0 - 0.7 * vGlow;');
  }
}
// a copy of a library material that sways with the tunnel (optionally with glowing beads via aGlow)
function swaying(src, name, U, glow = null) {
  const m = src.clone(); m.name = name;
  const base = src.onBeforeCompile, key = src.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => { base.call(src, sh, r); swayPatch(sh, U, { glow }); };
  m.customProgramCacheKey = () => key + '|tunnelSway' + (glow ? 'Glow' : '');
  return m;
}
// the membrane already declares uTime
function swayingMembrane(m, U) {
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => { base(sh, r); swayPatch(sh, U, { declareTime: false }); };
  m.customProgramCacheKey = () => 'membrane|tunnelSway';
  m.vertexColors = true;
  return m;
}
function setAttr(g, name, size, fn) {
  const p = g.attributes.position, a = new Float32Array(p.count * size), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const r = fn(v, i); if (size === 1) a[i] = r; else { a[i * 2] = r[0]; a[i * 2 + 1] = clamp(r[1], 0, 1); } }
  g.setAttribute(name, new THREE.BufferAttribute(a, size));
  return g;
}

/* ------------------------------------------------------------------ doorway geometry */
function doorway(jelly, th) {
  const pos = new THREE.Vector3(...jelly.cfg.position);
  const dir = new THREE.Vector3(Math.sin(th), 0, Math.cos(th));
  const atR = (r, y) => pos.clone().addScaledVector(dir, r).setY(pos.y + y);
  // each jellyfish's bell can have up to MAX_HOLES doorways cut through it (see membraneMaterial)
  const hole = jelly.holesUsed = (jelly.holesUsed ?? 0) + 1;
  return {
    jelly, th, dir, pos, holeIndex: hole - 1,
    door: atR(DOOR_R, DECK_Y),                           // floor point at the doorway (world)
    jettyStart: atR(JETTY_R0, floorAt(JETTY_R0) + 0.04), // where the jetty meets the jellyfish floor (world)
    atR,
    hole: new THREE.Vector3(dir.x * 45.38, DECK_Y + CY, dir.z * 45.38), // in the jellyfish's own space
  };
}

/**
 * @returns { group, surfaces: [f(x, z)], blocked(x, z, g), update(t, dt, camPos) -> bool,
 *            param(p) -> { s, d, y, inTube } (s: 0 at the first jetty's foot .. 1 at the second's),
 *            swayAt(u, t) -> { side, y }, rideAt(x, z, y, t) -> Vector3 | null, doors, length, a, b }
 */
export function buildTunnel(fromDoor, toDoor, { seed = 61, colorA, colorB, emissive, sag = null, bend = 0, swayX = 1.1, swayY = 0.85 } = {}) {
  const M = materials(), R = rng(seed);
  const A = doorway(fromDoor.jelly, fromDoor.th), B = doorway(toDoor.jelly, toDoor.th);
  const group = new THREE.Group(); group.name = 'tunnel';

  /* ---------------- the centre line: a long sagging, gently curving Catmull-Rom curve between the doorways */
  const span = A.door.distanceTo(B.door);
  const sagM = sag ?? (span * 0.03 + R() * 2);       // a long bridge sags more
  const flat = B.door.clone().sub(A.door).setY(0).normalize(), sideH = new THREE.Vector3(-flat.z, 0, flat.x);
  const ctrl = [A.door, A.door.clone().addScaledVector(A.dir, 6)];
  for (const f of [0.12, 0.3, 0.5, 0.7, 0.88]) {
    const p = A.door.clone().lerp(B.door, f);
    p.y -= sagM * Math.sin(Math.PI * f) ** 0.8;
    p.addScaledVector(sideH, bend * span * Math.sin(Math.PI * f));
    ctrl.push(p);
  }
  ctrl.push(B.door.clone().addScaledVector(B.dir, 6), B.door);
  const curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal');
  const L = curve.getLength();
  const jettyPts = (D) => { const out = [], n = 24; for (let i = 0; i <= n; i++) { const f = i / n, e = f * f * (3 - 2 * f); const p = D.jettyStart.clone().lerp(D.door, f); p.y = lerp(D.jettyStart.y, D.door.y, lerp(f, e, 0.5)); out.push(p); } return out; };
  const jA = jettyPts(A), jB = jettyPts(B).reverse();
  const tubePts = curve.getSpacedPoints(Math.ceil(L / 1.0));
  // one walking polyline for the whole route, with s from 0 (jetty A foot) to 1 (jetty B foot)
  const route = [...jA, ...tubePts.slice(1, -1), ...jB];
  const segLen = [0]; for (let i = 1; i < route.length; i++) segLen.push(segLen[i - 1] + route[i].distanceTo(route[i - 1]));
  const total = segLen[segLen.length - 1];
  const sA = segLen[jA.length - 1] / total, sB = segLen[jA.length + tubePts.length - 3] / total;
  const tubeU = (sRoute) => clamp((sRoute - sA) / (sB - sA), 0, 1);

  // sway: this tunnel's own uniforms (several tunnels share the shader program, not the values)
  const kSide = TAU * (0.9 + R() * 0.5), kBob = TAU * (0.6 + R() * 0.3);
  const U = { uTunSide: { value: sideH.clone() }, uTunAmp: { value: new THREE.Vector4(swayX, swayY, kSide, kBob) }, uTunEnds: { value: new THREE.Vector2(0, 0) } };
  const ends = U.uTunEnds.value;
  /** round 11: the CPU twin of the end blend: vertical offset of the route at s (jetties ride their jelly rigidly) */
  const smooth01 = (u) => u * u * (3 - 2 * u);
  const endOff = (sR) => { if (sR <= sA) return ends.x; if (sR >= sB) return ends.y; const u = tubeU(sR); return lerp(ends.x, ends.y, smooth01(u)) * (1 - END_MID * Math.sin(Math.PI * u)); };
  /** the CPU twin of SWAY_GLSL at floor level (hh = 0): sideways metres and vertical metres at tube u */
  const swayAt = (u, t) => { u = clamp(u, 0, 1); const env = Math.sin(Math.PI * u); return { side: swayX * env * Math.sin(t * W_SIDE + u * kSide), y: swayY * env * Math.sin(t * W_BOB + u * kBob) }; };

  const frameAt = (u) => {
    const p = curve.getPointAt(u), t = curve.getTangentAt(u);
    const side = new THREE.Vector3().crossVectors(t, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(side, t).normalize();
    return { p, t, side, up };
  };

  /* ---------------- the membrane tube, floor included (vertex colours blend jelly A's tint into jelly B's) */
  // cross-section: a circle whose bottom is flattened into the walkable floor (same skin, see-through)
  const HOOP = 4.5; // metres between hoops (round 7 budget pass: tube ~34 k triangles, guide 40 k)
  const ringN = 24, rows = Math.ceil(L / 2.25), mpos = [], mcol = [], mtun = [], midx = [], uvs = [];
  const cA = colorA || new THREE.Color(1, 0.86, 0.92), cB = colorB || new THREE.Color(0.45, 0.95, 0.92), c = new THREE.Color();
  const prof = []; // [x, y, hh] round the ring, y = 0 at the floor
  for (let i = 0; i <= ringN; i++) {
    const a = (i / ringN) * TAU, x = Math.cos(a) * TR, y = Math.sin(a) * TR + CY;
    if (y < 0) { const k = clamp(x / Math.sqrt(TR * TR - CY * CY), -1, 1); prof.push([k * HW * 1.02, -0.02 - 0.06 * (1 - k * k), 0]); } // a soft sag across the floor
    else prof.push([x, y, y / (TR + CY)]);
  }
  for (let j = 0; j <= rows; j++) {
    const u = j / rows, { p, side, up } = frameAt(u);
    const bulge = 1 + 0.035 * Math.sin((u * L / HOOP) * Math.PI) ** 2; // soft tissue between the hoops
    c.copy(cA).lerp(cB, smoothstep(0.15, 0.85, u));
    for (let i = 0; i <= ringN; i++) {
      const [x, y, hh] = prof[i], b = hh > 0 ? bulge : 1;
      const q = p.clone().addScaledVector(side, x * b).addScaledVector(up, hh > 0 ? CY + (y - CY) * b : y);
      mpos.push(q.x, q.y, q.z); mcol.push(c.r, c.g, c.b); mtun.push(u, hh); uvs.push(i / ringN, j / rows);
    }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < ringN; i++) { const a = j * (ringN + 1) + i, b = a + ringN + 1; midx.push(a, b, a + 1, b, b + 1, a + 1); }
  const mg = new THREE.BufferGeometry();
  mg.setAttribute('position', new THREE.Float32BufferAttribute(mpos, 3));
  mg.setAttribute('color', new THREE.Float32BufferAttribute(mcol, 3));
  mg.setAttribute('aTun', new THREE.Float32BufferAttribute(mtun, 2));
  mg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  mg.setIndex(midx); mg.computeVertexNormals();
  // round 9: a far version of the skin (every other ring point and row, a quarter of the triangles) for when you're
  // in neither of this tunnel's jellyfish; (round 10) the tendrils underneath are hidden then too (sub-pixel at 400 m+)
  const coarse = (sj, si) => { const o = []; for (let j = 0; j < rows; j += sj) for (let i = 0; i < ringN; i += si) { const j2 = Math.min(rows, j + sj), a = j * (ringN + 1) + i, b = j2 * (ringN + 1) + i; o.push(a, b, a + si, b, b + si, a + si); } return new THREE.Uint32BufferAttribute(o, 1); };
  // round 12: and a "distant" version (more than DISTANT m from the camera: every 3rd ring point, every 4th row, the
  // outer skin only, a little more opaque to make up for the missing inner one)
  const idxNear = mg.index, idxFar = coarse(2, 2), idxDistant = coarse(4, 3);
  let lodNow = 0;
  const em = emissive || new THREE.Color(0.14, 0.14, 0.18);
  const mk = (side, op) => swayingMembrane(membraneMaterial({ color: new THREE.Color(1, 1, 1), emissive: em, opacity: op, fres: 0.9, side, breath: 0, repeat: [7, Math.round(L / 2.1)], net: true, glow: 0.6, vein: 3.5, height: 12 }), U);
  const memIn = new THREE.Mesh(mg, mk(THREE.BackSide, 0.11)); memIn.renderOrder = 1; memIn.name = 'tunnelInside';
  const OUT_OP = 0.16, memOut = new THREE.Mesh(mg, mk(THREE.FrontSide, OUT_OP)); memOut.renderOrder = 5; memOut.name = 'tunnelOutside';
  for (const m of [memIn, memOut]) m.frustumCulled = false; // it sways beyond its bounds
  group.add(memIn, memOut);

  /* ---------------- the shell: hoops, glowing edge beads, both jetties, both iris frames (one mesh) */
  // round 10: pieces marked nearOnly (every other middle hoop, the floor beads, the jetties) are merged last, so the far
  // version of the shell is just a shorter draw range. Round 12: three tiers in that order: [0] always (the end hoops,
  // the iris frames, every 4th hoop), [1] far and near (the other even hoops), [2] near only
  const tiers = [[], [], []]; // geometries with position/normal/uv + aTun + aGlow
  const put = (g, uFn, hFn, glow = 0, nearOnly = false) => { setAttr(g, 'aTun', 2, (v, i) => [uFn(v, i), hFn(v, i)]); setAttr(g, 'aGlow', 1, () => glow); tiers[nearOnly === true ? 2 : nearOnly || 0].push(g); };
  const nHoop = Math.round(L / HOOP);
  for (let k = 0; k <= nHoop; k++) {
    const u = k / nHoop, { p, side, up } = frameAt(u), pts = [];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU, y = Math.sin(a) * (TR + 0.06 * TS) + CY;
      // the hoop hugs the flattened floor underneath (a rib under the skin, not a step to trip on)
      const yy = y < 0 ? -0.1 : y, x = y < 0 ? clamp(Math.cos(a) * (TR + 0.06 * TS), -HW - 0.05, HW + 0.05) : Math.cos(a) * (TR + 0.06 * TS);
      pts.push(p.clone().addScaledVector(side, x).addScaledVector(up, yy));
    }
    const end = k === 0 || k === nHoop;
    put(tube(pts, (end ? 0.2 : 0.05 + 0.02 * (k % 2)) * TS, end ? 36 : 18, end ? 6 : 3, true), () => u, (v) => (v.clone().sub(p).dot(up)) / (TR + CY), 0, end || k % 4 === 0 ? 0 : k % 2 === 0 ? 1 : 2);
  }
  // soft glowing beads along both floor edges (where you walk)
  const beadG = new THREE.OctahedronGeometry(0.075, 0); beadG.scale(1, 0.7, 1);
  const nBead = Math.round(L / 3.0);
  for (const sd of [-1, 1]) for (let k = 1; k < nBead; k++) {
    const u = k / nBead, { p, side, up } = frameAt(u), q = p.clone().addScaledVector(side, sd * (HW - 0.1)).addScaledVector(up, 0.03);
    const g = beadG.clone(); g.translate(q.x, q.y, q.z); put(g, () => u, () => 0, 1, true);
  }
  // jetties inside the bells: shell ramps (nacre, like the hoops) from the floor up to the doorway
  for (const J of [jA, jB]) {
    const D = J === jA ? A : B;
    const floorUnder = (q) => floorAt(Math.hypot(q.x - D.pos.x, q.z - D.pos.z)) + D.pos.y - 0.3;
    const fr = (i) => { const p = J[i], q = J[Math.min(J.length - 1, i + 1)].clone().sub(J[Math.max(0, i - 1)]).setY(0).normalize(); return { p, side: new THREE.Vector3(-q.z, 0, q.x) }; };
    const n = J.length - 1, uEnd = J === jA ? 0 : 1;
    const grid = (nu, nv, f, flip) => { const g = new THREE.BufferGeometry(), pos = [], uv = [], idx = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = f(i / nu, j / nv); pos.push(q.x, q.y, q.z); uv.push(i / nu * 2, j / nv * n / 4); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; if (flip) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, b, a + 1, b, b + 1, a + 1); } g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    // the deck: slightly domed across, like the top of a shell
    put(grid(6, n, (a, v) => { const { p, side } = fr(Math.round(v * n)); const x = (a - 0.5) * 2; return p.clone().addScaledVector(side, x * JETTY_HW).add(new THREE.Vector3(0, 0.03 + 0.05 * (1 - x * x), 0)); }, true), () => uEnd, () => 0, 0, true);
    for (const sd of [-1, 1]) {
      put(grid(1, n, (a, v) => { const { p, side } = fr(Math.round(v * n)); const q = p.clone().addScaledVector(side, sd * JETTY_HW * 1.02); if (a > 0.5) q.y = floorUnder(q); return q; }, sd > 0), () => uEnd, () => 0, 0, true);
      const edge = []; for (let i = 0; i <= n; i++) { const { p, side } = fr(i); edge.push(p.clone().addScaledVector(side, sd * JETTY_HW).add(new THREE.Vector3(0, 0.03, 0))); }
      put(tube(edge, 0.09, n * 2, 6), () => uEnd, () => 0, 0, true);
      for (let i = 2; i < n; i += 3) { const { p, side } = fr(i), q = p.clone().addScaledVector(side, sd * (JETTY_HW - 0.15)).add(new THREE.Vector3(0, 0.09, 0)); const g = beadG.clone(); g.translate(q.x, q.y, q.z); put(g, () => uEnd, () => 0, 1, true); }
    }
  }

  /* ---------------- iris doors at both doorways: frames go into the shell mesh, petals are one instanced mesh */
  const nP = 9;
  const petal = new THREE.BufferGeometry(), pp = [], pi = [];
  const RP = TR + 0.25 * TS, half = RP * Math.sin((TAU / nP) * 0.68), nu = 6, nv = 8;
  for (let v = 0; v <= nv; v++) for (let uu = 0; uu <= nu; uu++) {
    const fv = v / nv, x = (uu / nu - 0.5) * 2 * half * Math.pow(1 - fv, 0.75) + 0.02 * Math.sin(uu * 2.0);
    pp.push(x, -RP * (1 - fv), (Math.sin(fv * Math.PI) * 0.3 + Math.cos((uu / nu - 0.5) * Math.PI) * 0.06) * TS);
  }
  for (let v = 0; v < nv; v++) for (let uu = 0; uu < nu; uu++) { const a = v * (nu + 1) + uu, b = a + nu + 1; pi.push(a, b, a + 1, b, b + 1, a + 1); }
  petal.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); petal.setIndex(pi); petal.computeVertexNormals();
  const petalMat = M.plate.clone(); petalMat.vertexColors = false; petalMat.color = new THREE.Color(0.55, 0.38, 0.5); petalMat.side = THREE.DoubleSide; petalMat.name = 'irisPetal';
  const petals = new THREE.InstancedMesh(petal, petalMat, nP * 2); petals.name = 'irisPetals'; petals.frustumCulled = false;
  group.add(petals);
  const doors = [A, B].map((D, i) => {
    const f = frameAt(i === 0 ? 0 : 1), ctr = D.door.clone().addScaledVector(f.up, CY), out = D.dir.clone(), uEnd = i;
    const RF = TR + 0.32 * TS, ringPts = []; for (let k = 0; k < 40; k++) { const a = (k / 40) * TAU; ringPts.push(ctr.clone().addScaledVector(f.side, Math.cos(a) * RF).addScaledVector(f.up, Math.sin(a) * RF)); }
    put(tube(ringPts, 0.3 * TS, 56, 8, true), () => uEnd, () => 0);
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * TAU, p = ctr.clone().addScaledVector(f.side, Math.cos(a) * (TR + 0.55 * TS)).addScaledVector(f.up, Math.sin(a) * (TR + 0.55 * TS));
      const dirO = p.clone().sub(ctr).normalize().addScaledVector(out, 0.5).normalize();
      put(tube([p, p.clone().addScaledVector(dirO, 0.35 * TS), p.clone().addScaledVector(dirO, 0.7 * TS)], 0.08 * TS, 6, 5, false, (q) => Math.max(0.05, 1 - q)), () => uEnd, () => 0);
    }
    const basis = new THREE.Matrix4().makeBasis(f.side, f.up, out).setPosition(ctr);
    const off = () => (i === 0 ? ends.x : ends.y); // round 11: this end's jelly has bobbed this far
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3(), axis = new THREE.Vector3(0, 0, 1);
    const place = (open) => {
      for (let k = 0; k < nP; k++) {
        const a = (k / nP) * TAU, s = 1 - 0.9 * open; // root on the rim; open = shrink toward the root and twist a little
        q.setFromAxisAngle(axis, a + open * 0.5);
        const root = new THREE.Vector3(0, -RP, 0).applyQuaternion(q);
        sc.set(1 - 0.4 * open, s, 1);
        m4.compose(pos.set(0, 0, 0), q, sc);
        const scaledRoot = new THREE.Vector3(0, -RP * s, 0).applyQuaternion(q);
        m4.setPosition(root.sub(scaledRoot).add(pos.set(0, 0, (k % 3) * 0.03)));
        petals.setMatrixAt(i * nP + k, basis.clone().multiply(m4));
      }
      petals.instanceMatrix.needsUpdate = true;
      placedOff = off();
    };
    let placedOff = 0;
    basis.setPosition(ctr.x, ctr.y, ctr.z);
    place(0);
    D.jelly.jelly.setHole(D.holeIndex, D.hole, TR + 0.45 * TS); // cut the doorway through the bell
    const dr = { D, ctr, open: 0, target: 0, s: i === 0 ? sA : sB, off,
      place(o) { basis.setPosition(ctr.x, ctr.y + off(), ctr.z); place(o); },
      get stale() { return Math.abs(off() - placedOff) > 0.002; } };
    return dr;
  });

  // merge the shell into one mesh
  const keep = [...tiers[0], ...tiers[1], ...tiers[2]].map((g) => {
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'aTun', 'aGlow'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
    return g.index ? g.toNonIndexed() : g;
  });
  const glowCol = new THREE.Color(0.25, 0.95, 0.85).multiplyScalar(GLOW.lamp * 0.85); // = glowTeal (round 5 levels)
  const shellMesh = new THREE.Mesh(mergeGeometries(keep, false), swaying(M.nacre, 'tunnelShell', U, glowCol));
  shellMesh.name = 'tunnelShell'; shellMesh.receiveShadow = true; shellMesh.frustumCulled = false;
  const vCount = (n) => keep.slice(0, n).reduce((a, g) => a + g.attributes.position.count, 0);
  const distantCount = vCount(tiers[0].length), farCount = vCount(tiers[0].length + tiers[1].length);
  group.add(shellMesh);

  /* ---------------- tendrils hanging underneath (they ride the tube's sway too) */
  const anchors = [], anchorU = [];
  for (let u = 0.03; u < 0.97; u += 3.2 / L) {
    const uu = u + (R() - 0.5) * 1.2 / L, { p, side, up } = frameAt(uu), x = (R() - 0.5) * 1.6 * HW;
    anchors.push(p.clone().addScaledVector(side, x).addScaledVector(up, -0.1)); anchorU.push(uu);
  }
  const tend = makeTendrilsAt(anchors, { lenMin: 1.5, lenMax: 8, radius: 0.05, color: cA.clone().lerp(cB, 0.5).multiplyScalar(0.9), alpha: 0.32, seed: seed + 3, segs: 10 });
  { // per-vertex anchor u (each tendril has (segs + 1) * 4 vertices), and the sway added to the tentacle shader
    const per = (10 + 1) * 4, n = tend.geometry.attributes.position.count, a = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { a[i * 2] = anchorU[Math.floor(i / per)]; a[i * 2 + 1] = 0; }
    tend.geometry.setAttribute('aTun', new THREE.BufferAttribute(a, 2));
    const mt = tend.material;
    mt.uniforms.uTunSide = U.uTunSide; mt.uniforms.uTunAmp = U.uTunAmp; mt.uniforms.uTunEnds = U.uTunEnds;
    mt.vertexShader = mt.vertexShader.replace('uniform float uTime;', 'uniform float uTime; attribute vec2 aTun; uniform vec3 uTunSide; uniform vec4 uTunAmp; uniform vec2 uTunEnds;')
      .replace('vec3 p = position;', 'vec3 transformed = position;\n' + SWAY_GLSL + '\nvec3 p = transformed;');
  }
  group.add(tend);

  /* ---------------- walking (rest positions; the camera adds swayAt() on top, see rideAt) */
  const samples = route.map((p, i) => ({ x: p.x, y: p.y, z: p.z, s: segLen[i] / total, i }));
  const nearest = (x, z) => {
    let best = 1e18, bi = 0;
    for (let i = 0; i < samples.length; i += 4) { const s = samples[i], d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < best) { best = d; bi = i; } }
    for (let i = Math.max(0, bi - 4); i <= Math.min(samples.length - 1, bi + 4); i++) { const s = samples[i], d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < best) { best = d; bi = i; } }
    const bs = samples[bi]; let out = { s: bs.s, y: bs.y, d: Math.sqrt(best) };
    for (const j of [bi - 1, bi]) {
      if (j < 0 || j + 1 >= samples.length) continue;
      const a = samples[j], b = samples[j + 1], ex = b.x - a.x, ez = b.z - a.z, l2 = ex * ex + ez * ez;
      const t = clamp(((x - a.x) * ex + (z - a.z) * ez) / Math.max(l2, 1e-9), 0, 1);
      const px = a.x + ex * t, pz = a.z + ez * t, d = Math.hypot(x - px, z - pz);
      if (d < out.d) out = { s: lerp(a.s, b.s, t), y: lerp(a.y, b.y, t), d };
    }
    return out;
  };
  // quick reject: a box round the whole route
  const bb = new THREE.Box3().setFromPoints(route).expandByScalar(3);
  const surface = (x, z) => {
    if (x < bb.min.x || x > bb.max.x || z < bb.min.z || z > bb.max.z) return null;
    const n = nearest(x, z);
    const w = n.s > sA && n.s < sB ? WALK : JETTY_WALK;
    if (n.d > w || n.s <= 0.0005 || n.s >= 0.9995) return null;
    return n.y + endOff(n.s);
  };
  const blocked = (x, z, g) => {
    for (const dr of doors) {
      if (dr.open > 0.75) continue;
      if (Math.hypot(x - dr.ctr.x, z - dr.ctr.z) < 1.0 + TR && Math.abs(g - dr.D.door.y - dr.off()) < 1.5) {
        const n = nearest(x, z); if (Math.abs(n.s - dr.s) * total < 0.55) return true;
      }
    }
    return false;
  };
  const _ride = new THREE.Vector3();

  /* ---------------- round 12: culling. The meshes sway beyond their bounds (frustumCulled is off), and one sphere round
  // a 300 m tube is nearly always in view, so the whole tunnel is tested against the view as a string of spheres along
  // its route, each big enough for the tube, the iris frames, the sway, the bob and the tendrils hanging under it.
  // None in view: the tunnel isn't drawn. */
  const SPAN = 24, spheres = [];
  for (let k = 0; k * SPAN < total; k++) {
    const pts = []; for (let i = 0; i < route.length; i++) if (segLen[i] >= k * SPAN - 1 && segLen[i] <= (k + 1) * SPAN + 1) pts.push(route[i]);
    if (!pts.length) continue;
    const sph = new THREE.Sphere().setFromPoints(pts);
    sph.center.y -= 3; sph.radius += TR + CY + Math.max(swayX, swayY) + 1.5 + 5; // tube + sway + bob, and the tendrils (up to 8 m down)
    spheres.push(sph);
  }
  const _sp = new THREE.Sphere();
  const nearestDist = (p) => { let best = 1e9; for (const sph of spheres) best = Math.min(best, sph.center.distanceTo(p) - sph.radius); return Math.max(0, best); };

  return {
    group, surfaces: [surface], blocked, doors, length: total, tubeLength: L, a: A, b: B, swayAt,
    /** the walking route's floor point at s (0 = jelly A's jetty foot .. 1 = jelly B's), at rest */
    routeAt(sR) { const d = clamp(sR, 0, 1) * total; let i = 1; while (i < segLen.length - 1 && segLen[i] < d) i++; const f = (d - segLen[i - 1]) / Math.max(1e-6, segLen[i] - segLen[i - 1]); return route[i - 1].clone().lerp(route[i], clamp(f, 0, 1)); },
    /** a point on the floor of the tube (u: 0 at jelly A's doorway .. 1 at jelly B's) and its frame, at rest */
    at(u) { return frameAt(clamp(u, 0, 1)); },
    param(p) { if (p.x < bb.min.x - 20 || p.x > bb.max.x + 20 || p.z < bb.min.z - 20 || p.z > bb.max.z + 20) return { s: -1, d: 1e9, y: 0, inTube: false, u: 0 }; const n = nearest(p.x, p.z); return { s: n.s, d: n.d, y: n.y, inTube: n.s > sA && n.s < sB, u: tubeU(n.s) }; },
    /** how far the floor under (x, z) has swayed from rest at time t (null if (x, z, footY) isn't in this tube) */
    rideAt(x, z, footY, t) {
      if (x < bb.min.x || x > bb.max.x || z < bb.min.z || z > bb.max.z) return null;
      const n = nearest(x, z);
      if (n.d > HW + 0.3 || n.s <= sA || n.s >= sB || Math.abs(footY - n.y - endOff(n.s)) > 2) return null;
      const w = swayAt(tubeU(n.s), t);
      return _ride.copy(sideH).multiplyScalar(w.side).setY(w.y);
    },
    /** round 9: far = you're in neither end jellyfish (swaps the skin to its coarse index).
     *  Round 12: level 0 near, 1 far, 2 distant (far, and the camera more than DISTANT m from every part of it) */
    setLod(level) {
      if (level === lodNow) return; lodNow = level;
      mg.setIndex([idxNear, idxFar, idxDistant][level]); tend.visible = level === 0;
      shellMesh.geometry.setDrawRange(0, [Infinity, farCount, distantCount][level]);
      memIn.visible = level < 2; memOut.material.opacity = level < 2 ? OUT_OP : OUT_OP * 1.5;
    },
    setFar(far) { this.setLod(far ? 1 : 0); },
    get lod() { return lodNow; },
    /** round 12: how far the camera is from the nearest part of this tunnel (m, 0 inside it) */
    distanceTo: nearestDist,
    /** round 12: hide the whole tunnel when none of its spheres is in view (frustum = THREE.Frustum of this frame) */
    cull(frustum) {
      let vis = false;
      for (const sph of spheres) { _sp.copy(sph); _sp.center.y += (ends.x + ends.y) / 2; if (frustum.intersectsSphere(_sp)) { vis = true; break; } }
      group.visible = vis;
      return vis;
    },
    spheres,
    /** round 14 (residents): where the tube starts and ends on the route (s), so a walker knows when it's on a jetty */
    tubeStart: sA, tubeEnd: sB,
    /** round 14 (residents): the live floor point at route position sR, `lane` metres to the side of the middle, at
     *  time t: rest route + this end's bob (endOff) + the tube's sway (swayAt), exactly what the walking camera rides */
    floorPoint(sR, lane, t, out = new THREE.Vector3()) {
      sR = clamp(sR, 0, 1);
      const d = sR * total; let i = 1; while (i < segLen.length - 1 && segLen[i] < d) i++;
      const a = route[i - 1], b = route[i], f = clamp((d - segLen[i - 1]) / Math.max(1e-6, segLen[i] - segLen[i - 1]), 0, 1);
      let dx = b.x - a.x, dz = b.z - a.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      out.set(a.x + (b.x - a.x) * f - dz * lane, a.y + (b.y - a.y) * f + endOff(sR), a.z + (b.z - a.z) * f + dx * lane);
      if (sR > sA && sR < sB) { const w = swayAt(tubeU(sR), t); out.addScaledVector(sideH, w.side); out.y += w.y; }
      return out;
    },
    /** round 11: how far each end's jellyfish has bobbed (metres); the tube, jetties, frames and petals follow */
    setEnds(a, b) { ends.set(a, b); },
    get ends() { return ends; },
    update(t, dt, cam) {
      let moving = false;
      for (const dr of doors) {
        const dy = cam.y - dr.ctr.y - dr.off();
        // round 14: a resident about to walk through asks for the door too (dr.want, set each frame before this)
        dr.target = Math.hypot(cam.x - dr.ctr.x, dy, cam.z - dr.ctr.z) < OPEN_DIST || dr.want ? 1 : 0;
        dr.want = false;
        if (dr.stale && Math.abs(dr.target - dr.open) <= 1e-3) dr.place(dr.open); // follow the bob
        if (Math.abs(dr.target - dr.open) > 1e-3) {
          dr.open += (dr.target - dr.open) * (1 - Math.exp(-dt * 3.5));
          if (Math.abs(dr.target - dr.open) < 1e-3) dr.open = dr.target;
          dr.place(dr.open); moving = true;
        }
      }
      return moving;
    },
  };
}
