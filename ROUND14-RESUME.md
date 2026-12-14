# Round 14: RESUME after the laptop slept (14 Dec, midday)

Round 14 (the residents) was interrupted: the laptop went to sleep around 01:40 on 14 Dec and the Claude session
f020d5dd-b4d6-45b0-8354-aa16cc8d0424 died. Steve has said "lets push on". **Continue from the work already on disk.
Do NOT discard, reset, stash or check out anything.** Nothing of round 14 is committed yet (latest commit 1b8b211, round 13).

## Standing rules (unchanged)
- Never use a skip-permissions flag (--dangerously-skip-permissions or similar).
- Give Steve a short plain-English plan of what you'll do to finish, then build.
- Commit locally only. **Never push.**
- Never touch C:\Dev\lionted-halifax-three (Hebbleford is read-only).
- Follow PERF-NOTES.md: no new real lights, shared materials only, one interior visible at a time, only the jelly
  you're in at full detail, sway in shaders, Medium under 250 draw calls and 1.5M triangles in every view.
- Keep glow subtle (round 5 shared glow levels); residents' chitin must not glow.
- No ghost shadows (re-run tools/shadowcheck.mjs).
- Tunnels stay long, see-through and swaying, with no stone floor. Don't change tunnels, doors or hub layout beyond the
  small round 14 hooks already added.

## State found (checked 14 Dec ~12:20)
Done:
- 18 models slimmed into public/models/residents/ (63.2 MB -> 18.3 MB, LODs ~7000 / 2500 / 480 tris; shots/round14/prep.txt).
- Residents code: src/residents/ (crowd.js, residents.js, walkgrid.js; all pass node --check), hooked into src/main.js,
  src/jelly.js, src/tunnel.js, tools/perf.mjs. Tools: residents-prep.mjs, rescost.mjs, residentcheck.mjs, round14.mjs, round14-checks.sh.
- README.md and ROADMAP.md already have round 14 sections (written 01:05). PERF-NOTES.md has NOT been updated yet.
- First screenshots (00:13): plaza-j1..j6, close-adult, close-young, pest-wall, hub-busy, seq-*, tunnel-walkers-*.
- perf before (residents hidden, ?nores), 72 views: max 230 calls (hatchery), max tris 1,378,190 (front), mean 7.3 ms.
- perf after (with residents), 72 views: max 231 calls (hatchery), max tris 1,380,117 (front), 0 views over budget.
  BUT mean frame time 19.3 ms vs 7.3 ms before.
- rescost-medium.txt: most views about -1.2 to +1.6 ms, but **inTunnel: on 46.25 ms vs off 19.80 ms = +26.45 ms**,
  and CPU per frame 1.8-8.1 ms.
- You diagnosed this: building the walk grids in slices still paused 10-20 ms per row. Your last edit (01:38:49,
  in src/residents/walkgrid.js) adds "yield* tick()" between lattice points so the slicing pauses between points.
  That edit was saved, but it was never tested.
- residentcheck.mjs 10 was still running and was stopped by you at ~01:34 so you could profile; residentcheck.txt only
  has "grids 6 {...}".

Not done yet:
- Re-test the walk-grid slicing fix (and the inTunnel +26 ms cost, and the general ~19 ms vs ~7 ms frame times:
  work out whether it's the residents, grid building, or the laptop/GPU state; gpu.txt showed P5 at 600-855 MHz).
- residentcheck (10 min), residentcheck seed 7 (5 min), residentcheck seed 2024 high (5 min).
- navcheck, doorcheck, tunnelwalk, networkcheck.
- shadowcheck on Medium and High with residents walking (shots/round14/shadows/ is empty; checks-log.txt is empty).
- Final shots: Low/Medium/High each, sequences, and the short clip (clip.gif); re-take earlier shots if code changed since 00:13.
- PERF-NOTES.md round 14 section (asset sizes, LOD levels, budget table before/after, frame-time cost, shadow proof).
- Commit, then shots/round14/SUMMARY.txt.

## Remaining steps
1. Check the walk-grid fix compiles and works; bring resident cost to about 1.5 ms or less in the busiest view on Medium
   (thin the residents if needed). Explain any remaining frame-time gap in PERF-NOTES.md.
2. Finish whatever else ROUND14.md asks for that isn't done.
3. Re-run all checks, e.g. with tools/round14-checks.sh (or one at a time): perf.mjs (Medium, all 72 views, before and
   after), rescost.mjs, residentcheck.mjs (all three runs), navcheck.mjs, doorcheck.mjs, tunnelwalk.mjs, networkcheck.mjs,
   shadowcheck.mjs on Medium and High. Confirm Medium stays under 250 draw calls and 1.5M triangles, residents about 1.5 ms,
   no ghost shadows, all checks pass.
4. Take screenshots into shots/round14/ and look at every one yourself; fix problems.
5. Update PERF-NOTES.md (and README/ROADMAP if anything changed).
6. Commit locally with a message starting "Round 14:". **Never push.** Do NOT commit the start-round*.cmd files or the
   tools/_probe*.mjs / tools/_*9.mjs scratch files (they were never tracked). Shots are normally not committed (none are tracked).
7. Write a plain-English summary for Steve (a non-coder) in shots/round14/SUMMARY.txt.
