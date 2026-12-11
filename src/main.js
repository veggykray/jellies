// Jellyfish Chitin House: wires the scene together.
import * as THREE from 'three';
import { createRenderer, Post } from './renderer.js';
import { buildSky, makeEnvironment } from './sky.js';
import { buildClouds } from './clouds.js';
import { buildBackdropJellies } from './jellyfish.js';
import { buildJelly } from './jelly.js';
import { JELLIES, TUNNELS } from './jellies.js';
import { buildTunnel } from './tunnel.js';
import { NavWorld } from './nav.js';
import { shared as chitinShared } from './materials/chitin.js';
import { Controls, VIEWS } from './controls.js';
import { LEVELS, initialQuality, applyQuality, AdaptiveResolution } from './quality.js';
import { SUN_DIR } from './util.js';
import { applyShadowPolicy } from './optimize.js';

const Q = new URLSearchParams(location.search), SHOT = Q.has('shot');
const status = (s) => { const l = document.getElementById('loading-text'); if (l) l.textContent = s; };
const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

async function start() {
  const renderer = createRenderer(document.getElementById('app'), { shot: SHOT });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 9000);

  status('Painting the golden-hour sky…'); await frame();
  if (!Q.has('noenv')) scene.environment = makeEnvironment(renderer);
  scene.environmentIntensity = 0.5;
  scene.fog = new THREE.FogExp2(new THREE.Color(0.95, 0.66, 0.52), 0.0008);

  // low warm sun + soft sky/cloud bounce
  const sun = new THREE.DirectionalLight(new THREE.Color(1.0, 0.68, 0.4), 4.6);
  // the shadow map covers one town: it follows the jellyfish you're in
  const aimSun = (c) => { sun.target.position.set(c.x + 3, c.y, c.z - 1); sun.position.copy(SUN_DIR).multiplyScalar(90).add(sun.target.position); };
  aimSun(new THREE.Vector3());
  sun.castShadow = !Q.has('noshadow');
  Object.assign(sun.shadow.camera, { near: 10, far: 220, left: -47, right: 47, top: 47, bottom: -47 }); // the whole town
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(new THREE.Color(0.5, 0.52, 0.85), new THREE.Color(0.8, 0.5, 0.38), 0.32);
  scene.add(hemi);

  const sky = buildSky(renderer); scene.add(sky.mesh);
  status('Rolling out the sea of clouds…'); await frame();
  const clouds = buildClouds({ renderer }); scene.add(clouds.group);
  // far-away jellyfish (stand-ins) drifting in the distance
  const backdrop = buildBackdropJellies({ distant: 5 }); scene.add(backdrop.group);
  // the scene is a list of jellies (src/jellies.js); each is one buildJelly() unit
  // Jelly 1 builds its whole town now; the others start as stand-ins and build their towns the first
  // time you go there. They all borrow jelly 1's two real interior lights.
  const jellies = [];
  const exitsOf = (i) => TUNNELS.flatMap((t) => [t.from, t.to].filter(([j]) => j === i).map(([, th]) => th));
  const startAt = Math.max(0, Math.min(JELLIES.length - 1, (+Q.get('jelly') || 1) - 1));
  for (const [i, cfg] of JELLIES.entries()) {
    const J0 = jellies[0];
    const j = await buildJelly(cfg, {
      status, frame, exits: exitsOf(i), lazy: i !== startAt,
      lights: J0 ? J0.heroInterior.lights : null, lightsHome: J0 ? J0.interiors.home : null, origin: J0 ? J0.group.position : null,
    });
    scene.add(j.group); jellies.push(j);
  }
  const J1 = jellies[0];
  status('Growing the tunnel…'); await frame();
  const tunnels = TUNNELS.map((t) => {
    const a = jellies[t.from[0]], b = jellies[t.to[0]];
    const tn = buildTunnel({ jelly: a, th: t.from[1] }, { jelly: b, th: t.to[1] }, { seed: t.seed, colorA: a.cfg.theme.bellColor, colorB: b.cfg.theme.bellColor });
    tn.from = a; tn.to = b; scene.add(tn.group);
    return tn;
  });
  // only the big shapes tagged caster() cast shadows; the shadow map is drawn once (see renderer.js)
  applyShadowPolicy(scene);

  // walking: every jelly adds its walkable surfaces (platform, bridge, ramp, floor, plinths, stairs,
  // upper floors) and its blockers (walls with door gaps, furniture, lamps) to one world
  const nav = new NavWorld();
  for (const j of jellies) j.registerNav(nav);
  for (const t of tunnels) { for (const f of t.surfaces) nav.addSurface(f); nav.addBlocker(t.blocked); }

  /* ---------------- which jellyfish are you in? (its town is the detailed one) */
  let active = jellies[startAt];
  const toast = document.createElement('div'); toast.id = 'toast'; toast.className = 'panel';
  Object.assign(toast.style, { position: 'fixed', left: '50%', top: '18px', transform: 'translateX(-50%)', padding: '8px 14px', display: 'none', zIndex: 5 });
  document.body.appendChild(toast);
  const say = (msg) => { toast.textContent = msg; toast.style.display = msg && !SHOT ? 'block' : 'none'; };
  aimSun(active.group.position);
  const inBell = (j, p) => { const c = j.group.position; return Math.hypot(p.x - c.x, p.z - c.z) < 46.5 && p.y > c.y - 14 && p.y < c.y + 50; };
  let switching = 0; // > 0 while a town is being built / swapped in
  const setActiveJelly = async (j) => {
    if (j === active) return;
    switching++;
    try { await swapTo(j); } finally { switching--; }
  };
  const swapTo = async (j) => {
    const old = active; active = j;
    if (!j.townReady) say(`Building ${j.cfg.name}…`);
    await j.setActive(true, frame);   // built over a few frames the first time
    say('');
    if (active !== j) { await j.setActive(false); return; } // you turned back while it was building
    await old.setActive(false);
    aimSun(j.group.position);
    renderer.shadowMap.needsUpdate = true;
  };
  /** jump straight to a jellyfish (keys 1 / 2, the buttons, tools): waits until its town is ready */
  const gotoJelly = async (i, how = 'walk') => {
    const j = jellies[i]; if (!j) return;
    await setActiveJelly(j);
    const c = j.group.position, sp = j.cfg.spawn;
    if (how === 'walk') {
      if (sp) { const x = c.x + Math.sin(sp.th) * sp.d, z = c.z + Math.cos(sp.th) * sp.d; walkTo(x, z, sp.th); }
      else walkTo(c.x + 2.6, c.z + 12.5, Math.atan2(2.6, 15.5));
    }
  };
  const pickJelly = (p) => {
    for (const j of jellies) if (inBell(j, p)) return j;
    // in a tunnel: you belong to the nearer end (the swap happens at the midpoint)
    for (const t of tunnels) { const q = t.param(p); if (q.d < 4 && q.s > 0 && q.s < 1 && Math.abs(p.y - q.y) < 6) return q.s < 0.5 ? t.from : t.to; }
    // looking from outside: whichever jellyfish you're clearly closer to (keeps the current one when in between)
    const d = jellies.map((j) => Math.hypot(p.x - j.group.position.x, p.z - j.group.position.z));
    const k = d.indexOf(Math.min(...d)), cur = jellies.indexOf(active);
    if (k !== cur && d[k] < 110 && d[k] < d[cur] - 25) return jellies[k];
    return null;
  };

  const walkTo = (x, z, yaw, pitch = 0.02, y = Infinity) => { controls.setMode('walk'); controls.pos.set(x, 0, z); controls.footY = nav.groundAt(x, z, y); controls.yaw = yaw; controls.pitch = pitch; controls.eyeY = controls.footY + 1.62; };

  // views of the Assembly Bell and the tunnel, worked out from where they are
  { const J2 = jellies[1], T = tunnels[0];
    if (J2 && T) {
      const c = J2.group.position, mid = T.a.door.clone().lerp(T.b.door, 0.5), dir = T.b.door.clone().sub(T.a.door).setY(0).normalize(), side = new THREE.Vector3(-dir.z, 0, dir.x);
      const up = (v, y) => v.clone().setY(v.y + y).toArray();
      const doorDir = (th) => new THREE.Vector3(Math.sin(th), 0, Math.cos(th));
      const sp = J2.cfg.spawn, hall = doorDir(sp.th);
      Object.assign(VIEWS, {
        jellies: { label: 'Both jellies', pos: up(mid.clone().addScaledVector(side, 150), 25), target: up(mid, -5) },
        tunnel: { label: 'Tunnel', pos: up(mid.clone().addScaledVector(side, 16).addScaledVector(dir, -14), 4), target: up(mid, 0) },
        inTunnel: { label: 'In the tunnel', pos: up(T.at(0.22).p, 1.7), target: up(T.at(0.6).p, 1.2) },
        plaza: { label: 'Plaza', pos: up(c.clone().addScaledVector(hall, 27).addScaledVector(doorDir(sp.th + Math.PI / 2), 6), -5.5), target: up(c, -4) },
        assemblyHall: { label: 'Assembly hall', pos: up(c.clone().addScaledVector(hall, 11), -6.8), target: up(c.clone().addScaledVector(hall, -6), -7.6) },
        assembly: { label: 'Assembly Bell', pos: up(c.clone().addScaledVector(hall, 75).addScaledVector(doorDir(sp.th + Math.PI / 2), 40), 22), target: up(c, -4) },
      });
    }
  }

  const post = new Post(renderer, scene, camera);
  const controls = new Controls(camera, renderer.domElement, nav);
  let quality = initialQuality(Q);
  const jellyfish = { setTentacleFraction: (f) => { backdrop.setTentacleFraction(f); for (const j of jellies) j.setTentacleFraction(f); } };
  const qctx = { renderer, post, sun, jellyfish, clouds };
  const adaptive = new AdaptiveResolution(renderer, post);
  adaptive.enabled = !SHOT && !Q.has('fixedres');
  const setQuality = (k) => { quality = k; adaptive.setLevel(applyQuality(k, qctx)); };
  setQuality(quality);
  controls.setView(Q.get('view') || 'front', true);

  /* ---------------- UI */
  const ui = document.getElementById('ui');
  const views = document.getElementById('views');
  for (const [k, v] of Object.entries(VIEWS)) {
    const b = document.createElement('button'); b.textContent = v.label; b.onclick = () => controls.setView(k); views.appendChild(b);
  }
  // jump between jellyfish: buttons, and keys 1 / 2
  { const box = document.createElement('div'); box.className = 'panel';
    box.innerHTML = '<h2>Jellyfish</h2><div class="row" id="jellyRow"></div>';
    views.parentElement.after(box);
    const row = box.querySelector('#jellyRow');
    jellies.forEach((j, i) => { const b = document.createElement('button'); b.textContent = `${i + 1} · ${j.cfg.name}`; b.onclick = () => gotoJelly(i); row.appendChild(b); });
    addEventListener('keydown', (e) => { if (e.repeat || e.target instanceof HTMLInputElement) return; const n = +e.key; if (n >= 1 && n <= jellies.length) gotoJelly(n - 1); });
  }
  const qbox = document.getElementById('quality');
  const qButtons = {};
  for (const [k, L] of Object.entries(LEVELS)) {
    const b = document.createElement('button'); b.textContent = L.label; b.onclick = () => { setQuality(k); refresh(); };
    qbox.appendChild(b); qButtons[k] = b;
  }
  const modeBtn = document.getElementById('mode');
  modeBtn.onclick = () => controls.toggle();
  const hint = document.getElementById('hint');
  function refresh() {
    for (const [k, b] of Object.entries(qButtons)) b.classList.toggle('on', k === quality);
    const walk = controls.mode === 'walk';
    modeBtn.textContent = walk ? 'Orbit view (F)' : 'Walk in (F)';
    hint.innerHTML = walk
      ? '<b>Walking</b> · W A S D to move · Shift to run · click to look with the mouse (Esc frees it) · or drag to look · F for orbit view · 1 / 2 to jump between jellyfish · P for stats'
      : '<b>Orbit</b> · drag to orbit · scroll to zoom · right-drag to pan · F to walk in · 1 / 2 to jump between jellyfish · P for stats';
    document.body.classList.toggle('walking', walk);
  }
  controls.onChange = refresh;
  refresh();
  if (SHOT) ui.style.display = 'none';

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight); post.setSize(innerWidth, innerHeight);
  });

  /* ---------------- stats overlay (P): fps, frame ms, draw calls, triangles, textures, programs */
  renderer.info.autoReset = false; // count every pass of the frame (scene + post-processing)
  const statsEl = document.getElementById('stats');
  let statsOn = Q.has('stats'), fAcc = 0, fN = 0, fWorst = 0;
  const gl = renderer.getContext(), dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const gpuName = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  const countLights = () => { let n = 0; scene.traverseVisible((o) => { if (o.isLight && !o.isAmbientLight && !o.isHemisphereLight) n++; }); return n; };
  const showStats = (on) => { statsOn = on; statsEl.style.display = on ? 'block' : 'none'; };
  showStats(statsOn);
  // laptops with two GPUs often run the browser on the slow built-in one: say so, once
  if (/intel/i.test(gpuName) && !/arc/i.test(gpuName) && !SHOT) {
    const tip = document.getElementById('gputip');
    tip.innerHTML = 'Running on Intel built-in graphics. For a smoother view, set your browser to use the NVIDIA GPU: Windows Settings › Display › Graphics. <button>OK</button>';
    tip.style.display = 'block'; tip.querySelector('button').onclick = () => { tip.style.display = 'none'; };
  }
  addEventListener('keydown', (e) => { if (e.code === 'KeyP' && !e.repeat) showStats(!statsOn); });
  function statsFrame(dt) {
    fAcc += dt; fN++; fWorst = Math.max(fWorst, dt);
    if (!statsOn || fAcc < 0.5) return;
    const i = renderer.info, ms = (fAcc / fN) * 1000;
    statsEl.innerHTML = `<b>${(1000 / ms).toFixed(0)} fps</b> · ${ms.toFixed(1)} ms (worst ${(fWorst * 1000).toFixed(0)})<br>`
      + `draw calls ${i.render.calls} · triangles ${(i.render.triangles / 1000).toFixed(0)}k<br>`
      + `textures ${i.memory.textures} · geometries ${i.memory.geometries} · programs ${i.programs.length}<br>`
      + `lights ${countLights()} · ${quality} · ${renderer.domElement.width}×${renderer.domElement.height}${adaptive.scale < 1 ? ` (auto ${Math.round(adaptive.scale * 100)}%)` : ''}<br><span style="opacity:.6">${gpuName.replace(/^ANGLE \(|\)$/g, '').slice(0, 60)}</span>`;
    fAcc = 0; fN = 0; fWorst = 0;
  }

  /* ---------------- loop */
  const clock = new THREE.Clock();
  let t = Q.has('t') ? +Q.get('t') : 0;
  let wasInside = null;
  function tick(dt) {
    t += dt;
    controls.update(dt);
    // which jellyfish are you in? (swap towns when it changes; inside a tunnel, at the midpoint)
    const want = pickJelly(camera.position);
    if (want && want !== active) setActiveJelly(want);
    for (const tn of tunnels) tn.update(t, dt, camera.position);
    // each jelly: doors, near/far detail, which interior is showing
    let inside = false;
    for (const j of jellies) {
      const r = j.update(t, dt, camera, controls.mode === 'walk');
      if (r.shadowsDirty) renderer.shadowMap.needsUpdate = true; // a door moved or a building changed detail
      inside ||= r.inside;
    }
    // indoors: skip the far jellyfish's tentacles and towns
    if (inside !== wasInside) { wasInside = inside; backdrop.setIndoors(inside); }
    sky.update(t, camera); clouds.update(t, camera); backdrop.update(t);
    chitinShared.time.value = t;
    renderer.info.reset();
    post.render(dt);
    // ?sync (benchmarks): wait for the GPU to finish the frame so frame times are honest
    if (SYNC) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, syncPx);
  }
  const SYNC = Q.has('sync'), syncPx = new Uint8Array(4);
  renderer.setAnimationLoop(() => { const dt = clock.getDelta(); tick(Math.min(dt, 0.1)); statsFrame(dt); adaptive.update(dt); });
  document.getElementById('loading')?.classList.add('done');

  window.__app = {
    ready: () => true,
    view: (k) => controls.setView(k, true),
    cam: (x, y, z, tx, ty, tz) => { controls.setMode('orbit'); camera.position.set(x, y, z); controls.orbit.target.set(tx, ty, tz); controls.orbit.update(); },
    walk: (x, z, yaw, pitch = 0, y = Infinity) => { controls.setMode('walk'); controls.pos.set(x, 0, z); controls.footY = nav.groundAt(x, z, y); controls.yaw = yaw; controls.pitch = pitch; controls.eyeY = controls.footY + 1.62; },
    quality: (k) => { setQuality(k); refresh(); },
    info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, programs: renderer.info.programs.length, textures: renderer.info.memory.textures, lights: countLights() }),
    gpu: () => gpuName,
    // jelly-space helpers for tools: a building's spots, interior build stats
    // world-space helpers for tools: a building's spots (any jellyfish), interior build stats
    building: (id) => {
      for (const j of jellies) {
        const b = j.buildings.find((x) => x.spec.id === id); if (!b) continue;
        const o = j.group.position, w = (v) => v.clone().add(o).toArray();
        return { jelly: jellies.indexOf(j), center: w(b.center), base: b.base + o.y, yaw: b.yaw, door: w(b.doorPoint), foot: w(b.stepFoot), H1: b.tower?.H1 ?? 0, type: b.spec.type, R0: b.R0 };
      }
      return null;
    },
    interiorStats: () => jellies.flatMap((j) => j.interiors.slots.filter((s) => s.interior).map((s) => ({ id: s.id, ms: Math.round(s.buildMs || 0), ...(s.interior.stats || {}) }))),
    activeInterior: () => active.interiors.active?.id ?? null,
    activeJelly: () => jellies.indexOf(active),
    switching: () => switching > 0,
    setYaw: (y) => { controls.yaw = y; },
    gotoJelly: (i, how) => gotoJelly(i, how),
    ensureTown: async (i) => { const j = jellies[i]; if (!j.townReady) { await setActiveJelly(j); } return true; },
    tunnels,
    jellies, nav, scene, camera, house: J1.house, interior: J1.heroInterior, platform: J1.platform, post, renderer,
  };
}

start().catch((e) => {
  console.error(e);
  status('Something went wrong: ' + e.message);
});
