// The jellyfish of the exhibition, as data. The scene is just this list: each entry becomes one whole
// flying jellyfish with its town (see buildJelly() in src/jelly.js), and TUNNELS joins them with
// walkable organic tubes (see buildTunnel() in src/tunnel.js). Jelly 1 is the residential chitin
// district, jelly 2 the Assembly Bell, 3 the temple, 4 the playground, 5 the market, 6 the garden hatchery.
//
// Round 12 (Steve: "move the meeting place jelly into the middle with the 5 around, so there will be more
// connections, and reduce tunnel sizes by 20 percent"): a hub. The Assembly Bell hangs in the middle and the
// other five sit on a ring round it, 72 degrees apart, in the order 1 - 4 - 6 - 5 - 3 (so the four outer tunnels
// that already existed keep their doors). Five spokes join the hub to each of them, five tunnels run round the
// outside: 10 in all. The Chitin Quarter stays where it always was (the origin).
import * as THREE from 'three';

const TAU = Math.PI * 2;
/** round 12: centre of the Assembly Bell to the centre of each outer jelly (m). Spokes come out ~245 m door to
 *  door, the outer tunnels ~300 m (a regular pentagon's side is 1.176 x its radius) */
export const RING_R = 335;
const PSI = -0.78;                       // the direction from jelly 1 to the hub
const HUB = [RING_R * Math.sin(PSI), 6, RING_R * Math.cos(PSI)];
/** where ring place k sits (0 = jelly 1, then 4, 6, 5, 3 going round), at height y */
const ringAt = (k, y) => { const ph = PSI + Math.PI + k * TAU / 5; return [HUB[0] + RING_R * Math.sin(ph), y, HUB[2] + RING_R * Math.cos(ph)]; };
const J1_POS = [0, 0, 0], J4_POS = ringAt(1, 4), J6_POS = ringAt(2, 8), J5_POS = ringAt(3, 14), J3_POS = ringAt(4, 20);
/** the angle (as used for doors: direction (sin th, cos th)) from one position to another */
const toward = (a, b) => Math.atan2(b[0] - a[0], b[2] - a[2]);
// the hub's five doors, each facing its outer jelly exactly (72 degrees apart)
const H1 = toward(HUB, J1_POS), H4 = toward(HUB, J4_POS), H6 = toward(HUB, J6_POS), H5 = toward(HUB, J5_POS), H3 = toward(HUB, J3_POS);
// Door angles in the outer jellies. Each faces the jelly it leads to, nudged by up to ~0.2 rad where a building or
// an older layout is in the way (the tunnel then bends gently, as tunnel 3 always did). The checker that chose
// these is tools/doorcheck.mjs.
const J1_SPOKE = -0.625;    // between the Lookout and the Brood House (the chord is -0.78)
const J1_T3 = -1.92;        // to the Playground: the old tunnel-3 door, between the Workshop and the Stargazer's Spire
const J1_T7 = 0.0;          // to the Temple (new tunnel 7): straight out past the front of the hero house

// Building types share one shape kit (src/buildings/districtBuilding.js): dome, tower, hall.
// fn = what the building is for; it picks the interior (src/buildings/districtInteriors.js).
// th = angle round the jellyfish (0 = in front of the hero house), d = distance from the centre (m),
// s = size, seed = variation (layout, colours, clutter).
const RESIDENTIAL_BUILDINGS = [
  { id: 'lookout', name: 'Cloudwatch Lookout', type: 'tower', fn: 'lookout', th: -0.30, d: 28.5, s: 1.05, seed: 101 },
  { id: 'brood', name: 'The Brood House', type: 'dome', fn: 'family', th: -0.97, d: 30.0, s: 1.15, seed: 102 }, // round 12: was -0.85 (the spoke door)
  { id: 'workshop', name: "Shellwright's Workshop", type: 'hall', fn: 'workshop', th: -1.55, d: 30.5, s: 0.95, seed: 103 },
  { id: 'stargazer', name: "Stargazer's Spire", type: 'tower', fn: 'stargazer', th: -2.25, d: 29.5, s: 1.25, seed: 104 },
  { id: 'elder', name: "Elder's Rest", type: 'dome', fn: 'elder', th: -2.85, d: 30.5, s: 1.25, seed: 105 },
  { id: 'hearth', name: 'Hearth Hall', type: 'hall', fn: 'kitchen', th: 2.95, d: 31.5, s: 1.1, seed: 106 },
  { id: 'lampkeeper', name: "Lamp-Keeper's Tower", type: 'tower', fn: 'lampkeeper', th: 2.35, d: 28.5, s: 1.0, seed: 107 },
  { id: 'nursery', name: 'Nursery Pod', type: 'dome', fn: 'nursery', th: 1.85, d: 29.5, s: 1.0, seed: 108 },
  { id: 'hermit', name: "Hermit's Shell", type: 'dome', fn: 'single', th: 0.30, d: 29.5, s: 0.95, seed: 109 },
  { id: 'rookery', name: 'Skyray Rookery', type: 'tower', fn: 'rookery', th: -1.20, d: 37.5, s: 0.95, seed: 110 },
  { id: 'weaver', name: "Weaver's Home", type: 'dome', fn: 'weaver', th: 2.61, d: 37.0, s: 0.9, seed: 111 },
  { id: 'trading', name: 'Trading Hall', type: 'hall', fn: 'trading', th: 2.1, d: 37.0, s: 0.78, seed: 112 }, // round 12: was -0.555, d 36.5 (on the spoke's path)
];

export const JELLY_1 = {
  id: 'residential',
  name: 'The Chitin Quarter',
  seed: 1,
  position: J1_POS,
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

/* ------------------------------------------------------------------ jelly 2: The Assembly Bell (the hub, round 12) */
// Five doors, one facing each outer jelly. The great hall in the middle faces the door to the Chitin Quarter (T2);
// the seven buildings round the plaza sit in the five gaps between the doors (one or two to a gap), at least
// ~0.3 rad from every door so the paths and jetties run clear.
const T2 = H1;              // the hall's door faces the spoke from jelly 1
const gapMid = (a, b) => a + (((b - a) % TAU) + TAU) % TAU / 2; // half-way round from door a to door b
const G14 = gapMid(H1, H4), G46 = gapMid(H4, H6), G65 = gapMid(H6, H5), G53 = gapMid(H5, H3), G31 = gapMid(H3, H1);
const ASSEMBLY_BUILDINGS = [
  // the great hall in the middle, its door facing the tunnel from jelly 1 (a building at d = 0 faces th + PI)
  { id: 'assembly', name: 'The Assembly Hall', type: 'hall', shape: 'assembly', fn: 'assembly', th: T2 - Math.PI, d: 0, s: 2.45, seed: 201 },
  { id: 'spire', name: "The Speaker's Spire", type: 'tower', fn: 'speaker', th: G65, d: 30.5, s: 1.35, seed: 202 },   // behind the hall (= T2 + PI)
  { id: 'cloakroom', name: 'The Cloak Pod', type: 'dome', fn: 'cloakroom', th: G14 + 0.32, d: 29.5, s: 0.95, seed: 203 },
  { id: 'greeting', name: 'The Greeting Pod', type: 'dome', fn: 'greeting', th: G14 - 0.32, d: 29.5, s: 0.9, seed: 204 }, // by the door from jelly 1
  { id: 'scribes', name: "The Scribes' Room", type: 'hall', fn: 'scribes', th: G46, d: 31, s: 0.9, seed: 205 },
  { id: 'archive', name: 'The Record Tower', type: 'tower', fn: 'archive', th: G31, d: 30, s: 1.05, seed: 206 },
  { id: 'council', name: 'The Council Pod', type: 'dome', fn: 'council', th: G53 - 0.32, d: 30, s: 1.1, seed: 207 },
  { id: 'refectory', name: "Members' Refectory", type: 'hall', fn: 'kitchen', th: G53 + 0.32, d: 31, s: 0.85, seed: 208 },
];

export const JELLY_2 = {
  id: 'assembly',
  name: 'The Assembly Bell',
  seed: 2,
  position: HUB,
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
// Round 12: three doors. The spoke from the hub (T3) is the main way in: the causeway and the temple's door face it.
// The two ring doors (to the Chitin Quarter and to the Bazaar) sit ~54 degrees either side. The buildings round the
// basin keep their old places (TB = the old tunnel-2 angle they were laid out from); every door misses them.
const T3 = toward(J3_POS, HUB);           // in jelly 3, the angle of the spoke door
const J3_T7 = toward(J3_POS, J1_POS);     // to the Chitin Quarter (tunnel 7)
const J3_T4 = toward(J3_POS, J5_POS);     // to the Drift Bazaar (tunnel 4)
const TB = 2.787;
const TEMPLE_BUILDINGS = [
  // the Spiral Temple in the middle of the basin, its door facing the spoke (and the causeway)
  { id: 'temple', name: 'The Spiral Temple', type: 'tower', shape: 'temple', fn: 'temple', th: T3 - Math.PI, d: 0, s: 1, seed: 301 },
  { id: 'offering', name: 'The Offering Shrine', type: 'dome', fn: 'offering', th: TB + 0.85, d: 30, s: 1.05, seed: 302 },
  { id: 'bellringer', name: "The Bell-Ringer's Pod", type: 'tower', fn: 'bellringer', th: TB - 0.85, d: 29.5, s: 1.15, seed: 303 },
  { id: 'pilgrims', name: "The Pilgrims' Rest", type: 'hall', fn: 'pilgrims', th: TB + 1.75, d: 31, s: 0.95, seed: 304 },
  { id: 'censers', name: 'The Censer Store', type: 'dome', fn: 'censers', th: TB - 1.75, d: 30, s: 0.9, seed: 305 },
  { id: 'tidewatch', name: "The Tide-Watcher's Hut", type: 'tower', fn: 'tidewatch', th: TB + Math.PI, d: 30, s: 1.0, seed: 306 },
];

export const JELLY_3 = {
  id: 'temple',
  name: 'The Temple of the Tide',
  seed: 3,
  position: J3_POS,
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
// Round 12: next round the ring from the Chitin Quarter. Its two old doors stay (tunnel 3 to jelly 1, tunnel 5 to
// jelly 6, each now ~0.2 rad off the straight line, so those tunnels bend a little); the spoke door faces the hub,
// where the Acorn House stood (it moved round to 0.1).
const J4_T3 = 1.6;            // jelly 4's door for tunnel 3 (towards jelly 1); the Great Play Frame faces it
const J4_T5 = -0.26;          // jelly 4's door for tunnel 5 (to jelly 6)
const J4_SPOKE = toward(J4_POS, HUB);
const PLAY_BUILDINGS = [
  { id: 'familyb', name: 'The Acorn House', type: 'dome', shape: 'acorn', fn: 'playfamily', th: 0.1, d: 30, s: 1.2, seed: 401 }, // round 12: was 0.36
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
// Round 12: three doors: tunnel 4 from the Temple (the market's arrival side: the Grand Awning faces it), tunnel 6
// to the Hatchery (its old door), and the spoke from the hub, where the Porters' Rest stood (it moved to -2.89).
const J5_T4 = toward(J5_POS, J3_POS);   // jelly 5's door for tunnel 4 (towards jelly 3)
const J5_T6 = -2.49;                    // jelly 5's door for tunnel 6 (to jelly 6)
const J5_SPOKE = toward(J5_POS, HUB);
const BAZAAR_BUILDINGS = [
  { id: 'teahall', name: 'The Tea & Food Hall', type: 'hall', shape: 'canopy', fn: 'teahall', th: -0.32, d: 31, s: 1.18, seed: 501 },
  { id: 'guild', name: "The Traders' Guild House", type: 'tower', shape: 'guild', fn: 'guild', th: 2.42, d: 29.5, s: 1.25, seed: 502 },
  { id: 'weighhouse', name: 'The Weigh-House', type: 'dome', fn: 'weighhouse', th: -1.02, d: 30, s: 1.12, seed: 503 },
  { id: 'lanternmaker', name: "The Lantern-Maker's", type: 'dome', shape: 'lantern', fn: 'lanternmaker', th: 0.4, d: 29.5, s: 1.0, seed: 504 },
  { id: 'clothhouse', name: 'The Dye & Cloth House', type: 'hall', fn: 'clothhouse', th: -1.72, d: 31, s: 1.0, seed: 505 },
  { id: 'curios', name: 'The Curio Shop', type: 'dome', shape: 'onion', fn: 'curios', th: 1.02, d: 29.5, s: 0.92, seed: 506 },
  { id: 'porters', name: "The Porters' Rest", type: 'tower', shape: 'stack', fn: 'porters', th: -2.89, d: 30, s: 1.0, seed: 507 }, // round 12: was 3.12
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
  market: { entry: J5_T4, reserved: J5_T6, avenues: [J5_SPOKE, -0.32, 2.42] }, // the Grand Awning, the food court and the market lanes (src/bazaar.js)
  buildings: BAZAAR_BUILDINGS,
  spawn: { th: J5_T4, d: 7.2 },                // key 5: under the Grand Awning, facing the food court
};

/* ------------------------------------------------------------------ jelly 6: The Hatchery Garden (round 10) */
// Round 12: its two old doors stay (tunnels 5 and 6); the spoke door from the hub (J6_SPOKE) sits between the
// Keeper's House and the Greenhouse, and the Growing Court gets a third path out to it.
const J6_T5 = 2.88;           // jelly 6's door for tunnel 5 (towards jelly 4)
const J6_T6 = 0.65;           // jelly 6's door for tunnel 6 (towards jelly 5)
const J6_SPOKE = toward(J6_POS, HUB);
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
  garden: { entry: J6_T5, second: J6_T6, more: [J6_SPOKE], nursery: { th: NURSERY.th, d: NURSERY.d, s: NURSERY.s }, openings: HATCH_BUILDINGS.map((b) => b.th) }, // the Growing Court (src/garden.js)
  buildings: HATCH_BUILDINGS,
  spawn: { th: NURSERY.th, d: 9.3, yaw: NURSERY.th + Math.PI }, // key 6: in the Growing Court on the Nursery path, facing the Nursery Dome
};

export const JELLIES = [JELLY_1, JELLY_2, JELLY_3, JELLY_4, JELLY_5, JELLY_6];

/* ------------------------------------------------------------------ tunnels */
// from: [jelly index, angle of the doorway in that jelly]; the tunnel finds the doorways itself.
// opts go to buildTunnel: bend = sideways curve (fraction of the span), sag in metres, swayX / swayY = sway size,
// emissive / colorA / colorB = the tint. Round 12: 20 % shorter (the jellies are closer) and 20 % narrower
// (src/tunnel.js), and four new spokes plus tunnel 7 close the hub. The sags are 80 % of round 10's.
export const TUNNELS = [
  // the spokes: the Assembly Bell to each outer jelly (tunnels 1 and 2 keep their names: jelly 1 and the Temple)
  { id: 'j1-j2', name: 'Tunnel 1', from: [0, J1_SPOKE], to: [1, H1], seed: 61, opts: { bend: 0.03, sag: 8 } },
  // tunnel 2 climbs 14 m, sags deeper and bends the other way, with its own violet-teal colouring
  { id: 'j2-j3', name: 'Tunnel 2', from: [1, H3], to: [2, T3], seed: 97, opts: { bend: -0.05, sag: 15, swayX: 1.3, swayY: 1.0 } },
  // the outer ring. Tunnel 3: the Chitin Quarter to the Playground, a long lazy curve, warm coral-mint wash
  { id: 'j1-j4', name: 'Tunnel 3', from: [0, J1_T3], to: [3, J4_T3], seed: 131, opts: { bend: 0.03, sag: 13, swayX: 1.1, swayY: 0.9, emissive: new THREE.Color(0.1, 0.26, 0.18) } }, // mint veins
  // tunnel 4: the Temple to the Drift Bazaar; drops 6 m, bends the other way, slower wider sway, warm gold wash
  { id: 'j3-j5', name: 'Tunnel 4', from: [2, J3_T4], to: [4, J5_T4], seed: 173, opts: { bend: -0.04, sag: 15, swayX: 1.25, swayY: 0.8, emissive: new THREE.Color(0.26, 0.17, 0.04) } },
  // tunnels 5 and 6 through the Hatchery Garden, both with a cool green wash.
  // Tunnel 5: the Playground to the Hatchery; climbs 4 m, a gentle S-bend, quick small sway
  { id: 'j4-j6', name: 'Tunnel 5', from: [3, J4_T5], to: [5, J6_T5], seed: 211, opts: { bend: 0.03, sag: 11, swayX: 0.95, swayY: 1.05, colorA: new THREE.Color(0.6, 1.0, 0.78), colorB: new THREE.Color(0.72, 1.0, 0.52), emissive: new THREE.Color(0.06, 0.24, 0.12) } },
  // Tunnel 6: the Bazaar to the Hatchery; drops 6 m, bends the other way, the deepest sag, slow wide sway
  { id: 'j5-j6', name: 'Tunnel 6', from: [4, J5_T6], to: [5, J6_T6], seed: 239, opts: { bend: -0.045, sag: 19, swayX: 1.35, swayY: 0.85, colorA: new THREE.Color(0.55, 0.95, 0.85), colorB: new THREE.Color(0.7, 1.0, 0.5), emissive: new THREE.Color(0.1, 0.26, 0.06) } },
  // round 12. Tunnel 7 closes the outer ring: the Temple down to the Chitin Quarter, the biggest drop (20 m); a long
  // shallow sag, an outward bow, a slow sway, a pearl-violet wash
  { id: 'j3-j1', name: 'Tunnel 7', from: [2, J3_T7], to: [0, J1_T7], seed: 263, opts: { bend: 0.04, sag: 10, swayX: 1.2, swayY: 0.75, emissive: new THREE.Color(0.2, 0.12, 0.26) } },
  // the new spokes, each its own shape. Tunnel 8: the hub to the Playground, short and bouncy, coral wash
  { id: 'j2-j4', name: 'Tunnel 8', from: [1, H4], to: [3, J4_SPOKE], seed: 281, opts: { bend: -0.035, sag: 9, swayX: 0.9, swayY: 1.1, emissive: new THREE.Color(0.24, 0.14, 0.1) } },
  // Tunnel 9: the hub up to the Bazaar (8 m), a gentle rise with a soft S, slow sway, teal-gold wash
  { id: 'j2-j5', name: 'Tunnel 9', from: [1, H5], to: [4, J5_SPOKE], seed: 307, opts: { bend: 0.045, sag: 7, swayX: 1.15, swayY: 0.8, emissive: new THREE.Color(0.12, 0.2, 0.1) } },
  // Tunnel 10: the hub to the Hatchery, a deep hammock sag and wide sway, teal-lime wash
  { id: 'j2-j6', name: 'Tunnel 10', from: [1, H6], to: [5, J6_SPOKE], seed: 331, opts: { bend: -0.05, sag: 14, swayX: 1.3, swayY: 0.95, emissive: new THREE.Color(0.06, 0.24, 0.16) } },
];
