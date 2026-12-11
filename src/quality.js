// Low / Medium / High quality: pixel ratio, shadow resolution, post-processing, tentacle and cloud counts.
// Pixel ratio matters most: on a 4K laptop screen at 250% scaling, "2x" means drawing ~5 million
// pixels a frame. Low/Medium draw at 1x (the browser scales it up), High at 1.5x.
export const LEVELS = {
  low: { label: 'Low', pixelRatio: () => Math.min(devicePixelRatio, 1), shadow: 1024, post: 'off', tentacles: 0.3, puffs: 0.35 },
  medium: { label: 'Medium', pixelRatio: () => Math.min(devicePixelRatio, 1), shadow: 1024, post: 'bloom', tentacles: 0.6, puffs: 0.6 },
  high: { label: 'High', pixelRatio: () => Math.min(devicePixelRatio, 1.5), shadow: 2048, post: 'full', tentacles: 1, puffs: 1 },
};

export function initialQuality(params) {
  let q = params.get('q');
  if (!q) try { q = localStorage.getItem('chitin.quality'); } catch { /* private mode */ }
  return LEVELS[q] ? q : 'medium';
}

/** ctx: { renderer, post, sun, jellyfish, clouds } */
export function applyQuality(name, ctx) {
  const L = LEVELS[name] || LEVELS.medium;
  const { renderer, post, sun, jellyfish, clouds } = ctx;
  renderer.setPixelRatio(L.pixelRatio());
  renderer.setSize(innerWidth, innerHeight);
  post.setLevel(L.post);
  post.setSize(innerWidth, innerHeight);
  if (sun.shadow.mapSize.x !== L.shadow) {
    sun.shadow.mapSize.set(L.shadow, L.shadow);
    sun.shadow.map?.dispose(); sun.shadow.map = null;
  }
  sun.shadow.radius = name === 'low' ? 1 : 3;
  renderer.shadowMap.needsUpdate = true;
  jellyfish.setTentacleFraction(L.tentacles);
  clouds.setPuffFraction(L.puffs);
  try { localStorage.setItem('chitin.quality', name); } catch { /* private mode */ }
  return L;
}

/**
 * Safety net: if the frame rate stays under ~50 fps, draw at a slightly lower resolution (down to 60%
 * of the quality level's setting) until it recovers; creep back up when there's headroom again.
 * Keeps things smooth on weaker GPUs, on battery, or as more buildings are added.
 */
export class AdaptiveResolution {
  constructor(renderer, post) {
    this.renderer = renderer; this.post = post;
    this.scale = 1; this.max = 1; this.acc = 0; this.n = 0; this.slow = 0; this.fast = 0; this.upWait = 6;
    this.enabled = true; this.onChange = null;
  }
  setLevel(L) { this.base = L.pixelRatio(); this.scale = 1; this.apply(); }
  apply() {
    this.renderer.setPixelRatio(this.base * this.scale);
    this.renderer.setSize(innerWidth, innerHeight);
    this.post.setSize(innerWidth, innerHeight);
    this.onChange?.(this.scale);
  }
  update(dt) {
    if (!this.enabled || dt <= 0 || dt > 0.5) return;
    this.acc += dt; this.n++;
    if (this.acc < 1) return;
    const fps = this.n / this.acc; this.acc = 0; this.n = 0;
    if (fps < 50) { this.slow++; this.fast = 0; } else if (fps > 57) { this.fast++; this.slow = 0; } else { this.slow = this.fast = 0; }
    if (this.slow >= 2 && this.scale > 0.6) {
      this.scale = Math.max(0.6, this.scale - 0.1); this.slow = 0; this.upWait = Math.min(30, this.upWait * 1.5); this.apply();
    } else if (this.fast >= this.upWait && this.scale < 1) {
      this.scale = Math.min(1, this.scale + 0.1); this.fast = 0; this.apply();
    }
  }
}
