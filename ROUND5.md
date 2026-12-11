# Round 5: polish pass (glow fix + richer district interiors)

Same rules as before: Hebbleford is read-only, commit locally only, never push, check your own work with
screenshots, follow PERF-NOTES.md budgets (no new real lights, shared materials, one interior at a time),
run `node tools/perf.mjs` before/after and add a short table. Steve is not a coder: plain English.
Show Steve a short plan first, then build.

## 1. Glow is far too strong (Steve's top complaint)
See reference/feedback/glow-too-much.png: a glowing orb (egg lamp in a cage) inside a district interior
washes the whole room out to cream/white; you can barely see the room. Steve says the same happens in
other places with fire/light.
- Audit EVERY emissive/glow source: glowWarm, glowTeal, podSkin, hearth/fire, lanterns, egg/orb lamps,
  window glows, GlowSprites halos, street lamps, chandelier, pod lamp.
- Lower emissive intensities a lot; keep lamp CORES readable (you should see the surface/shape of a lamp,
  not a white blob). Shrink and dim the GlowSprites halos.
- Bloom: raise the threshold so only genuinely bright highlights bloom, lower intensity/radius. Check
  tone mapping exposure, especially indoors (interiors should feel warm and cosy, not hazy).
- Rooms must keep contrast and readable detail at every quality level. Test every interior + street views
  at night-ish and day angles. Make before/after screenshot pairs for the worst offenders.
- Keep glow consistent: one small set of shared glow levels (e.g. subtle / lamp / fire) in the material
  library that all builders use, so future buildings don't drift.

## 2. District interiors feel bare
Compared with the hero house, several new interiors (e.g. the workshop) have big empty floors and only a few
pieces. Fill each of the 12 with believable lived-in clutter appropriate to its function (rugs/mats, baskets,
shelves of goods, hanging items, plants/fungi, tools, half-finished work, seating clusters, small decor),
using instancing/batching so it stays inside the interior budget (<= 60 calls, <= 250k tris).
Give each room a clear focal piece and avoid large empty floor areas.

## Finish
Screenshots in shots/round5/ (before/after for glow, plus every interior), commit, plain summary for Steve.

## 3. Added by Steve mid-round: strange moving shadows
See reference/feedback/moving-shadows.png (a district interior with a rug and cushions, seen through the doorway).
Steve sees "strange shadows of items move across the screen": ghostly dark shapes that slide over the view as
he moves/looks around. Suspects to check: the half-resolution N8AO ambient occlusion (dark halos/smears around
objects that swim with the camera), the shadow map now only refreshing occasionally (shadows of moved/animated
items or doors staying in the wrong place, or the shadow camera not covering district interiors), BatchedMesh
level switches, or GlowSprites/halos drawing dark edges. Reproduce it by walking through the streets and into
interiors, find the cause, fix it, and confirm with before/after screenshots.

## 4. Then keep going
Once round 5 is committed and you've given Steve the summary, go straight on: read ROUND6.md and do round 6
(the Assembly Bell jelly + the first organic tunnel). Show Steve a short plan for round 6 first, as usual.
