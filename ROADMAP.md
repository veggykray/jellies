# Roadmap: a flock of themed jellyfish

Round 4 turned one jellyfish and its town into a single reusable unit:

```js
buildJelly({ id, seed, position, theme, buildings, ramp, ring, hero })   // src/jelly.js
```

The scene is a list of these (`src/jellies.js`). Since round 7 the list has three entries (the Chitin
Quarter, the Assembly Bell and the Temple of the Tide), joined by two long tunnels. Everything below adds
more entries to that list, plus the tunnels that join them.

## The jellies

Each jelly has its own theme (bell, body and tentacle colours), its own seed (so its buildings and
props come out different), and its own set of buildings built from the shared kit
(`src/buildings/carapace.js` for shells, `src/buildings/interiorKit.js` for rooms).

| # | Jelly | What's in it | Colours | New pieces it needs |
|---|---|---|---|---|
| 1 | **The Chitin Quarter** (done) | homes, towers, workshop, kitchen, trading hall | pink-gold bell, amber body | (built) |
| 2 | **The Assembly Bell** (done, round 6) | one huge domed meeting hall in tiered shell seating round a central glowing pool, plus a speaker's spire and two antechambers | deep teal bell, pearl ribs | big-span hall shell (ribbed vault), tiered seating ring, a "voice" lens over the pool |
| 3 | **The Temple of the Tide** (done, round 7) | a tall spiral temple, shrine pods round a reflecting basin, a processional path winding up the bell wall | violet-indigo bell, silver veins | spiral ramp kit (reuse the tower stair maths at large scale), altar, hanging censers, wall frescos as glowing vein patterns |
| 4 | **The Playground Bell** (done, round 8) | the Great Play Frame (a walk-up climbing ribcage with nets, rungs, landings and a look-out), slide tubes, swing pods, a shell carousel, bouncy pads, seven play buildings | coral-orange bell, mint veins | (built: `src/playground.js`, six new building shapes) |
| 5 | **The Drift Bazaar** (done, round 9) | the Grand Awning (a shell-plate canopy on eight legs) over a food court, three curved lanes of open stalls (six kinds), swaying lantern strings, seven market buildings | saffron-gold bell, bronze ribs | (built: `src/bazaar.js`, four new building shapes) |
| 6 | **The Hatchery Garden** (done, round 10) | the Growing Court (grow-beds, frond trees, spore pods), skyray hatchlings circling and perched, seven garden buildings | jade-lime bell, deep-green ribs | (built: `src/garden.js`, four new building shapes) |

All six are done (rounds 6–10) and the ring is closed.

### Later ideas (not scheduled)
A new jellyfish needs a bell with a free door, and every bell now has two. A seventh would mean either
allowing three holes in `membraneMaterial` (`uHoles`) or hanging it off a tunnel branch.

| # | Jelly | What's in it | Colours | New pieces it needs |
|---|---|---|---|---|
| 7 | **The Lantern Library** (later) | shelves spiralling up a tall hollow tower, reading pods, scroll lifts | warm amber bell | tall-tower interior with several floors, shelf walls (instanced books/scrolls), lift baskets |
| 8 | **The Steam Baths** (later) | warm pools in shell basins, steam, changing pods | cool aqua bell | water material (reuse `water` from the kit), soft particle steam, tiled pool shells |

## Walkable tunnels between jellies (done, round 6; long see-through tunnels in round 7: `src/tunnel.js`)

The jellies hang near each other and are joined by **organic tunnels**: translucent, veined, softly
glowing tubes that sag and sway a little, like the connecting tissue between two jellyfish.

- **Shape**: a Catmull-Rom curve from a doorway in one bell to a doorway in the next, with a sag and a
  sideways bend (`sag`, `bend` in the `TUNNELS` entry). Since round 7 the jellies are ~420 m apart, so each
  tunnel is ~330 m of tube (a minute's run). The floor is the same see-through membrane as the walls, its
  bottom flattened into a walkable strip.
- **Look**: the bell membrane material (veins, fresnel rim, iridescent highlights) on a tube with ribbed
  hoops every couple of metres, glow beads along the floor edges, and little tendrils hanging off underneath.
- **Sway**: done in the vertex shader (like the tentacles). Since round 7 the whole tube, floor included,
  sways clearly but gently (up to ~1.5 m in the middle, nothing at the doors). The same formula runs on the
  CPU (`swayAt` / `rideAt`), so the walking camera rides the floor exactly.
- **Entrances**: an iris-like sphincter door in the bell wall that opens as you approach (same door logic
  as the district doors).

## Keeping it fast with many jellies

The rule that worked for round 4 scales up: **only what you're near is detailed.**

| What | How |
|---|---|
| **One town at full detail** | The jelly you're in builds its district at near/far LOD as today. Other jellies show a **stand-in**: bell + a merged far-LOD town (one mesh per material), like the backdrop jellies. |
| **One interior at a time** | Already done: `InteriorManager` shows only the nearest interior within ~20 m, built on approach and cached. The same manager can cover every jelly. |
| **Streaming** | A jelly's full town is built when you enter its tunnel (spread over several frames), and its stand-in is swapped in when you leave. Interiors stay lazy. Memory stays bounded by dropping cached interiors more than one jelly away. |
| **Far jellies as LOD stand-ins** | The existing backdrop jellies (bell, lighter tentacles, mini city) become the far level for real jellies, with the same theme colours. |
| **Shader sway, not CPU** | Tentacles, tunnels, swings and hanging things all move in vertex shaders; nothing rebuilds geometry per frame. |
| **Batched buildings** | All buildings of a town go into one `BatchedMesh` per material (8 draw calls for the whole district today). Keep `perObjectFrustumCulled` and `sortObjects` off so batches don't re-upload every frame. |
| **Fixed lights** | Still no new real lights: the two interior lights move to whichever interior is showing. |
| **Shadows** | Shadow map is drawn once and redrawn only when something big moves; its area follows the jelly you're in. |

### Rough budgets (Medium, any view)

| | Draw calls | Triangles |
|---|---|---|
| The jelly you're in (bell + platform + hero + town + streets) | ≤ 170 | ≤ 1.1 M |
| Each other jelly (stand-in) | ≤ 8 | ≤ 60 k |
| A tunnel (near) | ≤ 6 | ≤ 40 k |
| The interior you're in | ≤ 60 | ≤ 250 k |
| **Whole scene** | **< 250** | **< 1.5 M** |

So with 6 jellies: about 170 + 5 × 8 + 2 tunnels × 6 ≈ 222 calls, and about 1.1 M + 0.3 M + 0.08 M ≈ 1.5 M
triangles, the very top of the budget, so stand-ins should aim lower than 60 k where possible.

## The ring (closed in round 10, replaced by the hub in round 12)

The jellies made a ring: 1 - 2 - 3 - 5 - 6 - 4 - 1, every bell with exactly two doors.

| Tunnel | Joins | Status |
|---|---|---|
| 1 | jelly 1 <-> jelly 2 | done (round 6) |
| 2 | jelly 2 <-> jelly 3 | done (round 7) |
| 3 | jelly 1 <-> jelly 4 | done (round 8; jelly 1 is now full) |
| 4 | jelly 3 <-> jelly 5 | done (round 9; jelly 3 is now full) |
| 5 | jelly 4 <-> jelly 6 | done (round 10) |
| 6 | jelly 5 <-> jelly 6 | done (round 10) |

- Every bell has exactly two doors and the six tunnels make one ring, so there are always two ways round.
  The nearest-jelly logic keeps exactly one town at full detail: the one whose bell you're in or, in a tunnel,
  the nearer end.
- Learned in round 10: Three's vertex colours are linear, so a "mid green" of 0.3 comes out pastel. Plant colours need
  values about a third of what looks right on paper. A Lathe profile must run from the rim up to the crown, or
  its faces point inward.
- **Budget room** (Medium): the busiest views are the Tea & Food Hall seen from its door (about 220 calls / 1.3 M),
  the hero-house front and the Great Play Frame (about 1.45 M). From another jellyfish, jelly 1's platform now keeps only
  its deck, and the backdrop jellies drop their stalk rings and rim beads (round 9). A new stand-in is ~11 k triangles /
  5 calls and a tunnel ~40 k / 5 calls. If a view creeps over 1.5 M, trim far plates or hide stand-ins behind
  the camera.
- **New jellies need**: an entry in `JELLIES` (theme, seed, position, buildings, spawn; use `shape` for a new
  silhouette, added to `TYPES` in `districtBuilding.js`), a `TUNNELS` entry, recipes (generators that `yield`
  are fine), a theme in `roomDressing.js`, views in `main.js`, spots in `tools/perf.mjs`,
  `tools/shadowcheck.mjs` and `tools/navcheck.mjs`, and a run of `tools/networkcheck.mjs`.
- Big outdoor centrepieces (like the play frame) go in their own module built with the town (the `CENTREPIECES` registry in
  `jelly.js`: `play` for the Playground, `market` for the Bazaar): merged per shared material, all motion in one vertex-shader material, nothing
  moving casts shadows, nav surfaces returned for `registerNav`.

## The hub (done, round 12)

The Assembly Bell hangs in the middle; the other five sit on a ring of radius 335 m round it, 72 degrees apart, in
the order 1 - 4 - 6 - 5 - 3. Ten tunnels: five spokes (2 to each of 1, 3, 4, 5, 6) and the outer ring (1-4, 4-6,
6-5, 5-3, 3-1). Every pair of jellies is one or two tunnels apart.

| Tunnel | Joins | Status |
|---|---|---|
| 1, 2 | spokes 1-2, 2-3 | moved in round 12 (were round 6 / round 7) |
| 3, 4, 5, 6 | outer 1-4, 3-5, 4-6, 5-6 | shortened in round 12 (same doors as before, except tunnel 4's ends) |
| 7 | outer 3-1 | new, round 12 |
| 8, 9, 10 | spokes 2-4, 2-5, 2-6 | new, round 12 |

- A bell can hold `MAX_HOLES` = 5 doorways (`src/jellyfish.js`). The hub uses all five; every outer jelly uses three,
  so each outer jelly has room for two more (a sixth jelly beyond the ring, a bridge to a backdrop jelly).
- Tunnels are 80% of their old cross-section (`TS` in `src/tunnel.js`); the walkable strip is 0.95 m either side.
- Choosing door angles: `tools/doorcheck.mjs` reports how far every door's path and jetty pass from the buildings
  (want at least 2.6 m), and the spacing between tunnels and bells.
- **Budget room** (Medium): tunnels now have three versions (near / far / distant beyond 300 m) and are skipped
  entirely when none of their 24 m segments is in view. See PERF-NOTES.md, round 12.
- **Adding a jelly now:** put it on the ring or just outside it, give it a `TUNNELS` entry to the nearest bell with a
  free hole, and run doorcheck, networkcheck and navcheck.

## Drifting clouds (done, round 13: `src/clouds.js`)

- One prevailing wind carries three layers: the cloud sea (deck and puffs together, 5 m/s), mid-level mist wisps
  among the jellies (9 m/s, one instanced draw call) and a high cirrus layer at 700 m (15 m/s, one draw call). The
  parallax makes the city read as floating along.
- The wind runs on its own clock in `src/motion.js`: Reduce motion eases it to 12 %, `?still` stops it.
- The still cirrus baked into the sky now only shows low on the horizon.
- Possible later:
  - The jellies could slowly turn or lean into the wind (would need the walking world to follow).
  - Now and then a thicker bank of mist rolling between two jellies, or through a tunnel.
  - Cloud shadows on the cloud sea (cheap in the deck shader: darken where the high layer is thick).
  - Skyrays or birds riding the wind with the wisps.

## Organic movement (done, round 11: `src/motion.js`)

- Every bell breathes, with its own rhythm (6–9.5 s), in the bell and canal shaders. The walls draw in, the crown
  lifts, the floor and the doorways stay still, and the tentacles follow a beat late.
- Every whole jelly bobs on its root group (two slow sines, 0.5–0.9 m). Walking, rooms, lights, doors and spawns all
  read the jelly's position live, so they follow for free.
- The tunnels' ends follow their jellies' bobs: the shader and the walking floor use the same blend.
- The sun's shadow camera rides the active jelly, so the map stays valid without redraws.
- Reduce motion: key M or the button.
- Not done, possible later:
  - A very slight tilt (well under half a degree). It would need the walking world to tilt too, so the jelly is kept
    level for now.
  - A slow drift sideways. (Round 13 gives the feeling of drifting with the clouds instead.)
  - Fish or skyrays reacting to the pulse.

## Residents (done, round 14: `src/residents/`)

- 16 humanoid models in six castes (one per jelly) and two pests, slimmed to three detail levels each and drawn in a
  single batched draw, with their clips baked into a texture (the skinning runs on the GPU).
- They walk a grid made from the player's own walking rules, take tunnel trips (mostly via the hub), open the irises,
  give way to you, and keep out of doorways. Pests scuttle on floors and outside walls.
- Possible later:
  - Going in and out of buildings (needs the interiors' walking rules in the grid, and one interior at a time).
  - Small gatherings: a group chatting at the bazaar stalls, a crowd at the temple altar, young ones on the play frame.
  - Carrying things (porters with crates, gardeners with baskets): one extra small mesh per kind.
  - Turning heads to look at you as you pass.
  - Sounds: footsteps and murmur near crowds.

## Smaller next steps for the Chitin Quarter

- More life on the floor: little skyrays perching on the rookery, moving lamp glows. (Residents: done in round 14.)
- Name signs or glowing glyphs above each door.
- (Done in round 7: rooms build in slices, the halls' far level is under 15 k, the stand-ins are ~10–13 k.)
