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
   `GlowSprites` halo. Brightness comes from the shared `GLOW` levels in `src/materials/library.js`
   (round 5), never a hand-picked number. Bloom does the rest. The scene keeps a fixed set of lights (sun, sky light,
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


## Round 5: glow fix and fuller district interiors

### Glow

| Before | After |
|---|---|
| Every builder picked its own emissive number (1.0 to 5.0) | One shared set in `src/materials/library.js`: `GLOW = { shell 0.5, subtle 0.7, lamp 1.25, fire 1.9 }`, used by every glowing material (lamps, pods, fire, window glass, glowing veins in walls and ceilings, water, threads, star charts) |
| Lamp pods rendered as flat white blobs | `glowCore()`: bright where you look straight in, dimmer and deeper amber toward the rim; lamp pods and the great lamp also get a veined, banded "egg" skin, so you see the lamp's surface and shape |
| Hearth: a white pool with white cones | Coal bed of dark crusts with glowing cracks; flames are hot orange with redder edges |
| Glow halos up to 2.5 m across at full strength, even when you stood next to them | `HALO` scales every halo (60% size, 50% strength), and a halo fades away as you walk up to it |
| Bloom: threshold 0.82, intensity 0.75, radius 0.72 (bright walls and lamps hazed the whole room) | Threshold 1.05, intensity 0.42, radius 0.55: only lamp cores and fire bloom |
| Lamp-keeper's top light sat on the great lamp's cage (intensity 6) | Lifted 1.3 m and halved; district room lights 20–40% lower |

Before/after pairs: `shots/round5/before*/` and `shots/round5/after*/` (`glow-lampkeeper.png` is Steve's
feedback shot; `glow-hearth.png` the fire), at High and Medium.

### Interiors

`src/buildings/roomDressing.js` runs after each room recipe. A theme per building function lists wall pieces
(sacks, chests, jars, fungi, scroll piles, cloth bolts, tools, rope, plate stacks, toys, nests…), floor
clusters (seating with a rug, prep tables, chart tables, toy mats, nests) and wall decor (tapestries, plaques,
herb bundles, skeins, small shelves), plus ceiling bundles and garlands. It places them wherever the recipe
left space, keeping the doorway, a lane to the middle, the tower stairs (it only tucks things under the high
part of the flight), the stairwell and the landing clear. New focal pieces: an orrery (stargazer), a chart table
(lookout), a lamp cart (lamp-keeper), a fungus garden (hermit). Everything merges into the room's existing
material batches.

| Interior | Draw calls before → after | Triangles before → after | First-build time |
|---|---|---|---|
| all 12 | 17–32 → 19–36 | 76–111 k → 95–165 k | 0.1–0.3 s → 0.2–0.45 s (once, on approach) |

Budget is 60 calls / 250 k triangles: every room is inside it.

### Frame rate (`node tools/perf.mjs`, round 4 and round 5 alternating on the same machine state)

The laptop was in its throttled state again (see round 4), so only back-to-back pairs compare fairly.

| Medium | round 4 fps | round 5 fps | round 4 calls / tris | round 5 calls / tris |
|---|---|---|---|---|
| wide | 40 | 37 | 121 / 771 k | 121 / 771 k |
| front | 24 | 25 | 187 / 1301 k | 187 / 1301 k |
| interior | 30 | 30 | 144 / 866 k | 144 / 866 k |
| bed | 30 | 30 | 131 / 838 k | 131 / 838 k |
| town | 30 | 30 | 109 / 850 k | 109 / 850 k |
| hall (hearth) | 36 | 33 | 99 / 712 k | 103 / 747 k |
| tower (stargazer) | 39 | 40 | 98 / 731 k | 104 / 756 k |

| High | round 4 fps | round 5 fps (two runs) |
|---|---|---|
| wide | 19 | 18 / 17 |
| interior | 16 | 17 / 15 |
| hall | 17 | 16 / 17 |
| tower | 21 | 21 / 20 |

Same speed within measurement noise; the fuller rooms add 4–6 draw calls inside a district building.
Raw output: `shots/round5/perf-*.txt`.

### Moving shadows (added mid-round)

Cause: the low sun got into district rooms through the closed door (the door leaf doesn't cast shadows),
the windows and seams in the shell, leaving sun patches and thin shadows (door trims, a few basins) on the
floors and rugs. The shadow map is only redrawn on events, and district doors swinging or an interior being
swapped in weren't among them, so those shadows sat in stale places and jumped when something else
triggered a redraw. N8AO, BatchedMesh level switches and the glow halos were checked and were not the cause
(screenshots with AO on and off are identical).

Fix: every district room gets an invisible light-proof liner (no colour, no depth, casts into the shadow map
only; 1 draw call), district furniture never casts, and the shadow map is redrawn while a district door
swings and when the shown interior changes. Before/after: `shots/round5/moving-shadows-before-after-*.png`
and `tools/shadowcheck.mjs`.

Perf after the fix (GPU not throttled this time, so fps are much higher than the runs above; compare draw calls):

| Medium | fps | draw calls / triangles |
|---|---|---|
| wide | 217 | 121 / 771 k |
| front | 167 | 187 / 1301 k |
| interior | 172 | 144 / 866 k |
| town | 161 | 109 / 850 k |
| streets | 169 | 94 / 902 k |
| hall (hearth) | 161 | 104 / 747 k |
| tower (stargazer) | 222 | 105 / 756 k |

## Round 6: the Assembly Bell and the tunnel

### What keeps it fast with two jellies
- **One town at full detail.** Only the jelly you're in (or clearly nearest, when looking from outside) has its
  full town: batched buildings at near/far detail, streets, lamps, planters, walking rules and interiors. The
  other jelly shows a **stand-in**: its buildings' far level merged into one mesh per material (5 draw calls).
- **Lazy build.** The Assembly Bell's town isn't built at start-up. It's built the first time you go there
  (tunnel midpoint, key 2, or a view), over several frames, with a small "Building…" note on screen. After that
  it's kept and the swap is just show/hide.
- **Shared lights.** Both jellies' interiors borrow the same two real point lights (still 3 lights in total).
- **Tunnel sway in the vertex shader**; the walkway floor moves only a few cm. Iris doors cut a hole in the bell
  membrane in the shader (no new geometry).

### Costs measured on their own (Medium)
| Part | Draw calls | Triangles | Guide (ROADMAP) |
|---|---|---|---|
| Assembly Bell stand-in (whole town, far level) | 5 | 128 k | ≤ 8 / ≤ 60 k (over on triangles) |
| Tunnel (membrane, deck, hoops, rails, beads, tendrils, two iris doors) | 12 | 55 k | ≤ 6 / ≤ 40 k (over) |
| Assembly Hall interior | 30 | 184 k | ≤ 60 / ≤ 250 k |
| The other six interiors in jelly 2 | 24–28 | 80–172 k | ≤ 60 / ≤ 250 k |

The whole scene still fits (below), so these are noted as things to trim before adding jelly 3: the stand-in
could drop plate rows and use a coarser shell, and the tunnel's hoops, rails and beads could merge into one mesh.

### Frame rate (`node tools/perf.mjs`, Medium, GPU unthrottled; full output in shots/round6/perf-r6-medium.txt)
Round 5 numbers for the same views are in shots/round5/perf-r5-shadowfix.txt (the GPU was busier that day, so
compare the draw calls and triangles rather than the fps).

| View | fps | frame ms | draw calls | triangles | round 5 calls / triangles |
|---|---|---|---|---|---|
| wide | 286 | 3.5 | 143 | 999 k | 121 / 771 k |
| front | 270 | 3.7 | 199 | 1399 k | 187 / 1301 k |
| interior | 303 | 3.3 | 156 | 960 k | 144 / 866 k |
| town | 333 | 3.0 | 121 | 947 k | 109 / 850 k |
| streets | 345 | 2.9 | 106 | 999 k | 94 / 902 k |
| hall (Hearth Hall) | 333 | 3.0 | 120 | 900 k | 104 / 747 k |
| tower (Stargazer) | 357 | 2.8 | 117 | 854 k | 105 / 756 k |
| jellies (both, from outside) | 312 | 3.2 | 152 | 1054 k | new |
| tunnel (outside) | 476 | 2.1 | 85 | 427 k | new |
| inside the tunnel | 455 | 2.2 | 70 | 389 k | new |
| Assembly plaza | 385 | 2.6 | 80 | 546 k | new |
| Assembly Bell (outside) | 400 | 2.5 | 90 | 473 k | new |
| Assembly Hall (inside) | 345 | 2.9 | 102 | 758 k | new |
| Assembly Hall gallery | 263 | 3.8 | 175 | 1428 k | new |
| Council House (inside) | 385 | 2.6 | 91 | 769 k | new |

Worst view: **199 draw calls** (budget 250) and **1.43 M triangles** (budget 1.5 M, the Assembly Hall gallery,
which sees the whole tiered hall plus the town through the door). Jelly 1's views went up by about 12 calls and
about 100 k triangles: that's the tunnel and the Assembly Bell's stand-in in the distance.

### Walking the tunnel (`node tools/tunnelwalk.mjs`, Medium; output in shots/round6/tunnelwalk.txt)
Walking (running) from jelly 1's jetty to jelly 2 takes about 11 s. The iris doors open as you come within
about 7 m and close behind you. The towns swap at the midpoint: the first time, building the Assembly Bell's
town costs one frame of about 135 ms. Arriving on the plaza, the nearest rooms are built as you approach
(0.1–0.2 s each, as in round 5). Building rooms in slices over several frames is still the main next step for
smoothness.


## Round 7: the Temple of the Tide, long see-through tunnels, the ghost-shadow fix

### The moving "ghost shadows" (fixed)
- **What they were:** soft dark or light rectangles that slid across floors, pools and walls as the camera
  moved, mostly round lamps, sconces and over water. They showed on High at Steve's real resolution
  (3840×1900), and not in the small headless shots.
- **Evidence:** a new check (`__app.staleCheck()`) redraws the sun's shadow map at every step and compares
  the frames: the difference was 0.00 everywhere, so the shadow map was never stale. Turning off only the
  ambient-occlusion pass (N8AO) made the blocks vanish, and they never appeared on Medium (which has no AO).
- **Cause:** N8AO switches on a "transparency aware" mode by itself when the scene has transparent objects.
  It re-draws them into extra buffers and fades the shading by their alpha. Every glow halo (a flat square
  sprite) and additive glow wrote full alpha over its whole square, so the shading was cut out in squares
  that moved with the view. The large AO radius also left soft dark "echo" blobs round rims.
- **Fix:** transparency-aware mode and its auto-detection off (`src/renderer.js`); glow sprites and additive
  meshes are tagged so AO treats them as opaque (`aoSafe()` in `src/optimize.js`, applied to streets, towns
  and every interior as it's built); AO radius 1.4 → 0.6 and distance falloff 1.0 → 0.5. As a bonus, High
  no longer draws the scene's transparent objects two extra times every frame.
- **Proof:** `node tools/shadowcheck.mjs shots/round7/shadows "" all` with `Q=medium` and `Q=high`: 5-step
  moving-camera sequences in the Assembly Hall, the Assembly plaza, two Chitin Quarter rooms (Nursery,
  Hearth Hall), the hero house, tunnel 1, the temple and the temple plaza. No blocks in any frame; the
  stale-shadow difference stays at 0.00–0.06 (output in shots/round7/shadows/shadowcheck.txt). Before/after
  crops of Steve's spot: shots/round7/shadows/BEFORE-… and AFTER-assembly-hall-high-crop.png.

### Tidy-up
| | Round 6 | Round 7 | Guide |
|---|---|---|---|
| Assembly Bell stand-in | 5 calls / 128 k | 5 / 10.7 k | ≤ 8 / ≤ 60 k |
| Chitin Quarter stand-in | 5 / 163 k | 5 / 13.4 k | ≤ 8 / ≤ 60 k |
| Temple of the Tide stand-in | (new) | 5 / 9.2 k | ≤ 8 / ≤ 60 k |
| A tunnel (near) | 12 / 55 k (140 m) | 5 / 39 k (~330 m long) | ≤ 6 / ≤ 40 k |
| Hall far level | 16 k | 13 k | ≤ 15 k |

- Stand-ins now use their own lighter level (simple curved scales without rims or spines, a coarse shell, a
  plain plinth), ~1–2 k triangles a building.
- The tunnel is now 5 meshes: inside skin, outside skin, one shell mesh (every hoop, bead, jetty and iris
  frame), the iris petals (one instanced mesh for both doors) and the tendrils.
- **Rooms build in slices.** The room builders are generators that pause between pieces (shell ceiling, each
  band of the wall, the recipe's sections, dressing, the final merge). The interior manager runs about
  12 ms of slices a frame while you approach. The window-cutting test in `buildShell` was also made much
  cheaper (it now rejects most cells with a height check), which by itself cut the temple's room from
  0.53 s to 0.09 s and tower rooms from ~0.27 s to ~0.07 s. Longest single slice now: 20–40 ms
  (the Assembly Hall's recipe ~76 ms); before, a whole room was one block of 0.1–0.8 s.
- **Town builds in slices.** A town's streets are laid over several frames (one piece per frame). The worst
  frame when a town is first built dropped from ~181 ms to ~78 ms.

### Costs measured on their own (Medium; shots/round7/measure-part-e.txt)
| Part | Draw calls | Triangles | Guide |
|---|---|---|---|
| A jellyfish (bell, body, stalk, tentacles) | 12 | 113 k | (part of the in-jelly ≤ 170 / 1.1 M) |
| Stand-ins: Chitin Quarter / Assembly Bell / Temple | 5 / 5 / 5 | 13.4 k / 10.7 k / 9.2 k | ≤ 8 / ≤ 60 k |
| Tunnel 1 (352 m door to door, 331 m of tube) | 5 | 39.1 k | ≤ 6 / ≤ 40 k |
| Tunnel 2 (358 m, 337 m of tube) | 5 | 39.5 k | ≤ 6 / ≤ 40 k |
| Spiral Temple interior | 29 | 216 k | ≤ 60 / ≤ 250 k |
| Shrines: Offering / Bell-Ringer / Pilgrims / Censers / Tide-Watcher | 31 / 26 / 30 / 20 / 26 | 115 k / 123 k / 132 k / 95 k / 123 k | ≤ 60 / ≤ 250 k |

### Frame rate (`node tools/perf.mjs`, Medium; full output in shots/round7/perf-r7-medium.txt, round 7 start in perf-r7-before-medium.txt)
The laptop GPU's speed wandered a lot between runs this round (the same view measured 345 fps in one run and
208 in the next), so compare the draw calls and triangles; every view stayed well above 60 fps in every run.

| View | fps | frame ms | draw calls | triangles | start of round 7 |
|---|---|---|---|---|---|
| wide | 208 | 4.8 | 135 | 913 k | 143 / 999 k |
| front | 156 | 6.4 | 201 | 1445 k | 199 / 1399 k |
| interior | 200 | 5.0 | 158 | 1031 k | 156 / 960 k |
| town | 200 | 5.0 | 123 | 994 k | 121 / 947 k |
| streets | 227 | 4.4 | 108 | 1053 k | 106 / 999 k |
| hall (Hearth Hall) | 192 | 5.2 | 122 | 955 k | 120 / 900 k |
| tower (Stargazer) | 213 | 4.7 | 119 | 965 k | 117 / 854 k |
| both jellies | 200 | 5.0 | 152 | 978 k | 152 / 1054 k |
| three jellies | 185 | 5.4 | 169 | 1042 k | new |
| tunnel 1 (outside) | 370 | 2.7 | 84 | 371 k | 85 / 427 k |
| in tunnel 1 | 370 | 2.7 | 86 | 398 k | 70 / 389 k |
| tunnel 2 (outside) | 455 | 2.2 | 69 | 332 k | new |
| in tunnel 2 | 400 | 2.5 | 69 | 332 k | new |
| Assembly plaza | 159 | 6.3 | 83 | 601 k | 80 / 546 k |
| Assembly Bell (outside) | 152 | 6.6 | 75 | 478 k | 90 / 473 k |
| Assembly Hall (inside) | 133 | 7.5 | 105 | 817 k | 102 / 758 k |
| Assembly Hall gallery | 105 | 9.5 | 189 | 1369 k | 175 / 1428 k |
| Council House | 128 | 7.8 | 110 | 895 k | 91 / 769 k |
| Temple (outside) | 164 | 6.1 | 77 | 482 k | new |
| Temple plaza | 159 | 6.3 | 85 | 788 k | new |
| climbing the spiral | 152 | 6.6 | 97 | 878 k | new |
| temple altar | 127 | 7.9 | 94 | 767 k | new |
| Offering Shrine | 112 | 8.9 | 194 | 1316 k | new |
| Bell-Ringer's Pod | 110 | 9.1 | 114 | 891 k | new |
| Pilgrims' Rest | 244 | 4.1 | 108 | 869 k | new |
| Censer Store | 294 | 3.4 | 89 | 832 k | new |
| Tide-Watcher's Hut | 312 | 3.2 | 84 | 657 k | new |

Worst view: **201 draw calls** and **1.45 M triangles** (the hero-house front view; budget 250 / 1.5 M).
Before the tunnel trim it was 1.51 M, just over: the long tunnels are what pushed it, and trimming them to the
40 k guide brought it back under.

### Walking the tunnels (`node tools/tunnelwalk.mjs`, Medium; shots/round7/tunnelwalk-*.txt)
| Walk | Time (running) | Town swap at | Biggest sway the eye rides | Worst frame in the tube |
|---|---|---|---|---|
| Tunnel 1, jelly 1 → 2 | 60 s | the midpoint (s = 0.50) | 1.37 m | ~27 ms |
| Tunnel 1, jelly 2 → 1 | 60 s | s = 0.50 | 1.37 m | ~83 ms (at the swap) |
| Tunnel 2, jelly 2 → 3 | 61 s | s = 0.51 | 1.60 m | ~30 ms |
| Tunnel 2, jelly 3 → 2 | 61 s | s = 0.50 | 1.56 m | ~30 ms |

Still left: one frame of ~0.2–0.26 s about 10 m after stepping off a tunnel into a jellyfish you haven't been in
before (the first-time shader set-up for that town's buildings); after that it's smooth.

## Round 8: the Playground Bell, tunnel 3, no more first-visit stutter

### What keeps it fast with four jellies
- **The play park** (`src/playground.js`) is merged per shared material. Everything that moves (swing pods,
  the carousel, the wobbling pads) shares one vertex-shader material, `playShell`, so the motion costs nothing
  on the CPU. Moving parts don't cast shadows.
- **The jellies you're not in** show 45% of their tentacles. The backdrop jellies are coarser (bell 48 segments,
  60 tentacles, low-poly canals). Together that took the hero front view from 1.55 M to 1.45 M triangles.
- **First-visit stutter**, three fixes:
  1. The town's shaders are compiled one object per (material, kind of mesh). `compile()` only made one
     variant per material, so batched and plain versions were missed.
  2. The shared room lights' branch is switched on during the compile, so the light count matches.
  3. A set of stand-in "proxy" meshes compiles every shared material in every form at load time (22 materials,
     about 50 ms behind the loading screen).

  Arriving at the Temple went from a 0.33 s frame to about 0.08–0.15 s.

### Costs measured on their own (Medium)
| Part | Draw calls | Triangles | Guide |
|---|---|---|---|
| Stand-ins: Chitin Quarter / Assembly / Temple / Playground | 5 / 5 / 5 / 5 | 14.2 k / 11.3 k / 9.6 k / 9.6 k | ≤ 8 / ≤ 60 k (aim ≤ 5 / 12 k) |
| Tunnel 3 (359 m door to door) | 5 | 39.6 k | ≤ 6 / ≤ 40 k |
| Tunnels 1 / 2 | 5 / 5 | 39.1 k / 39.5 k | ≤ 6 / ≤ 40 k |
| Playground rooms: Acorn / Snack / Toy / Ball-Pit / Puppet / Minders / Bunk | 34 / 25 / 37 / 27 / 25 / 24 / 33 | 135 k / 93 k / 126 k / 189 k / 120 k / 122 k / 152 k | ≤ 60 / ≤ 250 k |

Each room builds in 6–7 slices, the biggest slice taking 18–43 ms.

### Frame rate (`node tools/perf.mjs`, Medium, 1536×760 @ 2.5×; full output in shots/round8/perf-r8-medium.txt)
| View | fps | frame ms | draw calls | triangles | end of round 7 |
|---|---|---|---|---|---|
| wide | 213 | 4.7 | 159 | 984 k | 135 / 913 k |
| front (busiest) | 172 | 5.8 | 209 | 1454 k | 201 / 1445 k (1548 k before the trim) |
| interior | 217 | 4.6 | 153 | 1005 k | 158 / 1031 k |
| town | 200 | 5.0 | 132 | 1006 k | 123 / 994 k |
| streets | 208 | 4.8 | 131 | 1137 k | 108 / 1053 k |
| both jellies | 159 | 6.3 | 161 | 987 k | 152 / 978 k |
| Four jellies | 164 | 6.1 | 180 | 1089 k | (three: 169 / 1042 k) |
| tunnel 1 / in tunnel 1 | 270 / 244 | 3.7 / 4.1 | 91 / 93 | 371 k / 408 k | 84 / 371 k |
| tunnel 2 / in tunnel 2 | 303 / 250 | 3.3 / 4.0 | 76 / 76 | 342 k | 69 / 332 k |
| tunnel 3 / in tunnel 3 | 303 / 270 | 3.3 / 3.7 | 91 / 91 | 369 k | new |
| Assembly Hall gallery | 127 | 7.9 | 210 | 1439 k | 189 / 1369 k (1527 k before the trim) |
| Offering Shrine | 145 | 6.9 | 195 | 1367 k | 194 / 1316 k |
| Playground plaza | 200 | 5.0 | 113 | 739 k | new |
| Great Play Frame (climbing) | 139 | 7.2 | 206 | 1439 k | new (1528 k before the trim) |
| Playground (outside) | 179 | 5.6 | 108 | 625 k | new |
| Ball-Pit Hall | 149 | 6.7 | 124 | 871 k | new |
| Puppet / Snack / Bunk / Acorn / Minders / Toy | 167 / 120 / 185 / 159 / 175 / 125 | | 112 / 194 / 109 / 120 / 101 / 178 | 694 k / 1416 k / 660 k / 777 k / 650 k / 1305 k | new |

The other views are in the raw file and all sit under 200 calls and 1.15 M triangles. Worst views: **210 draw calls**
and **1.45 M triangles** (budget 250 / 1.5 M).

### Walking the tunnels (`node tools/networkcheck.mjs`, which walks every tunnel both ways; shots/round8/)
- Every walk ends in the right jellyfish, and the town swap happens at the midpoint (s = 0.50–0.51).
- Arrival frames are now about 80–150 ms, down from 0.2–0.33 s.
- The laptop's speed wandered a lot between runs. The same walk measured worst frames of 123 ms in one run and
  522 ms in the next.
- Still left: when a walk starts within seconds of loading, the first rooms by jelly 1's tunnel-3 door (the
  Stargazer and the Workshop) can cost a 0.3–0.5 s frame the first time they're shown. They appear before their
  warm-up queue has run.

## Round 9: the Drift Bazaar, tunnel 4, first-load room warm-up

### What keeps it fast with five jellies
- **The market** (`src/bazaar.js`) is merged per shared material: 14 meshes for the whole Grand Awning, the food court,
  every stall, the lantern strings and the clutter. Everything that moves (stall canopies, hanging goods, lantern strings)
  shares the Playground's motion shader (`motionPatch` in `src/playground.js`), so it costs nothing on the CPU. Only the
  awning's plates and ribs cast shadows. A first trim took the market from 293 k to 236 k triangles (fewer tube segments
  on the awning rims, legs and stall posts, smaller hanging beads).
- **Jelly 1's platform from far away**: when you're in another jellyfish, the hero platform keeps only its deck and
  underside. Its railings, lamps, coral, plants, glowing beads and tendrils are hidden: about 16 draw calls and 230 k
  triangles saved from every view in jellies 2–5.
- **Backdrop jellies** no longer draw their stalk glow rings, stalk core or rim beads (a pixel or two at 600 m+):
  15 draw calls saved in every outdoor view.
- **Far tunnels**: when you're in neither of a tunnel's two jellyfish, its skin swaps to a coarse index (a quarter of the
  triangles). That brought the hero front view back to 1.48 M once tunnel 4 joined it.
- **Walking rules**: a jellyfish's obstacles are skipped outright when you're more than 60 m from it, and the market's
  hundreds of stall obstacles are bucketed on a 2 m grid. navcheck went from over 15 minutes (it timed out) to 5 minutes.
- **First-load stutter (left from round 8)**: the two rooms nearest each tunnel door of the starting jellyfish (for
  jelly 1: the Stargazer and the Workshop by tunnel 3) are now built, compiled and drawn once behind the loading screen
  (about 3–4 s on the throttled laptop). Starting a walk right after loading no longer hits a 0.3–0.5 s frame there.

### Costs measured on their own (Medium)
| Part | Draw calls | Triangles | Guide |
|---|---|---|---|
| Bazaar stand-in | 5 | 10 k | ≤ 8 / ≤ 60 k (aim ≤ 5 / 12 k) |
| Tunnel 4 (355 m door to door) | 5 | 39 k near, about 26 k far | ≤ 6 / ≤ 40 k |
| The Bazaar (jelly you're in): market / district / streets / jelly body | 14 / 8 / 12 / 12 | 236 k / 216 k / 109 k / 113 k | ≤ 170 / ≤ 1.1 M for the whole jelly |
| Bazaar rooms: Tea Hall / Guild / Weigh-House / Lantern-Maker / Cloth / Curios / Porters | 32 / 28 / 23 / 23 / 24 / 29 / 27 | 176 k / 207 k / 82 k / 111 k / 96 k / 113 k / 146 k | ≤ 60 / ≤ 250 k |

Each room builds in 6–10 slices, the biggest slice taking 32–76 ms.

### Frame rate (`node tools/perf.mjs`, Medium, 1536×760 @ 2.5×; full output in shots/round9/perf-r9-medium.txt)
**Caution on fps:** during this run the laptop's GPU was hot (86–89 °C) and throttled to 930 MHz (normal boost is
2100 MHz), see shots/round9/gpu.txt. Most views read about 60 fps / 16.7 ms, a few 20–40 fps, against 120–300 fps in
round 8. That is the throttling, not the scene: draw calls and triangles are what to compare, and those are reliable.

| View | draw calls | triangles | end of round 8 |
|---|---|---|---|
| wide | 160 | 1010 k | 159 / 984 k |
| front (busiest) | 210 | 1479 k | 209 / 1454 k (1500 k before the far-tunnel trim) |
| Five jellies | 201 | 1187 k | (four: 180 / 1089 k) |
| tunnel 4 / in tunnel 4 | 80 / 92 | 372 k / 391 k | new |
| Bazaar square (under the awning) | 118 | 863 k | new |
| Market lane | 101 | 861 k | new |
| Bazaar (outside) | 102 | 731 k | new |
| Tea & Food Hall | 110 | 871 k | new |
| Guild / Weigh-House / Lantern-Maker / Cloth / Curios / Porters | 200 / 93 / 104 / 104 / 127 / 195 | 1384 k / 690 k / 811 k / 669 k / 825 k / 1233 k | new |
| Great Play Frame / Snack Stall / Assembly gallery | 195 / 196 / 191 | 1238 k / 1276 k / 1230 k | 206 / 1439 k, 194 / 1416 k, 210 / 1439 k |

Worst views: **210 draw calls** (front) and **1.48 M triangles** (front). Budget is 250 / 1.5 M. Views inside jellies 2–5
dropped by up to 200 k triangles thanks to the far-platform trim. The worst spot in the screenshot run was outside the
Tea & Food Hall door: 248 calls / 1.62 M before the trims, about 219 / 1.30 M after.

### Walking and shadows
- networkcheck (shots/round9/networkcheck.txt): 5 jellies, 4 tunnels, graph connected, no bell over two doors, route
  1 → 2 → 3 → 5 found, all 8 walks end in the right jellyfish (worst frames 85–175 ms).
- tunnelwalk, tunnel 4 run on its own (shots/round9/tunnelwalk/): swap at s = 0.50–0.51, worst frame 124 ms going back.
  Going forward hit a 1.24 s frame, but navcheck was running in parallel then (every frame was already 60–100 ms).
  In the networkcheck run on its own, the worst forward frame was 94 ms.
- navcheck (shots/round9/navcheck.txt): every building's ground floor and every tower's upper floor reachable, plus the
  food court, all four market lanes, the outer walk and the reserved-door gap. Fixed on the way: the Porters' Rest stair
  was pinched to a half-metre gap by the tower's narrow waist. Up on a tower's stair the wall margin is now 0.1 m.
- shadowcheck on Medium and High (shots/round9/shadows/): 0.00 at the Bazaar plaza, the Tea & Food Hall and every older
  spot. Tunnels show 0.02–0.24 on single frames: that's the tube swaying between renders, as in round 8.

## Round 10: the Hatchery Garden, tunnels 5 and 6, the ring closed

Measured on Medium (`node tools/perf.mjs r10`, full table in shots/round10/perf-r10-medium.txt, 64 views). As before,
draw calls and triangles are the numbers to trust; frame times move with the laptop's GPU state (see below).

| View | draw calls | triangles | end of round 9 |
|---|---|---|---|
| All six jellies (the opening view) | 212 | 1222 k | five: 201 / 1187 k |
| front (busiest) | 216 | 1468 k | 210 / 1479 k |
| wide | 155 | 945 k | 160 / 1010 k |
| tunnel 5 / in tunnel 5 | 144 / 122 | 662 k / 550 k | new |
| tunnel 6 / in tunnel 6 | 106 / 147 | 540 k / 642 k | new |
| Growing Court | 130 | 860 k | new |
| Hatchery (outside, the most calls) | 226 | 1167 k | new |
| Nursery Dome / Greenhouse | 125 / 213 | 869 k / 1305 k | new |
| Keeper / Seed Vault / Potting Shed / Spore Lab / Roost | 202 / 131 / 122 / 119 / 135 | 1356 k / 911 k / 881 k / 882 k / 852 k | new |
| Porters' Rest / Traders' Guild | 225 / 208 | 1374 k / 1394 k | 195 / 1233 k, 200 / 1384 k |

**Worst view: front (jelly 1's hero house), 216 draw calls and 1.47 M triangles. The most draw calls: Hatchery (outside),
226.** Budget is 250 / 1.5 M, and every one of the 64 views is under it. Views in jellies 4 and 5 gained 50–150 k
triangles because the Hatchery stand-in and tunnels 5 and 6 are now in shot.

Hatchery pieces:
- Town at full detail, inside the jelly: the court plus 7 buildings about 120 calls / 860 k.
- Stand-in: 9.5 k triangles (budget 12 k).
- Each room (interiorStats, budget 60 / 250 k): Nursery 24 / 101 k, Greenhouse 25 / 123 k, Keeper 36 / 168 k,
  Seed Vault 26 / 156 k, Potting Shed 19 / 106 k, Spore Lab 24 / 116 k, Roost 22 / 121 k.
- Room builds: 58–98 ms in 6–7 slices, the largest slice 32 ms.
- No new lights. The garden's glow is one merged mesh plus one instanced mesh at the shared *subtle* level, and each
  room's glowing bits are merged into one mesh too.
- The garden's movement (fronds, motes, hatchlings) is all in the vertex shader. Only the still parts cast shadows
  (bed walls, terrace, mound).

Trims made to fit the sixth jelly and two more tunnels:
- A tunnel you're in neither end of now hides its tendrils, and its shell draws only the "far" part: every other hoop,
  without the floor beads or jetties (one draw range on the same mesh). The front view went from 1.56 M to 1.47 M.
- The tentacles on jellies you're not in drop from 45 % to 30 % of their count.
- The fifth backdrop jelly at (-1000, 10, 420) went: it hung 470 m from the Hatchery and read as a seventh ring jelly.

### Walking, network and shadows
- networkcheck (shots/round10/networkcheck.txt): 6 jellies, 6 tunnels (352–359 m door to door), graph connected, no bell
  over two doors, routes found to every jelly, and all 12 walks (every tunnel both ways) end in the right jellyfish.
- navcheck (shots/round10/navcheck.txt): every building's ground floor and every tower's upper floor reachable in all six
  jellies, plus the Growing Court's paths (round the mound, between the bed rings, the outer walk, both tunnel doors, the
  Nursery path). Two fixes on the way:
  - The grow-beds' collision bulged about 1.3 m into the paths between them, leaving a 0.8 m squeeze. It's now two rows
    of smaller circles that hug the bed corners, and the paths are 2.4 m clear.
  - The Keeper's House look-out bench and spyglass sat across the top of the stair. They've moved round the room.
- shadowcheck on Medium and High (shots/round10/shadows/): 0.00 at the Growing Court and the Greenhouse, and at every
  older spot.
  - Tunnels show 0.00–0.12 on single frames.
  - Three single readings jumped (tunnel 4 1.0, tunnel 5 0.7, hero/Playground plaza 0.08). A recheck of those spots on both
    qualities gave 0.00–0.05 everywhere, so they were frame stalls, not ghost shadows.
- A first-visit hitch found and fixed: the garden's sprouts and bulbs are *instanced* meshes, a shader variant the
  load-time warm-up didn't make, so they compiled on arrival (241 ms). The warm-up now also compiles an instanced proxy
  for every shared material.

### The laptop's power state (why frame times are high this round)
Every tunnel walk this round had a worst frame of about 500 ms (round 9: 85–175 ms). That is the machine:
- Standing perfectly still in jelly 1 for a minute gives a ~500 ms stall about once a second.
- The round 9 code, unpacked into a temporary folder and run side by side, shows exactly the same.
- At the time the GPU sat in power state P8 at 210–495 MHz (plugged in, Windows "Balanced"). During round 9 it ran at
  about 930 MHz.

The CPU is idle during those frames, so the browser is waiting on the graphics card. Re-measure frame times with the
laptop on "Best performance" before reading anything into them. Draw calls and triangles are unaffected.

## Round 11: organic movement (bells pulse, jellies bob, tunnels flex)

No new draw calls, triangles, lights or materials. All the movement is shader uniforms plus one root transform per
jelly. Nothing is rebuilt per frame.

| View (Medium) | round 10 | round 11 |
|---|---|---|
| front (busiest) | 216 / 1468 k | 216 / 1468 k |
| All six jellies | 212 / 1222 k | 212 / 1222 k |
| Hatchery (most calls) | 226 / 1167 k | 226 / 1167 k |
| every one of the 64 views | under 250 / 1.5 M | identical numbers (shots/round11/perf-r11-medium.txt) |

Shader programs at load: 86 (round 10's warm-up was compiling an instanced copy of every shared material, about 22
extra programs. Now only the garden's sprouts and bulbs get one). The bell pulse added one program, for the canals.

### Acceleration (shots/round11/motion-table.txt, computed from src/motion.js over 10 minutes)
| Jelly | bob | peak vertical acceleration |
|---|---|---|
| 1 Chitin Quarter | 0.60 m @ 13 s + 0.25 m @ 19 s | 0.167 m/s^2 |
| 2 Assembly Bell | 0.50 m @ 11 s + 0.25 m @ 21 s | 0.186 m/s^2 |
| 3 Temple of the Tide | 0.70 m @ 14 s + 0.20 m @ 23 s | 0.156 m/s^2 |
| 4 Playground Bell | 0.38 m @ 9.5 s + 0.20 m @ 17 s | 0.194 m/s^2 (the highest) |
| 5 Drift Bazaar | 0.55 m @ 12 s + 0.25 m @ 20 s | 0.173 m/s^2 |
| 6 Hatchery Garden | 0.60 m @ 12.5 s + 0.20 m @ 18 s | 0.176 m/s^2 |

Tunnels:
- Each end follows its jelly exactly. The middle gets the smooth blend of both ends, with half of it taken out at
  mid-span (`END_MID`), because the middle already sways (round 7).
- With the sway lined up against the bob in the worst way, the worst point anywhere on any tunnel is 0.193 m/s². That
  is at a doorway, where it equals the jelly's own bob. Mid-span: 0.08–0.09 from the bob plus 0.08–0.10 from the old
  sway.
- Without the mid-span softening it was 0.26, which is why the softening is there.
- All bob frequencies are under 0.11 Hz.

### Walking
- Every frame, the order is: move the jellies and the tunnel ends, then walk (the ground is read live), then the camera.
- The walker is carried by the floor exactly: in the proof, the eye stayed at the same 1.62 m above the moving platform
  at every step.
- tunnelwalk on all 12 walks (networkcheck): all end in the right jelly, worst frames 53–138 ms (the GPU was out of
  its power-saving state again).
- The largest one-frame eye-height step is 0.05–0.09 m. These come from running down a jetty ramp and from the
  test's start-up settle, not the bob: the same walk with the movement frozen (`?still`) gives the same steps
  (0.068 vs 0.071 m at the same spot). The bob itself moves the eye under 1 cm per frame.
- navcheck: everything reachable in all six jellies (0 failures).
- doors.mjs: all 47 doors open.
- A borrowed interior light (the Cloak Pod in jelly 2 uses jelly 1's lights) stayed at exactly the same height in its
  room over 30 samples while the two jellies bobbed out of step.

### Shadows while everything moves
- The sun and its shadow camera ride the active jelly's bob every frame (`rideSun` in main.js). The map isn't redrawn:
  in the light's view the town doesn't move at all, so the old map stays exact and needs no texel snapping.
- shadowcheck on Medium and High (shots/round11/shadows/), run with everything bobbing and pulsing: the largest
  stale-shadow reading anywhere is 0.03, including tunnels, the Hearth Hall, the Assembly Hall and plaza, the temple,
  the Bazaar, the Growing Court and the Greenhouse. Round 10 had single spikes up to 1.0.

### Reduce motion
- Key M or the button. The bob eases to 0, the pulse to 25 % of its size and 60 % of its speed.
- Measured ease: halfway after 0.2–0.3 s, within 5 % after about 1 s, settled by 1.7 s.
- Stored in localStorage; on by default with prefers-reduced-motion.

## Round 12: the hub (Assembly Bell in the middle, 10 tunnels, tunnels 20 % smaller)

No new lights, no new materials (each tunnel's skin was already its own material instance; the distant level only
changes its opacity). No new shader programs at load (86, as round 11). All sway, flex and bob still in the vertex
shaders.

### Layout and tunnel lengths
The Assembly Bell sits at the hub; the other five are on a ring of radius `RING_R` = 335 m, 72 degrees apart (order
1 - 4 - 6 - 5 - 3). Jelly 1 stays at the origin. Closest two jellies: 335 m (hub to ring); round the ring 394 m.

| Tunnel | Joins | Door to door (jetty foot to jetty foot) | Tube alone |
|---|---|---|---|
| 1 | 1 - 2 (spoke) | 268 m | 246 m |
| 2 | 2 - 3 (spoke) | 270 m | 249 m |
| 8 | 2 - 4 (spoke, new) | 267 m | 246 m |
| 9 | 2 - 5 (spoke, new) | 267 m | 246 m |
| 10 | 2 - 6 (spoke, new) | 269 m | 248 m |
| 3 | 1 - 4 (outer) | 328 m | 307 m |
| 4 | 3 - 5 (outer) | 328 m | 306 m |
| 5 | 4 - 6 (outer) | 329 m | 308 m |
| 6 | 5 - 6 (outer) | 331 m | 309 m |
| 7 | 3 - 1 (outer, new) | 328 m | 307 m |

Round 10/11: 352-359 m door to door. Spokes are 75 % of that, the outer ring 92 %, the network average 84 %. On a
regular pentagon the side is 1.176 x the radius, so a radius that made the outer tunnels 80 % (~285 m) would have made
the spokes ~190 m. 335 m keeps the spokes "long-ish" (a ~45 s walk) and the outer ring under 360 m.

Spacing (tools/doorcheck.mjs, shots/round12/doorcheck.txt): two tunnels never come within 44 m of each other outside the
bells (tunnels 1 and 7 leaving jelly 1); the closest any tunnel passes another jelly's centre is 279 m.

### Tunnel size (TS = 0.8 in src/tunnel.js)
| | round 7-11 | round 12 |
|---|---|---|
| tube radius / centre height | 2.3 / 1.55 m | 1.84 / 1.24 m |
| floor to roof | 3.85 m | 3.08 m |
| floor half-width | 1.65 m | 1.31 m |
| walkable, either side of the middle | 1.20 m | 0.95 m |
| jetty half-width / walkable | 1.35 / 1.05 m | 1.08 / 0.84 m |
| door hole radius | 2.75 m | 2.2 m |

Walk mode still fits: 1.9 m of walkable floor; at the edge of the walkable strip the eye (1.62 m up) is ~0.85 m from
the wall, well outside the 0.1 m near plane. All 20 walks (below) finish, with the sway ride up to 1.56 m. The full
20 % was kept.

### Doors
`MAX_HOLES` = 5 (src/jellyfish.js): the bell's hole discard, the pulse fade round holes and the canals' pulse all loop
over 5. Hub: 5 doors exactly 72 degrees apart. Outer jellies: 3 each (closest pair 36 degrees apart, jelly 1). Every
door's path passes at least 3.6 m from any building footprint (doorcheck). Buildings moved: jelly 1 Brood House
(-0.85 -> -0.97) and Trading Hall (-0.555 -> 2.1, d 37); jelly 2 all seven ring buildings re-spaced into the five gaps;
jelly 4 Acorn House (0.36 -> 0.1); jelly 5 Porters' Rest (3.12 -> -2.89). Jelly 3's causeway and temple now face the
spoke. Jelly 6's Growing Court gained a third path.

### Ten tunnels inside the budget
A tunnel near you costs ~38 k triangles / 5 calls; far ~12 k / 4 calls. Ten of them pushed the front view to
233 calls / 1.53 M on the first run. Two changes:
1. **Culling by segments.** The tube meshes can't use Three's frustum culling (they sway beyond their bounds, and one
   sphere round a 300 m tube is nearly always in view). Each tunnel now carries a string of spheres, one per 24 m of
   its route, padded for the tube, iris frames, sway, bob and the 8 m tendrils. When none is in view, the tunnel is
   hidden. Costs ~10 x 13 sphere tests a frame. Front view: 233 / 1.53 M -> 195 / 1.38 M.
2. **A "distant" level** (far, and the camera more than 300 m from every part of the tunnel): the outer skin only (no
   inner skin: 1 call less), every 4th ring row and every 3rd ring point (~600 triangles a side instead of ~1.3 k),
   and the shell's draw range cut to the end hoops, the iris frames and every 4th hoop. The skin's opacity goes from
   0.16 to 0.24 to make up for the missing inner layer.

### Budget table (Medium, 1536 x 760 @ 2.5x, shots/round12/perf-r12-medium.txt; round 11 from shots/round11/perf-r11-medium.txt)
| View | round 11 | round 12 |
|---|---|---|
| All six jellies (reframed on the hub: all 6 bells, all 10 tunnels) | 212 / 1221 k | 213 / 1066 k |
| front (hero house) | 216 / 1468 k | 195 / 1377 k |
| Offering Shrine (most triangles now) | 202 / 1243 k | 218 / 1472 k |
| Hatchery (outside, most calls now) | 226 / 1167 k | 242 / 1208 k |
| Keeper's House | 198 / 1253 k | 241 / 1385 k |
| Greenhouse | 213 / 1304 k | 236 / 1371 k |
| Porters' Rest | 225 / 1374 k | 216 / 1364 k |
| Assembly hall / Plaza / Assembly Bell (now the hub, 5 tunnels in view) | 123 / 881 k, 131 / 937 k, 94 / 518 k | 152 / 1064 k, 144 / 1056 k, 121 / 641 k |
| Tunnel 2 (outside) | 86 / 361 k | 151 / 755 k |
| Tunnel 7 / in tunnel 7 (new) | - | 197 / 921 k, 150 / 728 k |
| Tunnel 10 / in tunnel 10 (new) | - | 94 / 376 k, 73 / 285 k |
| every one of the 72 views | under 250 / 1.5 M | under 250 / 1.5 M |

Worst: Offering Shrine 1.47 M triangles; Hatchery (outside) 242 calls. Both are inside the budget but close: the
closer spacing puts more stand-ins and tunnels into the views from the outer jellies. If a later round adds to an
outer jelly, the first things to trim are the stand-ins' tentacles (30 % -> 20 %) or culling stand-ins behind the camera.

### Walking, network and shadows
- networkcheck (shots/round12/networkcheck.txt and -log.txt): 6 jellies, 10 tunnels, hub 5 doors / 5 holes, every
  outer jelly 3 / 3, all 15 pairs of jellies joined (at most 2 tunnels apart), and all 20 walks (every tunnel both ways)
  end in the right jelly. Worst frames 55-177 ms (the laptop's GPU power state again, see round 10).
  Largest one-frame eye-height step: 0.04-0.10 m on 18 walks; 0.15-0.16 m on tunnel 1 back, tunnel 2 there and
  tunnel 9 back, each in the same second as a 150-170 ms frame. Re-walked alone, tunnels 1 and 2 gave 0.087 and 0.081 m,
  both on the hub's jetty ramp (running down a 4 m drop), the round 11 range. No jump at the doors.
- navcheck (shots/round12/navcheck.txt): everything reachable in all six jellies, plus for every one of the 20 doors
  the path to its jetty foot, the jetty top inside the doorway and the tube floor outside it; the garden's new spoke
  path and the market's five lanes.
- shadowcheck with everything breathing and bobbing (shots/round12/shadows/), 31 spots incl. the 8 new doorways and
  tunnels 7-10: High worst 0.04; Medium 0.00-0.03 everywhere except one 0.16 frame at the temple floor, which re-ran at
  0.00 (shots/round12/shadows/recheck/), and whose frames show no shadow change: a frame stall, not a ghost.

## Round 13: drifting clouds (one wind, three layers)

Two new draw calls (the mid wisps and the high cirrus), about 840 new triangles (420 wisp quads at most + one plane),
no new lights, no shadows (all four cloud meshes have castShadow and receiveShadow off), one new texture (a 512²
tileable streak field, baked once at load and shared by both new layers). All movement is in the shaders. Per frame,
the CPU only adds each layer's wind step to a vec2 uniform and copies the camera position.

### Layers, heights and speeds (src/clouds.js `LAYERS`, `WISP_Y`, `HIGH_Y`)
Prevailing wind: (1, 0.33) normalised in x/z (the way the old puffs drifted). The old deck scrolled the other way. Now
the deck and its puffs share one offset, so the sea moves as one body.

| Layer | Height | Speed | Angle off the wind | Gust (slow speed change) | Wraps |
|---|---|---|---|---|---|
| Cloud sea (deck + puffs) | -235 m (puffs up to ~-180 m) | 5 m/s | 0 | ±10 % over 140 s | deck tile 3.64 km; puffs in a ±3.64 km square round the camera |
| Mid wisps (new, 1 call) | -115 to +90 m (towns 0-20 m) | 9 m/s | +6° | ±15 % over 75 s | ±1.15 km square round the camera |
| High cirrus (new, 1 call) | +700 m (Fly ceiling 320 m) | 15 m/s | -7° | ±12 % over 110 s | none needed (texture tiles) |

Apparent speed across the view (the parallax): wisps, 150-500 m away, ~0.02-0.06 rad/s; cirrus, 1-3 km away,
~0.005-0.015; the sea, 0.5-1.5 km away from the hub view, ~0.003-0.01. From a plaza looking down, a deck feature
crosses the view in about 2 minutes.

- **Wisps:** view-facing quads stretched along the wind as it appears on screen (shorter when you look along the wind),
  45-140 m long, 14-30 % as tall. They fade out before they could reach any bell (the six town jellies and four
  backdrop jellies, `setKeep`), but may pass under the towns among the tentacles. They also fade between 120 m and
  35 m from the camera; nearer than that they are culled in the vertex shader (no fragments), as are the edge of the
  wrap square and the ones Low / Medium leave out. Fragment: one texture read, discard below 0.4 % alpha.
  renderOrder -3: after the solid scene (depth-tested, no depth write), before every see-through membrane (1-6).
- **High cirrus:** a 12 km plane at +700 m that follows the camera; two reads of the streak texture, discarded below
  elevation ~0.06 and above ~0.9, and wherever the streaks are thin. renderOrder -6.
- **Sky:** the baked (still) cirrus in the sky cube now only shows low on the horizon (elevation under ~0.08-0.2),
  where real far clouds barely seem to move. The gradient, the sun and the environment map are unchanged.
- **Glow:** the wisps' sunlit colour peaks at luminance ~0.98, under the bloom threshold (1.05). The cirrus uses the
  sky's own cirrus colours at alpha 0.5 at most. Nothing blooms.
- **Quality:** wisps use the puffs' fraction (`uKeep`): Low 35 % (~150), Medium 60 % (~250), High 100 % (420).

### Reduce motion and the wind clock (src/motion.js)
`motion.cloud = { time, dt }`, accumulated each frame as dt x kCloud. kCloud eases with the same EASE (3.2/s) as the
bob: halfway in ~0.2 s, settled in ~1 s. Reduce motion: 12 % speed. `?still`: the clock never advances (clouds at
rest). Each layer's offset is accumulated (`off += dir x speed x gust x dt`), so a speed change never moves a cloud
in a jump. The offsets are wrapped by whole tiles in JS, so the floats never grow large.
Measured: the hub view changes 3.19 (mean pixel difference) over 4 s normally, 0.83 with Reduce motion on (the
remainder includes the bells' slowed breathing): shots/round13/reduce-1/2.png.

### Budget table (Medium, 1536 x 760 @ 2.5x; shots/round13/perf-r13-medium.txt, before = perf-r13-before-medium.txt)
| View | round 12 (before) | round 13 |
|---|---|---|
| All six jellies (hub) | 213 / 1066 k | 215 / 1066 k |
| front (hero house) | 195 / 1377 k | 197 / 1378 k |
| Offering Shrine (most triangles) | 218 / 1472 k | 220 / 1473 k |
| Hatchery (outside, most calls) | 241 / 1207 k | 244 / 1209 k |
| Keeper's House | 237 / 1377 k | 240 / 1379 k |
| every one of the 72 views | under 250 / 1.5 M | under 250 / 1.5 M (+2 or +3 calls, +~0.8 k tris) |

Frame times between the two perf runs aren't comparable: the before run caught the GPU at lower clocks (mean 13.2 ms
vs 8.0 ms after, with more drawn). So the clouds were measured on their own (tools/cloudcost.mjs, same page, wisps
and cirrus shown/hidden alternately, 2 rounds each; shots/round13/cloudcost-medium.txt):

| View (Medium) | on | off | cost |
|---|---|---|---|
| All six | 7.65 ms | 7.40 ms | +0.25 |
| front | 7.10 | 7.55 | -0.45 (noise) |
| Offering | 7.65 | 7.20 | +0.45 |
| Hatchery | 8.60 | 8.15 | +0.45 |
| Plaza | 6.80 | 6.65 | +0.15 |
| In tunnel 2 | 3.95 | 3.65 | +0.30 |
| others (assembly, tunnel 7, jellies, wide) | | | -0.25 to +0.05 |

Worst +0.45 ms, about the size of the run-to-run noise. Inside the 1 ms allowance, so nothing was thinned.

### Walking, network and shadows
- navcheck (shots/round13/navcheck.txt): everything reachable.
- networkcheck (shots/round13/networkcheck-log.txt): NETWORK OK, all 20 walks end in the right jelly. The GPU had
  dropped to its power-saving state (P5) by the end (gpu.txt), so worst frames were 92-370 ms. Largest one-frame
  eye steps were 0.07-0.28 m. The biggest (tunnel 9 back, 0.23 m) was re-walked alone on round 12's code: 0.20 m at
  the same spot (-280, 7.5, 531), on a 12 ms frame. So it is old (a jetty ramp by the hub's tunnel 9 door), not the
  clouds; walking code was not touched (shots/round13/rewalk*/).
- shadowcheck with the jellies breathing and bobbing and the clouds drifting (shots/round13/shadows/), all 31 spots, all
  and noao variants: Medium worst 0.04 (hearth), High worst 0.08 (one frame on the temple floor; everything else
  0.00-0.02). No ghost shadows. The clouds are never in the shadow pass.
- The High-quality shader warning X3595 ("gradient instruction used in a loop") in the logs was already there in round
  12 (shots/round12/shots-log.txt). It isn't from the clouds.

## Round 14: the residents (people and pests)

One new draw call for all the residents (a BatchedMesh) and one for their soft contact shadows (an InstancedMesh of
blob quads). No new lights. The residents don't cast shadows, and the sun's shadow map is still drawn once. One shared
material (MeshPhysicalMaterial, colour clamped at 0.92 so nothing reaches the bloom threshold of 1.05). All the skinning
runs on the GPU from a baked pose texture. Per frame, the CPU only walks the people and writes matrices plus a small
per-instance data texture.

### Assets (tools/residents-prep.mjs; shots/round14/prep.txt)
18 GLBs (12 adults, 4 young, 2 pests) from jellyfish-ref/residents/models (the originals are untouched), each with a
walk/run/idle (pests: walk) clip.
- Size: 63.2 MB -> 18.3 MB in all (typically 3.5-4.8 MB -> 1.0-1.1 MB per model). The normal and roughness/metal maps
  were dropped, the base colour is a 1024 JPEG, meshes are welded and pruned.
- Triangles: about 19 k per model before. Now three detail levels: ~7000 / ~2500 / ~480 (porter 8152 at full detail,
  pearl young 7866).
- Loaded once into one BatchedMesh (18 x 3 = 54 geometries). The colour maps go into one texture array, sized by
  quality: Low 256, Medium 512, High 1024.

### Drawing budget (src/residents/residents.js `RES_QUALITY`)
| | people per jelly (hub x1.4) | pests per jelly / per tunnel | drawn to | full-detail people | mid detail to | triangle cap |
|---|---|---|---|---|---|---|
| Low | 4 | 1 / 0.5 | 55 m | 0 | 16 m | 14 k |
| Medium | 7 | 2 / 1 | 90 m | 3 (within 10 m) | 28 m | 36 k |
| High | 10 | 3 / 1 | 130 m | 6 (within 16 m) | 42 m | 72 k |

Only the jelly you're in, and the tunnels that leave it, have residents drawn and moving. Everyone else stands still
where they are until you arrive.

### Budget table (Medium, 72 views; shots/round14/perf-r14-medium.txt, before = perf-r14-before-medium.txt with ?nores)
| View | before (calls / tris) | with residents |
|---|---|---|
| All six jellies | 215 / 1066 k | 215 / 1066 k |
| front (most triangles) | 197 / 1378 k | 199 / 1378 k |
| Hatchery (most calls) | 229 / 973 k | 232 / 975 k |
| Keeper's House | 226 / 1144 k | 228 / 1150 k |
| Offering Shrine | 206 / 1238 k | 206 / 1238 k |
| every one of the 72 views | under 250 / 1.5 M | under 250 / 1.5 M (max 232 calls, 1.379 M tris) |

Mean frame time over the 72 views: 5.1 ms before, 5.4 ms after. Single views swing by a few ms either way between the
two runs because the GPU changes clock (it began in its power-saving state, P5 at 555 MHz, and ended at P0, 1755 MHz;
gpu.txt). So the cost was measured on one page instead:

### Frame-time cost (tools/rescost.mjs; shots/round14/rescost-medium.txt)
Same page and view, residents shown and hidden alternately, 2 rounds each, plus their CPU time per frame:
worst +0.35 ms (Playground plaza, 5 shown); most views -0.2 to +0.3 ms (noise). CPU: 0.3-0.5 ms per frame. That's
within the ~1.5 ms allowance, so nothing was thinned.

Two problems were found and fixed on the way (the first measurements showed up to 8 ms of CPU and frames of ~19 ms):
- Everyone in every jelly you had visited was walked every frame. Now only the active zone is.
- The walk grid (built in slices the first time you reach a jelly) paused only between rows of ~175 sample points, so
  each "slice" took 10-20 ms. Now it pauses between points. A whole grid takes 0.2-0.45 s of CPU, spread over
  3 ms slices.
- Also fixed: the first jelly's town was being built a second time when you came back to it (jelly.js now keeps the
  build promise). This doubled its triangles (front went to 1.78 M) and its walking rules.

### Walking, network and shadows
- residentcheck (simulates every resident for minutes, checking each step against the player's walking rules):
  - 10 min Medium: 63 people, 22 pests, 1.25 M steps, 13 tunnel trips, 42 irises opened, 52 wall climbs. OK.
  - Seed 7, 5 min: OK.
  - Seed 2024, High, 5 min: 73 people, 28 pests. OK.
  - Never off a floor, through a wall or a closed door, inside a building, falling or jumping.
- navcheck: everything reachable. doorcheck: DOORS OK. networkcheck: NETWORK OK.
- Tunnel walks: tunnels 1 and 9 (back) end in the right jelly at 60 fps, with the usual one-frame hitch at the
  midpoint swap.
- shadowcheck, Medium and High, with the residents walking (shots/round14/shadows/): mostly 0.00-0.03. Four single
  readings of 0.14-0.24 (assembly plaza, temple door 7, tunnels 5 and 8). Re-run at those four spots with the residents
  paused (?still) and removed (?nores): worst 0.04 (shots/round14/shadows-recheck/). So those readings were people
  walking through the frame (the check subtracts frame-to-frame change, which a walker makes uneven), not stale
  shadows. No ghost shadows.
- Shader warning X3595 on High: old (round 12), not from the residents.
