#!/bin/sh
# round 10 end-of-round checks, one after another (no code edits while this runs: vite would reload the page)
cd /c/Dev/jellyfish-chitin
O=shots/round10; mkdir -p $O/shadows
echo "GPU at start: $(nvidia-smi --query-gpu=clocks.gr,temperature.gpu --format=csv,noheader)" > $O/gpu.txt
QS=medium node tools/perf.mjs r10 > $O/perf-r10-medium.txt 2>&1
echo "GPU after perf: $(nvidia-smi --query-gpu=clocks.gr,temperature.gpu --format=csv,noheader)" >> $O/gpu.txt
Q=high node tools/round10.mjs $O > $O/shots-log.txt 2>&1
node tools/doors.mjs $O/doors.png > $O/doors-log.txt 2>&1
node tools/navcheck.mjs > $O/navcheck.txt 2>&1
node tools/networkcheck.mjs $O > $O/networkcheck-log.txt 2>&1
Q=medium node tools/shadowcheck.mjs $O/shadows "" all,noao > $O/shadows/shadowcheck-medium.txt 2>&1
Q=high node tools/shadowcheck.mjs $O/shadows "" all,noao > $O/shadows/shadowcheck-high.txt 2>&1
echo "GPU at end: $(nvidia-smi --query-gpu=clocks.gr,temperature.gpu --format=csv,noheader)" >> $O/gpu.txt
echo "checks done"
