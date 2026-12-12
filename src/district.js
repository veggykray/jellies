// The district: every ordinary building in a jelly, packed into a handful of shared BatchedMeshes
// (one per material). Each building has a near version (real doorway, windows, door) and a far
// version; switching between them is just flipping which instances are visible, so the whole
// district costs about eight draw calls no matter how many buildings are near.
// Doors swing open when you walk up to them.
import * as THREE from 'three';
import { materials } from './materials/library.js';
import { buildDistrictBuilding } from './buildings/districtBuilding.js';
import { clean, merge, mergeGeometries } from './util.js';
import { caster } from './optimize.js';

const NEAR_IN = 22, NEAR_OUT = 25; // metres: near detail inside NEAR_IN, back to far beyond NEAR_OUT
// (big buildings switch earlier: within their own radius + NEAR_PAD)
const NEAR_PAD = 14;
// ...and only once you're down among the buildings: from the platform (about 9 m up) they're far below
// and mostly hidden by it, so the cheap level is plenty
const LOW_IN = -2.5, LOW_OUT = -1.5; // camera height (jelly space) to switch near detail on / off
const DOOR_OPEN_DIST = 5.5;

// merge a list into ONE indexed geometry (keeps memory down vs. non-indexed)
function mergeIndexed(list, keepColor) {
  const gs = list.map((g, i) => {
    if (!g || !g.attributes) throw new Error('bad geometry #' + i + ' ' + (g && g.type));
    clean(g, keepColor);
    if (keepColor && !g.attributes.color) { const c = new Float32Array(g.attributes.position.count * 3).fill(1); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
    if (!g.index) { const n = g.attributes.position.count, idx = new (n > 65535 ? Uint32Array : Uint16Array)(n); for (let i = 0; i < n; i++) idx[i] = i; g.setIndex(new THREE.BufferAttribute(idx, 1)); }
    return g;
  });
  const m = mergeGeometries(gs, false);
  for (const g of gs) g.dispose();
  return m;
}

/** every building's geometry and walking data (cheap to keep; nothing is on the GPU yet) */
export function buildDistrictBuildings(specs) { return specs.map((sp) => buildDistrictBuilding(sp)); }

/**
 * A district's stand-in, for when you're in another jellyfish: every building's far level and plinth
 * merged into one mesh per material (about five draw calls for the whole town).
 */
export function buildDistrictStandIn(buildings, extra = null) {
  const M = materials();
  // round 8: the dark doorways (ribDark) are drawn; plinths (paving) share the body's mesh, so it stays 5 meshes
  const MAT = { body: M.body, plate: M.plate, rib: M.rib, ribDark: M.ribDark, glowWarm: M.glowWarm };
  const lists = {};
  // round 7: each building's dedicated stand-in level (~2 k triangles), not its far level + plinth
  for (const b of buildings) for (const [mat0, list] of Object.entries(b.stand)) { const mat = mat0 === 'paving' ? 'body' : mat0; (lists[mat] ||= []).push(...list); }
  if (extra) for (const [mat, list] of Object.entries(extra)) (lists[mat] ||= []).push(...list);
  const group = new THREE.Group(); group.name = 'districtStandIn';
  for (const [mat, list] of Object.entries(lists)) {
    if (!list.length || !MAT[mat]) continue;
    const m = new THREE.Mesh(merge(list, mat === 'plate'), MAT[mat]); m.name = 'standIn:' + mat; m.receiveShadow = true;
    if (mat === 'body' || mat === 'plate') caster(m);
    group.add(m);
  }
  return group;
}

/** specs: building specs, or buildings already made by buildDistrictBuildings() */
export function buildDistrict(specs) { const it = buildDistrictSteps(specs); let r; while (!(r = it.next()).done); return r.value; }

/** the same in slices (round 8): yields after each building's geometry is packed and after each batch, so a
 *  town arriving at a tunnel's midpoint is spread over several frames instead of one ~120 ms hitch */
export function* buildDistrictSteps(specs) {
  const M = materials();
  const buildings = specs.map((sp) => (sp.car ? sp : buildDistrictBuilding(sp)));
  const MAT = { body: M.body, plate: M.plate, rib: M.rib, ribDark: M.ribDark, glass: M.glass, paving: M.paving, glowWarm: M.glowWarm, door: M.bodyFine, nacre: M.nacre };
  const CASTS = new Set(['body', 'plate', 'rib', 'paving']);

  // gather: entries[mat] = [{ b, level, geo }]
  const entries = {};
  const put = (mat, b, level, geo) => { (entries[mat] ||= []).push({ b, level, geo }); };
  for (const [i, b] of buildings.entries()) {
    for (const level of ['always', 'near', 'far']) for (const [mat, list] of Object.entries(b[level])) if (list && list.length) { try { put(mat, i, level, mergeIndexed(list, mat === 'plate')); } catch (e) { throw new Error(`${b.spec.id} ${level} ${mat}: ${e.message}`); } }
    put('door', i, 'door', mergeIndexed([b.doorParts.leaf], false));
    put('rib', i, 'door', mergeIndexed(b.doorParts.trim, false));
    put('glass', i, 'door', mergeIndexed([b.doorParts.port], false)); // round 8: an amber fanlight (was a glowing boss)
    if (b.doorParts.plates.length) put('plate', i, 'door', mergeIndexed(b.doorParts.plates, true)); // shell scales on the leaf
    yield;
  }

  const group = new THREE.Group(); group.name = 'district';
  const inst = buildings.map(() => ({ near: [], far: [], door: [] })); // [{ mesh, id }]
  let tris = 0;
  const I = new THREE.Matrix4();
  for (const [mat, list] of Object.entries(entries)) {
    const verts = list.reduce((a, e) => a + e.geo.attributes.position.count, 0);
    const idx = list.reduce((a, e) => a + e.geo.index.count, 0);
    const bm = new THREE.BatchedMesh(list.length, verts, idx, MAT[mat]);
    bm.name = 'district:' + mat;
    // no per-instance culling or sorting: then the batch only re-uploads its draw list when a building
    // actually switches detail level, instead of every frame (a big saving on slower GPUs)
    bm.perObjectFrustumCulled = false; bm.sortObjects = false;
    bm.receiveShadow = true;
    if (CASTS.has(mat)) caster(bm);
    for (const e of list) {
      const gid = bm.addGeometry(e.geo), id = bm.addInstance(gid);
      bm.setMatrixAt(id, I);
      if (e.level !== 'always') { inst[e.b][e.level].push({ mesh: bm, id }); bm.setVisibleAt(id, e.level === 'far'); }
      if (e.level === 'near') tris += e.geo.index.count / 3;
      e.geo.dispose();
    }
    group.add(bm);
    yield;
  }

  // per building state
  const state = buildings.map(() => ({ near: false, open: 0, target: 0 }));
  const setNear = (i, on) => {
    state[i].near = on;
    for (const { mesh, id } of inst[i].near) mesh.setVisibleAt(id, on);
    for (const { mesh, id } of inst[i].door) mesh.setVisibleAt(id, on);
    for (const { mesh, id } of inst[i].far) mesh.setVisibleAt(id, !on);
  };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  const placeDoor = (i) => {
    const d = buildings[i].doorParts, o = state[i].open;
    q.setFromAxisAngle(up, d.baseYaw + o * 1.75);
    m4.compose(d.pos, q, one);
    for (const { mesh, id } of inst[i].door) mesh.setMatrixAt(id, m4);
  };
  buildings.forEach((_, i) => { placeDoor(i); setNear(i, false); });

  const _c = new THREE.Vector3();
  return {
    group, buildings, nearTriangles: tris,
    /** camera position in jelly space */
    /** returns true when a building switched detail level or a door moved (so the shadow map should be redrawn) */
    update(camLocal, dt) {
      let changed = false;
      buildings.forEach((b, i) => {
        const S = state[i];
        const d = _c.copy(b.center).sub(camLocal).length(), pad = Math.max(0, b.R0 > 8 ? 2 * b.R0 - 8 : b.R0 + NEAR_PAD - NEAR_IN, (b.H - 12) * 0.6); // (tall spires too; round 8: a great hall shows its real doorway from anywhere on its plaza)
        if (!S.near && d < NEAR_IN + pad && camLocal.y < LOW_IN) { setNear(i, true); changed = true; }
        else if (S.near && (d > NEAR_OUT + pad || camLocal.y > LOW_OUT)) { setNear(i, false); changed = true; }
        // doors open when you come close (from inside too)
        S.target = Math.hypot(camLocal.x - b.doorPoint.x, camLocal.z - b.doorPoint.z) < DOOR_OPEN_DIST && Math.abs(camLocal.y - b.base) < 4 ? 1 : 0;
        if (Math.abs(S.target - S.open) > 1e-3) {
          S.open += (S.target - S.open) * (1 - Math.exp(-dt * 4));
          if (Math.abs(S.target - S.open) < 1e-3) S.open = S.target;
          b.doorState.open = S.open;
          placeDoor(i);
          changed = true; // the door trim casts a shadow: redraw it while the door swings
        }
      });
      return changed;
    },
    forceNear(i) { setNear(i, true); },
  };
}
