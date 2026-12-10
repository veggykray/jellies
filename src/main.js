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
import { LEVELS, initialQuality, applyQuality } from './quality.js';
import { SUN_DIR } from './util.js';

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

  const sky = buildSky(); scene.add(sky.mesh);
  status('Rolling out the sea of clouds…'); await frame();
  const clouds = buildClouds(); scene.add(clouds.group);
  status('Growing the jellyfish…'); await frame();
  const jellyfish = buildJellyfish({ distant: 5 }); scene.add(jellyfish.group);
  status('Paving the street…'); await frame();
  const platform = buildPlatform(); scene.add(platform.group);
  const district = buildDistrict(); scene.add(district.group);
  status('Growing the chitin shell…'); await frame();
  const house = buildChitinHouse(); scene.add(house.group);
  status('Furnishing the inside…'); await frame();
  const interior = buildChitinInterior(house); scene.add(interior.group);

  // walking: on the platform/bridge, not through shells, furniture or clutter
  const nav = {
    groundAt: (x, z) => Math.max(platform.groundAt(x, z), house.groundAt(x, z)),
    canStand: (x, z) => platform.walkable(x, z) && !platform.blocked(x, z) && !house.blocked(x, z) && !interior.blocked(x, z),
  };

  const post = new Post(renderer, scene, camera);
  const controls = new Controls(camera, renderer.domElement, nav);
  let quality = initialQuality(Q);
  const qctx = { renderer, post, sun, jellyfish, clouds };
  applyQuality(quality, qctx);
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
    const b = document.createElement('button'); b.textContent = L.label; b.onclick = () => { quality = k; applyQuality(k, qctx); refresh(); };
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
      ? '<b>Walking</b> · W A S D to move · Shift to run · click to look with the mouse (Esc frees it) · or drag to look · F for orbit view'
      : '<b>Orbit</b> · drag to orbit · scroll to zoom · right-drag to pan · F to walk in';
    document.body.classList.toggle('walking', walk);
  }
  controls.onChange = refresh;
  refresh();
  if (SHOT) ui.style.display = 'none';

  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight); post.setSize(innerWidth, innerHeight);
  });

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
    house.doorObj.update(dt);
    sky.update(t, camera); clouds.update(t, camera); jellyfish.update(t); interior.update(t);
    chitinShared.time.value = t;
    post.render(dt);
  }
  renderer.setAnimationLoop(() => tick(Math.min(clock.getDelta(), 0.1)));
  document.getElementById('loading')?.classList.add('done');

  window.__app = {
    ready: () => true,
    view: (k) => controls.setView(k, true),
    cam: (x, y, z, tx, ty, tz) => { controls.setMode('orbit'); camera.position.set(x, y, z); controls.orbit.target.set(tx, ty, tz); controls.orbit.update(); },
    walk: (x, z, yaw, pitch = 0) => { controls.setMode('walk'); controls.pos.set(x, 0, z); controls.yaw = yaw; controls.pitch = pitch; controls.eyeY = nav.groundAt(x, z) + 1.62; },
    quality: (k) => { quality = k; applyQuality(k, qctx); refresh(); },
    info: () => ({ calls: renderer.info.render.calls, tris: renderer.info.render.triangles, programs: renderer.info.programs.length, textures: renderer.info.memory.textures }),
    nav, scene, camera, house,
  };
}

start().catch((e) => {
  console.error(e);
  status('Something went wrong: ' + e.message);
});
