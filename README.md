# Chitin House · Jellyfish District

Six giant flying jellyfish drifting through a golden-hour sky above a sea of clouds, each carrying a walkable town of chitin (beetle-shell) buildings: the Assembly Bell in the middle, five more round it, all joined by ten see-through swaying tunnels you can walk through. It began as one detailed chitin house (jelly 1's hero house) and is the alien-world piece of the exhibit. Everything is built in code: no image textures, and the only model files are the residents (round 14). The three reference images are in `reference/`.

## Run it

```
npm install
npm run dev
```

Then open **http://127.0.0.1:5210/** in Chrome or Edge.

`npm run build` makes a static copy in `dist/`.

## Controls

There are three camera modes. Press **F** (or **Tab**) to go to the next one, or click **Orbit / Fly / Walk** in the panel. The hint at the bottom of the screen always lists the keys for the mode you're in.

| | |
|---|---|
| **Orbit** (default) | drag to orbit · scroll to zoom (right out to all six jellies) · right-drag or middle-drag to pan · **arrow keys** (or W A S D) slide the view across the world · Space / E up, Q / Ctrl down · Shift moves faster |
| **Fly** | W A S D to fly where you're looking · Space / E up · Q / Ctrl down · Shift for 5× speed · click to look with the mouse (Esc frees it) or drag to look. You glide to a stop rather than halting dead. You can fly anywhere outside, but the only way *into* a jellyfish is through a tunnel's iris doorway (or a jump key). There is a floor just above the clouds and a ceiling. |
| **Walk** | W A S D to move · Shift to run · click to look with the mouse (Esc frees it) or drag to look · arrow keys turn. On a tunnel floor you ride the sway with it. |
| **Views** panel | All six jellies (the opening view), Front, Roof, Doorway, Interior, Bridge, Jellyfish, Town, Streets, Ramp, Above, Wide, Below, Both jellies, Four jellies, Tunnel, In the tunnel, Tunnel 2, In tunnel 2, Tunnel 3, In tunnel 3, Tunnel 4, In tunnel 4, Tunnel 5, In tunnel 5, Tunnel 6, In tunnel 6, Tunnel 7, In tunnel 7, Tunnel 8, In tunnel 8, Tunnel 9, In tunnel 9, Tunnel 10, In tunnel 10, Plaza, Assembly hall, Assembly Bell, Temple plaza, Spiral Temple (inside), Temple altar, Temple (outside), Playground plaza, Great Play Frame (climbing), Playground (outside), Ball-Pit Hall, Bazaar square, Market lane, Bazaar (outside), Tea & Food Hall, Growing Court, Hatchery (outside), Nursery Dome, Greenhouse |
| **Jellyfish** panel, or keys **1**–**6** | jump to the Chitin Quarter (1), the Assembly Bell (2), the Temple of the Tide (3), the Playground Bell (4), the Drift Bazaar (5) or the Hatchery Garden (6). Key 3 drops you at the head of the causeway, facing the temple; key 4 on the Playground plaza, facing the Great Play Frame; key 5 under the Grand Awning, facing the food court; key 6 in the Growing Court, facing the Nursery Dome. |
| **M**, or the **Reduce motion** button | calms the movement: the jellies stop bobbing, the bells breathe a quarter as much, more slowly, and the clouds slow to a crawl (eases over about a second; remembered next time; starts on if your computer is set to reduce motion) |
| **P** | the stats overlay |

When walking, the front door swings open as you approach it. You can go up the steps, into the house, and through the arch into the sleeping pod. You can also cross the bridge to the round platform. Walls, furniture and the shell balustrades stop you, so you can't walk off the edge.

**Down to the town:** there's a gap in the balustrade on the left of the platform (looking from the house's front). A ramp with coral railings spirals from there down to the jellyfish floor. Down there a ring street runs round under the platform, with winding paved paths, glowing kerbs and lamps leading to each of the twelve buildings. Walk up the steps and the door swings open; every building has a furnished interior, and the towers have a spiral stair up to an upper floor. (A walkability check, `node tools/navcheck.mjs`, confirms that every door and every tower's upper floor can be reached on foot from the platform.)

## The residents (round 14)

The six jellies are now **lived in**. About 60 people and 20 small pests walk the streets, plazas and tunnels.

**Who lives where.** There are six castes, each coloured like its home jelly. Each has two kinds of adult and,
for most castes, a young one:

| Jelly (key) | Caste | Who you'll meet |
|---|---|---|
| Chitin Quarter (1) | pearl | messengers, artisans, pearl young |
| Assembly Bell (2), the hub | teal | officials, guards, teal young |
| Temple of the Tide (3) | violet | priests, elders |
| Playground Bell (4) | coral | musicians, labourers, coral young |
| Drift Bazaar (5) | saffron | traders, porters |
| Hatchery Garden (6) | jade | gardeners, nursery keepers, jade young |

Most people in a jelly are its own caste. About a quarter are visitors from elsewhere; at the Assembly Bell, half are.
The young go about with their own colour.

**What they do.**
- They pick somewhere to go (often the front of a house or hall, or the middle of the town), walk there along the
  paths and paved streets, then stand, look around and set off again. Now and then someone runs.
- They walk only where you can walk: up the steps, round the lamps, never through a wall or into a building.
- Now and then someone walks a tunnel to another jelly, most often to or from the hub, and visitors head home. In the
  tunnel they keep to the right, ride the sway with the floor, and the iris doors open for them.
- They stop for you, step aside if you walk into them, and don't stand about in doorways.
- **Pests** (a pale shell louse and a tendril crawler) scuttle about the floors, stop, twitch, and sometimes climb
  a little way up a building's outside wall. A few live in the tunnels.
- No two look quite alike: each is a little bigger or smaller (±8 %), slightly differently tinted, and out of step
  with the others.

**How to see them.** Press **1**–**6** (or use the Jellyfish panel) and look around a plaza; **2** (the hub) is the
busiest. Walk mode (**F**) puts you among them. The **In the tunnel** views show the travellers. **P** shows a
"residents" line in the stats overlay (how many are drawn, and at what detail).

**Settings.**
- **Reduce motion (M)**: they fidget and glance about less, and the pests twitch less.
- `?still` in the address bar: everyone stands still.
- `?nores`: no residents at all, for comparison.
- **Quality**: Low has about 4 people per jelly (1 pest), drawn to 55 m with small textures. Medium has 7 (2 pests),
  drawn to 90 m. High has 10 (3 pests), drawn to 130 m with sharper textures and more of them in full detail.
- Only the jelly you're in (and its tunnels) has residents moving and drawn. The others wake when you arrive.

## Drifting clouds (round 13)

The whole jelly city now seems to **float through the sky**. One steady wind carries three layers of cloud past the
jellies, each at its own height and speed. Near things slide past quicker than far things, so your eye reads the
city as gliding along, even though the jellies only bob in place.

| Layer | Where | Speed | What you see |
|---|---|---|---|
| **The sea of clouds** | far below (235 m down) | 5 m/s | the cloud tops and the puffs on them move together as one body; looking down from a plaza, a cloud takes about two minutes to cross your view |
| **Mist wisps** (new) | among the jellies, from 115 m below the towns to 90 m above them | 9 m/s | thin, soft streaks of mist drifting past and between the bells and tunnels: the fastest across your view |
| **High cloud** (new) | 700 m up, far above the bells | 15 m/s | soft bands of high cloud gliding slowly overhead (slower across your view than the wisps, because they're so far away) |

- Each layer's direction is the same wind, turned a few degrees, and its speed rises and falls gently over a minute
  or two. Nothing ever jerks or changes direction.
- The wisps keep out of the bells, so there is never mist inside a town or a room. They fade away as they come close
  to you, so nothing sweeps across the screen. They are drawn behind the see-through bell walls and tunnel skins, so
  you see them through the walls, and never over buildings, floors or yourself.
- See it from the **All six jellies** view, from any plaza (look out through the bell wall, or up), from inside a
  tunnel, or in Fly mode.
- **Reduce motion (M)** slows all the clouds to about an eighth of their speed, easing over about a second (never a
  jump). `?still` in the address bar stops them completely.
- Quality: Low draws fewer wisps (about 150), Medium about 250, High about 420. The clouds never cast or catch shadows,
  and they add no lights.

## The hub (round 12)

The Assembly Bell, the meeting place, has moved to **the middle of the world**. The other five jellies sit evenly
round it on a ring, 72 degrees apart. Going round: Chitin Quarter, Playground Bell, Hatchery Garden, Drift Bazaar,
Temple of the Tide, and back to the Chitin Quarter. The Chitin Quarter hasn't moved. Everything else came closer.

```
                      5 Drift Bazaar
                    /       |        \
                  /         |          \
      6 Hatchery            |            3 Temple of the Tide
         |      \_____      |      _____/    |
         |            2 Assembly Bell        |
         |       _____/           \_____     |
      4 Playground                   1 Chitin Quarter
               \___________________________/
```
(Seen from above, roughly. Every outer jelly has a spoke to the middle and a tunnel to each of its two ring neighbours.)

**Ten tunnels** now, up from six. Every jelly can reach every other in one or two tunnels.

| Tunnel | Joins | Kind | Door to door (jetty foot to jetty foot) | Colour |
|---|---|---|---|---|
| 1 | Chitin Quarter ↔ Assembly Bell | spoke | 268 m | pink to teal |
| 2 | Assembly Bell ↔ Temple of the Tide | spoke (climbs 14 m) | 270 m | violet-teal |
| 8 | Assembly Bell ↔ Playground Bell | spoke (new) | 267 m | coral wash |
| 9 | Assembly Bell ↔ Drift Bazaar | spoke (new, climbs 8 m) | 267 m | teal-gold |
| 10 | Assembly Bell ↔ Hatchery Garden | spoke (new, deep sag) | 269 m | teal-lime |
| 3 | Chitin Quarter ↔ Playground Bell | outer ring | 328 m | coral-mint |
| 5 | Playground Bell ↔ Hatchery Garden | outer ring | 329 m | mint to lime |
| 6 | Drift Bazaar ↔ Hatchery Garden | outer ring | 331 m | sea-green to lime |
| 4 | Temple of the Tide ↔ Drift Bazaar | outer ring | 328 m | warm gold |
| 7 | Temple of the Tide ↔ Chitin Quarter | outer ring (new, drops 20 m) | 328 m | pearl-violet |

**The tunnels are 20% smaller:**
- **Shorter.** The jellies hang closer: 335 m from the middle of the hub to each outer jelly (it was about 420 m
  between neighbours). The spokes are about 25% shorter than the old tunnels (268 m against 352–359 m door to door),
  the outer ring about 8% shorter (328–331 m). Over the whole network, a walk is about 16% shorter.
  - A regular five-sided ring can't make both kinds exactly 80%: its sides are 1.18 times its radius. So the radius
    was picked to keep the spokes long-ish while the outer ring stays under 360 m.
- **Narrower.** The tube's whole cross-section is 80% of what it was: the tube, its see-through floor, the iris doors
  and petals, the door holes in the bells and the jetties. Inside, it's now 3.1 m from floor to roof (was 3.85 m).
  You can walk 0.95 m either side of the middle (was 1.2 m): a 1.9 m path. That is still comfortable. The camera
  stays about 0.85 m from the wall even at the edge, and the floor still sways and flexes under you, so 20% smaller
  was kept as asked.

**Doors.** Each bell can now have up to five round doorways cut in it (it was two).
- The Assembly Bell has five, one facing each outer jelly, exactly 72 degrees apart. The great hall's door faces the
  one from the Chitin Quarter.
- Every outer jelly has three: a spoke door facing the middle and two doors to its ring neighbours. Four of the old
  doors stayed exactly where they were; the rest point straight at their neighbour, or within about 10 degrees of it.
- Keys **1–6** still drop you in each jelly. **Tunnel 7–10** and **In tunnel 7–10** are in the Views panel.

**What moved inside the jellies** (so that no door, jetty or path clips a building):
- **Assembly Bell:** the seven buildings round the plaza were re-spaced into the five gaps between the doors. The
  Speaker's Spire stands behind the hall; the Greeting and Cloak Pods flank the door from the Chitin Quarter.
- **Chitin Quarter:** the Brood House moved 7 degrees round. The Trading Hall moved from beside the spoke's path to
  the far side of the town, between the Nursery Pod and the Lamp-Keeper's Tower. The new door to the Temple runs
  out past the front of the hero house.
- **Temple of the Tide:** the causeway and the Spiral Temple's door now face the spoke from the hub; the shrines stay put.
- **Playground Bell:** the Acorn House moved 15 degrees round to make room for the spoke door.
- **Drift Bazaar:** the Porters' Rest moved round, and the spoke gets its own avenue through the market stalls.
- **Hatchery Garden:** the Growing Court gets a third path, out to the spoke door.

The opening view, **All six jellies**, is reframed on the hub, so all six bells and all ten tunnels are in shot.

## Organic movement (round 11)

The six jellyfish now feel alive:

- **The bells breathe.** Each bell slowly contracts and relaxes like a swimming jellyfish: a quicker squeeze, then
  a slower release. The walls draw in by about 1.3–1.8 m and the crown lifts a little. Stand in a town and look up
  to see the ceiling breathe. The floor, the streets and every building never move with it. Nor do the tunnel
  doorways, because the movement fades to nothing round each door. The glowing canals on the bell move with the skin.
  The tentacles answer a moment later, drawing in and lifting slightly.
- **The whole jelly bobs.** Each jellyfish rises and falls gently, by up to about 0.9 m either way, on a slow
  rhythm of its own. Everything in it moves together: bell, town, rooms, furniture and the room lights. If you
  walk, you ride it smoothly: no head-bob, no sliding, no lag. Its tentacles trail behind as it rises.
- **The tunnels flex.** A tunnel's two ends stay fixed to their doorways. Because the two jellies bob out of step,
  the tube bends gently between them, on top of the sway it already had. Walking through, you ride both.
- **Far away too.** The other jellies and the four backdrop jellies breathe out of step with each other, so from
  Orbit the whole sky is gently moving.

| Jellyfish | breath (one squeeze and release) | bob (slow up and down) |
|---|---|---|
| 1 The Chitin Quarter | 7.0 s | 0.60 m every 13 s, plus 0.25 m every 19 s |
| 2 The Assembly Bell | 8.5 s | 0.50 m every 11 s, plus 0.25 m every 21 s |
| 3 The Temple of the Tide | 9.5 s | 0.70 m every 14 s, plus 0.20 m every 23 s |
| 4 The Playground Bell | 6.0 s (the liveliest) | 0.38 m every 9.5 s, plus 0.20 m every 17 s |
| 5 The Drift Bazaar | 7.5 s | 0.55 m every 12 s, plus 0.25 m every 20 s |
| 6 The Hatchery Garden | 8.0 s | 0.60 m every 12.5 s, plus 0.20 m every 18 s |

**Comfort:**
- It is all slow: the fastest bob takes 9.5 s. The strongest push you'd feel standing in a jelly or a tunnel is under
  0.2 m/s², about a fiftieth of gravity. The numbers are in `shots/round11/motion-table.txt`.
- If any of it bothers you, press **M** (or click **Reduce motion**): the bob stops and the breathing becomes a quarter
  as big and slower. The tunnels keep only their original gentle sway.

How it works: the bells and tentacles move in their shaders, and each whole jelly is moved as one piece. Nothing is
rebuilt while it moves. The sun's shadow map rides along with the jelly you're in, so shadows stay put. All of this
is in `src/motion.js`.

## The whole world (round 10, before the hub)

(Round 12 replaced this ring with the hub above.) Six jellyfish hung in a ring about 420 m across each side, and six tunnels join them: 1 - 2 - 3 - 5 - 6 - 4 - 1.
Every jellyfish has exactly two tunnel doors, so you can walk from any jellyfish to any other, either way round.
The page opens on **All six jellies**. Zoom out in Orbit and you can see the whole ring at once.

| # | Jellyfish | Key | Bell | What's there |
|---|---|---|---|---|
| 1 | The Chitin Quarter | 1 | pink-gold | the hero chitin house on its platform, a ramp down to a town of twelve homes, towers and workshops |
| 2 | The Assembly Bell | 2 | deep teal | the great Assembly Hall (tiered seats round a glowing pool), a speaker's spire, scribes and archives |
| 3 | The Temple of the Tide | 3 | violet-indigo | a spiral temple you can climb to the altar, shrine pods round a reflecting basin |
| 4 | The Playground Bell | 4 | coral-orange | the Great Play Frame (climb to the look-out), slide tubes, swings, carousel, bouncy pads, seven play buildings |
| 5 | The Drift Bazaar | 5 | saffron-gold | the Grand Awning over a food court, three lanes of market stalls, seven market buildings |
| 6 | The Hatchery Garden | 6 | jade-lime | the Growing Court (glowing grow-beds, frond trees, spore pods), skyray hatchlings, seven garden buildings |

| Tunnel | Joins | Door to door | Colour |
|---|---|---|---|
| 1 | Chitin Quarter ↔ Assembly Bell | 352 m | pink to teal |
| 2 | Assembly Bell ↔ Temple of the Tide | 358 m | violet-teal |
| 3 | Chitin Quarter ↔ Playground Bell | 359 m | coral-mint |
| 4 | Temple of the Tide ↔ Drift Bazaar | 355 m | warm gold |
| 5 | Playground Bell ↔ Hatchery Garden | 358 m | mint to lime |
| 6 | Drift Bazaar ↔ Hatchery Garden | 359 m | sea-green to lime |

## The Hatchery Garden and the ring closed (round 10)

The sixth jellyfish, **the Hatchery Garden**, has a jade-to-lime bell, deep-green ribs and lime tentacles. It
closes the ring: **tunnel 5** comes in from the Playground and **tunnel 6** from the Bazaar, both with a cool
green wash.

In the middle is **the Growing Court**:
- a tall **mother frond tree** of braided tendrils on a mossy mound, its fronds drooping and swaying;
- two rings of **grow-beds**: shell troughs of dark loam planted with rows of sprouts, a third of them carrying a softly glowing bulb;
- **spore pods** on stalks, each with a few motes drifting slowly round it;
- five smaller **frond trees** round the outer walk;
- a low **terrace wall** of shell plates with a planter along the top.

Paths cut through the beds to both tunnel doors and the Nursery. Baby **skyray hatchlings** circle in two flocks,
over the mother tree and over the Nursery Dome, and a few rest on horn **roost perches** by the Nursery path. All
the movement (fronds, motes, hatchlings) runs on the graphics card.

The court is a raised, terraced garden rather than a sunken one. The jellyfish floor is a single surface, so the
beds and terrace stand up from it instead.

| Building | Shape | Inside |
|---|---|---|
| The Nursery Dome | dome (a tall egg, plated almost to the ground) | two curved rows of egg pods in pearl cups (every other one softly glowing), warming plates of eggs on coils, tiny cradles, the keeper's stool |
| The Greenhouse Dome | dome (a wide low gourd with many windows) | a central tree in a raised bed, vines climbing every wall, potting benches with seedling trays, watering tendrils from the crown |
| The Keeper's House | tower | a table with notebooks, a kettle hearth, shelves of seed jars; upstairs a canopied bed, a wall of notebooks and a look-out with a spyglass |
| The Seed Vault | tower (slim, few windows) | walls of seed drawers (a few softly glowing labels), a ladder, jars on the table; upstairs more drawers and a sorting bench |
| The Potting Shed | hall | benches of seedling trays, tool racks, slumped sacks of loam, stacks of pots, drying herbs |
| The Spore Lab | hall (a puffball) | shelves of specimen jars, a great lens on a bench, drying racks of spore discs, a bronze cage of drifting spores |
| The Hatchling Roost | tower (crowned by a flared perch rim) | a perch tree with nests and resting hatchlings, feed baskets; upstairs perch rails under the windows and nests of eggs |

## The Assembly Bell and the tunnel (round 6, lengthened in round 7)

A second jellyfish, **the Assembly Bell**, floats about 420 m away with a deep teal bell. A walkable
**tunnel** joins the two: from the town floor of the Chitin Quarter, follow the jetty to the doorway in the
bell wall, and an iris door opens as you approach. Since round 7 the tunnel is a long see-through tube about
330 m long, a minute's run. Its floor is the same translucent veined membrane as the walls (no stone path),
so you can see the clouds far below your feet. The whole tube, floor included, sways gently and you sway
with it. Glowing beads mark the edges of the floor, and tendrils hang underneath. A second iris door lets
you into the Assembly Bell.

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

## The Temple of the Tide and the second tunnel (round 7)

A third jellyfish, **the Temple of the Tide**, hangs about 420 m beyond the Assembly Bell and 14 m higher. It
is off to one side, so the three jellies make a bend rather than a straight line. Its bell is violet with
silver veins. **Tunnel 2** leaves the Assembly Bell between the Council House and the Scribes' Room. It is
the same kind of swaying membrane tube as tunnel 1 but with its own shape: it sags deeper, bends the other
way and climbs to the higher jellyfish.

Coming out of tunnel 2 you walk the **processional way**: a railed path with paired lamps that leads into
the **Reflecting Basin**, a ring of still, mirror-dark water around the temple. A railed **causeway** crosses
the water to the temple door, and three rows of **stepping stones** cross it elsewhere. Glowing tide-lilies
drift on the water.

The **Spiral Temple** is a tall conch-like spire with a plated crown, a plated skirt round its foot, and two
great ribs twisting up its sides. Inside, a wide **ramp winds 2.4 turns up the wall**. It passes round
windows that climb with it, faint glowing **vein frescos**, and two landings, each with a **shrine
alcove** (a little pearl tide spirit on a plinth with an offering pod). **Censers** on long chains hang down
the open middle above a **tide font** with kneeling cushions. At the top, the altar floor holds a fluted
shell **altar** on a stepped dais, under a glass **lens** (the oculus) hanging from the crown.

| Building | Type | Inside |
|---|---|---|
| The Spiral Temple | tower (temple shape) | the spiral ramp, shrine alcoves, frescos, censers, the tide font and the altar under the lens |
| The Offering Shrine | dome | an altar table heaped with gifts, candle pods, kneeling cushions, shelves of offering jars |
| The Bell-Ringer's Pod | tower | a great bronze bell on the upper floor with ropes down the stairwell, a gong, a bench |
| The Pilgrims' Rest | hall | four sleeping pods, a long table, a wash basin, cloak racks |
| The Censer Store | dome | rows of censers hanging from a rail, shelves of incense jars, a filling bench |
| The Tide-Watcher's Hut | tower | a bed and table below; a spyglass and charts of the cloud tides up top |

## The Playground Bell and the third tunnel (round 8)

A fourth jellyfish, **the Playground Bell**, hangs about 420 m from the Chitin Quarter, on the side away from
the Assembly Bell. Its bell is sunny coral-orange with mint veins and mint tentacles. **Tunnel 3** leaves the
Chitin Quarter between the Shellwright's Workshop and the Stargazer's Spire. It swings round in a long lazy
curve with a warm coral-to-mint colour wash.

In the middle of its plaza stands **the Great Play Frame**: a tall ribcage of chitin ribs over a soft pearly
pad. Inside, a wide spiral of rope-net decking with rungs climbs two and a half turns round a net tube. It
passes four solid shell landings and reaches a high **look-out** with a spyglass at the top. You can walk all
the way up. **Two see-through slide tubes** run from two of the landings down to the plaza. You can walk down
inside them (or back up). Round the plaza you'll find **swing pods** swinging under a wishbone frame, a turning
**shell carousel**, a field of wobbling **bouncy membrane pads** (you can stand on them), benches, lamps and
planters. All the movement is done on the graphics card, so it costs almost nothing.

| Building | Shape | Inside |
|---|---|---|
| The Ball-Pit Hall | hall (a puffball: the roof bulges over a narrow waist) | a sunken pit of soft beads (a few glow faintly), a chute in, a rope climbing net, cushions |
| The Puppet & Story Pod | dome (onion, with a tall tip) | a curtained stage with puppets, puppets on rails, a story-teller's chair, rows of cushions |
| The Snack Stall | dome (a low bun with an awning of lifted plates) | a counter round a griddle over coals, jars of treats, hanging dried fruit, stools |
| The Bunk House | dome | bunk beds with a ladder, the parents' bed, toy shelves, a family table |
| The Acorn House | dome (a tall acorn, plated only on its cap) | the same family layout, its own colours and toys |
| The Minders' Lodge | tower (swelling into a round look-out crown) | a first-aid shelf, a cot, a lost-and-found chest; up top a watch post over the frame |
| The Toy Workshop | hall (a steep peaked tent of shell) | two benches of half-made toys, a rocking shell-beast being finished, mobiles, a tool rack |

**Key 4** (or the jellyfish button) drops you on the plaza facing the play frame. New views: *Four jellies*,
*Tunnel 3*, *In tunnel 3*, *Playground plaza*, *Great Play Frame (climbing)*, *Playground (outside)* and
*Ball-Pit Hall*. The Playground's second door, for the tunnel to jelly 6 in round 10, is kept clear at angle
-0.26 (see `J4_T5` in `src/jellies.js`).

Also new this round: every door now has a proper doorway (a plated leaf with a fanlight up close, a dark arched
opening from afar). The short stutter when you first arrive in a new jellyfish is gone, because its rooms and
shaders are prepared while you're still in the tunnel. The Temple spire's bare middle now has ribbed bands, a
girdle of scales, pearl inlay and tendril tassels. The temple frescos are real murals now, and the Temple bell is
a deeper violet-indigo with silver veins.

## The Drift Bazaar and the fourth tunnel (round 9)

A fifth jellyfish, **the Drift Bazaar**, floats about 420 m beyond the Temple of the Tide. Its bell is
saffron-gold with bronze ribs and amber-bronze tentacles. **Tunnel 4** leaves the Temple between two shrine
pods, using the Temple's last free door. It sweeps across with a warm gold colour wash. So you can now walk
1 → 2 → 3 → 5 and back.

In the middle stands **the Grand Awning**: a huge canopy of overlapping shell plates on eight curved bronze
legs, with a crown of lamp pods. Under it is **the food court**: a round cook-counter with a band of little shell
plates, built round a glowing coal basin with a kettle on a tripod and pots hanging overhead. Round it stand six
pearl-topped tables with stools. **Strings of lanterns** run out from the crown and round from pole to pole,
swaying gently. Around the awning, **three curved market lanes** are lined with open stalls of six kinds:
spice, cloth, glassware, curios, sweets and pots. Each stall has a counter, horn posts, a flapping canopy, hanging
goods, and goods on the counter and back shelf. Crates, sacks and baskets are piled everywhere behind them. All
the movement (canopies, hanging goods, lanterns) is done on the graphics card.

| Building | Shape | Inside |
|---|---|---|
| The Tea & Food Hall | hall (a long hall with a deep skirt of lifted plates, like an awning) | two long tables with benches, a kettle bar along the back, shell chairs round a low tea table, a wall of tea bowls, hanging lamps |
| The Traders' Guild House | tower (17.6 m, with an open belvedere at the top) | a ledger hall with a stamp-and-seal desk and banners; a gallery of ledgers up the stairs |
| The Weigh-House | dome | a great balance in the middle, weights in racks, a tally wall, sacks waiting to be weighed |
| The Lantern-Maker's | dome (tall, lantern-shaped) | shelves of lantern stock (only a few lit), wire frames on the bench, the furnace corner |
| The Dye & Cloth House | hall | bolts of cloth on racks, three dye vats, drying lines overhead, a loom |
| The Curio Shop | dome (onion) | crowded shelves all round, cabinets, a counter at the back |
| The Porters' Rest | tower (a stacked tower) | a stove, packs piled up and hung, benches below; bunks up top |

**Key 5** (or the jellyfish button) drops you under the Grand Awning, facing the food court. New views: *Five
jellies*, *Tunnel 4*, *In tunnel 4*, *Bazaar square*, *Market lane*, *Bazaar (outside)* and *Tea & Food Hall*.
The Bazaar's second door, for tunnel 6 to jelly 6 in round 10, is kept clear at angle -2.49 (see `J5_T6` in
`src/jellies.js`).

Also new this round: the rooms beside the starting jellyfish's tunnel doors are furnished behind the loading
screen. Starting a walk right after loading no longer stutters when you pass them.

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
- how many tentacles, cloud puffs and mist wisps are drawn

Medium is the default. If the frame rate stays below 50 fps, the render resolution drops a little automatically (down to 60%) and recovers when it can; the stats overlay shows "auto NN%" while that's happening.

On a laptop with two GPUs, make sure the browser uses the NVIDIA one (Windows Settings › Display › Graphics). The scene shows a tip if it finds itself running on Intel graphics.

You can force a level from the address bar, for example `http://127.0.0.1:5210/?q=low`. Add `&fixedres` to switch off the automatic resolution and `&stats` to open with the overlay showing.

See **PERF-NOTES.md** for the before/after measurements, what was changed, and the rules and per-building budget for adding more buildings.

## Files

```
index.html                 page + on-screen UI
src/main.js                wires everything together, render loop
src/renderer.js            renderer + post-processing (adapted from Hebbleford)
src/sky.js                 golden-hour sky dome + reflection environment (round 13: still wisps only low on the horizon)
src/clouds.js              the clouds on one wind (round 13): cloud sea (deck + puffs), mist wisps, high cirrus
src/jellyfish.js           bell (net-veined pearly membrane, scalloped rim), body, stalk, tentacles, oral arms;
                           distant jellyfish with mini cities; glowing tendrils for platform edges
src/platform.js            paved island, ribbed bridge, round platform + shelter, clutter, walking areas
src/props.js               alien street props: sealed seed pods, tendril lamps, coral-rib balustrades, shell pots
src/jellies.js             the list of jellyfish (all six), their buildings, the hub layout (round 12: RING_R, the ring
                           order, every door angle) and the ten tunnels
src/motion.js              round 11: every jelly's breathing and bobbing rhythm, the Reduce-motion setting
src/garden.js              the Hatchery's Growing Court: mother tree, grow-beds (instanced sprouts and bulbs), spore pods and
                           motes, frond trees, terrace, hatchling flocks and perches, and its stand-in
src/bazaar.js              the Drift Bazaar's market: the Grand Awning, the food court, the stall lanes (six stall kinds),
                           lantern strings and clutter, and its stand-in
src/playground.js          the Playground's play park: the Great Play Frame (walkable spiral, landings, look-out), slide
                           tubes, swing pods, carousel, bouncy pads, benches (all motion in one vertex shader)
src/jelly.js               buildJelly(): one jellyfish + platform + hero house + town + streets + interiors + walking rules;
                           builds its full town only when it's the active jelly, otherwise shows a stand-in
src/tunnel.js              buildTunnel(fromDoor, toDoor, opts): the long see-through swaying tube (sway in the vertex
                           shader, the same formula on the CPU so you ride it), jetties, iris doors, walking rules;
                           near / far / distant versions, and skipped when no part of it is in view (round 12)
src/district.js            the town: every building batched per material, near/far detail, opening doors
src/streets.js             the ramp down from the platform, the ring street or plaza, the reflecting basin (causeway,
                           stepping stones), paths to every door, the processional way, lamps and kerbs
src/interiors.js           shows only the nearest interior, builds interiors on approach, lends them the two lights
src/nav.js                 walking rules on several levels (platform, ramp, floor, plinths, stairs, upper floors)
src/buildings/carapace.js  reusable shell-building kit (shell surface, openings, overlapping plates, frames)
src/buildings/chitinHouse.js     the hero house exterior (plates, porch arch, door, windows, side pod, plinth, steps)
src/buildings/chitinInterior.js  inside: plated, vein-lit walls with ribs and glowing niches, glowing plate ceiling,
                                 rafters, furniture, lamps, basin
src/buildings/softFurnishings.js velvet fabrics, tufted cushions, pillows, and the hooded chitin bed
src/buildings/districtBuilding.js  a town building (dome / tower / hall / the Assembly Hall / the Spiral Temple): shell, plates, doorway, door, windows,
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
src/controls.js            the three camera modes (orbit, fly, walk) and preset views
src/quality.js             Low / Medium / High settings + automatic resolution safety net
tools/shot.mjs             headless Edge screenshot tool (node tools/shot.mjs shots front roof wide)
tools/perf.mjs             frame-time benchmark of every view at every quality level (node tools/perf.mjs)
tools/profile.mjs          what each part of the scene costs (node tools/profile.mjs high front)
tools/round4.mjs           screenshots inside every town building (node tools/round4.mjs shots/round4)
tools/round5.mjs           every interior from two angles (both floors of towers), the glow hot spots up close,
                           and the outdoor views (node tools/round5.mjs shots/round5/after; Q=medium for Medium)
tools/shadowcheck.mjs      walks up to a doorway in steps, AO on and off, to catch stale or swimming shadows
tools/navcheck.mjs         walkability check: can you reach every door and upper floor on foot, in every jelly
                           (through the tunnels), every turn of the temple ramp, and every level of the play frame?
tools/networkcheck.mjs     are all the jellies joined up? (tunnel graph connected, every pair of jellies joined, five
                           doors on the hub and three on every other bell, and a walk through every tunnel both ways)
tools/doorcheck.mjs        round 12: how far every tunnel door's path and jetty pass from the buildings, how close
                           tunnels and bells come to each other, and every tunnel's length
src/residents/crowd.js     round 14: loads the 18 resident models, bakes their walk/run/idle clips into one texture,
                           draws everyone in one batched draw (3 detail levels each) plus their soft contact shadows
src/residents/walkgrid.js  round 14: each jelly's walking grid (from the player's own walking rules) and its path-finding
src/residents/residents.js round 14: who lives where, what they do (walk, idle, run, tunnel trips, pests on walls),
                           detail levels, and the Quality settings for them
public/models/residents/   the 18 slimmed models (round 14; originals stay in jellyfish-ref)
tools/residents-prep.mjs   round 14: slims the original models into public/models/residents/ (detail levels, smaller
                           textures); only needed if the originals change
tools/residentcheck.mjs    round 14: simulates every resident for minutes and checks none ever leaves a walkable floor,
                           walks through a wall or closed door, ends up inside a building, falls or jumps
tools/rescost.mjs          round 14: what the residents cost per frame (shown vs hidden, same view)
tools/round14.mjs          round 14 screenshots: six plazas, the hub, close-ups, a pest on a wall, a tunnel, Low/Medium/High, a clip
tools/round13.mjs          round 13 screenshots: each view 3 times a few (stepped) seconds apart to show the drift
                           (hub, plaza, tunnel, bell wall, up, down, open), Reduce motion, Low/Medium/High, a clip
tools/round13-sheet.py     round 13: the drift sequences as one contact sheet (rows = views, columns = frames)
tools/round13-checks.sh    round 13: every end-of-round check in one go (shots, clip, perf, nav, network, shadows)
tools/round12.mjs          round 12 screenshots: the hub (default, above, side), every door from inside and outside,
                           every tunnel from outside and walking inside, and the six jump keys
tools/doors.mjs            a contact sheet of every building's door, from outside
tools/round8.mjs           round 8 screenshots: four jellies, tunnel 3, the Playground (frame, slides, swings, rooms)
tools/round6.mjs           round 6 screenshots: both jellies, the tunnel, the plaza, the Assembly Hall and every jelly-2 room
tools/tunnelwalk.mjs       walks through a tunnel with the keyboard (either tunnel, either way), logging position, active
                           jelly, how the eye rides the sway, doors and frame times (node tools/tunnelwalk.mjs out 2 back)
tools/round7.mjs           round 7 screenshots: three jellies, both tunnels and their doors, the temple, basin, climb,
                           altar, processional way and every shrine (node tools/round7.mjs shots/round7)
tools/_measure.mjs         Part E numbers: each jellyfish, stand-in and tunnel on its own (calls and triangles)
ROADMAP.md                 the plan for more themed jellyfish, tunnels between them, and keeping it fast
```

## Adding more building types

New buildings (workshops, halls, towers, bridges) should go in `src/buildings/`. They can reuse `carapace.js`: give `makeCarapace()` a different profile, then use `carapacePlates()` / `buildPlates()` for the roof and `buildShell()` with openings for the walls. `src/buildings/districtBuilding.js` does this for three types (dome, tower and hall).

To add a building to the town, add an entry to the `buildings` list in `src/jellies.js` (type, function, angle, distance, size, seed). A new function needs a room recipe in `src/buildings/districtInteriors.js`, built from the pieces in `interiorKit.js`.

Follow the performance rules in PERF-NOTES.md: shared materials, `bakeStatic()` at the end of the builder, a far (LOD) version, interiors only when near, no new real lights (glow halos instead), and only big shapes cast shadows.

Glowing things take their brightness from `GLOW` in `src/materials/library.js` (`shell`, `subtle`, `lamp`, `fire`) and never a number of their own, so a new building can't end up brighter than the rest. To furnish a new building function, add a theme to `THEMES` in `src/buildings/roomDressing.js`.
