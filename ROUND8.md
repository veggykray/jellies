# Round 8: fixes + the fourth jelly (The Playground Bell) + tunnel 3

Start this only after round 7 is committed (it is: 6cf5257). This is the first of four rounds Steve asked for in one go (8 Playground, 9 Bazaar, 10 Hatchery + the final ring, 11 organic movement). Do them in order, commit after each, and give Steve a short plain-English summary after each one.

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

## Steve's vision (unchanged)
Six flying jellyfish, all in the same chitin / nacre / membrane building style and materials, each with a different function, joined by beautiful ORGANIC tunnels that feel soft and alive, gently swaying. Done: jelly 1 (Chitin Quarter, homes), jelly 2 (Assembly Bell, meeting hall), jelly 3 (Temple of the Tide), tunnels 1 and 2. This round adds jelly 4 and tunnel 3. Earlier rejections to remember: the illustrative style, Earth-like stone cottages and cabins, and buildings that weren't otherworldly enough. The Playground must be playful but still clearly chitin and otherworldly: not cartoonish, not Earth-like.

## The network: one connected ring of six jellies (Steve's rule: every jelly is linked by its own walkable tunnel)
Each bell can only hold two tunnel doors (uHoles in membraneMaterial = 2), and jelly 2 is already full. So the plan is a **ring**, where every jelly gets exactly two tunnels and nothing is left stranded:

| Tunnel | Joins | Added in |
|---|---|---|
| 1 | jelly 1 Chitin Quarter <-> jelly 2 Assembly Bell | round 6 (done) |
| 2 | jelly 2 <-> jelly 3 Temple of the Tide | round 7 (done) |
| 3 | jelly 1 <-> jelly 4 Playground Bell | **round 8** (uses jelly 1's last free door) |
| 4 | jelly 3 <-> jelly 5 Drift Bazaar | **round 9** (uses jelly 3's last free door) |
| 5 | jelly 4 <-> jelly 6 Hatchery Garden | round 10 (jelly 4's second door) |
| 6 | jelly 5 <-> jelly 6 | round 10 (jelly 5's second door) |

So the ring runs 1 - 2 - 3 - 5 - 6 - 4 - 1, turning the same way at each jelly (about 60 degrees, like a hexagon with ~420 m sides). Rough sketch of where the centres go (x, z in metres; jelly 1 is at 0,0; 2 and 3 are fixed already; heights wander gently between 0 and ~20 m): jelly 4 about (-420, +10); jelly 5 about (-275, +755); jelly 6 about (-530, +420). Nudge them to suit the free door gaps, but keep every centre-to-centre distance about 400 to 440 m so every tunnel is the same long walk, and keep the ring pleasing from the "all jellies" Orbit view. If a ring truly can't be made to work for one jelly, it must at least be joined by one tunnel, but try the ring first. **Every jelly must be reachable on foot from every other.** When you add a jelly, leave its second door's angle free (a clear gap in the street ring, no building in the way) for the round that closes the ring, and note the reserved angle in a comment in src/jellies.js.

## Part A: fixes from round 7 (do these FIRST, then re-measure)
1. **Blank cream doors.** From outside, the Assembly Hall's door and the plaza buildings' doors look like blank cream panels. Find every door in all three jellies (take a contact sheet of every door from outside, shots/round8/doors-before.png), and give each a proper chitin doorway: a plated or ribbed arch or an iris-style opening with a deep dark reveal, a threshold, and a glimpse of the room inside. Same door logic as now (they open as you approach). Make an "after" sheet.
2. **The ~0.2 s stutter on first entry to each jelly** (the first-time shader set-up for its buildings, about 10 m after leaving a tunnel). Remove it or soften it to something unnoticeable: pre-compile the incoming town's materials while the player is in the tunnel (renderer.compileAsync, or a hidden warm-up draw spread over frames). Measure the worst frame before and after in tunnelwalk (all tunnels, both ways).
3. **The Temple's plain middle section.** The spire's middle is bare bark between the plated crown and plated foot. Add ornament that fits: ribbed bands, plate scales, silver inlay lines, small buttress ribs, hanging tassels of tendrils, kept subtle, and not blocking the climbing windows.
4. **The temple frescos are plain rectangles.** Make them richer: faint vein-pattern murals with tide spirals, wave bands, shell motifs, framed by an arch or border, still at the shared subtle glow level.
5. **The Temple bell reads lavender.** Push it towards deep violet-indigo while keeping the silver veins readable (change the theme colours in JELLY_3; the veins may need their own pale tint so they stay silver).
6. Re-run tunnelwalk, navcheck and the shadow proof afterwards. Read README.md, ROADMAP.md and PERF-NOTES.md for any other "known issue" or "still to do" lines and fix what is reasonable. Anything you leave, say so plainly in the summary.

## Part B: The Playground Bell (jelly 4)
Follow the ROADMAP.md row for jelly 4 (soft play structures: bouncy membrane, slide tubes, swing pods, a climbing ribcage), but make it warm, playful and otherworldly chitin.
- A new buildJelly entry in src/jellies.js with its own seed (4) and theme. **Colour: a sunny coral-orange bell (clearly different from jelly 1's pale pink and jelly 2's teal) with mint-green veins and mint tentacles.** Suggested start: bellColor about (1.0, 0.66, 0.5), bodyColor warm brown-rose, tentColor mint (0.7, 1.0, 0.85); tune by eye against the other three from outside, so the four read as four different colours.
- Position about 420 m from jelly 1 in the direction given in the network sketch above (about x -420, z +10, a few metres up), so it sits at the start of the ring on the side away from jelly 2. Different height is welcome.
- **Centrepiece: The Great Play Frame**, a big walk-up climbing ribcage built from chitin ribs, with rope-like tendril nets, rungs, landings and a high lookout. It is walkable (stairs/ramps/ladders-as-ramps, check with navcheck).
- **Outdoor play structures** around the plaza (batched or instanced, shared materials, shader motion only):
  - translucent **slide tubes** (reuse the tentacle/tunnel membrane shader) winding down from the frame to the plaza; walkers may use a stair up beside each; sliding down along the tube is an optional bonus if it can be done smoothly on the nav system;
  - **swing pods** hanging from ribs, swinging by vertex-shader sway, no physics;
  - a **spinning ride** (a shell carousel) rotating in a shader or by a cheap single-mesh rotation;
  - a **bouncy membrane field** (springy pads with a wobble shader). A tiny optional hop when you step on one is fine only if it stays gentle.
- **Enterable buildings, every one with a rich furnished interior** (clear focal piece, no big empty floors; new recipes added to src/buildings/districtInteriors.js, theme added in roomDressing.js, built in slices as round 7 did):
  - The Ball-Pit Hall (hall, fn 'ballpit'): a sunken pit of soft glowing-but-subtle shell beads or a bouncy membrane floor, cushions, rope nets;
  - The Puppet & Story Pod (dome, fn 'puppet'): a little stage with curtains, puppets on hooks, a story-teller's chair, cushion rows;
  - The Snack Stall (dome or hall, fn 'snacks'): a counter, jars, hanging dried fruit, a griddle (fire glow level), stools;
  - Two Family Houses (dome, fn 'playfamily', different seeds/sizes): bunks, toy shelves, a family table;
  - The Minders' Lodge (tower, fn 'minders'): a lookout up to the frame, first-aid shelf, lost-and-found box;
  - a small Toy Workshop (hall, fn 'toyshop'): benches, half-made toys, hanging mobiles.
  Aim for 7 enterable buildings, each with a different silhouette from the others (use the shared dome/tower/hall kit and the custom shape hook that the Assembly Hall and Temple use).
- Its plaza and streets: a play-surface plaza, lamps, planters of soft tendril-plants, benches, a ring street, so the whole jelly is walkable.
- Add its stand-in (merged far town, aim <= 12 k tris and <= 5 calls), built lazily in slices as in rounds 6 and 7.

## Part C: tunnel 3 (jelly 1 <-> jelly 4)
- Add a TUNNELS entry and reuse buildTunnel(fromDoor, toDoor, opts). It uses **jelly 1's last free door**: choose a clear gap in jelly 1's street ring and bell wall (not at tunnel 1's angle 0.75; check against the buildings' angles in src/jellies.js and the ramp sweep) that faces roughly towards jelly 4, and the matching door in jelly 4 facing back. The ring means jelly 4's other door is reserved for tunnel 5 in round 10.
- Long (about 350-450 m door to door, a 40 to 60 second run), see-through, swaying, no stone floor, its own bend/sag/rise/seed and a distinct colour wash (warm coral-mint) so it doesn't feel copy-pasted.
- Walk-through works both ways. The town swap at the tunnel midpoint works for 1 <-> 4 and still for the other tunnels. Walking 2 -> 1 -> 4 and back leaves only one town at full detail at any moment. The nearest-jelly logic and stand-in swapping from outside still work with four jellies and a jelly 1 that now has two tunnels.

## Part D: getting around
- **Key 4** and a Jellyfish panel button (automatic from the JELLIES list): drops you on the Playground plaza facing the Great Play Frame.
- Views-panel entries: "Four jellies" (all four from outside with all three tunnels), "Tunnel 3", "In tunnel 3", "Playground plaza", "Great Play Frame (climbing)", "Playground (outside)", "Ball-Pit Hall".
- The Orbit zoom-out limit must reach the four-jelly view. Fly mode stays blocked through bell walls except at doors.

## Part E: keep it fast
- Measure and report: the jelly you're in, each stand-in, each tunnel, the Great Play Frame view, the ball-pit hall and the other interiors. The busiest views will be the hero-house front view (201 calls / 1.45 M tris at the start of round 7) and the "Four jellies" view. If anything goes over, trim it rather than ignoring it (hide stand-ins behind the camera, trim far plates).
- Update PERF-NOTES.md with a round 8 section and table; save raw output as shots/round8/perf-r8-medium.txt.

## Finish
- Screenshots in shots/round8/ (look at each one yourself): see the list in each part above, plus: all jellies so far from outside with every tunnel, each new tunnel from outside and inside, both iris doors of each new tunnel, and the shadow-proof frames.
- A **connection check**: add (or extend) a small script tools/networkcheck.mjs that loads the page, reads the JELLIES/TUNNELS lists and checks that the graph is connected, that no jelly has more than two doors, and that you can walk from jelly 1 to every jelly already built and back (tunnelwalk each new tunnel). Save its output in shots/round8/.
- Update README.md (a new section for this round, with a table of buildings like the others, plus the keys), ROADMAP.md (mark the jelly done, refresh the notes for the next one) and PERF-NOTES.md (round 8 section with before/after tables; raw output in shots/round8/perf-r8-medium.txt).
- Commit locally (one or a few commits, message beginning "Round 8: ..."). Do not push.
- Finish with a **plain-English summary for Steve** (short, friendly, no jargon).
