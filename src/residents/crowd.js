// Round 14: the residents' bodies. Every resident in the city is drawn by ONE BatchedMesh (one draw call) plus one
// instanced mesh of soft contact shadows under their feet (one more). No real shadows (the sun's map is drawn once and
// never redrawn for them), no lights, one shared material.
//
// How 18 different animated models fit in one draw call:
//   - Each model (public/models/residents/*.glb, made by tools/residents-prep.mjs) has three skinned LOD meshes.
//     All 54 meshes go into the BatchedMesh; each resident is an instance that points at one of them (its LOD is
//     switched with setGeometryIdAt as it nears or leaves the camera).
//   - At load, every clip (walk, run, idle; the pests' one walk) is played once on the CPU and each bone's skinning
//     matrix is recorded, frame by frame, into one half-float texture (the "pose texture": 3 texels a bone,
//     256 texels a frame, 4 frames a row). The GPU skins every vertex from it: no AnimationMixer, no CPU skinning.
//   - Per resident, a tiny float texture says which two frames of which two clips to blend (a crossfade from one
//     clip to the next is just the second pair with a rising weight) and which colour map to use.
//   - The 18 colour maps are layers of one texture array (size by quality: 256 / 512 / 1024).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DataUtils } from 'three';

/** the cast: file, kind, caste (home colour). Heights in metres (the models are all normalised to 0.98 units). */
export const SPECIES = [
  { file: 'adult-01-teal-official', kind: 'adult', caste: 'teal' },
  { file: 'adult-02-teal-guard', kind: 'adult', caste: 'teal' },
  { file: 'young-02-teal', kind: 'young', caste: 'teal' },
  { file: 'adult-03-pearl-messenger', kind: 'adult', caste: 'pearl' },
  { file: 'adult-04-pearl-artisan', kind: 'adult', caste: 'pearl' },
  { file: 'young-03-pearl', kind: 'young', caste: 'pearl' },
  { file: 'adult-05-violet-priest', kind: 'adult', caste: 'violet' },
  { file: 'adult-06-violet-elder', kind: 'adult', caste: 'violet' },
  { file: 'adult-07-coral-musician', kind: 'adult', caste: 'coral' },
  { file: 'adult-08-coral-labourer', kind: 'adult', caste: 'coral' },
  { file: 'young-01-coral', kind: 'young', caste: 'coral' },
  { file: 'adult-09-saffron-trader', kind: 'adult', caste: 'saffron' },
  { file: 'adult-10-saffron-porter', kind: 'adult', caste: 'saffron' },
  { file: 'adult-11-jade-gardener', kind: 'adult', caste: 'jade' },
  { file: 'adult-12-jade-nursery', kind: 'adult', caste: 'jade' },
  { file: 'young-04-jade', kind: 'young', caste: 'jade' },
  { file: 'pest-01-shell-louse', kind: 'pest', caste: null, height: 0.3 },
  { file: 'pest-02-tendril-crawler', kind: 'pest', caste: null, height: 0.27 },
];
// residents a little taller than the walking eye (1.62 m); young ones about 60 % of that
export const HEIGHT = { adult: 1.86, young: 1.12 };
const MODEL_H = 0.98;
const FPS = { walk: 30, run: 30, idle: 12 };
const FRAME_W = 256, PER_ROW = 4, TEX_W = FRAME_W * PER_ROW; // texels
export const LOD_TRIS = [7000, 2500, 500];

/** load + bake everything. Returns the crowd (mesh, shadows, per-species clip info, API to place instances) */
export async function buildCrowd({ maxInstances = 160, texSize = 512, onProgress = () => {} } = {}) {
  const loader = new GLTFLoader();
  const base = (import.meta.env?.BASE_URL ?? './') + 'models/residents/';
  let done = 0;
  const gltfs = await Promise.all(SPECIES.map((s) => loader.loadAsync(base + s.file + '.glb').then((g) => { onProgress(++done / SPECIES.length); return g; })));

  /* ---------------- bake the clips into the pose texture */
  const frames = []; // Float32Array(FRAME_W * 4) per frame
  const species = SPECIES.map((sp, si) => {
    const g = gltfs[si], root = g.scene;
    root.updateMatrixWorld(true);
    const lods = ['lod0', 'lod1', 'lod2'].map((n) => { let m = null; root.traverse((o) => { if (!m && o.isSkinnedMesh && (o.name === n || o.parent?.name === n)) m = o; }); return m; });
    const sk = lods[0].skeleton, nb = sk.bones.length;
    if (nb * 3 > FRAME_W) throw new Error(`${sp.file}: ${nb} bones is too many for the pose texture`);
    const bind = lods[0].bindMatrix, mixer = new THREE.AnimationMixer(root);
    const hips = sk.bones.find((b) => /hips/i.test(b.name)) || sk.bones.find((b) => !b.parent?.isBone) || sk.bones[0];
    const m4 = new THREE.Matrix4(), v = new THREE.Vector3();
    const clips = {};
    for (const clip of g.animations) {
      const name = /walk/i.test(clip.name) ? 'walk' : /run/i.test(clip.name) ? 'run' : /idle/i.test(clip.name) ? 'idle' : clip.name;
      const fps = FPS[name] ?? 30, n = Math.max(2, Math.round(clip.duration * fps));
      mixer.stopAllAction(); const act = mixer.clipAction(clip); act.setLoop(THREE.LoopOnce); act.clampWhenFinished = true; act.reset().play();
      // the Tripo / Mixamo walk and run travel forward (the hips move ~1.4 model heights per walk loop): take that
      // out (so the body stays on the spot the game moves) and use it as the clip's true ground speed
      const hipsAt = (tt) => { act.reset(); mixer.setTime(tt); root.updateMatrixWorld(true); return v.setFromMatrixPosition(hips.matrixWorld).clone(); };
      const h0 = hipsAt(0), h1 = hipsAt(clip.duration), D = h1.sub(h0).setY(0);
      const travels = D.length() > 0.05 * MODEL_H;
      const start = frames.length, bonePos = [];
      for (let i = 0; i < n; i++) {
        act.reset(); mixer.setTime((i / n) * clip.duration); // (reset: a finished one-shot action ignores setTime)
        root.updateMatrixWorld(true); sk.update();
        const F = new Float32Array(FRAME_W * 4), ox = travels ? D.x * i / n : 0, oz = travels ? D.z * i / n : 0;
        for (let b = 0; b < nb; b++) {
          m4.fromArray(sk.boneMatrices, b * 16).multiply(bind); // bone skinning matrix x bind matrix (model space)
          const e = m4.elements; // column-major; store rows 0..2
          e[12] -= ox; e[14] -= oz;
          for (let r = 0; r < 3; r++) { const o = (b * 3 + r) * 4; F[o] = e[r]; F[o + 1] = e[4 + r]; F[o + 2] = e[8 + r]; F[o + 3] = e[12 + r]; }
        }
        frames.push(F);
        bonePos.push(sk.bones.map((bn) => v.setFromMatrixPosition(bn.matrixWorld).clone()));
      }
      const gt = gait(bonePos, clip.duration);
      if (travels) { gt.groundSpeed = D.length() / clip.duration; gt.facing = Math.atan2(D.x, D.z); gt.drift = D.length(); }
      else if (sp.kind === 'pest') gt.facing = Math.round(gt.facing / (Math.PI / 2)) * (Math.PI / 2); // a body axis
      clips[name] = { name, start, n, duration: clip.duration, travels, ...gt };
    }
    mixer.stopAllAction();
    // idle for the pests (they only have a walk): the walk itself, played at a crawl (see residents.js)
    const height = sp.height ?? HEIGHT[sp.kind];
    return { ...sp, index: si, lods, clips, scale: height / MODEL_H, height, image: lods[0].material.map?.image ?? null };
  });
  const rows = Math.ceil(frames.length / PER_ROW);
  const poseData = new Uint16Array(TEX_W * rows * 4);
  frames.forEach((F, i) => { const o = ((Math.floor(i / PER_ROW) * TEX_W) + (i % PER_ROW) * FRAME_W) * 4; for (let k = 0; k < F.length; k++) poseData[o + k] = DataUtils.toHalfFloat(F[k]); });
  const poseTex = new THREE.DataTexture(poseData, TEX_W, rows, THREE.RGBAFormat, THREE.HalfFloatType);
  poseTex.needsUpdate = true;

  /* ---------------- per-instance animation data: 2 texels each */
  const instData = new Float32Array(maxInstances * 2 * 4);
  const instTex = new THREE.DataTexture(instData, maxInstances * 2, 1, THREE.RGBAFormat, THREE.FloatType);
  instTex.needsUpdate = true;

  /* ---------------- the colour maps, one texture-array layer per model */
  const maps = makeMapArray(species, texSize);

  /* ---------------- one material for everyone: pearly chitin (no emission: nothing here can bloom) */
  const material = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.42, metalness: 0.0, clearcoat: 0.55, clearcoatRoughness: 0.32,
    sheen: 0.35, sheenRoughness: 0.5, sheenColor: new THREE.Color(0.85, 0.9, 1.0), side: THREE.FrontSide,
  });
  material.name = 'residentChitin';
  const U = { uPose: { value: poseTex }, uInst: { value: instTex }, uMaps: { value: maps.tex } };
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec4 skinIndex; attribute vec4 skinWeight;
uniform highp sampler2D uPose; uniform highp sampler2D uInst;
varying vec2 vResUv; flat varying float vLayer;
ivec2 poseAt(float frame, float b, int r) { int f = int(frame); int x = (f % ${PER_ROW}) * ${FRAME_W} + int(b) * 3 + r; return ivec2(x, f / ${PER_ROW}); }
// one bone's 3x4 skinning matrix (rows), blended between two frames of clip A and two of clip B
void resBone(float b, vec4 iA, vec4 iB, out vec4 r0, out vec4 r1, out vec4 r2) {
  r0 = mix(texelFetch(uPose, poseAt(iA.x, b, 0), 0), texelFetch(uPose, poseAt(iA.y, b, 0), 0), iA.z);
  r1 = mix(texelFetch(uPose, poseAt(iA.x, b, 1), 0), texelFetch(uPose, poseAt(iA.y, b, 1), 0), iA.z);
  r2 = mix(texelFetch(uPose, poseAt(iA.x, b, 2), 0), texelFetch(uPose, poseAt(iA.y, b, 2), 0), iA.z);
  if (iA.w > 0.001) {
    vec4 s0 = mix(texelFetch(uPose, poseAt(iB.x, b, 0), 0), texelFetch(uPose, poseAt(iB.y, b, 0), 0), iB.z);
    vec4 s1 = mix(texelFetch(uPose, poseAt(iB.x, b, 1), 0), texelFetch(uPose, poseAt(iB.y, b, 1), 0), iB.z);
    vec4 s2 = mix(texelFetch(uPose, poseAt(iB.x, b, 2), 0), texelFetch(uPose, poseAt(iB.y, b, 2), 0), iB.z);
    r0 = mix(r0, s0, iA.w); r1 = mix(r1, s1, iA.w); r2 = mix(r2, s2, iA.w);
  }
}`)
      .replace('#include <batching_vertex>', `#include <batching_vertex>
  int resId = int(getIndirectIndex(gl_DrawID));
  vec4 iA = texelFetch(uInst, ivec2(resId * 2, 0), 0), iB = texelFetch(uInst, ivec2(resId * 2 + 1, 0), 0);
  vLayer = iB.w; vResUv = uv;
  vec4 R0 = vec4(0.0), R1 = vec4(0.0), R2 = vec4(0.0), q0, q1, q2;
  resBone(skinIndex.x, iA, iB, q0, q1, q2); R0 += q0 * skinWeight.x; R1 += q1 * skinWeight.x; R2 += q2 * skinWeight.x;
  if (skinWeight.y > 0.0) { resBone(skinIndex.y, iA, iB, q0, q1, q2); R0 += q0 * skinWeight.y; R1 += q1 * skinWeight.y; R2 += q2 * skinWeight.y; }
  if (skinWeight.z > 0.0) { resBone(skinIndex.z, iA, iB, q0, q1, q2); R0 += q0 * skinWeight.z; R1 += q1 * skinWeight.z; R2 += q2 * skinWeight.z; }
  if (skinWeight.w > 0.0) { resBone(skinIndex.w, iA, iB, q0, q1, q2); R0 += q0 * skinWeight.w; R1 += q1 * skinWeight.w; R2 += q2 * skinWeight.w; }`)
      .replace('#include <skinnormal_vertex>', 'objectNormal = vec3(dot(R0.xyz, objectNormal), dot(R1.xyz, objectNormal), dot(R2.xyz, objectNormal));')
      .replace('#include <skinning_vertex>', 'transformed = vec3(dot(R0, vec4(transformed, 1.0)), dot(R1, vec4(transformed, 1.0)), dot(R2, vec4(transformed, 1.0)));');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform highp sampler2DArray uMaps; varying vec2 vResUv; flat varying float vLayer;`)
      .replace('#include <map_fragment>', `diffuseColor *= texture(uMaps, vec3(vResUv, vLayer));
  // keep the pearly chitin under the bloom threshold whatever the tint
  diffuseColor.rgb = min(diffuseColor.rgb, vec3(0.92));`);
  };
  material.customProgramCacheKey = () => 'residentChitin1';

  /* ---------------- the batch: every LOD of every model */
  let vTot = 0, iTot = 0;
  const geos = species.map((s) => s.lods.map((m) => { const g = prepGeometry(m.geometry); vTot += g.attributes.position.count; iTot += g.index.count; return g; }));
  const mesh = new THREE.BatchedMesh(maxInstances, vTot, iTot, material);
  mesh.name = 'residents';
  mesh.perObjectFrustumCulled = false; mesh.sortObjects = false; mesh.frustumCulled = false; // culled per resident in residents.js
  mesh.castShadow = false; mesh.receiveShadow = true;
  const geoId = geos.map((L) => L.map((g) => mesh.addGeometry(g)));
  const triCount = geos.map((L) => L.map((g) => g.index.count / 3));
  for (const L of geos) for (const g of L) g.dispose();

  /* ---------------- soft contact shadows (one instanced quad each) */
  const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const blobMat = new THREE.MeshBasicMaterial({ color: 0x1a0d12, transparent: true, opacity: 0.42, depthWrite: false, alphaMap: blobTexture(), polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  blobMat.name = 'residentBlob';
  const blobs = new THREE.InstancedMesh(blobGeo, blobMat, maxInstances);
  blobs.name = 'residentShadows'; blobs.frustumCulled = false; blobs.count = 0; blobs.renderOrder = -2;
  blobs.castShadow = blobs.receiveShadow = false;

  const group = new THREE.Group(); group.name = 'residents'; group.add(mesh, blobs);
  const used = new Set();
  const _c = new THREE.Color();
  return {
    group, mesh, blobs, species, poseTex, maps, material, triCount, maxInstances,
    /** a new body for a resident of species si (returns the instance id, or -1 if the batch is full) */
    add(si, tint) {
      if (used.size >= maxInstances) return -1;
      const id = mesh.addInstance(geoId[si][2]);
      used.add(id);
      mesh.setColorAt(id, _c.copy(tint)); mesh.setVisibleAt(id, false);
      return id;
    },
    remove(id) { if (!used.has(id)) return; used.delete(id); mesh.deleteInstance(id); },
    setLod(id, si, lod) { mesh.setGeometryIdAt(id, geoId[si][lod]); },
    setVisible(id, on) { mesh.setVisibleAt(id, on); },
    setMatrix(id, m) { mesh.setMatrixAt(id, m); },
    /** clip A frames (f0, f1, frac), clip B frames, B's weight, colour layer */
    setAnim(id, a0, a1, af, b0, b1, bf, wB, layer) {
      const o = id * 8;
      instData[o] = a0; instData[o + 1] = a1; instData[o + 2] = af; instData[o + 3] = wB;
      instData[o + 4] = b0; instData[o + 5] = b1; instData[o + 6] = bf; instData[o + 7] = layer;
    },
    commit() { instTex.needsUpdate = true; },
    setTextureSize(n) { if (n !== maps.size) { const old = maps.tex; Object.assign(maps, makeMapArray(species, n)); U.uMaps.value = maps.tex; old.dispose(); } },
    dispose() { mesh.dispose(); blobGeo.dispose(); blobMat.dispose(); poseTex.dispose(); instTex.dispose(); maps.tex.dispose(); },
  };
}

/** walking speed and facing from where the feet are planted: the median velocity of the lowest bones while they stay
 *  down (they move backwards at the ground speed in an in-place clip). Model units per second. */
function gait(bonePos, duration) {
  const n = bonePos.length, dt = duration / n, vx = [], vz = [];
  let yLo = Infinity; for (const F of bonePos) for (const p of F) yLo = Math.min(yLo, p.y);
  for (let i = 0; i < n; i++) {
    const A = bonePos[i], B = bonePos[(i + 1) % n];
    let lo = Infinity; for (const p of A) lo = Math.min(lo, p.y);
    for (let b = 0; b < A.length; b++) {
      if (A[b].y > lo + 0.012 || B[b].y > lo + 0.02) continue;
      const dx = (B[b].x - A[b].x) / dt, dz = (B[b].z - A[b].z) / dt;
      if (Math.hypot(dx, dz) > 6) continue; // the wrap-around frame
      vx.push(dx); vz.push(dz);
    }
  }
  const med = (a) => { if (!a.length) return 0; const s = [...a].sort((p, q) => p - q); return s[Math.floor(s.length / 2)]; };
  const mx = med(vx), mz = med(vz), speed = Math.hypot(mx, mz);
  // root drift (a clip that walks forward instead of in place): how far the hips travel over the loop
  const h0 = bonePos[0][0], h1 = bonePos[n - 1][0];
  return { groundSpeed: speed, facing: speed > 1e-4 ? Math.atan2(-mx, -mz) : 0, drift: Math.hypot(h1.x - h0.x, h1.z - h0.z), footLow: yLo };
}

/** every attribute as plain float32 (the batch needs one layout), only what the shader reads */
function prepGeometry(src) {
  const g = new THREE.BufferGeometry();
  const f32 = (a, size) => { const out = new Float32Array(a.count * size); for (let i = 0; i < a.count; i++) for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k); return new THREE.BufferAttribute(out, size); };
  g.setAttribute('position', f32(src.attributes.position, 3));
  g.setAttribute('normal', src.attributes.normal ? f32(src.attributes.normal, 3) : f32(src.attributes.position, 3));
  g.setAttribute('uv', src.attributes.uv ? f32(src.attributes.uv, 2) : new THREE.BufferAttribute(new Float32Array(src.attributes.position.count * 2), 2));
  g.setAttribute('skinIndex', f32(src.attributes.skinIndex, 4));
  // weights: normalised to sum 1 (meshopt keeps them, but quantised inputs can drift)
  const w = f32(src.attributes.skinWeight, 4);
  for (let i = 0; i < w.count; i++) { let s = 0; for (let k = 0; k < 4; k++) s += w.array[i * 4 + k]; if (s > 0) for (let k = 0; k < 4; k++) w.array[i * 4 + k] /= s; }
  g.setAttribute('skinWeight', w);
  const idx = src.index ? Uint32Array.from(src.index.array) : Uint32Array.from({ length: src.attributes.position.count }, (_, i) => i);
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  if (!src.attributes.normal) g.computeVertexNormals();
  return g;
}

/** the 18 colour maps as one sRGB texture array (n x n per layer, mipmapped) */
function makeMapArray(species, n) {
  const cv = document.createElement('canvas'); cv.width = cv.height = n;
  const ctx = cv.getContext('2d', { willReadFrequently: true });
  const data = new Uint8Array(n * n * 4 * species.length);
  species.forEach((s, i) => {
    if (s.image) { ctx.clearRect(0, 0, n, n); ctx.drawImage(s.image, 0, 0, n, n); data.set(ctx.getImageData(0, 0, n, n).data, i * n * n * 4); }
    else data.fill(200, i * n * n * 4, (i + 1) * n * n * 4);
  });
  const tex = new THREE.DataArrayTexture(data, n, n, species.length);
  tex.colorSpace = THREE.SRGBColorSpace; tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.anisotropy = 4;
  tex.flipY = false; // glTF uv convention (the images were loaded unflipped)
  tex.needsUpdate = true;
  tex.onUpdate = () => { tex.image.data = null; }; // the GPU has it; free the copy
  return { tex, size: n };
}

/** a soft round shadow, darkest under the middle */
function blobTexture() {
  const n = 64, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const r = Math.hypot(x + 0.5 - n / 2, y + 0.5 - n / 2) / (n / 2), a = Math.max(0, 1 - r) ** 1.6;
    const o = (y * n + x) * 4; d[o] = d[o + 1] = d[o + 2] = Math.round(a * 255); d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, n); t.needsUpdate = true; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter;
  return t;
}
