// The jellyfish of the exhibition, as data. The scene is just this list: each entry becomes one whole
// flying jellyfish with its town (see buildJelly() in src/jelly.js). Jelly 1 is the residential chitin
// district. Jellies 2–6 (assembly hall, temple, playground, market, garden hatchery) will be added here
// in later rounds; see ROADMAP.md.
import * as THREE from 'three';

// Building types share one shape kit (src/buildings/districtBuilding.js): dome, tower, hall.
// fn = what the building is for; it picks the interior (src/buildings/districtInteriors.js).
// th = angle round the jellyfish (0 = in front of the hero house), d = distance from the centre (m),
// s = size, seed = variation (layout, colours, clutter).
const RESIDENTIAL_BUILDINGS = [
  { id: 'lookout', name: 'Cloudwatch Lookout', type: 'tower', fn: 'lookout', th: -0.30, d: 28.5, s: 1.05, seed: 101 },
  { id: 'brood', name: 'The Brood House', type: 'dome', fn: 'family', th: -0.85, d: 30.0, s: 1.15, seed: 102 },
  { id: 'workshop', name: "Shellwright's Workshop", type: 'hall', fn: 'workshop', th: -1.55, d: 30.5, s: 0.95, seed: 103 },
  { id: 'stargazer', name: "Stargazer's Spire", type: 'tower', fn: 'stargazer', th: -2.25, d: 29.5, s: 1.25, seed: 104 },
  { id: 'elder', name: "Elder's Rest", type: 'dome', fn: 'elder', th: -2.85, d: 30.5, s: 1.25, seed: 105 },
  { id: 'hearth', name: 'Hearth Hall', type: 'hall', fn: 'kitchen', th: 2.95, d: 31.5, s: 1.1, seed: 106 },
  { id: 'lampkeeper', name: "Lamp-Keeper's Tower", type: 'tower', fn: 'lampkeeper', th: 2.35, d: 28.5, s: 1.0, seed: 107 },
  { id: 'nursery', name: 'Nursery Pod', type: 'dome', fn: 'nursery', th: 1.85, d: 29.5, s: 1.0, seed: 108 },
  { id: 'hermit', name: "Hermit's Shell", type: 'dome', fn: 'single', th: 0.30, d: 29.5, s: 0.95, seed: 109 },
  { id: 'rookery', name: 'Skyray Rookery', type: 'tower', fn: 'rookery', th: -1.20, d: 37.5, s: 0.95, seed: 110 },
  { id: 'weaver', name: "Weaver's Home", type: 'dome', fn: 'weaver', th: 2.61, d: 37.0, s: 0.9, seed: 111 },
  { id: 'trading', name: 'Trading Hall', type: 'hall', fn: 'trading', th: -0.555, d: 36.5, s: 0.78, seed: 112 },
];

export const JELLY_1 = {
  id: 'residential',
  name: 'The Chitin Quarter',
  seed: 1,
  position: [0, 0, 0],
  // colours of this jellyfish (each future jelly gets its own palette)
  theme: {
    bellColor: new THREE.Color(1.0, 0.86, 0.92), bellEmissive: new THREE.Color(0.22, 0.12, 0.17),
    bodyColor: new THREE.Color(0.4, 0.2, 0.3), bodyEmissive: new THREE.Color(0.6, 0.18, 0.34),
    tentColor: new THREE.Color(1.0, 0.6, 0.8),
  },
  hero: true,                                   // the detailed chitin house + bridge platform in the middle
  ramp: { th0: -1.25, sweep: 2.2, r1: 20 },     // the spiral ramp from the platform down to the floor
  ring: { r: 22, half: 1.5 },                   // the ring street round the floor
  buildings: RESIDENTIAL_BUILDINGS,
};

export const JELLIES = [JELLY_1];
