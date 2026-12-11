// One place that creates the shared materials, so every builder reuses the same instances
// (fewer shader programs, fewer textures). Performance rule: MeshPhysicalMaterial (clearcoat,
// iridescence, sheen) only for the hero roof plates, the jellyfish bell and fabrics. Everything
// else is MeshStandardMaterial, with fakeFilm() where it needs the rainbow shimmer.
import * as THREE from 'three';
import { makePlateMaterial, makeBodyMaterial, makeRibMaterial, fakeFilm } from './chitin.js';
import { pavingTextures, plankTextures } from './textures.js';

let LIB = null;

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
    glass: fakeFilm(new THREE.MeshStandardMaterial({ name: 'amberGlass', color: new THREE.Color(0.9, 0.55, 0.25), emissive: new THREE.Color(1.0, 0.45, 0.12), emissiveIntensity: 0.9, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false }), 0.6),
    glowWarm: new THREE.MeshStandardMaterial({ name: 'glowWarm', color: 0x000000, emissive: new THREE.Color(1.0, 0.62, 0.25), emissiveIntensity: 4 }),
    glowTeal: new THREE.MeshStandardMaterial({ name: 'glowTeal', color: 0x000000, emissive: new THREE.Color(0.25, 0.95, 0.85), emissiveIntensity: 3.5 }),
    glowPink: new THREE.MeshStandardMaterial({ name: 'glowPink', color: 0x000000, emissive: new THREE.Color(1.0, 0.4, 0.75), emissiveIntensity: 3 }),
    // a glowing seed-pod: translucent skin, bright core shows through
    podSkin: new THREE.MeshStandardMaterial({ name: 'podSkin', color: new THREE.Color(1.0, 0.75, 0.45), emissive: new THREE.Color(1.0, 0.5, 0.18), emissiveIntensity: 2.4, roughness: 0.25 }),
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
