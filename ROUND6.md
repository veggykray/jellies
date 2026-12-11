# Round 6: the second jelly (The Assembly Bell) + the first organic tunnel

Start this only after round 5 is committed. Same rules as always: Hebbleford read-only, commit locally only,
never push, screenshot-check your work, plain English for Steve (not a coder), short plan first, then build.
Follow ROADMAP.md and PERF-NOTES.md (budgets, no new real lights, shared materials, one interior at a time,
one town at full detail, shader sway not CPU). Run `node tools/perf.mjs` before/after; whole scene on Medium
must stay < 250 draw calls and < 1.5 M triangles in any view. Use the toned-down glow levels from round 5.

## Steve's vision
Six flying jellyfish, all the same chitin/nacre/membrane building style and materials, each with a different
function, joined by beautiful ORGANIC tunnels that feel soft and alive rather than solid, gently swaying.
Jelly 1 = The Chitin Quarter (residential, done). This round adds jelly 2 and the tunnel between them.

## Part A: The Assembly Bell (jelly 2)
- A new `buildJelly` entry in src/jellies.js, placed near jelly 1 (close enough to see each other clearly,
  far enough for a satisfying tunnel walk, ~60-120 m), different seed and theme (deep teal bell, pearl ribs).
- Centrepiece: a huge domed meeting hall built from the carapace kit (big-span ribbed vault, iridescent plates),
  walk-in interior with tiered shell seating in a ring around a central glowing pool, a "voice" lens hanging
  over the pool, banners/membrane drapes, a speaker's dais. Make it feel grand and civic.
- Around it: a speaker's spire, two antechambers (cloakroom/greeting pods, a scribes' room), a plaza with
  paving, tendril lamps, planters, a few smaller civic buildings (far + near LOD like the district).
  Every building enterable with a furnished interior via the interior kit (rich, not bare).
- Its own platform/streets/ramps so it is fully walkable.

## Part B: the first tunnel (jelly 1 <-> jelly 2)
- Walkable tube along a Catmull-Rom curve with a gentle sag, from a doorway in jelly 1's bell wall to one in
  jelly 2's. Flat paved walkway inside; walk camera follows floor height; can't walk out of it.
- Look: translucent veined membrane (reuse bell material), ribbed hoops every couple of metres, soft glow beads
  along the floor edges, little tendrils hanging underneath, gorgeous from outside AND inside (you see sky,
  clouds and both jellies through the walls).
- Sway: vertex-shader breathing/sway, visible from outside, very subtle on the walkway (a few cm) so walking is steady.
- Entrances: iris/sphincter doors that open as you approach.
- Make the tunnel a reusable `buildTunnel(fromDoor, toDoor, opts)` so the other four jellies plug in easily.

## Part C: keep it fast
- Only the jelly you're in builds its full town; the other shows a stand-in (bell + merged far town).
  Swap when you pass the tunnel midpoint; build the incoming town over several frames to avoid hitches.
- Update PERF-NOTES.md with a round 6 table.

## Finish
- A way to jump between jellies quickly (e.g. keys 1/2 or a small menu) in addition to walking.
- Screenshots in shots/round6/: both jellies from outside with the tunnel, inside the tunnel, the Assembly hall
  interior, the plaza, each small building's interior. Update README + ROADMAP. Commit. Plain summary for Steve.
