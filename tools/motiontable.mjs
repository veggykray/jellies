// Round 11: the movement numbers, straight from src/motion.js (no browser needed).
// For every jelly: bob height and pulse size through one full pulse cycle, the bob's range and its peak vertical
// acceleration; for every tunnel, the same at its middle (the blend of its two ends' bobs, plus the round-7 sway).
// Usage: node tools/motiontable.mjs > shots/round11/motion-table.txt
import { RHYTHMS, pulseShape, bobAt, bobStats } from '../src/motion.js';

const NAMES = ['Chitin Quarter', 'Assembly Bell', 'Temple of the Tide', 'Playground Bell', 'Drift Bazaar', 'Hatchery Garden'];
const TUNNELS = [[0, 1], [1, 2], [0, 3], [2, 4], [3, 5], [4, 5]];
// the round-7 tunnel sway (unchanged): vertical bob 0.85-1.05 m at 0.31 rad/s (src/tunnel.js W_BOB, swayY per tunnel)
const SWAY_Y = [0.85, 0.85, 0.85, 0.85, 1.05, 0.85], W_BOB = 0.31;
const BELL_R = 47.5;
const END_MID = 0.5; // src/tunnel.js: the share of the ends' bob taken out at mid-span

console.log('Round 11 movement numbers (from src/motion.js)\n');
console.log('Bob: two slow sines per jelly. Pulse: contract over 38 % of the cycle, relax over the rest.');
console.log('Acceleration a walker feels = the bob\'s second derivative (target: 0.2 m/s^2 or less).\n');
console.log('| # | Jelly | pulse period | pulse size (wall draw-in) | bob terms (amplitude @ period) | bob range | peak accel (sampled) | bound (sum A*w^2) | bob frequency |');
console.log('|---|---|---|---|---|---|---|---|---|');
RHYTHMS.forEach((r, i) => {
  const s = bobStats(r);
  const terms = r.bob.map(([A, T]) => `${A.toFixed(2)} m @ ${T} s`).join(' + ');
  console.log(`| ${i + 1} | ${NAMES[i]} | ${r.pulse[0]} s | ${(r.pulse[1] * 100).toFixed(1)} % = ${(r.pulse[1] * BELL_R).toFixed(2)} m | ${terms} | ${s.range.toFixed(2)} m | **${s.peakAccel.toFixed(3)} m/s^2** | ${s.bound.toFixed(3)} | ${(1 / Math.min(...r.bob.map((b) => b[1]))).toFixed(3)} Hz |`);
});
console.log('\nTunnels: the bob of each end blended along the span (half of it taken out at mid-span), plus the round-7 sway');
console.log('(unchanged, zero at the doors). Worst point along the whole span, over 10 minutes:\n');
console.log('| Tunnel | joins | bob blend at mid-span | round-7 sway alone (mid-span) | worst total anywhere on the span | where (u) |');
console.log('|---|---|---|---|---|---|');
TUNNELS.forEach(([a, b], k) => {
  const sw = SWAY_Y[k] * W_BOB * W_BOB; let mid = 0, worst = 0, at = 0;
  for (let u = 0; u <= 1.0001; u += 0.05) {
    const s = u * u * (3 - 2 * u), env = Math.sin(Math.PI * u), att = 1 - END_MID * env;
    for (let t = 0; t < 600; t += 0.1) {
      const blend = ((1 - s) * bobAt(RHYTHMS[a], t).a + s * bobAt(RHYTHMS[b], t).a) * att;
      const tot = Math.abs(blend - sw * env * Math.sin(W_BOB * t)); // worst case: the sway's phase lined up against it
      const tot2 = Math.abs(blend + sw * env * Math.sin(W_BOB * t));
      if (Math.max(tot, tot2) > worst) { worst = Math.max(tot, tot2); at = u; }
      if (Math.abs(u - 0.5) < 0.01) mid = Math.max(mid, Math.abs(blend));
    }
  }
  console.log(`| ${k + 1} | ${a + 1} <-> ${b + 1} | ${mid.toFixed(3)} m/s^2 | ${sw.toFixed(3)} m/s^2 | **${worst.toFixed(3)} m/s^2** | ${at.toFixed(2)} |`);
});
console.log('\nOne full pulse cycle per jelly (bob height in metres from rest / pulse = wall draw-in in metres), 10 steps:\n');
RHYTHMS.forEach((r, i) => {
  const T = r.pulse[0], row = [];
  for (let k = 0; k <= 10; k++) { const t = (k / 10) * T; row.push(`${bobAt(r, t).y >= 0 ? '+' : ''}${bobAt(r, t).y.toFixed(2)}/${(pulseShape(t / T) * r.pulse[1] * BELL_R).toFixed(2)}`); }
  console.log(`J${i + 1} (${T} s): ` + row.join('  '));
});
console.log('\nPulse shape (0 relaxed .. 1 contracted) over one cycle: ' + Array.from({ length: 21 }, (_, k) => pulseShape(k / 20).toFixed(2)).join(' '));
