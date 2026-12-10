// Inside the chitin house: inner shell walls, a ceiling that glows with the colours of the roof plates
// (sunlight filtering through the translucent shell), rafters following the plate seams,
// shell furniture, shelves of curios, a glowing basin, a sleeping nest in the side pod and warm
// bioluminescent lamps.
import * as THREE from 'three';
import { buildShell, openingTest } from './carapace.js';
import { materials, planarUV } from '../materials/library.js';
import { rugTexture, plateHalfWidth, pavingTextures, membraneTexture } from '../materials/textures.js';
import { rng, merge, tube, gridGeometry, lerp, clamp, SUN_DIR, finishTexture } from '../util.js';

const TAU = Math.PI * 2;

export function buildChitinInterior(house) {
  const M = materials();
  const R = rng(777);
  const { main, pod, WALL } = house;
  const floorY = main.center.y;
  const group = new THREE.Group(); group.name = 'chitinInterior';
  const lights = [];
  const blockers = [];
  const anim = [];

  /* ---------------- inner shell: glowing plate ceiling + veined walls */
  const tSplit = main.tAtY(2.55);
  const glowTex = plateGlowTexture(main, house.mainPlates, tSplit);
  const veins = (rx, ry) => { const t = membraneTexture(512).clone(); t.repeat.set(rx, ry); t.needsUpdate = true; return t; };
  // the ceiling is dark glossy shell; the plates glow through it where the sun hits them outside
  const ceilMat = new THREE.MeshPhysicalMaterial({
    name: 'innerCeiling', color: new THREE.Color(0.2, 0.12, 0.08), emissiveMap: glowTex, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 0.62,
    bumpMap: veins(28, 6), bumpScale: 2.5, roughness: 0.3, metalness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2, envMapIntensity: 0.25,
  });
  // lower walls: lacquered warm shell with a fine raised vein net
  const wallMat = new THREE.MeshPhysicalMaterial({
    name: 'innerWall', color: new THREE.Color(0.36, 0.21, 0.12), bumpMap: veins(14, 2), bumpScale: 3,
    roughness: 0.32, metalness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.25, iridescence: 0.5, iridescenceThicknessRange: [300, 700],
    emissive: new THREE.Color(0.12, 0.055, 0.025), envMapIntensity: 0.3,
  });
  const inMain = (p) => main.inside(p, 0.02);
  const mainOpenings = [house.door, house.alcove, ...house.mainWindows];
  const ceiling = new THREE.Mesh(buildShell(main, { t0: 0.002, t1: tSplit, off: -WALL, inner: true, nu: 180, nv: 70, uvScale: [1, 1] }), ceilMat);
  const walls = new THREE.Mesh(buildShell(main, { t0: tSplit, t1: 1, off: -WALL, inner: true, openings: mainOpenings, nu: 320, nv: 60, uvScale: [1, 1] }), wallMat);
  const podSplit = pod.tAtY(1.95);
  const podGlow = plateGlowTexture(pod, house.podPlates, podSplit);
  const podMat = ceilMat.clone(); podMat.emissiveMap = podGlow; podMat.bumpMap = veins(16, 4);
  const podCeil = new THREE.Mesh(buildShell(pod, { t0: 0.002, t1: podSplit, off: -WALL, inner: true, skip: inMain, nu: 110, nv: 40, uvScale: [1, 1] }), podMat);
  const podWall = new THREE.Mesh(buildShell(pod, { t0: podSplit, t1: 1, off: -WALL, inner: true, openings: house.podWindows, skip: inMain, nu: 110, nv: 30, uvScale: [1, 1] }), wallMat);
  for (const m of [ceiling, walls, podCeil, podWall]) { m.receiveShadow = true; m.castShadow = false; group.add(m); }

  /* ---------------- rafters following the plate rows and meridians */
  const rafters = [];
  const tEave = house.tEave;
  for (const s0 of [0.17, 0.34, 0.51, 0.68, 0.84]) {
    const t = s0 * tEave + 0.01, pts = [];
    for (let i = 0; i <= 64; i++) pts.push(main.S((i / 64) * TAU, t, -WALL - 0.05));
    pts.pop();
    rafters.push(tube(pts, 0.05 + s0 * 0.03, 128, 6, true));
  }
  const meridians = [0.4, 1.3, 2.4, -0.45, -1.45, -2.45, 3.2];
  for (const th of meridians) {
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const t = lerp(0.015, 0.985, i / 40);
      const p = main.S(th, t, -WALL - 0.06 - Math.sin((i / 40) * Math.PI) * 0.05);
      if (pod.inside(p, -0.1) && p.y - floorY < 3) continue;
      pts.push(p);
    }
    rafters.push(tube(pts, 0.085, 120, 8, false, (t) => 0.75 + t * 0.6));
  }
  // ceiling rose: a ringed boss where the rafters meet
  const crownIn = main.S(0, 0.004, -WALL - 0.1);
  const rose = new THREE.TorusGeometry(0.35, 0.09, 10, 32); rose.rotateX(Math.PI / 2); rose.translate(crownIn.x, crownIn.y - 0.12, crownIn.z);
  rafters.push(rose);
  const rafterMesh = new THREE.Mesh(merge(rafters), M.ribDark); rafterMesh.name = 'rafters'; rafterMesh.castShadow = false; rafterMesh.receiveShadow = true;
  group.add(rafterMesh);

  /* ---------------- floor: polished shell tiles + rug */
  const pave = pavingTextures(1024);
  const floorMat = new THREE.MeshStandardMaterial({ name: 'innerFloor', map: pave.map, normalMap: pave.normal, roughness: 0.38, metalness: 0.05, color: new THREE.Color(1.0, 0.86, 0.72), envMapIntensity: 0.4 });
  const floorShape = (car, grow) => {
    const pts = [];
    for (let i = 0; i < 96; i++) { const th = (i / 96) * TAU, r = car.radiusAt(th, 0.05) + grow; const p = car.local(car.center); pts.push(new THREE.Vector2(car.center.x + Math.sin(th + car.yaw) * r, -(car.center.z + Math.cos(th + car.yaw) * r))); }
    return new THREE.Shape(pts);
  };
  const fl = [floorShape(main, -0.05), floorShape(pod, -0.05)].map((s) => { const g = new THREE.ShapeGeometry(s, 1); g.rotateX(-Math.PI / 2); g.translate(0, floorY + 0.012, 0); return planarUV(g, 1.6); });
  const floor = new THREE.Mesh(merge(fl), floorMat); floor.receiveShadow = true; floor.name = 'innerFloor';
  group.add(floor);
  const rugMat = new THREE.MeshStandardMaterial({ map: rugTexture(512), roughness: 0.95, alphaTest: 0.5, side: THREE.DoubleSide });
  const rug = new THREE.Mesh(new THREE.CircleGeometry(1.75, 64), rugMat); rug.rotation.x = -Math.PI / 2;
  const C = main.center;
  rug.position.set(C.x + 0.15, floorY + 0.025, C.z + 0.35); rug.receiveShadow = true;
  group.add(rug);

  /* ---------------- furniture */
  const fabricTeal = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(0.08, 0.32, 0.34), roughness: 0.85, sheen: 1, sheenColor: new THREE.Color(0.4, 0.8, 0.75), sheenRoughness: 0.5 });
  const fabricPlum = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(0.32, 0.1, 0.22), roughness: 0.85, sheen: 1, sheenColor: new THREE.Color(0.9, 0.5, 0.7), sheenRoughness: 0.5 });
  const fabricGold = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(0.55, 0.36, 0.12), roughness: 0.8, sheen: 1, sheenColor: new THREE.Color(1, 0.8, 0.5), sheenRoughness: 0.5 });
  const nacre = new THREE.MeshPhysicalMaterial({ name: 'nacre', color: new THREE.Color(0.55, 0.4, 0.32), roughness: 0.28, metalness: 0.25, clearcoat: 1, iridescence: 0.8, iridescenceIOR: 1.5, iridescenceThicknessRange: [250, 650], envMapIntensity: 0.5 });

  const at = (th, inset, y = 0) => { const r = main.radiusAt(th, 1.0) - WALL - inset; return new THREE.Vector3(C.x + Math.sin(th) * r, floorY + y, C.z + Math.cos(th) * r); };
  const facing = (th) => th + Math.PI; // rotation.y that faces the centre from a wall position

  // central table: fluted scallop top on a twisted root stem
  const tableP = new THREE.Vector3(C.x + 0.15, floorY, C.z + 0.35);
  group.add(shellTable(tableP, M, nacre));
  blockers.push({ x: tableP.x, z: tableP.z, r: 0.9 });
  // three shell seats around it
  [[-0.6, fabricTeal], [1.35, fabricPlum], [3.4, fabricGold]].forEach(([a, fab]) => {
    const p = tableP.clone().add(new THREE.Vector3(Math.sin(a) * 1.35, 0, Math.cos(a) * 1.35));
    group.add(shellSeat(p, a, M, nacre, fab));
    blockers.push({ x: p.x, z: p.z, r: 0.45 });
  });

  // curved wall shelves between the left windows, with curios
  group.add(wallShelves(main, -1.75, -1.18, [0.85, 1.45, 2.05], WALL, M, nacre, R, anim));
  // workbench at the back-left
  {
    const th = -2.5, p = at(th, 0.55);
    group.add(workbench(p, facing(th), M, nacre, R));
    blockers.push({ x: p.x, z: p.z, r: 0.75 });
  }
  // bioluminescent basin at the back-right
  {
    const th = 2.4, p = at(th, 0.95);
    const b = basin(p, M, nacre);
    group.add(b.group); anim.push(b.update);
    const l = new THREE.PointLight(new THREE.Color(0.3, 1.0, 0.9), 3.0, 6, 2); l.position.copy(p).add(new THREE.Vector3(0, 1.3, 0));
    group.add(l); lights.push(l);
    blockers.push({ x: p.x, z: p.z, r: 0.6 });
  }
  // storage chest by the door
  {
    const th = 0.5, p = at(th, 0.45);
    group.add(chest(p, facing(th), M));
    blockers.push({ x: p.x, z: p.z, r: 0.45 });
  }
  // sleeping nest in the side pod
  {
    const pc = pod.center.clone(), dir = pc.clone().sub(C).setY(0).normalize();
    const p = pc.clone().addScaledVector(dir, 0.35);
    group.add(nest(p, Math.atan2(dir.x, dir.z), fabricPlum, fabricGold, M));
    blockers.push({ x: p.x, z: p.z, r: 1.05 });
    const l = new THREE.PointLight(new THREE.Color(1.0, 0.55, 0.3), 2.0, 4.5, 2); l.position.set(pc.x, floorY + 2.6, pc.z);
    group.add(l); lights.push(l);
    // a small hanging pod over the nest
    group.add(hangingPod(new THREE.Vector3(pc.x, floorY + 3.6, pc.z), 0.9, 0.12, M));
  }
  // potted glow plant inside, by the front-left window
  { const p = at(-0.62, 0.45); group.add(glowPlant(p, R, M, 0.8)); blockers.push({ x: p.x, z: p.z, r: 0.35 }); }

  // the chandelier: a cluster of glowing pods hanging from the crown
  {
    const top = new THREE.Vector3(C.x - 0.1, floorY + 7.6, C.z - 0.2);
    const ch = new THREE.Group(); ch.name = 'chandelier';
    const cords = [];
    const pods = [[0, 3.6, 0, 0.2], [0.45, 3.95, 0.1, 0.13], [-0.4, 4.05, 0.25, 0.14], [0.1, 4.2, -0.45, 0.12], [-0.2, 3.8, -0.3, 0.1]];
    for (const [x, y, z, r] of pods) {
      const p = new THREE.Vector3(C.x + x, floorY + y, C.z + z);
      cords.push(tube([top, top.clone().lerp(p, 0.5).add(new THREE.Vector3(0, 0.1, 0)), p.clone().add(new THREE.Vector3(0, r * 1.2, 0))], 0.008, 12, 4));
      const s = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), M.podSkin); s.scale.set(1, 1.35, 1); s.position.copy(p); ch.add(s);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.75, r * 0.6, 12), M.rib); cap.position.copy(p).add(new THREE.Vector3(0, r * 1.2, 0)); ch.add(cap);
    }
    // a ring frame the pods hang from
    const ring = new THREE.TorusGeometry(0.6, 0.03, 8, 40); ring.rotateX(Math.PI / 2); ring.translate(C.x, floorY + 4.6, C.z);
    cords.push(ring);
    ch.add(new THREE.Mesh(merge(cords), M.metal));
    group.add(ch);
    const l = new THREE.PointLight(new THREE.Color(1.0, 0.58, 0.26), 11, 11, 2); l.position.set(C.x, floorY + 3.5, C.z);
    group.add(l); lights.push(l);
    anim.push((t) => { l.intensity = 11 * (1 + Math.sin(t * 1.3) * 0.04 + Math.sin(t * 3.7) * 0.02); });
  }
  // wall sconces: glowing pods in shell cups between windows
  for (const th of [-0.35, 0.35, 1.25, -1.45, 3.2, -2.45]) {
    if (th === -1.45) continue; // shelves there
    const p = at(th, 0.1, 2.05);
    group.add(sconce(p, th, M));
  }

  return {
    group, lights, blockers,
    blocked: (x, z) => blockers.some((b) => (x - b.x) ** 2 + (z - b.z) ** 2 < b.r * b.r),
    update: (t) => { for (const f of anim) f(t); },
  };
}

/* ======================================================================= pieces */

// the ceiling texture: each roof plate drawn where it sits, coloured like the plate,
// brighter where the low sun hits that plate from outside, with dark overlapping seams
function plateGlowTexture(car, plates, tMax) {
  const W = 2048, H = 1024;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  g.fillStyle = '#1a0f0a'; g.fillRect(0, 0, W, H);
  const sorted = [...plates].sort((a, b) => b.b1 - a.b1); // lower rows first, upper rows on top
  for (const pl of sorted) {
    const n = car.N(pl.a, (pl.b0 + pl.b1) / 2);
    const sun = Math.max(0, n.dot(SUN_DIR)), lit = 0.32 + 0.9 * sun;
    const pts = [];
    const push = (u, v) => { const w = plateHalfWidth(v), th = pl.a + (u - 0.5) * pl.da * w, t = lerp(pl.b0, pl.b1, v); pts.push([((th / TAU) % 1) * W, (t / tMax) * H]); };
    for (let k = 0; k <= 12; k++) push(0, k / 12);
    for (let k = 12; k >= 0; k--) push(1, k / 12);
    const c = pl.color.clone().lerp(new THREE.Color(0.9, 0.55, 0.25), 0.45);
    const cx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
    for (const shift of [-W, 0, W]) {
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x + shift, y) : g.moveTo(x + shift, y)));
      g.closePath();
      const mid = (pl.b0 + pl.b1) / 2 / tMax * H, grad = g.createRadialGradient(cx + shift, mid, 2, cx + shift, mid, ((pl.da / TAU) * W) * 0.8);
      const col = (k) => `rgb(${Math.round(clamp(c.r * k * 1.05, 0, 1) * 255)},${Math.round(clamp(c.g * k * 1.05, 0, 1) * 255)},${Math.round(clamp(c.b * k * 1.05, 0, 1) * 255)})`;
      grad.addColorStop(0, col(lit * 1.3)); grad.addColorStop(0.6, col(lit * 0.7)); grad.addColorStop(1, col(lit * 0.25));
      g.fillStyle = grad; g.fill();
      // fine flutes radiating from the attachment point, like the outside ridges seen against the light
      g.save(); g.clip();
      const ax = ((pl.a / TAU) % 1) * W + shift, ay = (pl.b0 / tMax) * H;
      g.strokeStyle = 'rgba(10,4,2,0.28)'; g.lineWidth = 1.5;
      for (let k = 0; k <= 36; k++) {
        const u = k / 36, th = pl.a + (u - 0.5) * pl.da * 1.2, bx = ((th / TAU) % 1) * W + shift, by = (pl.b1 / tMax) * H;
        g.beginPath(); g.moveTo(ax, ay - 20); g.lineTo(bx, by + 10); g.stroke();
      }
      g.restore();
      g.lineWidth = 6; g.strokeStyle = 'rgba(14,7,3,0.9)'; g.stroke();
    }
  }
  // faint vein lines across everything
  g.globalAlpha = 0.18; g.strokeStyle = '#000';
  const r = rng(5);
  for (let i = 0; i < 260; i++) {
    let x = r() * W, y = r() * H; g.beginPath(); g.moveTo(x, y);
    for (let k = 0; k < 6; k++) { x += (r() - 0.5) * 60; y += (r() - 0.3) * 40; g.lineTo(x, y); }
    g.lineWidth = 1 + r() * 2; g.stroke();
  }
  g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8;
  return t;
}

// fan-shaped fluted scallop shell surface in local space: fan opens toward +y, bulges toward +z
function scallop(radius, flutes = 9, spread = 1.2, depth = 0.25) {
  return gridGeometry(48, 14, (u, v) => {
    const a = (u - 0.5) * 2 * spread, r = 0.06 + v * radius;
    const fl = Math.cos((u - 0.5) * flutes * Math.PI * 2) * 0.035 * radius * v;
    const bulge = Math.sin(v * Math.PI * 0.9) * depth * radius * Math.cos((u - 0.5) * Math.PI * 0.9);
    return new THREE.Vector3(Math.sin(a) * r, Math.cos(a) * r, bulge + fl);
  });
}

function shellTable(p, M, nacre) {
  const g = new THREE.Group();
  const top = gridGeometry(64, 6, (u, v) => {
    const a = u * TAU, r = v * (0.78 + Math.cos(a * 14) * 0.025), y = 0.74 + Math.sin(v * Math.PI * 0.5) * 0.0 - v * v * 0.04;
    return new THREE.Vector3(Math.sin(a) * r, y, Math.cos(a) * r);
  }, { flip: false, closeU: true });
  const edge = new THREE.TorusGeometry(0.79, 0.035, 8, 64); edge.rotateX(Math.PI / 2); edge.translate(0, 0.7, 0);
  const under = new THREE.CylinderGeometry(0.78, 0.6, 0.06, 48); under.translate(0, 0.69, 0);
  const lacquer = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(0.28, 0.15, 0.07), roughness: 0.22, metalness: 0.6, clearcoat: 1, clearcoatRoughness: 0.08, iridescence: 0.8, iridescenceThicknessRange: [300, 700], envMapIntensity: 0.6 });
  const topM = new THREE.Mesh(merge([top, under]), lacquer); topM.castShadow = topM.receiveShadow = true;
  const stem = [];
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU, pts = [];
    for (let i = 0; i <= 6; i++) { const f = i / 6, rr = 0.12 + (1 - f) ** 3 * 0.42; pts.push(new THREE.Vector3(Math.sin(a + f * 1.8) * rr, f * 0.68, Math.cos(a + f * 1.8) * rr)); }
    stem.push(tube(pts, 0.06, 20, 6, false, (t) => 1.2 - t * 0.4));
  }
  stem.push(edge);
  const stemM = new THREE.Mesh(merge(stem), M.rib); stemM.castShadow = true;
  // a bowl of glowing fruit and a cup on top
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.18, 20, 10, 0, TAU, Math.PI / 2, Math.PI / 2), nacre); bowl.position.y = 0.92; bowl.scale.y = 0.6; bowl.rotation.x = Math.PI;
  g.add(topM, stemM, bowl);
  for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 8), i % 2 ? M.glowPink : M.podSkin); f.position.set(Math.sin(i * 1.7) * 0.07, 0.84, Math.cos(i * 1.7) * 0.07); g.add(f); }
  const cup = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.05, 0], [0.06, 0.04], [0.055, 0.11], [0.05, 0.11]].map(([x, y]) => new THREE.Vector2(x, y)), 16), M.rib);
  cup.position.set(0.42, 0.75, -0.2); g.add(cup);
  g.position.copy(p);
  return g;
}

function shellSeat(p, a, M, nacre, fabric) {
  const g = new THREE.Group();
  const back = new THREE.Mesh(scallop(0.85, 11, 1.05, 0.3), nacre); back.castShadow = true; back.receiveShadow = true;
  // rolled rim along the fan edge
  { const pts = []; for (let i = 0; i <= 40; i++) { const a = (i / 40 - 0.5) * 2 * 1.05, r = 0.06 + 0.85, fl = Math.cos((i / 40 - 0.5) * 11 * Math.PI * 2) * 0.035 * 0.85;
      pts.push(new THREE.Vector3(Math.sin(a) * r, Math.cos(a) * r, -(Math.sin(Math.PI * 0.9) * 0.3 * 0.85 * Math.cos((i / 40 - 0.5) * Math.PI * 0.9) + fl))); }
    const rim = new THREE.Mesh(tube(pts, 0.025, 80, 6), M.rib); rim.position.set(0, 0.3, -0.22); rim.rotation.x = -0.25; g.add(rim); }
  back.material = nacre; back.geometry.computeVertexNormals();
  back.position.set(0, 0.3, -0.22); back.rotation.x = -0.25;
  const backMat = back.material; backMat.side = THREE.DoubleSide;
  const baseG = new THREE.CylinderGeometry(0.34, 0.4, 0.3, 24); baseG.translate(0, 0.15, 0);
  const base = new THREE.Mesh(baseG, M.rib); base.castShadow = true;
  const cush = new THREE.Mesh(new THREE.SphereGeometry(0.38, 24, 14), fabric); cush.scale.set(1, 0.32, 0.95); cush.position.y = 0.36; cush.castShadow = true;
  g.add(back, base, cush);
  back.scale.z = -1; // concave side toward the sitter
  // local -z (the backrest side) points away from the table
  g.position.copy(p); g.rotation.y = a + Math.PI;
  return g;
}

function wallShelves(car, th0, th1, heights, WALL, M, nacre, R, anim) {
  const g = new THREE.Group(); g.name = 'shelves';
  const fy = car.center.y, slabs = [], brackets = [];
  const items = [];
  for (const h of heights) {
    const rIn = car.radiusAt((th0 + th1) / 2, h) - WALL - 0.02;
    const slab = gridGeometry(40, 1, (u, v) => {
      const th = lerp(th0, th1, u), r = car.radiusAt(th, h) - WALL - 0.02 - v * 0.34;
      return new THREE.Vector3(car.center.x + Math.sin(th) * r, fy + h, car.center.z + Math.cos(th) * r);
    }, { flip: true });
    const thick = slab.clone(); thick.translate(0, -0.04, 0);
    const flip = thick.index.array; for (let i = 0; i < flip.length; i += 3) { const t = flip[i + 1]; flip[i + 1] = flip[i + 2]; flip[i + 2] = t; }
    thick.computeVertexNormals();
    slabs.push(slab, thick);
    // front lip
    const lip = []; for (let i = 0; i <= 20; i++) { const th = lerp(th0, th1, i / 20), r = car.radiusAt(th, h) - WALL - 0.36; lip.push(new THREE.Vector3(car.center.x + Math.sin(th) * r, fy + h - 0.02, car.center.z + Math.cos(th) * r)); }
    brackets.push(tube(lip, 0.03, 40, 6));
    // curly brackets under each end
    for (const th of [th0 + 0.05, th1 - 0.05]) {
      const r0 = car.radiusAt(th, h) - WALL - 0.02, pts = [];
      for (let i = 0; i <= 8; i++) { const f = i / 8, a = f * Math.PI * 1.2, rr = r0 - Math.sin(a) * 0.22, y = h - 0.05 - (1 - Math.cos(a)) * 0.15; pts.push(new THREE.Vector3(car.center.x + Math.sin(th) * rr, fy + y, car.center.z + Math.cos(th) * rr)); }
      brackets.push(tube(pts, 0.025, 16, 5, false, (t) => 1.2 - t * 0.6));
    }
    // items on this shelf
    let th = th0 + 0.06;
    while (th < th1 - 0.06) {
      const r = car.radiusAt(th, h) - WALL - 0.2, p = new THREE.Vector3(car.center.x + Math.sin(th) * r, fy + h, car.center.z + Math.cos(th) * r);
      const k = R();
      let m;
      if (k < 0.3) { // glowing jar
        const jar = new THREE.Group();
        const glassM = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.07, 0], [0.08, 0.04], [0.08, 0.16], [0.05, 0.2], [0.05, 0.23], [0, 0.23]].map(([x, y]) => new THREE.Vector2(x, y)), 14), M.glass);
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), R() < 0.5 ? M.glowTeal : M.glowPink); core.position.y = 0.09;
        jar.add(glassM, core); m = jar;
      } else if (k < 0.55) { // coiled shell
        m = new THREE.Mesh(coil(0.09 + R() * 0.04), nacre);
      } else if (k < 0.75) { // stacked scroll-tablets
        m = new THREE.Group();
        for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.13), i % 2 ? M.plank : M.rib); b.position.y = 0.02 + i * 0.045; b.rotation.y = (R() - 0.5) * 0.4; m.add(b); }
      } else { // crystal
        m = new THREE.Mesh(new THREE.OctahedronGeometry(0.06 + R() * 0.03, 0), R() < 0.5 ? M.glowTeal : M.glowWarm); m.scale.y = 1.8; m.position.y = 0.08;
      }
      const holder = new THREE.Group(); holder.add(m); holder.position.copy(p); holder.rotation.y = th + Math.PI;
      items.push(holder);
      th += 0.07 + R() * 0.07;
    }
  }
  const sm = new THREE.Mesh(merge(slabs), M.plank); sm.castShadow = sm.receiveShadow = true;
  const bm = new THREE.Mesh(merge(brackets), M.rib);
  g.add(sm, bm, ...items);
  return g;
}

function coil(s) {
  // a spiral seashell
  const pts = [];
  for (let i = 0; i <= 40; i++) { const f = i / 40, a = f * Math.PI * 5, r = s * (1 - f * 0.9); pts.push(new THREE.Vector3(Math.cos(a) * r, s * 0.6 + f * s * 0.9, Math.sin(a) * r)); }
  return tube(pts, s * 0.35, 60, 8, false, (t) => Math.max(0.08, 1 - t));
}

function workbench(p, rotY, M, nacre, R) {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.7), M.plank); top.position.y = 0.86; top.castShadow = top.receiveShadow = true;
  const legs = [];
  for (const [x, z] of [[-0.65, -0.28], [0.65, -0.28], [-0.65, 0.28], [0.65, 0.28]]) legs.push(tube([new THREE.Vector3(x * 1.05, 0, z * 1.1), new THREE.Vector3(x, 0.45, z), new THREE.Vector3(x * 0.98, 0.84, z)], 0.04, 10, 6, false, (t) => 1.3 - t * 0.4));
  const lower = new THREE.BoxGeometry(1.3, 0.04, 0.5); lower.translate(0, 0.3, 0); legs.push(lower);
  const lm = new THREE.Mesh(merge(legs), M.rib); lm.castShadow = true;
  g.add(top, lm);
  // tools and bits: a lens on a stand, shell fragments, a lamp pod
  const lens = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.015, 8, 24), M.metal); lens.position.set(-0.4, 1.15, 0); lens.rotation.y = 0.5;
  const lensG = new THREE.Mesh(new THREE.CircleGeometry(0.1, 20), M.glass); lensG.position.copy(lens.position); lensG.rotation.y = 0.5;
  const stand = new THREE.Mesh(tube([new THREE.Vector3(-0.4, 0.9, 0), new THREE.Vector3(-0.42, 1.0, 0.02), new THREE.Vector3(-0.4, 1.05, 0)], 0.012, 6, 4), M.metal);
  g.add(lens, lensG, stand);
  for (let i = 0; i < 5; i++) {
    const f = new THREE.Mesh(scallop(0.12 + R() * 0.06, 7, 0.9, 0.2), nacre); f.position.set(0.05 + R() * 0.5, 0.91, (R() - 0.5) * 0.4); f.rotation.set(-Math.PI / 2 + 0.1, 0, R() * TAU); g.add(f);
  }
  const pod = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), M.podSkin); pod.position.set(0.6, 1.0, -0.2); pod.scale.y = 1.3; g.add(pod);
  const l = new THREE.PointLight(new THREE.Color(1, 0.6, 0.3), 0.8, 2.5, 2); l.position.set(0.6, 1.2, -0.1); g.add(l);
  g.position.copy(p); g.rotation.y = rotY;
  return g;
}

function basin(p, M, nacre) {
  const g = new THREE.Group();
  const prof = [[0, 0], [0.32, 0], [0.34, 0.05], [0.14, 0.12], [0.1, 0.5], [0.16, 0.62], [0.52, 0.8], [0.58, 0.9], [0.55, 0.93], [0.47, 0.85], [0, 0.82]].map(([x, y]) => new THREE.Vector2(x, y));
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(prof, 40), nacre); bowl.castShadow = true; bowl.receiveShadow = true;
  const liquidMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color(0.05, 0.7, 0.6), emissiveIntensity: 1.3, roughness: 0.05 });
  const liquid = new THREE.Mesh(new THREE.CircleGeometry(0.5, 40), liquidMat); liquid.rotation.x = -Math.PI / 2; liquid.position.y = 0.87;
  g.add(bowl, liquid);
  const motes = [];
  for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), M.glowTeal); g.add(m); motes.push(m); }
  g.position.copy(p);
  return {
    group: g,
    update: (t) => {
      liquidMat.emissiveIntensity = 1.2 + Math.sin(t * 1.7) * 0.25;
      motes.forEach((m, i) => { const a = t * 0.4 + i * 0.8; m.position.set(Math.cos(a) * 0.3, 1.0 + ((t * 0.15 + i * 0.13) % 1) * 0.9, Math.sin(a) * 0.3); });
    },
  };
}

function chest(p, rotY, M) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.45, 0.5), M.plank); body.position.y = 0.225; body.castShadow = body.receiveShadow = true;
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.85, 20, 1, false, 0, Math.PI), M.plank); lid.rotation.z = Math.PI / 2; lid.position.y = 0.45; lid.castShadow = true;
  const bands = [];
  for (const x of [-0.32, 0.32]) { const b = new THREE.TorusGeometry(0.255, 0.025, 6, 20, Math.PI); b.rotateY(Math.PI / 2); b.translate(x, 0.45, 0); bands.push(b); const s = new THREE.BoxGeometry(0.05, 0.46, 0.52); s.translate(x, 0.225, 0); bands.push(s); }
  g.add(body, lid, new THREE.Mesh(merge(bands), M.rib));
  g.position.copy(p); g.rotation.y = rotY;
  return g;
}

function nest(p, rotY, fabA, fabB, M) {
  const g = new THREE.Group();
  const prof = [[0, 0.05], [0.9, 0.05], [1.05, 0.2], [1.12, 0.42], [1.05, 0.55], [0.95, 0.52], [0.9, 0.4], [0, 0.32]].map(([x, y]) => new THREE.Vector2(x, y));
  const shell = new THREE.Mesh(new THREE.LatheGeometry(prof, 48), M.bodyFine); shell.castShadow = shell.receiveShadow = true;
  const rim = new THREE.TorusGeometry(1.0, 0.07, 8, 48); rim.rotateX(Math.PI / 2); rim.translate(0, 0.54, 0);
  const rimM = new THREE.Mesh(rim, M.rib);
  const mattress = new THREE.Mesh(new THREE.SphereGeometry(0.92, 32, 16), fabA); mattress.scale.set(1, 0.18, 1); mattress.position.y = 0.4; mattress.receiveShadow = true;
  const blanket = new THREE.Mesh(new THREE.SphereGeometry(0.7, 28, 14, 0, TAU, 0, Math.PI / 2), fabB); blanket.scale.set(1.05, 0.2, 0.8); blanket.position.set(0, 0.45, -0.15);
  const pil1 = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 12), fabB); pil1.scale.set(1, 0.42, 0.65); pil1.position.set(-0.3, 0.55, 0.55);
  const pil2 = pil1.clone(); pil2.material = fabA; pil2.position.set(0.32, 0.55, 0.5);
  g.add(shell, rimM, mattress, blanket, pil1, pil2);
  g.position.copy(p); g.rotation.y = rotY;
  return g;
}

function hangingPod(p, cordLen, r, M) {
  const g = new THREE.Group();
  const cord = new THREE.Mesh(tube([p.clone().add(new THREE.Vector3(0, cordLen, 0)), p.clone().add(new THREE.Vector3(0, r * 1.2, 0))], 0.008, 4, 4), M.metal);
  const s = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), M.podSkin); s.scale.set(1, 1.35, 1); s.position.copy(p);
  g.add(cord, s);
  return g;
}

function sconce(p, th, M) {
  const g = new THREE.Group();
  const cup = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 10, 0, TAU, Math.PI * 0.45, Math.PI * 0.55), M.rib); cup.castShadow = false;
  const pod = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), M.podSkin); pod.scale.y = 1.4; pod.position.y = 0.06;
  g.add(cup, pod);
  g.position.copy(p); g.rotation.y = th;
  return g;
}

export function glowPlant(p, R, M, s = 1) {
  // a squat shell pot with curling glow-tipped fronds
  const g = new THREE.Group();
  const prof = [[0, 0], [0.18, 0], [0.24, 0.12], [0.26, 0.3], [0.22, 0.36], [0.2, 0.33], [0, 0.3]].map(([x, y]) => new THREE.Vector2(x * s, y * s));
  const pot = new THREE.Mesh(new THREE.LatheGeometry(prof, 24), M.rib); pot.castShadow = true;
  g.add(pot);
  const stalks = [], tips = [];
  const n = 5 + Math.floor(R() * 4);
  for (let i = 0; i < n; i++) {
    const a = R() * TAU, h = (0.5 + R() * 0.6) * s, lean = (0.1 + R() * 0.25) * s, pts = [];
    for (let k = 0; k <= 6; k++) { const f = k / 6; pts.push(new THREE.Vector3(Math.cos(a) * lean * f * f + Math.cos(a) * 0.05 * s, 0.3 * s + f * h, Math.sin(a) * lean * f * f + Math.sin(a) * 0.05 * s)); }
    // curl at the top
    const last = pts[pts.length - 1];
    pts.push(last.clone().add(new THREE.Vector3(Math.cos(a) * 0.08 * s, 0.03 * s, Math.sin(a) * 0.08 * s)));
    stalks.push(tube(pts, 0.018 * s, 24, 5, false, (t) => 1.2 - t * 0.7));
    const tip = new THREE.SphereGeometry(0.045 * s * (0.7 + R() * 0.6), 10, 8); const e = pts[pts.length - 1]; tip.translate(e.x, e.y, e.z); tips.push(tip);
  }
  const plantMat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.12, 0.3, 0.22), roughness: 0.6, emissive: new THREE.Color(0.02, 0.12, 0.1) });
  const sm = new THREE.Mesh(merge(stalks), plantMat); sm.castShadow = true;
  const tm = new THREE.Mesh(merge(tips), R() < 0.5 ? M.glowTeal : M.glowPink);
  g.add(sm, tm);
  g.position.copy(p);
  return g;
}
