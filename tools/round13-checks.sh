#!/bin/sh
# round 13 end-of-round checks, one after another (no code edits while this runs: vite would reload the page)
cd /c/Dev/jellyfish-chitin
O=shots/round13; mkdir -p $O/shadows
V=$(grep "^medium" shots/round12/perf-r12-medium.txt | awk '{print $2}' | paste -sd, -)
echo "GPU at start: $(nvidia-smi --query-gpu=clocks.gr,temperature.gpu,pstate --format=csv,noheader)" > $O/gpu.txt
Q=high node tools/round13.mjs $O > $O/round13-log.txt 2>&1
Q=high node tools/round13.mjs $O clip >> $O/round13-log.txt 2>&1
python tools/round11-sheets.py $O >> $O/round13-log.txt 2>&1
python tools/round13-sheet.py $O $O/drift-sheet-1.png hub plaza tunnel bellWall
python tools/round13-sheet.py $O $O/drift-sheet-2.png up down open
QS=medium VIEWS=$V node tools/perf.mjs r13 > $O/perf-r13-medium.txt 2>&1
echo "GPU after perf: $(nvidia-smi --query-gpu=clocks.gr,temperature.gpu,pstate --format=csv,noheader)" >> $O/gpu.txt
node tools/navcheck.mjs > $O/navcheck.txt 2>&1
node tools/networkcheck.mjs $O > $O/networkcheck-log.txt 2>&1
Q=medium node tools/shadowcheck.mjs $O/shadows "" all,noao > $O/shadows/shadowcheck-medium.txt 2>&1
Q=high node tools/shadowcheck.mjs $O/shadows "" all,noao > $O/shadows/shadowcheck-high.txt 2>&1
echo "GPU at end: $(nvidia-smi --query-gpu=clocks.gr,temperature.gpu,pstate --format=csv,noheader)" >> $O/gpu.txt
echo "checks done"
