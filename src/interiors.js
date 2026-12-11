// Only ONE interior is drawn at a time: the nearest one within its range. District interiors are
// built the first time you come within PREBUILD metres of their building, then cached (hidden).
// The scene has a fixed pair of real point lights (they were the hero house's chandelier and sleeping
// pod lamp); whichever interior is showing borrows them, so the light count never changes and no
// shader ever has to recompile.
import * as THREE from 'three';

const PREBUILD = 30, BUILD_GAP = 0.35; // metres; seconds between lazy builds

export class InteriorManager {
  /**
   * parent: the group interiors are added to; lights: the shared real lights (they live in jelly 1's
   * group); offset: this jelly's position minus jelly 1's, so another jellyfish's rooms can borrow them;
   * home: where the lights rest when no interior needs them (the hero house's chandelier and pod lamp)
   */
  constructor(parent, lights, { offset = null, home = null } = {}) {
    this.parent = parent; this.lights = lights; this.offset = offset;
    this.home = home || lights.map((l) => ({ pos: l.position.clone(), intensity: l.intensity, distance: l.distance }));
    this.slots = []; this.active = null; this.sinceBuild = 1; this.onBuilt = null;
    this.builtCount = 0;
  }
  /** slot: { id, center, range, interior? (already built), build? () => interior, inside(p) -> bool, hero? } */
  add(slot) { slot.interior ??= null; if (slot.interior) slot.interior.group.visible = false; this.slots.push(slot); return slot; }

  ensure(slot) {
    if (slot.interior) return slot.interior;
    const t0 = performance.now();
    slot.interior = slot.build();
    slot.interior.group.visible = false;
    // shadow policy: furniture never casts sun shadows (the shadow map is only redrawn now and then,
    // so a lazily built chair or basin would leave a stale shadow behind; see renderer.js)
    if (!slot.hero) slot.interior.group.traverse((o) => { if (o.isMesh && o.name !== 'sunLiner') o.castShadow = false; });
    this.parent.add(slot.interior.group);
    slot.buildMs = performance.now() - t0;
    this.builtCount++;
    this.onBuilt?.(slot);
    return slot.interior;
  }

  /** camLocal: camera position in jelly space. Returns true when the shown interior changed
   *  (the shadow map must then be redrawn: the hero interior's furniture casts shadows) */
  update(camLocal, t, dt) {
    let changed = false;
    let best = null, bd = Infinity;
    for (const s of this.slots) {
      const d = camLocal.distanceTo(s.center);
      s.dist = d;
      if (d < s.range && d < bd) { best = s; bd = d; }
    }
    if (best !== this.active) {
      if (this.active?.interior) this.active.interior.group.visible = false;
      this.active = best; changed = true;
      if (best) { this.ensure(best).group.visible = true; this.sinceBuild = 0; }
      this.placeLights();
    }
    // build the next unbuilt interior you're heading toward, one at a time
    this.sinceBuild += dt;
    if (this.sinceBuild > BUILD_GAP) {
      let next = null, nd = PREBUILD;
      for (const s of this.slots) if (!s.interior && s.dist < nd) { next = s; nd = s.dist; }
      if (next) { this.ensure(next); this.sinceBuild = 0; }
    }
    if (this.active?.interior) this.active.interior.update(t);
    return changed;
  }

  placeLights() {
    const a = this.active, anchors = a && !a.hero ? a.interior.lights : null;
    this.lights.forEach((l, i) => {
      const h = anchors ? anchors[i] : this.home[i];
      if (h) { l.position.copy(h.pos); if (anchors && this.offset) l.position.add(this.offset); l.intensity = h.intensity; l.distance = h.distance; }
      else l.intensity = 0;
    });
  }

  /** hide whatever is showing and hand the lights back (when you leave this jellyfish) */
  release() {
    if (this.active?.interior) this.active.interior.group.visible = false;
    const had = this.active !== null; this.active = null;
    for (const s of this.slots) s.dist = Infinity;
    if (had) this.placeLights();
    return had;
  }

  /** is the camera inside any building? (used to skip far-away scenery) */
  inside(camLocal) { return this.slots.some((s) => s.dist < s.range && s.inside(camLocal)); }
}
