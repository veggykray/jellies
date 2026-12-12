// Performance kit shared by every building:
//  - bakeStatic(group): merge all static meshes that share a material into ONE mesh (one draw call)
//  - GlowSprites: soft additive glow halos, one draw call for many lamps (fakes a light without its cost)
//  - casters: only meshes tagged as shadow casters cast shadows (big shapes, not small props)
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { HALO } from './materials/library.js';

/** mark an object (and everything under it) as moving, so bakeStatic leaves it alone */
export const dynamic = (o) => { o.userData.dynamic = true; return o; };
/** mark a mesh as a shadow caster (only big pieces: shells, roofs, big ribs) */
export const caster = (o) => { o.userData.caster = true; return o; };

const isDynamic = (o, root) => { for (let p = o; p && p !== root; p = p.parent) if (p.userData.dynamic) return true; return false; };

/**
 * Merge static meshes under `root` by material. Meshes keep their look; the scene graph gets flatter.
 * Skips instanced/skinned meshes, multi-material meshes and anything marked dynamic().
 * Returns { before, after } mesh counts.
 */
export function bakeStatic(root, { name = root.name || 'baked' } = {}) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const buckets = new Map();
  let before = 0;
  root.traverse((o) => {
    if (!o.isMesh) return;
    before++;
    if (o.isInstancedMesh || o.isSkinnedMesh || Array.isArray(o.material) || isDynamic(o, root)) return;
    const g = o.geometry;
    if (g.isInstancedBufferGeometry || g.morphAttributes.position || !o.visible) return;
    const m = o.material, col = !!(m.vertexColors && g.attributes.color);
    const attrs = Object.keys(g.attributes).filter((k) => !['position', 'normal', 'uv', 'color'].includes(k));
    if (attrs.length) return; // custom shader attributes: leave as is
    const key = [m.uuid, col, !!o.userData.caster, o.receiveShadow, o.renderOrder, o.frustumCulled].join('|');
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(o);
  });
  const mat4 = new THREE.Matrix4();
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    const first = list[0], col = !!(first.material.vertexColors);
    const geos = list.map((o) => {
      let g = o.geometry.clone();
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', ...(col ? ['color'] : [])].includes(k)) g.deleteAttribute(k);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      if (g.index) g = g.toNonIndexed();
      g.clearGroups();
      mat4.multiplyMatrices(inv, o.matrixWorld);
      g.applyMatrix4(mat4);
      if (mat4.determinant() < 0) flipWinding(g);
      for (const k of Object.keys(g.morphAttributes)) delete g.morphAttributes[k];
      return g;
    });
    const merged = mergeGeometries(geos, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, first.material);
    mesh.name = name + ':' + (first.material.name || first.name || 'm');
    mesh.userData.caster = !!first.userData.caster; mesh.castShadow = mesh.userData.caster; mesh.receiveShadow = first.receiveShadow;
    mesh.renderOrder = first.renderOrder; mesh.frustumCulled = first.frustumCulled;
    for (const o of list) { o.parent.remove(o); o.geometry.dispose(); }
    root.add(mesh);
  }
  prune(root);
  let after = 0; root.traverse((o) => { if (o.isMesh) after++; });
  return { before, after };
}

function flipWinding(g) {
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, c = g.attributes.color;
  for (let i = 0; i < p.count; i += 3) for (const a of [p, n, uv, c]) {
    if (!a) continue;
    for (let k = 0; k < a.itemSize; k++) { const t = a.array[(i + 1) * a.itemSize + k]; a.array[(i + 1) * a.itemSize + k] = a.array[(i + 2) * a.itemSize + k]; a.array[(i + 2) * a.itemSize + k] = t; }
  }
}

// drop empty groups left behind after merging
function prune(o) {
  for (const c of [...o.children]) {
    prune(c);
    if (c.type === 'Group' && c.children.length === 0 && !c.userData.dynamic) o.remove(c);
  }
}

/** Shadow policy: only meshes tagged caster() cast shadows; everything else just receives. */
export function applyShadowPolicy(root) {
  root.traverse((o) => { if (o.isMesh) o.castShadow = !!o.userData.caster; });
  aoSafe(root);
}

/**
 * Round 7 moving-shadow fix. The ambient-occlusion pass (N8AO, High quality) is "transparency aware": it
 * re-draws every transparent object into a buffer and fades the AO wherever that buffer says something
 * see-through covers the pixel. Glow halos and other additive glows write alpha = 1 over their whole
 * square, so the AO was cut out in hard-edged squares round every lamp (and over the pool, under the
 * tentacles...), and those squares slid across the floor as the camera moved. Additive glows don't hide
 * anything, so tell N8AO to ignore them.
 */
export function aoSafe(root) {
  root.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLine) && o.material && !Array.isArray(o.material) && o.material.blending === THREE.AdditiveBlending) o.userData.treatAsOpaque = true; });
}

/* ------------------------------------------------------------------ glow sprites */
const glowMat = () => new THREE.ShaderMaterial({
  name: 'glowSprites', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  uniforms: { uScale: { value: 1 } },
  vertexShader: /* glsl */`
    attribute vec3 aPos; attribute vec4 aCol; attribute float aSize;
    uniform float uScale;
    varying vec2 vUv; varying vec4 vCol;
    void main(){
      vUv = position.xy * 2.0; vCol = aCol;
      vec4 mv = modelViewMatrix * vec4(aPos, 1.0);
      // a halo fades away as you walk up to it, so a lamp never fills the screen with haze
      vCol.a *= smoothstep(aSize * 0.8, aSize * 3.0, -mv.z);
      mv.xy += position.xy * aSize * 2.0;
      mv.z += aSize * 0.6; // pull toward the camera so the lamp's own bulb doesn't cut the halo
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */`
    varying vec2 vUv; varying vec4 vCol;
    void main(){
      float r = length(vUv);
      float a = exp(-r * r * 7.0) * 0.7 + exp(-r * r * 40.0) * 0.5;
      a *= 1.0 - smoothstep(0.8, 1.0, r);
      gl_FragColor = vec4(vCol.rgb * a * vCol.a, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
});

/** Many soft halos in one draw call. Positions are local to this object (so it can live in a group). */
export class GlowSprites extends THREE.Mesh {
  constructor(max = 64) {
    const quad = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry();
    g.index = quad.index; g.setAttribute('position', quad.attributes.position);
    g.setAttribute('aPos', new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3));
    g.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4));
    g.setAttribute('aSize', new THREE.InstancedBufferAttribute(new Float32Array(max), 1));
    g.instanceCount = 0;
    super(g, glowMat());
    this.name = 'glowSprites'; this.userData.treatAsOpaque = true; this.frustumCulled = false; this.renderOrder = 6; this.max = max;
  }
  /** add a halo: position (Vector3), colour (Color), radius in metres, strength */
  add(p, color, size = 0.5, strength = 1) {
    const g = this.geometry, i = g.instanceCount;
    if (i >= this.max) return -1;
    g.attributes.aPos.setXYZ(i, p.x, p.y, p.z);
    g.attributes.aCol.setXYZW(i, color.r, color.g, color.b, strength * HALO.strength);
    g.attributes.aSize.setX(i, size * HALO.size);
    for (const k of ['aPos', 'aCol', 'aSize']) g.attributes[k].needsUpdate = true;
    g.instanceCount = i + 1;
    return i;
  }
  setStrength(i, s) { const a = this.geometry.attributes.aCol; a.setW(i, s * HALO.strength); a.needsUpdate = true; }
}
