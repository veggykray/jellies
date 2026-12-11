// One place that creates the shared materials, so every builder reuses the same instances
// (fewer shader programs, fewer textures).
import * as THREE from 'three';
import { makePlateMaterial, makeBodyMaterial, makeRibMaterial } from './chitin.js';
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
    glass: new THREE.MeshPhysicalMaterial({ name: 'amberGlass', color: new THREE.Color(0.9, 0.55, 0.25), emissive: new THREE.Color(1.0, 0.45, 0.12), emissiveIntensity: 0.9, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false, iridescence: 0.6, iridescenceThicknessRange: [300, 600] }),
    glowWarm: new THREE.MeshStandardMaterial({ name: 'glowWarm', color: 0x000000, emissive: new THREE.Color(1.0, 0.62, 0.25), emissiveIntensity: 4 }),
    glowTeal: new THREE.MeshStandardMaterial({ name: 'glowTeal', color: 0x000000, emissive: new THREE.Color(0.25, 0.95, 0.85), emissiveIntensity: 3.5 }),
    glowPink: new THREE.MeshStandardMaterial({ name: 'glowPink', color: 0x000000, emissive: new THREE.Color(1.0, 0.4, 0.75), emissiveIntensity: 3 }),
    // a glowing seed-pod: translucent skin, bright core shows through
    podSkin: new THREE.MeshPhysicalMaterial({ name: 'podSkin', color: new THREE.Color(1.0, 0.75, 0.45), emissive: new THREE.Color(1.0, 0.5, 0.18), emissiveIntensity: 2.2, roughness: 0.35, clearcoat: 1, sheen: 1, sheenColor: new THREE.Color(1, 0.8, 0.5) }),
    // mother-of-pearl shell for pots, seats and fittings (thin-film colour shift)
    nacre: new THREE.MeshPhysicalMaterial({ name: 'nacreShared', color: new THREE.Color(0.42, 0.26, 0.3), roughness: 0.22, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.1, iridescence: 1, iridescenceIOR: 1.45, iridescenceThicknessRange: [250, 750], sheen: 0.4, sheenColor: new THREE.Color(0.7, 0.9, 1.0), envMapIntensity: 0.45 }),
    // dark lacquered shell for shelves, tables and chests (replaces Earth-like wood)
    lacquer: new THREE.MeshPhysicalMaterial({ name: 'lacquerShell', color: new THREE.Color(0.22, 0.1, 0.12), roughness: 0.25, metalness: 0.45, clearcoat: 1, clearcoatRoughness: 0.08, iridescence: 0.9, iridescenceIOR: 1.5, iridescenceThicknessRange: [300, 800], envMapIntensity: 0.7 }),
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
