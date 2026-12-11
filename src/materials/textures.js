// Procedural textures (all generated in code, no image files): shell plates, root-veined chitin,
// paving stones, jelly membrane veins, planks.
import * as THREE from 'three';
import { dataTexture, normalTexture, voronoi, valueNoise2, smoothstep, clamp, lerp } from '../util.js';

// Half-width of a roof plate (0..1 of its full width) at v (0 = top/attachment, 1 = bottom tip).
// The plate geometry and the plate texture both use this, so ridges and edges line up.
export function plateHalfWidth(v) {
  if (v < 0.42) return 1;
  const s = (v - 0.42) / 0.58;
  return Math.pow(Math.max(0, 1 - Math.pow(s, 2.1)), 0.62);
}

const TAU = Math.PI * 2;
const cache = new Map();
const memo = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };

// Shell plate: albedo (rgb detail, a = iridescent centre mask), ORM (g rough, b metal), normal
export function plateTextures(S = 512) {
  return memo('plate' + S, () => {
    const crack = voronoi(13, 11, 0.95), fine = voronoi(34, 12, 1), speck = voronoi(46, 13, 1), n = valueNoise2(14);
    const hgt = new Float32Array(S * S), alb = [], orm = [];
    const A = new Float32Array(S * S * 4), O = new Float32Array(S * S * 4);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S, v = (y + 0.5) / S, w = plateHalfWidth(v);
      // distance to the plate outline in plate-ish units
      const de = Math.min(Math.min(u, 1 - u) * w * 1.1, (1 - v) * 0.55 + (w < 1 ? 0 : 1));
      const cm = smoothstep(0.015, 0.14, de);
      // fine fluted ridges radiating from the attachment point (like elytra striations)
      const px = (u - 0.5) * w * 1.15, py = v + 0.32, ang = Math.atan2(px, py);
      const wob = n(u * 1.0, v * 1.0, 6) * 2.5;
      const ridge = Math.pow(0.5 + 0.5 * Math.cos(ang * 95 + wob), 2.5) * smoothstep(0.0, 0.5, v);
      // growth bands following the lower edge
      const band = (0.5 + 0.5 * Math.cos(de * 140 + n(u, v, 12) * 4)) * 0.6;
      // crackle network (big) + micro crackle
      const c1 = crack(u, v), cr = 1 - smoothstep(0.0, 0.045, c1.d2 - c1.d1);
      const c2 = fine(u, v), cr2 = (1 - smoothstep(0.0, 0.05, c2.d2 - c2.d1)) * 0.5;
      const s1 = speck(u, v), sp = s1.id > 0.55 ? 1 - smoothstep(0.05, 0.16, s1.d1) : 0;
      const bulge = Math.sqrt(cm);
      const h = bulge * 0.9 + ridge * 0.22 + band * 0.08 - cr * 0.45 - cr2 * 0.18 + sp * 0.15 + n(u, v, 24) * 0.1;
      hgt[y * S + x] = h;
      const g = 0.78 + 0.22 * n(u, v, 8) + ridge * 0.12 - band * 0.05;
      let r = g, gg = g, b = g;
      const dark = 1 - cr * 0.65 - cr2 * 0.35;
      r *= dark; gg *= dark; b *= dark;
      // gold specks
      r = lerp(r, 1.0, sp * 0.85); gg = lerp(gg, 0.82, sp * 0.85); b = lerp(b, 0.45, sp * 0.85);
      const k = (y * S + x) * 4;
      A[k] = r; A[k + 1] = gg; A[k + 2] = b; A[k + 3] = cm * (1 - cr * 0.55);
      O[k] = 1; O[k + 1] = clamp(0.2 + cr * 0.35 + cr2 * 0.15 + (1 - cm) * 0.22 - sp * 0.1, 0, 1); O[k + 2] = clamp(0.5 + cm * 0.3 - cr * 0.35 + sp * 0.2, 0, 1); O[k + 3] = 1;
    }
    const tex = (arr, srgb) => dataTexture(S, S, (u, v, x, y) => { const k = (y * S + x) * 4; return [arr[k], arr[k + 1], arr[k + 2], arr[k + 3]]; }, { srgb });
    return { map: tex(A, true), orm: tex(O, false), normal: normalTexture(hgt, S, S, S / 90) };
  });
}

// Thin-film thickness variation (iridescenceThicknessMap reads .g)
export function filmTexture(S = 256) {
  return memo('film' + S, () => {
    const n = valueNoise2(21);
    return dataTexture(S, S, (u, v) => { const f = n.fbm(u, v, 3, 5); return [f, f, f, 1]; }, { repeat: true });
  });
}

// Root-veined chitin for walls, pillars and undersides: twisted raised cords over a dark bronze ground
export function veinTextures(S = 512) {
  return memo('vein' + S, () => {
    const n = valueNoise2(33), m = valueNoise2(34), v2 = voronoi(9, 32, 1);
    const hgt = new Float32Array(S * S), A = new Float32Array(S * S * 4);
    const wrap = (x) => ((x % 1) + 1) % 1;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S, v = (y + 0.5) / S;
      // twisting cords: ridged noise, domain-warped, mostly running along v
      const wu = wrap(u + (n.fbm(u, v, 3, 3) - 0.5) * 0.35), wv = wrap(v + (m.fbm(u, v, 2, 3) - 0.5) * 0.2);
      const r1 = 1 - Math.abs(2 * m.fbm(wu, wv, 4, 4) - 1);
      const cords = Math.pow(r1, 3.0);
      const fine = Math.pow(1 - Math.abs(2 * n.fbm(wrap(wu * 1.0 + 0.37), wv, 12, 3) - 1), 6) * 0.5;
      const c = v2(wu, wv), cell = 1 - smoothstep(0.0, 0.1, c.d2 - c.d1);
      const h = cords * 0.9 + fine * 0.45 + cell * 0.25 + n(u, v, 48) * 0.06;
      hgt[y * S + x] = h;
      const k = (y * S + x) * 4, t = clamp(h, 0, 1);
      A[k] = lerp(0.13, 0.58, t); A[k + 1] = lerp(0.075, 0.38, t); A[k + 2] = lerp(0.04, 0.17, t); A[k + 3] = 1;
    }
    const map = dataTexture(S, S, (u, v, x, y) => { const k = (y * S + x) * 4; return [A[k], A[k + 1], A[k + 2], 1]; }, { srgb: true, repeat: true });
    return { map, normal: normalTexture(hgt, S, S, S / 45, true) };
  });
}

// Shell-and-stone paving: irregular flags with dark joints, warm sandstone and pale shell colours
export function pavingTextures(S = 1024) {
  return memo('pave' + S, () => {
    const v = voronoi(9, 41, 0.85), n = valueNoise2(42), sp = voronoi(70, 43, 1);
    const hgt = new Float32Array(S * S), A = new Float32Array(S * S * 4), R = new Float32Array(S * S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = (x + 0.5) / S, w = (y + 0.5) / S;
      const c = v(u, w), e = c.d2 - c.d1, joint = 1 - smoothstep(0.03, 0.075, e);
      const dome = smoothstep(0.0, 0.35, e);
      const grain = n.fbm(u, w, 16, 4), s = sp(u, w), pit = s.id > 0.8 ? 1 - smoothstep(0.02, 0.08, s.d1) : 0;
      hgt[y * S + x] = dome * 0.7 - joint * 0.5 + grain * 0.25 - pit * 0.2;
      const id = c.id;
      // stone palette: sandstone, rose shell, pale grey
      let r = 0.62, g = 0.52, b = 0.42;
      if (id < 0.33) { r = 0.70; g = 0.58; b = 0.46; } else if (id < 0.6) { r = 0.66; g = 0.52; b = 0.48; } else if (id < 0.8) { r = 0.58; g = 0.54; b = 0.50; } else { r = 0.74; g = 0.64; b = 0.52; }
      const sh = 0.72 + 0.35 * grain + (id - 0.5) * 0.15;
      r *= sh; g *= sh; b *= sh;
      const jd = 1 - joint * 0.75 - pit * 0.3;
      const k = (y * S + x) * 4;
      A[k] = r * jd; A[k + 1] = g * jd; A[k + 2] = b * jd; A[k + 3] = 1;
      R[y * S + x] = 0.62 + joint * 0.3 - dome * 0.1;
    }
    const map = dataTexture(S, S, (u, w, x, y) => { const k = (y * S + x) * 4; return [A[k], A[k + 1], A[k + 2], 1]; }, { srgb: true, repeat: true });
    const orm = dataTexture(S, S, (u, w, x, y) => [1, R[y * S + x], 0, 1], { repeat: true });
    return { map, orm, normal: normalTexture(hgt, S, S, S / 110, true) };
  });
}

// Jelly membrane veins (emissive + alpha boost): flowing branching canals running mostly along v
// (bell meridians), finer capillaries between them, tileable
export function membraneTexture(S = 512) {
  return memo('memb' + S, () => {
    const n = valueNoise2(53), m = valueNoise2(54), k = valueNoise2(55);
    const wrap = (x) => ((x % 1) + 1) % 1;
    return dataTexture(S, S, (u, v) => {
      const wu = wrap(u + (n.fbm(u, v, 2, 3) - 0.5) * 0.3), wv = wrap(v + (m.fbm(u, v, 3, 3) - 0.5) * 0.15);
      const main = Math.pow(1 - Math.abs(2 * m.fbm(wu, wv, 3, 3) - 1), 14);
      const cap = Math.pow(1 - Math.abs(2 * k.fbm(wrap(wu + 0.31), wrap(wv * 1.0 + 0.17), 8, 3) - 1), 18) * 0.5;
      const rib = Math.pow(1 - smoothstep(0.0, 0.03, Math.min(u, 1 - u)), 1.5);
      const vein = clamp(Math.max(main, cap, rib * 0.8), 0, 1);
      return [vein, vein, vein, 1];
    }, { repeat: true });
  });
}

// Wooden-ish crate planks (shell-wood): simple grain + plank seams
export function plankTextures(S = 256) {
  return memo('plank' + S, () => {
    const n = valueNoise2(61);
    const hgt = new Float32Array(S * S);
    const map = dataTexture(S, S, (u, v, x, y) => {
      const p = (v * 4) % 1, seam = 1 - smoothstep(0.0, 0.05, Math.min(p, 1 - p)), plank = Math.floor(v * 4);
      const gr = 0.5 + 0.5 * Math.sin(u * 60 + n(u, v, 8) * 12 + plank * 3);
      hgt[y * S + x] = -seam + gr * 0.1;
      const t = (0.55 + gr * 0.2 + (plank % 2) * 0.06) * (1 - seam * 0.6);
      return [0.55 * t, 0.36 * t, 0.2 * t, 1];
    }, { srgb: true, repeat: true });
    return { map, normal: normalTexture(hgt, S, S, S / 40, true) };
  });
}

// tileable warm fabric / rug pattern for the interior (concentric rings + woven check)
export function rugTexture(S = 512) {
  return memo('rug' + S, () => dataTexture(S, S, (u, v) => {
    const x = u - 0.5, y = v - 0.5, r = Math.hypot(x, y) * 2, a = Math.atan2(y, x);
    const ring = Math.floor(r * 7), weave = 0.85 + 0.15 * Math.sin(u * 600) * Math.sin(v * 600);
    const motif = 0.5 + 0.5 * Math.cos(a * (6 + ring * 2) + ring);
    const pal = [[0.55, 0.16, 0.12], [0.78, 0.48, 0.16], [0.22, 0.32, 0.38], [0.62, 0.3, 0.42], [0.85, 0.7, 0.42], [0.3, 0.18, 0.3], [0.7, 0.36, 0.14]];
    const c = pal[ring % pal.length], m = lerp(0.75, 1.1, motif);
    const edge = r > 0.98 ? 0 : 1;
    return [c[0] * m * weave, c[1] * m * weave, c[2] * m * weave, edge];
  }, { srgb: true }));
}


// Jellyfish bell net: a lace of branching veins (Voronoi cell walls, two scales) plus a bright main
// canal down the middle of each tile (u wraps around the bell, v runs crown -> rim). r = vein strength.
export function bellNetTexture(S = 512) {
  return memo('bellnet' + S, () => {
    const big = voronoi(6, 71, 0.9), small = voronoi(15, 72, 1), n = valueNoise2(73);
    return dataTexture(S, S, (u, v) => {
      const wu = u + (n.fbm(u, v, 3, 3) - 0.5) * 0.06;
      const a = big(wu, v), ea = a.d2 - a.d1, netA = (1 - smoothstep(0.01, 0.05, ea)) * (0.7 + 0.3 * n.fbm(u, v, 8, 2));
      const b = small(u, v), eb = b.d2 - b.d1, netB = (1 - smoothstep(0.006, 0.035, eb)) * 0.35;
      const cu = Math.abs(((wu + 1) % 1) - 0.5), canal = Math.pow(1 - smoothstep(0.0, 0.035, cu), 1.4);
      const node = a.d1 < 0.06 ? (1 - a.d1 / 0.06) * 0.4 : 0;
      const vein = clamp(Math.max(netA, netB, canal, node), 0, 1);
      return [vein, vein, vein, 1];
    }, { repeat: true });
  });
}

// Soft fabric: fine woven velvet with a faint quilted diamond (albedo multiplier + bump), tileable
export function fabricTextures(S = 256) {
  return memo('fabric' + S, () => {
    const n = valueNoise2(81);
    const hgt = new Float32Array(S * S);
    const map = dataTexture(S, S, (u, v, x, y) => {
      const weave = 0.5 + 0.25 * Math.sin(u * TAU * 64) * Math.sin(v * TAU * 64);
      const d1 = Math.abs(((u + v) * 4) % 1 - 0.5), d2 = Math.abs(((u - v + 1) * 4) % 1 - 0.5);
      const quilt = 1 - smoothstep(0.0, 0.06, Math.min(d1, d2));
      const fuzz = n.fbm(u, v, 32, 3);
      hgt[y * S + x] = weave * 0.15 - quilt * 0.8 + fuzz * 0.2;
      const t = 0.82 + weave * 0.12 + fuzz * 0.12 - quilt * 0.25;
      return [t, t, t, 1];
    }, { repeat: true });
    return { map, bump: normalTexture(hgt, S, S, S / 60, true) };
  });
}

// Inner shell wall: rows of overlapping plates (scale seams), each plate with fine growth lines,
// and a glowing vein network. u wraps around the room, v runs down the wall.
// map: warm albedo tint; emissive: bioluminescent veins (rgb); bump via normal map.
export function shellWallTextures(W = 1024, H = 512, { cols = 22, rows = 3 } = {}) {
  return memo('shellwall' + W + 'x' + H + cols + rows, () => {
    const n = valueNoise2(91), vv = voronoi(10, 92, 0.9);
    const hgt = new Float32Array(W * H), col = new Float32Array(W * H * 3), em = new Float32Array(W * H * 3);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W, v = (y + 0.5) / H;
      const rowF = v * rows, row = Math.floor(rowF), fv = rowF - row;
      const shift = (row % 2) * 0.5, cu = u * cols + shift + (n.fbm(u, v, 4, 2) - 0.5) * 0.35 * (0.5 + fv), ci = Math.floor(cu), fu = cu - ci;
      // scalloped lower edge of each plate (plates of the row above overlap downward)
      const scal = 0.7 + 0.28 * Math.sin(fu * Math.PI);
      const side = Math.min(fu, 1 - fu);
      const inPlate = fv < scal;
      const seamV = inPlate ? 1 - smoothstep(0.0, 0.035, scal - fv) : 1;
      const seamU = 1 - smoothstep(0.0, 0.03, side);
      const seam = Math.max(seamV, seamU * 0.8);
      const growth = 0.5 + 0.5 * Math.sin((scal - fv) * 22 + n(u, v, 16) * 4);
      const ridge = Math.pow(0.5 + 0.5 * Math.cos((fu - 0.5) * TAU * 5), 6) * 0.3;
      const dome = Math.sin(Math.min(1, fv / scal) * Math.PI * 0.95) * Math.sin(fu * Math.PI);
      hgt[y * W + x] = dome * 0.9 + growth * 0.025 + ridge * 0.12 - seam * 0.9;
      const id = (Math.sin(ci * 12.9898 + row * 78.233) * 43758.5453) % 1, pid = Math.abs(id);
      const k = (y * W + x) * 3, tone = (0.8 + pid * 0.35) * (1 - seam * 0.55) * (0.92 + growth * 0.08);
      col[k] = 0.62 * tone; col[k + 1] = (0.42 + pid * 0.06) * tone; col[k + 2] = (0.30 + (1 - pid) * 0.08) * tone;
      // veins: voronoi lace, brighter near plate centres, fading at seams
      const wu2 = u + (n.fbm(u, v, 6, 3) - 0.5) * 0.05, c = vv(((wu2 % 1) + 1) % 1, v), e = c.d2 - c.d1, vein = (1 - smoothstep(0.002, 0.012, e)) * (1 - seam) * Math.pow(n.fbm(u, v, 6, 2), 1.5) * 1.4;
      const teal = pid > 0.5;
      // linear emissive: a faint warm base glow (light through the shell) + teal / amber veins
      const base = 0.6 + 0.4 * (1 - seam) * dome;
      em[k] = 0.11 * base + vein * (teal ? 0.04 : 0.45); em[k + 1] = 0.05 * base + vein * (teal ? 0.35 : 0.2); em[k + 2] = 0.022 * base + vein * (teal ? 0.32 : 0.06);
    }
    const map = dataTexture(W, H, (u, v, x, y) => { const k = (y * W + x) * 3; return [col[k], col[k + 1], col[k + 2], 1]; }, { srgb: true, repeat: true });
    const emissive = dataTexture(W, H, (u, v, x, y) => { const k = (y * W + x) * 3; return [em[k], em[k + 1], em[k + 2], 1]; }, { repeat: true });
    return { map, emissive, normal: normalTexture(hgt, W, H, W / 90, true) };
  });
}

export const TEX = { plateTextures, filmTexture, veinTextures, pavingTextures, membraneTexture, plankTextures, rugTexture };
export { THREE };
