// One whole flying jellyfish and its town, as a single reusable unit:
//   buildJelly({ seed, position, theme, buildings, ramp, ring, hero })
// It makes the jellyfish (bell, body, tentacles), the floating platform with the hero house (if any),
// the district buildings, the streets, the interiors (one shown at a time) and the walking rules.
// The scene is a list of these (src/jellies.js), joined by walkable organic tunnels (src/tunnel.js).
//
// Only the jellyfish you're in has its full town (near/far buildings, streets, interiors). Every other
// one shows a stand-in: its bell and body, plus every building's far level merged into ~5 meshes.
// A town is built the first time its jellyfish becomes active (spread over a few frames) and then kept.
import * as THREE from 'three';
import { makeTownJelly } from './jellyfish.js';
import { buildPlatform } from './platform.js';
import { buildDistrictSteps, buildDistrictBuildings, buildDistrictStandIn } from './district.js';
import { buildStreetsSteps, rampGap } from './streets.js';
import { buildChitinHouse } from './buildings/chitinHouse.js';
import { buildChitinInterior } from './buildings/chitinInterior.js';
import { buildDistrictInteriorSteps } from './buildings/districtInteriors.js';
import { InteriorManager } from './interiors.js';
import { circleBlockers } from './nav.js';
import { applyShadowPolicy } from './optimize.js';
import { buildPlaygroundSteps, playgroundStandIn } from './playground.js';
import { buildBazaarSteps, bazaarStandIn } from './bazaar.js';
import { buildGardenSteps, gardenStandIn } from './garden.js';

// round 9: a jelly's big outdoor centrepiece (built with its town): the Playground's play park, the Bazaar's market,
// (round 10) the Hatchery's Growing Court
const CENTREPIECES = {
  play: { steps: buildPlaygroundSteps, standIn: playgroundStandIn },
  market: { steps: buildBazaarSteps, standIn: bazaarStandIn },
  garden: { steps: buildGardenSteps, standIn: gardenStandIn },
};
const pieceOf = (cfg) => { for (const k of Object.keys(CENTREPIECES)) if (cfg[k]) return { ...CENTREPIECES[k], opts: cfg[k] }; return null; };

/**
 * @param cfg  an entry from src/jellies.js
 * @param o.status  optional progress callback (text);  o.frame: await one frame
 * @param o.exits   angles where tunnels leave this jellyfish (paved paths run out to them)
 * @param o.lights  the shared real interior lights (jelly 1 makes them; others borrow them)
 * @param o.lazy    true: don't build the full town yet (it's built when the jelly becomes active)
 */
export async function buildJelly(cfg, { status = () => {}, frame = async () => {}, exits = [], lights = null, lightsHome = null, origin = null, lazy = false } = {}) {
  const group = new THREE.Group(); group.name = 'jelly:' + cfg.id;
  group.position.set(...cfg.position);
  const pos = group.position;
  // round 11: the whole jelly bobs (group.position.y = restY + bob). Everything that asks where the ground, a door, a
  // room or a spawn is reads pos live (toWorld, blockWorld, camLocal below), so it all moves together for free.
  const restY = pos.y;

  status('Growing the jellyfish…'); await frame();
  const jelly = makeTownJelly(cfg.theme, { name: 'townJelly:' + cfg.id, seed: cfg.seed });
  group.add(jelly.group);

  let platform = null;
  if (cfg.hero) {
    status('Paving the street…'); await frame();
    platform = buildPlatform({ gaps: cfg.ramp ? [rampGap(cfg.ramp)] : [] });
    group.add(platform.group);
  }

  let house = null, heroInterior = null;
  if (cfg.hero) {
    status('Growing the chitin shell…'); await frame();
    house = buildChitinHouse(); group.add(house.group);
    status('Furnishing the inside…'); await frame();
    heroInterior = buildChitinInterior(house); group.add(heroInterior.group, heroInterior.lightsGroup);
  }

  status('Raising the neighbourhood…'); await frame();
  const buildings = buildDistrictBuildings(cfg.buildings);
  const piece = pieceOf(cfg);
  const standIn = buildDistrictStandIn(buildings, piece ? piece.standIn(piece.opts) : null);
  group.add(standIn);

  /* ---------------- interiors: one at a time, built on approach */
  const furniture = []; // circle blockers of every interior built so far (with their floor level)
  const extra = { surfaces: [], blockers: [] }; // walking surfaces/blockers added by interiors (tiered seating)
  const sharedLights = lights || (heroInterior ? heroInterior.lights : []);
  const offset = origin ? pos.clone().sub(origin) : null;
  const interiors = new InteriorManager(group, sharedLights, { offset, home: lightsHome });
  const warmQueue = []; // round 8: rooms just built, to be drawn once off-screen (uploads them to the GPU early)
  interiors.onBuilt = (slot) => { if (!slot.hero) warmQueue.push(slot.interior.group); };
  if (house) {
    interiors.add({ id: 'hero', hero: true, center: house.main.center.clone(), range: 26, interior: heroInterior, inside: (p) => house.main.inside(p, 0.1) || house.pod.inside(p, 0.1) });
  }
  for (const b of buildings) {
    interiors.add({
      id: b.spec.id, b, center: b.center.clone().setY(b.base + 1.6), range: Math.min(20, b.R0 + 7.5) + Math.max(0, b.R0 - 6),
      // built in slices over several frames (see InteriorManager); build() runs all the slices at once
      steps: function* () {
        const it = yield* buildDistrictInteriorSteps(b); furniture.push(...it.blockers);
        if (it.nav) { extra.surfaces.push(it.nav.surface); extra.blockers.push(it.nav.blocked); }
        return it;
      },
      inside: (p) => { const L = b.local(p.x, p.z), y = p.y - b.base; return y > -0.2 && y < b.H && L.d < b.car.radiusAt(L.th, Math.max(0.05, Math.min(y, b.H - 0.1))) - 0.1; },
    });
  }

  /* ---------------- the full town (district batches + streets), built now or when first needed */
  let district = null, streets = null, play = null, world = null, townPromise = null, townWarm = false;
  const surfaces = [], blockers = [];
  if (platform) {
    surfaces.push((x, z) => platform.walkable(x, z) ? Math.max(platform.groundAt(x, z), house ? house.groundAt(x, z) : 0) : null);
    blockers.push((x, z, g) => g > -3 && (platform.blocked(x, z) || (house && (house.blocked(x, z) || heroInterior.blocked(x, z)))));
  }
  for (const b of buildings) { surfaces.push(...b.nav.surfaces); blockers.push(b.nav.blocked); }
  blockers.push(circleBlockers(furniture));
  surfaces.push((x, z) => { for (const f of extra.surfaces) { const h = f(x, z); if (h !== null) return h; } return null; });
  blockers.push((x, z, g) => extra.blockers.some((f) => f(x, z, g)));
  // round 14: each wrapper is tagged with its jelly (owner), so the residents' walk grid can ask only this jelly's rules
  const toWorld = (f) => { const g = (x, z) => { const h = f(x - pos.x, z - pos.z); return h === null ? null : h + pos.y; }; g.owner = group; return g; };
  // round 9: a jellyfish's obstacles all sit inside its bell, so skip them outright when you're >60 m away
  const blockWorld = (f) => { const b = (x, z, g) => { const lx = x - pos.x, lz = z - pos.z; return lx * lx + lz * lz < 3600 && f(lx, lz, g - pos.y); }; b.owner = group; return b; };
  const registerNav = (w) => {
    world = w;
    for (const f of surfaces) w.addSurface(toWorld(f));
    for (const f of blockers) w.addBlocker(blockWorld(f));
    for (const t of [streets, play]) if (t) { for (const f of t.surfaces) w.addSurface(toWorld(f)); w.addBlocker(blockWorld(t.blocked)); }
  };
  const streetSmall = [];
  async function buildTown(fr = frame) {
    { const it = buildDistrictSteps(buildings); let r; while (!(r = it.next()).done) await fr(); district = r.value; } // round 8: in slices
    group.add(district.group);
    await fr();
    { // laid in slices, a frame each (round 7: was one ~130 ms frame)
      const it = buildStreetsSteps({ ramp: cfg.ramp ?? null, ring: cfg.ring ?? null, plaza: cfg.plaza ?? null, exits, buildings, seed: cfg.seed + 6 });
      let r; while (!(r = it.next()).done) await fr();
      streets = r.value;
    }
    group.add(streets.group);
    applyShadowPolicy(district.group); applyShadowPolicy(streets.group);
    streetSmall.push(...[streets.group.getObjectByName('streetProps'), streets.group.getObjectByName('glowSprites')].filter(Boolean));
    if (world) { for (const f of streets.surfaces) world.addSurface(toWorld(f)); world.addBlocker(blockWorld(streets.blocked)); }
    await fr();
    if (piece) { // round 8: the Playground's play park; round 9: the Bazaar's market
      const it = piece.steps({ ...piece.opts, seed: cfg.seed * 101 });
      let r; while (!(r = it.next()).done) await fr();
      play = r.value; group.add(play.group); applyShadowPolicy(play.group);
      if (world) { for (const f of play.surfaces) world.addSurface(toWorld(f)); world.addBlocker(blockWorld(play.blocked)); }
      await fr();
    }
  }
  // round 14 fix: remember the build (setActive() reuses townPromise; without it, the first jelly's town was built a
  // second time on top of the first when you came back to it: twice the triangles and walking rules)
  if (!lazy) { status('Laying the streets…'); townPromise = buildTown(); await townPromise; }

  const camLocal = new THREE.Vector3(), hintLocal = new THREE.Vector3(); let hintSet = false;
  let wasInside = null, wasHero = null, wasFar = null, active = !lazy;
  // round 9: from another jellyfish, the hero platform keeps only its deck and underside (the railings, lamps,
  // coral, plants, glowing beads and tendrils are sub-pixel at 400 m and cost ~16 draw calls and ~230 k triangles)
  const platformDetail = [];
  if (platform) platform.group.traverse((o) => { if (o.isMesh && !o.castShadow && o.name !== 'platform:paving' && o.name !== 'platform:chitinBody') platformDetail.push(o); });
  const showTown = (on) => {
    standIn.visible = !on;
    for (const o of platformDetail) o.visible = on;
    if (district) district.group.visible = on;
    if (streets) streets.group.visible = on;
    if (play) play.group.visible = on;
    wasHero = null; wasFar = null;
  };
  showTown(active);
  const api = {
    cfg, group, jelly, platform, house, heroInterior, buildings, standIn, interiors, registerNav, warmQueue,
    get district() { return district; }, get streets() { return streets; }, get play() { return play; },
    get active() { return active; }, get townReady() { return !!streets && (!piece || !!play); },
    setTentacleFraction: (f) => jelly.setTentacleFraction(f),
    restY,
    /** round 11: move the whole jelly to its bob height and pass the pulse to its shaders (first thing each frame).
     *  m = { bob, bobVel, pulse, pulseLag } from src/motion.js */
    animate(m) {
      pos.y = restY + m.bob;
      jelly.setMotion(m.pulse, m.pulseLag, m.bobVel);
      // the two real interior lights live in jelly 1's group; a room here borrows them at (its anchor + this jelly's
      // offset from jelly 1), and that offset changes as the two bob out of step
      if (offset && origin) { offset.copy(pos).sub(origin); if (interiors.active && !interiors.active.hero) interiors.placeLights(); }
    },
    /** round 8: every material of the full town and of the rooms built so far, made visible for one compile
     *  pass (hidden things are skipped by renderer.compile), so their shaders are ready before you arrive */
    warmShaders(renderer, camera, scene, target = null) {
      if (!district) return Promise.resolve();
      const hidden = [];
      group.traverse((o) => { if (!o.visible && !o.isLight) { hidden.push(o); o.visible = true; } });
      // compile the whole scene (with this town all showing), so the light setup matches the real frames
      // (into the same kind of target the frame is drawn into: the composer's buffer is linear, no tone
      // mapping, so a compile straight to the screen would make the wrong shader variants)
      const prev = renderer.getRenderTarget(); renderer.setRenderTarget(target);
      let p; try { p = renderer.compileAsync(scene, camera); } finally { renderer.setRenderTarget(prev); for (const o of hidden) o.visible = false; }
      return p;
    },
    get prewarmed() { return hintSet && !!district && interiors.warmDone(); },
    /** make this the jellyfish you're in (builds its town the first time, over a few frames) */
    async setActive(on, fr, warm = null) {
      if (on === active) return;
      active = on;
      if (on && !townWarm) {
        townPromise ||= buildTown(fr); await townPromise; if (!active) { showTown(false); return; }
        // round 8: upload the new town to the GPU a piece a frame before it is shown (no hitch at the swap). Done
        // the first time it becomes active, even if its town was built earlier (prebuilt from the tunnel)
        if (warm) {
          townWarm = true;
          const parts = [...district.group.children, streets.group, ...(play ? [play.group] : [])];
          if (warm.precompile) await warm.precompile(group); // shaders first, in the background (no blocking compile)
          for (const o of parts) { warm(o); await fr(); }
        }
      }
      if (!on) interiors.release();
      showTown(on);
    },
    /** returns { inside, shadowsDirty } */
    update(t, dt, camera, walking, arrival = null) {
      if (!active || !streets) return { inside: false, insideChanged: false, shadowsDirty: false }; // not built yet (or a stand-in)
      camLocal.copy(camera.position).sub(pos);
      const hint = arrival ? hintLocal.copy(arrival).sub(pos) : null; if (hint) hintSet = true;
      let shadowsDirty = false;
      if (house) {
        const dp = house.main.center, doorZ = dp.z + house.main.radiusAt(0, 1.2);
        const near = Math.hypot(camLocal.x - dp.x, camLocal.z - doorZ) < 3.6;
        house.doorObj.target = walking && !near ? 0 : 1;
        if (house.doorObj.update(dt)) shadowsDirty = true;
      }
      if (district.update(camLocal, dt)) shadowsDirty = true;
      if (interiors.update(camLocal, t, dt, hint)) shadowsDirty = true;
      const inside = interiors.inside(camLocal);
      const changed = inside !== wasInside; wasInside = inside;
      // inside the hero house you can't see the floor town at all (the platform hides it): skip it
      const inHero = inside && interiors.active?.hero === true;
      if (inHero !== wasHero) { wasHero = inHero; district.group.visible = streets.group.visible = !inHero; }
      const far = camLocal.length() > 75;
      if (far !== wasFar) { wasFar = far; for (const o of streetSmall) o.visible = !far; }
      return { inside, insideChanged: changed, shadowsDirty };
    },
  };
  return api;
}
