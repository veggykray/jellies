# Round 10: the sixth jelly (The Hatchery Garden) + tunnels 5 and 6 closing the ring + final pass

Start this only after round 9 is committed. Same run as before: build it, commit locally, give Steve a short plain-English summary, then carry on to ROUND11.md.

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
Six flying jellyfish in the same chitin / nacre / membrane style, each with a different function, joined by long organic see-through swaying walkable tunnels. Done: jellies 1 to 5 and tunnels 1 to 4. This round adds the last jelly and the two tunnels that close the ring, then does a final pass over all six. Still to avoid: the illustrative style, Earth-like cottages or greenhouses, anything not otherworldly enough.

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

## Part A: tidy-up from round 9
Read the round 9 notes in README.md, ROADMAP.md and PERF-NOTES.md and fix what is reasonable first. Re-run tunnelwalk, navcheck and the shadow proof. Say plainly in the summary what you left.

## Part B: The Hatchery Garden (jelly 6)
Follow the ROADMAP.md row for jelly 6: glowing gardens, egg-pod nurseries, little skyray hatchlings. A growing and nursery jelly: gentle, green, alive.
- A new buildJelly entry with its own seed (6) and theme. **Colour: jade-to-lime green bell with deep-green ribs and lime tentacles**, leaning yellow-green so it is clearly different from jelly 2's teal. Suggested start: bellColor about (0.62, 1.0, 0.5), bodyColor deep green (0.12, 0.3, 0.14), tentColor (0.8, 1.0, 0.6); tune by eye against all the others.
- Position so the ring closes: roughly x -530, z +420 (about 420 m from both jelly 5 and jelly 4, some 8 m up). Adjust jelly 4/5/6 positions if needed so **tunnels 5 and 6 are both about 350 to 450 m door to door** and the whole ring looks balanced. If you move jelly 4 or 5, re-check their earlier tunnels, views and spawn points, and re-run navcheck and tunnelwalk on them.
- **Centrepiece: the Growing Court**, a sunken garden of **glowing grow-beds** (instanced, shared material, glow at the subtle level only, no halos), terraces with shell planters, spore pods that puff slow drifting motes (a cheap instanced shader, a few dozen only), tall frond trees of ribbed tendrils, and winding paths.
- **Hatchlings**: a few dozen tiny skyray hatchlings circling above the nursery (one instanced mesh moving in a vertex shader, cheap), plus a few perched on the roosts.
- **Enterable buildings, every one with a rich furnished interior** (new recipes in districtInteriors.js, theme in roomDressing.js, built in slices):
  - The Nursery Dome (dome, fn 'hatchnursery'): rows of egg pods with soft inner light (subtle), warming plates, tiny cradles, a keeper's stool;
  - The Greenhouse Dome (dome, fn 'greenhouse'): a big translucent ribbed dome of climbing plants, potting benches, watering tendrils, a central tree;
  - The Keeper's House (tower or dome, fn 'keeper'): a lived-in home with a lookout, notebooks, seed jars;
  - The Seed Vault (tower, fn 'seedvault'): dark and cool, drawers of seeds, a ladder, a few glowing labels at the subtle level;
  - The Potting Shed (hall, fn 'pottingshed'): tools, bags of soil, trays of seedlings;
  - The Spore Lab (hall or dome, fn 'sporelab'): glass jars, a microscope-like lens, drying racks;
  - The Hatchling Roost (tower, fn 'roost'): perches, nests, feed bins.
- Stand-in (aim <= 12 k tris, <= 5 calls), built lazily in slices. The grow-beds, frond trees and hatchlings must be instanced or merged.

## Part C: tunnels 5 and 6 (closing the ring)
- Tunnel 5: **jelly 4 <-> jelly 6**, using jelly 4's reserved second door. Tunnel 6: **jelly 5 <-> jelly 6**, using jelly 5's reserved second door. Jelly 6 uses both its doors. Reuse buildTunnel(); each tunnel long (about 350 to 450 m), see-through, swaying, no stone floor, with its own bend/sag/rise/seed and a cool green wash.
- Walk-through works both ways. The town swap at each midpoint works for every tunnel. With a ring there are two ways round; the nearest-jelly logic must never leave two towns at full detail, or none.
- After this round the whole thing is connected: every jelly has exactly two tunnels, six tunnels in all, and you can walk from any jelly to any other.

## Part D: getting around
- **Key 6** and a button: drops you in the Growing Court facing the Nursery Dome.
- Views: "All six jellies" (Orbit, zoomed out so all six and all six tunnels are visible together as a pleasing ring; make this the default Views button for the whole world and a nice first-load option), "Tunnel 5", "In tunnel 5", "Tunnel 6", "In tunnel 6", "Growing Court", "Hatchery (outside)", "Nursery Dome", "Greenhouse".
- The Orbit zoom-out limit must reach the all-six view, and the fog must not wash the far jellies out.

## Part E: final pass over all six jellies
- **All six visible together in Orbit zoomed out**, laid out as a pleasing ring. Screenshot it from several angles (shots/round10/ring-*.png), look at them yourself, and fix colours that clash or jellies that are crowded or look badly placed.
- **A full perf check across all six**: node tools/perf.mjs on Medium over every view for every jelly (every plaza, every hall, every tunnel, the all-six view, the worst interior in each jelly). Put the whole table in PERF-NOTES.md and bring anything over 250 calls / 1.5 M triangles back under. Say what the worst view is.
- **Full walk of the ring**: run tools/networkcheck.mjs (walk the whole ring in both directions, every tunnel), tunnelwalk on all six tunnels both ways, navcheck on all six jellies. Save outputs.
- **Full shadow proof** over all six jellies on Medium and High.
- A last look at every door from outside (the contact sheet from round 8, all six jellies).
- Update README.md (the whole world in one place, a table of all six jellies, all six tunnels, every key and view) and ROADMAP.md (mark all six done; move the "Lantern Library" and "Steam Baths" ideas to a later list; note anything learned).

## Finish
- Screenshots in shots/round10/ (look at each one yourself): see the list in each part above, plus: all jellies so far from outside with every tunnel, each new tunnel from outside and inside, both iris doors of each new tunnel, and the shadow-proof frames.
- A **connection check**: add (or extend) a small script tools/networkcheck.mjs that loads the page, reads the JELLIES/TUNNELS lists and checks that the graph is connected, that no jelly has more than two doors, and that you can walk from jelly 1 to every jelly already built and back (tunnelwalk each new tunnel). Save its output in shots/round10/.
- Update README.md (a new section for this round, with a table of buildings like the others, plus the keys), ROADMAP.md (mark the jelly done, refresh the notes for the next one) and PERF-NOTES.md (round 10 section with before/after tables; raw output in shots/round10/perf-r10-medium.txt).
- Commit locally (one or a few commits, message beginning "Round 10: ..."). Do not push.
- Finish with a **plain-English summary for Steve** (short, friendly, no jargon).
