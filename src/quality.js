// Low / Medium / High quality: pixel ratio, shadow resolution, post-processing, tentacle and cloud counts.
export const LEVELS = {
  low: { label: 'Low', pixelRatio: () => 1, shadow: 1024, post: 'off', tentacles: 0.35, puffs: 0.35 },
  medium: { label: 'Medium', pixelRatio: () => Math.min(devicePixelRatio, 1.25), shadow: 2048, post: 'bloom', tentacles: 0.7, puffs: 0.7 },
  high: { label: 'High', pixelRatio: () => Math.min(devicePixelRatio, 2), shadow: 4096, post: 'full', tentacles: 1, puffs: 1 },
};

export function initialQuality(params) {
  const q = params.get('q') || localStorage.getItem('chitin.quality') || 'medium';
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
  jellyfish.setTentacleFraction(L.tentacles);
  clouds.setPuffFraction(L.puffs);
  try { localStorage.setItem('chitin.quality', name); } catch { /* private mode */ }
  return L;
}
