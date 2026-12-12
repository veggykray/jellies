// Part E measurements: per jelly piece (bell/body/tentacles, town, stand-in), each tunnel, interiors.
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
await page.goto('http://127.0.0.1:5210/?shot&q=medium');
await page.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 180000 });
const r = await page.evaluate(() => {
  const tri = (o) => { const g = o.geometry; let t = (g.index ? g.index.count : g.attributes.position.count) / 3; if (o.isInstancedMesh) t *= o.count; if (o.isBatchedMesh) t = 0; return t; };
  const sum = (root, vis = true) => { let calls = 0, t = 0; root.traverse((o) => { if (!o.isMesh) return; let v = true; for (let p = o; p; p = p.parent) if (!p.visible) v = false; if (vis && !v) return; calls++; t += tri(o); }); return { calls, tris: Math.round(t) }; };
  const out = [];
  for (const J of window.__app.jellies) {
    out.push({ jelly: J.cfg.id, jellyfish: sum(J.jelly.group, false), standIn: sum(J.standIn, false) });
  }
  for (const T of window.__app.tunnels) {
    const near = sum(T.group, false), parts = {};
    T.group.traverse((o) => { if (o.isMesh) parts[o.name || o.material.name] = Math.round(tri(o)); });
    out.push({ tunnel: T.cfg.id, length: Math.round(T.length), tube: Math.round(T.tubeLength), ...near, parts });
  }
  return out;
});
for (const x of r) console.log(JSON.stringify(x));
await browser.close();
