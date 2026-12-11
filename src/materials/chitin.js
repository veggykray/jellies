// Iridescent chitin materials. The roof plates use MeshPhysicalMaterial's thin-film iridescence,
// clearcoat and sheen, plus a small shader tweak that shifts each plate's hue with viewing angle and
// position (the "oil-slick" look), while keeping the plate edges dark bronze.
import * as THREE from 'three';
import { GLSL_NOISE } from '../util.js';
import { plateTextures, filmTexture, veinTextures } from './textures.js';

export const shared = { time: { value: 0 } };

// per-plate base hues (linear-ish), sampled by the builders for vertex colours
export const PLATE_HUES = [
  new THREE.Color(0.08, 0.46, 0.44), // teal
  new THREE.Color(0.10, 0.42, 0.20), // emerald
  new THREE.Color(0.30, 0.42, 0.16), // olive-green
  new THREE.Color(0.58, 0.36, 0.13), // bronze
  new THREE.Color(0.74, 0.54, 0.17), // gold
  new THREE.Color(0.40, 0.22, 0.55), // violet
  new THREE.Color(0.58, 0.18, 0.40), // magenta
  new THREE.Color(0.10, 0.36, 0.48), // deep teal-blue
];

export function plateColor(rand, bias = 0) {
  // blend two neighbouring hues so the roof reads as a gradient of colours, not a checkerboard
  const k = (rand() * 0.75 + bias) * PLATE_HUES.length, i = Math.floor(k) % PLATE_HUES.length, f = k - Math.floor(k);
  const c = PLATE_HUES[i].clone().lerp(PLATE_HUES[(i + 1) % PLATE_HUES.length], f);
  return c.multiplyScalar(0.85 + rand() * 0.3);
}

export function makePlateMaterial(texSize = 512) {
  const T = plateTextures(texSize);
  const m = new THREE.MeshPhysicalMaterial({
    name: 'chitinPlate',
    map: T.map, normalMap: T.normal, normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: T.orm, metalnessMap: T.orm, roughness: 1, metalness: 1,
    vertexColors: true, side: THREE.DoubleSide,
    clearcoat: 1, clearcoatRoughness: 0.12,
    iridescence: 0.85, iridescenceIOR: 1.5, iridescenceThicknessRange: [260, 720], iridescenceThicknessMap: filmTexture(),
    sheen: 0.35, sheenColor: new THREE.Color(0.35, 0.55, 0.5), sheenRoughness: 0.4,
    envMapIntensity: 1.0,
  });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = shared.time;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nuniform float uTime;\n' + GLSL_NOISE)
      .replace('#include <color_fragment>', '')
      .replace('#include <map_fragment>', /* glsl */`
        vec4 ptex = texture2D(map, vMapUv);
        float cmask = ptex.a;
        float ndv = abs(dot(normalize(vNormal), normalize(vViewPosition)));
        float nz = jfbm(vWPos * 0.85 + vec3(0.0, uTime * 0.02, 0.0));
        float film = (1.0 - ndv) * 1.5 + nz * 1.25 + vMapUv.y * 0.5;
        vec3 slick = 0.5 + 0.5 * cos(6.28318 * (film + vec3(0.0, 0.33, 0.67)));
        vec3 shellc = mix(vColor, vColor * (0.25 + 1.5 * slick), 0.5);
        shellc = mix(shellc, shellc.gbr * 0.9, smoothstep(0.6, 0.95, jnoise(vWPos * 2.3)) * 0.3);
        vec3 bronze = vec3(0.26, 0.15, 0.065);
        diffuseColor.rgb *= mix(bronze, shellc, cmask) * ptex.rgb;
      `);
  };
  m.customProgramCacheKey = () => 'chitinPlate';
  return m;
}

// Cheap thin-film shimmer for non-hero surfaces: tints the reflections with an angle-dependent
// rainbow (like oil on water) after lighting, instead of MeshPhysicalMaterial's per-light
// iridescence + clearcoat maths. Works on MeshStandardMaterial. strength 0..1, scale = bands.
export function fakeFilm(m, strength = 0.6, { scale = 1.6, phase = 0.9, sheen = null } = {}) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.uniforms.uFilm = { value: strength }; sh.uniforms.uFilmScale = { value: scale }; sh.uniforms.uFilmPhase = { value: phase };
    sh.uniforms.uSheen = { value: sheen || new THREE.Color(0, 0, 0) };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFilm; uniform float uFilmScale; uniform float uFilmPhase; uniform vec3 uSheen;')
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
        {
          float fNdv = saturate(dot(normal, geometryViewDir));
          vec3 film = 0.5 + 0.5 * cos(6.28318 * ((1.0 - fNdv) * uFilmScale + uFilmPhase + vec3(0.0, 0.33, 0.67)));
          vec3 tintF = mix(vec3(1.0), film * 1.7 + 0.15, uFilm);
          reflectedLight.directSpecular *= tintF;
          reflectedLight.indirectSpecular *= tintF;
          // optional soft velvety rim (stands in for MeshPhysicalMaterial's sheen)
          totalEmissiveRadiance += uSheen * pow(1.0 - fNdv, 2.5);
        }`);
  };
  const key = m.customProgramCacheKey?.() || '';
  m.customProgramCacheKey = () => key + '|film';
  return m;
}

// Dark bronze body with twisted root-like cords (walls, pillars, platform underside, bridge).
// Standard material + fake film: the clearcoat/iridescence of the physical version cost a lot
// over these big areas for a look that this reproduces closely.
export function makeBodyMaterial({ texSize = 512, repeat = [3, 3], color = 0xffffff, iridescence = 0.55, emissive = 0x000000 } = {}) {
  const T = veinTextures(texSize);
  const map = T.map.clone(), normal = T.normal.clone();
  map.repeat.set(...repeat); normal.repeat.set(...repeat); map.needsUpdate = normal.needsUpdate = true;
  return fakeFilm(new THREE.MeshStandardMaterial({
    name: 'chitinBody', map, normalMap: normal, normalScale: new THREE.Vector2(1.4, 1.4), color,
    roughness: 0.38, metalness: 0.5, envMapIntensity: 0.85, emissive,
  }), iridescence * 0.75, { scale: 1.2 });
}

// Thick rolled rims and ribs: glossy bronze with strong rainbow film
export function makeRibMaterial({ texSize = 512, color = new THREE.Color(0.30, 0.17, 0.07) } = {}) {
  const T = veinTextures(texSize);
  const normal = T.normal.clone(); normal.repeat.set(1, 6); normal.needsUpdate = true;
  return fakeFilm(new THREE.MeshStandardMaterial({
    name: 'chitinRib', color, normalMap: normal, normalScale: new THREE.Vector2(0.6, 0.6),
    roughness: 0.24, metalness: 0.8, envMapIntensity: 0.9,
  }), 0.45, { scale: 1.1 });
}
