// The jellyfish of the exhibition, as data. The scene is just this list: each entry becomes one whole
// flying jellyfish with its town (see buildJelly() in src/jelly.js), and TUNNELS joins them with
// walkable organic tubes (see buildTunnel() in src/tunnel.js). Jelly 1 is the residential chitin
// district, jelly 2 the Assembly Bell. Jellies 3–6 (temple, playground, market, garden hatchery) will be
// added here in later rounds; see ROADMAP.md.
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

/* ------------------------------------------------------------------ jelly 2: The Assembly Bell */
// The tunnel leaves jelly 1 at angle TUNNEL_TH (between the Hermit's Shell and the side platform) and
// jelly 2 sits straight out along that line, so its tunnel door faces back the other way.
const TUNNEL_TH = 0.75;
// Round 7: the jellies hang ~420 m apart (was 140 m), so each tunnel is a long walk over the clouds
// (about 330 m of swaying tube: roughly a minute at a run).
export const J_DIST = 420;
const J2_DIST = J_DIST, J2_RISE = 6;
const T2 = TUNNEL_TH + Math.PI; // in jelly 2, the angle of its tunnel door
const ASSEMBLY_BUILDINGS = [
  // the great hall in the middle, its door facing the tunnel (a building at d = 0 faces th + PI)
  { id: 'assembly', name: 'The Assembly Hall', type: 'hall', shape: 'assembly', fn: 'assembly', th: T2 - Math.PI, d: 0, s: 2.45, seed: 201 },
  { id: 'spire', name: "The Speaker's Spire", type: 'tower', fn: 'speaker', th: T2 + Math.PI, d: 30.5, s: 1.35, seed: 202 },
  { id: 'cloakroom', name: 'The Cloak Pod', type: 'dome', fn: 'cloakroom', th: T2 + 0.72, d: 29.5, s: 0.95, seed: 203 },
  { id: 'greeting', name: 'The Greeting Pod', type: 'dome', fn: 'greeting', th: T2 - 0.72, d: 29.5, s: 0.9, seed: 204 },
  { id: 'scribes', name: "The Scribes' Room", type: 'hall', fn: 'scribes', th: T2 + 1.62, d: 31, s: 0.9, seed: 205 },
  { id: 'archive', name: 'The Record Tower', type: 'tower', fn: 'archive', th: T2 - 1.62, d: 30, s: 1.05, seed: 206 },
  { id: 'council', name: 'The Council Pod', type: 'dome', fn: 'council', th: T2 + 2.45, d: 30, s: 1.1, seed: 207 },
  { id: 'refectory', name: "Members' Refectory", type: 'hall', fn: 'kitchen', th: T2 - 2.45, d: 31, s: 0.85, seed: 208 },
];

export const JELLY_2 = {
  id: 'assembly',
  name: 'The Assembly Bell',
  seed: 2,
  position: [Math.sin(TUNNEL_TH) * J2_DIST, J2_RISE, Math.cos(TUNNEL_TH) * J2_DIST],
  // deep teal bell, pearl ribs
  theme: {
    bellColor: new THREE.Color(0.45, 0.95, 0.92), bellEmissive: new THREE.Color(0.04, 0.2, 0.22),
    bodyColor: new THREE.Color(0.2, 0.36, 0.38), bodyEmissive: new THREE.Color(0.08, 0.36, 0.4),
    tentColor: new THREE.Color(0.8, 1.0, 0.96),
  },
  hero: false,
  ring: null,
  plaza: { r: 22.5 },                           // paved plaza from the hall's plinth out to the buildings
  buildings: ASSEMBLY_BUILDINGS,
  spawn: { th: T2, d: 21 },                     // where key 2 drops you: on the plaza, facing the hall
};

/* ------------------------------------------------------------------ jelly 3: The Temple of the Tide (round 7) */
// Tunnel 2 leaves jelly 2 at angle J3_TH (in the gap between the Council Pod and the Scribes' Room), so the
// three jellies make a bend rather than a line. Jelly 3 hangs the same ~420 m on, and 14 m higher.
const J3_TH = -0.355, J3_RISE = 14;
const T3 = J3_TH + Math.PI; // in jelly 3, the angle of its tunnel door
const TEMPLE_BUILDINGS = [
  // the Spiral Temple in the middle of the basin, its door facing the tunnel (and the causeway)
  { id: 'temple', name: 'The Spiral Temple', type: 'tower', shape: 'temple', fn: 'temple', th: T3 - Math.PI, d: 0, s: 1, seed: 301 },
  { id: 'offering', name: 'The Offering Shrine', type: 'dome', fn: 'offering', th: T3 + 0.85, d: 30, s: 1.05, seed: 302 },
  { id: 'bellringer', name: "The Bell-Ringer's Pod", type: 'tower', fn: 'bellringer', th: T3 - 0.85, d: 29.5, s: 1.15, seed: 303 },
  { id: 'pilgrims', name: "The Pilgrims' Rest", type: 'hall', fn: 'pilgrims', th: T3 + 1.75, d: 31, s: 0.95, seed: 304 },
  { id: 'censers', name: 'The Censer Store', type: 'dome', fn: 'censers', th: T3 - 1.75, d: 30, s: 0.9, seed: 305 },
  { id: 'tidewatch', name: "The Tide-Watcher's Hut", type: 'tower', fn: 'tidewatch', th: T3 + Math.PI, d: 30, s: 1.0, seed: 306 },
];

export const JELLY_3 = {
  id: 'temple',
  name: 'The Temple of the Tide',
  seed: 3,
  position: [JELLY_2.position[0] + Math.sin(J3_TH) * J_DIST, JELLY_2.position[1] + J3_RISE, JELLY_2.position[2] + Math.cos(J3_TH) * J_DIST],
  // violet-indigo bell, silver veins
  theme: {
    // round 8: deeper violet-indigo (it read lavender); the veins get their own pale silver tint (the emissive)
    bellColor: new THREE.Color(0.24, 0.14, 0.85), bellEmissive: new THREE.Color(0.2, 0.2, 0.27), silver: 1, bellOpacity: 0.15,
    bodyColor: new THREE.Color(0.12, 0.08, 0.32), bodyEmissive: new THREE.Color(0.1, 0.06, 0.36),
    tentColor: new THREE.Color(0.85, 0.82, 1.0),
  },
  hero: false,
  ring: null,
  // the reflecting basin round the temple: water from r0 to r1, a causeway to the temple door, stepping stones
  plaza: { r: 22.5, basin: { r0: 9.6, r1: 17.2, causeway: T3 }, processional: true },
  buildings: TEMPLE_BUILDINGS,
  spawn: { th: T3, d: 20.5 },                   // where key 3 drops you: at the head of the causeway, facing the temple
};

export const JELLIES = [JELLY_1, JELLY_2, JELLY_3];

/* ------------------------------------------------------------------ tunnels */
// from: [jelly index, angle of the doorway in that jelly]; the tunnel finds the doorways itself
export const TUNNELS = [
  // opts go to buildTunnel: bend = sideways curve (fraction of the span), sag in metres (default ~3% of the span)
  { id: 'j1-j2', name: 'Tunnel 1', from: [0, TUNNEL_TH], to: [1, T2], seed: 61, opts: { bend: 0.035 } },
  // tunnel 2 climbs 14 m, sags deeper and bends the other way, with its own violet-teal colouring
  { id: 'j2-j3', name: 'Tunnel 2', from: [1, J3_TH], to: [2, T3], seed: 97, opts: { bend: -0.06, sag: 22, swayX: 1.3, swayY: 1.0 } },
];
