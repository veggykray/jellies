// Round 11: organic movement. Every jellyfish breathes (its bell pulses) and bobs gently up and down, each to its
// own rhythm; the tunnels flex between them. This file holds the rhythms and the one clock that drives them.
//
//   pulse  the bell contracts a little (walls draw in, crown lifts) then relaxes. The shape is smooth at both ends,
//          contracting in the first 38 % of the cycle and relaxing over the rest (a jellyfish swims that way).
//          The bell's vertex shader turns the number into movement (src/jellyfish.js); the floor never moves.
//   bob    the whole jelly (its root group: bell, town, rooms, lights, everything) rises and falls on the sum of
//          two slow sines. Peak vertical acceleration for someone standing in it stays under 0.2 m/s^2.
//   lag    the tentacles answer the pulse a moment late and trail behind the bob (shader uniforms).
//
// Reduce motion (key M, or the button): the bob eases to nothing, the pulse to a quarter of its size and 60 % of
// its speed, over about a second. Remembered in localStorage; on by default if the system asks for less motion.
// All phases are accumulated (not t * speed), so changing speed never makes anything jump.
//
// Round 13: the wind clock for the clouds (src/clouds.js). Reduce motion eases it to 12 % speed; ?still stops it.

const TAU = Math.PI * 2;
/** the six town jellies' rhythms (index = position in JELLIES). pulse: period s, size (fraction of the bell radius);
 *  bob: two [amplitude m, period s, phase] terms */
export const RHYTHMS = [
  { pulse: [7.0, 0.034], bob: [[0.60, 13, 0.0], [0.25, 19, 1.1]] },  // 1 the Chitin Quarter
  { pulse: [8.5, 0.030], bob: [[0.50, 11, 2.2], [0.25, 21, 0.4]] },  // 2 the Assembly Bell
  { pulse: [9.5, 0.028], bob: [[0.70, 14, 4.0], [0.20, 23, 2.9]] },  // 3 the Temple of the Tide
  { pulse: [6.0, 0.038], bob: [[0.38, 9.5, 1.3], [0.20, 17, 5.0]] }, // 4 the Playground Bell (the liveliest)
  { pulse: [7.5, 0.032], bob: [[0.55, 12, 3.1], [0.25, 20, 0.8]] },  // 5 the Drift Bazaar
  { pulse: [8.0, 0.033], bob: [[0.60, 12.5, 5.3], [0.20, 18, 3.6]] }, // 6 the Hatchery Garden
];
// the four backdrop jellies only pulse (they keep their own slow drift and bob from round 2)
export const BACKDROP_PULSE = [[7.8, 0.04], [9.1, 0.04], [10.5, 0.035], [6.6, 0.045]];

const CONTRACT = 0.38;   // share of the cycle spent contracting
const LAG = 0.09;        // the tentacles answer the pulse this share of a cycle late
const REDUCED = { bob: 0, pulse: 0.25, speed: 0.6, cloud: 0.12 };
const EASE = 3.2;        // 1/s: ~1 s to settle after a Reduce-motion switch

/** 0 (relaxed) .. 1 (fully contracted) at cycle fraction f; smooth (zero slope) at 0, CONTRACT and 1 */
export function pulseShape(f) {
  f -= Math.floor(f);
  return f < CONTRACT ? 0.5 - 0.5 * Math.cos(Math.PI * f / CONTRACT) : 0.5 + 0.5 * Math.cos(Math.PI * (f - CONTRACT) / (1 - CONTRACT));
}

/** bob height, velocity and acceleration at time t for one rhythm (full size) */
export function bobAt(r, t) {
  let y = 0, v = 0, a = 0;
  for (const [A, T, ph] of r.bob) { const w = TAU / T, s = w * t + ph; y += A * Math.sin(s); v += A * w * Math.cos(s); a -= A * w * w * Math.sin(s); }
  return { y, v, a };
}

/** the largest vertical acceleration over a long stretch of time (sampled), and the bob's full range */
export function bobStats(r, seconds = 600, step = 0.05) {
  let amax = 0, lo = Infinity, hi = -Infinity;
  for (let t = 0; t < seconds; t += step) { const b = bobAt(r, t); amax = Math.max(amax, Math.abs(b.a)); lo = Math.min(lo, b.y); hi = Math.max(hi, b.y); }
  return { peakAccel: amax, range: hi - lo, bound: r.bob.reduce((s, [A, T]) => s + A * (TAU / T) ** 2, 0) };
}

/** Reduce-motion preference: stored, or the system's prefers-reduced-motion */
function initialReduce() {
  try { const s = localStorage.getItem('jellyReduceMotion'); if (s === '1' || s === '0') return s === '1'; } catch { /* private mode */ }
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * The clock for all of it. update(dt) once per frame, first thing (before walking), then read .jelly(i) / .backdrop(i).
 * Query flags (tools): ?still freezes everything at rest; ?reduce forces Reduce motion on.
 */
export function createMotion({ still = false, reduce = null } = {}) {
  const st = { reduce: reduce ?? initialReduce(), kBob: 1, kPulse: 1, kSpeed: 1, kCloud: 1, time: 0 };
  const target = () => st.reduce ? REDUCED : { bob: 1, pulse: 1, speed: 1, cloud: 1 };
  const cloud = { time: 0, dt: 0 }; // the wind's clock (seconds of full-speed wind) and its last step
  { const t0 = target(); st.kBob = t0.bob; st.kPulse = t0.pulse; st.kSpeed = t0.speed; st.kCloud = t0.cloud; }
  const jel = RHYTHMS.map((r) => ({ r, ph: 0, out: { bob: 0, bobVel: 0, pulse: 0, pulseLag: 0 } }));
  const back = BACKDROP_PULSE.map(([T, A], i) => ({ T, A, ph: i * 0.37, out: { pulse: 0, pulseLag: 0 } }));
  const listeners = [];
  return {
    get reduce() { return st.reduce; },
    set reduce(on) {
      st.reduce = !!on;
      try { localStorage.setItem('jellyReduceMotion', on ? '1' : '0'); } catch { /* ignore */ }
      for (const f of listeners) f(st.reduce);
    },
    onChange(f) { listeners.push(f); },
    get factors() { return { bob: st.kBob, pulse: st.kPulse, speed: st.kSpeed, cloud: st.kCloud }; },
    /** round 13: the clouds' wind clock { time, dt } */
    cloud,
    update(dt) {
      if (still) return;
      dt = Math.min(dt, 0.1);
      const tg = target(), e = 1 - Math.exp(-dt * EASE);
      st.kBob += (tg.bob - st.kBob) * e; st.kPulse += (tg.pulse - st.kPulse) * e; st.kSpeed += (tg.speed - st.kSpeed) * e; st.kCloud += (tg.cloud - st.kCloud) * e;
      cloud.dt = dt * st.kCloud; cloud.time += cloud.dt;
      st.time += dt; // the bob runs on its own clock (only its size changes with Reduce motion)
      for (const j of jel) {
        j.ph += dt * st.kSpeed / j.r.pulse[0];
        const b = bobAt(j.r, st.time);
        j.out.bob = b.y * st.kBob; j.out.bobVel = b.v * st.kBob;
        j.out.pulse = pulseShape(j.ph) * j.r.pulse[1] * st.kPulse;
        j.out.pulseLag = pulseShape(j.ph - LAG) * st.kPulse;
      }
      for (const j of back) { j.ph += dt * st.kSpeed / j.T; j.out.pulse = pulseShape(j.ph) * j.A * st.kPulse; j.out.pulseLag = pulseShape(j.ph - LAG) * st.kPulse; }
    },
    /** { bob (m), bobVel (m/s), pulse (fraction of the bell radius), pulseLag (0..1) } for town jelly i */
    jelly(i) { return jel[i % jel.length].out; },
    backdrop(i) { return back[i % back.length].out; },
  };
}
