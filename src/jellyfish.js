// Giant flying jellyfish. The main one carries the district: a huge translucent veined bell arches
// over the platform, a pearly mesoglea body forms the floor and underside, a glowing stalk hangs below,
// and long glittering tentacles and frilly oral arms trail down into the clouds.
// Distant jellyfish use the same builder at a smaller scale with tiny glowing cities inside.
import * as THREE from 'three';
import { rng, lerp, clamp, mergeGeometries as mergeG } from './util.js';
import { membraneTexture } from './materials/textures.js';

const TAU = Math.PI * 2;
const BELL = [[44.5, -6.5], [47, 1], [47.5, 10], [45, 21], [39, 31], [30, 39], [18, 45], [7, 48], [0, 49]];
const BODY = [[0, -38], [6, -36], [12, -31], [22, -25], [33, -19], [41, -13], [45, -8.2], [45.2, -6.8], [44, -6.2], [40, -8.4], [30, -9.5], [15, -9.8], [0, -9.8]];
const STALK = [[0, -156], [0.7, -154], [1.8, -140], [2.8, -112], [3.6, -82], [4.6, -52], [6.2, -37.5]];

export const BELL_PROFILE = BELL;
export const FLOOR_Y = -9.6;

const lathe = (pts, s, segs) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r * s + 1e-4, y * s)), segs);

export const jellyTime = { value: 0 };

function membraneMaterial({ color, emissive, opacity = 0.07, fres = 0.5, repeat = [18, 5], side = THREE.FrontSide, breath = 0.004, vein = 2.5 }) {
  const tex = membraneTexture(512).clone(); tex.repeat.set(...repeat); tex.needsUpdate = true;
  const m = new THREE.MeshPhysicalMaterial({
    name: 'membrane', color, roughness: 0.08, metalness: 0, transparent: true, opacity, depthWrite: false, side,
    iridescence: 1, iridescenceIOR: 1.3, iridescenceThicknessRange: [180, 620], clearcoat: 1, clearcoatRoughness: 0.04,
    emissive, emissiveMap: tex, emissiveIntensity: 1, envMapIntensity: 1.3,
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = jellyTime; sh.uniforms.uBreath = { value: breath }; sh.uniforms.uFres = { value: fres }; sh.uniforms.uVein = { value: vein };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uBreath;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xz *= 1.0 + uBreath * sin(uTime * 0.7 - position.y * 0.06);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFres; uniform float uVein;')
      .replace('#include <opaque_fragment>', /* glsl */`
        float ndv = abs(dot(normalize(vNormal), normalize(vViewPosition)));
        float fr = pow(max(1.0 - ndv, 0.0), 2.2);
        float vn = texture2D(emissiveMap, vEmissiveMapUv).r;
        vec3 film = 0.5 + 0.5 * cos(6.28318 * (fr * 1.2 + vec3(0.0, 0.33, 0.67) + 0.1));
        outgoingLight += film * fr * 0.18;
        diffuseColor.a = clamp(diffuseColor.a * (1.0 + vn * uVein) + fr * uFres, 0.0, 0.9);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'membrane';
  return m;
}

function tentacleMaterial(color, { additive = true, alpha = 0.5, sway = 1 } = {}) {
  return new THREE.ShaderMaterial({
    name: 'tentacles', transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false,
    uniforms: { uTime: jellyTime, uColor: { value: color }, uAlpha: { value: alpha }, uSway: { value: sway } },
    vertexShader: /* glsl */`
      attribute float aT; attribute float aSeed; attribute float aLen;
      uniform float uTime; uniform float uSway;
      varying float vT; varying float vSeed; varying float vLen; varying float vDist; varying float vEdge;
      void main(){
        vec3 p = position;
        float s = pow(max(aT, 0.0), 1.35);
        p.x += (sin(uTime * 0.42 + aSeed * 6.28 + aT * 3.5) * aLen * 0.05 + sin(uTime * 1.1 + aSeed * 21.0 + aT * 11.0) * 0.5) * s * uSway;
        p.z += (cos(uTime * 0.35 + aSeed * 9.1 + aT * 2.8) * aLen * 0.05 + cos(uTime * 0.9 + aSeed * 13.0 + aT * 9.0) * 0.5) * s * uSway;
        vT = aT; vSeed = aSeed; vLen = aLen;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vDist = -mv.z;
        vEdge = abs(normalize(normalMatrix * normal).z);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uColor; uniform float uAlpha; uniform float uTime;
      varying float vT; varying float vSeed; varying float vLen; varying float vDist; varying float vEdge;
      void main(){
        float beads = pow(max(0.0, sin(vT * vLen * 0.9 + vSeed * 40.0 - uTime * 0.6)), 24.0);
        float fade = (1.0 - smoothstep(0.7, 1.0, vT)) * smoothstep(0.0, 0.02, vT);
        float haze = exp(-vDist * 0.0012);
        vec3 c = uColor * (0.5 + 0.5 * vEdge + beads * 2.5);
        float a = (uAlpha * (0.3 + 0.7 * vEdge) + beads * 0.35) * fade * haze;
        gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

// N tentacles hanging from a ring under the bell: tapered thin tubes, swayed in the vertex shader
function tentacleGeometry({ n, rMin, rMax, yAt, lenMin, lenMax, radius, segs = 48, radial = 4, seed = 1, scale = 1 }) {
  const R = rng(seed);
  const pos = [], nor = [], at = [], as = [], al = [], idx = [];
  let base = 0;
  for (let k = 0; k < n; k++) {
    const a = R() * TAU, r = lerp(rMin, rMax, Math.sqrt(R())), len = lerp(lenMin, lenMax, R() ** 0.8), sd = R();
    const x0 = Math.sin(a) * r, z0 = Math.cos(a) * r, y0 = yAt(r);
    const drift = (R() - 0.5) * 0.25, rad = radius * (0.6 + R() * 0.8);
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, y = y0 - t * len;
      const cx = x0 + Math.sin(a) * t * len * drift * 0.3 + Math.sin(t * 6 + sd * 10) * t * 2 * scale, cz = z0 + Math.cos(a) * t * len * drift * 0.3 + Math.cos(t * 5 + sd * 7) * t * 2 * scale;
      const rr = rad * (1 - t * 0.85) * (1 + 0.35 * Math.max(0, Math.sin(t * len * 0.5)) ** 8);
      for (let j = 0; j <= radial; j++) {
        const b = (j / radial) * TAU, nx = Math.cos(b), nz = Math.sin(b);
        pos.push(cx + nx * rr, y, cz + nz * rr); nor.push(nx, 0, nz); at.push(t); as.push(sd); al.push(len);
      }
    }
    const W = radial + 1;
    for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) {
      const p = base + i * W + j; idx.push(p, p + W, p + 1, p + 1, p + W, p + W + 1);
    }
    base += (segs + 1) * W;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(at, 1));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(as, 1));
  g.setAttribute('aLen', new THREE.Float32BufferAttribute(al, 1));
  g.setIndex(idx);
  g.userData.indicesPer = segs * radial * 6;
  g.userData.count = n;
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -lenMax / 2, 0), lenMax + rMax);
  return g;
}

// frilly ribbon oral arms twisting down from the centre of the underside
function oralArmGeometry({ n, r0, y0, len, width, seed = 3 }) {
  const R = rng(seed);
  const pos = [], nor = [], at = [], as = [], al = [], idx = [];
  const nu = 8, nv = 90;
  let base = 0;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU + R() * 0.3, sd = R(), L = len * (0.8 + R() * 0.4);
    for (let j = 0; j <= nv; j++) {
      const t = j / nv, tw = a + t * 5 + sd * 3;
      const cx = Math.sin(a) * r0 * (1 - t * 0.6), cz = Math.cos(a) * r0 * (1 - t * 0.6);
      const w = width * (1 - t * 0.7) * (0.6 + 0.4 * Math.sin(t * 9 + sd * 5) ** 2);
      for (let i = 0; i <= nu; i++) {
        const u = i / nu - 0.5, ruffle = Math.sin(t * 70 + u * 8 + sd * 9) * 0.35 * Math.abs(u) * 2 * w * 0.5;
        const x = cx + Math.cos(tw) * u * w + Math.sin(tw) * ruffle, z = cz - Math.sin(tw) * u * w + Math.cos(tw) * ruffle;
        pos.push(x, y0 - t * L, z); nor.push(Math.sin(tw), 0, Math.cos(tw)); at.push(t); as.push(sd); al.push(L);
      }
    }
    const W = nu + 1;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = base + j * W + i; idx.push(p, p + W, p + 1, p + 1, p + W, p + W + 1); }
    base += (nv + 1) * W;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(at, 1));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(as, 1));
  g.setAttribute('aLen', new THREE.Float32BufferAttribute(al, 1));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/**
 * Build a jellyfish.
 * o: { scale, bellColor, bellEmissive, bodyColor, bodyEmissive, tentColor, tentacles, city, segs, seed }
 */
export function makeJellyfish(o) {
  const s = o.scale ?? 1, segs = o.segs ?? 128, R = rng(o.seed ?? 1);
  const group = new THREE.Group(); group.name = o.name || 'jellyfish';
  const veil = new THREE.Group(); group.add(veil);

  // bell: two passes (inside faces first, then outside) so the glassy layers sort cleanly
  const bellGeo = lathe(BELL, s, segs);
  const mk = (side) => membraneMaterial({ color: o.bellColor, emissive: o.bellEmissive, opacity: o.bellOpacity ?? 0.06, fres: o.fres ?? 0.5, side, breath: o.breath ?? 0.004, repeat: o.veinRepeat || [24, 4] });
  const bellIn = new THREE.Mesh(bellGeo, mk(THREE.BackSide)); bellIn.renderOrder = 1; bellIn.name = 'bellInside';
  const bellOut = new THREE.Mesh(bellGeo, mk(THREE.FrontSide)); bellOut.renderOrder = 5; bellOut.name = 'bellOutside';
  group.add(bellIn, bellOut);
  // radial canals: faint glowing meridian ribs over the bell, like a real jellyfish
  {
    const ribs = [], n = o.canals ?? 20;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU, pts = BELL.slice(0, -1).map(([r, y]) => new THREE.Vector3(Math.sin(a) * r * s * 1.003, y * s, Math.cos(a) * r * s * 1.003));
      pts.push(new THREE.Vector3(0, BELL[BELL.length - 1][1] * s, 0));
      ribs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.16 * s, 4));
    }
    const canalMat = new THREE.MeshBasicMaterial({ color: o.tentColor.clone().multiplyScalar(0.5), transparent: true, opacity: o.canalOpacity ?? 0.06, blending: THREE.AdditiveBlending, depthWrite: false, fog: true });
    const canals = new THREE.Mesh(mergeG(ribs), canalMat); canals.renderOrder = 4; canals.name = 'canals';
    group.add(canals);
  }

  // body: pearly mesoglea floor + underside, opaque
  const memb = membraneTexture(512).clone(); memb.repeat.set(24, 3); memb.needsUpdate = true;
  const bodyMat = new THREE.MeshPhysicalMaterial({
    name: 'mesoglea', color: o.bodyColor, roughness: 0.45, metalness: 0.05, sheen: 0.4, sheenColor: new THREE.Color(1, 0.7, 0.8), sheenRoughness: 0.5,
    clearcoat: 0.4, clearcoatRoughness: 0.3, envMapIntensity: 0.5, iridescence: 0.6, iridescenceThicknessRange: [200, 600],
    emissive: o.bodyEmissive, emissiveMap: memb, emissiveIntensity: 1,
  });
  const body = new THREE.Mesh(lathe(BODY, s, segs), bodyMat); body.receiveShadow = true; body.name = 'body';
  group.add(body);

  // rim: a rolled glowing margin with a necklace of light beads
  const rimMat = new THREE.MeshPhysicalMaterial({ color: o.bodyColor, roughness: 0.25, clearcoat: 1, sheen: 1, sheenColor: o.tentColor, emissive: o.bellEmissive.clone().multiplyScalar(0.8), iridescence: 1, iridescenceThicknessRange: [200, 700] });
  const rim = new THREE.Mesh(new THREE.TorusGeometry(44.9 * s, 0.75 * s, 12, segs), rimMat); rim.rotation.x = Math.PI / 2; rim.position.y = -6.9 * s;
  group.add(rim);
  const beadN = Math.round(96 * Math.min(1, s + 0.3));
  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry(0.42 * s, 10, 8), new THREE.MeshBasicMaterial({ color: o.tentColor.clone().multiplyScalar(1.8) }), beadN);
  const mtx = new THREE.Matrix4();
  for (let i = 0; i < beadN; i++) { const a = (i / beadN) * TAU; mtx.makeTranslation(Math.sin(a) * 45.4 * s, -7.7 * s, Math.cos(a) * 45.4 * s); beads.setMatrixAt(i, mtx); }
  group.add(beads);

  // stalk: translucent sheath with a glowing core and rings
  const stalkMat = membraneMaterial({ color: o.bellColor, emissive: o.bellEmissive.clone().multiplyScalar(1.4), opacity: 0.18, fres: 0.6, side: THREE.DoubleSide, breath: 0, repeat: [6, 12] });
  const stalk = new THREE.Mesh(lathe(STALK, s, 48), stalkMat); stalk.renderOrder = 3; stalk.name = 'stalk';
  const coreMat = new THREE.MeshBasicMaterial({ color: o.tentColor.clone().multiplyScalar(1.6) });
  const coreG = new THREE.CylinderGeometry(0.35 * s, 0.9 * s, 110 * s, 12); coreG.translate(0, -95 * s, 0);
  const core = new THREE.Mesh(coreG, coreMat);
  group.add(stalk, core);
  const ringMat = new THREE.MeshBasicMaterial({ color: o.tentColor.clone().multiplyScalar(2.0), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false });
  for (let y = -46; y > -146; y -= 11) {
    const f = (y + 37.5) / (-156 + 37.5), rr = lerp(6.2, 0.9, Math.pow(f, 0.9)) + 0.4;
    const t = new THREE.Mesh(new THREE.TorusGeometry(rr * s, 0.18 * s, 6, 40), ringMat); t.rotation.x = Math.PI / 2; t.position.y = y * s;
    group.add(t);
  }

  // tentacles + oral arms
  const yUnder = (r) => {
    // underside height at radius r (interpolate the BODY profile's lower half)
    const lower = BODY.slice(0, 8);
    for (let i = 0; i < lower.length - 1; i++) if (r >= lower[i][0] && r <= lower[i + 1][0]) return lerp(lower[i][1], lower[i + 1][1], (r - lower[i][0]) / (lower[i + 1][0] - lower[i][0])) * s - 0.3 * s;
    return -8 * s;
  };
  const tg = tentacleGeometry({ n: o.tentacles ?? 160, rMin: 26 * s, rMax: 44 * s, yAt: (r) => yUnder(r / s), lenMin: 70 * s, lenMax: 200 * s, radius: 0.22 * s, seed: (o.seed ?? 1) + 10, scale: s });
  const tentacles = new THREE.Mesh(tg, tentacleMaterial(o.tentColor, { alpha: o.tentAlpha ?? 0.16, sway: 1 }));
  tentacles.renderOrder = 2; tentacles.frustumCulled = false; tentacles.name = 'tentacles';
  const ag = oralArmGeometry({ n: o.arms ?? 5, r0: 9 * s, y0: -30 * s, len: 95 * s, width: 7 * s, seed: (o.seed ?? 1) + 20 });
  const arms = new THREE.Mesh(ag, tentacleMaterial(o.tentColor.clone().lerp(o.bellColor, 0.4), { alpha: 0.16, sway: 0.6 }));
  arms.renderOrder = 2; arms.frustumCulled = false; arms.name = 'oralArms';
  group.add(tentacles, arms);

  // a tiny glowing city for distant jellyfish
  if (o.city) group.add(miniCity(s, R, o));

  const api = {
    group, bellIn, bellOut, body, tentacles, arms,
    setTentacleFraction(f) { const n = Math.max(8, Math.round(tg.userData.count * f)); tg.setDrawRange(0, n * tg.userData.indicesPer); },
  };
  return api;
}

function miniCity(s, R, o) {
  const g = new THREE.Group(); g.name = 'miniCity';
  const domeMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.75, 0.6, 0.55), roughness: 0.35, metalness: 0.4, emissive: new THREE.Color(0.25, 0.12, 0.06) });
  const spireMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.85, 0.8, 0.9), roughness: 0.3, metalness: 0.5, emissive: o.bellEmissive.clone().multiplyScalar(0.3) });
  const nD = 46, nS = 18, nL = 120;
  const domes = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 8, 0, TAU, 0, Math.PI / 2), domeMat, nD);
  const spires = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 8).translate(0, 0.5, 0), spireMat, nS);
  const lights = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 1.6, 0.6) }), nL);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
  const place = (rMax) => { const a = R() * TAU, r = Math.sqrt(R()) * rMax; return p.set(Math.sin(a) * r, FLOOR_Y * s, Math.cos(a) * r); };
  for (let i = 0; i < nD; i++) { place(34 * s); const k = (1.5 + R() * 4) * s * (1 - p.length() / (40 * s) * 0.5); sc.set(k, k * (1.2 + R() * 0.8), k); m.compose(p, q, sc); domes.setMatrixAt(i, m); }
  for (let i = 0; i < nS; i++) { place(22 * s); const k = (0.8 + R() * 1.2) * s; sc.set(k, (8 + R() * 22) * s, k); m.compose(p, q, sc); spires.setMatrixAt(i, m); }
  for (let i = 0; i < nL; i++) { place(36 * s); p.y += R() * 10 * s; const k = (0.18 + R() * 0.2) * s; sc.set(k, k, k); m.compose(p, q, sc); lights.setMatrixAt(i, m); }
  g.add(domes, spires, lights);
  return g;
}

// the main jellyfish around the platform + distant ones drifting
export function buildJellyfish({ distant = 4 } = {}) {
  const main = makeJellyfish({
    name: 'mainJelly', scale: 1, seed: 1, segs: 160, tentacles: 150, arms: 6, tentAlpha: 0.09,
    bellColor: new THREE.Color(1.0, 0.86, 0.92), bellEmissive: new THREE.Color(0.2, 0.1, 0.16), bellOpacity: 0.04, fres: 0.42,
    bodyColor: new THREE.Color(0.4, 0.2, 0.3), bodyEmissive: new THREE.Color(0.6, 0.18, 0.34), tentColor: new THREE.Color(1.0, 0.6, 0.8),
  });
  const far = [
    { pos: [-210, 18, -330], scale: 0.8, bell: [0.55, 0.95, 0.95], em: [0.12, 0.45, 0.5], body: [0.45, 0.72, 0.7], tent: [0.6, 1.0, 0.95], yaw: 0.4 },
    { pos: [300, 10, -470], scale: 0.85, bell: [1.0, 0.72, 0.86], em: [0.5, 0.2, 0.35], body: [0.9, 0.6, 0.66], tent: [1.0, 0.7, 0.85], yaw: 1.3 },
    { pos: [-900, 80, -1300], scale: 1.25, bell: [0.82, 0.72, 1.0], em: [0.3, 0.2, 0.55], body: [0.7, 0.6, 0.85], tent: [0.85, 0.75, 1.0], yaw: 2.1 },
    { pos: [820, 140, -260], scale: 0.45, bell: [1.0, 0.85, 0.7], em: [0.5, 0.3, 0.15], body: [0.9, 0.7, 0.55], tent: [1.0, 0.85, 0.65], yaw: 0.2 },
    { pos: [-620, -60, 380], scale: 0.6, bell: [0.6, 0.85, 1.0], em: [0.15, 0.3, 0.55], body: [0.55, 0.65, 0.85], tent: [0.7, 0.9, 1.0], yaw: 0.8 },
  ].slice(0, distant).map((d, i) => {
    const j = makeJellyfish({
      name: 'farJelly' + i, scale: d.scale, seed: 30 + i * 7, segs: 72, tentacles: 90, arms: 4, city: true, breath: 0.012, canalOpacity: 0.2, tentAlpha: 0.22,
      bellColor: new THREE.Color(...d.bell), bellEmissive: new THREE.Color(...d.em).multiplyScalar(1.6), bellOpacity: 0.16, fres: 0.75, veinRepeat: [14, 3],
      bodyColor: new THREE.Color(...d.body), bodyEmissive: new THREE.Color(...d.em).multiplyScalar(0.8), tentColor: new THREE.Color(...d.tent),
    });
    j.group.position.set(...d.pos); j.group.rotation.y = d.yaw;
    j.base = new THREE.Vector3(...d.pos); j.phase = i * 1.7;
    return j;
  });
  const group = new THREE.Group(); group.name = 'jellyfish';
  group.add(main.group, ...far.map((f) => f.group));
  return {
    group, main, far,
    setTentacleFraction(f) { main.setTentacleFraction(f); far.forEach((j) => j.setTentacleFraction(f)); },
    update(t) {
      jellyTime.value = t;
      for (const j of far) {
        // slow drift and a gentle pulse-bob
        j.group.position.set(j.base.x + Math.sin(t * 0.03 + j.phase) * 20, j.base.y + Math.sin(t * 0.25 + j.phase) * 3.5, j.base.z + Math.cos(t * 0.025 + j.phase) * 15);
        j.group.rotation.y += 0.0004;
      }
    },
  };
}
