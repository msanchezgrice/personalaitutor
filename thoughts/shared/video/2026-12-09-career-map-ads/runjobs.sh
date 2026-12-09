#!/bin/bash
cd "$(dirname "$0")"
cat jobs.txt | xargs -P 3 -L 1 bash -c 'node render.js ad2.html "$0" "$1" "$2" "$3" 30 "$4" >> render2.log 2>&1'
echo ALLDONE >> render2.log
