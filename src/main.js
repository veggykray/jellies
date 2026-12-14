// Jellyfish Chitin House: wires the scene together.
import * as THREE from 'three';
import { createRenderer, Post } from './renderer.js';
import { buildSky, makeEnvironment } from './sky.js';
import { buildClouds } from './clouds.js';
import { buildBackdropJellies } from './jellyfish.js';
import { buildJelly } from './jelly.js';
import { JELLIES, TUNNELS } from './jellies.js';
import { frameLift, playMaterials } from './playground.js';
import { bazaarMaterials } from './bazaar.js';
import { gardenMaterials } from './garden.js';
import { kitMaterials } from './buildings/interiorKit.js';
import { poolMaterial } from './streets.js';
import { materials as libMaterials } from './materials/library.js';
import { buildTunnel } from './tunnel.js';
import { NavWorld } from './nav.js';
import { shared as chitinShared } from './materials/chitin.js';
import { Controls, VIEWS } from './controls.js';
import { LEVELS, initialQuality, applyQuality, AdaptiveResolution } from './quality.js';
import { SUN_DIR } from './util.js';
import { BELL_PROFILE } from './jellyfish.js';
import { applyShadowPolicy } from './optimize.js';
import { createMotion } from './motion.js';
import { createResidents } from './residents/residents.js';

const Q = new URLSearchParams(location.search), SHOT = Q.has('shot');
// ?shot only: a short log of what each frame did, so a test tool can tell what came just before a long frame
const ev = SHOT ? (name) => { const L = (window.__ev ||= []); L.push([performance.now(), name]); if (L.length > 4000) L.splice(0, 2000); } : () => {};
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
  // round 13: the mid-level wisps keep out of every bell (town jellies, and the backdrop ones with room for their drift)
  clouds.setKeep([...jellies.map((j) => [...j.group.position.toArray(), 52]),
    ...backdrop.far.map((f) => [...f.base.toArray(), 50 * (f.scale ?? 1) + 25])]);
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
  // round 11: the bells pulse, the jellies bob, the tunnels flex (?still: frozen at rest, for comparisons)
  const motion = createMotion({ still: Q.has('still'), reduce: Q.has('reduce') ? true : null });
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
    applyTentacles();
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
    // SWAP_NEAR of it (keeps the current one when in between). Tuned for jellies ~420 m apart (round 7); round 12's hub
    // has them 335 m (hub to ring) and 394 m (round the ring) apart, still well over 2 x SWAP_NEAR - SWAP_MARGIN.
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
    // round 8: every jelly from outside (the label counts them), from the open side of the ring
    if (jellies.length > 3) {
      delete VIEWS.three;
      // round 12: framed on the hub (the Assembly Bell), from a little round from the Chitin Quarter's side, high enough
      // that all six bells and all ten tunnels sit inside the picture
      const hub = jellies[1].group.position, ext = Math.max(...jellies.map((j) => j.group.position.distanceTo(hub)));
      const toJ1 = Math.atan2(jellies[0].group.position.x - hub.x, jellies[0].group.position.z - hub.z), az = toJ1 - 0.36;
      const word = ['', 'One', 'Both', 'Three', 'Four', 'Five', 'All six'][jellies.length] || 'All';
      VIEWS.all = { label: `${word} jellies`, pos: up(hub.clone().add(new THREE.Vector3(Math.sin(az), 0, Math.cos(az)).multiplyScalar(ext * 2.09)), ext * 0.985), target: up(hub, -40) };
    }
    const J4 = jellies[3];
    if (J4 && J4.cfg.play) {
      const c = J4.group.position, sp = J4.cfg.spawn, fwd = doorDir(sp.th), sd = doorDir(sp.th + Math.PI / 2), Y0 = -9.5;
      const a0 = J4.cfg.play.entry, at = (u, r, y) => c.clone().add(new THREE.Vector3(Math.sin(a0 + u * Math.PI * 2) * r, y, Math.cos(a0 + u * Math.PI * 2) * r));
      const bp = J4.buildings.find((b) => b.spec.fn === 'ballpit');
      Object.assign(VIEWS, {
        playPlaza: { label: 'Playground plaza', pos: up(c.clone().addScaledVector(fwd, 21).addScaledVector(sd, -5), Y0 + 1.7), target: up(c, Y0 + 4.5) },
        playFrame: { label: 'Great Play Frame (climbing)', pos: at(0.62, 3.3, Y0 + 2.4 + 1.62).toArray(), target: at(0.8, 3.4, Y0 + 3.3).toArray() },
        playground: { label: 'Playground (outside)', pos: up(c.clone().addScaledVector(fwd, 70).addScaledVector(sd, 55), 24), target: up(c, -4) },
        ...(bp ? { ballpitHall: { label: 'Ball-Pit Hall', pos: bp.toWorld(0.2, bp.R0 - 1.6, bp.base + 1.65).add(c).toArray(), target: bp.toWorld(Math.PI, 1.0, bp.base + 0.4).add(c).toArray() } } : {}),
      });
    }
    // round 9: the Drift Bazaar (jelly 5)
    const J5 = jellies.find((j) => j.cfg.market);
    if (J5) {
      const c = J5.group.position, a0 = J5.cfg.market.entry, Y0 = -9.76;
      const at = (th, r, y) => c.clone().add(new THREE.Vector3(Math.sin(th) * r, y, Math.cos(th) * r));
      const th = J5.buildings.find((b) => b.spec.fn === 'teahall');
      const lane = a0 - 0.75; // in the lane between the two stall rings, looking along it
      Object.assign(VIEWS, {
        bazaarSquare: { label: 'Bazaar square', pos: at(a0 + 0.12, 9.2, Y0 + 2.1).toArray(), target: at(a0 + Math.PI, 3, Y0 + 2.4).toArray() },
        marketLane: { label: 'Market lane', pos: at(lane, 15.0, Y0 + 1.75).toArray(), target: at(lane - 0.45, 15.2, Y0 + 1.6).toArray() },
        bazaar: { label: 'Bazaar (outside)', pos: at(a0 + 0.55, 85, 26).toArray(), target: at(0, 0, -3).toArray() },
        ...(th ? { teahallIn: { label: 'Tea & Food Hall', pos: th.toWorld(0.12, th.R0 - 1.7, th.base + 1.7).add(c).toArray(), target: th.toWorld(Math.PI, 1.2, th.base + 0.9).add(c).toArray() } } : {}),
      });
    }
    // round 10: the Hatchery Garden (jelly 6)
    const J6 = jellies.find((j) => j.cfg.garden);
    if (J6) {
      const c = J6.group.position, gd = J6.cfg.garden, Y0 = -9.76, nth = gd.nursery.th;
      const at = (th, r, y) => c.clone().add(new THREE.Vector3(Math.sin(th) * r, y, Math.cos(th) * r));
      const inside = (fn, back = 1.6, look = 0.9) => { const b = J6.buildings.find((q) => q.spec.fn === fn); if (!b) return null;
        return { pos: b.toWorld(0.12, b.R0 - back, b.base + 1.68).add(c).toArray(), target: b.toWorld(Math.PI, 1.0, b.base + look).add(c).toArray() }; };
      const nu = inside('hatchnursery'), gh = inside('greenhouse');
      Object.assign(VIEWS, {
        growingCourt: { label: 'Growing Court', pos: at(nth + Math.PI + 0.35, 13.6, Y0 + 2.4).toArray(), target: at(nth, 6, Y0 + 3.2).toArray() },
        hatchery: { label: 'Hatchery (outside)', pos: at(nth + 0.6, 88, 24).toArray(), target: at(0, 0, -3).toArray() },
        ...(nu ? { nurseryIn: { label: 'Nursery Dome', ...nu } } : {}),
        ...(gh ? { greenhouseIn: { label: 'Greenhouse', ...gh } } : {}),
      });
    }
    // round 10: the whole world first: "All six jellies" heads the Views list (and is the first view on load)
    if (VIEWS.all) for (const k of Object.keys(VIEWS)) if (k !== 'all') { const v = VIEWS[k]; delete VIEWS[k]; VIEWS[k] = v; }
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
  // round 8: the jellies you're not in show under half their tentacles (they're 350+ m away; it keeps the busiest
  // views under the triangle budget)
  let tentF = 1;
  const applyTentacles = () => { for (const j of jellies) j.setTentacleFraction(j === active ? tentF : tentF * 0.3); }; // round 10: 30% on the jellies you're not in (six now)
  const jellyfish = { setTentacleFraction: (f) => { tentF = f; backdrop.setTentacleFraction(f); applyTentacles(); } };
  const qctx = { renderer, post, sun, jellyfish, clouds };
  const adaptive = new AdaptiveResolution(renderer, post);
  adaptive.enabled = !SHOT && !Q.has('fixedres');
  let residents = null; // round 14 (made below, once the world is up)
  const setQuality = (k) => { quality = k; adaptive.setLevel(applyQuality(k, qctx)); residents?.setQuality(k); };
  setQuality(quality);
  controls.setView(Q.get('view') || (VIEWS.all ? 'all' : 'front'), true);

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
  // round 11: Reduce motion (button and key M): the bob eases away, the pulse to a quarter, slower (remembered)
  const motionBox = document.createElement('div'); motionBox.className = 'panel';
  motionBox.innerHTML = '<h2>Movement</h2><div class="row"><button id="reduceMotion"></button></div>';
  qbox.parentElement.after(motionBox);
  const rmBtn = motionBox.querySelector('#reduceMotion');
  const showMotion = () => { rmBtn.textContent = motion.reduce ? 'Reduce motion: on (M)' : 'Reduce motion: off (M)'; rmBtn.classList.toggle('on', motion.reduce); };
  rmBtn.onclick = () => { motion.reduce = !motion.reduce; };
  motion.onChange(showMotion); showMotion();
  addEventListener('keydown', (e) => { if (e.repeat || e.target instanceof HTMLInputElement) return; if (e.key.toLowerCase() === 'm') motion.reduce = !motion.reduce; });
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
      + ` · <b>F</b> next mode (Orbit → Fly → Walk) · ${keysN} jump to a jellyfish · M reduce motion · P stats`;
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
      + (residents?.crowd ? `residents ${residents.stats.visible} shown of ${residents.agents.length} (near ${residents.stats.lods[0]} · mid ${residents.stats.lods[1]} · far ${residents.stats.lods[2]})<br>` : '')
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
    let p; try { p = compileEach(obj); } finally { renderer.setRenderTarget(prev); for (const o of hidden) o.visible = false; }
    ev('warmRoom:compile ' + obj.name);
    p.then(() => requestAnimationFrame(() => { ev('warmRender ' + obj.name); try { warmRender(obj); } finally { warming = false; } }));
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

  // renderer.compile() prepares each material once per call, for the first object it meets, so a material used by
  // both a plain mesh and a BatchedMesh (or a shadow-receiving and a non-receiving one) only got one of its shader
  // versions. Compile one representative object per (material, kind of object) instead.
  const compileEach = (root) => {
    const seen = new Map();
    root.traverse((o) => { if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.material) return;
      for (const m of [].concat(o.material)) { const k = m.uuid + (o.isBatchedMesh ? 'B' : o.isInstancedMesh ? 'I' : o.isSkinnedMesh ? 'S' : '') + (o.receiveShadow ? 'r' : '') + (o.geometry?.attributes.color ? 'c' : ''); if (!seen.has(k)) seen.set(k, o); } });
    // the shader variant depends on how many lights are on, and the shared room lights hang inside jelly 1's
    // group, which is hidden while you're far away: switch their branch on for the compile so the count matches
    const lit = []; for (const l of lightsAll) for (let q = l; q; q = q.parent) if (!q.visible) { lit.push(q); q.visible = true; }
    try { return Promise.all([...seen.values()].map((o) => renderer.compileAsync(o, camera, scene))); } finally { for (const q of lit) q.visible = false; }
  };
  // round 8: the shared materials of the towns you haven't visited yet, in every form the towns draw them (batched
  // and plain, shadow-receiving or not), compiled once at load behind the loading screen. Each of these used to cost
  // a 0.2-0.4 s frame the first time it appeared, at a tunnel's midpoint, even with the background compile
  const warmProxies = () => {
    const L = libMaterials(), P = playMaterials(), mats = new Set([...Object.values(L), poolMaterial(), P.shell, P.net, P.slide, bazaarMaterials().lantern, kitMaterials().fire, ...Object.values(gardenMaterials())].filter((m) => m && m.isMaterial));
    const GM = gardenMaterials(), instanced = new Set([GM.sprout, GM.bulb]); // (round 11: only these are drawn instanced)
    const geo = new THREE.BoxGeometry(0.01, 0.01, 0.01); geo.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3));
    const root = new THREE.Group(); root.position.copy(camera.position);
    for (const m of mats) for (const rs of [true, false]) {
      const a = new THREE.Mesh(geo, m); a.receiveShadow = rs; root.add(a);
      const bm = new THREE.BatchedMesh(1, 64, 64, m); bm.addInstance(bm.addGeometry(geo)); bm.receiveShadow = rs; root.add(bm);
      if (instanced.has(m)) { const im = new THREE.InstancedMesh(geo, m, 1); im.receiveShadow = rs; root.add(im); } // round 10: the garden's sprouts and bulbs are instanced
    }
    scene.add(root);
    const lit = []; for (const l of lightsAll) for (let q = l; q; q = q.parent) if (!q.visible) { lit.push(q); q.visible = true; }
    const prev = renderer.getRenderTarget(); renderer.setRenderTarget(post.enabled ? post.composer.inputBuffer : null);
    const n0 = renderer.info.programs.length, t0 = performance.now();
    try { renderer.compile(root, camera, scene); } finally { renderer.setRenderTarget(prev); for (const q of lit) q.visible = false; scene.remove(root); }
    for (const c of root.children) if (c.isBatchedMesh) c.dispose(); geo.dispose();
    (window.__warmLog ||= []).push({ proxies: mats.size, newProgs: renderer.info.programs.length - n0, ms: Math.round(performance.now() - t0) });
  };
  // compile every shader a whole jellyfish needs without blocking a frame (its hidden parts shown for the pass)
  warmRender.precompile = (root) => {
    const hidden = []; root.traverse((o) => { if (!o.visible && !o.isLight) { hidden.push(o); o.visible = true; } });
    const prev = renderer.getRenderTarget(); renderer.setRenderTarget(post.enabled ? post.composer.inputBuffer : null);
    const n0 = renderer.info.programs.length;
    let p; try { p = compileEach(root); } finally { renderer.setRenderTarget(prev); for (const o of hidden) o.visible = false; }
    (window.__warmLog ||= []).push({ precompile: root.name, hidden: hidden.length, newProgs: renderer.info.programs.length - n0 });
    return p;
  };

  /* ---------------- loop */
  const clock = new THREE.Clock();
  let t = Q.has('t') ? +Q.get('t') : 0;
  let wasInside = null;
  // round 11: the shadow map is only redrawn when something changes, so the sun and its shadow camera ride the
  // active jelly's bob: town and map move together and the map stays valid (no sliding shadows, no redraws). The map
  // never needs re-snapping to its texels: in the light's view nothing in the town moves at all.
  const rideSun = () => {
    aimSun(active.group.position);
    sun.updateMatrixWorld(); sun.target.updateMatrixWorld(); sun.shadow.updateMatrices(sun);
  };
  function animateWorld(dt) {
    motion.update(dt);
    jellies.forEach((j, i) => j.animate(motion.jelly(i)));
    for (const tn of tunnels) tn.setEnds(motion.jelly(jellies.indexOf(tn.from)).bob, motion.jelly(jellies.indexOf(tn.to)).bob);
    rideSun();
  }
  function tick(dt) {
    t += dt;
    // update order (round 11): move the jellies and the tunnel ends, then walk (the ground is read live), then camera
    animateWorld(dt);
    controls.update(dt, t);
    // which jellyfish are you in? (swap towns when it changes; inside a tunnel, at the midpoint)
    const want = pickJelly(camera.position);
    if (want && want !== active) { ev('setActive ' + want.cfg.id); setActiveJelly(want); }
    // round 10: the haze thins as you pull back from the jelly you're in (walking views keep their depth;
    // the all-six view no longer washes the far jellies out)
    { const d = camera.position.distanceTo(active.group.position); scene.fog.density = 0.0006 - 0.00034 * Math.min(1, Math.max(0, (d - 120) / 600)); }
    // round 14: the residents walk (after the walker, before the tunnels: a resident at a closed iris asks it to open)
    residents?.update(dt, t);
    // round 12: ten tunnels. Near (you're in one of its jellies), far, or distant (far and over DISTANT m away: the
    // cheapest version); and none drawn at all when no part of it is in view
    camera.updateMatrixWorld(); _pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _fr.setFromProjectionMatrix(_pv);
    for (const tn of tunnels) {
      tn.setLod(active === tn.from || active === tn.to ? 0 : tn.distanceTo(camera.position) > DISTANT ? 2 : 1);
      tn.cull(_fr); tn.update(t, dt, camera.position);
    }
    // round 8: walking a tunnel toward the active jellyfish? then its rooms by the arrival door are built ahead
    // (in slices) and every shader of its town is compiled before you step off the jetty
    let arrival = null;
    for (const T of tunnels) { const q = T.param(camera.position); if (q.inTube && q.d < 4) { arrival = active === T.from ? T.a.door : active === T.to ? T.b.door : null; break; } }
    if (!switching && active.townReady && (active.warm ?? 0) < (active.prewarmed ? 2 : 1)) {
      active.warm = active.prewarmed ? 2 : 1;
      const p0 = renderer.info.programs.length, t0 = performance.now();
      active.warmShaders(renderer, camera, scene, post.enabled ? post.composer.inputBuffer : null);
      if (!warmProxies.done) { warmProxies.done = true; warmProxies(); }
      (window.__warmLog ||= []).push({ jelly: jellies.indexOf(active), stage: active.warm, newProgs: renderer.info.programs.length - p0, ms: Math.round(performance.now() - t0) });
    }
    // a room that finished building last frame: draw it once into a tiny hidden target (with a shadow pass),
    // so its geometry is on the GPU and every shader it needs exists before it is ever shown
    if (active.warmQueue.length && !warming) warmRoom(active.warmQueue.shift());
    // each jelly: doors, near/far detail, which interior is showing
    let inside = false;
    for (const j of jellies) {
      const r = j.update(t, dt, camera, controls.mode === 'walk', j === active ? arrival : null);
      if (r.shadowsDirty) { renderer.shadowMap.needsUpdate = true; ev('shadowsDirty ' + j.cfg.id); } // a door moved or a building changed detail
      inside ||= r.inside;
    }
    // indoors: skip the far jellyfish's tentacles and towns
    if (inside !== wasInside) { wasInside = inside; backdrop.setIndoors(inside); }
    sky.update(t, camera); clouds.update(motion.cloud, camera); backdrop.update(t, motion);
    chitinShared.time.value = t;
    renderer.info.reset();
    ev('render');
    post.render(dt);
    // ?sync (benchmarks): wait for the GPU to finish the frame so frame times are honest
    if (SYNC) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, syncPx);
  }
  const SYNC = Q.has('sync'), syncPx = new Uint8Array(4);
  const _pv = new THREE.Matrix4(), _fr = new THREE.Frustum(), DISTANT = 300;
  // round 9 (left from round 8): the rooms by the starting jellyfish's tunnel doors (the Stargazer and the
  // Workshop by jelly 1's tunnel-3 jetty) used to be built and shown in the same frame when a walk started
  // seconds after loading, before their warm-up had run (a 0.3-0.5 s frame). Now the two rooms nearest each
  // of its jetties are built, compiled and uploaded behind the loading screen.
  {
    status('Furnishing the rooms by the tunnel doors…'); await frame();
    const t0 = performance.now(), J = active, o = J.group.position;
    for (const T of tunnels) for (const [JJ, D] of [[T.from, T.a], [T.to, T.b]]) {
      if (JJ !== J) continue;
      const foot = D.jettyStart.clone().sub(o);
      const near = J.interiors.slots.filter((s) => !s.hero && !s.interior).sort((a, b) => a.center.distanceTo(foot) - b.center.distanceTo(foot)).slice(0, 2);
      for (const s of near) J.interiors.ensure(s);
    }
    while (J.warmQueue.length) { const obj = J.warmQueue.shift(); const hidden = []; obj.traverse((q) => { if (!q.visible) { hidden.push(q); q.visible = true; } });
      const prev = renderer.getRenderTarget(); renderer.setRenderTarget(post.enabled ? post.composer.inputBuffer : null);
      let p; try { p = compileEach(obj); } finally { renderer.setRenderTarget(prev); for (const q of hidden) q.visible = false; }
      await p; warmRender(obj); }
    (window.__warmLog ||= []).push({ doorRooms: Math.round(performance.now() - t0) });
  }
  // round 14: the residents (?nores: none). Loaded, baked and compiled behind the loading screen; their walk grids are
  // laid a few ms a frame once each town is ready (the one you're in first)
  if (!Q.has('nores')) {
    status('Waking the residents…'); await frame();
    residents = createResidents({ scene, renderer, camera, controls, jellies, tunnels, nav, motion, quality, still: Q.has('still'), seed: +(Q.get('resseed') || 1414) });
    residents.setActiveGetter(() => active);
    await residents.ready;
  }
  // round 11 (tools): __app.hold(dt) makes every frame advance exactly dt seconds (clips stay smooth whatever the GPU does);
  // __app.hold(0) freezes time entirely; __app.hold(null) goes back to real time
  let heldDt = null;
  renderer.setAnimationLoop(() => { const dt = clock.getDelta(); tick(heldDt ?? Math.min(dt, 0.1)); statsFrame(dt); adaptive.update(dt); });
  document.getElementById('loading')?.classList.add('done');

  window.__app = { precompile: (r) => warmRender.precompile(r),
    ready: () => true,
    view: (k) => controls.setView(k, true),
    hold: (dt) => { heldDt = dt; },
    frameDone: () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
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
    frameLift: (u) => frameLift(u),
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
    motion, // round 11: tools read .jelly(i), set .reduce
    get residents() { return residents; }, // round 14
    time: () => t, // round 14 (tools): the clock the tunnels sway to
    setResidentsShown: (on) => { if (residents?.crowd) residents.crowd.group.visible = on; },
    jellies, nav, scene, camera, house: J1.house, interior: J1.heroInterior, platform: J1.platform, post, renderer,
  };
}

start().catch((e) => {
  console.error(e);
  status('Something went wrong: ' + e.message);
});
