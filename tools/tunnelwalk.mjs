// Walks through the tunnel with the keyboard (W + Shift) from jelly 1's jetty to jelly 2 and reports
// position, which jellyfish is active, and frame times along the way (to catch hitches at the swap).
// Usage (with `npm run dev` running): node tools/tunnelwalk.mjs [outDir]   env: Q (default medium)
import { chromium } from 'playwright-core';
import { mkdirSync } from 'node:fs';
const out = process.argv[2] || 'shots/round6/walk'; mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const logs = []; page.on('pageerror', (e) => logs.push(e.stack)); page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
await page.goto(`http://127.0.0.1:5210/?shot&fixedres&q=${process.env.Q || 'medium'}`);
await page.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 180000 });
// stand on jelly 1's jetty foot, facing along the tunnel
await page.evaluate(() => {
  const t = window.__app.tunnels[0], a = t.a, p = a.jettyStart, d = a.dir;
  window.__app.walk(p.x - d.x * 2, p.z - d.z * 2, Math.atan2(-d.x, -d.z), 0, p.y + 0.5);
  // frame-time recorder
  window.__ft = []; let last = performance.now();
  const loop = () => { const n = performance.now(); window.__ft.push(n - last); last = n; requestAnimationFrame(loop); }; requestAnimationFrame(loop);
});
await page.keyboard.down('Shift'); await page.keyboard.down('w');
const rows = [];
for (let i = 0; i < 22; i++) {
  await page.waitForTimeout(1000);
  // steer: keep facing along the tunnel route (the walker only goes straight)
  const r = await page.evaluate(() => {
    const A = window.__app, t = A.tunnels[0], cam = A.camera.position, q = t.param(cam);
    // follow the route; once off the far end, keep walking straight in (no more steering)
    let yaw = null;
    if (q.s < 0.99) { const target = t.routeAt(q.s + 0.06); yaw = Math.atan2(-(target.x - cam.x), -(target.z - cam.z)); A.setYaw(yaw); }
    const ft = window.__ft.splice(0); const worst = Math.max(...ft);
    return { s: +q.s.toFixed(3), d: +q.d.toFixed(2), y: +cam.y.toFixed(2), jelly: A.activeJelly(), doors: t.doors.map((d) => +d.open.toFixed(2)), worstMs: Math.round(worst), avgMs: +(ft.reduce((a, b) => a + b, 0) / ft.length).toFixed(1), yaw };
  });
  rows.push(r); console.log(JSON.stringify(r));
  if (i === 3 || i === 9 || i === 16) await page.screenshot({ path: `${out}/walk-${i}.png` });
}
await page.keyboard.up('w'); await page.keyboard.up('Shift');
console.log(logs.join('\n'));
await browser.close();
