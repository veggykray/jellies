// Cost breakdown: hide one part of the scene (or switch one feature off) at a time and see how much
// frame time it saves. Usage: node tools/profile.mjs [quality] [view]
import { chromium } from 'playwright-core';

const [q = 'high', view = 'front'] = process.argv.slice(2);
const base = process.env.URL || 'http://127.0.0.1:5210/';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
const ctx = await browser.newContext({ viewport: { width: 1536, height: 760 }, deviceScaleFactor: 2.5 });
const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('pageerror', e.message));
await page.goto(`${base}?shot&sync&q=${q}`);
await page.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 180000 });
if (view === 'bed') await page.evaluate(() => window.__app.walk(0.3, -2.4, -1.18, -0.2)); else await page.evaluate((v) => window.__app.view(v), view);
await page.waitForTimeout(1500);

const measure = () => page.evaluate(async () => {
  for (let i = 0; i < 10; i++) await new Promise(requestAnimationFrame);
  const t = []; let last = performance.now();
  for (let i = 0; i < 90; i++) { await new Promise(requestAnimationFrame); const n = performance.now(); t.push(n - last); last = n; }
  t.sort((a, b) => a - b); return t[45];
});
const base0 = await measure();
console.log(`${q} ${view}: ${base0.toFixed(2)} ms baseline`);

const tests = await page.evaluate(() => {
  const out = [];
  window.__app.scene.traverse((o) => { if (o.name && o.parent && (o.parent === window.__app.scene || o.parent.parent === window.__app.scene || o.parent.parent?.parent === window.__app.scene)) out.push(o.uuid + '|' + o.name); });
  return out;
});
const rows = [];
for (const t of tests) {
  const [id, name] = t.split('|');
  await page.evaluate((id) => { const o = window.__app.scene.getObjectByProperty('uuid', id); o.visible = false; }, id);
  const ms = await measure();
  await page.evaluate((id) => { const o = window.__app.scene.getObjectByProperty('uuid', id); o.visible = true; }, id);
  rows.push([name, base0 - ms]);
}
const feats = {
  'all point lights off': (on) => window.__app.scene.traverse((o) => { if (o.isPointLight) o.visible = on; }),
  'shadows off': (on) => { window.__app.scene.traverse((o) => { if (o.isDirectionalLight) o.castShadow = on; }); },
  'post: AO off': (on) => { window.__app.post.ao.enabled = on && window.__app.post._aoWas; },
};
for (const [name, src] of Object.entries(feats)) {
  await page.evaluate(`window.__app.post._aoWas = window.__app.post.ao.enabled; (${src})(false)`);
  const ms = await measure();
  await page.evaluate(`(${src})(true)`);
  rows.push(['* ' + name, base0 - ms]);
}
rows.sort((a, b) => b[1] - a[1]);
for (const [n, d] of rows) if (Math.abs(d) > 0.15) console.log(`${d.toFixed(2).padStart(6)} ms  ${n}`);
await browser.close();
