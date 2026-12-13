// The sky's clouds, all carried by one prevailing wind (round 13) so the jelly city seems to float through the sky:
//   1. the sea of clouds far below: a huge shaded cloud-top plane (lit by the low sun, gaps showing the dark ocean)
//      plus clumps of soft billboard puffs that give it real height. Deck and puffs drift together, slowly.
//   2. mid-level wisps: thin streaks of mist around and between the jellies, faster across the view (parallax).
//   3. high thin cloud: a scrolling cirrus layer far above the bells, slower across the view than the wisps.
// Everything moves in the shaders. Per frame only a few uniforms change (each layer's wind offset, the camera).
// The wind clock comes from src/motion.js (Reduce motion slows it, ?still stops it); offsets are accumulated, so
// a change of speed never makes a cloud jump.
import * as THREE from 'three';
import { GLSL_NOISE, GLSL_SKY, SUN_DIR, rng } from './util.js';

export const CLOUD_Y = -235;

/** the prevailing wind (x/z, normalised) and each layer's speed in m/s, its angle off the wind and its slow gusting */
export const WIND = new THREE.Vector2(1, 0.33).normalize();
export const LAYERS = {
  sea: { speed: 5.0, angle: 0, gust: [0.10, 140] },   // the deck and its puffs, as one body
  wisps: { speed: 9.0, angle: 0.10, gust: [0.15, 75] }, // mid-level mist, -115 .. +90 m
  high: { speed: 15.0, angle: -0.12, gust: [0.12, 110] }, // the cirrus layer at HIGH_Y
};
export const WISP_Y = [-115, 90];   // metres (the towns sit at 0 .. 20)
export const HIGH_Y = 700;          // the cirrus layer's height (Fly's ceiling is 320)

// Periodic value noise (period P on x/y) so the baked fields tile seamlessly.
const GLSL_PNOISE = /* glsl */`
float ph13(vec3 i, vec2 P){ i.xy = mod(i.xy, P); return jh13(i); }
float pnoise(vec3 p, vec2 P){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(ph13(i, P), ph13(i + vec3(1,0,0), P), f.x), mix(ph13(i + vec3(0,1,0), P), ph13(i + vec3(1,1,0), P), f.x), f.y),
             mix(mix(ph13(i + vec3(0,0,1), P), ph13(i + vec3(1,0,1), P), f.x), mix(ph13(i + vec3(0,1,1), P), ph13(i + vec3(1,1,1), P), f.x), f.y), f.z); }
float pfbm(vec3 p, vec2 P){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a * pnoise(p, P); p = p * 2.0 + 17.0; P *= 2.0; a *= 0.5; } return s; }
`;

const FIELD_P = 8.0; // the field repeats every 8 noise units (~3.6 km), far beyond what the haze lets you see
const DECK_K = 0.0022; // deck noise units per metre
const DECK_PERIOD = FIELD_P / DECK_K; // metres

/** render a full-screen fragment shader once into a tileable texture */
function bake(renderer, size, fragmentShader, uniforms = {}) {
  const rt = new THREE.WebGLRenderTarget(size, size, {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false,
  });
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), scene = new THREE.Scene(), cam = new THREE.Camera();
  quad.frustumCulled = false; scene.add(quad);
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(prev);
  mat.dispose(); quad.geometry.dispose();
  return rt.texture;
}

/**
 * The cloud-top height field used to be computed per pixel every frame (three warped 5-octave noises
 * for the height and its slope, ~45 noise lookups a pixel). It never really changes, so bake it once
 * into a tileable texture: r = height, g/b = slope. The deck then needs a single texture read.
 */
function bakeCloudField(renderer, size = 1024) {
  return bake(renderer, size, /* glsl */`
    uniform float uP; varying vec2 vUv;
    ${GLSL_NOISE}
    ${GLSL_PNOISE}
    float cloudH(vec2 p){
      vec2 w = vec2(pfbm(vec3(p * 0.5, 1.3), vec2(uP * 0.5)), pfbm(vec3(p * 0.5 + 7.0, 2.1), vec2(uP * 0.5)));
      return pfbm(vec3(p + w * 0.9, 0.0), vec2(uP));
    }
    void main(){
      vec2 p = vUv * uP; float e = 0.012;
      float h = cloudH(p);
      gl_FragColor = vec4(h, (cloudH(p + vec2(e, 0.0)) - h) / e, (cloudH(p + vec2(0.0, e)) - h) / e, 1.0);
    }`, { uP: { value: FIELD_P } });
}

/**
 * Round 13: a tileable field of long streaks (stretched 4:1 along x, i.e. along the wind), baked once and shared by
 * the mid wisps and the high cirrus. r = broad streaks, g = finer combed detail.
 */
function bakeStreaks(renderer, size = 512) {
  return bake(renderer, size, /* glsl */`
    varying vec2 vUv;
    ${GLSL_NOISE}
    ${GLSL_PNOISE}
    void main(){
      vec2 P = vec2(3.0, 12.0), p = vUv * P;
      vec2 w = vec2(pfbm(vec3(p * vec2(1.0, 0.5), 4.0), P * vec2(1.0, 0.5)), 0.0);
      float a = pfbm(vec3(p + vec2(0.0, w.x * 1.6), 1.0), P);
      vec2 P2 = vec2(6.0, 32.0);
      float b = pfbm(vec3(vUv * P2 + vec2(0.0, a * 2.0), 7.0), P2);
      gl_FragColor = vec4(a, b, 0.0, 1.0);
    }`);
}

/** one layer's wind offset (metres, accumulated) */
function makeDrift(L) {
  const ang = Math.atan2(WIND.y, WIND.x) + L.angle, dir = new THREE.Vector2(Math.cos(ang), Math.sin(ang));
  return { L, dir, off: new THREE.Vector2(), wrap: Infinity,
    step(time, dt) {
      const g = 1 + L.gust[0] * Math.sin(time * Math.PI * 2 / L.gust[1] + L.angle * 7); // slow, gentle change of speed
      this.off.addScaledVector(dir, L.speed * g * dt);
      if (!isFinite(this.wrap)) return; // the cirrus just keeps going (metres; float precision is fine for days)
      const w = this.wrap; this.off.set(((this.off.x % w) + w) % w, ((this.off.y % w) + w) % w);
    } };
}

/**
 * keep: the jellies (town and backdrop) as [x, y, z, radius]: the wisps fade away before they reach a bell, so
 * there is never mist inside a town or a room.
 */
export function buildClouds({ maxPuffs = 1100, maxWisps = 420, renderer, keep = [] } = {}) {
  const group = new THREE.Group(); group.name = 'clouds';
  const drift = { sea: makeDrift(LAYERS.sea), wisps: makeDrift(LAYERS.wisps), high: makeDrift(LAYERS.high) };
  const PH = DECK_PERIOD; // the puffs wrap round a square this far (~3.6 km) each side of the camera
  const WH = 1150; // the wisps wrap round a square this far each side of the camera
  drift.sea.wrap = DECK_PERIOD * 2; // two deck tiles = the puffs' wrap square, so neither ever jumps
  drift.wisps.wrap = WH * 2;
  const uniforms = { uSun: { value: SUN_DIR }, uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uKeep: { value: 1 }, uSeaOff: { value: drift.sea.off } };

  /* ---------- cloud-top deck */
  const field = bakeCloudField(renderer);
  const deckMat = new THREE.ShaderMaterial({
    name: 'cloudDeck', uniforms: { ...uniforms, uField: { value: field }, uP: { value: FIELD_P } }, fog: false,
    vertexShader: /* glsl */`
      varying vec3 vW;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSun; uniform vec3 uCam; uniform sampler2D uField; uniform float uP; uniform vec2 uSeaOff;
      varying vec3 vW;
      ${GLSL_SKY}
      void main(){
        float dist = length(vW - uCam);
        vec2 p = (vW.xz - uSeaOff) * ${DECK_K};
        vec3 f = texture2D(uField, p / uP).rgb;
        float h = f.r;
        float k = 0.55 * (1.0 - smoothstep(800.0, 3500.0, dist));
        vec3 n = normalize(vec3(-f.g * k, 1.0, -f.b * k));
        float cover = smoothstep(0.36, 0.58, h);
        float lit = dot(n, uSun);
        vec3 shade = vec3(0.36, 0.34, 0.60);
        vec3 sunc = vec3(1.75, 1.10, 0.66);
        vec3 col = mix(shade, sunc, smoothstep(-0.15, 0.55, lit * 0.9 + (h - 0.5) * 1.6));
        col += vec3(0.9, 0.55, 0.35) * pow(max(1.0 - n.y, 0.0), 2.0) * 0.6;
        // ocean through the gaps, with sun glitter
        vec3 V = normalize(vW - uCam);
        vec3 Rf = reflect(V, vec3(0.0, 1.0, 0.0));
        vec3 sea = vec3(0.035, 0.09, 0.19) + vec3(1.6, 1.0, 0.6) * pow(max(dot(Rf, uSun), 0.0), 60.0) * 0.8;
        col = mix(sea, col, cover);
        // aerial haze toward the horizon colour of the sky
        vec3 hz3 = normalize(vec3(V.x, -0.015, V.z));
        float haze = 1.0 - exp(-dist * 0.00042);
        col = mix(col, skyColor(hz3, uSun), clamp(haze, 0.0, 1.0));
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(14000, 14000, 1, 1).rotateX(-Math.PI / 2), deckMat);
  deck.position.y = CLOUD_Y; deck.frustumCulled = false; deck.renderOrder = -5; deck.name = 'cloudDeck';
  group.add(deck);

  /* ---------- puffs: instanced soft billboards in cumulus clumps, carried with the deck */
  const R = rng(99), quad = new THREE.PlaneGeometry(1, 1);
  const instanced = (attrs, count) => {
    const g = new THREE.InstancedBufferGeometry();
    g.index = quad.index; g.setAttribute('position', quad.attributes.position); g.setAttribute('uv', quad.attributes.uv);
    for (const [k, [a, n]] of Object.entries(attrs)) g.setAttribute(k, new THREE.InstancedBufferAttribute(a, n));
    g.instanceCount = count; return g;
  };
  const data = new Float32Array(maxPuffs * 4), seeds = new Float32Array(maxPuffs);
  let n = 0;
  while (n < maxPuffs) {
    // round 13: clumps spread over the whole wrapping square (they drift, so no spot stays clear for long)
    const cx = (R() * 2 - 1) * PH, cz = (R() * 2 - 1) * PH, d = Math.hypot(cx, cz);
    const k = 4 + Math.floor(R() * 8), base = 40 + Math.min(d, 3600) * 0.03;
    for (let i = 0; i < k && n < maxPuffs; i++, n++) {
      const s = base * (0.6 + R() * 0.9);
      data[n * 4] = cx + (R() - 0.5) * base * 3; data[n * 4 + 1] = CLOUD_Y + 6 + R() * s * 0.35; data[n * 4 + 2] = cz + (R() - 0.5) * base * 3; data[n * 4 + 3] = s;
      seeds[n] = R();
    }
  }
  // drawn lowest first: overlapping puffs blend the right way round from above, the usual view
  const order = [...Array(maxPuffs).keys()].sort((i, j) => (data[i * 4 + 1] - data[i * 4 + 3] * 0.3) - (data[j * 4 + 1] - data[j * 4 + 3] * 0.3));
  const d2 = new Float32Array(maxPuffs * 4), s2 = new Float32Array(maxPuffs);
  order.forEach((o, i) => { d2.set(data.subarray(o * 4, o * 4 + 4), i * 4); s2[i] = seeds[o]; });
  const puffMat = new THREE.ShaderMaterial({
    name: 'cloudPuffs', uniforms: { ...uniforms, uPH: { value: PH } }, transparent: true, depthWrite: false, fog: false,
    vertexShader: /* glsl */`
      attribute vec4 aPuff; attribute float aSeed;
      uniform float uKeep; uniform vec3 uCam; uniform vec2 uSeaOff; uniform float uPH;
      varying vec2 vUv; varying float vSeed; varying vec3 vW; varying vec2 vSunV; varying float vEdge;
      uniform vec3 uSun;
      void main(){
        vUv = uv - 0.5; vSeed = aSeed;
        if (aSeed > uKeep) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec3 c = aPuff.xyz; c.xz += uSeaOff;
        c.xz = uCam.xz + mod(c.xz - uCam.xz + uPH, 2.0 * uPH) - uPH; // wrap round the camera
        vEdge = 1.0 - smoothstep(0.82 * uPH, uPH, max(abs(c.x - uCam.x), abs(c.z - uCam.z)));
        if (vEdge <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vW = c;
        vec4 mv = viewMatrix * vec4(c, 1.0);
        mv.xy += position.xy * vec2(aPuff.w * 1.6, aPuff.w * 1.0);
        vSunV = normalize((viewMatrix * vec4(uSun, 0.0)).xy + vec2(1e-4));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSun; uniform vec3 uCam; uniform float uTime;
      varying vec2 vUv; varying float vSeed; varying vec3 vW; varying vec2 vSunV; varying float vEdge;
      ${GLSL_NOISE}
      ${GLSL_SKY}
      void main(){
        vec2 q = vUv * vec2(1.0, 1.0);
        float n = jfbm(vec3(q * 3.5 + vSeed * 13.0, vSeed * 5.0 + uTime * 0.01));
        // a lumpy dome: round top, flat-ish bottom
        float r = length(q * vec2(1.0, q.y < 0.0 ? 1.6 : 1.0));
        float a = smoothstep(0.46, 0.16, r + (n - 0.5) * 0.28);
        a *= 1.0 - smoothstep(0.38, 0.5, max(abs(q.x), abs(q.y)));
        a *= smoothstep(-0.38, -0.12, q.y) * vEdge;
        if (a < 0.01) discard;
        float side = dot(normalize(q + vec2(0.0, 0.15)), vSunV) * 0.5 + 0.5;
        float top = smoothstep(-0.2, 0.4, q.y);
        float lit = clamp(side * 0.65 + top * 0.45 + (n - 0.5) * 0.6, 0.0, 1.0);
        vec3 col = mix(vec3(0.38, 0.36, 0.62), vec3(1.8, 1.12, 0.68), lit);
        float dist = length(vW - uCam);
        vec3 V = normalize(vW - uCam);
        float haze = 1.0 - exp(-dist * 0.00042);
        col = mix(col, skyColor(normalize(vec3(V.x, -0.015, V.z)), uSun), clamp(haze, 0.0, 1.0));
        gl_FragColor = vec4(col, a * 0.92);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const puffs = new THREE.Mesh(instanced({ aPuff: [d2, 4], aSeed: [s2, 1] }, maxPuffs), puffMat);
  puffs.frustumCulled = false; puffs.renderOrder = -4; puffs.name = 'cloudPuffs';
  group.add(puffs);

  /* ---------- round 13: mid-level wisps (one draw call) */
  const streaks = bakeStreaks(renderer);
  const KEEP_N = 10, keepU = Array.from({ length: KEEP_N }, (_, i) => new THREE.Vector4(...(keep[i] || [1e6, -1e6, 1e6, 0])));
  const W = new Float32Array(maxWisps * 4), WS = new Float32Array(maxWisps * 2), RW = rng(1313);
  for (let i = 0; i < maxWisps; i++) {
    const len = 45 + RW() * RW() * 95; // mostly 45-90 m, a few up to 140 m
    W.set([(RW() * 2 - 1) * WH, WISP_Y[0] + Math.pow(RW(), 1.25) * (WISP_Y[1] - WISP_Y[0]), (RW() * 2 - 1) * WH, len], i * 4);
    WS.set([RW(), 0.14 + RW() * 0.16], i * 2); // seed (also decides which survive on Low / Medium), height : length
  }
  const wispMat = new THREE.ShaderMaterial({
    name: 'cloudWisps', transparent: true, depthWrite: false, fog: false,
    uniforms: { uSun: uniforms.uSun, uTime: uniforms.uTime, uCam: uniforms.uCam, uKeep: uniforms.uKeep, uOff: { value: drift.wisps.off }, uDir: { value: drift.wisps.dir },
      uWH: { value: WH }, uJ: { value: keepU }, uStreak: { value: streaks }, uOpacity: { value: 0.4 } },
    vertexShader: /* glsl */`
      attribute vec4 aW; attribute vec2 aS;
      uniform vec3 uCam; uniform float uKeep, uTime, uWH; uniform vec2 uOff, uDir; uniform vec4 uJ[${KEEP_N}];
      varying vec2 vUv; varying float vA, vSeed; varying vec3 vW;
      void main(){
        vUv = uv; vSeed = aS.x;
        gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        if (aS.x > uKeep) return;
        vec3 c = aW.xyz; c.xz += uOff;
        c.xz = uCam.xz + mod(c.xz - uCam.xz + uWH, 2.0 * uWH) - uWH; // wrap round the camera
        c.y += sin(uTime * 0.05 + aS.x * 40.0) * 4.0 + sin(uTime * 0.021 + aS.x * 17.0) * 3.0; // a slow rise and fall
        float a = 1.0 - smoothstep(0.75 * uWH, uWH, max(abs(c.x - uCam.x), abs(c.z - uCam.z)));
        // never inside a bell: fade out well before the wisp's ends could reach one (below the towns they may pass)
        for (int i = 0; i < ${KEEP_N}; i++) {
          vec4 j = uJ[i];
          float r = length(c.xz - j.xz), above = smoothstep(j.y - 75.0, j.y - 40.0, c.y);
          a *= mix(1.0, smoothstep(j.w + 0.3 * aW.w, j.w + 0.6 * aW.w + 30.0, r), above);
        }
        float dist = length(c - uCam);
        a *= smoothstep(35.0, 120.0, dist); // fade out as they near the camera: nothing sweeps across the screen
        vA = a;
        if (a < 0.01) return;
        vec4 mv = viewMatrix * vec4(c, 1.0);
        // long along the wind as it appears on screen; shorter when you look along the wind
        vec2 wv = (viewMatrix * vec4(uDir.x, 0.0, uDir.y, 0.0)).xy; float wl = length(wv);
        vec2 ax = wl > 1e-3 ? wv / wl : vec2(1.0, 0.0);
        float L = aW.w * mix(0.4, 1.0, wl), H = aW.w * aS.y;
        mv.xy += ax * position.x * L + vec2(-ax.y, ax.x) * position.y * H;
        vW = c;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSun; uniform vec3 uCam; uniform float uTime, uOpacity; uniform sampler2D uStreak;
      varying vec2 vUv; varying float vA, vSeed; varying vec3 vW;
      ${GLSL_SKY}
      void main(){
        vec2 q = vUv - 0.5;
        float env = 1.0 - smoothstep(0.25, 1.0, length(q * 2.0));
        vec2 s = texture2D(uStreak, vec2(vUv.x * 0.5 + vSeed * 7.0 + uTime * 0.0015, vUv.y * 0.16 + vSeed * 3.0)).rg;
        float n = s.r * 0.85 + s.g * 0.25;
        float a = env * smoothstep(0.42, 0.78, n) * vA * uOpacity;
        if (a < 0.004) discard;
        vec3 V = normalize(vW - uCam);
        float toSun = pow(max(dot(V, uSun), 0.0), 6.0);
        float lit = clamp(0.45 + q.y * 0.9 + (n - 0.55) * 0.8, 0.0, 1.0);
        vec3 col = mix(vec3(0.62, 0.52, 0.72), vec3(1.22, 0.92, 0.74), lit) + vec3(0.25, 0.14, 0.05) * toSun;
        float haze = 1.0 - exp(-length(vW - uCam) * 0.0006);
        col = mix(col, skyColor(normalize(vec3(V.x, max(V.y, -0.015), V.z)), uSun), clamp(haze, 0.0, 1.0));
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const wisps = new THREE.Mesh(instanced({ aW: [W, 4], aS: [WS, 2] }, maxWisps), wispMat);
  wisps.frustumCulled = false; wisps.renderOrder = -3; wisps.name = 'cloudWisps'; // before every see-through membrane
  group.add(wisps);

  /* ---------- round 13: high cirrus (one draw call: a big plane at HIGH_Y that follows the camera) */
  const highMat = new THREE.ShaderMaterial({
    name: 'cloudHigh', transparent: true, depthWrite: false, fog: false,
    uniforms: { uSun: uniforms.uSun, uCam: uniforms.uCam, uOff: { value: drift.high.off }, uDir: { value: drift.high.dir }, uStreak: { value: streaks } },
    vertexShader: /* glsl */`
      varying vec3 vW;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSun; uniform vec3 uCam; uniform vec2 uOff, uDir; uniform sampler2D uStreak;
      varying vec3 vW;
      ${GLSL_SKY}
      void main(){
        vec3 D = vW - uCam; float dist = length(D); vec3 V = D / dist;
        float a = smoothstep(0.06, 0.2, V.y) * (1.0 - smoothstep(0.55, 0.9, V.y)); // thins toward the horizon and overhead
        if (a < 0.01) discard;
        vec2 p = vW.xz - uOff, side = vec2(-uDir.y, uDir.x);
        vec2 uv = vec2(dot(p, uDir) / 5200.0, dot(p, side) / 2600.0);
        float w = texture2D(uStreak, uv).r * 0.85 + texture2D(uStreak, uv * vec2(1.3, 1.6) + 0.37).r * 0.3;
        a *= smoothstep(0.52, 0.85, w) * 0.5;
        if (a < 0.004) discard;
        float sd = max(dot(V, uSun), 0.0);
        vec3 col = mix(vec3(1.0, 0.62, 0.72), vec3(1.5, 1.08, 0.72), pow(sd, 2.5));
        col = mix(col, skyColor(V, uSun), 0.25);
        gl_FragColor = vec4(col, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const high = new THREE.Mesh(new THREE.PlaneGeometry(12000, 12000, 1, 1).rotateX(Math.PI / 2), highMat); // faces down
  high.position.y = HIGH_Y; high.frustumCulled = false; high.renderOrder = -6; high.name = 'cloudHigh';
  group.add(high);

  for (const m of [deck, puffs, wisps, high]) { m.castShadow = false; m.receiveShadow = false; }

  return {
    group, drift,
    setPuffFraction(f) { uniforms.uKeep.value = f; },
    /** the jellies the wisps keep out of: [[x, y, z, radius], ...] (up to 10) */
    setKeep(list) { keepU.forEach((v, i) => v.set(...(list[i] || [1e6, -1e6, 1e6, 0]))); },
    /** clock = { time, dt } from motion.cloud (the wind's own clock: slowed by Reduce motion, stopped by ?still) */
    update(clock, camera) {
      for (const d of Object.values(drift)) d.step(clock.time, clock.dt);
      uniforms.uTime.value = clock.time; uniforms.uCam.value.copy(camera.position);
      deck.position.x = camera.position.x; deck.position.z = camera.position.z;
      high.position.x = camera.position.x; high.position.z = camera.position.z;
    },
  };
}
