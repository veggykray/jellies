# Chitin House · Jellyfish District

One detailed chitin (beetle-shell) house, inside the bell of a giant flying jellyfish, above a sea of clouds at golden hour. It's the first piece of the alien-world exhibit. Everything is built in code: no 3D model files and no image textures. The three reference images are in `reference/`.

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
| **Views** panel | Front, Roof, Doorway, Interior, Bridge, Jellyfish, Wide, Below |
| **Walk in** button, or **F** / **Tab** | switch to first-person walking |
| Walking | W A S D to move · Shift to run · click to look with the mouse (Esc frees the mouse) or drag to look · arrow keys also work |

When walking, the front door swings open as you approach it. You can go up the steps, into the house, and through the arch into the sleeping pod. You can also cross the bridge to the round platform. Walls, furniture and the shell balustrades stop you, so you can't walk off the edge.

## Quality

The **Quality** panel (Low / Medium / High) changes these settings, and it is remembered between visits:

- screen resolution (pixel ratio)
- shadow sharpness
- post-processing: Low = none; Medium = bloom, sharpening of edges (SMAA) and filmic colour; High = also ambient-occlusion shading
- how many tentacles and cloud puffs are drawn

Medium is the default. On this laptop, both Medium and High run at a steady 60 fps.

You can force a level from the address bar, for example `http://127.0.0.1:5210/?q=low`.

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
src/district.js            lower-detail background houses and towers on the jellyfish floor
src/buildings/carapace.js  reusable shell-building kit (shell surface, openings, overlapping plates, frames)
src/buildings/chitinHouse.js     the hero house exterior (plates, porch arch, door, windows, side pod, plinth, steps)
src/buildings/chitinInterior.js  inside: plated, vein-lit walls with ribs and glowing niches, glowing plate ceiling,
                                 rafters, furniture, lamps, basin
src/buildings/softFurnishings.js velvet fabrics, tufted cushions, pillows, and the hooded chitin bed
src/materials/chitin.js    iridescent plate / body / rib materials
src/materials/textures.js  procedural textures (plates, root veins, paving, membrane, bell net, inner wall plates,
                           fabric, planks, rug)
src/materials/library.js   shared material instances
src/controls.js            orbit + first-person controls, preset views
src/quality.js             Low / Medium / High settings
tools/shot.mjs             headless Edge screenshot tool (node tools/shot.mjs shots front roof wide)
```

## Adding more building types

New buildings (workshops, halls, towers, bridges) should go in `src/buildings/`. They can reuse `carapace.js`: give `makeCarapace()` a different profile, then use `carapacePlates()` / `buildPlates()` for the roof and `buildShell()` with openings for the walls. `src/district.js` already does this for three simple types (dome, tower and hall).
