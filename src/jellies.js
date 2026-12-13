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

/* ------------------------------------------------------------------ jelly 4: The Playground Bell (round 8) */
// The ring of six (1 - 2 - 3 - 5 - 6 - 4 - 1): jelly 4 hangs ~420 m from jelly 1 on the side away from jelly 2.
// Tunnel 3 uses jelly 1's last free door, J1_T3, in the gap between the Shellwright's Workshop (-1.55) and the
// Stargazer's Spire (-2.25), clear of the ramp (which runs under the platform, r < 20). Jelly 4's door back
// faces that door. Its SECOND door is reserved for tunnel 5 (to jelly 6, round 10) at J4_T5 = -0.26: keep
// that angle clear of buildings (it points at jelly 6's planned spot, about (-530, 420)).
const J1_T3 = -1.92;
const J4_POS = [-420, 4, 10];
const J4_T3 = 1.6;            // jelly 4's door for tunnel 3 (towards jelly 1)
export const J4_T5 = -0.26;   // jelly 4's door for tunnel 5 (to jelly 6, used in round 10)
const PLAY_BUILDINGS = [
  { id: 'familyb', name: 'The Acorn House', type: 'dome', shape: 'acorn', fn: 'playfamily', th: 0.36, d: 30, s: 1.2, seed: 401 },
  { id: 'snacks', name: 'The Snack Stall', type: 'dome', shape: 'kiosk', fn: 'snacks', th: 0.98, d: 29.5, s: 0.9, seed: 402 },
  { id: 'toyshop', name: 'The Toy Workshop', type: 'hall', shape: 'tent', fn: 'toyshop', th: 2.35, d: 30.5, s: 0.92, seed: 403 },
  { id: 'ballpit', name: 'The Ball-Pit Hall', type: 'hall', shape: 'bulb', fn: 'ballpit', th: 3.1, d: 30.5, s: 1.02, seed: 404 },
  { id: 'puppet', name: 'The Puppet & Story Pod', type: 'dome', shape: 'onion', fn: 'puppet', th: -2.43, d: 30, s: 1.0, seed: 405 },
  { id: 'minders', name: "The Minders' Lodge", type: 'tower', shape: 'lodge', fn: 'minders', th: -1.68, d: 29.5, s: 1.1, seed: 406 },
  { id: 'familya', name: 'The Bunk House', type: 'dome', fn: 'playfamily', th: -0.93, d: 30, s: 1.12, seed: 407 },
];

export const JELLY_4 = {
  id: 'playground',
  name: 'The Playground Bell',
  seed: 4,
  position: J4_POS,
  // sunny coral-orange bell, warm brown-rose body, mint veins and tentacles
  theme: {
    bellColor: new THREE.Color(1.0, 0.5, 0.26), bellEmissive: new THREE.Color(0.1, 0.36, 0.24), silver: 1, veinTint: new THREE.Color(0.55, 1.0, 0.75), bellOpacity: 0.13,
    bodyColor: new THREE.Color(0.42, 0.22, 0.2), bodyEmissive: new THREE.Color(0.5, 0.2, 0.14),
    tentColor: new THREE.Color(0.7, 1.0, 0.85),
  },
  hero: false,
  ring: null,
  plaza: { r: 22.5, play: true },
  play: { entry: J4_T3 },        // the Great Play Frame and the play structures (src/playground.js)
  buildings: PLAY_BUILDINGS,
  spawn: { th: J4_T3, d: 20.5 }, // key 4: on the plaza, facing the Great Play Frame
};

/* ------------------------------------------------------------------ jelly 5: The Drift Bazaar (round 9) */
// Tunnel 4 uses jelly 3's last free door, J3_T4, in the gap between the Tide-Watcher's Hut (-0.355) and the
// Pilgrims' Rest (-1.746): clear of the causeway (T3 = 2.787), whose basin is a ring at r 9.6-17.2 that the
// exit path only crosses as paving at r > 22.5. Jelly 5 hangs ~420 m on, at about (-275, 755), 14 m up (6 m below
// the Temple), so the ring keeps bending the same way. Its door back faces jelly 3 (J5_T4). Its SECOND door is
// reserved for tunnel 6 (to jelly 6, round 10) at J5_T6 = -2.49: no building within ~0.45 rad of it (it points
// at jelly 6's planned spot, about (-530, 420)).
const J3_T4 = -1.3;
const J5_POS = [-275, 14, 755];
const J5_T4 = 1.62;           // jelly 5's door for tunnel 4 (towards jelly 3)
export const J5_T6 = -2.49;   // jelly 5's door for tunnel 6 (to jelly 6, used in round 10)
const BAZAAR_BUILDINGS = [
  { id: 'teahall', name: 'The Tea & Food Hall', type: 'hall', shape: 'canopy', fn: 'teahall', th: -0.32, d: 31, s: 1.18, seed: 501 },
  { id: 'guild', name: "The Traders' Guild House", type: 'tower', shape: 'guild', fn: 'guild', th: 2.42, d: 29.5, s: 1.25, seed: 502 },
  { id: 'weighhouse', name: 'The Weigh-House', type: 'dome', fn: 'weighhouse', th: -1.02, d: 30, s: 1.12, seed: 503 },
  { id: 'lanternmaker', name: "The Lantern-Maker's", type: 'dome', shape: 'lantern', fn: 'lanternmaker', th: 0.4, d: 29.5, s: 1.0, seed: 504 },
  { id: 'clothhouse', name: 'The Dye & Cloth House', type: 'hall', fn: 'clothhouse', th: -1.72, d: 31, s: 1.0, seed: 505 },
  { id: 'curios', name: 'The Curio Shop', type: 'dome', shape: 'onion', fn: 'curios', th: 1.02, d: 29.5, s: 0.92, seed: 506 },
  { id: 'porters', name: "The Porters' Rest", type: 'tower', shape: 'stack', fn: 'porters', th: 3.12, d: 30, s: 1.0, seed: 507 },
];

export const JELLY_5 = {
  id: 'bazaar',
  name: 'The Drift Bazaar',
  seed: 5,
  position: J5_POS,
  // saffron-gold bell, bronze ribs and body, amber-bronze tentacles
  theme: {
    bellColor: new THREE.Color(1.0, 0.78, 0.3), bellEmissive: new THREE.Color(0.26, 0.16, 0.04), veinTint: new THREE.Color(0.85, 0.5, 0.2), silver: 1, bellOpacity: 0.12,
    bodyColor: new THREE.Color(0.4, 0.26, 0.1), bodyEmissive: new THREE.Color(0.5, 0.28, 0.08),
    tentColor: new THREE.Color(1.0, 0.72, 0.36),
  },
  hero: false,
  ring: null,
  plaza: { r: 22.5, r0: 0.6, market: true },   // paved right to the middle (the food court), no planters (the market has its own clutter)
  market: { entry: J5_T4, reserved: J5_T6, avenues: [-0.32, 2.42] }, // the Grand Awning, the food court and the market lanes (src/bazaar.js)
  buildings: BAZAAR_BUILDINGS,
  spawn: { th: J5_T4, d: 7.2 },                // key 5: under the Grand Awning, facing the food court
};

/* ------------------------------------------------------------------ jelly 6: The Hatchery Garden (round 10) */
// The jelly that closes the ring 1 - 2 - 3 - 5 - 6 - 4 - 1. It hangs at about (-530, 420), 8 m up: 424 m from the
// Playground and 421 m from the Bazaar, so tunnels 5 and 6 are the same long walk as the others. Its two doors face
// the Playground's reserved door (J6_T5 -> J4_T5) and the Bazaar's (J6_T6 -> J5_T6); both are now used, so every
// bell has exactly two doors. The buildings keep ~0.65 rad clear of both doors.
const J6_POS = [-530, 8, 420];
const J6_T5 = 2.88;           // jelly 6's door for tunnel 5 (towards jelly 4)
const J6_T6 = 0.65;           // jelly 6's door for tunnel 6 (towards jelly 5)
const HATCH_BUILDINGS = [
  { id: 'keeper', name: "The Keeper's House", type: 'tower', fn: 'keeper', th: 1.45, d: 29.5, s: 1.05, seed: 601 },
  { id: 'greenhouse', name: 'The Greenhouse Dome', type: 'dome', shape: 'gourd', fn: 'greenhouse', th: 2.12, d: 30.5, s: 1.0, seed: 602 },
  { id: 'roost', name: 'The Hatchling Roost', type: 'tower', shape: 'roost', fn: 'roost', th: -2.6, d: 29.5, s: 1.05, seed: 603 },
  { id: 'pottingshed', name: 'The Potting Shed', type: 'hall', fn: 'pottingshed', th: -1.95, d: 31, s: 0.9, seed: 604 },
  { id: 'hatchnursery', name: 'The Nursery Dome', type: 'dome', shape: 'egg', fn: 'hatchnursery', th: -1.28, d: 30, s: 1.15, seed: 605 },
  { id: 'sporelab', name: 'The Spore Lab', type: 'hall', shape: 'bulb', fn: 'sporelab', th: -0.62, d: 30.5, s: 0.95, seed: 606 },
  { id: 'seedvault', name: 'The Seed Vault', type: 'tower', shape: 'vault', fn: 'seedvault', th: 0.0, d: 29.5, s: 1.0, seed: 607 },
];
const NURSERY = HATCH_BUILDINGS.find((b) => b.id === 'hatchnursery');

export const JELLY_6 = {
  id: 'hatchery',
  name: 'The Hatchery Garden',
  seed: 6,
  position: J6_POS,
  // jade-to-lime bell leaning yellow-green (clearly not jelly 2's teal), deep-green ribs, lime tentacles
  theme: {
    bellColor: new THREE.Color(0.62, 1.0, 0.5), bellEmissive: new THREE.Color(0.12, 0.26, 0.06), veinTint: new THREE.Color(0.75, 1.0, 0.45), silver: 1, bellOpacity: 0.12,
    bodyColor: new THREE.Color(0.12, 0.3, 0.14), bodyEmissive: new THREE.Color(0.18, 0.42, 0.14),
    tentColor: new THREE.Color(0.8, 1.0, 0.6),
  },
  hero: false,
  ring: null,
  plaza: { r: 22.5, r0: 3.2, garden: true },   // paved out from the mound; no planters (the court has its own beds)
  garden: { entry: J6_T5, second: J6_T6, nursery: { th: NURSERY.th, d: NURSERY.d, s: NURSERY.s }, openings: HATCH_BUILDINGS.map((b) => b.th) }, // the Growing Court (src/garden.js)
  buildings: HATCH_BUILDINGS,
  spawn: { th: NURSERY.th, d: 9.3, yaw: NURSERY.th + Math.PI }, // key 6: in the Growing Court on the Nursery path, facing the Nursery Dome
};

export const JELLIES = [JELLY_1, JELLY_2, JELLY_3, JELLY_4, JELLY_5, JELLY_6];

/* ------------------------------------------------------------------ tunnels */
// from: [jelly index, angle of the doorway in that jelly]; the tunnel finds the doorways itself
export const TUNNELS = [
  // opts go to buildTunnel: bend = sideways curve (fraction of the span), sag in metres (default ~3% of the span)
  { id: 'j1-j2', name: 'Tunnel 1', from: [0, TUNNEL_TH], to: [1, T2], seed: 61, opts: { bend: 0.035 } },
  // tunnel 2 climbs 14 m, sags deeper and bends the other way, with its own violet-teal colouring
  { id: 'j2-j3', name: 'Tunnel 2', from: [1, J3_TH], to: [2, T3], seed: 97, opts: { bend: -0.06, sag: 22, swayX: 1.3, swayY: 1.0 } },
  // tunnel 3 (round 8): jelly 1's last door to the Playground; leaves jelly 1 ~20 degrees off the line, so it
  // swings round in a long lazy curve, sags gently and wears a warm coral-mint wash
  { id: 'j1-j4', name: 'Tunnel 3', from: [0, J1_T3], to: [3, J4_T3], seed: 131, opts: { bend: 0.05, sag: 16, swayX: 1.1, swayY: 0.9, emissive: new THREE.Color(0.1, 0.26, 0.18) } }, // mint veins
  // tunnel 4 (round 9): the Temple's last door to the Drift Bazaar; drops 6 m, bends the other way, a long shallow
  // sag and slower, wider sway, with a warm gold wash
  { id: 'j3-j5', name: 'Tunnel 4', from: [2, J3_T4], to: [4, J5_T4], seed: 173, opts: { bend: -0.045, sag: 19, swayX: 1.25, swayY: 0.8, emissive: new THREE.Color(0.26, 0.17, 0.04) } },
  // tunnels 5 and 6 (round 10) close the ring through the Hatchery Garden, both with a cool green wash.
  // Tunnel 5: the Playground's reserved door to the Hatchery; climbs 4 m, a gentle S-bend, quick small sway
  { id: 'j4-j6', name: 'Tunnel 5', from: [3, J4_T5], to: [5, J6_T5], seed: 211, opts: { bend: 0.04, sag: 14, swayX: 0.95, swayY: 1.05, colorA: new THREE.Color(0.6, 1.0, 0.78), colorB: new THREE.Color(0.72, 1.0, 0.52), emissive: new THREE.Color(0.06, 0.24, 0.12) } },
  // Tunnel 6: the Bazaar's reserved door to the Hatchery; drops 6 m, bends the other way, the deepest sag, slow wide sway
  { id: 'j5-j6', name: 'Tunnel 6', from: [4, J5_T6], to: [5, J6_T6], seed: 239, opts: { bend: -0.055, sag: 24, swayX: 1.35, swayY: 0.85, colorA: new THREE.Color(0.55, 0.95, 0.85), colorB: new THREE.Color(0.7, 1.0, 0.5), emissive: new THREE.Color(0.1, 0.26, 0.06) } },
];
