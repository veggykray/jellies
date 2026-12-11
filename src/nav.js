// Walking on several levels. The world is a set of walkable SURFACES (each answers "how high is the
// ground here, or null if I'm not here") plus BLOCKERS (walls, furniture) that know which level they
// stand on. Because a point can have several surfaces above each other (the jellyfish floor under a
// ramp, a tower's ground floor under its upper floor), we always pick the highest surface that is no
// more than a step above our feet. That one rule gives stairs, ramps, bridges and upper floors for free.
//
//   STEP  how high you can step up (stairs, kerbs, plinths)
//   DROP  how far you're allowed to step down without it being a cliff (we never let you fall)
//   HEAD  any surface this close above the ground you'd stand on is a low ceiling: you can't go there
export const STEP = 0.6, DROP = 0.8, HEAD = 1.95;

export class NavWorld {
  constructor() { this.surfaces = []; this.blockers = []; }
  /** f(x, z) -> ground height at (x, z) or null */
  addSurface(f) { this.surfaces.push(f); return this; }
  /** f(x, z, groundY) -> true if something stands in the way at that level */
  addBlocker(f) { this.blockers.push(f); return this; }

  _heights(x, z) {
    const out = [];
    for (const f of this.surfaces) { const h = f(x, z); if (h !== null && h !== undefined) out.push(h); }
    return out;
  }
  /** ground under (x, z) for someone whose feet are at y (default: the highest ground there) */
  groundAt(x, z, y = Infinity) {
    const hs = this._heights(x, z);
    if (!hs.length) return 0;
    let best = -Infinity;
    for (const h of hs) if (h <= y + STEP && h > best) best = h;
    return best === -Infinity ? Math.min(...hs) : best;
  }
  /** can someone whose feet are at y step onto (x, z)? */
  canStand(x, z, y = Infinity) {
    const hs = this._heights(x, z);
    if (!hs.length) return false;
    let g = -Infinity;
    for (const h of hs) if (h <= y + STEP && h > g) g = h;
    if (g === -Infinity) return false;            // only ground above us: a wall
    if (y !== Infinity && y - g > DROP) return false; // a cliff edge: don't fall off
    for (const h of hs) if (h > g + STEP && h < g + HEAD) return false; // something low overhead
    for (const b of this.blockers) if (b(x, z, g)) return false;
    return true;
  }
}

/** a list of circular blockers on given levels: [{ x, z, r, y }] (y = the floor they stand on) */
export function circleBlockers(list) {
  return (x, z, g) => {
    for (const b of list) if (Math.abs(g - (b.y ?? 0)) < 1.2 && (x - b.x) ** 2 + (z - b.z) ** 2 < b.r * b.r) return true;
    return false;
  };
}
