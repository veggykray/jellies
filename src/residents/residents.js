// Round 14: the residents. Who lives where, what they do, and which of them are drawn.
//
//   castes   each humanoid species belongs to a caste coloured like its home jelly (crowd.js SPECIES); most of a
//            jelly's people are its own caste (adults and young), a quarter are visitors (half at the Assembly Bell,
//            the meeting place)
//   doing    pick a spot, walk there (sometimes run), stand a while and look round; now and then walk a tunnel to a
//            neighbouring jelly (more often to and from the Assembly Bell). Clips crossfade over 0.3 s; walking speed
//            is the clip's own ground speed x body size x play rate, so feet don't slide
//   where    only on the jelly's walk grid (walkgrid.js, made from the player's own walking rules) and the tunnels'
//            walking line (tunnel.floorPoint: the jetty, the bob and the sway, exactly what the walking camera rides)
//   doors    a resident who reaches a closed iris asks it to open (as you do by walking up) and waits; out of sight
//            (> 70 m from the camera) it steps through at once, unseen
//   player   they stop for you, step aside if you walk into them, and pick somewhere else if you stay in the way
//   pests    short scuttles on the floors and up the outside walls of buildings (away from doors and windows), stop,
//            twitch, scuttle again; one per tunnel as well
//   drawn    only within a quality-set distance of the camera and inside the view; nearest few at full detail, then
//            mid, then far (a triangle cap per quality). Everything else is simulated but not drawn.
//
// ?nores: no residents at all (before / after measurements). ?still: frozen where they first stand (tools).
import * as THREE from 'three';
import { buildCrowd, LOD_TRIS } from './crowd.js';
import { buildWalkGrid } from './walkgrid.js';

const CASTE_OF_JELLY = ['pearl', 'teal', 'violet', 'coral', 'saffron', 'jade']; // index = position in JELLIES
const HUB = 1;
export const RES_QUALITY = {
  low: { people: 4, pests: 1, tunnelPests: 0.5, draw: 55, lod0: 0, lod0R: 0, lod1R: 16, tris: 14000, tex: 256 },
  medium: { people: 7, pests: 2, tunnelPests: 1, draw: 90, lod0: 3, lod0R: 10, lod1R: 28, tris: 36000, tex: 512 },
  high: { people: 10, pests: 3, tunnelPests: 1, draw: 130, lod0: 6, lod0R: 16, lod1R: 42, tris: 72000, tex: 1024 },
};
const FADE = 0.3;           // s, clip crossfade
const OPEN_ASK = 70;        // m: closer than this to the camera, a resident waits for the iris to open
const TAU = Math.PI * 2;
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function createResidents({ scene, renderer, camera, controls, jellies, tunnels, nav, motion, quality = 'medium', still = false, seed = 1414, onReady = () => {} }) {
  const R = rng(seed);
  const pick = (a) => a[Math.floor(R() * a.length)];
  let Q = RES_QUALITY[quality] || RES_QUALITY.medium;
  let crowd = null, failed = null;
  const agents = [];
  const grids = new Map();   // jelly -> grid
  let building = null;       // { J, it }
  const stats = { gridMs: {}, visible: 0, tris: 0, lods: [0, 0, 0], pathMs: 0, simMs: 0 };
  const jIndex = new Map(jellies.map((j, i) => [j, i]));
  const tunnelsOf = (J) => tunnels.filter((T) => T.from === J || T.to === J);

  /* ---------------- load (in the background, after the world is up) */
  const ready = buildCrowd({ maxInstances: 200, texSize: Q.tex }).then(async (c) => {
    crowd = c;
    try { await renderer.compileAsync(c.group, camera, scene); } catch { /* compiled on first draw instead */ }
    scene.add(c.group);
    onReady(c);
    return c;
  }).catch((e) => { failed = e; console.error('residents:', e); });

  /* ---------------- making people */
  const speciesFor = (J, kind) => {
    const all = crowd.species, ji = jIndex.get(J), caste = CASTE_OF_JELLY[ji];
    if (kind === 'pest') return pick(all.filter((s) => s.kind === 'pest'));
    const visitorShare = ji === HUB ? 0.5 : 0.25;
    const pool = R() < visitorShare ? all.filter((s) => s.kind !== 'pest' && s.caste !== caste) : all.filter((s) => s.caste === caste);
    const young = pool.filter((s) => s.kind === 'young'), adults = pool.filter((s) => s.kind === 'adult');
    return young.length && R() < 0.28 ? pick(young) : pick(adults.length ? adults : pool);
  };
  const tintFor = (sp) => { const c = new THREE.Color(1, 1, 1); const k = 0.06; c.r *= 1 - k + R() * 2 * k; c.g *= 1 - k + R() * 2 * k; c.b *= 1 - k + R() * 2 * k; return c.multiplyScalar(0.95 + R() * 0.07); };
  const homeOf = (sp) => { const i = CASTE_OF_JELLY.indexOf(sp.caste); return i >= 0 ? jellies[i] : null; };

  function makeAgent(sp, J) {
    const id = crowd.add(sp.index, tintFor(sp)); if (id < 0) return null;
    const a = {
      id, sp, J, home: homeOf(sp) || J, T: null, s: 0, dir: 1, lane: 0,
      x: 0, y: 0, z: 0, yaw: R() * TAU, state: 'idle', timer: 1 + R() * 4, path: null, pi: 0, wait: 0,
      scale: 1 + (R() - 0.5) * 0.16, rate: 0.92 + R() * 0.16, run: false,
      clip: 'idle', ct: R() * 20, prev: null, pt: 0, fade: 1, lod: -1, vis: false, wx: 0, wy: 0, wz: 0, d: 1e9,
      pest: sp.kind === 'pest', wall: null, look: 0, twitch: 0, burst: 0, quat: null,
    };
    if (a.pest) { a.clip = 'walk'; a.rate = 0; a.scale = 1 + (R() - 0.5) * 0.2; }
    agents.push(a); return a;
  }
  function removeAgent(a) { crowd.remove(a.id); agents.splice(agents.indexOf(a), 1); }

  const camLocal = (J) => camera.position.clone().sub(J.group.position);
  function spawnIn(J, kind, { avoidCam = 14 } = {}) {
    const g = grids.get(J); if (!g) return null;
    const sp = speciesFor(J, kind), cl = camLocal(J);
    for (let k = 0; k < 30; k++) {
      let c = pick(g.cells);
      if (kind !== 'pest' && J.buildings.length && R() < 0.6) { const b = pick(J.buildings), f = b.stepFoot || b.doorPoint, ang = R() * TAU, d = 2.5 + R() * 6; const n = g.nearest(f.x + Math.sin(ang) * d, f.z + Math.cos(ang) * d, 3); if (n >= 0) c = n; }
      if (g.flags[c] && k < 25) continue;
      const x = g.x(c), z = g.z(c);
      if (Math.hypot(x - cl.x, z - cl.z) < avoidCam && k < 25) continue;
      if (agents.some((o) => o.J === J && !o.T && Math.hypot(o.x - x, o.z - z) < 1.2)) continue;
      const a = makeAgent(sp, J); if (!a) return null;
      a.x = x; a.z = z; a.y = g.y(c);
      return a;
    }
    return null;
  }
  // someone arriving from a neighbouring jelly: starts at the far end of a tunnel (out of sight) and walks in
  function spawnTraveller(J) {
    const opts = tunnelsOf(J).filter((T) => travellersIn(T) < 1); if (!opts.length) return null;
    const T = pick(opts), fromA = T.to === J; // walking towards J
    const far = fromA ? T.from : T.to;
    const sp = speciesFor(far, 'person'), a = makeAgent(sp, far); if (!a) return null;
    enterTunnel(a, T, fromA ? 0.02 : 0.98, fromA ? 1 : -1);
    return a;
  }
  const travellersIn = (T) => agents.reduce((n, a) => n + (a.T === T && !a.pest ? 1 : 0), 0);
  function enterTunnel(a, T, s, dir) { a.T = T; a.s = s; a.dir = dir; a.lane = a.pest ? (0.15 + R() * 0.55) * (R() < 0.5 ? 1 : -1) : (0.32 + R() * 0.22) * dir; /* people keep right (opposite ways pass side by side), all within the walkable 0.95 m */ a.state = 'tunnel'; a.path = null; a.wall = null; setClip(a, a.pest ? 'walk' : 'walk'); }

  /* ---------------- clips */
  function setClip(a, name) {
    if (a.clip === name) return;
    const c = a.sp.clips[name] ? name : 'walk';
    if (a.clip === c) return;
    a.prev = a.clip; a.pt = a.ct; a.clip = c; a.ct = R() * (a.sp.clips[c].duration); a.fade = 0;
  }
  const clipSpeed = (a, name) => (a.sp.clips[name]?.groundSpeed ?? 0.5) * a.sp.scale * a.scale; // m/s at rate 1

  /* ---------------- grids: one jelly at a time, in slices, when its town is ready (the active one first) */
  function growGrids() {
    if (building) {
      const t0 = performance.now(), r = building.it.next();
      building.ms += performance.now() - t0;
      if (r.done) {
        grids.set(building.J, r.value);
        stats.gridMs[building.J.cfg.id] = Math.round(building.ms);
        populate(building.J, true);
        building = null;
      }
      return;
    }
    const order = [activeJ(), ...jellies];
    for (const J of order) {
      if (!J || grids.has(J) || !J.townReady) continue;
      building = { J, it: buildWalkGrid(J, nav, { tunnels: tunnelsOf(J), budgetMs: 3 }), ms: 0 };
      return;
    }
  }
  let activeJRef = () => jellies[0];
  const activeJ = () => activeJRef();

  const target = (J) => Math.round(Q.people * (jIndex.get(J) === HUB ? 1.4 : 1));
  const countIn = (J, pest) => agents.reduce((n, a) => n + ((a.pest === pest) && (a.J === J && !a.T || (!pest && a.T && (a.dir > 0 ? a.T.to : a.T.from) === J)) ? 1 : 0), 0);
  function populate(J, first = false) {
    const g = grids.get(J); if (!g) return;
    const want = target(J), have = countIn(J, false);
    if (have < want) {
      const n = first ? want - have : 1;
      for (let k = 0; k < n; k++) {
        const near = camera.position.distanceTo(J.group.position) < 70;
        if (!first && near && R() < 0.8) spawnTraveller(J); else spawnIn(J, 'person', { avoidCam: first ? 10 : 30 });
      }
    } else if (have > want + 1) {
      const extra = agents.find((a) => a.J === J && !a.T && !a.pest && !a.vis); if (extra) removeAgent(extra);
    }
    const pw = Q.pests, ph = countIn(J, true);
    if (ph < pw) for (let k = ph; k < (first ? pw : ph + 1); k++) spawnIn(J, 'pest', { avoidCam: 8 });
    else if (ph > pw) { const p = agents.find((a) => a.J === J && a.pest && !a.T && !a.vis); if (p) removeAgent(p); }
  }
  function tunnelPests() {
    tunnels.forEach((T, i) => {
      const want = Q.tunnelPests >= 1 || (Q.tunnelPests > 0 && i % 2 === 0) ? 1 : 0;
      const have = agents.filter((a) => a.pest && a.T === T);
      if (have.length < want) { const a = makeAgent(pick(crowd.species.filter((s) => s.kind === 'pest')), T.from); if (a) { enterTunnel(a, T, T.tubeStart + (T.tubeEnd - T.tubeStart) * (0.15 + R() * 0.7), 1); a.state = 'tpest'; a.timer = R() * 3; a.rate = 0; } }
      else if (have.length > want) for (const a of have.slice(want)) removeAgent(a);
    });
  }

  /* ---------------- behaviour */
  let pathBudget = 0;
  function choose(a, g, cl) {
    // walk a tunnel? (visitors head home; the hub trades people with everyone)
    const ji = jIndex.get(a.J), ts = tunnelsOf(a.J).filter((T) => travellersIn(T) < 2);
    const pTunnel = a.J !== a.home ? 0.12 : ji === HUB ? 0.025 : 0.012; // a tunnel walk is 4-5 minutes: not often
    if (ts.length && R() < pTunnel && countIn(a.J, false) > 2) {
      let T = ts.find((T) => (T.from === a.J ? T.to : T.from) === a.home);
      if (!T) T = ts.find((T) => (T.from === a.J ? T.to : T.from) === jellies[HUB]);
      if (!T || R() < 0.3) T = pick(ts);
      const D = T.from === a.J ? T.a : T.b, foot = D.jettyStart.clone().sub(a.J.group.position);
      const c = g.nearest(foot.x, foot.z, 6);
      if (c >= 0) { const p = g.path(g.nearest(a.x, a.z), c); if (p) { a.path = p; a.pi = 1; a.goal = { T, fromA: T.from === a.J }; startWalk(a, p); return; } }
    }
    // somewhere else in this jelly, not by a door, and not where you are: most often out in front of one of the
    // buildings (a few metres from its doorstep: people come and go from the houses and halls) or the middle of
    // the town, otherwise anywhere 5-25 m away
    for (let k = 0; k < 8; k++) {
      let tx, tz; const r = R();
      if (r < 0.5 && a.J.buildings.length) { const b = pick(a.J.buildings), f = b.stepFoot || b.doorPoint, ang = R() * TAU, d = 2.5 + R() * 5; tx = f.x + Math.sin(ang) * d; tz = f.z + Math.cos(ang) * d; }
      else if (r < 0.65) { const ang = R() * TAU, d = R() * 16; tx = Math.sin(ang) * d; tz = Math.cos(ang) * d; }
      else { const ang = R() * TAU, dist = 5 + R() * 20; tx = a.x + Math.sin(ang) * dist; tz = a.z + Math.cos(ang) * dist; }
      const c = g.nearest(tx, tz, 3);
      if (c < 0 || g.flags[c]) continue;
      if (Math.hypot(g.x(c) - cl.x, g.z(c) - cl.z) < 2.5) continue;
      const p = g.path(g.nearest(a.x, a.z), c); if (!p || p.length < 2) continue;
      a.path = p; a.pi = 1; a.goal = null; startWalk(a, p); return;
    }
    a.state = 'idle'; a.timer = 1 + R() * 2;
  }
  function startWalk(a, p) {
    let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z);
    a.run = L > 10 && R() < (a.sp.kind === 'young' ? 0.35 : 0.12);
    a.state = 'walk'; a.wait = 0; setClip(a, a.run ? 'run' : 'walk');
  }

  // the real ground under a jelly-local point (steps, kerbs): the player's own rule, from feet at y
  const exactOf = (J) => (x, z, y) => { const o = J.group.position; return nav.groundAt(x + o.x, z + o.z, y + o.y) - o.y; };
  const _pl = new THREE.Vector3();
  function playerLocal(J) {
    const walk = controls.mode === 'walk';
    _pl.set(walk ? controls.pos.x : camera.position.x, walk ? controls.footY : camera.position.y - 1.6, walk ? controls.pos.z : camera.position.z);
    return _pl.sub(J.group.position);
  }

  function stepPerson(a, dt, t) {
    if (a.T) return stepTunnel(a, dt, t);
    const g = grids.get(a.J); if (!g) return;
    const pl = playerLocal(a.J), dpl = Math.hypot(pl.x - a.x, pl.z - a.z), plNear = Math.abs(pl.y - a.y) < 1.6;
    // you walked right into them: step aside (onto walkable ground only)
    if (plNear && dpl < 0.75) {
      const ux = (a.x - pl.x) / (dpl || 1), uz = (a.z - pl.z) / (dpl || 1), nx = a.x + ux * 1.2 * dt, nz = a.z + uz * 1.2 * dt;
      if (g.clear(a.x, a.z, nx, nz)) { a.x = nx; a.z = nz; a.y = g.heightAt(nx, nz, a.y, exactOf(a.J)); }
    }
    if (a.state === 'idle') {
      setClip(a, 'idle');
      a.timer -= dt;
      // look round now and then (slower with Reduce motion)
      if (!motion.reduce && R() < dt * 0.25) a.look = wrapA(a.yaw + (R() - 0.5) * 2.2);
      if (a.look) { const d = wrapA(a.look - a.yaw), st = Math.min(Math.abs(d), dt * 0.8); a.yaw += Math.sign(d) * st; if (Math.abs(d) < 0.02) a.look = 0; }
      // standing in a doorway or by a jetty: don't stay long
      const c = g.cellOf(a.x, a.z); if (c >= 0 && g.flags[c]) a.timer = Math.min(a.timer, 0.8);
      if (a.timer <= 0 && pathBudget > 0) { pathBudget--; const t0 = performance.now(); choose(a, g, pl); stats.pathMs += performance.now() - t0; }
      return;
    }
    if (a.state !== 'walk' || !a.path) { a.state = 'idle'; return; }
    if (a.pi >= a.path.length) { endPath(a); return; }
    const p = a.path[a.pi]; let dx = p.x - a.x, dz = p.z - a.z; const dist = Math.hypot(dx, dz);
    dx /= dist || 1; dz /= dist || 1;
    // you're in the way: stop; if you stay, go somewhere else
    const ahead = plNear && dpl < 1.5 && ((pl.x - a.x) * dx + (pl.z - a.z) * dz) > 0.2 * dpl;
    let blocked = ahead;
    if (!blocked) for (const o of agents) { if (o === a || o.J !== a.J || o.T || o.pest || o.id > a.id) continue; const ox = o.x - a.x, oz = o.z - a.z, od = Math.hypot(ox, oz); if (od < 0.8 && ox * dx + oz * dz > 0.3 * od) { blocked = true; break; } }
    if (blocked) {
      a.wait += dt; setClip(a, 'idle');
      if (a.wait > (ahead ? 2.0 : 1.2)) { a.state = 'idle'; a.timer = 0; a.path = null; }
      return;
    }
    a.wait = 0; setClip(a, a.run ? 'run' : 'walk');
    // speed follows the clip actually showing (so a fade from idle eases in instead of sliding)
    const full = clipSpeed(a, a.clip) * a.rate, sp = full * (a.prev === 'idle' ? a.fade : 1);
    // turn toward the way ahead (fast enough to keep to the path's corners)
    const want = Math.atan2(dx, dz), dy = wrapA(want - a.yaw); a.yaw += Math.sign(dy) * Math.min(Math.abs(dy), dt * 5);
    const step = Math.min(dist, sp * dt * (Math.abs(dy) > 1.2 ? 0.3 : 1));
    if (!probe(a, g, dx, dz, step)) return;
    a.x += dx * step; a.z += dz * step; a.y = g.heightAt(a.x, a.z, a.y, exactOf(a.J));
    if (dist - step < 0.05) { a.pi++; if (a.pi >= a.path.length) endPath(a); }
  }
  function endPath(a) {
    a.path = null;
    if (a.goal) { // at the jetty foot: onto the walking line of the tunnel
      const { T, fromA } = a.goal; a.goal = null;
      enterTunnel(a, T, fromA ? 0.0 : 1.0, fromA ? 1 : -1); a.J = fromA ? T.from : T.to;
      return;
    }
    a.state = 'idle'; a.timer = 3 + R() * 7; setClip(a, 'idle');
  }
  // every 0.1 m of walking, look 0.3 m ahead with the real walking rules; something the grid missed (a post as thin
  // as 0.1 m between its sample points) takes that cell out of the grid and sends the walker another way
  function probe(a, g, dx, dz, step) {
    a.probeD = (a.probeD ?? 0) + step;
    if (a.probeD < 0.1) return true;
    a.probeD = 0;
    const px = a.x + dx * 0.3, pz = a.z + dz * 0.3, y = g.standAt(px, pz);
    if (!Number.isNaN(y) && Math.abs(y - a.y) < 0.5) return true;
    g.block(g.cellOf(px, pz));
    a.path = null; a.goal = null; a.state = 'idle'; a.timer = 0.2; setClip(a, 'idle');
    if (a.pest) a.rate = 0;
    return false;
  }

  const _fp = new THREE.Vector3();
  function stepTunnel(a, dt, t) {
    const T = a.T, L = T.length;
    if (a.state === 'tpest') return stepTunnelPest(a, dt);
    setClip(a, 'walk');
    let sp = clipSpeed(a, a.clip) * a.rate * (a.prev === 'idle' ? a.fade : 1);
    // the iris doors on the way
    for (const dr of T.doors) {
      const ahead = (dr.s - a.s) * a.dir * L; // metres to the door, + = in front
      if (ahead > -1.6 && ahead < 2.2) {
        if (dr.open > 0.8) { dr.want = true; continue; }       // open: keep it open while passing
        if (a.d < OPEN_ASK) { dr.want = true; if (ahead > 0 && ahead < 1.6) { sp = 0; setClip(a, 'idle'); } }
        else if (ahead > 0 && ahead < 1.6) a.s = dr.s + a.dir * (1.7 / L); // out of sight: through it at once
      }
    }
    // the player in the tube ahead: wait
    const pl = _pl.set(controls.mode === 'walk' ? controls.pos.x : camera.position.x, 0, controls.mode === 'walk' ? controls.pos.z : camera.position.z);
    if (a.vis) { T.floorPoint(a.s + a.dir * (1.2 / L), a.lane, t, _fp); if (Math.hypot(_fp.x - pl.x, _fp.z - pl.z) < 1.1 && Math.abs((controls.mode === 'walk' ? controls.footY : camera.position.y - 1.6) - _fp.y) < 2) { sp = 0; setClip(a, 'idle'); } }
    a.s += a.dir * sp * dt / L;
    if (a.s >= 1 || a.s <= 0) arrive(a);
  }
  function arrive(a) {
    const T = a.T, J = a.dir > 0 ? T.to : T.from, g = grids.get(J);
    if (!g) { removeAgent(a); return; } // a town not built yet: they've gone home to its stand-in
    const D = a.dir > 0 ? T.b : T.a, foot = D.jettyStart.clone().sub(J.group.position);
    const c = g.nearest(foot.x, foot.z, 6); if (c < 0) { removeAgent(a); return; }
    a.T = null; a.J = J; a.x = g.x(c); a.z = g.z(c); a.y = g.y(c);
    a.yaw = Math.atan2(-foot.x, -foot.z); a.state = 'idle'; a.timer = 0.3; a.path = null;
  }

  /* ---------------- pests */
  function stepPest(a, dt, t) {
    if (a.T) return stepTunnel(a, dt, t);
    const g = grids.get(a.J); if (!g) return;
    const pl = playerLocal(a.J), dpl = Math.hypot(pl.x - a.x, pl.z - a.z);
    a.timer -= dt;
    // twitch: a little jerk of the body now and then while stopped
    const twitchRate = motion.reduce ? 0.3 : 1;
    if (a.rate === 0 && R() < dt * 1.3 * twitchRate) { a.twitch = (R() - 0.5) * 0.5; a.burst = 0.12; }
    if (a.burst > 0) { a.burst -= dt; a.yaw += a.twitch * dt / 0.12; a.ct += dt * 1.5; }
    if (a.wall) return stepWall(a, dt);
    if (a.state === 'scuttle' && a.path) {
      const p = a.path[0]; let dx = p.x - a.x, dz = p.z - a.z; const d = Math.hypot(dx, dz); dx /= d || 1; dz /= d || 1;
      const want = Math.atan2(dx, dz), dy = wrapA(want - a.yaw); a.yaw += Math.sign(dy) * Math.min(Math.abs(dy), dt * 7);
      const sp = clipSpeed(a, 'walk') * a.rate, st = Math.min(d, sp * dt * (Math.abs(dy) > 0.8 ? 0.2 : 1));
      if (!probe(a, g, dx, dz, st)) { a.climb = null; a.state = 'pause'; a.timer = 0.5; return; }
      a.x += dx * st; a.z += dz * st; a.y = g.heightAt(a.x, a.z, a.y, exactOf(a.J));
      if (d - st < 0.03) {
        a.path = null;
        if (a.climb) { a.wall = a.climb; a.climb = null; a.wall.k = 0; a.state = 'wall'; a.timer = 6 + R() * 8; return; }
        a.state = 'pause'; a.rate = 0; a.timer = 0.8 + R() * 3;
      }
      return;
    }
    if (a.timer > 0 && dpl > 1.6) return;
    // scuttle: away from you if you're close, else a short dash somewhere (sometimes to a wall to climb)
    const flee = dpl < 1.6;
    if (!flee && R() < 0.35) { const w = wallSpot(a, g); if (w) { a.path = [w.foot]; a.climb = w; a.state = 'scuttle'; a.rate = 1.5 + R() * 0.4; return; } }
    for (let k = 0; k < 10; k++) {
      const ang = flee ? Math.atan2(a.x - pl.x, a.z - pl.z) + (R() - 0.5) * 1.2 : R() * TAU, dist = 1.5 + R() * (flee ? 3 : 4);
      const x = a.x + Math.sin(ang) * dist, z = a.z + Math.cos(ang) * dist;
      if (!g.clear(a.x, a.z, x, z)) continue;
      a.path = [{ x, z }]; a.state = 'scuttle'; a.rate = flee ? 2.2 : 1.4 + R() * 0.5; return;
    }
    a.timer = 0.5;
  }
  // a spot on a nearby building's outside wall (not the door side, not a window) and the floor cell at its foot
  function wallSpot(a, g) {
    const bs = a.J.buildings.filter((b) => Math.hypot(b.center.x - a.x, b.center.z - a.z) < b.R0 + 9);
    if (!bs.length) return null;
    const b = pick(bs);
    for (let k = 0; k < 8; k++) {
      const th = (R() < 0.5 ? 1 : -1) * (1.0 + R() * 2.0);
      if (!wallOk(b, th, 0.3)) continue;
      const out = b.toWorld(th, b.car.radiusAt(th, 0.2) + 1.6, b.base); const c = g.nearest(out.x, out.z, 2);
      if (c < 0 || !g.clear(a.x, a.z, g.x(c), g.z(c))) continue;
      return { b, th, h: 0.25, foot: { x: g.x(c), z: g.z(c) }, footY: g.y(c), k: 0, goal: null };
    }
    return null;
  }
  const wallOk = (b, th, h) => {
    if (Math.abs(wrapA(th)) < 0.85 || h < 0.15 || h > Math.min(2.4, b.H * 0.55)) return false;
    const R0 = b.car.radiusAt(th, h);
    for (const w of b.windows || []) if (Math.abs(wrapA(th - w.th)) * R0 < (w.r ?? 0.4) + 0.4 && Math.abs(h - w.y) < (w.r ?? 0.4) + 0.4) return false;
    return true;
  };
  const wallPoint = (b, th, h, out) => { const p = b.toWorld(th, b.car.radiusAt(th, h) + 0.09, b.base + h); return out.set(p.x, p.y, p.z); };
  const _w0 = new THREE.Vector3(), _w1 = new THREE.Vector3(), _w2 = new THREE.Vector3();
  function stepWall(a, dt) {
    const W = a.wall, b = W.b;
    // k: 0..1 hopping from the floor onto the wall; 1 on the wall; then back down (k 1..0) and off
    if (W.k < 1 && !W.leaving) { W.k = Math.min(1, W.k + dt * 2); a.rate = 1.6; return; }
    if (W.leaving) { W.k -= dt * 2; a.rate = 1.6; if (W.k <= 0) { a.wall = null; a.x = W.foot.x; a.z = W.foot.z; a.y = W.footY; a.state = 'pause'; a.rate = 0; a.timer = 1 + R() * 2; } return; }
    a.timer -= dt;
    if (!W.goal) {
      if (a.timer <= 0 && W.h < 0.4) { W.leaving = true; return; }
      if (R() < dt * 0.9) { // pick a short move along / up / down the wall
        const goingDown = a.timer <= 0;
        for (let k = 0; k < 6; k++) {
          const th = W.th + (R() - 0.5) * (goingDown ? 0.2 : 0.9), h = goingDown ? 0.25 : W.h + (R() - 0.35) * 1.4;
          if (wallOk(b, th, h)) { W.goal = { th, h }; a.rate = 1.5; break; }
        }
      } else a.rate = 0;
      return;
    }
    const R0 = b.car.radiusAt(W.th, W.h), dth = wrapA(W.goal.th - W.th) * R0, dh = W.goal.h - W.h, d = Math.hypot(dth, dh);
    const st = Math.min(d, clipSpeed(a, 'walk') * a.rate * dt * 0.8);
    if (d < 0.02) { W.goal = null; a.rate = 0; return; }
    const nth = W.th + (dth / d) * st / R0, nh = W.h + (dh / d) * st;
    if (!wallOk(b, nth, nh)) { W.goal = null; a.rate = 0; return; }
    W.th = nth; W.h = nh; W.dir = Math.atan2(dth, dh); // travel direction in (around, up)
  }
  function stepTunnelPest(a, dt) {
    a.timer -= dt;
    if (a.timer > 0) { if (a.rate === 0 && R() < dt * 1.2) { a.yaw += (R() - 0.5) * 0.4; a.ct += 0.05; } else if (a.rate > 0) a.s += a.dir * clipSpeed(a, 'walk') * a.rate * dt / a.T.length; return; }
    if (a.rate > 0) { a.rate = 0; a.timer = 1 + R() * 3; return; }
    a.dir = R() < 0.5 ? 1 : -1; a.rate = 1.4; a.timer = 0.6 + R() * 1.4;
    const lo = a.T.tubeStart + 0.03, hi = a.T.tubeEnd - 0.03;
    if (a.s < lo) a.dir = 1; if (a.s > hi) a.dir = -1;
  }

  /* ---------------- drawing */
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();
  const _fr = new THREE.Frustum(), _pv = new THREE.Matrix4(), _sph = new THREE.Sphere(), _bm = new THREE.Matrix4();
  const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
  function worldOf(a, t) {
    if (a.T) { a.T.floorPoint(a.s, a.lane, t, _p); a.wx = _p.x; a.wy = _p.y; a.wz = _p.z; return; }
    const o = a.J.group.position;
    if (a.wall) {
      const W = a.wall; wallPoint(W.b, W.th, W.h, _w0);
      if (W.k < 1) { // a little hop, up over the plinth, never below the real ground under it (a raised step)
        _w0.lerp(_w1.set(W.foot.x, W.footY, W.foot.z), 1 - W.k); _w0.y += Math.sin(Math.PI * W.k) * 0.4;
        _w0.y = Math.max(_w0.y, exactOf(a.J)(_w0.x, _w0.z, _w0.y + 0.5) + 0.02);
      }
      a.wx = _w0.x + o.x; a.wy = _w0.y + o.y; a.wz = _w0.z + o.z; return;
    }
    a.wx = a.x + o.x; a.wy = a.y + o.y; a.wz = a.z + o.z;
  }
  function pestWallBasis(a) {
    const W = a.wall, b = W.b, e = 0.05;
    wallPoint(b, W.th + e / Math.max(0.5, b.car.radiusAt(W.th, W.h)), W.h, _w1); wallPoint(b, W.th - e / Math.max(0.5, b.car.radiusAt(W.th, W.h)), W.h, _w2);
    const along = _x.subVectors(_w1, _w2).normalize();
    wallPoint(b, W.th, W.h + e, _w1); wallPoint(b, W.th, W.h - e, _w2);
    const up = _w0.subVectors(_w1, _w2).normalize();
    const n = _y.crossVectors(up, along).normalize(); // outward (checked below)
    wallPoint(b, W.th, W.h, _w1); if (n.dot(_w2.copy(_w1).sub(b.center).setY(0)) < 0) n.negate();
    const dir = W.dir ?? 0, fwd = _z.copy(up).multiplyScalar(Math.cos(dir)).addScaledVector(along, Math.sin(dir)).normalize();
    const right = _w2.crossVectors(n, fwd).normalize();
    _bm.makeBasis(right, n, fwd);
    return _qb.setFromRotationMatrix(_bm);
  }

  function draw(t) {
    camera.updateMatrixWorld();
    _pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _fr.setFromProjectionMatrix(_pv);
    const cp = camera.position, act = activeJ(), vis = [];
    for (const a of agents) {
      // only the jelly you're in and the tunnels that leave it
      const zone = a.T ? (a.T.from === act || a.T.to === act) : a.J === act;
      let show = false;
      if (zone) {
        worldOf(a, t);
        a.d = Math.hypot(a.wx - cp.x, a.wy - cp.y, a.wz - cp.z);
        if (a.d < Q.draw) { const h = a.sp.height * a.scale; _sph.center.set(a.wx, a.wy + h * 0.5, a.wz); _sph.radius = h * 0.75 + 0.3; show = _fr.intersectsSphere(_sph); }
      } else a.d = 1e9;
      if (show) vis.push(a);
      if (show !== a.vis) { a.vis = show; crowd.setVisible(a.id, show); }
    }
    vis.sort((p, q) => p.d - q.d);
    let tris = 0, n0 = 0; const lods = [0, 0, 0];
    let nb = 0;
    for (const a of vis) {
      let lod = a.d < Q.lod0R && n0 < Q.lod0 ? 0 : a.d < Q.lod1R ? 1 : 2;
      const tc = crowd.triCount[a.sp.index];
      while (lod < 2 && tris + tc[lod] > Q.tris) lod++;
      if (lod === 0) n0++;
      tris += tc[lod]; lods[lod]++;
      if (lod !== a.lod) { a.lod = lod; crowd.setLod(a.id, a.sp.index, lod); }
      // body
      const s = a.sp.scale * a.scale, facing = a.sp.clips.walk?.facing ?? 0;
      if (a.wall) {
        const qw = pestWallBasis(a);
        _qa.setFromAxisAngle(_y.set(0, 1, 0), -facing);
        if (a.wall.k < 1) { _q.setFromAxisAngle(_y.set(0, 1, 0), a.yaw - facing); _q.slerp(_qb.multiply(_qa), a.wall.k); }
        else _q.copy(qw.multiply(_qa));
      } else _q.setFromAxisAngle(_y.set(0, 1, 0), a.yaw - facing);
      _m.compose(_p.set(a.wx, a.wy, a.wz), _q, _s.set(s, s, s));
      crowd.setMatrix(a.id, _m);
      // animation: clip A = the one fading out (or the only one), clip B = the one fading in
      const cur = a.sp.clips[a.clip], prv = a.prev ? a.sp.clips[a.prev] : null;
      const fr = (c, tt) => { const f = ((tt / c.duration) % 1 + 1) % 1 * c.n, i = Math.floor(f); return [c.start + i, c.start + (i + 1) % c.n, f - i]; };
      const B = fr(cur, a.ct), A = prv && a.fade < 1 ? fr(prv, a.pt) : B;
      crowd.setAnim(a.id, A[0], A[1], A[2], B[0], B[1], B[2], prv && a.fade < 1 ? a.fade : 0, a.sp.index);
      // contact shadow (not for pests on walls)
      if (!a.wall) {
        const r = a.pest ? 0.55 * a.scale : a.sp.height * a.scale * 0.42;
        _m.compose(_p.set(a.wx, a.wy + 0.03, a.wz), _q.identity(), _s.set(r, 1, r));
        crowd.blobs.setMatrixAt(nb++, _m);
      }
    }
    crowd.blobs.count = nb; crowd.blobs.instanceMatrix.needsUpdate = true;
    crowd.commit();
    stats.visible = vis.length; stats.tris = tris; stats.lods = lods;
  }

  /* ---------------- per frame */
  let popT = 0;
  return {
    ready,
    get crowd() { return crowd; },
    get failed() { return failed; },
    agents, grids, stats,
    setActiveGetter(f) { activeJRef = f; },
    setQuality(k) { Q = RES_QUALITY[k] || RES_QUALITY.medium; if (crowd) crowd.setTextureSize(Q.tex); popT = 0; },
    get quality() { return Q; },
    update(dt, t) {
      if (!crowd) return;
      const tStart = performance.now();
      growGrids();
      const sdt = still ? 0 : dt;
      const t0 = performance.now();
      pathBudget = 2;
      if (!still && (popT -= dt) <= 0) { popT = 1.5; for (const J of grids.keys()) populate(J); tunnelPests(); }
      const act = activeJ();
      for (const a of [...agents]) {
        // only the jelly you're in and the tunnels that leave it come alive; everyone else waits where they are
        // (they aren't drawn either) and carries on when you arrive
        if (a.T ? a.T.from !== act && a.T.to !== act : a.J !== act) continue;
        if (sdt > 0) {
          if (a.pest) stepPest(a, sdt, t); else stepPerson(a, sdt, t);
          // clocks: the clip time runs at the play rate (pests' "idle" is the walk at rate 0)
          a.ct += sdt * (a.pest ? a.rate : a.rate * (a.clip === 'idle' ? 1 : 1));
          if (a.prev) { a.pt += sdt * a.rate; a.fade = Math.min(1, a.fade + sdt / FADE); if (a.fade >= 1) a.prev = null; }
        }
      }
      stats.simMs = performance.now() - t0;
      draw(t);
      stats.cpuMs = performance.now() - tStart; // walking + paths + grid slices + LOD and matrices
    },
    /** tools: run the people for `seconds` of simulated time in steps of dt, without drawing (check() after each) */
    simulate(seconds, dt = 1 / 30, check = null, t0 = 0) {
      let t = t0;
      for (let k = 0; k * dt < seconds; k++) {
        t += dt; pathBudget = 3;
        if ((popT -= dt) <= 0) { popT = 1.5; for (const J of grids.keys()) populate(J); tunnelPests(); }
        for (const a of [...agents]) { if (a.pest) stepPest(a, dt, t); else stepPerson(a, dt, t); a.ct += dt * a.rate; if (a.prev) { a.pt += dt * a.rate; a.fade = Math.min(1, a.fade + dt / FADE); if (a.fade >= 1) a.prev = null; } }
        // the irises, as tunnel.update() runs them (opening at its rate, closing when nobody asks)
        for (const T of tunnels) for (const dr of T.doors) { const tg = dr.want ? 1 : 0; dr.open += (tg - dr.open) * (1 - Math.exp(-dt * 3.5)); dr.want = false; }
        if (check) check(t, agents);
      }
    },
    worldOf: (a, t) => { worldOf(a, t); return { x: a.wx, y: a.wy, z: a.wz }; },
    /** tools: n people walking tunnel T, around route position s (both ways), for pictures */
    debugTunnel(T, s, n = 4) {
      const out = [];
      for (let k = 0; k < n; k++) {
        const J = k % 2 ? T.to : T.from, a = makeAgent(speciesFor(k % 2 ? T.from : T.to, 'person'), J); if (!a) break;
        enterTunnel(a, T, s + (k - n / 2) * (3.2 / T.length), k % 2 ? -1 : 1); out.push(a);
      }
      return out.length;
    },
    /** tools: put a pest of jelly J onto the outside wall of a building near (x, z) (local), for pictures */
    debugWall(J, x, z) {
      const g = grids.get(J); if (!g) return null;
      const p = agents.find((a) => a.pest && a.J === J && !a.T) || null; if (!p) return null;
      const bs = [...J.buildings].sort((a, b) => Math.hypot(a.center.x - x, a.center.z - z) - Math.hypot(b.center.x - x, b.center.z - z));
      for (const b of bs.slice(0, 4)) for (let k = 0; k < 40; k++) {
        const th = (k % 2 ? 1 : -1) * (1.0 + (k / 40) * 2.0), h = 0.9 + (k % 5) * 0.2;
        if (!wallOk(b, th, h)) continue;
        const out = b.toWorld(th, b.car.radiusAt(th, 0.2) + 1.6, b.base); const c = g.nearest(out.x, out.z, 2); if (c < 0) continue;
        p.x = g.x(c); p.z = g.z(c); p.y = g.y(c);
        p.wall = { b, th, h, foot: { x: p.x, z: p.z }, footY: p.y, k: 1, goal: null, dir: 0.4 }; p.state = 'wall'; p.timer = 30; p.rate = 0;
        const o = J.group.position, w = b.toWorld(th, b.car.radiusAt(th, h), b.base + h);
        const n = b.toWorld(th, b.car.radiusAt(th, h) + 2.6, b.base + h + 0.4);
        return { pest: p.sp.file, building: b.spec.id, at: [w.x + o.x, w.y + o.y, w.z + o.z], cam: [n.x + o.x, n.y + o.y, n.z + o.z] };
      }
      return null;
    },
    /** tools: lay every ready town's grid now (and people it), instead of a few ms a frame */
    buildAllGrids() {
      for (const J of [...(building ? [building.J] : []), ...jellies]) {
        if (grids.has(J) || !J.townReady) continue;
        const it = building?.J === J ? building.it : buildWalkGrid(J, nav, { tunnels: tunnelsOf(J), budgetMs: 1e9 });
        let r; const t0 = performance.now(); while (!(r = it.next()).done); stats.gridMs[J.cfg.id] = Math.round(performance.now() - t0);
        grids.set(J, r.value); populate(J, true); if (building?.J === J) building = null;
      }
      return grids.size;
    },
  };
}
