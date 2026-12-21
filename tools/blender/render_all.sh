#!/bin/bash
# Renders every reference image, then post-processes them into canvas-ready JPGs.
set -e
cd "$(dirname "$0")"
PY=${PY:-bvenv/bin/python}
SPP=${SPP:-80}
python3 render_ui.py
$PY scenes/scene_office.py  -- cam=B w=2400 h=1350 spp=$SPP
$PY scenes/scene_office.py  -- cam=E w=1920 h=1080 spp=$SPP
$PY scenes/scene_office.py  -- cam=A w=1920 h=1080 spp=$SPP
for P in P1 P2 P3; do $PY scenes/scene_office.py -- cam=$P w=1920 h=1080 spp=$SPP; done   # prologue: stairwell and flood
$PY scenes/scene_meeting.py -- w=1920 h=1080 spp=$SPP
$PY scenes/scene_street.py  -- w=1920 h=1080 spp=$SPP
python3 post.py A B C D E P
