#!/bin/bash
# extract the chosen clips at 15 fps, full resolution
V=/root/.claude/uploads/5a0a9f1f-f398-5cb3-817c-f8c99e496e23/a62fee1f-IMG_2049.mp4
O=/tmp/claude-0/s/710641090683/scratchpad/vid/raw
mkdir -p $O
clip() { # name start end
  mkdir -p $O/$1
  ffmpeg -v error -ss $2 -to $3 -i $V -vf "fps=15" -start_number 0 $O/$1/%03d.png -y
  echo "$1 $(ls $O/$1 | wc -l)"
}
clip idle 0.0 2.0
clip side 2.3 5.6
clip catch 7.0 11.4
clip spin 29.9 39.0
clip flip 45.2 48.6
clip walk 48.6 52.7
