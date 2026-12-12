// Only ONE interior is drawn at a time: the nearest one within its range. District interiors are
// built the first time you come within PREBUILD metres of their building, then cached (hidden).
// Round 7: the build runs in slices, a few milliseconds a frame, so a big room never stalls a frame.
// The scene has a fixed pair of real point lights (they were the hero house's chandelier and sleeping
// pod lamp); whichever interior is showing borrows them, so the light count never changes and no
// shader ever has to recompile.
import * as THREE from 'three';
import { aoSafe } from './optimize.js';

const PREBUILD = 30, BUILD_GAP = 0.35; // metres; seconds between lazy builds
const SLICE_MS = 12; // round 7: a lazy build gets about this much of a frame (in slices), not one long hitch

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
    this.builtCount = 0; this.pending = null;
  }
  /** slot: { id, center, range, interior? (already built), build? () => interior, inside(p) -> bool, hero? } */
  add(slot) { slot.interior ??= null; if (slot.interior) slot.interior.group.visible = false; this.slots.push(slot); return slot; }

  ensure(slot) {
    if (slot.interior) return slot.interior;
    // finish it now (it was needed before its slices were done, or a tool asked for it)
    if (this.pending?.slot !== slot) this.start(slot);
    const p = this.pending;
    let r;
    do { const s0 = performance.now(); r = p.it.next(); p.slices++; const ms = performance.now() - s0; p.ms += ms; slot.maxSliceMs = Math.max(slot.maxSliceMs || 0, ms); } while (!r.done);
    return this.finish(r.value);
  }

  /** begin building a slot's interior in slices */
  start(slot) {
    const it = slot.steps ? slot.steps() : (function* () { return slot.build(); })();
    this.pending = { slot, it, ms: 0, slices: 0 };
  }

  /** run slices of the pending build until the frame budget is spent; true when it finished */
  step(budgetMs = SLICE_MS) {
    const p = this.pending; if (!p) return false;
    const t0 = performance.now();
    let r;
    do {
      const s0 = performance.now();
      r = p.it.next(); p.slices++;
      p.slot.maxSliceMs = Math.max(p.slot.maxSliceMs || 0, performance.now() - s0);
    } while (!r.done && performance.now() - t0 < budgetMs * 0.5);
    p.ms += performance.now() - t0;
    if (r.done) { this.finish(r.value); return true; }
    return false;
  }

  finish(interior) {
    const p = this.pending, slot = p.slot; this.pending = null;
    slot.interior = interior;
    slot.interior.group.visible = false;
    // shadow policy: furniture never casts sun shadows (the shadow map is only redrawn now and then,
    // so a lazily built chair or basin would leave a stale shadow behind; see renderer.js)
    if (!slot.hero) slot.interior.group.traverse((o) => { if (o.isMesh && o.name !== 'sunLiner') o.castShadow = false; });
    aoSafe(slot.interior.group);
    this.parent.add(slot.interior.group);
    slot.buildMs = p.ms; slot.slices = p.slices;
    this.builtCount++;
    this.onBuilt?.(slot);
    return slot.interior;
  }

  /** camLocal: camera position in jelly space. Returns true when the shown interior changed
   *  (the shadow map must then be redrawn: the hero interior's furniture casts shadows) */
  update(camLocal, t, dt, hint = null) {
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
    // build the next unbuilt interior you're heading toward, one at a time, a slice per frame
    this.sinceBuild += dt;
    if (this.pending) { if (this.step()) this.sinceBuild = 0; }
    else if (this.sinceBuild > BUILD_GAP) {
      let next = null, nd = Infinity;
      for (const s of this.slots) if (!s.interior && s.dist < Math.max(PREBUILD, s.range + 14) && s.dist < nd) { next = s; nd = s.dist; }
      // round 8: on the way in (walking a tunnel toward this jellyfish), build the rooms nearest the arrival
      // door ahead of time, in slices, so nothing is left to build when you step off the jetty
      // (all of them, nearest the door first: a tunnel's second half is ~30 s, and every room takes well under one)
      if (!next && hint) for (const s of this.slots) { const d = hint.distanceTo(s.center); if (!s.interior && d < nd) { next = s; nd = d; } }
      if (next) { this.start(next); this.step(); }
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

  /** true while nothing near `hint` is left to build (round 8: the tunnel pre-build is done) */
  warmDone() { return !this.pending && this.slots.every((s) => s.interior); }

  /** is the camera inside any building? (used to skip far-away scenery) */
  inside(camLocal) { return this.slots.some((s) => s.dist < s.range && s.inside(camLocal)); }
}
