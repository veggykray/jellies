// Reusable carapace (beetle-shell) kit. A carapace is a lathe-like dome surface S(theta, t):
// theta = azimuth (0 faces +z, the front), t = 0 at the crown to 1 at the base.
// Builders here turn it into a solid core shell (with openings cut), an inner shell,
// overlapping roof plates with rolled rims and spines, and framed openings.
// Future building types (workshops, halls, towers) reuse all of this with different profiles.
import * as THREE from 'three';
import { profileSampler, gridGeometry, tube, clamp, lerp, smoothstep } from '../util.js';
import { plateHalfWidth } from '../materials/textures.js';

const TAU = Math.PI * 2;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();

/**
 * @param {object} o
 *  center: Vector3 base centre (floor level)
 *  profile: [[r, y], ...] from crown to base (local y)
 *  asym: (theta) => radius factor
 *  lean: [x, z] crown offset in metres (applied smoothly with height)
 *  yaw: rotation of the whole shell about y
 */
export function makeCarapace(o) {
  const prof = profileSampler(o.profile, 600);
  const center = o.center.clone(), H = o.profile[0][1];
  const asym = o.asym || (() => 1), lean = o.lean || [0, 0], yaw = o.yaw || 0;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const car = { o, prof, center, H, yaw };
  // base point on the surface
  car.P = (th, t, out = new THREE.Vector3()) => {
    const [r, y] = prof(t), R = r * asym(th), k = smoothstep(0, H, y) ** 1.5;
    const lx = R * Math.sin(th) + lean[0] * k, lz = R * Math.cos(th) + lean[1] * k;
    return out.set(center.x + lx * cy + lz * sy, center.y + y, center.z - lx * sy + lz * cy);
  };
  // outward normal (finite differences)
  car.N = (th, t, out = new THREE.Vector3()) => {
    const tt = clamp(t, 0.004, 0.996), e = 0.0015;
    car.P(th, tt, _a);
    car.P(th + e, tt, _b).sub(_a);          // d/dtheta
    car.P(th, tt + e, _c).sub(_a);          // d/dt (down/outward)
    return out.crossVectors(_c, _b).normalize();
  };
  car.S = (th, t, off = 0, out = new THREE.Vector3()) => {
    car.P(th, t, out);
    if (off) out.addScaledVector(car.N(th, t, _a.clone()), off);
    return out;
  };
  car.tAtY = (y) => prof.tAtY(y, 0.0, 1.0);
  car.radiusAt = (th, y) => prof(car.tAtY(y))[0] * asym(th);
  // world point -> local (theta, y, horizontal distance from axis)
  car.local = (p) => {
    const dx = p.x - center.x, dz = p.z - center.z;
    const lx = dx * cy - dz * sy, lz = dx * sy + dz * cy;
    return { th: Math.atan2(lx, lz), y: p.y - center.y, d: Math.hypot(lx, lz), lx, lz };
  };
  // is a world point inside the shell volume (with margin)?
  car.inside = (p, margin = 0) => {
    const L = car.local(p);
    if (L.y < -0.2 || L.y > H) return false;
    return L.d < car.radiusAt(L.th, L.y) - margin;
  };
  return car;
}

// openings are described in "wall space": s = arc distance from the opening's centre azimuth, y = local height
export function openingTest(op) {
  if (op.type === 'round') return (s, y) => Math.hypot(s, y - op.y) < op.r;
  // arch: straight jambs up to spring, then half-ellipse
  return (s, y) => {
    if (Math.abs(s) >= op.w || y < -1) return false;
    const top = op.spring + (op.top - op.spring) * Math.sqrt(Math.max(0, 1 - (s / op.w) ** 2));
    return y < top;
  };
}

function wallSpace(car, op, th, y) {
  let d = th - op.th; d = Math.atan2(Math.sin(d), Math.cos(d));
  return d * car.radiusAt(op.th, op.type === 'round' ? op.y : op.spring);
}

// Core shell surface from t0..t1 at offset `off` along the normal, with openings removed.
export function buildShell(car, { t0 = 0.002, t1 = 1, off = 0, inner = false, openings = [], skip = null, nu = 160, nv = 90, uvScale = null } = {}) {
  // round 7: each opening's height range and wall radius are worked out once, so most cells are
  // rejected by a cheap height test (tall rooms with many windows were taking ~0.5 s here)
  const tests = openings.map((op) => ({
    op, f: openingTest(op), R: car.radiusAt(op.th, op.type === 'round' ? op.y : op.spring),
    y0: op.type === 'round' ? op.y - op.r : -1, y1: op.type === 'round' ? op.y + op.r : op.top,
  }));
  return gridGeometry(nu, nv, (u, v) => car.S(u * TAU, lerp(t0, t1, v), off), {
    flip: inner, closeU: true, uvScale: uvScale || [nu / 16, nv / 16],
    skip: (u, v, c) => {
      if (tests.length) {
        const L = car.local(c);
        for (const T of tests) {
          if (L.y < T.y0 || L.y > T.y1) continue;
          let d = L.th - T.op.th; d = Math.atan2(Math.sin(d), Math.cos(d));
          if (T.f(d * T.R, L.y)) return true;
        }
      }
      return skip ? skip(c) : false;
    },
  });
}

// Boundary of an opening as world points on the shell at offset `off`
export function openingPath(car, op, off = 0, n = 64) {
  const pts = [], R = car.radiusAt(op.th, op.type === 'round' ? op.y : op.spring);
  const push = (s, y) => { const th = op.th + s / R, t = car.tAtY(y); pts.push(car.S(th, t, off)); };
  if (op.type === 'round') {
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU; push(Math.cos(a) * op.r, op.y + Math.sin(a) * op.r); }
  } else {
    const legs = Math.max(2, Math.round(n * 0.2));
    for (let i = 0; i <= legs; i++) push(-op.w, lerp(op.base ?? 0, op.spring, i / legs));
    for (let i = 1; i < n - 2 * legs; i++) { const a = Math.PI - (i / (n - 2 * legs)) * Math.PI; push(Math.cos(a) * op.w, op.spring + Math.sin(a) * (op.top - op.spring)); }
    for (let i = 0; i <= legs; i++) push(op.w, lerp(op.spring, op.base ?? 0, i / legs));
  }
  return pts;
}

// Grow an opening outward by `grow` metres (for concentric frame rings)
export const grownOpening = (op, grow) => op.type === 'round'
  ? { ...op, r: op.r + grow }
  : { ...op, w: op.w + grow, top: op.top + grow, spring: op.spring };

/**
 * Overlapping plates on any surface.
 * S(a, b, off) -> Vector3, a = lateral parameter, b = downhill parameter (attachment at b0, free edge at b1)
 * plates: [{ a, da, b0, b1, lift, curl, color, spine, rib }]
 */
export function buildPlates(S, plates, { nu = 10, nv = 14, ribRadius = 0.05, ribSegs = 56, ribRadial = 6 } = {}) {
  const pos = [], nor = [], uv = [], col = [], idx = [];
  const ribs = [], spines = [];
  let base = 0;
  const p = new THREE.Vector3();
  for (const pl of plates) {
    const off = (u, v) => {
      const e = Math.abs(u - 0.5) * 2;
      return (pl.base ?? 0.04) + Math.pow(v, 1.7) * pl.lift - e * e * (pl.curl ?? 0.05) * (0.4 + v) + Math.sin(v * Math.PI) * 0.03;
    };
    const at = (u, v, out) => {
      const w = plateHalfWidth(v);
      return S(pl.a + (u - 0.5) * pl.da * w, lerp(pl.b0, pl.b1, v), off(u, v), out);
    };
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv;
      at(u, v, p); pos.push(p.x, p.y, p.z); uv.push(u, v); col.push(pl.color.r, pl.color.g, pl.color.b); nor.push(0, 1, 0);
    }
    const W = nu + 1;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * W + i, b = a + 1, c = a + W, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    base += W * (nv + 1);
    // rolled rim along the free (lower) edge
    if (pl.rib !== false) {
      const pts = [], vs = 0.22, n = 18;
      for (let k = 0; k <= n; k++) { const v = lerp(vs, 1, k / n); pts.push(at(0.0, v, new THREE.Vector3())); }
      for (let k = n - 1; k >= 0; k--) { const v = lerp(vs, 1, k / n); pts.push(at(1.0, v, new THREE.Vector3())); }
      const r = ribRadius * (pl.ribScale ?? 1);
      ribs.push(tube(pts, r, ribSegs, ribRadial, false, (t) => 0.55 + 0.45 * Math.sin(Math.PI * clamp(t * 1.05 - 0.025, 0, 1)) ** 0.5));
    }
    // horn / spine at the tip
    if (pl.spine) {
      const tip = at(0.5, 1, new THREE.Vector3()), up = at(0.5, 0.9, new THREE.Vector3());
      const dir = tip.clone().sub(up).normalize();
      const out = at(0.5, 1, new THREE.Vector3()).sub(S(pl.a, pl.b1, 0, new THREE.Vector3())).normalize();
      const L = pl.spine;
      const pts = [tip.clone().addScaledVector(dir, -0.04), tip.clone().addScaledVector(dir, L * 0.45).addScaledVector(out, L * 0.15), tip.clone().addScaledVector(dir, L * 0.85).addScaledVector(out, L * 0.45), tip.clone().addScaledVector(dir, L).addScaledVector(out, L * 0.8)];
      spines.push(tube(pts, ribRadius * 1.25, 10, 6, false, (t) => Math.max(0.03, 1 - t)));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return { plates: g, ribs, spines };
}

/**
 * Standard roof-plate layout for a carapace: rows from the crown down to tEave.
 * rows: [{ n, s0, s1, lift, spine }] with s in 0..1 of the plated zone
 */
export function carapacePlates(car, rows, tEave, rand, colorFn, { skip = null, scale = 1 } = {}) {
  const plates = [];
  rows.forEach((row, r) => {
    const dTh = TAU / row.n, phase = (r % 2) * 0.5 + (row.phase ?? 0);
    for (let i = 0; i < row.n; i++) {
      const a = (i + phase) * dTh + (rand() - 0.5) * dTh * 0.12;
      const b0 = row.s0 * tEave, b1 = row.s1 * tEave * (1 + (rand() - 0.5) * 0.04);
      const pl = {
        a, da: dTh * (1.24 + rand() * 0.08), b0: Math.max(0.0015, b0), b1,
        lift: (row.lift ?? 0.16) * scale * (0.85 + rand() * 0.3), curl: 0.06 * scale,
        base: (0.035 + (i % 2) * 0.012 + (i === row.n - 1 && row.n % 2 ? 0.024 : 0) + r * 0.004) * scale,
        color: colorFn(r, i, a), spine: row.spine && (i % (row.spineEvery ?? 1) === 0) ? row.spine * (0.8 + rand() * 0.4) : 0,
        ribScale: row.rib ?? 1, row: r,
      };
      if (skip && skip(car.S(a, (b0 + b1) / 2, 0))) continue;
      plates.push(pl);
    }
  });
  return plates;
}
