// Network check (round 8): are all the jellies joined up?
//  1. reads the jellies and tunnels from the running page, checks the tunnel graph is connected and that no
//     jelly has more than two doors (a bell can only hold two, see membraneMaterial's uHoles)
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
  jellies: window.__app.jellies.map((j) => ({ name: j.cfg.name, doors: j.jelly.holesUsed ?? j.holesUsed ?? 0 })),
  tunnels: window.__app.tunnels.map((t) => ({ name: t.cfg.name, from: t.cfg.from[0], to: t.cfg.to[0], length: Math.round(t.length) })),
}));
await browser.close();
const lines = [];
const say = (s) => { console.log(s); lines.push(s); };
const n = G.jellies.length, adj = Array.from({ length: n }, () => []), doors = Array(n).fill(0);
for (const t of G.tunnels) { adj[t.from].push(t.to); adj[t.to].push(t.from); doors[t.from]++; doors[t.to]++; }
const seen = new Set([0]), q = [0], prev = { 0: -1 };
while (q.length) { const i = q.shift(); for (const k of adj[i]) if (!seen.has(k)) { seen.add(k); prev[k] = i; q.push(k); } }
const route = (k) => { const r = []; for (let i = k; i !== -1 && i !== undefined; i = prev[i]) r.unshift(i + 1); return r.join(' -> '); };
say(`${n} jellies, ${G.tunnels.length} tunnels`);
for (const t of G.tunnels) say(`  ${t.name}: jelly ${t.from + 1} <-> jelly ${t.to + 1}, ${t.length} m door to door`);
let ok = true;
for (let i = 0; i < n; i++) { const good = doors[i] <= 2; ok &&= good; say(`  jelly ${i + 1} ${G.jellies[i].name}: ${doors[i]} door(s) ${good ? 'OK' : 'TOO MANY'}${seen.has(i) ? '' : ', NOT CONNECTED'}`); }
const connected = seen.size === n; ok &&= connected;
for (let i = 1; i < n; i++) if (seen.has(i)) say(`  route jelly 1 to jelly ${i + 1}: ${route(i)}`);
say(`graph connected: ${connected ? 'yes' : 'NO'}; no jelly over two doors: ${doors.every((d) => d <= 2) ? 'yes' : 'NO'}`);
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
