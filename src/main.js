// Jellyfish Chitin House: wires the scene together.
import * as THREE from 'three';
import { createRenderer, Post } from './renderer.js';
import { buildSky, makeEnvironment } from './sky.js';
import { buildClouds } from './clouds.js';
import { buildJellyfish } from './jellyfish.js';
import { buildPlatform } from './platform.js';
import { buildDistrict } from './district.js';
import { buildChitinHouse } from './buildings/chitinHouse.js';
import { buildChitinInterior } from './buildings/chitinInterior.js';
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
  sun.position.copy(SUN_DIR).multiplyScalar(90).add(new THREE.Vector3(3, 0, -1));
  sun.target.position.set(3, 0, -1);
  sun.castShadow = !Q.has('noshadow');
  Object.assign(sun.shadow.camera, { near: 10, far: 200, left: -30, right: 30, top: 30, bottom: -30 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.035;
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(new THREE.Color(0.5, 0.52, 0.85), new THREE.Color(0.8, 0.5, 0.38), 0.32);
  scene.add(hemi);

  const sky = buildSky(renderer); scene.add(sky.mesh);
  status('Rolling out the sea of clouds…'); await frame();
  const clouds = buildClouds({ renderer }); scene.add(clouds.group);
  status('Growing the jellyfish…'); await frame();
  const jellyfish = buildJellyfish({ distant: 5 }); scene.add(jellyfish.group);
  status('Paving the street…'); await frame();
  const platform = buildPlatform(); scene.add(platform.group);
  const district = buildDistrict(); scene.add(district.group);
  status('Growing the chitin shell…'); await frame();
  const house = buildChitinHouse(); scene.add(house.group);
  status('Furnishing the inside…'); await frame();
  const interior = buildChitinInterior(house); scene.add(interior.group, interior.lightsGroup);
  // only the big shapes tagged caster() cast shadows; the shadow map is drawn once (see renderer.js)
  applyShadowPolicy(scene);

  // walking: on the platform/bridge, not through shells, furniture or clutter
  const nav = {
    groundAt: (x, z) => Math.max(platform.groundAt(x, z), house.groundAt(x, z)),
    canStand: (x, z) => platform.walkable(x, z) && !platform.blocked(x, z) && !house.blocked(x, z) && !interior.blocked(x, z),
  };

  const post = new Post(renderer, scene, camera);
  const controls = new Controls(camera, renderer.domElement, nav);
  let quality = initialQuality(Q);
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
      ? '<b>Walking</b> · W A S D to move · Shift to run · click to look with the mouse (Esc frees it) · or drag to look · F for orbit view · P for stats'
      : '<b>Orbit</b> · drag to orbit · scroll to zoom · right-drag to pan · F to walk in · P for stats';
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

  /* ---------------- what to draw: the interior only when you're near or inside the house; when you're
     inside, skip the background district and the distant jellyfish's tentacles and towns */
  const houseC = house.main.center;
  let wasInside = null;
  function updateVisibility() {
    const c = camera.position, d = Math.hypot(c.x - houseC.x, c.z - houseC.z);
    interior.group.visible = d < 26;
    const inside = house.main.inside(c, 0.1) || house.pod.inside(c, 0.1);
    if (inside === wasInside) return;
    wasInside = inside;
    district.group.visible = !inside;
    for (const j of jellyfish.far) { j.tentacles.visible = j.arms.visible = !inside; if (j.city) j.city.visible = !inside; }
  }

  /* ---------------- loop */
  const clock = new THREE.Clock();
  let t = Q.has('t') ? +Q.get('t') : 0;
  const doorPos = new THREE.Vector3(house.main.center.x, 0, house.main.center.z + house.main.radiusAt(0, 1.2));
  function tick(dt) {
    t += dt;
    controls.update(dt);
    // the door swings open when you walk up to it (and stays open in orbit view, so you can see in)
    const near = Math.hypot(camera.position.x - doorPos.x, camera.position.z - doorPos.z) < 3.6;
    house.doorObj.target = controls.mode === 'walk' && !near ? 0 : 1;
    if (house.doorObj.update(dt)) renderer.shadowMap.needsUpdate = true; // the door's shadow moves with it
    updateVisibility();
    sky.update(t, camera); clouds.update(t, camera); jellyfish.update(t); interior.update(t);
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
    walk: (x, z, yaw, pitch = 0) => { controls.setMode('walk'); controls.pos.set(x, 0, z); controls.yaw = yaw; controls.pitch = pitch; controls.eyeY = nav.groundAt(x, z) + 1.62; },
    quality: (k) => { setQuality(k); refresh(); },
    info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, programs: renderer.info.programs.length, textures: renderer.info.memory.textures, lights: countLights() }),
    gpu: () => gpuName,
    nav, scene, camera, house, interior, platform, post, renderer,
  };
}

start().catch((e) => {
  console.error(e);
  status('Something went wrong: ' + e.message);
});
