// One whole flying jellyfish and its town, as a single reusable unit:
//   buildJelly({ seed, position, theme, buildings, ramp, ring, hero })
// It makes the jellyfish (bell, body, tentacles), the floating platform with the hero house (if any),
// the district buildings, the streets, the interiors (one shown at a time) and the walking rules.
// The scene is a list of these (src/jellies.js). Today the list has one entry; jellies 2–6 slot in
// the same way, joined later by walkable organic tunnels (see ROADMAP.md).
import * as THREE from 'three';
import { makeTownJelly } from './jellyfish.js';
import { buildPlatform } from './platform.js';
import { buildDistrict } from './district.js';
import { buildStreets, rampGap } from './streets.js';
import { buildChitinHouse } from './buildings/chitinHouse.js';
import { buildChitinInterior } from './buildings/chitinInterior.js';
import { buildDistrictInterior } from './buildings/districtInteriors.js';
import { InteriorManager } from './interiors.js';
import { circleBlockers } from './nav.js';

/**
 * @param cfg  an entry from src/jellies.js
 * @param o.status  optional progress callback (text)
 * @returns { cfg, group, jelly, platform, house, heroInterior, district, streets, interiors, registerNav(world), update(t, dt, camera, walking), setTentacleFraction(f) }
 */
export async function buildJelly(cfg, { status = () => {}, frame = async () => {} } = {}) {
  const group = new THREE.Group(); group.name = 'jelly:' + cfg.id;
  group.position.set(...cfg.position);

  status('Growing the jellyfish…'); await frame();
  const jelly = makeTownJelly(cfg.theme, { name: 'townJelly:' + cfg.id, seed: cfg.seed });
  group.add(jelly.group);

  status('Paving the street…'); await frame();
  const platform = buildPlatform({ gaps: cfg.ramp ? [rampGap(cfg.ramp)] : [] });
  group.add(platform.group);

  let house = null, heroInterior = null;
  if (cfg.hero) {
    status('Growing the chitin shell…'); await frame();
    house = buildChitinHouse(); group.add(house.group);
    status('Furnishing the inside…'); await frame();
    heroInterior = buildChitinInterior(house); group.add(heroInterior.group, heroInterior.lightsGroup);
  }

  status('Raising the neighbourhood…'); await frame();
  const district = buildDistrict(cfg.buildings);
  group.add(district.group);
  const streets = buildStreets({ ramp: cfg.ramp, ring: cfg.ring, buildings: district.buildings, seed: cfg.seed + 6 });
  group.add(streets.group);

  /* ---------------- interiors: one at a time, built on approach */
  const furniture = []; // circle blockers of every interior built so far (with their floor level)
  const interiors = new InteriorManager(group, heroInterior ? heroInterior.lights : []);
  if (house) {
    interiors.add({ id: 'hero', hero: true, center: house.main.center.clone(), range: 26, interior: heroInterior, inside: (p) => house.main.inside(p, 0.1) || house.pod.inside(p, 0.1) });
  }
  for (const b of district.buildings) {
    interiors.add({
      id: b.spec.id, b, center: b.center.clone().setY(b.base + 1.6), range: Math.min(20, b.R0 + 7.5),
      build: () => { const it = buildDistrictInterior(b); furniture.push(...it.blockers); return it; },
      inside: (p) => { const L = b.local(p.x, p.z), y = p.y - b.base; return y > -0.2 && y < b.H && L.d < b.car.radiusAt(L.th, Math.max(0.05, Math.min(y, b.H - 0.1))) - 0.1; },
    });
  }

  /* ---------------- walking (all in jelly space) */
  const surfaces = [], blockers = [];
  surfaces.push((x, z) => platform.walkable(x, z) ? Math.max(platform.groundAt(x, z), house ? house.groundAt(x, z) : 0) : null);
  blockers.push((x, z, g) => g > -3 && (platform.blocked(x, z) || (house && (house.blocked(x, z) || heroInterior.blocked(x, z)))));
  surfaces.push(...streets.surfaces); blockers.push(streets.blocked);
  for (const b of district.buildings) { surfaces.push(...b.nav.surfaces); blockers.push(b.nav.blocked); }
  blockers.push(circleBlockers(furniture));

  const pos = group.position;
  const registerNav = (world) => {
    for (const f of surfaces) world.addSurface((x, z) => { const h = f(x - pos.x, z - pos.z); return h === null ? null : h + pos.y; });
    for (const f of blockers) world.addBlocker((x, z, g) => f(x - pos.x, z - pos.z, g - pos.y));
  };

  const camLocal = new THREE.Vector3();
  let wasInside = null, wasHero = null, wasFar = null;
  // small street clutter (lamps, kerb beads, pods) is pixel-sized from far away: skip it there
  const streetSmall = [streets.group.getObjectByName('streetProps'), streets.group.getObjectByName('glowSprites')].filter(Boolean);
  return {
    cfg, group, jelly, platform, house, heroInterior, district, streets, interiors, registerNav,
    setTentacleFraction: (f) => jelly.setTentacleFraction(f),
    /** returns { inside, shadowsDirty } */
    update(t, dt, camera, walking) {
      camLocal.copy(camera.position).sub(pos);
      let shadowsDirty = false;
      if (house) {
        const dp = house.main.center, doorZ = dp.z + house.main.radiusAt(0, 1.2);
        const near = Math.hypot(camLocal.x - dp.x, camLocal.z - doorZ) < 3.6;
        house.doorObj.target = walking && !near ? 0 : 1;
        if (house.doorObj.update(dt)) shadowsDirty = true;
      }
      if (district.update(camLocal, dt)) shadowsDirty = true;
      if (interiors.update(camLocal, t, dt)) shadowsDirty = true;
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
}
