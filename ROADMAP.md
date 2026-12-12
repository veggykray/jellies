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
| 4 | **The Playground Bell** | soft play structures: bouncy membrane trampolines, slide tubes, swing pods, a climbing ribcage | candy pink / mint bell | translucent tube slides (reuse tentacle shader), springy pads with a wobble shader, swinging pods (shader sway, no physics) |
| 5 | **The Drift Bazaar** (idea) | a market of stalls under canopy plates, hanging goods, a central food court | saffron / bronze bell | stall kit (counter + canopy + hanging goods, from the trading hall pieces), awnings, crowds of crates |
| 6 | **The Hatchery Garden** (idea) | glowing gardens, egg-pod nurseries, little skyray hatchlings | jade / lime bell | glow-plant beds (instanced), egg pods with soft inner light, little flying creatures |
| 7 | **The Lantern Library** (idea) | shelves spiralling up a tall hollow tower, reading pods, scroll lifts | warm amber bell | tall-tower interior with several floors, shelf walls (instanced books/scrolls), lift baskets |
| 8 | **The Steam Baths** (idea) | warm pools in shell basins, steam, changing pods | cool aqua bell | water material (reuse `water` from the kit), soft particle steam, tiled pool shells |

Order suggestion: Assembly (done), Temple (done), **Playground next (jelly 4)**, then Bazaar, Hatchery, Library, Baths.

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

## Before adding jelly 4 (from round 7)

Jelly 4 should be **the Playground Bell** (candy pink / mint): bouncy membrane trampolines, slide tubes
(reuse the tunnel's sway shader), swing pods and a climbing ribcage.

- **Where**: the TUNNELS doors already used per bell are limited to two holes each (`uHoles` in
  `membraneMaterial`). Jelly 1 and jelly 3 each have one free; jelly 2 is full. Hang jelly 4 off jelly 3
  (or jelly 1) about 420 m out, in a new direction, so the flock keeps bending rather than lining up.
- **Budget room**: with three jellies the busiest views are ~200 calls / ~1.45 M triangles (Medium). Each new
  stand-in is ~10 k triangles / 5 calls and each tunnel ~39 k / 5 calls, so jelly 4 fits, but the
  hero-house "front" view (201 calls, 1.45 M) is close to the top. If it creeps over, trim the hero
  jelly's far-level plates first or hide stand-ins that are behind the camera's view of the bell.
- **First visit**: there's still one ~0.2 s frame about 10 m after stepping off a tunnel into a jellyfish
  you haven't visited (first-time shader set-up for its buildings). Pre-compiling the new town's
  materials while you're in the tunnel (`renderer.compileAsync`) would remove it.
- A new jelly needs: an entry in `JELLIES` in `src/jellies.js` (theme, seed, position, buildings, spawn), a
  `TUNNELS` entry joining it to a neighbour (with its own `sag` / `bend` / sway), room recipes for any new
  building functions (recipes can be generators: `yield` between pieces so they build in slices), a theme in
  `roomDressing.js`, views in `main.js`, and a key/button (added automatically from the list).

## Smaller next steps for the Chitin Quarter

- More life on the floor: little skyrays perching on the rookery, moving lamp glows, a few residents (simple animated figures) later.
- Name signs or glowing glyphs above each door.
- (Done in round 7: rooms build in slices, the halls' far level is under 15 k, the stand-ins are ~10–13 k.)
