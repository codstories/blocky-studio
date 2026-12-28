#!/usr/bin/env bash
# Burn the captions and lay the voice on the assembled picture, then check what came out.
#
#   scripts/finish-film.sh <assembled.mp4> <voice.wav> <captions.ass> <out.mp4>
#
# Captions go on after the mux, in one encode, so the burned text sits on the final frames and the
# audio is never re-encoded. Arabic shaping comes from libass and the Almarai file the props commit.
set -euo pipefail
PIC=${1:?assembled mp4}
VOICE=${2:?voice wav}
ASS=${3:?captions ass}
OUT=${4:?output mp4}
FONTS=$(cd "$(dirname "$0")/.." && pwd)/public/fonts

echo "== input"
ffprobe -v error -show_entries format=duration -show_entries stream=codec_type,width,height,nb_frames \
  -of default=noprint_wrappers=1 "$PIC" | sed 's/^/  /'

echo "== burn and mux"
ffmpeg -hide_banner -loglevel error -y -i "$PIC" -i "$VOICE" \
  -vf "subtitles=$ASS:fontsdir=$FONTS" \
  -c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p \
  -c:a aac -b:a 192k -shortest -movflags +faststart "$OUT"

echo "== output"
ffprobe -v error -show_entries format=duration,size -show_entries stream=codec_name,width,height,nb_frames \
  -of default=noprint_wrappers=1 "$OUT" | sed 's/^/  /'

echo "== caption check frames (one per scene head, needs the voice track's first line times)"
mkdir -p /tmp/capcheck && rm -f /tmp/capcheck/*.png
for t in 3 45 80 130 175 215 260 300 355 400 470 540 590; do
  ffmpeg -hide_banner -loglevel error -y -ss "$t" -i "$OUT" -frames:v 1 "/tmp/capcheck/t${t}.png"
done
ls /tmp/capcheck
