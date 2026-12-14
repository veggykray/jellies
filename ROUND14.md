# Round 14: the residents move in (12 adults, 4 young ones, 2 pests walking the jellies and tunnels)

**Start this only after round 13 (drifting clouds, commit 1b8b211) is committed.** Same rules, same ending: commit locally, plain-English summary for Steve.

## Standing rules (do not skip any)
- **Show Steve a short plan in plain English first, then build.** Steve approves your steps in this window. Never skip permissions.
- **Commit locally only. Never push.**
- **C:\Dev\lionted-halifax-three (Hebbleford) is read-only. Never touch it.**
- **Follow the PERF-NOTES.md budgets:** no new real lights (the two interior lights just move to whichever interior is showing); shared materials only; one interior visible at a time; only the jelly you're in at full detail (the others are merged stand-ins); sway and movement done in shaders, never by rebuilding geometry on the CPU; the whole scene on Medium **under 250 draw calls and 1.5 M triangles in any view**. **Read round 13's budget table in PERF-NOTES.md first: the busiest view (Hatchery, outside) is already at 244 draw calls**, so the residents must fit in about 5 extra calls in the worst view, or you must free calls elsewhere first.
- **Keep glow subtle.** Use only the shared glow levels from round 5 (subtle / lamp / fire). The residents' pearly chitin must not glow or bloom (stay under the bloom threshold, 1.05, like the round 13 wisps).
- **No ghost shadows.** Re-run the moving-camera shadow proof (node tools/shadowcheck.mjs, on Medium AND High) **with the residents walking, the jellies breathing and bobbing and the clouds drifting**. No blocks, streaks or sliding shapes in any frame. If residents cast shadows at all, only the few nearest ones on High, never the far crowd. Save output in shots/round14/shadows/.
- **Tunnels stay long, see-through and swaying, with NO stone floor.** Don't change the tunnels, doors or the hub layout in this round.
- **Check your own work with screenshots.** Look at every one yourself and fix problems before you say it's done. Shots go in shots/round14/. Because this round is about movement, also take short sequences (the same view a few seconds apart) and a short clip, so Steve can see the residents walking.
- **Every round ends with a plain-English summary for Steve.** He is not a coder: no jargon, say what he can see and do now, how to get there (keys and buttons), how fast it runs, and anything left over.

## Steve's request (13 Dec, 18:07)
> Make images for Tripo, model and rig them with walk, run and so on; at least a dozen adult types, some younger ones, and a couple of weird pests walking in the jellies; some duplicated so it looks busier.

The models are made. This round puts them in the game.

## The species (keep this look)
Pearly translucent chitin, jellyfish-bell heads with a tendril fringe, big dark eyes. Castes are coloured to match their home jelly. Otherworldly, never Earth-like. No illustrative style, no strong glow.

## Part A: the assets (18 GLBs)
Source folder: **C:\Users\STIMP\jellyfish-ref\residents\models\** (do not edit or delete the originals there). Copy them into the project's assets (for example public/models/residents/, so Vite serves them; pick what fits how the project already loads files).

| File | Kind | Caste / home jelly |
|---|---|---|
| adult-01-teal-official.glb, adult-02-teal-guard.glb, young-02-teal.glb | humanoid | teal: Assembly Bell (the hub, the meeting place) |
| adult-03-pearl-messenger.glb, adult-04-pearl-artisan.glb, young-03-pearl.glb | humanoid | pearl: Chitin Quarter |
| adult-05-violet-priest.glb, adult-06-violet-elder.glb | humanoid | violet: Temple of the Tide |
| adult-07-coral-musician.glb, adult-08-coral-labourer.glb, young-01-coral.glb | humanoid | coral: Playground Bell |
| adult-09-saffron-trader.glb, adult-10-saffron-porter.glb | humanoid | saffron: Drift Bazaar |
| adult-11-jade-gardener.glb, adult-12-jade-nursery.glb, young-04-jade.glb | humanoid | jade: Hatchery Garden |
| pest-01-shell-louse.glb, pest-02-tendril-crawler.glb | creature ("Other" rig) | anywhere: floors and walls, every jelly and tunnel |

- **What's inside each file:** Tripo models, about 19k faces each, 2048² textures, rigged. The 16 humanoids each have Mixamo-style **walk, run and idle** clips (check the real clip names with a quick script and map them; don't assume). The 2 pests are rigged as "Other" with a **single Walk clip**: make their idle in code (pause or slow the walk to near zero, add a small random twitch or turn now and then).
- **Make them light before they go in** (offline, once, with a small node script in tools/; a dev dependency such as @gltf-transform is fine if you need it):
  - Shrink textures (for example 1024² or 512² for the full-detail model, smaller for LODs) and compress where it's cheap.
  - Make **decimated LOD meshes**: e.g. a full-detail level for the nearest few, a ~3-5k-triangle level for mid distance, and a very cheap far level (a few hundred triangles, or a flat impostor/billboard). Keep the skeleton working on the LOD levels that animate.
  - Check the scale (residents a bit taller than the player's eye height looks right; young ones about half to two thirds of an adult; pests small, about knee height or less) and that feet sit on the floor.
- Write the before/after file sizes and triangle counts in PERF-NOTES.md.

## Part B: behaviour
- **Where they live:** residents wander **inside the six jelly interiors / plazas and along the 10 tunnels**, each mostly in its own caste's jelly (table above). The young ones go with their colour. Now and then a resident walks a tunnel to a neighbouring jelly, more often to and from the teal Assembly Bell in the middle (it's the meeting place).
- **What they do:** pick a spot, walk there, idle a while (look around), sometimes run. Blend between clips smoothly (crossfade, no pops). Walking speed matches the walk clip so feet don't slide; same for run.
- **Busier:** duplicate some residents so the places look lived-in (for example 4 to 10 in a plaza on Medium, fewer on Low, more on High), with slight scale (±8 %) and tint variety and different clip start times, so copies don't look like clones marching in step.
- **Pests:** scuttle along floors and up or along walls in short bursts, stop, twitch, scuttle again. A couple per jelly is plenty.
- **Where they may go:** only on walkable floors. They must **never clip through walls, doors, buildings or the tunnel skin**, and never walk off a platform edge. Use the existing walk data (src/nav.js and what navcheck.mjs and doorcheck.mjs test) rather than a new system; if you need waypoints, derive them from that. Tunnels: follow the tunnel's walkable path, including the round 11 flex (they ride the motion like the player does; pinned at the doors).
- **The player:** residents must not block the doors or tunnel mouths for long, and should step aside or stop rather than walk through the player. Keep it simple.
- **Reduce motion (M):** residents still walk, but you may slow idle fidgets. "?still" freezes them in place for the tools (so screenshots and shadowcheck are repeatable); add a "?nores" flag that hides all residents, for before/after measurements.
- **Quality switch:** Low / Medium / High scale the number of residents, their LOD distances and texture size.

## Part C: performance (strict)
- Medium **under 250 draw calls and 1.5 M triangles in every view**. Plan this before building; ideas, use what works:
  - **Only animate residents in the jelly you're in or right next to (or the tunnel you're in).** Everything else is hidden, or frozen as a cheap far LOD or impostor. This follows "one interior visible at a time".
  - **Batch:** share one material per caste (or one atlas material for all), merge each model's meshes into one skinned mesh, and use instancing / batched skinned meshes (e.g. one InstancedMesh per LOD per model with a baked animation texture, or THREE.BatchedMesh / instanced skinning) so a crowd costs a handful of draw calls, not one per resident.
  - **LODs / impostors:** full detail only for the nearest few; mid distance gets the decimated mesh; far ones become impostors or disappear.
  - Animation updates on the CPU only for the visible, near residents; update far ones at a lower rate or not at all.
- Use **shared materials** and **add no new real lights**. Keep glow subtle (round 5 levels).
- Measure with node tools/perf.mjs on Medium over every view (all 72), before and after, and put a table in PERF-NOTES.md like round 13's. Also measure the frame-time cost of the residents on their own (show/hide alternately, like tools/cloudcost.mjs). If they cost more than about 1.5 ms in the busiest view on Medium, thin them.

## Part D: checks and proof
- node tools/perf.mjs (Medium, every view): under 250 / 1.5 M.
- node tools/shadowcheck.mjs on Medium and High, with residents walking: no ghost shadows.
- node tools/navcheck.mjs, node tools/doorcheck.mjs, node tools/tunnelwalk.mjs (and networkcheck.mjs): still pass. Add a simple check (in a new tools/residentcheck.mjs) that runs the residents for a few simulated minutes and confirms none ever leaves a walkable floor, passes through a wall or door, or falls.
- Screenshots in shots/round14/: each of the six jellies' plazas with residents, a tunnel with residents walking through, the hub (Assembly Bell) busy, a close-up of a couple of residents (adult and young), a pest on a wall, and one Low / Medium / High each. Sequences of 3 frames a few seconds apart, and a **short clip** (e.g. clip.gif like round 13) of residents walking. Look at every shot yourself.

## Part E: keep everything from rounds 11 to 13 working
- Bells breathe, jellies bob, tunnels flex; the hub layout (Assembly Bell in the middle, five round it, 10 tunnels); camera modes Orbit, Fly and Walk (F or Tab), jump keys 1 to 6, the all-six hub view; Reduce motion (M) saved; quality switch; the drifting clouds.

## Optional small fixes (only if cheap; skip if they grow)
1. **The static lowest strip of high cloud:** the baked sky cirrus still shows low on the horizon and never moves. Make it drift gently with the wind, or fade it out so the live layers take over.
2. **The ~20 cm one-frame jolt at tunnel 9's hub end:** round 13 found a 0.20-0.23 m one-frame eye step at about (-280, 7.5, 531), a jetty ramp by the hub's tunnel 9 door. Smooth it if it's simple.

## Finish
- Update README.md (new section "The residents (round 14)": who lives where, what they do, how to see them, quality settings, flags), ROADMAP.md and PERF-NOTES.md (round 14 section: asset sizes before/after, LOD levels, budget table, frame-time cost, shadow proof).
- Commit locally with a message beginning "Round 14: ...". Do not push.
- Finish with a **plain-English summary for Steve**: who now lives in the city and where, what they do, how to go and see them (keys and buttons), how fast it runs, and anything left over.
