# Round 11: organic movement (the bells pulse, the whole jellies bob, the tunnels flex)

Start this only after round 10 is committed. This is the last of the four rounds in this run. Same rules, same ending: commit locally, plain-English summary for Steve.

## Standing rules (do not skip any)
- **Show Steve a short plan in plain English first, then build.** Steve approves your steps in this window. Never skip permissions.
- **Commit locally only. Never push.**
- **C:\Dev\lionted-halifax-three (Hebbleford) is read-only. Never touch it.**
- **Follow the PERF-NOTES.md budgets:** no new real lights (the two interior lights just move to whichever interior is showing); shared materials only; one interior visible at a time; only the jelly you're in at full detail (the others are merged stand-ins); sway done in vertex shaders, never by rebuilding geometry on the CPU; the whole scene on Medium **under 250 draw calls and 1.5 M triangles in any view**. Guides from ROADMAP.md: the jelly you're in <= 170 calls / 1.1 M tris, each stand-in <= 8 / 60 k (aim far lower, round 7 got them to ~10 k), a tunnel (near) <= 6 / 40 k, an interior <= 60 / 250 k.
- **Keep glow subtle.** Steve found it far too strong before round 5. Use only the shared glow levels from round 5 (subtle / lamp / fire). No new bespoke emissive values, no big halos. Lanterns, lamps, glow-beds and egg-lights must stay readable shapes, not white blobs. Check every interior for washed-out rooms.
- **No ghost shadows.** Re-run round 7's moving-camera shadow proof (node tools/shadowcheck.mjs, on Medium AND High) for the new jelly's plaza, its biggest room, and its tunnel, plus the older spots. No blocks, streaks or sliding shapes in any frame. Save output in shots/roundN/shadows/. Anything new that casts or moves must either not cast, or trigger a shadow-map redraw.
- **Tunnels are long (about 350 to 450 m door to door), see-through and swaying, with NO stone floor** (the floor is the same see-through veined skin as the walls, with the whole tube swaying gently and the walker riding it). Reuse buildTunnel() from src/tunnel.js, never copy it. Give each tunnel its own shape (bend, sag, rise, sway) and seed.
- **Check your own work with screenshots.** Look at every one yourself and fix problems before you say it's done. Shots go in shots/roundN/.
- **Every round ends with a walk check:** node tools/tunnelwalk.mjs both ways on the new tunnel(s), node tools/navcheck.mjs (every door, floor and stair reachable in the new jelly), and a perf run (node tools/perf.mjs) with before/after in PERF-NOTES.md.
- **Every round ends with a plain-English summary for Steve.** He is not a coder: no jargon, say what he can see and do now, how to get there (keys and buttons), how fast it runs, and anything left over.
- Build things so a later "organic movement" round (ROUND11.md: bell pulse + whole-jelly bob) can move each whole jelly: keep everything belonging to a jelly inside its group, anchor tunnels to door positions asked from the jelly object (not hard-coded world numbers), and keep nav surfaces registered through the jelly.

## Steve's request
"I want more organic movement: the jellies' ceilings to pulsate, the entire jellies to bob up and down." Everything below makes the six jellies feel alive and floating, without breaking walking, tunnels, interiors or shadows.

## Part A: the bells pulse
- Each jelly's bell (its dome / ceiling, seen from inside AND outside) visibly **pulses**: a slow breathing contraction like a real jellyfish swimming: contract a little faster, relax slower, smooth at both ends, no jerks. The ceiling of the town should be seen to breathe when you stand under it.
- Each jelly gets a **slightly different rhythm** (own period, phase and a touch of amplitude). Suggested periods: jelly 1 about 7.0 s, 2 about 8.5 s, 3 about 9.5 s, 4 (playground) about 6.0 s, 5 about 7.5 s, 6 about 8.0 s; amplitude a few percent of the bell radius, more at the rim and less at the crown and zero at the town floor, so buildings, the plaza and the streets never move or get squeezed.
- **Doors**: the tunnel doorways sit in the bell wall. Keep the pulse faded to zero around each door (or make the iris frame, jetty and hole follow the same deformation exactly) so the doorway never changes size or tears against the tunnel. Keep clearance between the pulsing ceiling and the tallest buildings (towers, the Spiral Temple, the Play Frame, the Grand Awning's crown) so nothing pokes through.
- The existing bell breath (the breath uniform in membraneMaterial) and the tentacle sway in src/jellyfish.js are the natural places: do the pulse in the vertex shader with a per-jelly uniform. The tentacles should respond to the pulse (a gentle trailing lag).
- The far stand-ins and the backdrop jellies pulse too, cheaply, so from Orbit all six breathe out of step with each other.

## Part B: the whole jelly bobs
- Each whole jelly bobs gently up and down: the bell, the platform and town, every building and street, the tentacles, and anything inside (interiors, furniture, the interior lights) move **together as one**. Use a cheap transform on the jelly's root group (a smooth sum of two slow sines, different per jelly), not any per-frame geometry rebuilds.
- Suggested size: amplitude about 0.5 to 1.0 m, periods about 9 to 14 s, each jelly different, maybe a very slight tilt (well under half a degree) if it looks good. Tune by eye, and measure the peak vertical acceleration (see Part D).
- The tentacles trail with a small lag, in the shader (feed it the jelly's bob velocity as a uniform).
- Everything that asks "where is the ground / door / spawn / camera target?" must account for the bob: nav surfaces (the nav.js world, jelly.registerNav), the interior manager and its lights, door open/close distance tests, jump-key spawn points, the Views camera targets and the stand-in / nearest-jelly logic. Prefer adding the jelly's current bob offset in one place (the jelly object) rather than patching dozens of call sites.

## Part C: the tunnels stretch and flex with the jellies
- A tunnel's two ends are fixed to its two jellies' doors, which now rise and fall at different times. The tube must follow: ends pinned exactly to the doors (no gap, no tear, no clipping at any moment, at any phase), the middle blending smoothly between the two ends' offsets plus the existing sway and sag. A tunnel between two jellies bobbing out of step visibly stretches and flexes, gently.
- Do it in the tunnel's vertex shader (two end-offset uniforms, a smooth blend along the length) and mirror the **same formula on the CPU** in rideAt() so the walking camera rides the floor exactly. Iris frames, jetties and door petals at each end belong to their jelly and move with it rigidly.
- Because the tube's centreline stays in the same place relative to the two doors, the length changes only slightly. If the horizontal length needs to flex too, keep it under a few centimetres.
- Every tunnel (all six), every end, both ways.

## Part D: walking must stay comfortable (Steve could get motion sick)
- In Walk mode the player rides the motion smoothly: eye height follows the moving floor with no jitter or one-frame lag (update order: move the jelly, then the nav ground, then the camera, in the same frame). No extra head-bob, no roll. The player must not slide against the floor, and the view must not jerk when stepping from a jelly into a tunnel or back.
- Keep it gentle: slow frequencies (under about 0.15 Hz for the bob), smooth sines, and a **peak vertical acceleration for a walker of about 0.2 m/s^2 or less** (acceleration = amplitude x (2 pi / period)^2; check it numerically for every jelly and for the tunnel middles and write the numbers in PERF-NOTES.md). Cap the amount the camera follows if needed. In Fly and Orbit modes the camera is free and doesn't ride.
- **A "Reduce motion" toggle** (a button in the controls panel and a key, with the hint text updated), saved in localStorage, defaulting on if the browser reports prefers-reduced-motion. When on: the bob is off, the pulse is a small fraction of its size and slower, and tunnels stay as still as before round 11 (apart from the existing gentle sway, which Steve asked for). It must switch live with no pop (ease the amplitude to the new value over about a second).

## Part E: shadows, performance and proof
- **Shadows must stay stable, no ghost shadows.** The sun's shadow map is only redrawn when something changes (renderer.shadowMap.autoUpdate = false). A bobbing town would drift against a stale map. Fix this properly: for example move the sun's target and shadow camera with the active jelly's bob (so the town and its map stay in step and the map stays valid), keep things that move relative to the town (tunnels, the pulsing shell) out of the shadow casters or redraw at a sensible rate, and snap the shadow camera to texels so nothing shimmers. Re-run the whole moving-camera shadow proof (node tools/shadowcheck.mjs, Medium and High, Assembly Hall, Assembly plaza, two Chitin Quarter rooms, hero house, tunnels, temple, plus the new jellies' plazas and biggest rooms) **while the jellies are bobbing and pulsing**, and also compare stale-shadow difference as in round 7. No blocks, no sliding or flickering shapes in any frame.
- No per-frame geometry rebuilds, no new real lights, no new draw calls to speak of (all of this is uniforms and root transforms). Re-run node tools/perf.mjs on Medium over every view, and confirm the same budget: under 250 draw calls and 1.5 M triangles, with frame times unchanged within noise. Re-run tunnelwalk (both ways on all six tunnels: measure the worst frame, and the largest frame-to-frame jump in camera height), navcheck on all six jellies, and tools/networkcheck.mjs.
- Check every interior: the room, its furniture and the interior light move together with the jelly with no wobble or swimming of furniture against the floor. Check every door still opens when you approach and stays glued to its frame.

## Proof (for Steve to see)
- Short **screen-recorded clips** (use Playwright's video recording if the tools already use Playwright; else a frame sequence stitched with ffmpeg if available, else a numbered frame sequence plus a contact sheet) in shots/round11/:
  - a pulse clip: one jelly from inside under its ceiling and one from outside, at least one full cycle;
  - a bob clip: two neighbouring jellies and the tunnel between them from outside, long enough to see them go out of step and the tunnel flex, with no tear at either end;
  - a walking clip (or frame sequence) inside a tunnel in Walk mode;
  - a Reduce-motion on/off pair.
- A chart or table (text is fine) of bob height and pulse size over one full cycle per jelly, and the acceleration numbers.
- Before/after screenshots for each jelly, the shadow-proof frames while moving, and the all-six Orbit view.

## Finish
- Update README.md (a section "Organic movement (round 11)": what moves, the rhythm of each jelly, the Reduce-motion key), ROADMAP.md and PERF-NOTES.md (round 11 section with the budget table, acceleration numbers and shadow proof).
- Commit locally (message beginning "Round 11: ..."). Do not push.
- Finish with a **plain-English summary for Steve**: what he'll see breathing and bobbing, how to find the Reduce-motion switch, how fast it runs, and anything left over.
