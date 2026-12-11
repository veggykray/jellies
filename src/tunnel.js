// Organic tunnels between jellyfish. A tunnel is a walkable translucent tube that leaves one bell through
// a round iris doorway at floor level, sags gently across the open sky and enters the next bell the same
// way. Inside each bell a paved jetty ramps from the floor up to the doorway.
//
//   buildTunnel(fromDoor, toDoor, opts)
//     fromDoor / toDoor: { jelly, th }  (a jelly from buildJelly(), and the angle of the doorway round it)
//
// Look: the bell's veined membrane (two passes, inside then outside) blending from one jelly's colour to
// the other's, pearl hoops every couple of metres, glowing beads along both floor edges, and tendrils
// hanging underneath. Everything sways in the vertex shader: the top of the tube moves ~30 cm, the floor
// only a few cm, so walking stays steady (the walk camera follows the floor's resting height).
// About 8 draw calls for the whole tunnel, no real lights.
import * as THREE from 'three';
import { materials, planarUV } from './materials/library.js';
import { membraneMaterial, makeTendrilsAt, jellyTime, floorAt } from './jellyfish.js';
import { JETTY_R0 } from './streets.js';
import { GlowSprites } from './optimize.js';
import { rng, merge, tube, gridGeometry, lerp, clamp, smoothstep, mergeGeometries } from './util.js';

const TAU = Math.PI * 2;
export const DECK_Y = -5.4;      // the doorway's floor, in jelly space (just above the rolled rim)
const DOOR_R = 45.6;             // the doorway ring stands just outside the bell wall
const TR = 2.3, CY = 1.55;       // tube radius; tube centre above the floor
const HW = Math.sqrt(TR * TR - CY * CY) - 0.05; // half-width of the flat floor inside the tube
const WALK = HW - 0.45;          // how far from the middle you can walk
const JETTY_HW = 1.35, JETTY_WALK = 1.05;
const OPEN_DIST = 7;             // metres: the iris opens when you're this close

/* ------------------------------------------------------------------ sway shader (shared by every part) */
const tunnelShared = { side: { value: new THREE.Vector3(1, 0, 0) } };
function swayPatch(sh, declareTime = true) {
  sh.uniforms.uTime = jellyTime; sh.uniforms.uTunSide = tunnelShared.side;
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute vec2 aTun; uniform vec3 uTunSide;' + (declareTime ? '\nuniform float uTime;' : ''))
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      { float env = sin(3.14159 * clamp(aTun.x, 0.0, 1.0)), hh = aTun.y;
        transformed += uTunSide * sin(uTime * 0.45 + aTun.x * 9.0) * env * mix(0.03, 0.32, hh);
        transformed.y += sin(uTime * 0.33 + aTun.x * 6.0) * env * mix(0.025, 0.12, hh)
                       + sin(uTime * 0.8 - aTun.x * 30.0) * env * 0.04 * hh; }`);
}
// a copy of a library material that sways with the tunnel
function swaying(src, name) {
  const m = src.clone(); m.name = name;
  const base = src.onBeforeCompile, key = src.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => { base.call(src, sh, r); swayPatch(sh); };
  m.customProgramCacheKey = () => key + '|tunnelSway';
  return m;
}
// the membrane already declares uTime; swayPatch must not declare it twice
function swayingMembrane(m) {
  const base = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    base(sh, r);
    swayPatch(sh, false); // the membrane shader already has uTime
  };
  m.customProgramCacheKey = () => 'membrane|tunnelSway';
  m.vertexColors = true;
  return m;
}
// aTun = (s along the tube 0..1, height above the floor 0..1) on every vertex
function setTun(g, sFn, hFn) {
  const p = g.attributes.position, a = new Float32Array(p.count * 2), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); a[i * 2] = sFn(v, i); a[i * 2 + 1] = clamp(hFn(v, i), 0, 1); }
  g.setAttribute('aTun', new THREE.BufferAttribute(a, 2));
  return g;
}

/* ------------------------------------------------------------------ doorway geometry in jelly space */
function doorway(jelly, th) {
  const pos = new THREE.Vector3(...jelly.cfg.position);
  const dir = new THREE.Vector3(Math.sin(th), 0, Math.cos(th));
  const atR = (r, y) => pos.clone().addScaledVector(dir, r).setY(pos.y + y);
  return {
    jelly, th, dir, pos,
    door: atR(DOOR_R, DECK_Y),                       // floor point at the doorway (world)
    jettyStart: atR(JETTY_R0, floorAt(JETTY_R0) + 0.04), // where the jetty meets the jellyfish floor (world)
    atR,
    // the hole in the bell, in the jellyfish's own space: centred where the tube crosses the bell wall
    hole: new THREE.Vector3(dir.x * 45.38, DECK_Y + CY, dir.z * 45.38),
  };
}

/**
 * @returns { group, surfaces: [f(x, z)], blocked(x, z, g), update(t, dt, camPos) -> bool,
 *            param(p) -> { s, d } (s: 0 at the first jetty's foot .. 1 at the second's; d: sideways distance),
 *            doors, length, a, b }
 */
export function buildTunnel(fromDoor, toDoor, { seed = 61, colorA, colorB, emissive } = {}) {
  const M = materials(), R = rng(seed);
  const A = doorway(fromDoor.jelly, fromDoor.th), B = doorway(toDoor.jelly, toDoor.th);
  const group = new THREE.Group(); group.name = 'tunnel';

  /* ---------------- the centre line: jetty A, the tube (a sagging Catmull-Rom curve), jetty B */
  const sag = 2.2 + R() * 0.6;
  const mid = A.door.clone().lerp(B.door, 0.5); mid.y -= sag;
  const ctrl = [A.door, A.door.clone().addScaledVector(A.dir, 4), A.door.clone().lerp(B.door, 0.3).setY(lerp(A.door.y, B.door.y, 0.3) - sag * 0.8), mid,
    A.door.clone().lerp(B.door, 0.7).setY(lerp(A.door.y, B.door.y, 0.7) - sag * 0.8), B.door.clone().addScaledVector(B.dir, 4), B.door];
  const curve = new THREE.CatmullRomCurve3(ctrl, false, 'centripetal');
  const L = curve.getLength(), nT = Math.ceil(L / 0.5);
  const jettyPts = (D) => { const out = [], n = 24; for (let i = 0; i <= n; i++) { const f = i / n, e = f * f * (3 - 2 * f); const p = D.jettyStart.clone().lerp(D.door, f); p.y = lerp(D.jettyStart.y, D.door.y, lerp(f, e, 0.5)); out.push(p); } return out; };
  const jA = jettyPts(A), jB = jettyPts(B).reverse();
  const tubePts = curve.getSpacedPoints(nT);
  // one walking polyline for the whole route, with s from 0 (jetty A foot) to 1 (jetty B foot)
  const route = [...jA, ...tubePts.slice(1, -1), ...jB];
  const segLen = [0]; for (let i = 1; i < route.length; i++) segLen.push(segLen[i - 1] + route[i].distanceTo(route[i - 1]));
  const total = segLen[segLen.length - 1];
  const sA = segLen[jA.length - 1] / total, sB = segLen[jA.length + tubePts.length - 3] / total;
  // tube-local s (0..1 between the doorways) for the sway envelope
  const tubeS = (sRoute) => clamp((sRoute - sA) / (sB - sA), 0, 1);
  tunnelShared.side.value.set(-(B.door.z - A.door.z), 0, B.door.x - A.door.x).normalize();

  const frameAt = (u) => {
    const p = curve.getPointAt(u), t = curve.getTangentAt(u);
    const side = new THREE.Vector3().crossVectors(t, new THREE.Vector3(0, 1, 0)).normalize();
    const up = new THREE.Vector3().crossVectors(side, t).normalize();
    return { p, t, side, up };
  };

  /* ---------------- the membrane tube (vertex colours blend jelly A's tint into jelly B's) */
  const ringN = 28, rows = nT, mpos = [], mcol = [], mtun = [], midx = [];
  const cA = colorA || new THREE.Color(1, 0.86, 0.92), cB = colorB || new THREE.Color(0.45, 0.95, 0.92), c = new THREE.Color();
  for (let j = 0; j <= rows; j++) {
    const u = j / rows, { p, side, up } = frameAt(u), ctr = p.clone().addScaledVector(up, CY);
    // a gentle bulge between hoops, like soft tissue between cartilage rings
    const bulge = 1 + 0.035 * Math.sin((u * L / 2.2) * TAU) ** 2;
    c.copy(cA).lerp(cB, smoothstep(0.15, 0.85, u));
    for (let i = 0; i <= ringN; i++) {
      const a = (i / ringN) * TAU, q = ctr.clone().addScaledVector(side, Math.cos(a) * TR * bulge).addScaledVector(up, Math.sin(a) * TR * bulge);
      mpos.push(q.x, q.y, q.z); mcol.push(c.r, c.g, c.b); mtun.push(u, (Math.sin(a) * TR + CY) / (TR + CY));
    }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < ringN; i++) { const a = j * (ringN + 1) + i, b = a + ringN + 1; midx.push(a, b, a + 1, b, b + 1, a + 1); }
  const mg = new THREE.BufferGeometry();
  mg.setAttribute('position', new THREE.Float32BufferAttribute(mpos, 3));
  mg.setAttribute('color', new THREE.Float32BufferAttribute(mcol, 3));
  mg.setAttribute('aTun', new THREE.Float32BufferAttribute(mtun, 2));
  const uvs = []; for (let j = 0; j <= rows; j++) for (let i = 0; i <= ringN; i++) uvs.push(i / ringN, j / rows);
  mg.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  mg.setIndex(midx); mg.computeVertexNormals();
  const em = emissive || new THREE.Color(0.14, 0.14, 0.18);
  const mk = (side, op) => swayingMembrane(membraneMaterial({ color: new THREE.Color(1, 1, 1), emissive: em, opacity: op, fres: 0.9, side, breath: 0, repeat: [7, Math.round(L / 2.1)], net: true, glow: 0.6, vein: 3.5, height: 12 }));
  const memIn = new THREE.Mesh(mg, mk(THREE.BackSide, 0.1)); memIn.renderOrder = 1; memIn.name = 'tunnelInside';
  const memOut = new THREE.Mesh(mg, mk(THREE.FrontSide, 0.16)); memOut.renderOrder = 5; memOut.name = 'tunnelOutside';
  for (const m of [memIn, memOut]) m.frustumCulled = false; // it sways beyond its bounds a little
  group.add(memIn, memOut);

  /* ---------------- floor: a flat paved walkway inside the tube, and the two jetties inside the bells */
  const sOfTube = (u) => lerp(sA, sB, u);
  const deckY = (sR) => { // resting floor height at route s (for the aTun height of nearby parts)
    const d = sR * total; let i = 1; while (i < segLen.length - 1 && segLen[i] < d) i++;
    const f = (d - segLen[i - 1]) / Math.max(1e-6, segLen[i] - segLen[i - 1]); return lerp(route[i - 1].y, route[i].y, f);
  };
  const deck = gridGeometry(4, rows, (a, v) => { const { p, side, up } = frameAt(v); return p.clone().addScaledVector(side, (a - 0.5) * 2 * HW).addScaledVector(up, 0.03); }, { flip: true });
  planarUV(deck, 2.6);
  setTun(deck, (_, i) => Math.floor(i / 5) / rows, () => 0);
  const pave = [deck];
  const skirts = [], rims = [];
  for (const J of [jA, jB]) {
    const D = J === jA ? A : B;
    const floorUnder = (q) => floorAt(Math.hypot(q.x - D.pos.x, q.z - D.pos.z)) + D.pos.y - 0.3;
    const fr = (i) => { const p = J[i], q = J[Math.min(J.length - 1, i + 1)].clone().sub(J[Math.max(0, i - 1)]).setY(0).normalize(); return { p, side: new THREE.Vector3(-q.z, 0, q.x) }; };
    const n = J.length - 1;
    const jd = gridGeometry(4, n, (a, v) => { const { p, side } = fr(Math.round(v * n)); return p.clone().addScaledVector(side, (a - 0.5) * 2 * JETTY_HW).add(new THREE.Vector3(0, 0.03, 0)); }, { flip: true });
    planarUV(jd, 2.6); setTun(jd, () => 0, () => 0); pave.push(jd);
    // sides: a skirt of shell down to the floor, a rolled rim, beads
    for (const sd of [-1, 1]) {
      skirts.push(setTun(gridGeometry(1, n, (a, v) => { const { p, side } = fr(Math.round(v * n)); const q = p.clone().addScaledVector(side, sd * JETTY_HW * 1.02); if (a > 0.5) q.y = floorUnder(q); return q; }, { flip: sd > 0 }), () => 0, () => 0));
      const edge = []; for (let i = 0; i <= n; i++) { const { p, side } = fr(i); edge.push(p.clone().addScaledVector(side, sd * JETTY_HW).add(new THREE.Vector3(0, 0.02, 0))); }
      rims.push(setTun(tube(edge, 0.09, n * 2, 6), () => 0, () => 0));
    }
  }

  /* ---------------- hoops, floor-edge rails, beads and halos */
  const hoops = [], beads = [];
  const glows = new GlowSprites(96);
  const beadCol = new THREE.Color(0.45, 1.0, 0.9);
  const nHoop = Math.round(L / 2.1);
  for (let k = 0; k <= nHoop; k++) {
    const u = k / nHoop, { p, side, up } = frameAt(u), ctr = p.clone().addScaledVector(up, CY), pts = [];
    for (let i = 0; i < 32; i++) { const a = (i / 32) * TAU; pts.push(ctr.clone().addScaledVector(side, Math.cos(a) * (TR + 0.06)).addScaledVector(up, Math.sin(a) * (TR + 0.06))); }
    const sR = sOfTube(u), y0 = deckY(sR);
    hoops.push(setTun(tube(pts, k === 0 || k === nHoop ? 0.2 : 0.05 + 0.02 * (k % 2), 48, 6, true), () => u, (v) => (v.y - y0) / (TR + CY)));
  }
  for (const sd of [-1, 1]) {
    const rail = []; for (let j = 0; j <= rows; j += 2) { const { p, side, up } = frameAt(j / rows); rail.push(p.clone().addScaledVector(side, sd * HW).addScaledVector(up, 0.06)); }
    hoops.push(setTun(tube(rail, 0.07, rows, 6), (v) => { let best = 0, bd = 1e9; for (let j = 0; j < rail.length; j++) { const d = rail[j].distanceToSquared(v); if (d < bd) { bd = d; best = j; } } return best / (rail.length - 1); }, () => 0.02));
    for (let k = 1; k < Math.round(L); k++) {
      const u = k / Math.round(L), { p, side, up } = frameAt(u), q = p.clone().addScaledVector(side, sd * (HW - 0.12)).addScaledVector(up, 0.08);
      const g = new THREE.SphereGeometry(0.07, 8, 6); g.scale(1, 0.7, 1); g.translate(q.x, q.y, q.z); beads.push(setTun(g, () => u, () => 0));
      if (k % 3 === 0) glows.add(q.clone().addScaledVector(up, 0.08), beadCol, 0.35, 0.55);
    }
  }
  for (const J of [jA, jB]) for (let i = 2; i < J.length - 1; i += 3) for (const sd of [-1, 1]) {
    const p = J[i], q = J[i + 1].clone().sub(J[i - 1]).setY(0).normalize(), sdv = new THREE.Vector3(-q.z, 0, q.x);
    const b = p.clone().addScaledVector(sdv, sd * (JETTY_HW - 0.15)).add(new THREE.Vector3(0, 0.08, 0));
    const g = new THREE.SphereGeometry(0.07, 8, 6); g.scale(1, 0.7, 1); g.translate(b.x, b.y, b.z); beads.push(setTun(g, () => 0, () => 0));
  }
  const ribM = swaying(M.nacre, 'tunnelHoop'), paveM = swaying(M.paving, 'tunnelPaving'), beadM = swaying(M.glowTeal, 'tunnelBeads'), bodyM = swaying(M.body, 'tunnelBody');
  const keep = (gs) => gs.map((g) => { for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'aTun'].includes(k)) g.deleteAttribute(k); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); if (!g.attributes.normal) g.computeVertexNormals(); return g.index ? g.toNonIndexed() : g; });
  const mesh = (gs, m, name) => { const x = new THREE.Mesh(mergeGeometries(keep(gs), false), m); x.name = name; x.receiveShadow = true; x.frustumCulled = false; group.add(x); return x; };
  mesh(pave, paveM, 'tunnelFloor');
  mesh([...hoops, ...rims], ribM, 'tunnelHoops');
  mesh(skirts, bodyM, 'tunnelJettySides');
  mesh(beads, beadM, 'tunnelBeads');
  group.add(glows);

  /* ---------------- tendrils hanging underneath */
  const anchors = [];
  for (let u = 0.04; u < 0.96; u += 0.75 / L) {
    const { p, side, up } = frameAt(u + (R() - 0.5) * 0.3 / L), a = -Math.PI / 2 + (R() - 0.5) * 1.6;
    anchors.push(p.clone().addScaledVector(up, CY + Math.sin(a) * TR).addScaledVector(side, Math.cos(a) * TR));
  }
  const tend = makeTendrilsAt(anchors, { lenMin: 1.2, lenMax: 6.5, radius: 0.05, color: cA.clone().lerp(cB, 0.5).multiplyScalar(0.9), alpha: 0.32, seed: seed + 3 });
  group.add(tend);

  /* ---------------- iris doors at both doorways */
  const doors = [A, B].map((D, i) => {
    const f = frameAt(i === 0 ? 0 : 1), ctr = D.door.clone().addScaledVector(f.up, CY), out = D.dir.clone();
    // the frame: a fat rolled ring of pearl with a ring of small spines
    const fr = [];
    const ringPts = []; for (let k = 0; k < 40; k++) { const a = (k / 40) * TAU; ringPts.push(ctr.clone().addScaledVector(f.side, Math.cos(a) * (TR + 0.32)).addScaledVector(f.up, Math.sin(a) * (TR + 0.32))); }
    fr.push(tube(ringPts, 0.3, 80, 10, true));
    for (let k = 0; k < 14; k++) {
      const a = (k / 14) * TAU, p = ctr.clone().addScaledVector(f.side, Math.cos(a) * (TR + 0.55)).addScaledVector(f.up, Math.sin(a) * (TR + 0.55));
      const dirO = p.clone().sub(ctr).normalize().addScaledVector(out, 0.5).normalize();
      fr.push(tube([p, p.clone().addScaledVector(dirO, 0.35), p.clone().addScaledVector(dirO, 0.7)], 0.08, 6, 5, false, (q) => Math.max(0.05, 1 - q)));
    }
    const frameMesh = new THREE.Mesh(merge(fr), M.rib); frameMesh.name = 'irisFrame'; group.add(frameMesh);
    // petals: curved wedges from the rim to the middle; opening shrinks each toward its root on the rim
    const nP = 9, petal = new THREE.BufferGeometry(), pp = [], pi = [];
    const RP = TR + 0.25, half = RP * Math.sin((TAU / nP) * 0.68), nu = 6, nv = 8;
    for (let v = 0; v <= nv; v++) for (let uu = 0; uu <= nu; uu++) {
      // root on the rim (y = -RP) to the tip in the middle (y = 0), wide at the root, a soft dome outward
      const fv = v / nv, x = (uu / nu - 0.5) * 2 * half * Math.pow(1 - fv, 0.75) + 0.02 * Math.sin(uu * 2.0);
      pp.push(x, -RP * (1 - fv), Math.sin(fv * Math.PI) * 0.3 + Math.cos((uu / nu - 0.5) * Math.PI) * 0.06);
    }
    for (let v = 0; v < nv; v++) for (let uu = 0; uu < nu; uu++) { const a = v * (nu + 1) + uu, b = a + nu + 1; pi.push(a, b, a + 1, b, b + 1, a + 1); }
    petal.setAttribute('position', new THREE.Float32BufferAttribute(pp, 3)); petal.setIndex(pi); petal.computeVertexNormals();
    const petalMat = M.plate.clone(); petalMat.vertexColors = false; petalMat.color = new THREE.Color(0.55, 0.38, 0.5); petalMat.side = THREE.DoubleSide; petalMat.name = 'irisPetal';
    const petals = new THREE.InstancedMesh(petal, petalMat, nP); petals.name = 'irisPetals'; petals.frustumCulled = false;
    group.add(petals);
    // door space: x = side, y = up, z = out of the bell
    const basis = new THREE.Matrix4().makeBasis(f.side, f.up, out).setPosition(ctr);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3();
    const place = (open) => {
      for (let k = 0; k < nP; k++) {
        const a = (k / nP) * TAU;
        // root on the rim; open = shrink toward the root and twist a little (an iris)
        const s = 1 - 0.9 * open;
        q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), a + open * 0.5);
        const root = new THREE.Vector3(0, -(TR + 0.25), 0).applyQuaternion(q);
        sc.set(1 - 0.4 * open, s, 1);
        m4.compose(pos.set(0, 0, 0), q, sc);
        // keep the root fixed: shift so the scaled root lands on the unscaled one
        const scaledRoot = new THREE.Vector3(0, -(TR + 0.25) * s, 0).applyQuaternion(q);
        m4.setPosition(root.sub(scaledRoot).add(pos.set(0, 0, (k % 3) * 0.03)));
        petals.setMatrixAt(k, basis.clone().multiply(m4));
      }
      petals.instanceMatrix.needsUpdate = true;
    };
    place(0);
    // cut the doorway through the bell
    D.jelly.jelly.setHole(0, D.hole, TR + 0.45);
    return { D, ctr, open: 0, target: 0, place, s: i === 0 ? sA : sB };
  });

  /* ---------------- walking */
  const samples = route.map((p, i) => ({ x: p.x, y: p.y, z: p.z, s: segLen[i] / total, i }));
  const nearest = (x, z) => {
    let best = 1e18, bi = 0;
    for (let i = 0; i < samples.length; i += 4) { const s = samples[i], d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < best) { best = d; bi = i; } }
    for (let i = Math.max(0, bi - 4); i <= Math.min(samples.length - 1, bi + 4); i++) { const s = samples[i], d = (s.x - x) ** 2 + (s.z - z) ** 2; if (d < best) { best = d; bi = i; } }
    // refine onto the segment either side
    let bs = samples[bi], out = { s: bs.s, y: bs.y, d: Math.sqrt(best) };
    for (const j of [bi - 1, bi]) {
      if (j < 0 || j + 1 >= samples.length) continue;
      const a = samples[j], b = samples[j + 1], ex = b.x - a.x, ez = b.z - a.z, l2 = ex * ex + ez * ez;
      const t = clamp(((x - a.x) * ex + (z - a.z) * ez) / Math.max(l2, 1e-9), 0, 1);
      const px = a.x + ex * t, pz = a.z + ez * t, d = Math.hypot(x - px, z - pz);
      if (d < out.d) out = { s: lerp(a.s, b.s, t), y: lerp(a.y, b.y, t), d };
    }
    return out;
  };
  const surface = (x, z) => {
    const n = nearest(x, z);
    const w = n.s > sA && n.s < sB ? WALK : JETTY_WALK;
    if (n.d > w || n.s <= 0.0005 || n.s >= 0.9995) return null;
    return n.y;
  };
  const blocked = (x, z, g) => {
    for (const dr of doors) {
      if (dr.open > 0.75) continue;
      if (Math.hypot(x - dr.ctr.x, z - dr.ctr.z) < 1.0 + TR && Math.abs(g - dr.D.door.y) < 1.5) {
        const n = nearest(x, z); if (Math.abs(n.s - dr.s) * total < 0.55) return true;
      }
    }
    return false;
  };

  return {
    group, surfaces: [surface], blocked, doors, length: total, a: A, b: B,
    /** the walking route's floor point at s (0 = jelly A's jetty foot .. 1 = jelly B's) */
    routeAt(sR) { const d = clamp(sR, 0, 1) * total; let i = 1; while (i < segLen.length - 1 && segLen[i] < d) i++; const f = (d - segLen[i - 1]) / Math.max(1e-6, segLen[i] - segLen[i - 1]); return route[i - 1].clone().lerp(route[i], clamp(f, 0, 1)); },
    /** a point on the floor of the tube (u: 0 at jelly A's doorway .. 1 at jelly B's) and its frame */
    at(u) { return frameAt(clamp(u, 0, 1)); },
    param(p) { const n = nearest(p.x, p.z); return { s: n.s, d: n.d, y: n.y, inTube: n.s > sA && n.s < sB }; },
    /** returns true while a door is moving */
    update(t, dt, cam) {
      let moving = false;
      for (const dr of doors) {
        dr.target = cam.distanceTo(dr.ctr) < OPEN_DIST ? 1 : 0;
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
