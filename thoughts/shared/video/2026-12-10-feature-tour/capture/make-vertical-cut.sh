#!/bin/sh
# Cuts the vertical's source clip from a fresh master render (run from this folder's parent).
# Usage: sh capture/make-vertical-cut.sh path/to/master-looks.mp4
ffmpeg -v error -y -i "$1" -filter_complex "[0:v]trim=0:24,setpts=PTS-STARTPTS[a];[0:v]trim=84:91.4,setpts=PTS-STARTPTS[b];[a][b]concat=n=2:v=1[c];[c]crop=1728:1080:96:0,scale=1080:-2[o]" -map "[o]" -c:v libx264 -crf 18 -pix_fmt yuv420p -an vertical/assets/vcut.mp4
