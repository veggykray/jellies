# Performance notes (round 3)

## How it was measured

- `node tools/perf.mjs` (with `npm run dev` running) opens the scene in headless Edge with vsync off and
  times every frame for 3 seconds in each view at each quality level. It uses `?sync`, which makes each
  frame wait for the GPU to finish, so the times are the real cost and not just how fast the CPU can
  queue work.
- Screen set up like Steve's laptop: 1536 × 760 CSS pixels at 250% Windows scaling
  (a 3840 × 2160 panel).
- GPU: **NVIDIA GeForce RTX 3080 Laptop** (Edge is set to "high performance" in Windows graphics settings).
  The laptop also has Intel UHD graphics. If a browser runs on that instead, expect frames roughly
  10–20× slower than these numbers. The scene now shows a tip on screen when that happens.
- Views: **wide** (whole jellyfish), **front** (house and street), **interior** (main room),
  **bed** (standing in the main room looking through the arch at the bed).
- In the app, press **P** for the live stats overlay (fps, frame ms, draw calls, triangles,
  textures, shader programs, real lights, render size and GPU name).
- `node tools/profile.mjs high front` hides one part of the scene at a time to show what each part costs.

## Before and after

Frame time in milliseconds (lower is better). fps here is uncapped; a normal 60 Hz screen shows at most 60.

| Quality | View | Before ms | After ms | Speed-up | Before draw calls | After draw calls | Before triangles | After triangles |
|---|---|---|---|---|---|---|---|---|
| Low | wide | 3.4 | 1.6 | 2.1× | 382 | 93 | 2.08 M | 0.57 M |
| Low | front | 3.3 | 2.1 | 1.6× | 367 | 151 | 2.04 M | 0.95 M |
| Low | interior | 3.6 | 1.9 | 1.9× | 297 | 124 | 2.01 M | 0.85 M |
| Low | bed | 3.3 | 1.8 | 1.8× | 237 | 111 | 1.96 M | 0.82 M |
| **Medium** | wide | 6.5 | 2.1 | **3.1×** | 402 | 113 | 2.16 M | 0.61 M |
| **Medium** | front | 7.4 | 2.8 | **2.6×** | 387 | 171 | 2.12 M | 0.98 M |
| **Medium** | interior | 8.5 | 2.9 | **2.9×** | 317 | 144 | 2.09 M | 0.86 M |
| **Medium** | bed | 8.2 | 2.7 | **3.0×** | 257 | 131 | 2.04 M | 0.83 M |
| High | wide | 13.2 | 4.1 | 3.2× | 479 | 164 | 2.61 M | 0.89 M |
| High | front | 13.7 | 5.1 | 2.7× | 459 | 228 | 2.57 M | 1.26 M |
| High | interior | 17.7 | 5.5 | 3.2× | 390 | 195 | 2.56 M | 1.08 M |
| High | bed | 18.1 | 5.1 | 3.5× | 323 | 174 | 2.49 M | 1.02 M |

In frames per second (uncapped), Medium went from **118–154 fps to 345–476 fps**, and High from
**55–76 fps to 182–244 fps**. The worst-frame spikes on High (p95 of 40–107 ms before) are gone
(p95 now under 7 ms), because the shadow map is no longer redrawn every frame.

Other counts: real lights 9 → 3 (sun + 2 point lights), shadow-casting meshes 72 → 12,
meshes 372 → about 195, physical materials 61 → 31.

## What was slow, and what changed

| Culprit | Fix |
|---|---|
| **Pixel ratio**: High drew at 2× on a 250% screen, about 5.3 million pixels a frame | Low/Medium draw at 1×, High at 1.5×. Plus an automatic safety net: if fps stays under 50, the resolution drops in 10% steps (to 60% at most) and creeps back up when there's headroom. |
| **Cloud sea shader**: about 45 noise lookups per pixel, every frame, over half the screen (the single most expensive thing, 3.5 ms on High) | The cloud height and slope are baked **once** into a tileable 1024² texture at load; the deck now reads one texture per pixel. |
| **Sky shader**: two 5-octave noises per pixel for the wisps | The sky is rendered once into a cube texture at load; only the sharp sun disc is drawn live. |
| **8 point lights** × ~20 expensive physical materials | Two real lights left (the chandelier and the sleeping-pod lamp). The porch lantern, shelter lantern, basin, bedside lamp, bed hood, workbench and sconces are now glowing materials plus soft **glow halos** (`GlowSprites`, one draw call each group). The lights sit outside the interior group so hiding the interior never changes the light count (which would make every shader recompile). |
| **Shadows**: 72 casters re-rendered into a 4096² PCF-soft map **every frame** | The shadow map is drawn **once** (`shadowMap.autoUpdate = false`) and refreshed only when the quality changes or the door swings. Only big shapes cast (tagged with `caster()`): house shell, roof plates, ribs, porch hood, plinth, door, bed, shelter roof, street underside, background houses. Map size: 1024 on Low/Medium, 2048 on High. |
| **MeshPhysicalMaterial everywhere** (clearcoat + iridescence + sheen, evaluated per light) | Physical kept only for the hero roof plates, the jellyfish bell (clearcoat removed) and the fabrics. Walls, ribs, pearl, lacquer, glass, jelly body and interior surfaces are `MeshStandardMaterial` with `fakeFilm()`: a cheap angle-dependent rainbow tint on reflections that reproduces the oil-slick shimmer. |
| **~124+ separate meshes**, many sharing a material | `bakeStatic()` merges every static mesh that shares a material into one: interior 164 meshes → 54, street 46 → 22, house 18 → 16. Stalk rings merged. |
| **Too many triangles** (2+ M, and the shadow pass drew the casters again) | Shell grids, rafters, bed, cushions, railings and tendrils use fewer segments; `tube()` gives thin rods fewer sides automatically; distant jellyfish get lighter tentacles, arms, beads and towns. |
| **No LOD** | The house is a `THREE.LOD`: the full house within 45 m, a 37k-triangle stand-in beyond (wide shots). |
| **Interior always drawn** | The interior is only drawn when the camera is within 26 m of the house. Inside the house, the background district and the distant jellyfish's tentacles and towns are hidden. |
| **Ambient occlusion at full resolution** | Half resolution with fewer samples (High only). Bloom at half resolution. |
| Animations | Checked: nothing rebuilds geometry or materials per frame; tentacles and clouds animate in shaders. |

## How to add new buildings without losing frame rate

Follow `src/buildings/chitinHouse.js` as the template.

1. **Shared materials only.** Get materials from `materials()` in `src/materials/library.js`; never
   `new MeshPhysicalMaterial` inside a builder. If you need a new look, add it to the library once.
   Use Physical only for hero roof plates; everything else is Standard + `fakeFilm()`.
2. **Merge static geometry.** Build pieces however is convenient, then call `bakeStatic(group)` at
   the end. Mark anything that moves with `dynamic(obj)` (doors, animated bits) so it is left alone.
3. **Instance repeats.** Many copies of the same prop (pods, lamps, plants): `InstancedMesh`, or push
   them into a props "bag" (`src/props.js`) so they merge.
4. **Give it a far version.** Wrap detail + simple versions in a `THREE.LOD` (see `buildLowDetail`).
   Town buildings go through `src/district.js`, which batches every building into one `BatchedMesh`
   per material with near / far levels (switching to near only within 22 m *and* down at floor level).
5. **Interiors only when near.** Register the interior with the `InteriorManager` (`src/interiors.js`,
   wired up in `src/jelly.js`): it shows only the nearest interior within range, builds it the first time
   you approach, and keeps it cached. Only one interior is ever visible.
6. **No new real lights.** Use glowing materials (`glowWarm`, `glowTeal`, `podSkin`…) plus a
   `GlowSprites` halo. Bloom does the rest. The scene keeps a fixed set of lights (sun, sky light,
   chandelier, pod lamp); a district interior gives two light *anchors* and borrows the chandelier and
   pod lamp while it is showing.
7. **Shadows: big shapes only.** Tag shells and roofs with `caster()`; small props don't cast. Shadows are
   drawn once, so a static caster costs nothing per frame, but it does cost each time the map refreshes.
8. **Check it.** Press **P** in the app, and run `node tools/perf.mjs` before and after adding a building.

### Per-building budget

| | Draw calls | Triangles |
|---|---|---|
| Hero building, near (detail level) | ≤ 20 | ≤ 180 k (the chitin house: 16 / 174 k) |
| Ordinary building, near | ≤ 12 | ≤ 60 k |
| Any building, far level | ≤ 8 | ≤ 15 k (the hero house's far level is 37 k: fine for one, trim it for copies) |
| Interior (only when near, one at a time) | ≤ 60 | ≤ 250 k (current: 54 / 245 k) |
| Real lights | 0 | |

Whole-scene target on Medium: under ~250 draw calls and ~1.5 M triangles in any view.


## Round 4: the walkable district (12 buildings, 12 interiors, streets)

### Before / after (Medium, Steve's laptop resolution 1536×760 @ 2.5×)

The laptop kept switching between a fast and a throttled power state during this round (the same
round 3 build measured 435 fps in the morning and 89 fps in the evening on the wide view), so the fair
comparison is **round 3 and round 4 run back to back**, alternating, in the same state. Both builds ran
side by side (round 3 from a temporary git worktree on port 5211).

| view | round 3 fps | round 4 fps | round 3 calls / tris | round 4 calls / tris |
|---|---|---|---|---|
| wide | 89 | 87 | 113 / 606 k | 121 / 771 k |
| front | 69 | 56 | 171 / 979 k | 187 / 1301 k |
| interior | 67 | 68 | 144 / 862 k | 144 / 866 k |
| bed | 69 | 70 | 131 / 834 k | 131 / 838 k |
| town (new) | – | 65 | – | 109 / 850 k |
| streets (new) | – | 69 | – | 94 / 902 k |
| hall interior (new) | – | 69 | – | 99 / 712 k |
| tower interior (new) | – | 84 | – | 98 / 731 k |

(These are throttled-state numbers; in the fast state everything runs 3–4× faster.) Wide, interior and
bed are unchanged. The **front** view costs about 3 ms more, because two district towers now rise behind
the hero house and their iridescent roofs fill part of the screen. Every view stays inside the Medium
budget (max 191 calls, 1.33 M triangles). Full Low/Medium/High pairs are in `shots/perf-r4-pairs.txt`.

### Per-building numbers

| | Draw calls | Triangles |
|---|---|---|
| Whole district (12 buildings, all levels) | **8** (one `BatchedMesh` per material) | – |
| Each building, near level | – | 45–59 k (budget 60 k) |
| Each building, far level | – | 13–16 k (budget 15 k; the halls are 1 k over) |
| Each district interior | 17–32 | 76–111 k (budget 60 / 250 k) |
| Real lights added | 0 | |

### What made the difference

| Problem found | Fix |
|---|---|
| Each district `BatchedMesh` re-culled, re-sorted and re-uploaded its draw list **every frame** (cost ~0.5–1 ms each, even the 3k-triangle doors) | `perObjectFrustumCulled = false; sortObjects = false`, so a batch only updates when a building switches level. |
| From the platform, floor buildings 9 m below came within the near range and drew at full detail while the platform hid them | Near detail only within 22 m **and** when the camera is below the platform level. |
| 34 street lamps at the platform's full lamp detail (~5.6 k triangles each) | Street lamps use `tendrilLamp(…, detail 0.5)`. |
| Street clutter (lamps, kerb beads, pods) drawn in wide shots where it is sub-pixel | Hidden beyond 75 m from the jelly centre. |
| Round 3 hid the district while you're inside the hero house; the refactor had dropped it | Restored in `src/jelly.js` (district and streets hidden inside the hero house). |
| One shadow map now has to cover the whole town (±47 m instead of ±30 m) | Shadow map 2048 on Low/Medium and 4096 on High, so the sharpness is about the same; it is still drawn once, so this costs memory, not frame time (measured: no difference). |
