#!/bin/sh
# round 11 end-of-round checks, one after another (no code edits while this runs: vite would reload the page)
cd /c/Dev/jellyfish-chitin
O=shots/round11; mkdir -p $O/shadows
echo "GPU at start: $(nvidia-smi --query-gpu=clocks.gr,temperature.gpu,pstate --format=csv,noheader)" > $O/gpu.txt
node tools/motiontable.mjs > $O/motion-table.txt 2>&1
Q=high node tools/round11.mjs $O > $O/round11-log.txt 2>&1
python tools/round11-sheets.py $O >> $O/round11-log.txt 2>&1
QS=medium node tools/perf.mjs r11 > $O/perf-r11-medium.txt 2>&1
echo "GPU after perf: $(nvidia-smi --query-gpu=clocks.gr,temperature.gpu,pstate --format=csv,noheader)" >> $O/gpu.txt
node tools/doors.mjs $O/doors.png > $O/doors-log.txt 2>&1
node tools/navcheck.mjs > $O/navcheck.txt 2>&1
node tools/networkcheck.mjs $O > $O/networkcheck-log.txt 2>&1
Q=medium node tools/shadowcheck.mjs $O/shadows "" all,noao > $O/shadows/shadowcheck-medium.txt 2>&1
Q=high node tools/shadowcheck.mjs $O/shadows "" all,noao > $O/shadows/shadowcheck-high.txt 2>&1
echo "GPU at end: $(nvidia-smi --query-gpu=clocks.gr,temperature.gpu,pstate --format=csv,noheader)" >> $O/gpu.txt
echo "checks done"
