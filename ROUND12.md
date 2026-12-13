# Round 12: the Assembly Bell moves to the middle, five jellies around it, 10 tunnels, tunnels 20% smaller

Round 11 is already committed (cced6d5). Same rules, same ending: commit locally, plain-English summary for Steve.

## Standing rules (do not skip any)
- **Show Steve a short plan in plain English first, then build.** Steve approves your steps in this window. Never skip permissions.
- **Commit locally only. Never push.**
- **C:\Dev\lionted-halifax-three (Hebbleford) is read-only. Never touch it.**
- **Follow the PERF-NOTES.md budgets:** no new real lights (the two interior lights just move to whichever interior is showing); shared materials only; one interior visible at a time; only the jelly you're in at full detail (the others are merged stand-ins); sway done in vertex shaders, never by rebuilding geometry on the CPU; the whole scene on Medium **under 250 draw calls and 1.5 M triangles in any view**. Guides from ROADMAP.md: the jelly you're in <= 170 calls / 1.1 M tris, each stand-in <= 8 / 60 k, a tunnel (near) <= 6 / 40 k, an interior <= 60 / 250 k. **There are now 10 tunnels instead of 6**, so they must still fit: give distant tunnels a cheaper LOD (fewer segments / merged / instanced), and make sure the all-six Orbit view, where all 10 tunnels are in shot, is under budget.
- **Keep glow subtle.** Use only the shared glow levels from round 5 (subtle / lamp / fire). No new bespoke emissive values, no big halos. Check every interior for washed-out rooms.
- **No ghost shadows.** Re-run the moving-camera shadow proof (node tools/shadowcheck.mjs, on Medium AND High) **while the jellies are breathing and bobbing**, for every jelly's plaza, the new doorways, tunnels and the older spots. No blocks, streaks or sliding shapes in any frame. Save output in shots/round12/shadows/.
- **Tunnels stay long-ish, see-through and swaying, with NO stone floor** (the floor is the same see-through veined skin as the walls, the whole tube swaying gently and the walker riding it). Reuse buildTunnel() from src/tunnel.js, never copy it. Give each new tunnel its own shape (bend, sag, rise, sway) and seed.
- **Check your own work with screenshots.** Look at every one yourself and fix problems before you say it's done. Shots go in shots/round12/.
- **Every round ends with a plain-English summary for Steve.** He is not a coder: no jargon, say what he can see and do now, how to get there (keys and buttons), how fast it runs, and anything left over.

## Steve's request (13 Dec, 16:55)
> "lets move one, the meeting place jely into the middle with the 5 around, so there will be more connections, and reduce tunnel sizes by 20 percent"

## Part A: the new layout, a hub with the Assembly Bell in the middle
- **Jelly 2, the Assembly Bell (teal, the meeting place), moves to the centre of the world.**
- **The other five sit evenly spaced on a ring around it**, 72 degrees apart: jelly 1 Chitin Quarter, jelly 3 Temple of the Tide, jelly 4 Playground Bell, jelly 5 Drift Bazaar, jelly 6 Hatchery Garden.
- **Ring order:** going round the ring, **1 Chitin Quarter - 4 Playground Bell - 6 Hatchery Garden - 5 Drift Bazaar - 3 Temple of the Tide - (back to 1)**. This keeps the four outer tunnels that already exist (1-4, 4-6, 6-5, 5-3), so only the closing outer tunnel 3-1 is new, plus the spokes. Rotate the whole ring so the Chitin Quarter keeps roughly its present place and the opening view looks good.
- Keep the heights gentle as now (roughly 0 to 20 m), and keep each jelly's own character, colours and buildings.

## Part B: more connections, 10 tunnels
| Tunnels | Joins |
|---|---|
| 5 spokes | Assembly Bell (2) <-> each of 1, 3, 4, 5, 6 |
| 5 outer ring | 1-4, 4-6, 6-5, 5-3, and the new 3-1 |

- **Door counts change.** Until now each bell could hold only two tunnel doors (the membrane shader has "uniform vec4 uHoles[2]" in src/jellyfish.js, and setHole(i, ...) only takes slots 0 and 1). Now the **Assembly Bell needs five doors** and **each outer jelly needs three** (two ring neighbours plus one spoke). Raise the hole limit cleanly (for example uHoles[5]) for the bell membrane, the pulse fade around holes, the stand-ins and anything else that reads the holes. Every hole must stay glued to its doorway while the bell breathes.
- **Place the doors cleanly:** spread each jelly's doors evenly around the bell rim where the layout allows (hub: about every 72 degrees, each facing its outer jelly; outer jellies: the two ring doors and the spoke door facing the centre, spaced sensibly). **Nothing may clip buildings, streets, stairs or props.** If a door would collide, move or adjust the buildings, paths or props inside that jelly (keep the town's look), and keep every interior, door and stair reachable.
- Door frames, iris petals, jetties and signs: reuse the existing tunnel ends. The jetties are JETTY_HW 1.35 wide; scale them with the narrower tunnels if needed.
- **Every jelly must be reachable on foot from every other.** Update tools/networkcheck.mjs for the hub layout and check all 10 tunnels.

## Part C: tunnels 20% smaller
- **20% shorter:** bring the jellies closer to match, so tunnels are about 80% of their current door-to-door length. Today centres are about 420 m apart and tunnels about 350 to 450 m door to door, so aim for roughly 280 to 360 m door to door.
  - Geometry note: on a regular pentagon the outer side is about 1.176 times the radius, so the spokes are always shorter than the outer tunnels. Pick a ring radius that keeps **both** kinds "long-ish": e.g. spokes not much under about 220 m door to door and outer tunnels not much over about 360 m. A reasonable start: centre-to-outer distance about 330 to 340 m (spokes about 240 m door to door, outer sides about 390 to 400 m centre to centre, about 300 m door to door). Tune by eye and write the final lengths of all 10 tunnels in PERF-NOTES.md.
  - Watch the spacing: with the jellies closer, check that tentacles, bells and tunnels of neighbouring jellies don't overlap or pass through each other, and that the spokes don't run into the outer tunnels.
- **20% narrower:** the tube radius is currently TR = 2.3 m (src/tunnel.js), so 20% smaller is about 1.84 m. Scale the tube's cross-section as a whole (radius and the centre height CY = 1.55) so the floor keeps its shape, and scale the door holes, iris rings and jetties to match.
- **Walk mode must still fit through comfortably.** Today WALK = HW - 0.45, about 1.2 m either side of the middle. Measure the walkable width after shrinking. If the player can no longer walk through comfortably (too narrow, camera clipping the walls, getting stuck on the sway), say so plainly and pick the closest smaller size that works, and explain the choice in the summary.
- Tunnels must still sway and flex.

## Part D: keep everything from rounds 7 to 11
- Bells breathe, each on its own 6 to 9.5 s rhythm; each whole jelly bobs 0.5 to 1 m; tunnels flex and stay pinned exactly at the doors with no gap or tear; the player rides the motion gently.
- The **Reduce motion** toggle (M or the button) still works and is still saved.
- Camera modes **Orbit, Fly and Walk** (F or Tab), jump keys **1 to 6** (update the spawn points for moved jellies and doors).
- The **all-six Orbit view**: reframe it for the new hub layout so all six jellies and all 10 tunnels fit nicely in shot. Check any other preset views still frame their jelly properly.
- Stand-in / nearest-jelly swapping (SWAP_NEAR in src/main.js) and the interior manager must work with the closer spacing.

## Part E: checks and proof
- node tools/perf.mjs on Medium over every view, including the all-six view and inside each jelly: under 250 draw calls and 1.5 M triangles. Before/after table in PERF-NOTES.md.
- node tools/networkcheck.mjs (updated for the hub: all 10 tunnels, every jelly reachable from every other).
- node tools/tunnelwalk.mjs both ways on **all 10 tunnels**: no getting stuck, no falling through, no camera jump at the doors.
- node tools/navcheck.mjs on all six jellies (every door, floor and stair reachable).
- node tools/shadowcheck.mjs on Medium and High while moving: no ghost shadows.
- Screenshots in shots/round12/: the all-six hub view from above and from the side, each jelly's new doors from inside and outside, each new tunnel, a Walk-mode shot inside a narrowed tunnel, before/after pairs of the old ring vs the new hub. If easy, a short clip of the breathing, bobbing hub.

## Finish
- Update README.md (new section "The hub (round 12)": the layout, the 10 tunnels, the new tunnel size, keys), ROADMAP.md and PERF-NOTES.md (round 12 section with the budget table, tunnel lengths and widths, and shadow proof).
- Commit locally with a message beginning "Round 12: ...". Do not push.
- Finish with a **plain-English summary for Steve**: what moved where, how the connections changed, how much smaller the tunnels are, how to see it (keys and buttons), how fast it runs, and anything left over.
