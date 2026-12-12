# ROUND 7 ADD-ON: three fixes from Steve (do these as part of round 7, BEFORE you commit)

Steve has looked at the world again and asked for three fixes. Please read this whole file, then show Steve a short
plan for how you'll fit these into round 7 before changing anything.

## Standing rules (unchanged)
- **Show Steve a short plan first, then build.** Steve approves your steps. Never skip permissions.
- **Commit locally only. Never push.**
- **C:\Dev\lionted-halifax-three (Hebbleford) is read-only. Never touch it.**
- **Follow PERF-NOTES.md:** no new real lights, shared materials only, one interior at a time, only the jelly you're in
  at full detail, sway in vertex shaders, whole scene on Medium **under 250 draw calls and 1.5 M triangles** in any view.
- **Keep glow subtle** (shared round 5 glow levels only).
- **Check your own work with screenshots**, and look at them yourself.
- **End with a plain-English summary for Steve.** He is not a coder.

---

## Fix A: the moving "ghost" shadows are back, now in the Assembly Hall

**What Steve sees (his new screenshot, today):** inside the Assembly Hall in jelly 2, standing on the cobbled floor
beside the tiered seating rings, with the pool rim at the right. There are faint dark diagonal streaks and soft
shadow shapes lying across the cobbles, and they **move as the camera moves**. He says: "again the strange shadows of
the images are across the screen". The earlier report is at reference/feedback/moving-shadows.png.
If he attached a screenshot in the chat, look at it too.

**What round 5 did (commit dcb5166):** an invisible light-proof liner (`sunLiner` in src/buildings/interiorKit.js) inside
district rooms, district furniture never casts, and the shadow map is redrawn while district doors swing and when the
shown interior changes. PERF-NOTES says N8AO was ruled out then. Steve still sees the problem, so either the cause was
different, or it only covered some places, or something in round 6 brought it back.

**Things to check (these are leads, not conclusions; find the real cause):**
1. **Sun shadow maps and the once-only shadow map** (`renderer.shadowMap.autoUpdate = false` in src/renderer.js). In
   src/main.js the sun's shadow camera covers one town (±47 m, near 10, far 220) and `aimSun()` moves it to the active
   jelly only when the town swaps. Anything that changes a caster or moves the shadow camera without setting
   `needsUpdate` leaves stale shadows. Check: town swaps and stand-in swaps, lazy builds, interior built in slices
   (round 7 tidy-up), LOD switches, iris doors in src/tunnel.js opening (their petals move; is the map redrawn?),
   quality changes, and adaptive resolution.
2. **The liner in the big hall.** The Assembly Hall is much bigger and taller (scale 2.45, vault ribs, high round
   windows, banners, a hanging voice lens). Check that its `sunLiner` really covers the shell, the crown and the
   doorway, and that the liner and the shell are not shadowing the floor in stripes (shadow acne / peter-panning from
   bias -0.0004 / normalBias 0.035 at this size). Diagonal streaks on a floor are typical of shadow acne or of
   shadow-map edges from ribs.
3. **Shadow-casting things added in round 6**: the Assembly Hall shell, plaza buildings, stand-ins, the tunnel and its
   jetties. Check whether any of them cast into the hall or plaza.
4. **Screen-space effects**: N8AO (High only, half resolution, src/renderer.js `setLevel`) and SMAA can leave soft
   shapes that shift with the camera. Compare the same moving-camera frames with shadows off (`?noshadow`), AO off,
   and post off, on Medium and High, to see which pass the streaks belong to.
5. **Floor textures / cobble pattern**: make sure the streaks are not a mipmap or moiré pattern in the cobble texture
   that shimmers as you move.

**What to do:**
- Find the root cause and say what it was, with evidence (which pass, which object).
- Fix it **everywhere**: every jelly, every interior (hero house, district rooms, civic rooms, Assembly Hall, the new
  Temple and shrines), plazas and streets, and both tunnels. Don't patch only the Assembly Hall.
- **Prove it with moving-camera screenshots**: take short sequences of frames while the camera moves or turns, a few
  frames apart, and compare them. Do this in at least: the Assembly Hall floor (Steve's spot), an Assembly Bell plaza
  spot, two district rooms in jelly 1, the hero house interior, inside tunnel 1, and the new Temple interior and
  plaza. Also do it on Medium and on High. Extend tools/shadowcheck.mjs so it covers these places. Save in
  shots/round7/shadows/.
- Stay inside the PERF-NOTES budgets; if the fix costs anything, measure it.

---

## Fix B: long swaying bridges, all see-through (no stone floor)

Steve: "the bridge is way too short, i want a long bridge that sways" and "remove stone floor from tunnels, have it
all see through and swaying".

1. **Much longer tunnels.** Today jelly 1 and jelly 2 are about 140 m apart (J2_DIST in src/jellies.js) and walking the
   tunnel takes about 11 seconds. Move the jellies much further apart so each tunnel is a long, dramatic walk over the
   clouds. Aim for roughly **3 to 4 times the current length, about 400 to 500 m apart, a walk of about 40 to 60
   seconds**. Use your judgement on the exact distance. This **overrides** the "~100 to 140 m" spacing for jelly 3 in
   ROUND7.md: put jelly 3 about the same long distance from jelly 2, still off to a different direction so the three
   make a triangle or a gentle bend. A gentle curve or sag along the long span is welcome.
2. **No stone floor.** Remove the paved/stone walkway inside the tubes (the `deck` with `M.paving`, "tunnelFloor", and
   its floor-edge rails in src/tunnel.js). The floor of the tunnel must be the **same translucent, veined, see-through
   membrane** as the walls, so you can see the clouds below your feet. The paved jetties inside the bells can stay as
   the ramp up to the doorway, but blend them into the membrane floor so there's no hard stone strip in the tube.
   Keep it readable where you walk (soft edge beads are fine, subtle glow only).
3. **Clearly visible but gentle sway.** The whole tube, floor included, sways together: a slow swing sideways plus a
   slow sag/bob along the span, done in the vertex shader (the tunnel sway patch in src/tunnel.js). It should be
   obviously alive from inside and outside, but slow and comfortable, never seasick. The current sway keeps the floor
   to a few cm on purpose, so raise it, and scale the motion sensibly for the longer span.
4. **Smooth walking on the moving floor.** The player and camera must ride the moving floor smoothly with no jitter,
   no feet sinking or floating. Use an invisible walk surface/collider that follows the same sway maths (compute the
   sway offset on the CPU with the same formula and time as the shader) and move the eye height with it.
5. **Apply all of this to tunnel 1 and tunnel 2**, through the one `buildTunnel`.
6. **Keep it cheap**: merging, instancing and LOD for the long tubes (fewer segments far away is fine). Whole scene
   under 250 draw calls and 1.5 M triangles on Medium.
7. **Update the rest to match**: stand-in swap distances and the "nearest jelly" logic in src/main.js (the 110 m /
   25 m thresholds were tuned for 140 m), the tunnel midpoint swap, the jump keys 1 / 2 / 3, the Views panel cameras
   ("Both jellies", "Three jellies", tunnel views), fog, and tools (tunnelwalk, navcheck, perf).

---

## Fix C: freer camera controls

Steve: "the controls also are 'stuck' to the centre jelly, it needs more freedom."

**Likely cause (check it):** src/controls.js has only two modes. Orbit uses OrbitControls whose target starts at the
jelly 1 views (e.g. front target [0, 3.3, -2.5]) and every preset view and leaving walk mode puts the target back near
wherever you are, so orbiting always circles one spot; there is no way to fly. Walk mode can only stand where
src/nav.js has a surface, so you can't leave the towns. The jump keys drop you into walk mode at a spawn.

**What to do:**
- **Orbit / overview camera:** its target can be panned and moved to any jelly or tunnel, not locked to jelly 1's
  centre. Right-drag or middle-drag pans; add keys (e.g. arrow keys) to move the target too if easy.
- **Free-fly mode:** WASD plus mouse look, Q/E or Space/Shift for down/up, Shift for faster. Smooth acceleration,
  no jitter.
- **Walk mode stays as it is** (plus riding the swaying tunnel floor from fix B).
- **Easy switching:** one key cycles or toggles the modes (keep F / Tab sensible), plus the on-screen button, and an
  **on-screen hint** that lists the modes and keys.
- **Sensible limits:** don't fly through the bell walls into a jelly you're not in, except through the iris doors or
  the tunnel, if that's simple. Keep a floor and a ceiling height so you can't get lost under the clouds or far above.
- **Zoom out far enough to see all the jellies at once** (raise orbit maxDistance and the camera far plane if needed).
- The stand-in / active-jelly logic must still behave sensibly while flying around outside.
- Update README.md with the new controls.

---

## Finish
- Do fixes A, B and C as part of round 7, before the round 7 commit.
- Screenshots in shots/round7/ for each fix, looked at by you.
- Re-run `node tools/perf.mjs`, tunnelwalk and navcheck, and update PERF-NOTES.md.
- Commit locally only. Never push.
- End with a short plain-English summary for Steve covering the three fixes: what was causing the shadows, how long
  the bridges are now, and how to switch camera modes.
