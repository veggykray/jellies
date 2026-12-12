import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'msedge', headless: true, args: ['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist'] });
const p = await b.newPage(); const logs=[];
p.on('pageerror', e => logs.push('ERR '+e.stack)); p.on('console', m => { if (m.type()==='error'||m.type()==='warning') logs.push(m.type()+' '+m.text()); });
await p.goto('http://127.0.0.1:5210/?shot&q=low'+(process.argv[2]||''));
try { await p.waitForFunction(() => window.__app && window.__app.ready(), null, { timeout: 60000 }); console.log('OK'); } catch { console.log('TIMEOUT', await p.evaluate(()=>document.getElementById('loading-text')?.textContent)); }
console.log(logs.slice(0,10).join('\n')); await b.close();
