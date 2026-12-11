// Small shared helpers: seeded randomness, noise, procedural DataTextures and shared GLSL.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export { mergeGeometries };

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// mulberry32: tiny deterministic PRNG so the house looks the same every load
export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// tileable 2D value noise on the unit square (period = lattice size)
export function valueNoise2(seed = 1) {
  const R = rng(seed), N = 256, tab = new Float32Array(N * N);
  for (let i = 0; i < tab.length; i++) tab[i] = R();
  const at = (x, y, p) => tab[(((y % p) + p) % p) * N + (((x % p) + p) % p)];
  const n = (u, v, p) => {
    const x = u * p, y = v * p, ix = Math.floor(x), iy = Math.floor(y);
    let fx = x - ix, fy = y - iy;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = at(ix, iy, p), b = at(ix + 1, iy, p), c = at(ix, iy + 1, p), d = at(ix + 1, iy + 1, p);
    return lerp(lerp(a, b, fx), lerp(c, d, fx), fy);
  };
  n.fbm = (u, v, p = 4, oct = 4) => {
    let s = 0, a = 0.5, t = 0;
    for (let i = 0; i < oct; i++) { s += a * n(u, v, p); t += a; a *= 0.5; p *= 2; }
    return s / t;
  };
  return n;
}

// tileable Voronoi (Worley) on the unit square: returns nearest/second distances and the cell id
export function voronoi(cells, seed = 1, jitter = 0.9) {
  const R = rng(seed), pts = new Float32Array(cells * cells * 2), ids = new Float32Array(cells * cells);
  for (let i = 0; i < cells * cells; i++) { pts[i * 2] = 0.5 + (R() - 0.5) * jitter; pts[i * 2 + 1] = 0.5 + (R() - 0.5) * jitter; ids[i] = R(); }
  const out = { d1: 0, d2: 0, id: 0, cx: 0, cy: 0 };
  return (u, v) => {
    const x = u * cells, y = v * cells, ix = Math.floor(x), iy = Math.floor(y);
    let d1 = 1e9, d2 = 1e9, id = 0, cx = 0, cy = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const gx = ix + i, gy = iy + j, wx = ((gx % cells) + cells) % cells, wy = ((gy % cells) + cells) % cells, k = wy * cells + wx;
      const px = gx + pts[k * 2], py = gy + pts[k * 2 + 1], d = Math.hypot(px - x, py - y);
      if (d < d1) { d2 = d1; d1 = d; id = ids[k]; cx = px / cells; cy = py / cells; } else if (d < d2) d2 = d;
    }
    out.d1 = d1; out.d2 = d2; out.id = id; out.cx = cx; out.cy = cy;
    return out;
  };
}

// Build an RGBA DataTexture from a function f(u, v) -> [r, g, b, a] in 0..1
export function dataTexture(w, h, f, { srgb = false, repeat = false, aniso = 8 } = {}) {
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = f((x + 0.5) / w, (y + 0.5) / h, x, y), k = (y * w + x) * 4;
    data[k] = clamp(c[0], 0, 1) * 255; data[k + 1] = clamp(c[1], 0, 1) * 255; data[k + 2] = clamp(c[2], 0, 1) * 255; data[k + 3] = clamp(c[3] ?? 1, 0, 1) * 255;
  }
  return finishTexture(new THREE.DataTexture(data, w, h, THREE.RGBAFormat), { srgb, repeat, aniso });
}

export function finishTexture(t, { srgb = false, repeat = false, aniso = 8 } = {}) {
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = aniso; t.needsUpdate = true;
  return t;
}

// height field (Float32Array w*h) -> tangent-space normal map
export function normalTexture(hgt, w, h, strength = 4, wrap = false, opts = {}) {
  const data = new Uint8Array(w * h * 4);
  const H = (x, y) => {
    if (wrap) { x = (x + w) % w; y = (y + h) % h; } else { x = clamp(x, 0, w - 1); y = clamp(y, 0, h - 1); }
    return hgt[y * w + x];
  };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * strength, dy = (H(x, y + 1) - H(x, y - 1)) * strength;
    let nx = -dx, ny = dy, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const k = (y * w + x) * 4;
    data[k] = (nx * 0.5 + 0.5) * 255; data[k + 1] = (ny * 0.5 + 0.5) * 255; data[k + 2] = (nz * 0.5 + 0.5) * 255; data[k + 3] = 255;
  }
  return finishTexture(new THREE.DataTexture(data, w, h, THREE.RGBAFormat), { repeat: wrap, ...opts });
}

// GLSL: hash + value noise + fbm (3D), cheap and good enough for shimmer and clouds
export const GLSL_NOISE = /* glsl */`
float jh13(vec3 p){ p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float jnoise(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(jh13(i), jh13(i + vec3(1,0,0)), f.x), mix(jh13(i + vec3(0,1,0)), jh13(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(jh13(i + vec3(0,0,1)), jh13(i + vec3(1,0,1)), f.x), mix(jh13(i + vec3(0,1,1)), jh13(i + vec3(1,1,1)), f.x), f.y), f.z); }
float jfbm(vec3 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++){ s += a * jnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
`;

// GLSL: the golden-hour sky colour for a view direction (shared by sky dome, env map, cloud haze)
export const GLSL_SKY = /* glsl */`
vec3 skyColor(vec3 d, vec3 s){
  float h = d.y, hs = max(h, 0.0);
  float sd = max(dot(d, s), 0.0);
  vec2 dxz = d.xz + vec2(1e-5);
  float az = clamp(dot(normalize(dxz), normalize(s.xz)) * 0.5 + 0.5, 0.0, 1.0);
  vec3 zenith = vec3(0.10, 0.16, 0.36);
  vec3 upper  = vec3(0.30, 0.32, 0.58);
  vec3 band   = mix(vec3(0.80, 0.46, 0.55), vec3(1.45, 0.78, 0.36), pow(az, 1.8));
  vec3 c = mix(band, upper, smoothstep(0.0, 0.32, hs));
  c = mix(c, zenith, smoothstep(0.3, 0.95, hs));
  vec3 below = mix(vec3(0.72, 0.50, 0.58), vec3(1.25, 0.76, 0.46), pow(az, 1.8));
  c = mix(c, below, smoothstep(0.0, -0.06, h));
  c += vec3(1.5, 0.7, 0.25) * pow(sd, 2.5) * 0.35 * (1.0 - smoothstep(0.0, 0.5, hs)) + vec3(1.7, 0.9, 0.4) * pow(sd, 6.0) * 0.6 + vec3(1.4, 0.75, 0.35) * pow(sd, 48.0) * 1.6;
  return c;
}
`;

// shared sun direction: low golden-hour sun from the right and slightly behind the house
export const SUN_DIR = new THREE.Vector3(0.78, 0.30, -0.42).normalize();

// sample a 2D spline profile at arc-length t, cached
export function profileSampler(points, samples = 400) {
  const curve = new THREE.SplineCurve(points.map((p) => new THREE.Vector2(p[0], p[1])));
  const tab = curve.getSpacedPoints(samples);
  const at = (t) => {
    const x = clamp(t, 0, 1) * samples, i = Math.min(samples - 1, Math.floor(x)), f = x - i;
    return [lerp(tab[i].x, tab[i + 1].x, f), lerp(tab[i].y, tab[i + 1].y, f)];
  };
  // t for a given height (profile must be monotonic in y over the searched range)
  at.tAtY = (y, t0 = 0, t1 = 1) => {
    let a = t0, b = t1; const ya = at(a)[1];
    for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if ((at(m)[1] - y) * (ya - y) > 0) a = m; else b = m; }
    return (a + b) / 2;
  };
  return at;
}

// geometry from a (u,v) -> Vector3 function on an nu x nv grid; skip(u, v, p) removes quads
export function gridGeometry(nu, nv, f, { skip = null, flip = false, uvScale = [1, 1], closeU = false } = {}) {
  const pos = [], uv = [], idx = [];
  const P = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, p = f(u, v);
    P.push(p); pos.push(p.x, p.y, p.z); uv.push(u * uvScale[0], v * uvScale[1]);
  }
  const W = nu + 1;
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    if (skip) {
      const c = P[j * W + i].clone().add(P[j * W + i + 1]).add(P[(j + 1) * W + i]).add(P[(j + 1) * W + i + 1]).multiplyScalar(0.25);
      if (skip((i + 0.5) / nu, (j + 0.5) / nv, c)) continue;
    }
    const a = j * W + i, b = a + 1, c = a + W, d = c + 1;
    if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  if (closeU) fixSeamNormals(g, nu, nv);
  return g;
}

// average normals across the u=0 / u=1 seam of a closed grid
function fixSeamNormals(g, nu, nv) {
  const n = g.attributes.normal, W = nu + 1, v = new THREE.Vector3();
  for (let j = 0; j <= nv; j++) {
    const a = j * W, b = j * W + nu;
    v.set(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
    n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z);
  }
}

// set a constant vertex colour on a geometry
export function tint(g, c) {
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}

// strip a geometry down to position/normal/uv(/color) so different builders merge cleanly
export function clean(g, keepColor = false) {
  if (g.index === null) { /* fine */ }
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', ...(keepColor ? ['color'] : [])].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  if (!g.attributes.normal) g.computeVertexNormals();
  return g.index ? g : g;
}

export function merge(list, keepColor = false) {
  const gs = list.map((g) => { const c = clean(g, keepColor); return c.index ? c.toNonIndexed() : c; });
  return mergeGeometries(gs, false);
}

// tube along a list of points. Thin tubes get fewer sides automatically (a 3 cm rod doesn't need
// 8 sides), which keeps triangle counts sane across all the ribs, rails and tendrils.
export function tube(points, radius, segs = 48, radial = 8, closed = false, taper = null) {
  radial = Math.min(radial, Math.max(3, Math.round(3.5 + radius * 32)));
  const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal');
  const g = new THREE.TubeGeometry(curve, segs, radius, radial, closed);
  if (taper) {
    // scale each ring toward the curve centre: taper(t) multiplies the radius
    const p = g.attributes.position, c = new THREE.Vector3(), q = new THREE.Vector3();
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, s = taper(t); curve.getPointAt(t, c);
      for (let k = 0; k <= radial; k++) {
        const idx = i * (radial + 1) + k; q.fromBufferAttribute(p, idx).sub(c).multiplyScalar(s).add(c); p.setXYZ(idx, q.x, q.y, q.z);
      }
    }
    g.computeVertexNormals();
  }
  return g;
}
