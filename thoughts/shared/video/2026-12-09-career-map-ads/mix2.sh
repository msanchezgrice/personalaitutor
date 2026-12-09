#!/bin/bash
# mux music onto the silent ad renders; build the film mix
cd "$(dirname "$0")"; A=../audio; A3=../audio3
mux(){ # silent out music
  local D=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$1"); local ST=$(python3 -c "print(max(0,$D-1.3))")
  ffmpeg -v error -y -i "$1" -i "$3" -filter_complex "[1:a]atrim=0:$D,afade=t=in:st=0:d=0.1,afade=t=out:st=$ST:d=1.3,loudnorm=I=-17:TP=-1.5:LRA=11[a]" -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 192k -ar 48000 -shortest -movflags +faststart "$2.tmp.mp4" && mv "$2.tmp.mp4" "$2"; }
for bg in maint claims dispatch office works; do
  mux out2/retype-$bg-story.mp4 final2/career-map-retyped-$bg-9x16.mp4 $A/music-a.mp3
  mux out2/retype-$bg-feed.mp4  final2/career-map-retyped-$bg-4x5.mp4  $A/music-a.mp3
  mux out2/photo-$bg-story.mp4  final2/career-map-photo-hook-$bg-9x16.mp4 $A/music-a.mp3
  mux out2/photo-$bg-feed.mp4   final2/career-map-photo-hook-$bg-4x5.mp4  $A/music-a.mp3
done
mux out2/product-story.mp4 final2/career-map-product-cut-9x16.mp4 $A/music-b.mp3
mux out2/product-feed.mp4  final2/career-map-product-cut-4x5.mp4  $A/music-b.mp3
mux out2/compare-story.mp4 final2/career-map-two-versions-9x16.mp4 $A/music-b.mp3
mux out2/compare-feed.mp4  final2/career-map-two-versions-4x5.mp4  $A/music-b.mp3
# film: VO at offsets, music stretched to 53.2 s and ducked
if [ -f out2/film3-wide.mp4 ]; then
ffmpeg -v error -y -i out2/film3-wide.mp4 -i $A3/music.mp3 -i $A3/t1.wav -i $A3/t2.wav -i $A3/t3.wav -i $A3/t4.wav -i $A3/t5.wav -i $A3/t6.wav -i $A3/t7.wav -i $A3/t8.wav -filter_complex "
[1:a]atempo=0.978,atrim=0:53.2,volume=0.20,afade=t=in:st=0:d=0.3,afade=t=out:st=51.2:d=2.0,aresample=48000,aformat=channel_layouts=stereo[m];
[2:a]adelay=220:all=1[v1];[3:a]adelay=10670:all=1[v2];[4:a]adelay=19760:all=1[v3];[5:a]adelay=23810:all=1[v4];[6:a]adelay=29270:all=1[v5];[7:a]adelay=34580:all=1[v6];[8:a]adelay=39720:all=1[v7];[9:a]adelay=44420:all=1[v8];
[v1][v2][v3][v4][v5][v6][v7][v8]amix=inputs=8:normalize=0,aformat=channel_layouts=stereo,volume=1.5[vo];
[m][vo]amix=inputs=2:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,atrim=0:53.2[a]" -map 0:v -map "[a]" -c:v copy -c:a aac -b:a 192k -ar 48000 -movflags +faststart final2/the-title-is-the-problem-1080p.tmp.mp4 && mv final2/the-title-is-the-problem-1080p.tmp.mp4 final2/the-title-is-the-problem-1080p.mp4
ffmpeg -v error -y -i final2/the-title-is-the-problem-1080p.mp4 -vf scale=1280:720:flags=lanczos -c:v libx264 -preset slow -crf 20 -pix_fmt yuv420p -c:a copy -movflags +faststart final2/the-title-is-the-problem-720p.tmp.mp4 && mv final2/the-title-is-the-problem-720p.tmp.mp4 final2/the-title-is-the-problem-720p.mp4
fi
ls -la final2 | awk '{print $5,$9}'
