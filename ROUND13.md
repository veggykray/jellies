# Round 13: moving clouds, so the jelly city feels like it's floating through the sky

**Start this only after round 12 (the hub: the Assembly Bell in the middle, five jellies around it, 10 tunnels) is committed.** Same rules, same ending: commit locally, plain-English summary for Steve.

## Standing rules (do not skip any)
- **Show Steve a short plan in plain English first, then build.** Steve approves your steps in this window. Never skip permissions.
- **Commit locally only. Never push.**
- **C:\Dev\lionted-halifax-three (Hebbleford) is read-only. Never touch it.**
- **Follow the PERF-NOTES.md budgets:** no new real lights (the two interior lights just move to whichever interior is showing); shared materials only; one interior visible at a time; only the jelly you're in at full detail (the others are merged stand-ins); sway and movement done in shaders, never by rebuilding geometry on the CPU; the whole scene on Medium **under 250 draw calls and 1.5 M triangles in any view**. After round 12 there are 10 tunnels, so the budget is probably tighter than in round 11: read round 12's table in PERF-NOTES.md first and keep the clouds' cost small.
- **Keep glow subtle.** Use only the shared glow levels from round 5 (subtle / lamp / fire). Clouds are lit by the golden-hour sun like the existing cloud sea; they must not glow, bloom hard or wash out the town.
- **No ghost shadows.** Clouds **never cast shadows** and never receive them. Re-run the moving-camera shadow proof (node tools/shadowcheck.mjs, on Medium AND High) **while the jellies are breathing and bobbing and the clouds are drifting**, for every jelly's plaza, the doorways, the tunnels and the older spots. No blocks, streaks or sliding shapes in any frame. Save output in shots/round13/shadows/.
- **Tunnels stay long-ish, see-through and swaying, with NO stone floor** (round 12's smaller size). Don't change the tunnels, doors or layout in this round.
- **Check your own work with screenshots.** Look at every one yourself and fix problems before you say it's done. Shots go in shots/round13/. Because this round is about movement, also take short sequences (the same view a few seconds apart) and, if easy, a short clip, so the drift can be seen.
- **Every round ends with a plain-English summary for Steve.** He is not a coder: no jargon, say what he can see and do now, how to get there (keys and buttons), how fast it runs, and anything left over.

## Steve's request (13 Dec, 17:49)
> "lets have some movement in clouds to give it illusion we are flaoting through the sky"

## What the sky and clouds do today (read these first)
- **src/clouds.js**, the sea of clouds far below at CLOUD_Y = -235:
  - a huge cloudDeck plane (one draw call) that reads a cloud height field baked once into a tileable 1024 texture. It already scrolls **very slowly**: "p = vW.xz * 0.0022 + vec2(uTime * 0.0035, uTime * 0.0012)", which is far too slow to notice and is not tied to Reduce motion.
  - instanced billboard puffs ("cloudPuffs", one draw call, up to 1100 puffs, kept by "uKeep") in clumps around the deck. They already drift with "aPuff.xyz + vec3(uTime * 0.6, 0.0, uTime * 0.2)" (about 0.6 m/s), again not tied to Reduce motion.
  - quality.js thins the puffs with clouds.setPuffFraction(L.puffs): 0.35 on Low, 0.6 on Medium, 1 on High.
- **src/sky.js**: the golden-hour sky dome. Its cirrus wisps are baked **once** into a cube texture at load, so the high clouds are completely still. The live dome only draws the sun disc.
- **Fog**: scene.fog = THREE.FogExp2(warm golden colour, 0.0006), and main.js thins it with distance (down to 0.00026 far away).
- **See-through surfaces**: the bell membrane is transparent with opacity about 0.06 to 0.07 (src/jellyfish.js membraneMaterial, depthWrite false), and the tunnel skin is the same translucent veined membrane (src/tunnel.js). So clouds behind them already show through, as long as they are drawn **before** these transparent surfaces (renderOrder) and are depth-tested against solid things.
- **Reduce motion**: src/motion.js, createMotion(), key M or the button, saved in localStorage, on by default with prefers-reduced-motion. main.js calls "sky.update(t, camera); clouds.update(t, camera); backdrop.update(t, motion);" each frame. There are query flags "?still" (everything at rest) and "?reduce" (forces Reduce motion on) for tools.

## Goal
Steve should look out from a plaza, through a bell wall or along a tunnel and feel that the **whole jelly city is drifting through the sky**. The trick is parallax: several cloud layers at different heights and distances, all carried by the same prevailing wind but at different apparent speeds. Near wisps slide past quickly, far layers creep, so the city reads as moving even though the jellies only bob in place.

## Part A: three layers of drifting clouds
1. **The cloud sea far below (existing, CLOUD_Y = -235).** Keep its look. Make its drift clearly visible but slow: a steady prevailing direction, noticeably faster than today's crawl (tune by eye; a reference is a cloud feature taking roughly 1 to 2 minutes to cross the view looking down). Drift the deck and its puffs the **same** way, so the sea moves as one body. Keep it seamless (the baked field already tiles).
2. **Mid-level wisps, around and between the jellies (new).** Soft, thin, stretched streaks and veils of cloud at roughly the height of the bells and tunnels, and a little below and above (for example from about -120 m up to about +80 m relative to the towns). They drift past and between the jellies, faster across the view than the sea (parallax). Keep them **thin and sparse**: never a wall that hides the jellies, the towns or the tunnels. They should feel like mist streaming past.
   - Suggested build: one instanced billboard layer (reuse the cloudPuffs approach: one InstancedBufferGeometry, one ShaderMaterial, one draw call), stretched along the wind. Positions wrap around a large area centred on the city so they never run out; wrap by mod in the vertex shader so nothing is moved on the CPU each frame.
3. **Higher thin layers (new or animated sky).** A few thin, stretched high clouds above the bells (cirrus-like), drifting slowly, slower across the view than the mid wisps.
   - Suggested build: the sky's cirrus is baked and still. Either add a second, live, very cheap thin shell or dome just inside the sky dome with a scrolling noise texture (bake the noise once into a tileable texture, as the deck does, so it's one or two texture reads a pixel), or draw a few large, very transparent instanced streaks high up. Keep the baked sky gradient and sun exactly as they are; don't make the whole sky shader live again (round 3 baked it because it was expensive).

**Shared prevailing direction.** Pick one wind direction for all layers (for example the direction the deck already drifts, normalised), and give each layer a small gentle variation: a slight angle offset, a slow change of speed, a little vertical bob or curl in the shader. Nothing should move in jerks or change direction suddenly.

**Parallax order.** Across a typical view, mid wisps move fastest, high layers slower, the cloud sea slowest but still clearly moving. Tune by eye and write the final speeds and heights in PERF-NOTES.md.

**Optional, if it looks good and stays cheap:** now and then a wisp passes through or around a tunnel, softly fading as it nears the camera (a near-camera fade so nothing flashes across the screen or fills the view). Skip this if it costs too much or looks messy.

## Part B: where it must be visible
- From the **all-six / hub Orbit view**, from each jelly's plaza, and in Fly mode.
- **Through the see-through tunnels** (walls and floor) and **through the bell walls**, both from outside and **from inside the bells** looking out or up. Check that mid wisps are not hidden behind the transparent membranes because of draw order, and that they don't draw on top of solid buildings, floors or the walker (proper depth test, depthWrite false).
- From inside interiors, clouds seen through windows or openings should still drift; don't add clouds inside rooms.
- Fog and haze: keep the existing golden haze so distant clouds fade into the horizon as the deck and puffs already do (mix toward skyColor).

## Part C: cheap
- **Shaders only**: instanced billboards or a scrolling noise dome/shell. No geometry rebuilt or moved on the CPU per frame; per frame, only update uniforms (a cloud clock, camera position, Reduce-motion factor).
- **Draw calls:** aim for **at most 2 or 3 new draw calls** in total for all new cloud layers. Reuse the existing cloud materials' style; if you add a material, make it once and share it.
- **Triangles:** billboards are 2 triangles each; keep counts modest and scale them per quality like the puffs (Low fewer, High more).
- **Overdraw:** this is the real cost of clouds. Keep Low and Medium overdraw low: thin, soft, sparse wisps; discard nearly transparent fragments early; don't stack many large transparent quads over the screen; on Low, fewer and smaller mid wisps. Measure frame time on Medium with tools/perf.mjs before and after, and if the clouds cost more than about 1 ms in the busiest view, thin them.
- **No new real lights.** Clouds don't cast or receive shadows (castShadow = false, receiveShadow = false).
- Stay inside Medium **under 250 draw calls and 1.5 M triangles in every view**.

## Part D: Reduce motion (M)
- With Reduce motion on, the clouds **slow right down, or nearly stop**: for example about 10 to 15 % of normal speed (a barely noticeable drift is fine; fully stopped is fine too).
- Ease the change over about a second, like the bob does (see EASE in src/motion.js), and **never jump**: accumulate the cloud clock (add dt times speed each frame) instead of computing speed times t, so changing speed never teleports a cloud.
- Hook into the existing motion object (motion.reduce / motion.onChange, or motion.factors) rather than adding a second toggle. "?reduce" and "?still" must work for the clouds too (?still: clouds at rest).

## Part E: keep everything from rounds 11 and 12 working
- Bells breathe, each on its own 6 to 9.5 s rhythm; each whole jelly bobs 0.5 to 1 m; tunnels flex and stay pinned at the doors; the player rides the motion gently.
- The **hub layout** from round 12 (Assembly Bell in the middle, five around it, 10 tunnels, smaller tunnels) unchanged.
- Camera modes **Orbit, Fly and Walk** (F or Tab), jump keys **1 to 6**, the all-six hub view.
- Reduce motion still works for the jellies as before and is still saved.
- The quality switch (Low / Medium / High) still works and also scales the new clouds.
- Fly limits (FLY_FLOOR -150, FLY_CEIL 320) unchanged; clouds must not block the camera oddly in Fly.

## Part F: checks and proof
- node tools/perf.mjs on Medium over every view (including round 12's tunnel views and the hub view): under 250 draw calls and 1.5 M triangles. Before/after table in PERF-NOTES.md, with the frame-time cost of the clouds.
- node tools/shadowcheck.mjs on Medium and High while moving, with clouds drifting: no ghost shadows.
- node tools/networkcheck.mjs and node tools/navcheck.mjs: still pass (nothing about walking should change).
- Screenshots in shots/round13/: the hub view, a plaza looking out, inside a tunnel, inside a bell looking out through the wall, and looking up at the high clouds. For each, a sequence of 3 frames a few seconds apart showing the drift. A before/after pair against round 12. One pair with Reduce motion on, a few seconds apart, showing the clouds barely move. Check Low, Medium and High at least once each.

## Finish
- Update README.md (new section "Drifting clouds (round 13)": what moves, Reduce motion, keys), ROADMAP.md and PERF-NOTES.md (round 13 section: budget table, cloud speeds and heights, draw-call cost, shadow proof).
- Commit locally with a message beginning "Round 13: ...". Do not push.
- Finish with a **plain-English summary for Steve**: what now moves in the sky, how it makes the city feel like it's floating, what Reduce motion does to the clouds, how to see it (keys and buttons), how fast it runs, and anything left over.
