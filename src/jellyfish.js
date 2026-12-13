// Giant flying jellyfish. The main one carries the district: a huge translucent veined bell arches
// over the platform, a pearly mesoglea body forms the floor and underside, a glowing stalk hangs below,
// and long glittering tentacles and frilly oral arms trail down into the clouds.
// Distant jellyfish use the same builder at a smaller scale with tiny glowing cities inside.
import * as THREE from 'three';
import { rng, lerp, clamp, mergeGeometries as mergeG } from './util.js';
import { membraneTexture, bellNetTexture } from './materials/textures.js';
import { fakeFilm } from './materials/chitin.js';

const TAU = Math.PI * 2;
const BELL = [[44.5, -6.5], [47, 1], [47.5, 10], [45, 21], [39, 31], [30, 39], [18, 45], [7, 48], [0, 49]];
const BODY = [[0, -38], [6, -36], [12, -31], [22, -25], [33, -19], [41, -13], [45, -8.2], [45.2, -6.8], [44, -6.2], [40, -8.4], [30, -9.5], [15, -9.8], [0, -9.8]];
const STALK = [[0, -156], [0.7, -154], [1.8, -140], [2.8, -112], [3.6, -82], [4.6, -52], [6.2, -37.5]];

export const BELL_PROFILE = BELL;
export const FLOOR_Y = -9.6;
// height of the jellyfish floor (the top of the body) at distance d from the centre, for jelly scale 1
const FLOOR_PTS = BODY.slice(BODY.findIndex(([r, y]) => r === 44 && y === -6.2)).reverse(); // centre -> rim
export function floorAt(d) {
  if (d <= FLOOR_PTS[0][0]) return FLOOR_PTS[0][1];
  for (let i = 0; i < FLOOR_PTS.length - 1; i++) {
    const [r0, y0] = FLOOR_PTS[i], [r1, y1] = FLOOR_PTS[i + 1];
    if (d <= r1) return lerp(y0, y1, (d - r0) / (r1 - r0));
  }
  return FLOOR_PTS[FLOOR_PTS.length - 1][1];
}

const lathe = (pts, s, segs) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r * s + 1e-4, y * s)), segs);

export const jellyTime = { value: 0 };

// round 11: the bell pulse. uPulse = how far the bell is contracted (a fraction of its radius, already scaled by the
// jelly's rhythm and the Reduce-motion setting); uPulseS = the jellyfish's scale (the weights are in scale-1 metres).
// The walls draw in most from a little above the floor to two-thirds of the way up, less toward the crown, which
// lifts a little; nothing moves at the floor (the rim, the town, the streets) and nothing moves round a doorway
// (the weight fades to zero within ~3 hole radii, so a tunnel mouth never changes size or tears).
// round 12: a bell holds up to MAX_HOLES doorways (the hub has five, every other jelly three)
export const MAX_HOLES = 5;
const PULSE_DECL = `uniform float uPulse; uniform float uPulseS; uniform vec4 uHoles[${MAX_HOLES}];`;
const PULSE_GLSL = /* glsl */`
  if (uPulse > 0.0) {
    float yN = position.y / uPulseS;
    float pw = smoothstep(-6.0, 6.0, yN) * (1.0 - 0.45 * smoothstep(24.0, 49.0, yN));
    for (int i = 0; i < ${MAX_HOLES}; i++) if (uHoles[i].w > 0.0) pw *= smoothstep(uHoles[i].w * 1.4, uHoles[i].w * 3.4, distance(position, uHoles[i].xyz));
    transformed.xz *= 1.0 - uPulse * pw;
    transformed.y += uPulse * 0.55 * smoothstep(6.0, 49.0, yN) * position.y;
  }`;

// holes: up to MAX_HOLES round doorways cut through the membrane (tunnel entrances), as vec4(x, y, z, radius)
// in the mesh's own space; radius 0 = no hole
export function membraneMaterial({ color, emissive, opacity = 0.07, fres = 0.5, repeat = [18, 5], side = THREE.FrontSide, breath = 0.004, vein = 2.5, net = false, glow = 0, height = 49, holes = null, silver = 0, veinTint = null, pulse = null }) {
  const tex = (net ? bellNetTexture(512) : membraneTexture(512)).clone(); tex.repeat.set(...repeat); tex.needsUpdate = true;
  const m = new THREE.MeshPhysicalMaterial({
    name: 'membrane', color, roughness: 0.08, metalness: 0, transparent: true, opacity, depthWrite: false, side,
    iridescence: 1, iridescenceIOR: 1.3, iridescenceThicknessRange: [180, 620],
    emissive, emissiveMap: tex, emissiveIntensity: 1, envMapIntensity: 1.3,
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = jellyTime; sh.uniforms.uBreath = { value: breath }; sh.uniforms.uFres = { value: fres }; sh.uniforms.uVein = { value: vein };
    sh.uniforms.uGlow = { value: glow }; sh.uniforms.uH = { value: height }; sh.uniforms.uSilver = { value: silver }; sh.uniforms.uVeinTint = { value: veinTint || new THREE.Color(0.78, 0.8, 0.95) };
    sh.uniforms.uHoles = m.userData.holes;
    // round 11: the bell's pulse (0 for every other membrane: lappets, stalk, tunnels)
    sh.uniforms.uPulse = pulse ? pulse.pulse : { value: 0 }; sh.uniforms.uPulseS = pulse ? pulse.scale : { value: 1 };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uBreath; varying float vH; varying float vAz; varying vec3 vLocal;\n' + PULSE_DECL)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.xz *= 1.0 + uBreath * sin(uTime * 0.7 - position.y * 0.06);\n' + PULSE_GLSL + '\nvH = position.y; vAz = atan(position.x, position.z); vLocal = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFres; uniform float uVein; uniform float uGlow; uniform float uH; uniform float uTime; uniform float uSilver; uniform vec3 uVeinTint; varying float vH; varying float vAz; varying vec3 vLocal; uniform vec4 uHoles[' + MAX_HOLES + '];')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        for (int i = 0; i < ${MAX_HOLES}; i++) { float hd = distance(vLocal, uHoles[i].xyz); if (hd < uHoles[i].w) discard; }`)
      .replace('#include <opaque_fragment>', /* glsl */`
        float ndv = abs(dot(normalize(vNormal), normalize(vViewPosition)));
        float fr = pow(max(1.0 - ndv, 0.0), 2.2);
        float vn = texture2D(emissiveMap, vEmissiveMapUv).r;
        float h = clamp(vH / uH, 0.0, 1.0);
        float ph = fr * 1.2 + h * 0.8 + 0.15 * sin(vAz * 3.0 + uTime * 0.15) + 0.1;
        vec3 film = 0.5 + 0.5 * cos(6.28318 * (ph + vec3(0.0, 0.33, 0.67)));
        outgoingLight += film * fr * (0.18 + uGlow * 0.5);
        // pearly glow: gold near the rim, rose toward the crown, carried by the vein net
        vec3 pearl = mix(vec3(1.0, 0.72, 0.38), vec3(1.0, 0.5, 0.78), smoothstep(0.1, 0.8, h));
        pearl = mix(pearl, vec3(0.75, 0.85, 1.0), 0.25 * (0.5 + 0.5 * sin(vAz * 5.0 - h * 7.0 + uTime * 0.2)));
        pearl = mix(pearl, pearl * diffuse * 1.35, uGlow > 0.7 ? 0.9 : 0.55);
        // a 'silver' bell (round 8, the temple): veins cool silver, the film between them tinted by the bell colour
        pearl = mix(pearl, uVeinTint, uSilver);
        outgoingLight = mix(outgoingLight, outgoingLight * diffuse * 1.6, uSilver * (1.0 - vn) * 0.6);
        outgoingLight += pearl * uGlow * (vn * 0.75 + 0.14 + 0.35 * smoothstep(0.75, 1.0, h));
        diffuseColor.a = clamp(diffuseColor.a * (1.0 + vn * uVein) + fr * uFres + uGlow * vn * 0.12, 0.0, 0.9);
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'membrane';
  m.userData.holes = { value: Array.from({ length: MAX_HOLES }, () => new THREE.Vector4(0, 0, 0, 0)) };
  if (holes) holes.forEach((h, i) => m.userData.holes.value[i].copy(h));
  return m;
}

function tentacleMaterial(color, { additive = true, alpha = 0.5, sway = 1, motion = null } = {}) {
  return new THREE.ShaderMaterial({
    name: 'tentacles', transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, fog: false,
    uniforms: { uTime: jellyTime, uColor: { value: color }, uAlpha: { value: alpha }, uSway: { value: sway }, uPulseLag: motion ? motion.pulseLag : { value: 0 }, uBobVel: motion ? motion.bobVel : { value: 0 }, uTentS: motion ? motion.scale : { value: 1 } },
    vertexShader: /* glsl */`
      attribute float aT; attribute float aSeed; attribute float aLen;
      uniform float uTime; uniform float uSway; uniform float uPulseLag; uniform float uBobVel; uniform float uTentS;
      varying float vT; varying float vSeed; varying float vLen; varying float vDist; varying float vEdge;
      void main(){
        vec3 p = position;
        float s = pow(max(aT, 0.0), 1.35);
        p.x += (sin(uTime * 0.42 + aSeed * 6.28 + aT * 3.5) * aLen * 0.05 + sin(uTime * 1.1 + aSeed * 21.0 + aT * 11.0) * 0.5) * s * uSway;
        p.z += (cos(uTime * 0.35 + aSeed * 9.1 + aT * 2.8) * aLen * 0.05 + cos(uTime * 0.9 + aSeed * 13.0 + aT * 9.0) * 0.5) * s * uSway;
        // round 11: a beat after the bell contracts the strands draw in and lift a touch; as the jelly rises they trail
        p.xz *= 1.0 - 0.05 * uPulseLag * s;
        p.y += (1.6 * uPulseLag * s - 1.4 * uBobVel * s) * uTentS;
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
function oralArmGeometry({ n, r0, y0, len, width, seed = 3, nv = 90 }) {
  const R = rng(seed);
  const pos = [], nor = [], at = [], as = [], al = [], idx = [];
  const nu = 8;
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

// one rounded lappet: a curved tongue of membrane hanging and flaring out from the rim
function gridLappet(a0, da, s) {
  const nu = 10, nv = 6, pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, w = Math.sqrt(Math.max(0, 1 - v * v * 0.92));
    const a = a0 + da * 0.5 + (u - 0.5) * da * 0.96 * w;
    const r = (45.1 + v * 2.4 + Math.sin(u * Math.PI) * 0.2) * s, y = (-7.2 - v * 4.2 + v * v * 1.2) * s;
    pos.push(Math.sin(a) * r, y, Math.cos(a) * r); uv.push(u, v);
  }
  const W = nu + 1;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const p = j * W + i; idx.push(p, p + W, p + 1, p + 1, p + W, p + W + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g.toNonIndexed();
}

/**
 * Build a jellyfish.
 * o: { scale, bellColor, bellEmissive, bodyColor, bodyEmissive, tentColor, tentacles, city, segs, seed }
 */
export function makeJellyfish(o) {
  const s = o.scale ?? 1, segs = o.segs ?? 128, R = rng(o.seed ?? 1);
  const group = new THREE.Group(); group.name = o.name || 'jellyfish';
  const veil = new THREE.Group(); group.add(veil);
  // round 11: this jellyfish's movement uniforms (shared by its bell, canals, tentacles and oral arms)
  const MU = { pulse: { value: 0 }, pulseLag: { value: 0 }, bobVel: { value: 0 }, scale: { value: s } };

  // bell: two passes (inside faces first, then outside) so the glassy layers sort cleanly
  const bellGeo = lathe(BELL, s, segs);
  const mk = (side) => membraneMaterial({ color: o.bellColor, emissive: o.bellEmissive, opacity: o.bellOpacity ?? 0.06, fres: o.fres ?? 0.5, side, breath: o.breath ?? 0.004, repeat: o.veinRepeat || [24, 4], net: o.net ?? false, glow: o.glow ?? 0, vein: o.vein ?? 2.5, height: 49 * s, silver: o.silver ?? 0, veinTint: o.veinTint ?? null, pulse: MU });
  const bellIn = new THREE.Mesh(bellGeo, mk(THREE.BackSide)); bellIn.renderOrder = 1; bellIn.name = 'bellInside';
  const bellOut = new THREE.Mesh(bellGeo, mk(THREE.FrontSide)); bellOut.renderOrder = 5; bellOut.name = 'bellOutside';
  group.add(bellIn, bellOut);
  // radial canals: faint glowing meridian ribs over the bell, like a real jellyfish
  {
    const ribs = [], n = o.canals ?? 20;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU, pts = BELL.slice(0, -1).map(([r, y]) => new THREE.Vector3(Math.sin(a) * r * s * 1.003, y * s, Math.cos(a) * r * s * 1.003));
      pts.push(new THREE.Vector3(0, BELL[BELL.length - 1][1] * s, 0));
      ribs.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), o.canalSegs ?? 48, (o.canalWidth ?? 0.16) * s, 4));
    }
    // ring canals: a few glowing hoops round the bell (the "net" reads at any distance)
    for (const tt of o.rings ?? []) {
      const i = Math.floor(tt * (BELL.length - 1)), f = tt * (BELL.length - 1) - i, [r0, y0] = BELL[i], [r1, y1] = BELL[Math.min(i + 1, BELL.length - 1)];
      const r = lerp(r0, r1, f) * s * 1.004, y = lerp(y0, y1, f) * s;
      const ring = new THREE.TorusGeometry(r, (o.canalWidth ?? 0.16) * s * 0.8, 4, o.canalSegs ? o.canalSegs * 2 : 128); ring.rotateX(Math.PI / 2); ring.translate(0, y, 0);
      ribs.push(ring);
    }
    const canalMat = new THREE.MeshBasicMaterial({ color: o.tentColor.clone().multiplyScalar(0.5), transparent: true, opacity: o.canalOpacity ?? 0.06, blending: THREE.AdditiveBlending, depthWrite: false, fog: true });
    // the canals lie on the bell, so they pulse with it (same weights, same doorway fade)
    canalMat.onBeforeCompile = (sh) => {
      sh.uniforms.uPulse = MU.pulse; sh.uniforms.uPulseS = MU.scale; sh.uniforms.uHoles = bellOut.material.userData.holes;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + PULSE_DECL).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + PULSE_GLSL);
    };
    canalMat.customProgramCacheKey = () => 'canalPulse';
    const canals = new THREE.Mesh(mergeG(ribs), canalMat); canals.renderOrder = 4; canals.name = 'canals';
    group.add(canals);
  }

  // body: pearly mesoglea floor + underside, opaque
  const memb = membraneTexture(512).clone(); memb.repeat.set(24, 3); memb.needsUpdate = true;
  const bodyMat = fakeFilm(new THREE.MeshStandardMaterial({
    name: 'mesoglea', color: o.bodyColor, roughness: 0.45, metalness: 0.05, envMapIntensity: 0.6,
    emissive: o.bodyEmissive, emissiveMap: memb, emissiveIntensity: 1,
  }), 0.45, { scale: 1.3, sheen: new THREE.Color(0.26, 0.15, 0.2) });
  const body = new THREE.Mesh(lathe(BODY, s, segs), bodyMat); body.receiveShadow = true; body.name = 'body';
  group.add(body);

  // rim: a rolled glowing margin with a necklace of light beads
  const rimMat = fakeFilm(new THREE.MeshStandardMaterial({ name: 'jellyRim', color: o.bodyColor, roughness: 0.2, emissive: o.bellEmissive.clone().multiplyScalar(0.8) }), 0.9);
  const rimR = o.rimThick ?? 0.75;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(45.0 * s, rimR * s, o.city ? 8 : 14, segs), rimMat); rim.rotation.x = Math.PI / 2; rim.position.y = -6.9 * s;
  group.add(rim);
  // the bell margin: a ring of scalloped translucent lappets hanging from the rim (like a real medusa)
  if (o.lappets) {
    const n = o.lappets, lap = [];
    for (let k = 0; k < n; k++) {
      const a0 = (k / n) * TAU, da = TAU / n;
      lap.push(gridLappet(a0, da, s));
    }
    const lapMat = membraneMaterial({ color: o.bellColor, emissive: o.bellEmissive.clone().multiplyScalar(1.5), opacity: 0.22, fres: 0.6, side: THREE.DoubleSide, breath: 0, repeat: [n / 2, 1], net: true, glow: (o.glow ?? 0) * 1.3, vein: 2.5, height: 49 * s, silver: o.silver ?? 0, veinTint: o.veinTint ?? null });
    const lappets = new THREE.Mesh(mergeG(lap), lapMat); lappets.renderOrder = 3; lappets.name = 'lappets';
    group.add(lappets);
  }
  const beadN = Math.round(96 * Math.min(1, s + 0.3));
  const beads = new THREE.InstancedMesh(new THREE.SphereGeometry((o.beadSize ?? 0.42) * s, o.city ? 6 : 8, o.city ? 4 : 6), new THREE.MeshBasicMaterial({ color: o.tentColor.clone().multiplyScalar(1.8) }), beadN);
  const mtx = new THREE.Matrix4();
  for (let i = 0; i < beadN; i++) { const a = (i / beadN) * TAU; mtx.makeTranslation(Math.sin(a) * 45.4 * s, -7.7 * s, Math.cos(a) * 45.4 * s); beads.setMatrixAt(i, mtx); }
  group.add(beads);

  // stalk: translucent sheath with a glowing core and rings
  const stalkMat = membraneMaterial({ color: o.bellColor, emissive: o.bellEmissive.clone().multiplyScalar(1.4), opacity: 0.18, fres: 0.6, side: THREE.DoubleSide, breath: 0, repeat: [6, 12] });
  const stalk = new THREE.Mesh(lathe(STALK, s, 48), stalkMat); stalk.renderOrder = 3; stalk.name = 'stalk';
  const coreMat = new THREE.MeshBasicMaterial({ color: o.tentColor.clone().multiplyScalar(1.6) });
  const coreG = new THREE.CylinderGeometry(0.35 * s, 0.9 * s, 110 * s, 12); coreG.translate(0, -95 * s, 0);
  const core = new THREE.Mesh(coreG, coreMat); core.name = 'stalkCore';
  group.add(stalk, core);
  const ringMat = new THREE.MeshBasicMaterial({ color: o.tentColor.clone().multiplyScalar(2.0), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false });
  const ringGeos = [];
  for (let y = -46; y > -146; y -= 11) {
    const f = (y + 37.5) / (-156 + 37.5), rr = lerp(6.2, 0.9, Math.pow(f, 0.9)) + 0.4;
    const t = new THREE.TorusGeometry(rr * s, 0.18 * s, 6, 40); t.rotateX(Math.PI / 2); t.translate(0, y * s, 0);
    ringGeos.push(t);
  }
  const stalkRings = new THREE.Mesh(mergeG(ringGeos), ringMat); stalkRings.name = 'stalkRings';
  group.add(stalkRings);

  // tentacles + oral arms
  const yUnder = (r) => {
    // underside height at radius r (interpolate the BODY profile's lower half)
    const lower = BODY.slice(0, 8);
    for (let i = 0; i < lower.length - 1; i++) if (r >= lower[i][0] && r <= lower[i + 1][0]) return lerp(lower[i][1], lower[i + 1][1], (r - lower[i][0]) / (lower[i + 1][0] - lower[i][0])) * s - 0.3 * s;
    return -8 * s;
  };
  const tg = tentacleGeometry({ n: o.tentacles ?? 160, rMin: 26 * s, rMax: 44 * s, yAt: (r) => yUnder(r / s), lenMin: 70 * s, lenMax: 200 * s, radius: 0.22 * s, seed: (o.seed ?? 1) + 10, scale: s, segs: o.tentSegs ?? 48, radial: o.tentRadial ?? 4 });
  const tentacles = new THREE.Mesh(tg, tentacleMaterial(o.tentColor, { alpha: o.tentAlpha ?? 0.16, sway: 1, motion: MU }));
  tentacles.renderOrder = 2; tentacles.frustumCulled = false; tentacles.name = 'tentacles';
  const ag = oralArmGeometry({ n: o.arms ?? 5, r0: 9 * s, y0: -30 * s, len: 95 * s, width: 7 * s, seed: (o.seed ?? 1) + 20, nv: o.city ? 40 : 90 });
  const arms = new THREE.Mesh(ag, tentacleMaterial(o.tentColor.clone().lerp(o.bellColor, 0.4), { alpha: 0.16, sway: 0.6, motion: MU }));
  arms.renderOrder = 2; arms.frustumCulled = false; arms.name = 'oralArms';
  group.add(tentacles, arms);

  // a tiny glowing city for distant jellyfish
  if (o.city) group.add(miniCity(s, R, o));

  const api = {
    group, bellIn, bellOut, body, tentacles, arms, city: group.getObjectByName('miniCity'),
    setTentacleFraction(f) { const n = Math.max(8, Math.round(tg.userData.count * f)); tg.setDrawRange(0, n * tg.userData.indicesPer); },
    /** round 11: pulse = bell contraction (fraction of the radius), pulseLag 0..1 (tentacles), bobVel m/s */
    setMotion(pulse, pulseLag, bobVel = 0) { MU.pulse.value = pulse; MU.pulseLag.value = pulseLag; MU.bobVel.value = bobVel; },
    /** cut a round doorway through the bell (i = 0 .. MAX_HOLES - 1; position in the jellyfish's own space) */
    setHole(i, pos, radius) {
      if (i >= MAX_HOLES) throw new Error(`a bell holds at most ${MAX_HOLES} doorways`); for (const b of [bellIn, bellOut]) b.material.userData.holes.value[i].set(pos.x, pos.y, pos.z, radius); },
  };
  return api;
}

function miniCity(s, R, o) {
  const g = new THREE.Group(); g.name = 'miniCity';
  const domeMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.75, 0.6, 0.55), roughness: 0.35, metalness: 0.4, emissive: new THREE.Color(0.25, 0.12, 0.06) });
  const spireMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.85, 0.8, 0.9), roughness: 0.3, metalness: 0.5, emissive: o.bellEmissive.clone().multiplyScalar(0.3) });
  const nD = 46, nS = 18, nL = 120;
  const domes = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 5, 0, TAU, 0, Math.PI / 2), domeMat, nD);
  const spires = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0), spireMat, nS);
  const lights = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.0, 1.6, 0.6) }), nL);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3();
  const place = (rMax) => { const a = R() * TAU, r = Math.sqrt(R()) * rMax; return p.set(Math.sin(a) * r, FLOOR_Y * s, Math.cos(a) * r); };
  for (let i = 0; i < nD; i++) { place(34 * s); const k = (1.5 + R() * 4) * s * (1 - p.length() / (40 * s) * 0.5); sc.set(k, k * (1.2 + R() * 0.8), k); m.compose(p, q, sc); domes.setMatrixAt(i, m); }
  for (let i = 0; i < nS; i++) { place(22 * s); const k = (0.8 + R() * 1.2) * s; sc.set(k, (8 + R() * 22) * s, k); m.compose(p, q, sc); spires.setMatrixAt(i, m); }
  for (let i = 0; i < nL; i++) { place(36 * s); p.y += R() * 10 * s; const k = (0.18 + R() * 0.2) * s; sc.set(k, k, k); m.compose(p, q, sc); lights.setMatrixAt(i, m); }
  g.add(domes, spires, lights);
  return g;
}

// the jellyfish that carries a town (used by buildJelly in src/jelly.js); theme = its colours
export function makeTownJelly(theme, { name = 'mainJelly', seed = 1 } = {}) {
  return makeJellyfish({
    name, scale: 1, seed, segs: 160, tentacles: 150, arms: 6, tentAlpha: 0.12,
    net: true, glow: 0.45, vein: 4.5, veinRepeat: [16, 3], canals: 24, canalOpacity: 0.22, canalWidth: 0.22, rings: [0.22, 0.45, 0.68],
    lappets: 64, rimThick: 1.25, beadSize: 0.5, bellOpacity: 0.07, fres: 0.75,
    ...theme,
  });
}

// far-away stand-in jellyfish drifting in the distance (tiny glowing cities, light tentacles)
// round 8: three moved further out, clear of the ring of six town jellies (one sat where jelly 6 goes)
export function buildBackdropJellies({ distant = 4 } = {}) {
  const far = [
    { pos: [-430, 40, -600], scale: 1.35, bell: [0.35, 0.9, 0.92], em: [0.12, 0.45, 0.5], body: [0.45, 0.72, 0.7], tent: [0.6, 1.0, 0.95], yaw: 0.4 },
    { pos: [560, 30, -640], scale: 1.45, bell: [1.0, 0.55, 0.8], em: [0.5, 0.2, 0.35], body: [0.9, 0.6, 0.66], tent: [1.0, 0.7, 0.85], yaw: 1.3 },
    { pos: [-760, 110, -1050], scale: 2.4, bell: [0.7, 0.55, 1.0], em: [0.3, 0.2, 0.55], body: [0.7, 0.6, 0.85], tent: [0.85, 0.75, 1.0], yaw: 2.1 },
    { pos: [560, 120, -200], scale: 1.0, bell: [1.0, 0.85, 0.7], em: [0.5, 0.3, 0.15], body: [0.9, 0.7, 0.55], tent: [1.0, 0.85, 0.65], yaw: 0.2 },
    // (round 10: the fifth backdrop jelly, at (-1000, 10, 420), went: it hung 470 m from the Hatchery Garden and read as a seventh ring jelly)
  ].slice(0, distant).map((d, i) => {
    const j = makeJellyfish({
      name: 'farJelly' + i, scale: d.scale, seed: 30 + i * 7, segs: 48, tentacles: 60, tentSegs: 14, tentRadial: 3, arms: 4, city: true, breath: 0.012, canalOpacity: 0.35, canalWidth: 0.3, canalSegs: 16, tentAlpha: 0.26,
      net: true, glow: 0.9, vein: 3, rings: [0.3, 0.6], lappets: 24, rimThick: 1.1,
      bellColor: new THREE.Color(...d.bell), bellEmissive: new THREE.Color(...d.em).multiplyScalar(1.8), bellOpacity: 0.2, fres: 0.85, veinRepeat: [10, 2],
      bodyColor: new THREE.Color(...d.body), bodyEmissive: new THREE.Color(...d.em).multiplyScalar(0.8), tentColor: new THREE.Color(...d.tent),
    });
    j.group.position.set(...d.pos); j.group.rotation.y = d.yaw;
    // round 9: 600 m+ away the stalk's glow rings, its core and the rim beads are a pixel or two: not drawn (15 draw calls)
    for (const n of ['stalkRings', 'stalkCore']) { const o = j.group.getObjectByName(n); if (o) o.visible = false; }
    j.group.traverse((o) => { if (o.isInstancedMesh && o.parent === j.group) o.visible = false; });
    j.base = new THREE.Vector3(...d.pos); j.phase = i * 1.7; j.scale = d.scale;
    return j;
  });
  const group = new THREE.Group(); group.name = 'backdropJellies';
  group.add(...far.map((f) => f.group));
  return {
    group, far,
    setTentacleFraction(f) { far.forEach((j) => j.setTentacleFraction(f)); },
    // hide the costly bits (tentacles, arms, mini cities) while you're indoors
    setIndoors(inside) { for (const j of far) { j.tentacles.visible = j.arms.visible = !inside; if (j.city) j.city.visible = !inside; } },
    update(t, motion = null) {
      jellyTime.value = t;
      for (const [i, j] of far.entries()) {
        if (motion) { const m = motion.backdrop(i); j.setMotion(m.pulse, m.pulseLag); }
        // slow drift and a gentle pulse-bob
        j.group.position.set(j.base.x + Math.sin(t * 0.03 + j.phase) * 20, j.base.y + Math.sin(t * 0.25 + j.phase) * 3.5, j.base.z + Math.cos(t * 0.025 + j.phase) * 15);
        j.group.rotation.y += 0.0004;
      }
    },
  };
}

// glowing tendrils hanging from any edge (e.g. under the street platform), same swaying shader as tentacles
export function makeTendrils({ n, center, rMin, rMax, y0, lenMin, lenMax, radius = 0.06, color, alpha = 0.35, seed = 5 }) {
  const g = tentacleGeometry({ n, rMin, rMax, yAt: () => y0, lenMin, lenMax, radius, segs: 24, radial: 3, seed, scale: 0.15 });
  const m = new THREE.Mesh(g, tentacleMaterial(color, { alpha, sway: 0.5 }));
  m.position.copy(center); m.frustumCulled = false; m.renderOrder = 2; m.name = 'tendrils';
  return m;
}

/** glowing tendrils hanging from given anchor points (e.g. under a tunnel), same swaying shader */
export function makeTendrilsAt(anchors, { lenMin = 1.5, lenMax = 5, radius = 0.05, color, alpha = 0.35, seed = 9, segs = 20 } = {}) {
  const R = rng(seed);
  const pos = [], nor = [], at = [], as = [], al = [], idx = [], radial = 3, W = radial + 1;
  let base = 0;
  for (const a of anchors) {
    const len = lerp(lenMin, lenMax, R() ** 0.8), sd = R(), rad = radius * (0.6 + R() * 0.8);
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, y = a.y - t * len;
      const cx = a.x + Math.sin(t * 6 + sd * 10) * t * 0.3, cz = a.z + Math.cos(t * 5 + sd * 7) * t * 0.3;
      const rr = rad * (1 - t * 0.85);
      for (let j = 0; j <= radial; j++) { const b = (j / radial) * TAU, nx = Math.cos(b), nz = Math.sin(b); pos.push(cx + nx * rr, y, cz + nz * rr); nor.push(nx, 0, nz); at.push(t); as.push(sd); al.push(len); }
    }
    for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) { const p = base + i * W + j; idx.push(p, p + W, p + 1, p + 1, p + W, p + W + 1); }
    base += (segs + 1) * W;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aT', new THREE.Float32BufferAttribute(at, 1));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(as, 1));
  g.setAttribute('aLen', new THREE.Float32BufferAttribute(al, 1));
  g.setIndex(idx); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, tentacleMaterial(color, { alpha, sway: 0.35 }));
  m.frustumCulled = false; m.renderOrder = 2; m.name = 'tendrils';
  return m;
}
