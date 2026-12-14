// Round 14: where residents may walk in a jellyfish. Built from the same walking rules the player uses (src/nav.js:
// NavWorld.canStand / groundAt, i.e. every platform, street, plaza, ramp, stair, railing, wall and piece of furniture),
// sampled on a grid in the jelly's own space, so it rides the bob for free.
//
//   a cell (1 m) is walkable when you can stand on its centre AND 0.5 m to each side (a body's width), on ground no more
//   than 0.3 m off the centre's; it's never inside or right against a building (residents keep to the streets and
//   plazas: one interior shows at a time, and the rooms are the player's)
//   two neighbouring cells are joined when the point halfway between them is standable and the height changes by
//   no more than 0.45 m (stairs and ramps yes, kerbs and drops no)
//   only the biggest joined-up area is kept (no one is ever stranded on a roof or a ledge)
//
// Built in slices (a generator, a few ms a frame) the first time a jelly's town is ready.
const SQ2 = Math.SQRT2;
const NB = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [-1, -1], [1, -1]]; // neighbour k; k ^ 2 is the opposite for 0..3, (k-4+2)%4+4 for diagonals
const OPP = [2, 3, 0, 1, 6, 7, 4, 5];

export function* buildWalkGrid(J, nav, { tunnels = [], G = 1.0, R = 43.0, budgetMs = 4, clock = () => performance.now() } = {}) {
  const pos = J.group.position, N = Math.ceil((2 * R) / G) + 1, half = (N - 1) / 2;
  const h = new Float32Array(N * N).fill(NaN);       // local ground height, NaN = not walkable
  const edges = new Uint8Array(N * N);              // bit k: joined to neighbour k
  const flags = new Uint8Array(N * N);              // 1: keep idle spots away (doors, jetties, edges)
  const lx = (i) => (i - half) * G, lz = (j) => (j - half) * G;
  // only this jelly's walking rules (round 14: jelly.js tags them) and the jetties of its tunnels: the same answer as
  // the whole world's (the others are all > 60 m away) at a fraction of the cost
  const S = [...nav.surfaces.filter((f) => f.owner === J.group), ...tunnels.flatMap((T) => T.surfaces)];
  const B = [...nav.blockers.filter((f) => f.owner === J.group), ...tunnels.map((T) => T.blocked)];
  // what to keep out of: every building (and its plinth) and every room
  const keepOut = J.buildings.map((b) => ({ x: b.center.x, z: b.center.z, r: b.R0 + 1.1 }));
  const rooms = J.interiors.slots.filter((s) => s.inside);
  const v = { x: 0, y: 0, z: 0 };
  const inRoom = (x, y, z) => { v.x = x; v.y = y + 0.9; v.z = z; return rooms.some((s) => { try { return s.inside(v); } catch { return false; } }); };
  // building doorsteps (local), where nobody should stand about
  const doorPts = J.buildings.map((b) => b.stepFoot).filter(Boolean).map((p) => ({ x: p.x, z: p.z, r: 3.2 }));
  for (const T of tunnels) { const D = T.from === J ? T.a : T.b; doorPts.push({ x: D.jettyStart.x - pos.x, z: D.jettyStart.z - pos.z, r: 5 }); }
  let t0 = clock();
  const tick = function* () { if (clock() - t0 > budgetMs) { yield; t0 = clock(); } };
  /** NavWorld.canStand(x, z) and groundAt(x, z) in one pass (local in, local ground out; NaN = can't stand) */
  const standAt = (x, z) => {
    const wx = pos.x + x, wz = pos.z + z; let g = -Infinity;
    for (const f of S) { const y = f(wx, wz); if (y !== null && y !== undefined && y > g) g = y; }
    if (g === -Infinity) return NaN;
    for (const b of B) if (b(wx, wz, g)) return NaN;
    return g - pos.y;
  };

  /* a lattice at half the cell size: every point asked once */
  const M = 2 * N - 1, L = new Float32Array(M * M).fill(NaN), lh = (G / 2), lhalf = (M - 1) / 2;
  for (let j = 0; j < M; j++) {
    const z = (j - lhalf) * lh;
    for (let i = 0; i < M; i++) {
      const x = (i - lhalf) * lh;
      if (x * x + z * z > (R + 0.6) ** 2) continue;
      if (keepOut.some((k) => (x - k.x) ** 2 + (z - k.z) ** 2 < k.r * k.r)) continue;
      L[j * M + i] = standAt(x, z);
      yield* tick(); // a point can take ~0.1 ms: pause between points, not rows (a row was 10-20 ms)
    }
    yield* tick();
  }
  const Lat = (i, j) => (i < 0 || j < 0 || i >= M || j >= M ? NaN : L[j * M + i]);
  /* cells: standable, with standable ground half a cell to every side (a body's width) on about the same level */
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = lx(i), z = lz(j);
      if (x * x + z * z > R * R) continue;
      const y = Lat(2 * i, 2 * j); if (Number.isNaN(y)) continue;
      let ok = true;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = Lat(2 * i + di, 2 * j + dj); if (Number.isNaN(q) || Math.abs(q - y) > 0.3) { ok = false; break; } }
      if (ok && !inRoom(x, y, z)) h[j * N + i] = y;
      yield* tick();
    }
    yield* tick();
  }
  /* joins: the lattice point halfway between two cells is standable, and the height changes gently */
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const a = j * N + i; if (Number.isNaN(h[a])) continue;
      for (const k of [0, 1, 4, 5]) {
        const [di, dj] = NB[k], ii = i + di, jj = j + dj;
        if (ii < 0 || jj < 0 || ii >= N || jj >= N) continue;
        const b = jj * N + ii; if (Number.isNaN(h[b])) continue;
        if (Math.abs(h[a] - h[b]) > 0.45) continue;
        const m = Lat(2 * i + di, 2 * j + dj);
        if (Number.isNaN(m) || Math.abs(m - (h[a] + h[b]) / 2) > 0.35) continue;
        if (k >= 4) { // a diagonal also needs both corners it cuts past
          const c1 = j * N + ii, c2 = jj * N + i;
          if (Number.isNaN(h[c1]) || Number.isNaN(h[c2])) continue;
        }
        edges[a] |= 1 << k; edges[b] |= 1 << OPP[k];
      }
    }
    yield* tick();
  }
  /* the biggest joined-up area */
  const comp = new Int32Array(N * N).fill(-1); let best = -1, bestN = 0, cid = 0;
  for (let s = 0; s < N * N; s++) {
    if (Number.isNaN(h[s]) || comp[s] >= 0 || !edges[s]) continue;
    const q = [s]; comp[s] = cid; let n = 0;
    while (q.length) { const a = q.pop(); n++; const i = a % N, j = (a - i) / N; for (let k = 0; k < 8; k++) if (edges[a] & (1 << k)) { const b = (j + NB[k][1]) * N + (i + NB[k][0]); if (comp[b] < 0) { comp[b] = cid; q.push(b); } } }
    if (n > bestN) { bestN = n; best = cid; }
    cid++;
    yield* tick();
  }
  const cells = [];
  for (let s = 0; s < N * N; s++) {
    if (comp[s] !== best) { h[s] = NaN; edges[s] = 0; continue; }
    cells.push(s);
    const x = lx(s % N), z = lz(Math.floor(s / N));
    if (edges[s] !== 255 || doorPts.some((d) => (x - d.x) ** 2 + (z - d.z) ** 2 < d.r * d.r)) flags[s] |= 1;
  }
  return makeGrid({ N, G, half, h, edges, flags, cells, standAt });
}

function makeGrid({ N, G, half, h, edges, flags, cells, standAt }) {
  const lx = (i) => (i - half) * G;
  const cellOf = (x, z) => { const i = Math.round(x / G + half), j = Math.round(z / G + half); return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i; };
  const ok = (c) => c >= 0 && !Number.isNaN(h[c]);
  const grid = {
    N, G, h, edges, flags, cells,
    ok, cellOf,
    /** the real walking rules at a local point (this jelly's surfaces and obstacles): local ground, or NaN */
    standAt,
    /** a walker found something the grid missed (a post between two sample points): take that cell out */
    block(c) {
      if (!ok(c)) return;
      const i = c % N, j = (c - i) / N;
      for (let k = 0; k < 8; k++) if (edges[c] & (1 << k)) { const d = (j + NB[k][1]) * N + (i + NB[k][0]); edges[d] &= ~(1 << OPP[k]); }
      edges[c] = 0; h[c] = NaN; grid.blocked = (grid.blocked || 0) + 1;
    },
    x: (c) => lx(c % N), z: (c) => lx(Math.floor(c / N)), y: (c) => h[c],
    /** nearest walkable cell to a local point (spiral search up to r cells) */
    nearest(x, z, r = 12) {
      const c0 = cellOf(x, z); if (ok(c0)) return c0;
      const i0 = Math.round(x / G + half), j0 = Math.round(z / G + half); let best = -1, bd = Infinity;
      for (let j = j0 - r; j <= j0 + r; j++) for (let i = i0 - r; i <= i0 + r; i++) {
        if (i < 0 || j < 0 || i >= N || j >= N) continue; const c = j * N + i; if (!ok(c)) continue;
        const d = (i - i0) ** 2 + (j - j0) ** 2; if (d < bd) { bd = d; best = c; }
      }
      return best;
    },
    /** ground height (local) under a local point: the cells round it, bilinear where they're all walkable and nearly
     *  level; on a step or kerb (or a gap) exact(x, z) is asked instead (the real walking rules) */
    heightAt(x, z, fallback, exact = null) {
      const fi = x / G + half, fj = z / G + half, i = Math.floor(fi), j = Math.floor(fj), u = fi - i, w = fj - j;
      const c = [j * N + i, j * N + i + 1, (j + 1) * N + i, (j + 1) * N + i + 1];
      if (i >= 0 && j >= 0 && i + 1 < N && j + 1 < N && c.every(ok)) {
        const lo = Math.min(h[c[0]], h[c[1]], h[c[2]], h[c[3]]), hi = Math.max(h[c[0]], h[c[1]], h[c[2]], h[c[3]]);
        if (hi - lo < 0.12 || !exact) return (h[c[0]] * (1 - u) + h[c[1]] * u) * (1 - w) + (h[c[2]] * (1 - u) + h[c[3]] * u) * w;
      }
      if (exact) return exact(x, z, fallback);
      const n = cellOf(x, z); return ok(n) ? h[n] : fallback;
    },
    /** can you walk the straight line from (ax, az) to (bx, bz)? (every cell on the way walkable and joined to the last) */
    clear(ax, az, bx, bz) {
      const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / (G * 0.3)));
      let prev = cellOf(ax, az); if (!ok(prev)) return false;
      for (let s = 1; s <= n; s++) {
        const c = cellOf(ax + ((bx - ax) * s) / n, az + ((bz - az) * s) / n);
        if (c === prev) continue;
        if (!ok(c) || !joined(prev, c)) return false;
        prev = c;
      }
      return true;
    },
    /** A* from cell a to cell b; returns the smoothed path as local points [{x, z}] (or null) */
    path(a, b, maxVisit = 20000) {
      if (!ok(a) || !ok(b)) return null;
      const g = new Map([[a, 0]]), from = new Map(), heap = new Heap();
      const hx = lx(b % N), hz = lx(Math.floor(b / N));
      const H = (c) => { const dx = Math.abs(lx(c % N) - hx), dz = Math.abs(lx(Math.floor(c / N)) - hz); return (dx + dz + (SQ2 - 2) * Math.min(dx, dz)); };
      heap.push(a, H(a)); let visits = 0;
      while (heap.size) {
        const c = heap.pop(); if (c === b) break;
        if (++visits > maxVisit) return null;
        const i = c % N, j = (c - i) / N, gc = g.get(c);
        for (let k = 0; k < 8; k++) {
          if (!(edges[c] & (1 << k))) continue;
          const d = (j + NB[k][1]) * N + (i + NB[k][0]), gd = gc + (k < 4 ? G : G * SQ2) * (flags[d] ? 1.15 : 1);
          if (gd < (g.get(d) ?? Infinity)) { g.set(d, gd); from.set(d, c); heap.push(d, gd + H(d)); }
        }
      }
      if (!from.has(b) && a !== b) return null;
      const raw = [b]; while (raw[raw.length - 1] !== a) raw.push(from.get(raw[raw.length - 1])); raw.reverse();
      // string-pull: keep a corner only where the straight line to the next one isn't clear
      const pts = [raw[0]]; let k = 0;
      while (k < raw.length - 1) {
        let far = k + 1;
        for (let m = Math.min(raw.length - 1, k + 40); m > k + 1; m--) if (grid.clear(grid.x(raw[k]), grid.z(raw[k]), grid.x(raw[m]), grid.z(raw[m]))) { far = m; break; }
        pts.push(raw[far]); k = far;
      }
      return pts.map((c) => ({ x: grid.x(c), z: grid.z(c), c }));
    },
  };
  const joined = (a, b) => { const ai = a % N, aj = (a - ai) / N, bi = b % N, bj = (b - bi) / N; for (let k = 0; k < 8; k++) if (bi - ai === NB[k][0] && bj - aj === NB[k][1]) return !!(edges[a] & (1 << k)); return false; };
  grid.joined = joined;
  return grid;
}

class Heap {
  constructor() { this.k = []; this.p = []; }
  get size() { return this.k.length; }
  push(key, pri) { const k = this.k, p = this.p; let i = k.length; k.push(key); p.push(pri); while (i > 0) { const q = (i - 1) >> 1; if (p[q] <= pri) break; k[i] = k[q]; p[i] = p[q]; i = q; } k[i] = key; p[i] = pri; }
  pop() {
    const k = this.k, p = this.p, top = k[0], lk = k.pop(), lp = p.pop(), n = k.length;
    if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && p[c + 1] < p[c]) c++; if (p[c] >= lp) break; k[i] = k[c]; p[i] = p[c]; i = c; } k[i] = lk; p[i] = lp; }
    return top;
  }
}
