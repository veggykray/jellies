// The sea of clouds far below: a huge shaded cloud-top plane (lit by the low sun, gaps showing
// the dark ocean) plus clumps of soft billboard puffs that give it real height.
import * as THREE from 'three';
import { GLSL_NOISE, GLSL_SKY, SUN_DIR, rng } from './util.js';

export const CLOUD_Y = -235;

// Periodic value noise (period P on x/y) so the baked cloud field tiles seamlessly.
const GLSL_PNOISE = /* glsl */`
float ph13(vec3 i, float P){ i.xy = mod(i.xy, P); return jh13(i); }
float pnoise(vec3 p, float P){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(ph13(i, P), ph13(i + vec3(1,0,0), P), f.x), mix(ph13(i + vec3(0,1,0), P), ph13(i + vec3(1,1,0), P), f.x), f.y),
             mix(mix(ph13(i + vec3(0,0,1), P), ph13(i + vec3(1,0,1), P), f.x), mix(ph13(i + vec3(0,1,1), P), ph13(i + vec3(1,1,1), P), f.x), f.y), f.z); }
float pfbm(vec3 p, float P){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a * pnoise(p, P); p = p * 2.0 + 17.0; P *= 2.0; a *= 0.5; } return s; }
`;

const FIELD_P = 8.0; // the field repeats every 8 noise units (~3.6 km), far beyond what the haze lets you see

/**
 * The cloud-top height field used to be computed per pixel every frame (three warped 5-octave noises
 * for the height and its slope, ~45 noise lookups a pixel). It never really changes, so bake it once
 * into a tileable texture: r = height, g/b = slope. The deck then needs a single texture read.
 */
function bakeCloudField(renderer, size = 1024) {
  const rt = new THREE.WebGLRenderTarget(size, size, {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: false,
  });
  const mat = new THREE.ShaderMaterial({
    uniforms: { uP: { value: FIELD_P } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */`
      uniform float uP; varying vec2 vUv;
      ${GLSL_NOISE}
      ${GLSL_PNOISE}
      float cloudH(vec2 p){
        vec2 w = vec2(pfbm(vec3(p * 0.5, 1.3), uP * 0.5), pfbm(vec3(p * 0.5 + 7.0, 2.1), uP * 0.5));
        return pfbm(vec3(p + w * 0.9, 0.0), uP);
      }
      void main(){
        vec2 p = vUv * uP; float e = 0.012;
        float h = cloudH(p);
        gl_FragColor = vec4(h, (cloudH(p + vec2(e, 0.0)) - h) / e, (cloudH(p + vec2(0.0, e)) - h) / e, 1.0);
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), scene = new THREE.Scene(), cam = new THREE.Camera();
  quad.frustumCulled = false; scene.add(quad);
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(prev);
  mat.dispose(); quad.geometry.dispose();
  return rt.texture;
}

export function buildClouds({ maxPuffs = 1100, renderer } = {}) {
  const group = new THREE.Group(); group.name = 'clouds';
  const uniforms = { uSun: { value: SUN_DIR }, uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uKeep: { value: 1 } };

  /* ---------- cloud-top deck */
  const field = bakeCloudField(renderer);
  const deckMat = new THREE.ShaderMaterial({
    name: 'cloudDeck', uniforms: { ...uniforms, uField: { value: field }, uP: { value: FIELD_P } }, fog: false,
    vertexShader: /* glsl */`
      varying vec3 vW;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSun; uniform float uTime; uniform vec3 uCam; uniform sampler2D uField; uniform float uP;
      varying vec3 vW;
      ${GLSL_SKY}
      void main(){
        float dist = length(vW - uCam);
        vec2 p = vW.xz * 0.0022 + vec2(uTime * 0.0035, uTime * 0.0012);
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

  /* ---------- puffs: instanced soft billboards in cumulus clumps */
  const R = rng(99), quad = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = quad.index; geo.setAttribute('position', quad.attributes.position); geo.setAttribute('uv', quad.attributes.uv);
  const data = new Float32Array(maxPuffs * 4), seeds = new Float32Array(maxPuffs);
  let n = 0;
  while (n < maxPuffs) {
    // clumps scattered around, denser at mid distance, kept clear right under the jellyfish
    const a = R() * Math.PI * 2, d = 260 + Math.pow(R(), 0.7) * 3600;
    const cx = Math.sin(a) * d, cz = Math.cos(a) * d, k = 4 + Math.floor(R() * 8), base = 40 + d * 0.03;
    for (let i = 0; i < k && n < maxPuffs; i++, n++) {
      const s = base * (0.6 + R() * 0.9);
      data[n * 4] = cx + (R() - 0.5) * base * 3; data[n * 4 + 1] = CLOUD_Y + 6 + R() * s * 0.35; data[n * 4 + 2] = cz + (R() - 0.5) * base * 3; data[n * 4 + 3] = s;
      seeds[n] = R();
    }
  }
  // sort roughly far-to-near from the platform so blending reads correctly from the main viewpoints
  const order = [...Array(maxPuffs).keys()].sort((i, j) => Math.hypot(data[j * 4], data[j * 4 + 2]) - Math.hypot(data[i * 4], data[i * 4 + 2]));
  const d2 = new Float32Array(maxPuffs * 4), s2 = new Float32Array(maxPuffs);
  order.forEach((o, i) => { d2.set(data.subarray(o * 4, o * 4 + 4), i * 4); s2[i] = seeds[o]; });
  geo.setAttribute('aPuff', new THREE.InstancedBufferAttribute(d2, 4));
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s2, 1));
  geo.instanceCount = maxPuffs;
  const puffMat = new THREE.ShaderMaterial({
    name: 'cloudPuffs', uniforms, transparent: true, depthWrite: false, fog: false,
    vertexShader: /* glsl */`
      attribute vec4 aPuff; attribute float aSeed;
      uniform float uTime; uniform float uKeep;
      varying vec2 vUv; varying float vSeed; varying vec3 vW; varying vec2 vSunV;
      uniform vec3 uSun;
      void main(){
        vUv = uv - 0.5; vSeed = aSeed;
        if (aSeed > uKeep) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
        vec3 c = aPuff.xyz + vec3(uTime * 0.6, 0.0, uTime * 0.2);
        vW = c;
        vec4 mv = viewMatrix * vec4(c, 1.0);
        mv.xy += position.xy * vec2(aPuff.w * 1.6, aPuff.w * 1.0);
        vSunV = normalize((viewMatrix * vec4(uSun, 0.0)).xy + vec2(1e-4));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      uniform vec3 uSun; uniform vec3 uCam; uniform float uTime;
      varying vec2 vUv; varying float vSeed; varying vec3 vW; varying vec2 vSunV;
      ${GLSL_NOISE}
      ${GLSL_SKY}
      void main(){
        vec2 q = vUv * vec2(1.0, 1.0);
        float n = jfbm(vec3(q * 3.5 + vSeed * 13.0, vSeed * 5.0 + uTime * 0.01));
        // a lumpy dome: round top, flat-ish bottom
        float r = length(q * vec2(1.0, q.y < 0.0 ? 1.6 : 1.0));
        float a = smoothstep(0.46, 0.16, r + (n - 0.5) * 0.28);
        a *= 1.0 - smoothstep(0.38, 0.5, max(abs(q.x), abs(q.y)));
        a *= smoothstep(-0.38, -0.12, q.y);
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
  const puffs = new THREE.Mesh(geo, puffMat); puffs.frustumCulled = false; puffs.renderOrder = -4; puffs.name = 'cloudPuffs';
  group.add(puffs);

  return {
    group,
    setPuffFraction(f) { uniforms.uKeep.value = f; },
    update(t, camera) {
      uniforms.uTime.value = t; uniforms.uCam.value.copy(camera.position);
      deck.position.x = camera.position.x; deck.position.z = camera.position.z;
    },
  };
}
