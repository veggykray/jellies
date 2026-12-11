// Inside the chitin house: inner shell walls, a ceiling that glows with the colours of the roof plates
// (sunlight filtering through the translucent shell), rafters following the plate seams,
// shell furniture, shelves of curios, a glowing basin, a sleeping nest in the side pod and warm
// bioluminescent lamps.
import * as THREE from 'three';
import { buildShell, openingTest } from './carapace.js';
import { materials, planarUV, GLOW, HALO } from '../materials/library.js';
import { rugTexture, plateHalfWidth, pavingTextures, membraneTexture, shellWallTextures } from '../materials/textures.js';
import { chitinBed, seatCushion, pillowGeometry, softBoxEquator, FABRICS } from './softFurnishings.js';
import { newBag, bagMeshes, seedPod, shellPotGeometry } from '../props.js';
import { plateColor, fakeFilm } from '../materials/chitin.js';
import { dynamic, bakeStatic, GlowSprites } from '../optimize.js';
import { rng, merge, tube, gridGeometry, lerp, clamp, SUN_DIR, finishTexture } from '../util.js';

const TAU = Math.PI * 2;

export function buildChitinInterior(house) {
  const M = materials();
  const R = rng(777);
  const { main, pod, WALL } = house;
  const floorY = main.center.y;
  const group = new THREE.Group(); group.name = 'chitinInterior';
  // Only TWO real lights inside (the chandelier and the sleeping-pod lamp). Every other lamp is an
  // emissive bulb + a glow halo. The lights live outside `group` so hiding the interior (when you're
  // far away) doesn't change the light count, which would force every shader to recompile.
  const lights = [];
  const lightsGroup = new THREE.Group(); lightsGroup.name = 'interiorLights';
  const glows = new GlowSprites(48);
  const blockers = [];
  const anim = [];

  /* ---------------- inner shell: glowing plate ceiling + veined walls */
  const tSplit = main.tAtY(2.55);
  const glowTex = plateGlowTexture(main, house.mainPlates, tSplit);
  const veins = (rx, ry) => { const t = membraneTexture(512).clone(); t.repeat.set(rx, ry); t.needsUpdate = true; return t; };
  // the ceiling is dark glossy shell; the plates glow through it where the sun hits them outside
  const ceilMat = new THREE.MeshStandardMaterial({
    name: 'innerCeiling', color: new THREE.Color(0.2, 0.12, 0.08), emissiveMap: glowTex, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: GLOW.shell * 1.2,
    bumpMap: veins(28, 6), bumpScale: 2.5, roughness: 0.24, metalness: 0.3, envMapIntensity: 0.35,
  });
  // lower walls: rows of overlapping inner shell plates with growth lines, a glowing vein lace
  // (teal and amber) and thin-film shimmer on the lacquer
  const WT = shellWallTextures(1024, 512, { cols: 8, rows: 3 });
  const wallTex = (t, rx) => { const c = t.clone(); c.repeat.set(rx, 1); c.needsUpdate = true; return c; };
  const wallParams = {
    name: 'innerWall', color: new THREE.Color(0.62, 0.44, 0.34), normalScale: new THREE.Vector2(1.4, 1.4),
    emissive: new THREE.Color(1, 1, 1), emissiveIntensity: GLOW.shell * 1.5, roughness: 0.28, metalness: 0.3, envMapIntensity: 0.4,
  };
  const wallMat = fakeFilm(new THREE.MeshStandardMaterial({ ...wallParams, map: wallTex(WT.map, 3), normalMap: wallTex(WT.normal, 3), emissiveMap: wallTex(WT.emissive, 3) }), 0.7, { phase: 0.55 });
  const podWallMat = fakeFilm(new THREE.MeshStandardMaterial({ ...wallParams, map: wallTex(WT.map, 2), normalMap: wallTex(WT.normal, 2), emissiveMap: wallTex(WT.emissive, 2) }), 0.7, { phase: 0.55 });
  const inMain = (p) => main.inside(p, 0.02);
  const mainOpenings = [house.door, house.alcove, ...house.mainWindows];
  // recessed glowing niches cut into the wall: [azimuth, half-width (m), sill height, top height]
  const NICHES = [[1.1, 0.3, 0.95, 1.95], [-0.64, 0.24, 1.25, 2.1], [-2.27, 0.27, 1.2, 2.15], [3.02, 0.2, 0.7, 1.55]];
  const nicheTest = NICHES.map(([th, w, y0, y1]) => (p) => {
    const L = main.local(p); let d = L.th - th; d = Math.atan2(Math.sin(d), Math.cos(d));
    const sArc = d * main.radiusAt(th, (y0 + y1) / 2), spring = y1 - w;
    if (Math.abs(sArc) > w || L.y < y0) return false;
    return L.y < spring || (L.y - spring) ** 2 + sArc ** 2 < w * w;
  });
  const ceiling = new THREE.Mesh(buildShell(main, { t0: 0.002, t1: tSplit, off: -WALL, inner: true, nu: 128, nv: 48, uvScale: [1, 1] }), ceilMat);
  const walls = new THREE.Mesh(buildShell(main, { t0: tSplit, t1: 1, off: -WALL, inner: true, openings: mainOpenings, skip: (c) => nicheTest.some((f) => f(c)), nu: 280, nv: 60, uvScale: [1, 1] }), wallMat);
  const podSplit = pod.tAtY(1.95);
  const podGlow = plateGlowTexture(pod, house.podPlates, podSplit);
  const podMat = ceilMat.clone(); podMat.emissiveMap = podGlow; podMat.bumpMap = veins(16, 4);
  const podCeil = new THREE.Mesh(buildShell(pod, { t0: 0.002, t1: podSplit, off: -WALL, inner: true, skip: inMain, nu: 80, nv: 30, uvScale: [1, 1] }), podMat);
  const podWall = new THREE.Mesh(buildShell(pod, { t0: podSplit, t1: 1, off: -WALL, inner: true, openings: house.podWindows, skip: inMain, nu: 90, nv: 24, uvScale: [1, 1] }), podWallMat);
  for (const m of [ceiling, walls, podCeil, podWall]) { m.receiveShadow = true; m.castShadow = false; group.add(m); }

  /* ---------------- rafters following the plate rows and meridians */
  const rafters = [];
  const tEave = house.tEave;
  for (const s0 of [0.17, 0.34, 0.51, 0.68, 0.84]) {
    const t = s0 * tEave + 0.01, pts = [];
    for (let i = 0; i <= 64; i++) pts.push(main.S((i / 64) * TAU, t, -WALL - 0.05));
    pts.pop();
    rafters.push(tube(pts, 0.05 + s0 * 0.03, 96, 6, true));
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
    rafters.push(tube(pts, 0.085, 72, 8, false, (t) => 0.75 + t * 0.6));
  }
  // ceiling rose: a ringed boss where the rafters meet
  const crownIn = main.S(0, 0.004, -WALL - 0.1);
  const rose = new THREE.TorusGeometry(0.35, 0.09, 10, 32); rose.rotateX(Math.PI / 2); rose.translate(crownIn.x, crownIn.y - 0.12, crownIn.z);
  rafters.push(rose);
  const rafterMesh = new THREE.Mesh(merge(rafters), M.ribDark); rafterMesh.name = 'rafters'; rafterMesh.castShadow = false; rafterMesh.receiveShadow = true;
  group.add(rafterMesh);

  /* ---------------- structural wall ribs rising from flared feet up into the ceiling rafters,
     a cornice where wall meets ceiling, a skirting rib, and the recessed glowing niches */
  {
    const ribs = [], fine = [], glow = [];
    const opTests = mainOpenings.map((op) => ({ op, f: openingTest(op), R0: main.radiusAt(op.th, op.type === 'round' ? op.y : op.spring) }));
    const blockedAt = (th, y, margin) => {
      for (const { op, f, R0 } of opTests) {
        let d = th - op.th; d = Math.atan2(Math.sin(d), Math.cos(d));
        const sA = d * R0;
        for (const ds of [-margin, 0, margin]) if (f(sA + ds, y) || f(sA, y + ds) || f(sA, y - ds)) return true;
      }
      for (const [nth, w, y0, y1] of NICHES) { let d = th - nth; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d * 4.5) < w + margin && y > y0 - margin && y < y1 + margin) return true; }
      return false;
    };
    const ribThs = [];
    for (let k = 0; k < 26; k++) ribThs.push(-Math.PI + (k / 26) * TAU + 0.06);
    for (const [k, th] of ribThs.entries()) {
      const yTop = k % 2 === 0 ? 4.6 : 2.62;
      // collect runs of the rib that are clear of openings; skip the pod side low down
      let run = [];
      const flush = () => { if (run.length > 3) ribs.push(tube(run, 0.075, run.length * 2, 7, false, (t) => 0.75 + 0.35 * Math.sin(t * Math.PI) + 0.4 * Math.max(0, 1 - t * 6))); run = []; };
      for (let i = 0; i <= 56; i++) {
        const y = lerp(0.02, yTop, i / 56), t = main.tAtY(y), p = main.S(th, t, -WALL - 0.045 - (y > 2.6 ? 0.02 : 0));
        if (blockedAt(th, y, 0.12) || pod.inside(p, -0.25)) { flush(); continue; }
        run.push(p);
      }
      flush();
      // a thin twin rib beside each main rib (the "growth line" of the plate seam)
      const run2 = [];
      for (let i = 0; i <= 30; i++) { const y = lerp(0.05, 2.5, i / 30), th2 = th + 0.045, p = main.S(th2, main.tAtY(y), -WALL - 0.02); if (blockedAt(th2, y, 0.1) || pod.inside(p, -0.25)) break; run2.push(p); }
      if (run2.length > 3) fine.push(tube(run2, 0.02, run2.length * 2, 5));
      // flared foot
      const f0 = main.S(th, main.tAtY(0.02), -WALL - 0.05);
      if (!blockedAt(th, 0.3, 0.12) && !pod.inside(f0, -0.25)) {
        const foot = new THREE.SphereGeometry(0.13, 14, 8, 0, TAU, 0, Math.PI / 2); foot.scale(1, 0.9, 0.7); foot.rotateY(th); foot.translate(f0.x, f0.y, f0.z); ribs.push(foot);
        // glowing node where the rib meets the floor vein
        if (Math.round((th + 4) * 10) % 3 === 0) { const s2 = new THREE.SphereGeometry(0.03, 8, 6); const q = main.S(th, main.tAtY(0.55), -WALL - 0.13); s2.translate(q.x, q.y, q.z); glow.push(s2); }
      }
    }
    // cornice + skirting following the wall, broken at openings
    for (const [y, r, off] of [[2.58, 0.07, -0.06], [2.48, 0.035, -0.03], [0.06, 0.06, -0.04]]) {
      let run = [];
      const flush = () => { if (run.length > 3) fine.push(tube(run, r, run.length * 2, 6)); run = []; };
      for (let i = 0; i <= 300; i++) {
        const th = -Math.PI + (i / 300) * TAU, p = main.S(th, main.tAtY(y), -WALL + off);
        if (blockedAt(th, y, 0.08) || pod.inside(p, -0.2)) { flush(); continue; }
        run.push(p);
      }
      flush();
    }
    // the niches: a dished glowing pocket behind each cut, a rolled frame, a sill and a little treasure
    const nicheMat = fakeFilm(new THREE.MeshStandardMaterial({ name: 'nicheLining', color: new THREE.Color(0.35, 0.2, 0.15), roughness: 0.25, metalness: 0.2,
      emissive: new THREE.Color(1, 1, 1), emissiveMap: wallTex(WT.emissive, 2), emissiveIntensity: GLOW.lamp, side: THREE.DoubleSide }), 0.9);
    const pockets = [];
    NICHES.forEach(([th, w, y0, y1], k) => {
      const Rm = main.radiusAt(th, (y0 + y1) / 2), spring = y1 - w;
      const topAt = (sA) => spring + Math.sqrt(Math.max(0, w * w - sA * sA));
      pockets.push(gridGeometry(24, 24, (u, v) => {
        const sA = (u - 0.5) * 2 * w * 0.995, y = lerp(y0, topAt(sA), v), dep = Math.pow(Math.sin(u * Math.PI) * Math.sin(v * Math.PI), 0.45);
        return main.S(th + sA / Rm, main.tAtY(y), -WALL + 0.17 * dep);
      }, { flip: true, uvScale: [1, 1] }));
      const pts = [];
      for (let i = 0; i <= 60; i++) {
        const f = i / 60; let sA, y;
        if (f < 0.2) { sA = -w; y = lerp(y0, spring, f / 0.2); } else if (f < 0.8) { const a = Math.PI - ((f - 0.2) / 0.6) * Math.PI; sA = Math.cos(a) * w; y = spring + Math.sin(a) * w; } else { sA = w; y = lerp(spring, y0, (f - 0.8) / 0.2); }
        pts.push(main.S(th + sA / Rm, main.tAtY(y), -WALL - 0.03));
      }
      pts.push(pts[0].clone());
      ribs.push(tube(pts, 0.045, 120, 8));
      // sill lip
      const sill = []; for (let i = 0; i <= 10; i++) { const sA = lerp(-w - 0.06, w + 0.06, i / 10); sill.push(main.S(th + sA / Rm, main.tAtY(y0 - 0.02), -WALL - 0.07)); }
      ribs.push(tube(sill, 0.04, 20, 6));
      // contents: a glowing crystal cluster, a coiled shell, or a pod lamp
      const c = main.S(th, main.tAtY(y0 + 0.02), -WALL + 0.04);
      if (k % 2 === 0) {
        for (let i = 0; i < 4; i++) { const o = new THREE.OctahedronGeometry(0.05 + i * 0.012, 0); o.scale(1, 2.2, 1); o.rotateZ((i - 1.5) * 0.25); o.translate(c.x + (i - 1.5) * 0.06, c.y + 0.1 + i * 0.01, c.z); glow.push(o); }
      } else {
        const s2 = new THREE.SphereGeometry(0.09, 16, 12); s2.scale(1, 1.35, 1); s2.translate(c.x, c.y + 0.13, c.z); glow.push(s2);
      }
    });
    const ribMat = M.lacquer;
    const rm = new THREE.Mesh(merge(ribs), ribMat); rm.name = 'wallRibs'; rm.receiveShadow = true;
    const fm = new THREE.Mesh(merge(fine), M.rib); fm.receiveShadow = true;
    const nm = new THREE.Mesh(merge(pockets), nicheMat); nm.name = 'niches';
    const gm = new THREE.Mesh(merge(glow), M.glowTeal);
    group.add(rm, fm, nm, gm);
  }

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
  const nacre = M.nacreLight;

  const at = (th, inset, y = 0) => { const r = main.radiusAt(th, 1.0) - WALL - inset; return new THREE.Vector3(C.x + Math.sin(th) * r, floorY + y, C.z + Math.cos(th) * r); };
  const facing = (th) => th + Math.PI; // rotation.y that faces the centre from a wall position

  // central table: fluted scallop top on a twisted root stem
  const tableP = new THREE.Vector3(C.x + 0.15, floorY, C.z + 0.35);
  group.add(shellTable(tableP, M, nacre));
  blockers.push({ x: tableP.x, z: tableP.z, r: 0.9 });
  // three shell seats around it
  const F = FABRICS();
  [[-0.6, F.teal, F.plum], [1.35, F.plum, F.gold], [3.4, F.gold, F.teal]].forEach(([a, fab, fab2]) => {
    const p = tableP.clone().add(new THREE.Vector3(Math.sin(a) * 1.35, 0, Math.cos(a) * 1.35));
    group.add(shellSeat(p, a, M, nacre, fab, fab2, F));
    blockers.push({ x: p.x, z: p.z, r: 0.45 });
  });

  // curved wall shelves between the left windows, with curios
  group.add(wallShelves(main, -1.75, -1.18, [0.85, 1.45, 2.05], WALL, M, nacre, R, anim));
  // workbench at the back-left
  {
    const th = -2.5, p = at(th, 0.55);
    const wb = workbench(p, facing(th), M, nacre, R);
    group.add(wb);
    wb.updateMatrixWorld(true);
    glows.add(new THREE.Vector3(0.6, 1.0, -0.2).applyMatrix4(wb.matrixWorld), new THREE.Color(1.0, 0.6, 0.3), 0.5, 0.9);
    blockers.push({ x: p.x, z: p.z, r: 0.75 });
  }
  // bioluminescent basin at the back-right
  {
    const th = 2.4, p = at(th, 0.95);
    const b = basin(p, M, nacre);
    group.add(b.group); anim.push(b.update);
    const gi = glows.add(p.clone().add(new THREE.Vector3(0, 1.05, 0)), new THREE.Color(0.25, 1.0, 0.85), 1.1, 0.55);
    anim.push((t) => glows.setStrength(gi, 0.5 + Math.sin(t * 1.7) * 0.08));
    blockers.push({ x: p.x, z: p.z, r: 0.6 });
  }
  // storage chest by the door
  {
    const th = 0.5, p = at(th, 0.45);
    const bag = newBag();
    seedPod(bag, p, 0.85, R, { rotY: 0.4, glow: 'glowW' });
    seedPod(bag, at(th + 0.16, 0.35), 0.6, R, { rotY: 1.2, glow: 'glowT' });
    group.add(bagMeshes(bag, 'storagePods'));
    blockers.push({ x: p.x, z: p.z, r: 0.5 });
  }
  // sleeping nest in the side pod
  {
    const pc = pod.center.clone(), dir = pc.clone().sub(C).setY(0).normalize();
    const p = pc.clone().addScaledVector(dir, 0.35);
    const bed = chitinBed({ seed: 9 });
    const pb = pc.clone().addScaledVector(dir, 0.3);
    bed.group.position.copy(pb); bed.group.rotation.y = Math.atan2(dir.x, dir.z);
    group.add(bed.group); anim.push(bed.update);
    for (const f of [-0.7, 0, 0.7]) { const q = pb.clone().addScaledVector(dir, f); blockers.push({ x: q.x, z: q.z, r: 0.85 }); }
    // real light #2: warm lamp over the sleeping nest (stands in for the bedside and hood lights too)
    const l = new THREE.PointLight(new THREE.Color(1.0, 0.55, 0.35), 1.5, 4.8, 2); l.position.set(pc.x, floorY + 2.9, pc.z);
    lightsGroup.add(l); lights.push(l);
    // a small hanging pod over the nest
    group.add(hangingPod(new THREE.Vector3(pc.x, floorY + 3.6, pc.z), 0.9, 0.12, M));
    glows.add(new THREE.Vector3(pc.x, floorY + 3.6, pc.z), new THREE.Color(1.0, 0.6, 0.3), 0.45, 0.8);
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
    // real light #1: the chandelier lights the main room
    const l = new THREE.PointLight(new THREE.Color(1.0, 0.58, 0.26), 11.5, 11, 2); l.position.set(C.x, floorY + 3.5, C.z);
    lightsGroup.add(l); lights.push(l);
    for (const [x, y, z, r] of pods) glows.add(new THREE.Vector3(C.x + x, floorY + y, C.z + z), new THREE.Color(1.0, 0.6, 0.3), r * 3.2, 0.7);
    anim.push((t) => { l.intensity = 11.5 * (1 + Math.sin(t * 1.3) * 0.04 + Math.sin(t * 3.7) * 0.02); });
  }
  // wall sconces: glowing pods in shell cups between windows
  for (const th of [-0.35, 0.35, 1.25, -1.45, 3.2, -2.45]) {
    if (th === -1.45) continue; // shelves there
    const p = at(th, 0.1, 2.05);
    group.add(sconce(p, th, M));
    glows.add(p.clone().add(new THREE.Vector3(0, 0.08, 0)), new THREE.Color(1.0, 0.6, 0.3), 0.42, 0.75);
  }

  /* ---------------- merge every static piece: ~one draw call per material for the whole interior */
  group.add(glows);
  const stats = bakeStatic(group, { name: 'interior' });

  return {
    group, lights, lightsGroup, blockers, stats,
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
  const lacquer = M.lacquerBronze;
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

function shellSeat(p, a, M, nacre, fabric, fabric2, F) {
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
  // puffy tufted seat cushion with gold piping, and a small back pillow leaning on the shell
  const cush = seatCushion({ r: 0.38, h: 0.07, fab: fabric, piping: F.pipingGold, button: M.nacre }); cush.position.y = 0.29;
  const pil = new THREE.Group();
  const pm = new THREE.Mesh(pillowGeometry({ w: 0.26, h: 0.11, d: 0.17, pinch: 0.4 }), fabric2); pm.castShadow = true;
  pil.add(pm, new THREE.Mesh(tube(softBoxEquator({ w: 0.26, d: 0.17, e2: 0.25 }, 0, 96, 1.07), 0.01, 120, 5, true), F.pipingGold));
  pil.position.set(0, 0.62, -0.2); pil.rotation.set(-1.2, 0, 0);
  g.add(back, base, cush, pil);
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
        for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.04, 0.13), i % 2 ? M.lacquer : M.rib); b.position.y = 0.02 + i * 0.045; b.rotation.y = (R() - 0.5) * 0.4; m.add(b); }
      } else { // crystal
        m = new THREE.Mesh(new THREE.OctahedronGeometry(0.06 + R() * 0.03, 0), R() < 0.5 ? M.glowTeal : M.glowWarm); m.scale.y = 1.8; m.position.y = 0.08;
      }
      const holder = new THREE.Group(); holder.add(m); holder.position.copy(p); holder.rotation.y = th + Math.PI;
      items.push(holder);
      th += 0.07 + R() * 0.07;
    }
  }
  const sm = new THREE.Mesh(merge(slabs), M.lacquer); sm.castShadow = sm.receiveShadow = true;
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
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.7), M.lacquer); top.position.y = 0.86; top.castShadow = top.receiveShadow = true;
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
  g.position.copy(p); g.rotation.y = rotY;
  return g;
}

function basin(p, M, nacre) {
  const g = new THREE.Group();
  const prof = [[0, 0], [0.32, 0], [0.34, 0.05], [0.14, 0.12], [0.1, 0.5], [0.16, 0.62], [0.52, 0.8], [0.58, 0.9], [0.55, 0.93], [0.47, 0.85], [0, 0.82]].map(([x, y]) => new THREE.Vector2(x, y));
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(prof, 40), nacre); bowl.castShadow = true; bowl.receiveShadow = true;
  const liquidMat = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color(0.05, 0.7, 0.6), emissiveIntensity: GLOW.subtle * 1.4, roughness: 0.05 });
  const liquid = new THREE.Mesh(new THREE.CircleGeometry(0.5, 40), liquidMat); liquid.rotation.x = -Math.PI / 2; liquid.position.y = 0.87;
  g.add(bowl, liquid);
  const motes = [];
  for (let i = 0; i < 8; i++) { const m = dynamic(new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 6), M.glowTeal)); g.add(m); motes.push(m); }
  g.position.copy(p);
  return {
    group: g,
    update: (t) => {
      liquidMat.emissiveIntensity = GLOW.subtle * (1.3 + Math.sin(t * 1.7) * 0.25);
      motes.forEach((m, i) => { const a = t * 0.4 + i * 0.8; m.position.set(Math.cos(a) * 0.3, 1.0 + ((t * 0.15 + i * 0.13) % 1) * 0.9, Math.sin(a) * 0.3); });
    },
  };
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
  const pot = new THREE.Mesh(shellPotGeometry(s), M.nacre); pot.castShadow = true;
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
  const plantMat = M.plantStem || (M.plantStem = new THREE.MeshStandardMaterial({ name: 'plantStem', color: new THREE.Color(0.12, 0.3, 0.22), roughness: 0.6, emissive: new THREE.Color(0.02, 0.12, 0.1) }));
  const sm = new THREE.Mesh(merge(stalks), plantMat); sm.castShadow = true;
  const tm = new THREE.Mesh(merge(tips), R() < 0.5 ? M.glowTeal : M.glowPink);
  sm.castShadow = false;
  g.add(sm, tm);
  g.position.copy(p);
  return g;
}
