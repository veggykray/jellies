// One place that creates the shared materials, so every builder reuses the same instances
// (fewer shader programs, fewer textures). Performance rule: MeshPhysicalMaterial (clearcoat,
// iridescence, sheen) only for the hero roof plates, the jellyfish bell and fabrics. Everything
// else is MeshStandardMaterial, with fakeFilm() where it needs the rainbow shimmer.
import * as THREE from 'three';
import { makePlateMaterial, makeBodyMaterial, makeRibMaterial, fakeFilm } from './chitin.js';
import { pavingTextures, plankTextures } from './textures.js';

let LIB = null;

/**
 * Shared glow levels. EVERY glowing thing (lamps, pods, fire, window glass, glowing veins in the walls)
 * takes its emissive intensity from here, so new buildings can't drift brighter than the rest.
 *  - shell:  light seeping through a wall or ceiling (should never out-shine the furniture)
 *  - subtle: small accents: beads, kerb lights, window glass, glowing water, threads
 *  - lamp:   a lamp's core: bright enough to bloom a little, never a white blob
 *  - fire:   the hottest thing in a room (hearth coals, flames)
 * Bloom (src/renderer.js) only picks up what is brighter than about 1.0, so 'lamp' just touches it and
 * 'fire' blooms properly; 'shell' and 'subtle' never bloom.
 */
export const GLOW = { shell: 0.5, subtle: 0.7, lamp: 1.25, fire: 1.9 };
/** halo (GlowSprites) scale for size and strength, shared by every builder */
export const HALO = { size: 0.6, strength: 0.5 };

/**
 * Lamp-core shading: a glowing object is brightest where you look straight into it and dims toward its
 * rim, so you see a rounded pod/egg with a shape, not a flat white disc. Works on any Standard material.
 */
export function glowCore(m, { rim = 0.3, power = 1.6 } = {}) {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float gNdv = abs(dot(normal, normalize(vViewPosition)));
        vec3 gE = totalEmissiveRadiance;
        // toward the rim: dimmer AND deeper in colour (amber -> ember red), like light through a thick skin
        vec3 gRim = gE * gE / max(max(gE.r, max(gE.g, gE.b)), 1e-3) * ${rim.toFixed(3)};
        totalEmissiveRadiance = mix(gRim, gE, pow(gNdv, ${power.toFixed(2)})); }`);
  };
  const key = m.customProgramCacheKey?.() || '';
  m.customProgramCacheKey = () => key + '|core';
  return m;
}

/** a glowing material at one of the shared GLOW levels */
export function glowMaterial(name, emissive, level = 'lamp', { color = 0x000000, roughness = 1, core = true, scale = 1 } = {}) {
  const m = new THREE.MeshStandardMaterial({ name, color, emissive, emissiveIntensity: GLOW[level] * scale, roughness });
  m.userData.glowLevel = level;
  return core ? glowCore(m) : m;
}

export function materials() {
  if (LIB) return LIB;
  const pave = pavingTextures(1024);
  const plank = plankTextures(256);
  LIB = {
    plate: makePlateMaterial(512),
    body: makeBodyMaterial({ repeat: [3, 1.2] }),
    bodyFine: makeBodyMaterial({ repeat: [1, 1] }),
    rib: makeRibMaterial(),
    ribDark: makeRibMaterial({ color: new THREE.Color(0.14, 0.08, 0.04) }),
    paving: new THREE.MeshStandardMaterial({ name: 'paving', map: pave.map, normalMap: pave.normal, roughnessMap: pave.orm, roughness: 1, metalness: 0, normalScale: new THREE.Vector2(1.2, 1.2), envMapIntensity: 0.6 }),
    plank: new THREE.MeshStandardMaterial({ name: 'plank', map: plank.map, normalMap: plank.normal, roughness: 0.8, metalness: 0 }),
    // warm amber window glass: glows from inside, still see-through from indoors
    glass: fakeFilm(new THREE.MeshStandardMaterial({ name: 'amberGlass', color: new THREE.Color(0.9, 0.55, 0.25), emissive: new THREE.Color(1.0, 0.45, 0.12), emissiveIntensity: GLOW.subtle, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false }), 0.6),
    glowWarm: glowMaterial('glowWarm', new THREE.Color(1.0, 0.62, 0.25), 'lamp'),
    glowTeal: glowMaterial('glowTeal', new THREE.Color(0.25, 0.95, 0.85), 'lamp', { scale: 0.85 }),
    glowPink: glowMaterial('glowPink', new THREE.Color(1.0, 0.4, 0.75), 'lamp', { scale: 0.85 }),
    // a glowing seed-pod: translucent skin, bright core shows through
    // (darker skin than before, so lit by a nearby lamp it no longer turns white; the core shading shows its shape)
    podSkin: glowCore(new THREE.MeshStandardMaterial({ name: 'podSkin', color: new THREE.Color(0.45, 0.3, 0.18), emissive: new THREE.Color(1.0, 0.5, 0.18), emissiveIntensity: GLOW.lamp, roughness: 0.3 }), { rim: 0.22, power: 1.3 }),
    // mother-of-pearl shell for pots, seats and fittings (thin-film colour shift)
    nacre: fakeFilm(new THREE.MeshStandardMaterial({ name: 'nacreShared', color: new THREE.Color(0.42, 0.26, 0.3), roughness: 0.16, metalness: 0.35, envMapIntensity: 0.6 }), 0.95, { scale: 2.0 }),
    // paler pearl for interior furniture
    nacreLight: fakeFilm(new THREE.MeshStandardMaterial({ name: 'nacre', color: new THREE.Color(0.55, 0.4, 0.32), roughness: 0.25, metalness: 0.25, envMapIntensity: 0.55 }), 0.45, { scale: 1.8 }),
    // dark lacquered shell for shelves, tables and chests (replaces Earth-like wood)
    lacquer: fakeFilm(new THREE.MeshStandardMaterial({ name: 'lacquerShell', color: new THREE.Color(0.22, 0.1, 0.12), roughness: 0.18, metalness: 0.45, envMapIntensity: 0.85 }), 0.9, { scale: 1.8 }),
    lacquerBronze: fakeFilm(new THREE.MeshStandardMaterial({ name: 'lacquerBronze', color: new THREE.Color(0.28, 0.15, 0.07), roughness: 0.16, metalness: 0.6, envMapIntensity: 0.75 }), 0.8, { scale: 1.8 }),
    metal: new THREE.MeshStandardMaterial({ name: 'darkMetal', color: new THREE.Color(0.18, 0.12, 0.08), roughness: 0.35, metalness: 0.85 }),
  };
  return LIB;
}

// planar world-space UVs (top-down) for floors and paving
export function planarUV(g, scale = 3, ox = 0, oz = 0) {
  const p = g.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = (p.getX(i) + ox) / scale; uv[i * 2 + 1] = (p.getZ(i) + oz) / scale; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}
