# Round 9: the fifth jelly (The Drift Bazaar) + tunnel 4

Start this only after round 8 is committed. Same four-round run as ROUND8.md: do it, commit locally, give Steve a short plain-English summary, then carry on to ROUND10.md.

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
Six flying jellyfish in the same chitin / nacre / membrane style, each with a different function, joined by long organic see-through swaying walkable tunnels. Done: jellies 1 to 4 and tunnels 1 to 3. This round adds jelly 5 and tunnel 4. Still to avoid: the illustrative style, Earth-like stone cottages or market stalls, and anything not otherworldly enough. This is a floating market made of shell, membrane and chitin, not a medieval fair.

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

## Part A: tidy-up from round 8
Read round 8's summary notes in README.md, ROADMAP.md and PERF-NOTES.md (anything marked "left", "still to do", "known issue") and fix what is reasonable first. Re-run tunnelwalk, navcheck and the shadow proof. Check the first-entry stutter fix still holds with five jellies. Say plainly in the summary what you left.

## Part B: The Drift Bazaar (jelly 5)
Follow the ROADMAP.md row for jelly 5: a market of stalls under canopy plates, hanging goods, a central food court. Busy, warm, lively, otherworldly.
- A new buildJelly entry with its own seed (5) and theme. **Colour: saffron-gold bell with bronze ribs and amber-bronze tentacles** (clearly different from jelly 1's pink-gold and jelly 4's coral; compare all five side by side from outside). Suggested start: bellColor about (1.0, 0.8, 0.32), bodyColor deep bronze (0.4, 0.26, 0.1), tentColor (1.0, 0.75, 0.4); tune by eye.
- Position about 420 m from jelly 3 (the end of tunnel 2) in the direction of the ring sketch above (about x -275, z +755, roughly 14 m up), so the chain bends round the same way. Make sure jelly 5's second door angle (for tunnel 6 to jelly 6 in round 10) is left clear and noted.
- **Centrepiece: the Grand Awning**, a huge shell-plate canopy on ribs over a central market square, with lantern strings radiating from its crown to the lane corners (instanced, swaying in a shader). Under it: the central food court.
- **Market lanes**: three or four curved lanes of **open stalls** (not enterable, merged/instanced): a counter, a canopy plate or awning, hanging goods (strings of dried fruit-shells, fabric panels, glass floats, cured tendrils), crates and barrels. At least 5 distinct stall types so it doesn't look copy-pasted: spice, cloth, glassware, curios, sweet-sellers. Awnings sway a little in the vertex shader. Lantern-strung lanes at the subtle lamp glow level, never white blobs. Crowds of crates, sacks and baskets to make it feel lived in; crowds of people are not needed.
- **Enterable buildings, every one with a rich furnished interior** (new recipes in districtInteriors.js, theme in roomDressing.js, built in slices):
  - The Tea & Food Hall (hall, fn 'teahall'): the big one, long tables, a kettle bar, hanging lamps, a kitchen behind;
  - The Traders' Guild House (tower, fn 'guild'): a ledger hall, a tiered upper gallery, a stamp-and-seal desk, banners;
  - The Weigh-House (dome, fn 'weighhouse'): a great balance, weights in racks, a tally wall;
  - The Lantern-Maker's (dome, fn 'lanternmaker'): glowing-but-subtle lantern stock, wire frames, a furnace corner;
  - The Dye & Cloth House (hall, fn 'clothhouse'): bolts on racks, dye vats, drying lines;
  - The Curio Shop (dome, fn 'curios'): crowded shelves, cabinets, a counter;
  - A Porters' Rest (tower or dome, fn 'porters'): bunks, packs, a stove.
  Each a different silhouette (use the dome/tower/hall kit and the custom shape hook).
- Stand-in (merged far town, aim <= 12 k tris and <= 5 calls), built lazily in slices. The open stalls must be merged/instanced; a market must not cost more draw calls than a town.

## Part C: tunnel 4 (jelly 3 <-> jelly 5)
- Reuse buildTunnel(). It uses **jelly 3's last free door** (check the angles in src/jellies.js; jelly 3's temple causeway, processional path and basin must not be blocked) and a door in jelly 5 facing back.
- Long (about 350 to 450 m), see-through, swaying, no stone floor, own bend/sag/rise/seed and a warm gold wash. Walk-through works both ways, swap at the midpoint, one town at full detail at any moment. Walking 1 -> 2 -> 3 -> 5 and back works.

## Part D: getting around
- **Key 5** and a button: drops you under the Grand Awning facing the food court.
- Views: "Five jellies" (all five from outside with all four tunnels, still pleasing), "Tunnel 4", "In tunnel 4", "Bazaar square", "Market lane", "Bazaar (outside)", "Tea & Food Hall".

## Part E: keep it fast
- Measure and report as in round 8, including the Grand Awning view (many instanced stalls) and the worst interior. Update PERF-NOTES.md with a round 9 section; raw output shots/round9/perf-r9-medium.txt. If the "Five jellies" view or the hero-house front view goes over 250 calls / 1.5 M tris, trim stand-ins and far plates.

## Finish
- Screenshots in shots/round9/ (look at each one yourself): see the list in each part above, plus: all jellies so far from outside with every tunnel, each new tunnel from outside and inside, both iris doors of each new tunnel, and the shadow-proof frames.
- A **connection check**: add (or extend) a small script tools/networkcheck.mjs that loads the page, reads the JELLIES/TUNNELS lists and checks that the graph is connected, that no jelly has more than two doors, and that you can walk from jelly 1 to every jelly already built and back (tunnelwalk each new tunnel). Save its output in shots/round9/.
- Update README.md (a new section for this round, with a table of buildings like the others, plus the keys), ROADMAP.md (mark the jelly done, refresh the notes for the next one) and PERF-NOTES.md (round 9 section with before/after tables; raw output in shots/round9/perf-r9-medium.txt).
- Commit locally (one or a few commits, message beginning "Round 9: ..."). Do not push.
- Finish with a **plain-English summary for Steve** (short, friendly, no jargon).
