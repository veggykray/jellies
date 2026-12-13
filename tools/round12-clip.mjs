// Round 12: a short clip of the breathing, bobbing hub (time stepped by the tool, see round 11), saved as numbered
// frames in <outDir>/hub-clip/, then stitched into a GIF and a contact sheet by tools/round11-sheets.py.
// Usage (with `npm run dev` running):  node tools/round12-clip.mjs [outDir]   env: Q (default high)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const out = (process.argv[2] || 'shots/round12') + '/hub-clip'; mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(`http://127.0.0.1:5210/?shot&q=${process.env.Q || 'high'}`);
await page.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 180000 });
await page.evaluate(() => { window.__app.motion.reduce = false; window.__app.hold(0); const h = window.__app.jellies[1].group.position; window.__app.cam(h.x + 120, h.y + 60, h.z - 150, h.x, h.y - 10, h.z); });
await page.waitForTimeout(3000);
const step = (dt) => page.evaluate((dt) => new Promise((r) => { window.__app.hold(dt); requestAnimationFrame(() => { window.__app.hold(0); requestAnimationFrame(() => r()); }); }), dt);
for (let i = 0; i < 48; i++) { await step(0.35); await page.waitForTimeout(200); await page.screenshot({ path: `${out}/${String(i).padStart(3, '0')}.png` }); }
await page.evaluate(() => window.__app.hold(null));
await browser.close();
console.log('48 frames, 0.35 s apart (16.8 s of the hub)');
