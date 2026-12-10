# Jellyfish Chitin House: build brief for Claude Code

Hi Claude. Steve is a creative entrepreneur and a non-coder who directs AI to build things. Please talk to him in plain English, explain choices briefly, and check with him before doing anything outside this folder.

## What we're making

Steve's 30-day main focus is an **exhibition website** of separate 3D pieces: Hebbleford (done), a Hebden Bridge model town, **an alien world**, and one very detailed historic building. This folder is the start of the alien world exhibit.

The concept Steve chose: **a district of chitin (beetle-shell) houses built inside a giant flying jellyfish**, floating above a sea of clouds at golden hour.

**This build = ONE house.** Steve's words:
> "chitin houses, inside flying jellyfish. Lets use this image and a couple of the floating jellyfish and have claude make the first most detailed building it can of a basic chitin house like this with the multicoloured shimmering roofs complete with interior"

So: one basic chitin house, as detailed as you can make it, with its multicoloured shimmering segmented roof, with a full interior, sitting inside a flying jellyfish. This house will become the "basic house" template, and more building types (workshops, halls, towers, bridges) will be added later, so keep everything modular.

## Reference images (look at all three first)

Open these with the Read tool and study them before building:

- **reference/chitin-district.png**: THE main style reference. It shows a street of houses inside a huge translucent, veined jellyfish membrane. Each house is a curved, organic carapace dome built from big overlapping **shell plates**. The roof plates shimmer with many colours (teal, emerald, bronze, gold, violet, magenta, oil-slick rainbow) and have fine ridges, crackle texture and tiny specks. Edges have thick rounded ribs and spines. Doorways are big arched shell openings with stone/shell steps leading up. Windows are round or arched and glow warm amber from inside. There are small shell-like porches and side pods, crates and clutter, a stone-paved street, and a curved bridge with railings over to a platform building on the right.
- **reference/jellyfish-city.png**: several giant translucent jellyfish floating above clouds, in pastel pink/gold/blue golden-hour light. Each has a glass-like bell with cities inside, a long tapering stalk underneath and many fine trailing tentacles, with bridges between them.
- **reference/jellyfish-islands.png**: softer, dreamier floating jellyfish islands with turquoise, pink and violet glowing bells, trailing tentacles and waterfalls, above fluffy clouds and the sea at sunset, with a few flying creatures.

Steve wants it to look **like a real in-game 3D scene** (a polished game screenshot), not a painterly illustration. He also wants it **otherworldly**, clearly alien, not Earth-like stone cottages.

## Technical setup

- Create a **new standalone project in this folder**: Vite 6 + Three.js **0.180.0** (match Hebbleford), ES modules.
- Use a dev port that doesn't clash with Hebbleford (5191/5192/5196), e.g. **5210**: "dev": "vite --host 127.0.0.1 --port 5210".
- npm run dev to view it, npm run build to build it.
- **No external 3D models needed.** Build everything procedurally in code (geometry from code, procedural textures/shaders).

## Reusable code from Hebbleford (READ ONLY, copy what you need)

Hebbleford (TED's Three.js world) is at **C:\Dev\lionted-halifax-three**. It is the quality benchmark and code base.

**Do NOT modify, move or delete anything in C:\Dev\lionted-halifax-three.** Only read it, and **copy** (not import/link) any helper code you want into this project, trimming out anything it doesn't need.

Useful files (all confirmed to exist):

| What | Path |
|---|---|
| Renderer setup, post-processing (composer, N8AO ambient occlusion, bloom, ACES tone mapping, SMAA), env map (PMREM from EXR) | C:\Dev\lionted-halifax-three\src\main.js |
| Procedural materials, noise GLSL, PBR helpers | C:\Dev\lionted-halifax-three\src\materials.js |
| Sky dome and sky shaders | C:\Dev\lionted-halifax-three\src\sky.js |
| Atmosphere, cloud deck, lighting | C:\Dev\lionted-halifax-three\src\skylight.js |
| Day/dusk/night/dawn looks, weather, shadows | C:\Dev\lionted-halifax-three\src\looks.js |
| Adaptive quality | C:\Dev\lionted-halifax-three\src\quality.js |
| CameraRig (orbit/drag/pinch camera) | C:\Dev\lionted-halifax-three\src\actors.js (class CameraRig, around line 303) |
| Interior cutaways / seeing inside buildings | C:\Dev\lionted-halifax-three\src\interiors.js |
| House builders | C:\Dev\lionted-halifax-three\src\houses.js, src\dwellings.js |
| Facades, windows, doors | C:\Dev\lionted-halifax-three\src\facades.js, src\doorways.js, src\doors.js |
| Roof detail | C:\Dev\lionted-halifax-three\src\roofscape.js |
| Furniture | C:\Dev\lionted-halifax-three\src\furniture.js |
| Clean viewer-style template (good starting point for an exhibit viewer) | C:\Dev\lionted-halifax-three\src\modern\main.js (modern.html) |
| Headless screenshot tool (playwright-core + Edge) | C:\Dev\lionted-halifax-three\tools\shot.mjs |

**Leave out** Hebbleford's combat, dialogue, NPC, audio/voice, mini-games and game logic. Don't copy the dev plugins in its vite.config.js (notes/dialogue plugins) and don't copy .bak, .tar or .xfer files.

## What to build

### 1. The chitin house (the star of the show), src/buildings/chitinHouse.js
Match reference/chitin-district.png closely, and push the detail as far as you reasonably can:
- **Curved, organic carapace-plated body**: a domed beetle-shell form, slightly asymmetric, built from layered plates with visible seams and overlaps, not straight walls.
- **Overlapping segmented roof plates**, like scales/elytra, each plate a curved shell segment, layered in rows from the crown down, with a slight lift at the edges so they cast little shadows on the plate below.
- **Iridescent thin-film shimmer** on the roof: use MeshPhysicalMaterial with iridescence, iridescenceIOR, iridescenceThicknessRange, clearcoat, clearcoatRoughness and sheen, so the colour shifts with viewing angle (teal, emerald, bronze, gold, violet, magenta). Add fine surface detail: ridges radiating along the plates, crackle/vein texture, tiny speckles, slight roughness variation. A small custom shader tweak (onBeforeCompile) is fine if it helps the multi-colour oil-slick look.
- **Ribbed / ridged edges**, spines or little horn tips where plates meet and at the crown.
- **Arched doorway**: a big rounded shell arch, with a step or two leading up, and a door (open, or that opens) so you can walk in.
- **Rounded windows**, glowing warm amber from the inside.
- **Small porch / side pod / steps**, like the shell pods in the reference.
- Ground-level detail around the house: shell-paved or stone platform, a few crates/clutter, small alien plants/growths.

### 2. The interior (full walk-in), src/buildings/chitinInterior.js
- The inside of the house is a real space you can walk into: floor, curved shell walls/ceiling showing the plate structure from inside, rooms or alcoves.
- Alien but homely **furniture-like fittings**: shell-shaped seating, tables, shelves, glowing pods/lamps, carved details.
- **Warm bioluminescent lighting** inside, and **light filtering through the translucent shell** (subtle coloured glow/transmission on the shell walls).
- Doorway aligned so the first-person camera can walk straight in from outside.

### 3. The jellyfish and sky, src/jellyfish.js, src/sky.js, src/clouds.js
- Place the house on a **platform inside a giant translucent jellyfish bell**, like the street in chitin-district.png (platform of stone/shell paving with a curved edge, maybe the curved bridge with railings going off to one side).
- The bell: huge, translucent, softly glowing, veined/ribbed membrane arching over and around the scene, with iridescent pink/gold/blue highlights. Use transparency carefully (transmission or opacity + fresnel) so it looks glassy and doesn't hide the house.
- A tapering stalk/underside below the platform and **long trailing tentacles** hanging down, gently swaying.
- **A sea of clouds below** and a **golden-hour sky** (warm sun low, soft haze).
- **Two or three more jellyfish drifting in the distance**, smaller with distance haze, based on jellyfish-city.png and jellyfish-islands.png. Slow gentle floating animation.

### 4. Camera and controls, src/controls.js
- **Orbit / preview mode** (default): drag to orbit, scroll to zoom, right-drag to pan. Maybe preset views (front of house, roof close-up, wide shot with jellyfish, interior).
- **First-person walk-in mode**: WASD + mouse look, walk across the platform, through the arched door and around the interior. Collision so you don't walk through walls; stay on the platform.
- Toggle between modes with a key (e.g. Tab or F) and an on-screen button. Show a small controls hint.

### 5. Quality and performance, src/quality.js
- A **quality toggle** (Low / Medium / High) in the UI: shadow resolution, post-processing on/off, tentacle/particle counts, pixel ratio.
- Must run smoothly on Steve's Windows laptop. Prefer instancing/merged geometry, sensible texture sizes, and keep transparency overdraw under control.

## Suggested structure (modular, so more building types can be added)

    CLAUDE.md            this brief
    README.md            how to run it (write this at the end)
    reference/           the three reference PNGs
    index.html
    package.json
    vite.config.js
    src/
      main.js            wires everything together
      renderer.js        renderer + post-processing (from Hebbleford)
      sky.js             golden-hour sky
      clouds.js          cloud sea
      jellyfish.js       the bell, stalk, tentacles, distant jellyfish
      platform.js        the platform/street inside the bell
      buildings/
        chitinHouse.js     the chitin house exterior
        chitinInterior.js  the interior
        (future building types go here)
      materials/
        chitin.js          iridescent chitin material
      controls.js        orbit + first-person modes
      quality.js         quality toggle

## Check your own work visually

- If you can, take **screenshots** of the running scene and look at them (Hebbleford's C:\Dev\lionted-halifax-three\tools\shot.mjs is a headless Edge screenshot tool you can copy and adapt; playwright-core is a dev dependency there). Compare against reference/chitin-district.png.
- Iterate: silhouette and plate layering first, then the iridescent shimmer, then the doorway/windows/porch, then the interior, then the jellyfish and clouds, then lighting and polish.
- Make sure there are no console errors.

## When you're done

- Write a short **README.md**: how to run (npm install, npm run dev, open the localhost link), the controls, the quality toggle, and a list of the files.
- Tell Steve in plain English what you built, how it compares with the reference, and what could be improved next.
- Commit your work locally with git if it works (git is already initialised here). Don't push anywhere unless Steve asks.
