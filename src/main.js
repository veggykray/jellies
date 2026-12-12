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
import { BELL_PROFILE } from './jellyfish.js';
import { applyShadowPolicy } from './optimize.js';

const Q = new URLSearchParams(location.search), SHOT = Q.has('shot');
const status = (s) => { const l = document.getElementById('loading-text'); if (l) l.textContent = s; };
const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

async function start() {
  const renderer = createRenderer(document.getElementById('app'), { shot: SHOT });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 9000);

  status('Painting the golden-hour sky…'); await frame();
  const envTex = Q.has('noenv') ? null : makeEnvironment(renderer);
  scene.environment = envTex;
  scene.environmentIntensity = 0.5;
  scene.fog = new THREE.FogExp2(new THREE.Color(0.95, 0.66, 0.52), 0.0006); // round 7: thinner, the jellies are ~420 m apart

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
    const tn = buildTunnel({ jelly: a, th: t.from[1] }, { jelly: b, th: t.to[1] }, { seed: t.seed, colorA: a.cfg.theme.bellColor, colorB: b.cfg.theme.bellColor, ...(t.opts || {}) });
    tn.cfg = t;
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
  const SWAP_NEAR = 190, SWAP_MARGIN = 60;
  let switching = 0; // > 0 while a town is being built / swapped in
  const setActiveJelly = async (j) => {
    if (j === active) return;
    switching++;
    try { await swapTo(j); } finally { switching--; }
  };
  const swapTo = async (j) => {
    const old = active; active = j;
    if (!j.townReady) say(`Building ${j.cfg.name}…`);
    await j.setActive(true, frame, warmRender);   // built over a few frames the first time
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
      const s = spawnOf(j); walkTo(s.x, s.z, s.yaw);
    }
  };
  /** where walking starts in a jellyfish (keys 1 / 2 / 3): its spawn, or jelly 1's street in front of the house */
  const spawnOf = (j) => {
    const c = j.group.position, sp = j.cfg.spawn;
    if (sp) return { x: c.x + Math.sin(sp.th) * sp.d, z: c.z + Math.cos(sp.th) * sp.d, yaw: sp.yaw ?? sp.th };
    return { x: c.x + 2.6, z: c.z + 12.5, yaw: Math.atan2(2.6, 15.5) };
  };
  const pickJelly = (p) => {
    for (const j of jellies) if (inBell(j, p)) return j;
    // in a tunnel: you belong to the nearer end (the swap happens at the midpoint)
    for (const t of tunnels) { const q = t.param(p); if (q.d < 4 && q.s > 0 && q.s < 1 && Math.abs(p.y - q.y) < 6) return q.s < 0.5 ? t.from : t.to; }
    // looking (or flying) from outside: whichever jellyfish you're clearly closer to, once you're within
    // SWAP_NEAR of it (keeps the current one when in between). Tuned for jellies ~420 m apart (round 7).
    const d = jellies.map((j) => j.group.position.distanceTo(p));
    const k = d.indexOf(Math.min(...d)), cur = jellies.indexOf(active);
    if (k !== cur && d[k] < SWAP_NEAR && d[k] < d[cur] - SWAP_MARGIN) return jellies[k];
    return null;
  };

  const walkTo = (x, z, yaw, pitch = 0.02, y = Infinity) => { controls.setMode('walk'); controls.pos.set(x, 0, z); controls.footY = nav.groundAt(x, z, y); controls.yaw = yaw; controls.pitch = pitch; controls.eyeY = controls.footY + 1.62; };

  // views of the other jellies and the tunnels, worked out from where they are (round 7: generic)
  {
    const up = (v, y) => v.clone().setY(v.y + y).toArray();
    const doorDir = (th) => new THREE.Vector3(Math.sin(th), 0, Math.cos(th));
    const tunnelViews = (T, n) => {
      const mid = T.routeAt(0.5), dir = T.b.door.clone().sub(T.a.door).setY(0).normalize(), side = new THREE.Vector3(-dir.z, 0, dir.x);
      const p = T.at(0.3).p, q = T.at(0.36).p;
      VIEWS['tunnel' + n] = { label: n === 1 ? 'Tunnel' : `Tunnel ${n}`, pos: up(mid.clone().addScaledVector(side, 70).addScaledVector(dir, -50), 18), target: up(mid, 0) };
      VIEWS['inTunnel' + n] = { label: n === 1 ? 'In the tunnel' : `In tunnel ${n}`, pos: up(p, 1.7), target: up(q, 1.3) };
    };
    const J2 = jellies[1];
    if (J2) {
      const c = J2.group.position, sp = J2.cfg.spawn, hall = doorDir(sp.th);
      const mid = jellies[0].group.position.clone().lerp(c, 0.5), dir = c.clone().sub(jellies[0].group.position).setY(0).normalize(), side = new THREE.Vector3(-dir.z, 0, dir.x);
      Object.assign(VIEWS, {
        jellies: { label: 'Both jellies', pos: up(mid.clone().addScaledVector(side, 420), 70), target: up(mid, -10) },
        plaza: { label: 'Plaza', pos: up(c.clone().addScaledVector(hall, 27).addScaledVector(doorDir(sp.th + Math.PI / 2), 6), -5.5), target: up(c, -4) },
        assemblyHall: { label: 'Assembly hall', pos: up(c.clone().addScaledVector(hall, 11), -6.8), target: up(c.clone().addScaledVector(hall, -6), -7.6) },
        assembly: { label: 'Assembly Bell', pos: up(c.clone().addScaledVector(hall, 75).addScaledVector(doorDir(sp.th + Math.PI / 2), 40), 22), target: up(c, -4) },
      });
    }
    tunnels.forEach((T, i) => tunnelViews(T, i + 1));
    VIEWS.tunnel = VIEWS.tunnel1; VIEWS.inTunnel = VIEWS.inTunnel1; delete VIEWS.tunnel1; delete VIEWS.inTunnel1; // round 6 names
    const J3 = jellies[2];
    if (J3) {
      const c = J3.group.position, sp = J3.cfg.spawn, fwd = doorDir(sp.th), sd = doorDir(sp.th + Math.PI / 2);
      // all three from outside: from the open side of the bend, far enough to see both tunnels
      const ctr = jellies.reduce((a, j) => a.add(j.group.position), new THREE.Vector3()).multiplyScalar(1 / jellies.length);
      const away = ctr.clone().sub(J2.group.position).setY(0).normalize();
      Object.assign(VIEWS, {
        three: { label: 'Three jellies', pos: up(ctr.clone().addScaledVector(away, 760), 160), target: up(ctr, -20) },
        templePlaza: { label: 'Temple plaza', pos: up(c.clone().addScaledVector(fwd, 30).addScaledVector(sd, 4), J3.cfg.views?.plazaY ?? -4.5), target: up(c, 2) },
        templeInside: (() => { // on the ramp, a third of the way up, looking along the climb
          const tb = J3.buildings.find((b) => b.tower?.spiral); if (!tb) return {};
          const T = tb.tower, f = 0.42, th = T.a0 + f * T.sweep, r = (T.ri + T.roAt(T.hAt(f))) / 2;
          const p = tb.toWorld(th, r, tb.base + T.hAt(f) + 1.62).add(c), q = tb.toWorld(th + 0.7, r - 0.6, tb.base + T.hAt(f + 0.04) + 1.9).add(c);
          return { label: 'Spiral Temple (inside)', pos: p.toArray(), target: q.toArray() };
        })(),
        altar: (() => { const tb = J3.buildings.find((b) => b.tower?.spiral); if (!tb) return {}; const T = tb.tower;
          return { label: 'Temple altar', pos: tb.toWorld(0.35, T.rU - 1.4, tb.base + T.H1 + 1.65).add(c).toArray(), target: tb.toWorld(Math.PI, 0.6, tb.base + T.H1 + 1.0).add(c).toArray() }; })(),
        temple: { label: 'Temple (outside)', pos: up(c.clone().addScaledVector(fwd, 80).addScaledVector(sd, -45), 20), target: up(c, 6) },
      });
      for (const k of ['templeInside', 'altar']) if (!VIEWS[k].pos) delete VIEWS[k];
    }
  }

  const post = new Post(renderer, scene, camera);
  const controls = new Controls(camera, renderer.domElement, nav);
  // walking on a swaying tunnel floor: the eye rides the same sway as the vertex shader
  controls.ride = (x, z, fy, tt) => { for (const T of tunnels) { const r = T.rideAt(x, z, fy, tt); if (r) return r; } return null; };
  controls.fallbackSpawn = () => spawnOf(active);
  // flying: no passing in through a bell wall; the way into a jellyfish is through an iris doorway
  // (a tunnel mouth) or a jump key. Flying out is fine.
  const BELL = BELL_PROFILE, BODY_BOTTOM = -38;
  const bellR = (y) => { if (y < -6.5) return 45 * Math.sqrt(Math.max(0, 1 - ((y + 6.5) / (BODY_BOTTOM + 6.5)) ** 2)); for (let i = 0; i < BELL.length - 1; i++) { const [r0, y0] = BELL[i], [r1, y1] = BELL[i + 1]; if (y <= y1) return r0 + (r1 - r0) * Math.max(0, (y - y0) / (y1 - y0)); } return 0; };
  const insideBell = (j, p) => { const c = j.group.position, y = p.y - c.y; return y > BODY_BOTTOM && y < 49 && Math.hypot(p.x - c.x, p.z - c.z) < bellR(y) + 0.6; };
  const nearDoor = (p) => tunnels.some((T) => T.doors.some((d) => d.ctr.distanceTo(p) < 3.2));
  controls.flyBlocked = (a, b) => jellies.some((j) => !insideBell(j, a) && insideBell(j, b) && !nearDoor(b));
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
  // jump between jellyfish: buttons and number keys, made from the JELLIES list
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
  // camera modes: three buttons (F / Tab cycles them)
  const modeBox = document.getElementById('mode').parentElement;
  modeBox.innerHTML = '<div class="row" id="modes"></div>';
  const modeBtns = {};
  for (const [m, label] of [['orbit', 'Orbit'], ['fly', 'Fly'], ['walk', 'Walk']]) {
    const b = document.createElement('button'); b.textContent = label; b.className = 'modeBtn'; b.onclick = () => controls.setMode(m);
    modeBox.querySelector('#modes').appendChild(b); modeBtns[m] = b;
  }
  const hint = document.getElementById('hint');
  const keysN = jellies.map((_, i) => i + 1).join(' / ');
  function refresh() {
    for (const [k, b] of Object.entries(qButtons)) b.classList.toggle('on', k === quality);
    for (const [k, b] of Object.entries(modeBtns)) b.classList.toggle('on', k === controls.mode);
    const m = controls.mode;
    hint.innerHTML = (m === 'walk'
      ? '<b>Walk</b> · W A S D to move · Shift to run · click to look with the mouse (Esc frees it) or drag to look'
      : m === 'fly'
        ? '<b>Fly</b> · W A S D to fly · Space / E up · Q / Ctrl down · Shift faster · click to look with the mouse (Esc frees it) or drag'
        : '<b>Orbit</b> · drag to orbit · scroll to zoom · right-drag or arrow keys to move around')
      + ` · <b>F</b> next mode (Orbit → Fly → Walk) · ${keysN} jump to a jellyfish · P stats`;
    document.body.classList.toggle('walking', m !== 'orbit');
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

  const warmRT = new THREE.WebGLRenderTarget(4, 4);
  // first its shaders, compiled in the background (parallel compile where the GPU driver allows it), then
  // one tiny draw to upload its geometry; meanwhile the next room waits
  let warming = false;
  const warmRoom = (obj) => {
    warming = true;
    const hidden = []; obj.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
    const prev = renderer.getRenderTarget(); renderer.setRenderTarget(post.enabled ? post.composer.inputBuffer : null);
    let p; try { p = renderer.compileAsync(obj, camera, scene); } finally { renderer.setRenderTarget(prev); for (const o of hidden) o.visible = false; }
    p.then(() => requestAnimationFrame(() => { try { warmRender(obj); } finally { warming = false; } }));
  };
  // Only the room is drawn: it and the lights go on a spare layer that the camera and the sun's shadow camera
  // look at for this one draw (so the light setup, and so the shader variants, match the real frames).
  const WARM_LAYER = 31, lightsAll = [];
  scene.traverse((o) => { if (o.isLight) lightsAll.push(o); });
  const warmRender = (obj) => {
    const touched = [];
    obj.traverse((o) => touched.push([o, o.visible, o.frustumCulled]));
    for (const [o] of touched) { o.visible = true; o.frustumCulled = false; o.layers.enable(WARM_LAYER); }
    for (const l of lightsAll) l.layers.enable(WARM_LAYER);
    const camMask = camera.layers.mask, shMask = sun.shadow.camera.layers.mask;
    camera.layers.set(WARM_LAYER); sun.shadow.camera.layers.set(WARM_LAYER);
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(warmRT); renderer.shadowMap.needsUpdate = true;
    try { renderer.render(scene, camera); } finally {
      renderer.setRenderTarget(prev);
      camera.layers.mask = camMask; sun.shadow.camera.layers.mask = shMask;
      for (const l of lightsAll) l.layers.disable(WARM_LAYER);
      for (const [o, v, f] of touched) { o.visible = v; o.frustumCulled = f; o.layers.disable(WARM_LAYER); }
      renderer.shadowMap.needsUpdate = true; // the real map is redrawn next frame without it
    }
  };

  /* ---------------- loop */
  const clock = new THREE.Clock();
  let t = Q.has('t') ? +Q.get('t') : 0;
  let wasInside = null;
  function tick(dt) {
    t += dt;
    controls.update(dt, t);
    // which jellyfish are you in? (swap towns when it changes; inside a tunnel, at the midpoint)
    const want = pickJelly(camera.position);
    if (want && want !== active) setActiveJelly(want);
    for (const tn of tunnels) tn.update(t, dt, camera.position);
    // round 8: walking a tunnel toward the active jellyfish? then its rooms by the arrival door are built ahead
    // (in slices) and every shader of its town is compiled before you step off the jetty
    let arrival = null;
    for (const T of tunnels) { const q = T.param(camera.position); if (q.inTube && q.d < 4) { arrival = active === T.from ? T.a.door : active === T.to ? T.b.door : null; break; } }
    if (!switching && active.townReady && (active.warm ?? 0) < (active.prewarmed ? 2 : 1)) {
      active.warm = active.prewarmed ? 2 : 1;
      const p0 = renderer.info.programs.length, t0 = performance.now();
      active.warmShaders(renderer, camera, scene, post.enabled ? post.composer.inputBuffer : null);
      (window.__warmLog ||= []).push({ jelly: jellies.indexOf(active), stage: active.warm, newProgs: renderer.info.programs.length - p0, ms: Math.round(performance.now() - t0) });
    }
    // a room that finished building last frame: draw it once into a tiny hidden target (with a shadow pass),
    // so its geometry is on the GPU and every shader it needs exists before it is ever shown
    if (active.warmQueue.length && !warming) warmRoom(active.warmQueue.shift());
    // each jelly: doors, near/far detail, which interior is showing
    let inside = false;
    for (const j of jellies) {
      const r = j.update(t, dt, camera, controls.mode === 'walk', j === active ? arrival : null);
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
    walk: (x, z, yaw, pitch = 0, y = Infinity) => walkTo(x, z, yaw, pitch, y),
    fly: (x, y, z, yaw, pitch = 0) => { controls.setMode('fly'); controls.pos.set(x, y, z); controls.vel.set(0, 0, 0); controls.yaw = yaw; controls.pitch = pitch; },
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
    interiorStats: () => jellies.flatMap((j) => j.interiors.slots.filter((s) => s.interior).map((s) => ({ id: s.id, ms: Math.round(s.buildMs || 0), slices: s.slices, maxSlice: Math.round(s.maxSliceMs || 0), ...(s.interior.stats || {}) }))),
    activeInterior: () => active.interiors.active?.id ?? null,
    activeJelly: () => jellies.indexOf(active),
    switching: () => switching > 0,
    setYaw: (y) => { controls.yaw = y; },
    controls,
    gotoJelly: (i, how) => gotoJelly(i, how),
    ensureTown: async (i) => { const j = jellies[i]; if (!j.townReady) { await setActiveJelly(j); } return true; },
    tunnels,
    /** tools: switch parts of the picture off to find which pass a visual problem belongs to */
    setVariant: (v) => {
      sun.castShadow = v !== 'noshadow' && !Q.has('noshadow');
      post.setLevel(v === 'nopost' ? 'off' : LEVELS[quality].post);
      if (v === 'noao') post.ao.enabled = false;
      scene.environment = v === 'noenv' ? null : envTex;
      renderer.shadowMap.needsUpdate = true;
    },
    /** tools: how much does the frame change if the sun's shadow map is redrawn now? (0 = not stale) */
    staleCheck: async () => {
      const grab = async () => { await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); const c = document.createElement('canvas'); c.width = 320; c.height = 180; const g = c.getContext('2d'); g.drawImage(renderer.domElement, 0, 0, 320, 180); return g.getImageData(0, 0, 320, 180).data; };
      const d = (a, b) => { let s = 0; for (let i = 0; i < a.length; i += 4) s += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]); return s / (a.length / 4) / 3; };
      const a = await grab(), a2 = await grab(); renderer.shadowMap.needsUpdate = true; const b = await grab();
      return Math.max(0, d(a2, b) - d(a, a2)); // change from the redraw, minus the frame-to-frame noise (animation)
    },
    jellies, nav, scene, camera, house: J1.house, interior: J1.heroInterior, platform: J1.platform, post, renderer,
  };
}

start().catch((e) => {
  console.error(e);
  status('Something went wrong: ' + e.message);
});
