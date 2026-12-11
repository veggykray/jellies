# Chitin House · Jellyfish District

One detailed chitin (beetle-shell) house and a walkable town of twelve more, inside the bell of a giant flying jellyfish, above a sea of clouds at golden hour. It's the first piece of the alien-world exhibit. Everything is built in code: no 3D model files and no image textures. The three reference images are in `reference/`.

## Run it

```
npm install
npm run dev
```

Then open **http://127.0.0.1:5210/** in Chrome or Edge.

`npm run build` makes a static copy in `dist/`.

## Controls

| | |
|---|---|
| **Orbit view** (default) | drag to orbit · scroll to zoom · right-drag to pan |
| **Views** panel | Front, Roof, Doorway, Interior, Bridge, Jellyfish, Town, Streets, Ramp, Above, Wide, Below, Both jellies, Tunnel, In the tunnel, Plaza, Assembly hall, Assembly Bell |
| **Walk in** button, or **F** / **Tab** | switch to first-person walking |
| **Jellyfish** panel, or keys **1** / **2** | jump to the Chitin Quarter (1) or the Assembly Bell (2) |
| Walking | W A S D to move · Shift to run · click to look with the mouse (Esc frees the mouse) or drag to look · arrow keys also work |

When walking, the front door swings open as you approach it. You can go up the steps, into the house, and through the arch into the sleeping pod. You can also cross the bridge to the round platform. Walls, furniture and the shell balustrades stop you, so you can't walk off the edge.

**Down to the town:** there's a gap in the balustrade on the left of the platform (looking from the house's front). A ramp with coral railings spirals from there down to the jellyfish floor. Down there a ring street runs round under the platform, with winding paved paths, glowing kerbs and lamps leading to each of the twelve buildings. Walk up the steps and the door swings open; every building has a furnished interior, and the towers have a spiral stair up to an upper floor. (A walkability check, `node tools/navcheck.mjs`, confirms that every door and every tower's upper floor can be reached on foot from the platform.)

## The Assembly Bell and the tunnel (round 6)

A second jellyfish, **the Assembly Bell**, floats about 140 m away with a deep teal bell. A walkable
**tunnel** joins the two: from the town floor of the Chitin Quarter, follow the jetty to the doorway in the
bell wall, and an iris door opens as you approach. Inside the translucent, veined tube a paved walkway with
glowing beads along its edges sags gently across the gap, swaying very slightly, with tendrils hanging
underneath. A second iris door lets you into the Assembly Bell.

The Assembly Bell's plaza is ringed with tendril lamps and planters. In the middle stands the **Assembly
Hall**, a huge ribbed dome. Inside, four tiers of shell seating ring a central glowing pool with a "voice"
lens over it. There's a speaker's dais, banners and drapes, and a gallery round the back. Around the plaza:

| Building | Type | Inside |
|---|---|---|
| Speaker's Spire | tower | robing room and a stair up to a speaking balcony with a gong |
| Cloakroom | dome | cloak racks, hooks, benches, a mirror |
| Greeting Pod | dome | a welcome counter, a ring of seats for waiting, refreshments |
| Scribes' Room | hall | rows of writing desks and walls of scroll shelves |
| Archive Tower | tower | a reading table below; shelves of records round the top floor |
| Council House | dome | a round council table for the elders and a staff of office |
| Refectory | hall | a kitchen and long tables for the assembly |

Only the jellyfish you're in has its full town; the other one shows a lightweight stand-in. The Assembly
Bell's town is built the first time you go there (a small "Building…" note shows for a moment).

## The town (12 buildings)

| Building | Type | What it is | Inside |
|---|---|---|---|
| Cloudwatch Lookout | tower | lookout | a table and gear racks below; benches under the windows and a spyglass up top |
| The Brood House | dome | big family home | three pod beds, a family table with shell seats, shelves, a rug |
| Shellwright's Workshop | hall | workshop | workbenches, tool racks, hanging parts, a half-built pod-boat on trestles |
| Stargazer's Spire | tower | stargazer | star charts, then up the spiral stair to the great lens |
| Elder's Rest | dome | elder's home | a grand pod bed, a shell chair, shelves of curios, a glowing basin, plants |
| Hearth Hall | hall | kitchen | the hearth with its hanging pot, a long table, hanging food, pot shelves |
| Lamp-Keeper's Tower | tower | lamp-keeper | a bench of lamp parts and baskets of glow pods below; the great caged lamp up top |
| Nursery Pod | dome | nursery | rocking cradles with turning mobiles, soft poufs, a rug |
| Hermit's Shell | dome | single dweller | one bed, a writing table, a quiet chair, shelves of keepsakes |
| Skyray Rookery | tower | rookery (skyray keeper) | perch trees with nests and eggs, sacks of feed |
| Weaver's Home | dome | weaver's home | a loom, cloth hanging from the rafters, yarn baskets |
| Trading Hall | hall | shop / trading hall | a curved counter, shelves of goods, baskets out front |

Only one interior is drawn at a time: the nearest one (within about 20 m). Each is built the first time you come close and then kept.

Press **P** at any time for the stats overlay: fps, frame time, draw calls, triangles, textures, shader programs, real lights, render size and which GPU the browser is using.

## Quality

The **Quality** panel (Low / Medium / High) changes these settings, and it is remembered between visits:

- render resolution: Low and Medium draw at 1× (the browser scales it up to the screen), High at 1.5×
- shadow sharpness (2048 / 2048 / 4096 shadow map, covering the whole town)
- post-processing: Low = none; Medium = bloom, edge smoothing (SMAA) and filmic colour; High = also ambient-occlusion shading (at half resolution)
- how many tentacles and cloud puffs are drawn

Medium is the default. If the frame rate stays below 50 fps, the render resolution drops a little automatically (down to 60%) and recovers when it can; the stats overlay shows "auto NN%" while that's happening.

On a laptop with two GPUs, make sure the browser uses the NVIDIA one (Windows Settings › Display › Graphics). The scene shows a tip if it finds itself running on Intel graphics.

You can force a level from the address bar, for example `http://127.0.0.1:5210/?q=low`. Add `&fixedres` to switch off the automatic resolution and `&stats` to open with the overlay showing.

See **PERF-NOTES.md** for the before/after measurements, what was changed, and the rules and per-building budget for adding more buildings.

## Files

```
index.html                 page + on-screen UI
src/main.js                wires everything together, render loop
src/renderer.js            renderer + post-processing (adapted from Hebbleford)
src/sky.js                 golden-hour sky dome + reflection environment
src/clouds.js              cloud sea (shaded deck + billboard puffs)
src/jellyfish.js           bell (net-veined pearly membrane, scalloped rim), body, stalk, tentacles, oral arms;
                           distant jellyfish with mini cities; glowing tendrils for platform edges
src/platform.js            paved island, ribbed bridge, round platform + shelter, clutter, walking areas
src/props.js               alien street props: sealed seed pods, tendril lamps, coral-rib balustrades, shell pots
src/jellies.js             the list of jellyfish (the Chitin Quarter and the Assembly Bell), their buildings, and the tunnels
src/jelly.js               buildJelly(): one jellyfish + platform + hero house + town + streets + interiors + walking rules;
                           builds its full town only when it's the active jelly, otherwise shows a stand-in
src/tunnel.js              buildTunnel(fromDoor, toDoor): the walkable swaying tube, jetties, iris doors, walking rules
src/district.js            the town: every building batched per material, near/far detail, opening doors
src/streets.js             the ramp down from the platform, the ring street, paths to every door, lamps and kerbs
src/interiors.js           shows only the nearest interior, builds interiors on approach, lends them the two lights
src/nav.js                 walking rules on several levels (platform, ramp, floor, plinths, stairs, upper floors)
src/buildings/carapace.js  reusable shell-building kit (shell surface, openings, overlapping plates, frames)
src/buildings/chitinHouse.js     the hero house exterior (plates, porch arch, door, windows, side pod, plinth, steps)
src/buildings/chitinInterior.js  inside: plated, vein-lit walls with ribs and glowing niches, glowing plate ceiling,
                                 rafters, furniture, lamps, basin
src/buildings/softFurnishings.js velvet fabrics, tufted cushions, pillows, and the hooded chitin bed
src/buildings/districtBuilding.js  a town building (dome / tower / hall): shell, plates, doorway, door, windows,
                                 plinth and steps, tower stairs, near and far levels, walking rules
src/buildings/interiorKit.js     the interior kit: the shell room, tower levels and ~35 seeded furniture pieces
src/buildings/districtInteriors.js  a room recipe for each building function (family, workshop, kitchen, …)
src/buildings/roomDressing.js    the lived-in layer: clutter, wall decor and hanging things for each function,
                                 placed in whatever space the recipe left free (keeps doors, lanes and stairs clear)
src/materials/chitin.js    iridescent plate / body / rib materials
src/materials/textures.js  procedural textures (plates, root veins, paving, membrane, bell net, inner wall plates,
                           fabric, planks, rug)
src/materials/library.js   shared material instances (Physical only for hero surfaces; Standard + fakeFilm elsewhere)
                           and the shared glow levels (GLOW: shell / subtle / lamp / fire, HALO for glow halos)
src/optimize.js            performance kit: bakeStatic (merge static meshes per material), GlowSprites (fake lamp
                           glows), caster/dynamic tags and the shadow policy
src/controls.js            orbit + first-person controls, preset views
src/quality.js             Low / Medium / High settings + automatic resolution safety net
tools/shot.mjs             headless Edge screenshot tool (node tools/shot.mjs shots front roof wide)
tools/perf.mjs             frame-time benchmark of every view at every quality level (node tools/perf.mjs)
tools/profile.mjs          what each part of the scene costs (node tools/profile.mjs high front)
tools/round4.mjs           screenshots inside every town building (node tools/round4.mjs shots/round4)
tools/round5.mjs           every interior from two angles (both floors of towers), the glow hot spots up close,
                           and the outdoor views (node tools/round5.mjs shots/round5/after; Q=medium for Medium)
tools/shadowcheck.mjs      walks up to a doorway in steps, AO on and off, to catch stale or swimming shadows
tools/navcheck.mjs         walkability check: can you reach every door and upper floor on foot, in both jellies (through the tunnel)?
tools/round6.mjs           round 6 screenshots: both jellies, the tunnel, the plaza, the Assembly Hall and every jelly-2 room
tools/tunnelwalk.mjs       walks through the tunnel with the keyboard, logging position, active jelly, doors and frame times
ROADMAP.md                 the plan for more themed jellyfish, tunnels between them, and keeping it fast
```

## Adding more building types

New buildings (workshops, halls, towers, bridges) should go in `src/buildings/`. They can reuse `carapace.js`: give `makeCarapace()` a different profile, then use `carapacePlates()` / `buildPlates()` for the roof and `buildShell()` with openings for the walls. `src/buildings/districtBuilding.js` does this for three types (dome, tower and hall).

To add a building to the town, add an entry to the `buildings` list in `src/jellies.js` (type, function, angle, distance, size, seed). A new function needs a room recipe in `src/buildings/districtInteriors.js`, built from the pieces in `interiorKit.js`.

Follow the performance rules in PERF-NOTES.md: shared materials, `bakeStatic()` at the end of the builder, a far (LOD) version, interiors only when near, no new real lights (glow halos instead), and only big shapes cast shadows.

Glowing things take their brightness from `GLOW` in `src/materials/library.js` (`shell`, `subtle`, `lamp`, `fire`) and never a number of their own, so a new building can't end up brighter than the rest. To furnish a new building function, add a theme to `THEMES` in `src/buildings/roomDressing.js`.
