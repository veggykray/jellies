# Round 3: Make it run fast (no new content yet)

Steve says round 2 looks good but runs very slowly on his laptop, and he is worried that adding more buildings will make it worse. This round is ONLY about performance. Keep the look as close as possible: the shimmering roofs, the bell, the interior and the bed. Talk to Steve in plain English, and commit locally when done (no push).

## Goals
- Run smoothly (60 fps target, 30 fps minimum) on Medium on Steve's laptop, and stay acceptable on High.
- Build a structure that lets us add many more buildings later without the frame rate collapsing.

## First, measure
Add an on-screen stats overlay, toggled with a key: fps, frame ms, renderer.info draw calls, triangles, textures and programs. Record the numbers for wide, front, interior and bed views at Low, Medium and High BEFORE changing anything, and put them in PERF-NOTES.md.

## Likely culprits found in the code (check each one)
- 8 PointLights. With about 20 MeshPhysicalMaterial (iridescence, clearcoat, sheen) materials, every light multiplies the shader cost. Cut real lights to 1 or 2 plus the sun and hemisphere/environment light. Fake the bioluminescent glows with emissive materials, bloom and baked glow sprites, and switch interior lights on only when the camera is inside.
- 26 castShadow=true with PCFSoftShadowMap. Limit shadows to one directional light with a tight frustum, use a smaller map on Low/Medium, and let only the big pieces (house body, roof, bell edge) cast. Small props shouldn't. Consider updating shadows only when needed (shadowMap.autoUpdate = false plus needsUpdate) since nothing moves.
- About 124+ separate meshes, plus whatever loops create. Merge static geometry per material (BufferGeometryUtils.mergeGeometries), especially the many roof scale plates, ribs, paving and props. Use InstancedMesh for anything repeated. Share materials and geometries rather than creating new ones per piece.
- Post-processing stack: N8AO, bloom and SMAA at full resolution. Turn N8AO off or run it at half resolution on Low/Medium, and lower the bloom resolution.
- Pixel ratio: cap it at 1 on Low/Medium and 1.5 on High.
- Transmission material: transmission forces an extra render pass. Replace it with an opacity and fresnel-style shader or plain transparency where it looks nearly the same.
- MeshPhysicalMaterial everywhere: keep it for the hero surfaces (roof plates, bell). Use MeshStandardMaterial for floors, paving, props and interior surfaces.
- Geometry detail: reduce segment counts where nobody will notice, and add LOD (THREE.LOD) for the house and props, with simple versions far away.
- Hide the interior when the camera is outside and far away, and hide distant exterior detail when inside.
- Animations: make sure nothing rebuilds geometry or materials every frame.

## Future-proofing for more buildings
Write a short section in README or PERF-NOTES.md on how new buildings should be made: shared material library, merged static geometry, instanced props, an LOD level, interiors that load only when near, and no new real lights per building. Set a per-building budget for draw calls and triangles.

## Then
Measure again with the same views, put a before-and-after table in PERF-NOTES.md, take fresh screenshots to check it still looks great, commit, and give Steve a short plain-English summary with the before and after fps.
