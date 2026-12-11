# Round 4: every building in this jellyfish gets an inside (and get ready for six jellies)

Steve's big vision (for context, NOT all for this round):
- Jelly 1 (this one) = the residential chitin district. Every building enterable, with an interior.
- Then 5 more flying jellyfish, same materials and building style, each with a different FUNCTION:
  e.g. a large central meeting place / assembly hall, a temple, a playground of sorts, plus two more
  (suggest ideas: market/bazaar, garden/hatchery, library/archive, bathhouse...).
- All six jellies connected by beautiful ORGANIC tunnels: translucent, membrane-like, veined, glowing,
  feeling soft and alive rather than solid pipes. They should gently sway/breathe. You can walk through them.

This round = jelly 1 only, plus groundwork so jellies 2-6 and tunnels slot in cleanly later.
Same rules as before: Hebbleford (C:\Dev\lionted-halifax-three) is read-only, commit locally only, never push,
check your own work with screenshots, keep Steve in the loop in plain English (he is not a coder).

## Hard rule: stay fast
Read PERF-NOTES.md first and follow "How to add new buildings without losing frame rate" and the
per-building budget exactly. Run `node tools/perf.mjs` before and after. Medium must stay within the
whole-scene target (under ~250 draw calls, ~1.5 M triangles in any view) and must not get noticeably
slower than the round 3 numbers. Only ONE interior is drawn at a time (the nearest, within range).
No new real lights. Shared materials only. Add a before/after table to PERF-NOTES.md.

## Part A: make the district buildings real
1. The 12 background buildings in src/district.js are far-version only. Turn them into proper buildings:
   a near detail level (within the ordinary-building budget) + the existing cheap far level via THREE.LOD.
   Give each a real doorway and door (that opens like the hero house's) facing a walkable path.
2. Make the jellyfish floor between the buildings walkable: organic paths/streets linking every door to
   the main platform (chitin paving, pods, tendril lamps from props.js). Update canStand / blocking so you
   can walk (first-person) to every building and inside it, and can't walk through walls.
3. Give each building a FUNCTION so the district feels lived in, matching its shape, e.g.:
   - domes = family homes (vary: big family, single dweller, elder's home, nursery pod for young)
   - towers = lookout / stargazer tower (spiral ramp or stairs up to a viewing level), a lamp-keeper's tower
   - halls = workshop/craft hall, a food/kitchen hall, a small shop or trading hall
   Write the list of all 12 with their function in the README.

## Part B: interiors for every building
4. Build an interior KIT: reusable, parameterised alien furniture and fittings built from the existing
   language (chitin shell, nacre, membrane, puffy tufted cushions, shell-pod beds with canopies, tendril
   glows, ribbed walls). Seeded variation so no two interiors look the same (layout, colours, clutter).
   Function-specific pieces: workbench + tools + hanging parts; kitchen with hearth/pots/hanging food;
   shop counters + shelves of goods; nursery with small pods and mobiles; stargazer telescope-like lens.
5. Interiors must fit inside each shell (match its profile; towers get multiple levels).
6. Only the nearest interior within ~20 m is built/visible; others are hidden (or built lazily on first
   approach and cached). Keep each within the interior budget (<= 60 draw calls, <= 250k triangles).
7. Keep the hero chitin house exactly as good as it is now.

## Part C: groundwork for six jellies and tunnels (structure only, minimal visuals)
8. Refactor so a whole jellyfish + its town is one reusable unit, e.g. `buildJelly({ seed, position, theme, buildings })`,
   and the scene is a list of jellies. Jelly 1 is just the first entry. Do not build jellies 2-6 yet.
9. Write ROADMAP.md: plain-English plan for rounds 5+ (each themed jelly, the organic swaying tunnels
   with a performance approach, e.g. shader-based sway, one interior/one jelly town at full detail at a time,
   far jellies as LOD stand-ins, maybe streaming). Include rough budgets so six jellies stay smooth.

## Finish
- Screenshots of: the district from the platform, the paths, and every building's interior (shots/round4/).
- Commit with a clear message. Plain-English summary to Steve: what he can now walk into, the perf table,
  and what the next round would be.
- Check in with Steve with your plan first (short), then build.
