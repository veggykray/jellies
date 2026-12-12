# Round 7: the third jelly (The Temple of the Tide) + the second tunnel + round 6 tidy-up

Start this only after round 6 is committed (it is: 2d6d448). Same rules as always, restated here so nothing is missed:

## Standing rules (do not skip any)
- **Show Steve a short plan first, then build.** Steve approves your steps in this window. Never skip permissions.
- **Commit locally only. Never push.**
- **C:\Dev\lionted-halifax-three (Hebbleford) is read-only. Never touch it.**
- **Follow the PERF-NOTES.md budgets:** no new real lights (the interior lights just move to whichever interior is
  showing); shared materials only; one interior visible at a time; only the jelly you're in at full detail (the
  others are merged stand-ins); sway done in vertex shaders, never by rebuilding geometry on the CPU; the whole
  scene on Medium **under 250 draw calls and 1.5 M triangles in any view**.
- **Keep glow subtle.** Steve found it far too strong before round 5. Use only the shared glow levels from round 5
  (subtle / lamp / fire). No new bespoke emissive values, no big halos. Hanging censers, basin water, frescos and
  tunnel beads must stay readable shapes, not white blobs. Check every interior for washed-out rooms.
- **Check your own work with screenshots** (look at them yourself and fix what looks wrong before you say it's done).
- **Run `node tools/perf.mjs` before and after**, and update the perf table in PERF-NOTES.md (round 7 section).
- **End with a plain-English summary for Steve.** He is not a coder: no jargon, say what he can see and do now.

## Steve's vision (unchanged)
Six flying jellyfish, all in the same chitin / nacre / membrane building style and materials, each with a
different function, joined by beautiful ORGANIC tunnels that feel soft and alive, gently swaying.
Done so far: jelly 1 (Chitin Quarter, homes), jelly 2 (Assembly Bell, meeting hall), tunnel 1 between them.
This round adds jelly 3 and tunnel 2.

## Part A: tidy-up from round 6 (do this FIRST, so jelly 3 starts on a clean base)
These were listed as unfinished in PERF-NOTES / ROADMAP after round 6. Fix them, then re-measure:
1. **Trim the Assembly Bell stand-in**: it is 128 k triangles against a guide of 60 k. Fewer plate rows and a
   coarser shell at the far level. The same trim must be built into the stand-in for the new jelly.
2. **Merge the tunnel's hoops, rails and beads into one mesh** (12 draw calls now, guide is 6; 55 k tris vs 40 k).
   Keep the look and the sway identical. Do it inside `buildTunnel` in src/tunnel.js so tunnel 2 gets it for free.
3. **Build rooms in slices over several frames**, so arriving at a building doesn't cause a hitch (today each
   interior is built in one go, 0.1 to 0.35 s). Also smooth the one ~135 ms frame when a town is first built.
4. Trim the three Chitin Quarter halls' far level (16 k triangles vs a 15 k guide): trim the plate rims.
5. Re-run `node tools/tunnelwalk.mjs` and `node tools/navcheck.mjs` afterwards. Also read README.md, ROADMAP.md
   and PERF-NOTES.md for any other "known issue", "next step" or "still to do" lines from round 6, and fix
   what is reasonable. Anything you leave, say so plainly in the summary.

## Part B: The Temple of the Tide (jelly 3)
Follow the ROADMAP.md row for jelly 3: **a tall spiral temple, shrine pods round a reflecting basin, a processional
path winding up the bell wall.** Violet-indigo bell, silver veins.
- A new `buildJelly` entry in src/jellies.js with its own seed and theme (violet-indigo bell, silver veins),
  placed ~100 to 140 m from jelly 2 and **in a different direction from the jelly 1 to jelly 2 line**, so the three
  jellies form a triangle or a gentle bend, not a straight row. Different height from the others is welcome.
  Close enough to see all three together from a good view, far enough for a satisfying tunnel walk.
- Same chitin / nacre / membrane look, same shared materials (src/buildings/carapace.js, interiorKit.js).
  It must clearly belong to the same world as jellies 1 and 2, and still feel different: calm, sacred, vertical.
- **Centrepiece: the Spiral Temple**, a tall tower whose shell spirals upward. Walkable on foot: a spiral ramp
  inside (reuse the tower-stair maths from the district towers at large scale), landings with shrine alcoves,
  hanging censers (subtle glow only), an altar at the top under a lens/oculus, wall frescos as faint glowing vein
  patterns (shared glow level, very gentle).
- **The Reflecting Basin plaza**: a wide round basin of still water (reuse the kit's water material) with
  stepping stones or a causeway, ringed by **shrine pods** (small domes, each with its own furnished interior:
  e.g. offering shrine, bell-ringer's pod, pilgrims' rest, candle/censer store, tide-watcher's hut).
- **The processional path**: a paved path winding up the bell wall or round the temple, wide enough to walk, with
  lamps and railings, joined to the streets so the whole jelly is walkable (check with navcheck).
- Every building enterable with a rich, lived-in interior (no big empty floors; a clear focal piece each; instanced
  or batched to stay inside the interior budget of <= 60 calls and <= 250 k tris). Add the new room recipes
  (e.g. temple, shrine, pilgrims' rest, bell-ringer, censer store) to the interior kit / districtInteriors.
- Add its stand-in (merged far town, aim for <= 60 k tris and <= 8 calls) and make the lazy build slice over
  several frames, as in round 6.

## Part C: the second tunnel (jelly 2 <-> jelly 3)
- Add a `TUNNELS` entry in src/jellies.js and **reuse `buildTunnel(fromDoor, toDoor, opts)`**. It must not be a
  copy of the code. Where tunnel 1 needed a special case, make it generic.
- Same character as tunnel 1: translucent veined membrane, ribbed hoops, soft glow beads, tendrils below, iris
  doors, gentle vertex-shader sway, a steady walkway. Give this tunnel its own shape (a bit more sag, or a curve,
  or a climb up to the temple's higher bell) via opts and a different seed so it doesn't feel copy-pasted.
- Walk-through works both ways. The town swap at the tunnel midpoint works for 2 <-> 3 and still for 1 <-> 2
  (walking 1 -> 2 -> 3 and back must leave only one town at full detail at any moment, with the others as stand-ins).
- With three jellies and two tunnels the "nearest jelly" logic and stand-in swapping must still work from outside.

## Part D: getting around
- Add a **jump key 3** (keys 1, 2, 3) and a Jellyfish panel button, ideally automatic from the JELLIES list. Key 3
  drops you at the temple's basin plaza, facing the spiral temple.
- Add Views-panel entries: "Three jellies" (all three from outside with both tunnels), "Tunnel 2", "In tunnel 2",
  "Temple plaza", "Spiral Temple (inside, climbing)", "Temple (outside)".

## Part E: keep it fast
- Measure and report: the jelly you're in, each stand-in, each tunnel, the Temple interior, the shrine interiors.
  Guides from ROADMAP: in-jelly <= 170 calls / 1.1 M tris, stand-in <= 8 / 60 k, tunnel (near) <= 6 / 40 k,
  interior <= 60 / 250 k, whole scene < 250 / 1.5 M. With three jellies the "Three jellies" view and the worst
  gallery/hall views are the ones to watch. If something is over, trim it rather than ignoring it.
- Update PERF-NOTES.md with a round 7 section and table (before/after for the tidy-up, then new views), saving the
  raw output as shots/round7/perf-r7-medium.txt.

## Finish
- Screenshots in shots/round7/: all three jellies from outside with both tunnels; tunnel 2 from outside and inside;
  both iris doors; the temple from outside; the basin plaza; climbing the spiral inside; the altar; the processional
  path; every shrine/small building interior; before/after for the tidy-up where it shows (e.g. the stand-in).
  Look at each one yourself and fix problems before committing.
- Update README.md (new section "The Temple of the Tide and the second tunnel (round 7)", with a table of
  buildings like the others, plus the new keys) and ROADMAP.md (mark jelly 3 done; refresh "Before adding jelly 4"
  with anything you learned; suggest what jelly 4 should be, the Playground Bell is next on Steve's list).
- Commit locally (one or a few commits, message beginning "Round 7: ..."). Do not push.
- Finish with a **plain-English summary for Steve**: what's new, how to see it (keys / panels / where to walk),
  how fast it runs, what you tidied up, and anything left over. Short, friendly, no jargon.
