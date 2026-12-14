// Round 14: make the 18 resident models light before they go in (run once, offline):
//   node tools/residents-prep.mjs [sourceDir]
// For each Tripo GLB (one skinned mesh, ~19 k triangles, three 2048² JPEGs, walk / run / idle clips) it writes
// public/models/residents/<name>.glb with:
//   - three skinned LOD meshes on the same skeleton: lod0 (~7 k triangles), lod1 (~2.5 k), lod2 (~500)
//   - only the base-colour texture, resized to 1024² JPEG (the normal and roughness/metal maps are dropped: at
//     1-2 m tall on screen they cost more than they show; the shared crowd material supplies the pearly sheen)
//   - the animation clips, resampled (redundant keys removed)
// and prints before / after sizes and triangle counts (copied into PERF-NOTES.md).
// The source folder is only read.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, dedup, prune, resample, simplifyPrimitive, compactPrimitive, textureCompress } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const SRC = process.argv[2] || 'C:/Users/STIMP/jellyfish-ref/residents/models';
const OUT = path.resolve('public/models/residents');
fs.mkdirSync(OUT, { recursive: true });
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const LODS = [{ name: 'lod0', tris: 7000, error: 0.004 }, { name: 'lod1', tris: 2500, error: 0.05 }, { name: 'lod2', tris: 500, error: 1 }];
const triCount = (prim) => (prim.getIndices() ? prim.getIndices().getCount() : prim.getAttribute('POSITION').getCount()) / 3;

const rows = [];
for (const f of fs.readdirSync(SRC).filter((f) => f.endsWith('.glb')).sort()) {
  const doc = await io.read(path.join(SRC, f));
  const root = doc.getRoot();
  await doc.transform(dedup(), weld());
  const srcNode = root.listNodes().find((n) => n.getMesh());
  const srcMesh = srcNode.getMesh(), srcPrim = srcMesh.listPrimitives()[0];
  const before = triCount(srcPrim);
  const parent = srcNode.getParentNode();
  const lodTris = [];
  for (const L of LODS) {
    const prim = srcPrim.clone();
    // deep-copy the data so each level is simplified on its own
    prim.setIndices(srcPrim.getIndices().clone());
    for (const sem of srcPrim.listSemantics()) prim.setAttribute(sem, srcPrim.getAttribute(sem).clone());
    simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: Math.min(1, L.tris / before), error: L.error, lockBorder: false });
    // a few models have UV seams the careful simplifier won't cross: if it stops well short of the target, finish
    // with meshoptimizer's "sloppy" simplifier (ignores the seams; fine at mid / far distance)
    if (triCount(prim) > L.tris * 1.3) {
      const idx = new Uint32Array(prim.getIndices().getArray()), pos = prim.getAttribute('POSITION').getArray();
      const [out] = MeshoptSimplifier.simplifySloppy(idx, pos, 3, null, L.tris * 3, 1);
      prim.getIndices().setArray(out);
      compactPrimitive(prim);
    }
    lodTris.push(triCount(prim));
    const mesh = doc.createMesh(L.name).addPrimitive(prim);
    const node = doc.createNode(L.name).setMesh(mesh).setSkin(srcNode.getSkin())
      .setTranslation(srcNode.getTranslation()).setRotation(srcNode.getRotation()).setScale(srcNode.getScale());
    if (parent) parent.addChild(node); else root.listScenes()[0].addChild(node);
  }
  srcNode.dispose(); srcMesh.dispose();
  // base colour only
  for (const m of root.listMaterials()) { m.setNormalTexture(null); m.setMetallicRoughnessTexture(null); m.setOcclusionTexture(null); }
  await doc.transform(prune(), resample(), textureCompress({ encoder: sharp, targetFormat: 'jpeg', resize: [1024, 1024], quality: 86 }), prune());
  const out = path.join(OUT, f);
  await io.write(out, doc);
  const anims = root.listAnimations().map((a) => a.getName());
  rows.push({ file: f, mbBefore: +(fs.statSync(path.join(SRC, f)).size / 1048576).toFixed(2), mbAfter: +(fs.statSync(out).size / 1048576).toFixed(2), trisBefore: before, lods: lodTris.join(' / '), clips: anims.join(', ') });
  console.log(f, rows.at(-1));
}
console.table(rows);
const tot = (k) => rows.reduce((s, r) => s + r[k], 0).toFixed(1);
console.log(`total ${tot('mbBefore')} MB -> ${tot('mbAfter')} MB`);
