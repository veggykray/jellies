// Network check (round 8; round 12: the hub): are all the jellies joined up?
//  1. reads the jellies and tunnels from the running page, checks the tunnel graph is connected, that every jelly
//     can reach every other (the shortest route for each pair is listed), that no bell has more doors than its
//     membrane can cut (MAX_HOLES in src/jellyfish.js, 5), and the round-12 shape: the Assembly Bell (jelly 2) has
//     five doors, every other jelly three
//  2. walks every tunnel both ways with tools/tunnelwalk.mjs (so you can walk from jelly 1 to every jelly
//     and back), unless --graph-only is given
// Usage (with `npm run dev` running):  node tools/networkcheck.mjs <outDir> [--graph-only]
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const out = process.argv[2] || 'shots/round8'; mkdirSync(out, { recursive: true });
const graphOnly = process.argv.includes('--graph-only');
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
await page.goto('http://127.0.0.1:5210/?shot&q=low');
await page.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 180000 });
const G = await page.evaluate(() => ({
  jellies: window.__app.jellies.map((j) => ({ name: j.cfg.name, doors: j.holesUsed ?? 0, holes: j.jelly.bellOut.material.userData.holes.value.filter((h) => h.w > 0).length, slots: j.jelly.bellOut.material.userData.holes.value.length })),
  tunnels: window.__app.tunnels.map((t) => ({ name: t.cfg.name, from: t.cfg.from[0], to: t.cfg.to[0], length: Math.round(t.length) })),
}));
await browser.close();
const lines = [];
const say = (s) => { console.log(s); lines.push(s); };
const n = G.jellies.length, adj = Array.from({ length: n }, () => []), doors = Array(n).fill(0);
for (const t of G.tunnels) { adj[t.from].push(t.to); adj[t.to].push(t.from); doors[t.from]++; doors[t.to]++; }
const bfs = (s0) => { const seen = new Set([s0]), q = [s0], prev = { [s0]: -1 }; while (q.length) { const i = q.shift(); for (const k of adj[i]) if (!seen.has(k)) { seen.add(k); prev[k] = i; q.push(k); } } return { seen, prev }; };
const { seen } = bfs(0);
const route = (a, k) => { const { prev } = bfs(a); if (prev[k] === undefined) return null; const r = []; for (let i = k; i !== -1 && i !== undefined; i = prev[i]) r.unshift(i + 1); return r; };
say(`${n} jellies, ${G.tunnels.length} tunnels`);
for (const t of G.tunnels) say(`  ${t.name}: jelly ${t.from + 1} <-> jelly ${t.to + 1}, ${t.length} m door to door`);
let ok = true;
const MAX = G.jellies[0]?.slots ?? 2;
for (let i = 0; i < n; i++) {
  const J = G.jellies[i], want = i === 1 ? 5 : 3, good = doors[i] <= MAX && doors[i] === want && J.holes === doors[i] && J.doors === doors[i]; ok &&= good;
  say(`  jelly ${i + 1} ${J.name}: ${doors[i]} door(s), ${J.holes} hole(s) cut in the bell (room for ${J.slots}), want ${want}: ${good ? 'OK' : 'WRONG'}${seen.has(i) ? '' : ', NOT CONNECTED'}`);
}
const connected = seen.size === n; ok &&= connected;
let pairs = 0, longest = 0;
for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) { const r = route(a, b); if (!r) { ok = false; say(`  NO ROUTE jelly ${a + 1} to jelly ${b + 1}`); continue; } pairs++; longest = Math.max(longest, r.length - 1); say(`  route jelly ${a + 1} to jelly ${b + 1}: ${r.join(' -> ')} (${r.length - 1} tunnel${r.length > 2 ? 's' : ''})`); }
say(`graph connected: ${connected ? 'yes' : 'NO'}; ${pairs} of ${n * (n - 1) / 2} pairs joined, at most ${longest} tunnels apart; no bell over ${MAX} doors: ${doors.every((d) => d <= MAX) ? 'yes' : 'NO'}`);
if (!graphOnly) {
  for (const [i, t] of G.tunnels.entries()) for (const back of [false, true]) {
    const args = ['tools/tunnelwalk.mjs', `${out}/walk`, String(i + 1), ...(back ? ['back'] : [])];
    const res = execFileSync('node', args, { encoding: 'utf8', maxBuffer: 1 << 24 });
    const m = res.match(/walk time .*?ended in jelly (\d+).*?worst frame (\d+) ms/), e = res.match(/largest eye-height step ([\d.]+) m in one frame \(fastest ([\d.]+) m\/s\)/);
    const want = (back ? t.from : t.to) + 1, got = m ? +m[1] : -1;
    ok &&= got === want;
    say(`  walk ${t.name} ${back ? 'back' : 'there'}: ended in jelly ${got} (want ${want}) ${got === want ? 'OK' : 'FAIL'}${m ? `, worst frame ${m[2]} ms` : ''}${e ? `, largest eye step ${e[1]} m (${e[2]} m/s)` : ''}`);
  }
}
say(ok ? 'NETWORK OK' : 'NETWORK PROBLEM');
writeFileSync(`${out}/networkcheck.txt`, lines.join('\n') + '\n');
