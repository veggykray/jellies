import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 800, height: 450 } });
await p.goto('http://127.0.0.1:5210/?shot&fixedres&q=medium&jelly=3');
await p.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 120000 });
await p.evaluate(async () => { const A = window.__app; A.view('templePlaza'); for (let i = 0; i < 60; i++) await new Promise(requestAnimationFrame); });
console.log(await p.evaluate(() => window.__app.renderer.info.programs.filter((x) => /nacreShared|basinWater/.test(x.name)).map((x) => x.name + '\n' + x.cacheKey).join('\n\n')));
await b.close();
