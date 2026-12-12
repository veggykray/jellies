// Contact sheet of every district building's door seen from outside (round 8). For every jellyfish, builds
// its town, then stands about 6.5 m in front of each door at eye height and takes a small picture; all the
// pictures are laid out on one sheet with the building names.
// Usage (with `npm run dev` running): node tools/doors.mjs <out.png> [jelly indices, e.g. 0,1,2]   env: Q (default high)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
const out = process.argv[2] || 'shots/round8/doors.png'; mkdirSync(dirname(out), { recursive: true });
const only = (process.argv[3] || '').split(',').filter(Boolean).map(Number);
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 480, height: 320 } });
const logs = []; page.on('pageerror', (e) => logs.push(e.stack)); page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
await page.goto(`http://127.0.0.1:5210/?shot&q=${process.env.Q || 'high'}`);
await page.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 180000 });
const settle = () => page.waitForFunction(() => window.__app.switching?.() !== true, null, { timeout: 90000 });
const n = await page.evaluate(() => window.__app.jellies.length);
const tiles = [];
for (let j = 0; j < n; j++) {
  if (only.length && !only.includes(j)) continue;
  await page.evaluate((j) => window.__app.gotoJelly(j), j); await settle();
  const ids = await page.evaluate((j) => window.__app.jellies[j].buildings.map((b) => [b.spec.id, b.spec.name]), j);
  for (const [id, name] of ids) {
    await page.evaluate((id) => {
      const A = window.__app, b = A.building(id), [cx, , cz] = b.center, [dx, , dz] = b.door;
      let vx = dx - cx, vz = dz - cz; const l = Math.hypot(vx, vz); vx /= l; vz /= l;
      const big = b.R0 > 8, D = big ? 13 : 6.5, h = big ? 2.4 : 1.7;
      A.cam(dx + vx * D + vz * 0.8, b.base + h, dz + vz * D - vx * 0.8, dx, b.base + (big ? 2.2 : 1.35), dz);
    }, id);
    await page.waitForTimeout(1300);
    tiles.push({ name: `${j + 1} · ${name}`, png: (await page.screenshot()).toString('base64') });
  }
}
// lay the tiles out on one sheet
const cols = 6, tw = 320, th = 213, rows = Math.ceil(tiles.length / cols);
const sheet = await browser.newPage({ viewport: { width: cols * tw, height: rows * (th + 22) } });
await sheet.setContent('<body style="margin:0;background:#111"><canvas id=c></canvas></body>');
const data = await sheet.evaluate(async ([tiles, cols, tw, th]) => {
  const c = document.getElementById('c'), rows = Math.ceil(tiles.length / cols); c.width = cols * tw; c.height = rows * (th + 22);
  const g = c.getContext('2d'); g.fillStyle = '#111'; g.fillRect(0, 0, c.width, c.height); g.font = '14px sans-serif'; g.fillStyle = '#eee';
  for (const [i, t] of tiles.entries()) {
    const img = new Image(); img.src = 'data:image/png;base64,' + t.png; await img.decode();
    const x = (i % cols) * tw, y = Math.floor(i / cols) * (th + 22);
    g.drawImage(img, x, y, tw, th); g.fillText(t.name, x + 6, y + th + 16);
  }
  return c.toDataURL('image/png').split(',')[1];
}, [tiles, cols, tw, th]);
const { writeFileSync } = await import('node:fs');
writeFileSync(out, Buffer.from(data, 'base64'));
console.log(`${tiles.length} doors -> ${out}`);
if (logs.length) console.log(logs.slice(0, 20).join('\n'));
await browser.close();
