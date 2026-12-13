// The Playground Bell's play park (jelly 4, round 8), laid out round the middle of the plaza:
//
//   The Great Play Frame: a tall ribcage of chitin ribs over a soft nacre pad. Inside it a wide spiral of
//     rope-net decking with rungs climbs two and a half turns round a net tube to a high look-out, past
//     solid shell landings. All of it is walkable (one walking surface per turn of the spiral).
//   Two slide tubes: see-through membrane tubes (the jellyfish skin shader) from two landings down to the
//     plaza. The slide bed inside is walkable, so you can walk (or run) down them, or back up.
//   Swing pods: three shell cups on tendrils under a wishbone frame, swinging in the vertex shader.
//   A shell carousel: a disc of scallop seats under a plated canopy, turning in the vertex shader.
//   A bouncy membrane field: soft cushion pads that wobble in the vertex shader (walkable, flat for walking).
//   Benches round the plaza.
//
// Everything static is merged into one mesh per shared material; everything that moves is ONE mesh with
// one shared material whose vertex shader does the swinging, spinning and wobbling (no CPU animation, no
// shadow casting, so the static shadow map never needs redrawing).
import * as THREE from 'three';
import { materials, planarUV } from './materials/library.js';
import { plateColor } from './materials/chitin.js';
import { floorAt, membraneMaterial, jellyTime } from './jellyfish.js';
import { rng, merge, tube, gridGeometry, lerp, clamp, smoothstep } from './util.js';
import { caster } from './optimize.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const pol = (th, r, y = 0) => new THREE.Vector3(Math.sin(th) * r, y, Math.cos(th) * r);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/* ------------------------------------------------------------------ the frame's numbers */
export const FRAME = {
  rIn: 2.15, rOut: 4.45, rLand: 5.35,  // the spiral deck runs between rIn and rOut; landings bulge to rLand
  turns: 2.5, top: 6.75,               // 2.5 turns up to the look-out at 6.75 m above the pad
  landings: [0.5, 1.0, 1.5, 2.0], lh: 0.06, uTop: 2.2, // flat landings (in turns), look-out flat from uTop
  rib0: 7.25, crown: 12.2, nRibs: 12,
  pad: 7.65,
};
const F = FRAME;
const RISING = F.uTop - F.landings.length * 2 * F.lh;
/** height above the pad at spiral position u (turns from the entrance) */
export function frameLift(u) {
  let m = Math.min(u, F.uTop);
  for (const L of F.landings) m -= clamp(Math.min(u, F.uTop) - (L - F.lh), 0, 2 * F.lh);
  return F.top * clamp(m / RISING, 0, 1);
}
const landAt = (u) => { let b = 0; for (const L of F.landings) b = Math.max(b, 1 - smoothstep(F.lh, F.lh + 0.035, Math.abs(u - L))); return b; };
const rOutAt = (u) => lerp(F.rOut, F.rLand, landAt(u));

/* ------------------------------------------------------------------ shared materials (made once) */
/** the vertex motion every moving part shares (round 9: also the Bazaar's awnings, goods and lantern strings):
 *  rotate about a pivot aPiv round axis aAx by aSw.x * sin(t * aSw.y + aSw.z) + aSw.w * t, plus wobble aWob */
export function motionPatch(sh) {
  sh.uniforms.uTime = jellyTime;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>
      uniform float uTime; attribute vec3 aPiv; attribute vec3 aAx; attribute vec4 aSw; attribute vec4 aWob;
      vec3 playRot(vec3 v, vec3 k, float a) { float c = cos(a), s = sin(a); return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c); }`)
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      float pAng = aSw.x * sin(uTime * aSw.y + aSw.z) + aSw.w * uTime;
      objectNormal = playRot(objectNormal, aAx, pAng);`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      transformed = aPiv + playRot(transformed - aPiv, aAx, pAng);
      if (aWob.z > 0.0) { float dd = distance(transformed.xz, aWob.xy) / aWob.z; transformed.y += 0.055 * sin(uTime * 2.4 + aWob.w) * max(0.0, 1.0 - dd * dd); }`);
}
let PM = null;
export function playMaterials() {
  if (PM) return PM;
  // everything that moves: swinging (aPiv/aAx/aSw), spinning (aSw.w) and wobbling (aWob)
  const shell = new THREE.MeshPhysicalMaterial({ name: 'playShell', vertexColors: true, roughness: 0.28, metalness: 0.15, clearcoat: 0.8, clearcoatRoughness: 0.15,
    iridescence: 0.7, iridescenceIOR: 1.45, iridescenceThicknessRange: [240, 680], sheen: 0.3, sheenColor: new THREE.Color(0.5, 0.8, 0.7), envMapIntensity: 0.9 });
  shell.onBeforeCompile = (sh) => motionPatch(sh);
  shell.customProgramCacheKey = () => 'playShell';
  // rope nets: a canvas of knotted diamond mesh, cut out with alpha test (one draw call for every net)
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const g = cv.getContext('2d'); g.clearRect(0, 0, 128, 128);
  g.strokeStyle = '#fff'; g.lineWidth = 7; g.lineCap = 'round';
  for (const [x0, y0, x1, y1] of [[0, 0, 128, 128], [128, 0, 0, 128], [-128, 0, 128, 256], [0, -128, 256, 128]]) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
  g.fillStyle = '#fff'; for (const [x, y] of [[0, 0], [128, 0], [0, 128], [128, 128], [64, 64]]) { g.beginPath(); g.arc(x, y, 7, 0, TAU); g.fill(); }
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4;
  const net = new THREE.MeshStandardMaterial({ name: 'playNet', color: new THREE.Color(0.55, 0.78, 0.62), roughness: 0.75, alphaMap: tex, alphaTest: 0.5, side: THREE.DoubleSide,
    emissive: new THREE.Color(0.05, 0.12, 0.08) });
  // the slide tubes: the jellyfish membrane, mint-tinted
  const slide = membraneMaterial({ color: new THREE.Color(0.75, 1.0, 0.86), emissive: new THREE.Color(0.06, 0.2, 0.14), opacity: 0.12, fres: 0.8, side: THREE.DoubleSide, breath: 0, repeat: [4, 16], net: true, glow: 0.35, vein: 3, height: 8 });
  slide.depthWrite = false;
  return PM = { shell, net, slide };
}

/* ------------------------------------------------------------------ moving-part attributes */
const ZERO3 = [0, 0, 0];
/** tag a geometry's vertices with how they move */
export function motion(g, { piv = ZERO3, ax = ZERO3, sw = [0, 0, 0, 0], wob = [0, 0, 0, 0], color = null } = {}) {
  g = g.index ? g.toNonIndexed() : g;
  const n = g.attributes.position.count;
  const fill = (k, v) => { const a = new Float32Array(n * v.length); for (let i = 0; i < n; i++) a.set(v, i * v.length); g.setAttribute(k, new THREE.BufferAttribute(a, v.length)); };
  fill('aPiv', piv); fill('aAx', ax); fill('aSw', sw); fill('aWob', wob);
  if (color) fill('color', [color.r, color.g, color.b]);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  return g;
}

/**
 * Build the play park (jelly space, centred on the jellyfish).
 * @param o.entry  angle of the frame's entrance (faces the arrival door)
 * @returns generator yielding between pieces; returns { group, surfaces: [f(x, z)], blocked(x, z, g), standIn: { rib, body } }
 */
export function* buildPlaygroundSteps({ entry = 0, seed = 404 } = {}) {
  const M = materials(), P = playMaterials(), R = rng(seed);
  const group = new THREE.Group(); group.name = 'playground';
  const L = { rib: [], ribDark: [], body: [], nacre: [], net: [], glowTeal: [], paving: [] };
  const moving = [];
  const blockers = []; // { x, z, r, y }
  const surfaces = [];
  const Y0 = floorAt(0) + 0.32; // top of the soft pad under the frame
  const a0 = entry;
  const aAt = (u) => a0 + u * TAU;

  /* ================================================================ the soft pad */
  { const prof = [[0, Y0], [F.pad - 0.35, Y0], [F.pad - 0.12, Y0 - 0.06], [F.pad, Y0 - 0.2], [F.pad + 0.04, floorAt(F.pad) - 0.02]].map(([r, y]) => new THREE.Vector2(r, y));
    const g = new THREE.LatheGeometry(prof, 72); L.nacre.push(g);
    for (let i = 0; i < 48; i++) { const q = pol((i / 48) * TAU, F.pad - 0.55, Y0 + 0.01); const b = new THREE.SphereGeometry(0.07, 8, 5); b.scale(1, 0.5, 1); b.translate(q.x, q.y, q.z); L.glowTeal.push(b); }
    surfaces.push((x, z) => (x * x + z * z < (F.pad - 0.15) ** 2 ? Y0 : null)); }
  yield;

  /* ================================================================ the ribcage */
  const ribAt = (i, y) => { const b = a0 + ((i + 0.5) / F.nRibs) * TAU + 0.22 * (y / F.crown); return pol(b, F.rib0 * Math.sqrt(Math.max(0, 1 - (y / F.crown) ** 2)), Y0 + y); };
  for (let i = 0; i < F.nRibs; i++) {
    const pts = []; for (let k = 0; k <= 16; k++) pts.push(ribAt(i, (k / 16) * F.crown * 0.985));
    L.rib.push(tube(pts, 0.2, 64, 8, false, (t) => 1.15 - 0.55 * t));
    // a rolled foot and little horn knuckles up the rib
    const f = ribAt(i, 0); const foot = new THREE.SphereGeometry(0.42, 12, 8, 0, TAU, 0, Math.PI / 2); foot.translate(f.x, Y0 - 0.02, f.z); L.body.push(foot);
    blockers.push({ x: f.x, z: f.z, r: 0.5, y: Y0 });
    for (const y of [3.2, 6.0, 8.6]) { const p = ribAt(i, y), o = p.clone().setY(0).normalize(); L.ribDark.push(tube([p, p.clone().addScaledVector(o, 0.32).setY(p.y + 0.12), p.clone().addScaledVector(o, 0.5).setY(p.y + 0.34)], 0.05, 6, 5, false, (t) => Math.max(0.1, 1 - t))); }
  }
  // hoops binding the ribs, and the crown: a nacre cap with a tall horn
  for (const y of [4.6, 8.9]) { const pts = []; for (let k = 0; k <= 96; k++) { const fi = (k / 96) * F.nRibs; const i0 = Math.floor(fi) % F.nRibs, i1 = (i0 + 1) % F.nRibs, f = fi - Math.floor(fi); pts.push(ribAt(i0, y).lerp(ribAt(i1, y), f).multiply(new THREE.Vector3(1.012, 1, 1.012))); } L.rib.push(tube(pts, 0.09, 192, 6, true)); }
  { const cap = new THREE.SphereGeometry(1.1, 24, 12, 0, TAU, 0, Math.PI / 2); cap.scale(1, 0.55, 1); cap.translate(0, Y0 + F.crown - 0.25, 0); L.nacre.push(cap);
    L.ribDark.push(tube([new THREE.Vector3(0, Y0 + F.crown + 0.2, 0), new THREE.Vector3(0.15, Y0 + F.crown + 1.2, 0.05), new THREE.Vector3(0.45, Y0 + F.crown + 2.0, 0.1)], 0.16, 12, 8, false, (t) => Math.max(0.05, 1 - t))); }
  // the mast up the middle, inside the net tube
  { const pts = []; for (let k = 0; k <= 14; k++) { const y = (k / 14) * (F.crown - 0.2); pts.push(new THREE.Vector3(Math.sin(k * 0.9) * 0.12, Y0 + y, Math.cos(k * 0.7) * 0.12)); } L.body.push(tube(pts, 0.42, 42, 10, false, (t) => 1.25 - 0.5 * t)); }
  yield;

  /* ================================================================ the climbing spiral */
  const U = F.turns;
  // the deck under the rungs: a rope net sheet (landings and the look-out are solid shell instead)
  const landSpan = (u) => F.landings.some((Lu) => Math.abs(u - Lu) < F.lh + 0.012) || u > F.uTop - 0.012;
  {
    const N = 300;
    L.net.push(gridGeometry(N, 4, (a, v) => { const u = a * U; return pol(aAt(u), lerp(F.rIn, rOutAt(u), v), Y0 + frameLift(u) - 0.06); }, { uvScale: [U * TAU * 3.3 / 0.45, (F.rOut - F.rIn) / 0.45] }));
    // the outer net wall (open at the entrance and where the slides leave) and its rope rail with glow beads
    const gap = (u) => u < 0.05 || Math.abs(u - 1.0) < 0.045 || Math.abs(u - 1.5) < 0.045;
    let run = [];
    const flush = () => {
      if (run.length < 3) { run = []; return; }
      const r0 = run[0], r1 = run[run.length - 1], n = run.length - 1;
      L.net.push(gridGeometry(n, 2, (a, v) => { const u = lerp(r0, r1, a); return pol(aAt(u), rOutAt(u) - 0.05, Y0 + frameLift(u) + v * 1.0); }, { uvScale: [(r1 - r0) * TAU * 4.6 / 0.45, 2.2] }));
      const rail = run.map((u) => pol(aAt(u), rOutAt(u) - 0.05, Y0 + frameLift(u) + 1.02));
      L.ribDark.push(tube(rail, 0.055, n * 2, 5));
      const edge = run.map((u) => pol(aAt(u), rOutAt(u) - 0.02, Y0 + frameLift(u) - 0.04));
      L.rib.push(tube(edge, 0.08, n * 2, 6));
      for (let i = 0; i < run.length; i += 6) { const q = rail[i]; const b = new THREE.SphereGeometry(0.06, 8, 5); b.translate(q.x, q.y + 0.05, q.z); L.glowTeal.push(b); }
      run = [];
    };
    for (let i = 0; i <= 260; i++) { const u = (i / 260) * U; if (gap(u)) { flush(); continue; } run.push(u); }
    flush();
    // the inner edge: a rolled rib, and the net tube round the mast (it is the inner railing all the way up)
    L.rib.push(tube(Array.from({ length: 161 }, (_, i) => { const u = (i / 160) * U; return pol(aAt(u), F.rIn + 0.03, Y0 + frameLift(u) - 0.04); }), 0.08, 320, 6));
    L.net.push(gridGeometry(48, 8, (a, v) => pol(a * TAU, F.rIn - 0.04, Y0 + v * (F.top + 1.1)), { uvScale: [TAU * F.rIn / 0.45, (F.top + 1.1) / 0.45], closeU: true }));
    L.ribDark.push(tube(Array.from({ length: 161 }, (_, i) => { const u = (i / 160) * U; return pol(aAt(u), F.rIn + 0.05, Y0 + frameLift(u) + 1.0); }), 0.045, 320, 5));
    // rungs across the net decking, every 0.42 m along the middle of the deck
    const rung = new THREE.CylinderGeometry(0.06, 0.06, 1, 6, 1, true); rung.rotateZ(Math.PI / 2);
    for (let u = 0.02; u < F.uTop; u += 0.42 / (TAU * 3.3)) {
      if (landSpan(u)) continue;
      const a = aAt(u), y = Y0 + frameLift(u) + 0.0, r1 = rOutAt(u) - 0.1, len = r1 - F.rIn - 0.08, mid = (F.rIn + 0.04 + r1) / 2;
      const g = rung.clone(); g.scale(len, 1, 1); g.rotateY(a - Math.PI / 2); const q = pol(a, mid, y); g.translate(q.x, q.y, q.z); L.rib.push(g);
    }
    // the landings and the look-out: solid shell decks with a thickness, and a rolled rim
    const deck = (u0, u1) => {
      const n = Math.max(6, Math.round((u1 - u0) * 90));
      const top = gridGeometry(n, 4, (a, v) => { const u = lerp(u0, u1, a); return pol(aAt(u), lerp(F.rIn, rOutAt(u), v), Y0 + frameLift(u) + 0.02); }, { flip: true });
      planarUV(top, 2.2); L.nacre.push(top);
      L.body.push(gridGeometry(n, 2, (a, v) => { const u = lerp(u0, u1, a); return pol(aAt(u), lerp(F.rIn, rOutAt(u), v), Y0 + frameLift(u) - 0.16 - 0.12 * Math.sin(Math.PI * v)); }));
    };
    for (const Lu of F.landings) deck(Lu - F.lh - 0.015, Lu + F.lh + 0.015);
    deck(F.uTop - 0.015, U);
    // the look-out's far end: a net wall, and a spyglass on a stand for the view
    L.net.push(gridGeometry(6, 2, (a, v) => pol(aAt(U), lerp(F.rIn, F.rOut, a), Y0 + F.top + v * 1.0), { uvScale: [(F.rOut - F.rIn) / 0.45, 2.2] }));
    { const sp = pol(aAt(U - 0.12), F.rOut - 0.7, Y0 + F.top), o = sp.clone().setY(0).normalize();
      L.ribDark.push(tube([sp, sp.clone().setY(sp.y + 1.15)], 0.04, 2, 6));
      L.ribDark.push(tube([sp.clone().setY(sp.y + 1.2).addScaledVector(o, -0.25), sp.clone().setY(sp.y + 1.32).addScaledVector(o, 0.45)], 0.07, 2, 8, false, (t) => 0.8 + t * 0.6));
      blockers.push({ x: sp.x, z: sp.z, r: 0.3, y: Y0 + F.top }); }
    // walking: one surface per turn of the spiral
    for (let n = 0; n < Math.ceil(U); n++) surfaces.push((x, z) => {
      const r = Math.hypot(x, z); if (r < F.rIn + 0.1 || r > F.rLand) return null;
      const f = ((((Math.atan2(x, z) - a0) / TAU) % 1) + 1) % 1, u = f + n;
      if (u > U || r > rOutAt(u) - 0.18) return null;
      return Y0 + frameLift(u);
    });
  }
  yield;

  /* ================================================================ the slide tubes */
  const slides = [
    { u: 1.0, turn: 0.95, r1: 14.2 },  // from the second landing, curling one way
    { u: 1.5, turn: -1.45, r1: 15.2 }, // from the third landing, longer, curling the other way
  ];
  const slideTubes = [];
  for (const S of slides) {
    const a = aAt(S.u), h0 = Y0 + frameLift(S.u), N = 90;
    const yEnd = floorAt(S.r1) + 0.05;
    const pathAt = (s) => {
      const e = s < 0.06 ? 0 : (s - 0.06) / 0.94, k = e * e * (3 - 2 * e);
      const th = a + S.turn * (e ** 1.15), r = lerp(F.rLand - 0.5, S.r1, s);
      const y = lerp(h0, yEnd, lerp(e, k, 0.55)) + (s > 0.92 ? 0 : 0);
      return pol(th, r, y);
    };
    const pts = []; for (let i = 0; i <= N; i++) pts.push(pathAt(i / N));
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const sp = curve.getSpacedPoints(N);
    const side = (i) => { const t = sp[Math.min(N, i + 1)].clone().sub(sp[Math.max(0, i - 1)]).setY(0).normalize(); return new THREE.Vector3(-t.z, 0, t.x); };
    // the bed: a nacre half-pipe you walk (or slide) in, on a dark keel
    const RB = 0.85;
    L.nacre.push(gridGeometry(10, N, (a, v) => { const i = Math.round(v * N), p = sp[i], sd = side(i), ang = lerp(-1.25, 1.25, a); return p.clone().addScaledVector(sd, Math.sin(ang) * RB).add(new THREE.Vector3(0, RB - Math.cos(ang) * RB - 0.02, 0)); }, { flip: true, uvScale: [1, N / 4] }));
    L.body.push(gridGeometry(6, N, (a, v) => { const i = Math.round(v * N), p = sp[i], sd = side(i), ang = lerp(-1.4, 1.4, a); return p.clone().addScaledVector(sd, Math.sin(ang) * (RB + 0.1)).add(new THREE.Vector3(0, RB - Math.cos(ang) * (RB + 0.14) - 0.04, 0)); }));
    // the see-through tube round it, and hoops every metre and a half
    const ctr = sp.map((p) => p.clone().add(new THREE.Vector3(0, 0.95, 0)));
    slideTubes.push(tube(ctr, 1.18, N * 2, 18));
    for (let i = 2; i < N - 1; i += 4) { const p = ctr[i], t = ctr[i + 1].clone().sub(ctr[i - 1]).normalize(); const h = new THREE.TorusGeometry(1.2, 0.045, 5, 24); h.lookAt(t); h.translate(p.x, p.y, p.z); L.rib.push(h); }
    for (const i of [0, N]) { const p = ctr[i], t = ctr[Math.min(N, i + 1)].clone().sub(ctr[Math.max(0, i - 1)]).normalize(); const h = new THREE.TorusGeometry(1.2, 0.13, 8, 32); h.lookAt(t); h.translate(p.x, p.y, p.z); L.rib.push(h); }
    // legs from the keel down to the floor where it is high
    for (let i = 14; i < N - 6; i += 16) {
      const p = sp[i], fy = floorAt(Math.hypot(p.x, p.z)); if (p.y - fy < 1.4) continue;
      L.body.push(tube([p.clone().setY(p.y - 0.15), p.clone().setY(lerp(p.y, fy, 0.5)).add(new THREE.Vector3(0.1, 0, 0.05)), p.clone().setY(fy - 0.05)], 0.16, 8, 7, false, (t) => 0.8 + 0.5 * t));
      blockers.push({ x: p.x, z: p.z, r: 0.35, y: fy });
    }
    // walking: inside the bed
    const samp = sp.map((p) => ({ x: p.x, z: p.z, y: p.y }));
    surfaces.push((x, z) => {
      let best = 1e9, bi = -1;
      for (let i = 0; i < samp.length; i += 3) { const s = samp[i], d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < best) { best = d; bi = i; } }
      for (let i = Math.max(0, bi - 3); i <= Math.min(samp.length - 1, bi + 3); i++) { const s = samp[i], d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < best) { best = d; bi = i; } }
      return Math.sqrt(best) < 0.5 ? samp[bi].y : null;
    });
  }
  yield;

  /* ================================================================ swing pods */
  {
    const th = a0 - 1.0, r = 14.6, c = pol(th, r), tng = pol(th + Math.PI / 2, 1), out = pol(th, 1), fy = floorAt(r);
    const BEAM = 3.5, half = 3.4;
    const ends = [c.clone().addScaledVector(tng, -half), c.clone().addScaledVector(tng, half)];
    for (const e of ends) for (const sd of [-1, 1]) {
      L.rib.push(tube([e.clone().addScaledVector(out, sd * 1.3).setY(fy), e.clone().addScaledVector(out, sd * 0.6).setY(fy + BEAM * 0.6), e.clone().setY(fy + BEAM + 0.1)], 0.13, 16, 7, false, (t) => 1.2 - 0.4 * t));
      const q = e.clone().addScaledVector(out, sd * 1.3); blockers.push({ x: q.x, z: q.z, r: 0.35, y: fy });
    }
    L.rib.push(tube([ends[0].clone().setY(fy + BEAM + 0.1), c.clone().setY(fy + BEAM + 0.32), ends[1].clone().setY(fy + BEAM + 0.1)], 0.15, 32, 8));
    for (const e of ends) { const k = new THREE.SphereGeometry(0.24, 12, 8); k.translate(e.x, fy + BEAM + 0.12, e.z); L.ribDark.push(k); }
    for (let i = 0; i < 3; i++) {
      const pc = c.clone().addScaledVector(tng, (i - 1) * 2.2), piv = pc.clone().setY(fy + BEAM + 0.2 + 0.07 * Math.sin(Math.PI * (i + 1) / 4));
      const sw = [0.32 + R() * 0.08, 1.45 + R() * 0.25, R() * TAU, 0], col = plateColor(R, 0.2 + i * 0.25);
      const parts = [];
      // the pod: a shell cup with a lip, hanging on two tendrils
      const cup = new THREE.SphereGeometry(0.52, 18, 10, 0, TAU, Math.PI * 0.42, Math.PI * 0.58); cup.scale(1, 0.8, 1.05); cup.translate(pc.x, fy + 1.05, pc.z); parts.push(cup);
      const lip = new THREE.TorusGeometry(0.48, 0.05, 6, 22); lip.rotateX(Math.PI / 2); lip.translate(pc.x, fy + 1.0, pc.z); parts.push(lip);
      for (const sd of [-1, 1]) { const top = piv.clone().addScaledVector(tng, sd * 0.3), bot = pc.clone().addScaledVector(tng, sd * 0.42).setY(fy + 1.0); parts.push(tube([top, top.clone().lerp(bot, 0.5).addScaledVector(out, 0.05), bot], 0.025, 8, 4)); }
      for (const g of parts) moving.push(motion(g, { piv: piv.toArray(), ax: tng.toArray(), sw, color: col }));
      blockers.push({ x: pc.x, z: pc.z, r: 1.0, y: fy }, { x: pc.x + out.x * 0.9, z: pc.z + out.z * 0.9, r: 0.8, y: fy }, { x: pc.x - out.x * 0.9, z: pc.z - out.z * 0.9, r: 0.8, y: fy });
    }
  }

  /* ================================================================ the shell carousel */
  {
    const th = a0 - 3.7, r = 14.2, c = pol(th, r), fy = floorAt(r), RC = 2.9;
    const base = new THREE.CylinderGeometry(RC + 0.25, RC + 0.45, 0.32, 48); base.translate(c.x, fy + 0.16, c.z); L.body.push(base);
    const rim = new THREE.TorusGeometry(RC + 0.32, 0.08, 6, 64); rim.rotateX(Math.PI / 2); rim.translate(c.x, fy + 0.32, c.z); L.rib.push(rim);
    for (let i = 0; i < 24; i++) { const q = c.clone().add(pol((i / 24) * TAU, RC + 0.32, fy + 0.34)); const b = new THREE.SphereGeometry(0.06, 8, 5); b.translate(q.x, q.y, q.z); L.glowTeal.push(b); }
    const piv = [c.x, 0, c.z], spin = [0, 0, 0, 0.32], ax = [0, 1, 0];
    const add = (g, col) => moving.push(motion(g, { piv, ax, sw: spin, color: col }));
    const plat = new THREE.CylinderGeometry(RC, RC, 0.14, 48); plat.translate(c.x, fy + 0.42, c.z); add(plat, new THREE.Color(0.5, 0.32, 0.3));
    const pole = new THREE.CylinderGeometry(0.16, 0.22, 3.2, 12); pole.translate(c.x, fy + 2.0, c.z); add(pole, new THREE.Color(0.45, 0.3, 0.2));
    // the canopy: a ring of tilted shell plates round a pointed boss
    // (as wide as the turning disc, each plate overlapping the next and lifted at its lower edge)
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU, pl = new THREE.SphereGeometry(RC + 0.35, 14, 8, 0, TAU / 12 + 0.12, 0.08, Math.PI * 0.4);
      const P = pl.attributes.position;
      for (let k = 0; k < P.count; k++) { const y = P.getY(k), lift = Math.max(0, 1 - y / (RC * 0.5)); P.setY(k, y + lift * lift * 0.18); }
      pl.scale(1, 0.42, 1); pl.rotateY(a); pl.translate(c.x, fy + 3.05 + (i % 2) * 0.04, c.z); pl.computeVertexNormals(); add(pl, plateColor(R, i / 12));
    }
    // a scalloped valance of little hanging plates round the canopy edge, and a glowing boss with a horn
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU, q = c.clone().add(pol(a, RC + 0.3, fy + 3.12));
      const v = new THREE.SphereGeometry(0.3, 8, 5, 0, Math.PI, 0, Math.PI * 0.5); v.rotateX(Math.PI / 2); v.scale(1, 1, 0.5); v.rotateY(a); v.translate(q.x, q.y - 0.12, q.z); add(v, plateColor(R, (i % 12) / 12));
    }
    const boss = new THREE.ConeGeometry(0.45, 1.2, 12); boss.translate(c.x, fy + 4.35, c.z); add(boss, new THREE.Color(0.55, 0.4, 0.25));
    // six scallop seats with their poles
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + 0.3, q = c.clone().add(pol(a, RC - 0.75)), col = plateColor(R, 0.15 * i);
      const seat = new THREE.SphereGeometry(0.42, 14, 8, 0, Math.PI, 0, Math.PI * 0.5); seat.rotateX(-Math.PI / 2); seat.scale(1, 1, 1.1); seat.rotateY(a + Math.PI / 2); seat.translate(q.x, fy + 0.55 + 0.25 * (i % 2), q.z); add(seat, col);
      const back = new THREE.SphereGeometry(0.45, 28, 8, 0, Math.PI, 0, Math.PI * 0.5);
      { const P = back.attributes.position; for (let k = 0; k < P.count; k++) { const x = P.getX(k), z = P.getZ(k), f = 1 + 0.12 * Math.abs(Math.cos(Math.atan2(z, x) * 4.5)); P.setX(k, x * f); P.setZ(k, z * f); } back.computeVertexNormals(); }
      back.rotateY(a); back.scale(1, 1.3, 1); back.translate(q.x, fy + 0.6 + 0.25 * (i % 2), q.z); add(back, col);
      const sp = new THREE.CylinderGeometry(0.035, 0.035, 2.6, 6); sp.translate(q.x, fy + 1.95, q.z); add(sp, new THREE.Color(0.6, 0.45, 0.2));
    }
    blockers.push({ x: c.x, z: c.z, r: RC + 0.55, y: fy });
  }

  /* ================================================================ the bouncy membrane field */
  {
    const th = a0 + 3.4, r = 14.5, c = pol(th, r), fy = floorAt(r);
    const pads = [];
    for (let tries = 0; tries < 200 && pads.length < 11; tries++) {
      const rad = 0.85 + R() * 0.55, q = c.clone().add(pol(R() * TAU, Math.sqrt(R()) * 4.2));
      if (pads.some((p) => Math.hypot(p.x - q.x, p.z - q.z) < p.rad + rad + 0.45)) continue;
      pads.push({ x: q.x, z: q.z, rad, y: floorAt(Math.hypot(q.x, q.z)) + 0.3 + R() * 0.12 });
    }
    for (const [i, p] of pads.entries()) {
      const dome = new THREE.SphereGeometry(p.rad, 24, 8, 0, TAU, 0, Math.PI * 0.5); dome.scale(1, 0.32 / p.rad, 1); dome.translate(p.x, p.y - 0.3, p.z);
      moving.push(motion(dome, { wob: [p.x, p.z, p.rad, i * 1.7], color: new THREE.Color().setHSL(0.42 + R() * 0.12, 0.45, 0.42) }));
      const ring = new THREE.TorusGeometry(p.rad + 0.03, 0.09, 6, 30); ring.rotateX(Math.PI / 2); ring.translate(p.x, p.y - 0.28, p.z); L.rib.push(ring);
      const g = new THREE.SphereGeometry(0.05, 8, 5); g.translate(p.x, p.y + 0.03, p.z); L.glowTeal.push(g);
    }
    surfaces.push((x, z) => { for (const p of pads) if ((x - p.x) ** 2 + (z - p.z) ** 2 < (p.rad * 0.9) ** 2) return p.y; return null; });
  }

  /* ================================================================ benches round the plaza */
  for (const th of [a0 + 0.55, a0 - 0.55, a0 + 1.35, a0 - 1.75, a0 + 2.2, a0 - 2.15]) {
    const r = 16.6, c = pol(th, r), fy = floorAt(r), tng = pol(th + Math.PI / 2, 1), out = pol(th, 1);
    const seat = gridGeometry(8, 2, (a, v) => c.clone().addScaledVector(tng, (a - 0.5) * 2.2).addScaledVector(out, (v - 0.5) * 0.55 - 0.04 * Math.sin(Math.PI * a)).setY(fy + 0.45 - 0.05 * Math.sin(Math.PI * v)), { flip: true });
    L.nacre.push(seat);
    const back = gridGeometry(8, 2, (a, v) => c.clone().addScaledVector(tng, (a - 0.5) * 2.2).addScaledVector(out, 0.32 + v * 0.08).setY(fy + 0.5 + v * 0.5 + 0.08 * Math.sin(Math.PI * a)));
    L.nacre.push(back);
    for (const sd of [-1, 1]) L.rib.push(tube([c.clone().addScaledVector(tng, sd * 1.15).setY(fy), c.clone().addScaledVector(tng, sd * 1.1).setY(fy + 0.45), c.clone().addScaledVector(tng, sd * 1.12).addScaledVector(out, 0.36).setY(fy + 1.0)], 0.06, 8, 5));
    blockers.push({ x: c.x, z: c.z, r: 0.75, y: fy }, { x: c.x + tng.x * 0.8, z: c.z + tng.z * 0.8, r: 0.6, y: fy }, { x: c.x - tng.x * 0.8, z: c.z - tng.z * 0.8, r: 0.6, y: fy });
  }
  yield;

  /* ================================================================ meshes */
  const MAT = { rib: M.rib, ribDark: M.ribDark, body: M.body, nacre: M.nacre, net: P.net, glowTeal: M.glowTeal, paving: M.paving };
  for (const [k, list] of Object.entries(L)) {
    if (!list.length) continue;
    const m = new THREE.Mesh(merge(list), MAT[k]); m.name = 'play:' + k; m.receiveShadow = k !== 'glowTeal';
    if (k === 'rib' || k === 'body' || k === 'nacre') caster(m);
    group.add(m);
  }
  const mv = new THREE.Mesh(mergeGeometries(moving, false), P.shell); mv.name = 'play:moving'; mv.receiveShadow = true; mv.frustumCulled = false;
  group.add(mv);
  const st = new THREE.Mesh(merge(slideTubes), P.slide); st.name = 'play:slides'; st.renderOrder = 3;
  group.add(st);
  yield;

  const blocked = (x, z, g) => { for (const b of blockers) if (Math.abs(g - b.y) < 1.2 && (x - b.x) ** 2 + (z - b.z) ** 2 < b.r * b.r) return true; return false; };
  return { group, surfaces, blocked, Y0, a0 };
}

/** the frame as seen from another jellyfish: a dozen coarse ribs and the pad (~600 triangles) */
export function playgroundStandIn({ entry = 0 } = {}) {
  const Y0 = floorAt(0) + 0.32, out = { rib: [], body: [] };
  for (let i = 0; i < F.nRibs; i++) {
    const pts = []; for (let k = 0; k <= 6; k++) { const y = (k / 6) * F.crown * 0.98, b = entry + ((i + 0.5) / F.nRibs) * TAU + 0.22 * (y / F.crown); pts.push(pol(b, F.rib0 * Math.sqrt(Math.max(0, 1 - (y / F.crown) ** 2)), Y0 + y)); }
    out.rib.push(tube(pts, 0.22, 8, 3));
  }
  const g = new THREE.CylinderGeometry(F.pad, F.pad, 0.3, 24, 1); g.translate(0, Y0 - 0.15, 0); out.body.push(g);
  return out;
}

export function buildPlayground(opts) { const it = buildPlaygroundSteps(opts); let r; while (!(r = it.next()).done); return r.value; }
