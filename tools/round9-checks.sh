#!/bin/sh
# round 9 end-of-round checks, run one after another (no code edits while this runs: vite would reload the page)
cd /c/Dev/jellyfish-chitin
echo "GPU at start: $(nvidia-smi --query-gpu=clocks.gr,temperature.gpu --format=csv,noheader)" > shots/round9/gpu.txt
QS=medium node tools/perf.mjs r9 > shots/round9/perf-r9-medium.txt 2>&1
echo "GPU after perf: $(nvidia-smi --query-gpu=clocks.gr,temperature.gpu --format=csv,noheader)" >> shots/round9/gpu.txt
mkdir -p shots/round9/shadows
Q=medium node tools/shadowcheck.mjs shots/round9/shadows bazaarPlaza,teahall,tunnel4,hero,templeFloor,playPlaza,ballpit,playFrame,tunnel3 all,noao > shots/round9/shadows/shadowcheck-medium.txt 2>&1
Q=high node tools/shadowcheck.mjs shots/round9/shadows bazaarPlaza,teahall,tunnel4,hero,templeFloor,playPlaza,ballpit,playFrame,tunnel3 all,noao > shots/round9/shadows/shadowcheck-high.txt 2>&1
node tools/navcheck.mjs > shots/round9/navcheck.txt 2>&1
node tools/networkcheck.mjs shots/round9 > shots/round9/networkcheck-log.txt 2>&1
echo "checks done"
