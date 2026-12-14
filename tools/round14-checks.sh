#!/bin/sh
# round 14 end-of-round checks, one after another (no code edits while this runs: vite would reload the page)
cd /c/Dev/jellyfish-chitin
O=shots/round14; mkdir -p $O/shadows
V=$(grep "^medium" shots/round13/perf-r13-medium.txt | awk '{print $2}' | paste -sd, -)
echo "GPU at start: $(nvidia-smi --query-gpu=clocks.gr,temperature.gpu,pstate --format=csv,noheader)" > $O/gpu.txt
QS=medium X=nores VIEWS=$V node tools/perf.mjs r14-before > $O/perf-r14-before-medium.txt 2>&1
QS=medium VIEWS=$V node tools/perf.mjs r14 > $O/perf-r14-medium.txt 2>&1
echo "GPU after perf: $(nvidia-smi --query-gpu=clocks.gr,temperature.gpu,pstate --format=csv,noheader)" >> $O/gpu.txt
Q=medium node tools/rescost.mjs > $O/rescost-medium.txt 2>&1
node tools/residentcheck.mjs 10 > $O/residentcheck.txt 2>&1
SEED=7 node tools/residentcheck.mjs 5 > $O/residentcheck-seed7.txt 2>&1
SEED=2024 node tools/residentcheck.mjs 5 high > $O/residentcheck-seed2024-high.txt 2>&1
node tools/navcheck.mjs > $O/navcheck.txt 2>&1
node tools/doorcheck.mjs > $O/doorcheck.txt 2>&1
node tools/networkcheck.mjs $O > $O/networkcheck-log.txt 2>&1
node tools/tunnelwalk.mjs $O/walk 1 > $O/tunnelwalk-1.txt 2>&1
node tools/tunnelwalk.mjs $O/walk 9 back > $O/tunnelwalk-9-back.txt 2>&1
Q=medium node tools/shadowcheck.mjs $O/shadows "" all,noao > $O/shadows/shadowcheck-medium.txt 2>&1
Q=high node tools/shadowcheck.mjs $O/shadows "" all,noao > $O/shadows/shadowcheck-high.txt 2>&1
Q=high node tools/round14.mjs $O shots > $O/round14-log.txt 2>&1
node tools/round14.mjs $O quality >> $O/round14-log.txt 2>&1
Q=high node tools/round14.mjs $O clip >> $O/round14-log.txt 2>&1
python tools/round11-sheets.py $O >> $O/round14-log.txt 2>&1
echo "GPU at end: $(nvidia-smi --query-gpu=clocks.gr,temperature.gpu,pstate --format=csv,noheader)" >> $O/gpu.txt
echo "checks done"
