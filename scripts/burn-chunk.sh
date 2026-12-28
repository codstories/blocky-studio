#!/usr/bin/env bash
# Burn captions and lay the voice on one slice of the joined picture.
set -euo pipefail
V=$1; A=$2; S=$3; START=$4; DUR=$5; OUT=$6
FONTS=$(cd "$(dirname "$0")/.." && pwd)/public/fonts
python3 - "$S" "$START" "$DUR" /tmp/chunk.ass <<'PY'
import sys
src,start,dur,dst=sys.argv[1],float(sys.argv[2]),float(sys.argv[3]),sys.argv[4]
def secs(t):
    h,m,s=t.split(':'); return int(h)*3600+int(m)*60+float(s)
def fmt(v):
    v=max(0.0,v); return "%d:%02d:%05.2f"%(int(v//3600),int((v%3600)//60),v%60)
out=[]
for line in open(src,encoding='utf-8'):
    if line.startswith('Dialogue:'):
        p=line.split(',',9)
        st,en=secs(p[1]),secs(p[2])
        if en<start or st>start+dur: continue
        out.append(','.join([p[0],fmt(st-start),fmt(en-start)]+p[3:]))
    else:
        out.append(line)
open(dst,'w',encoding='utf-8').write(''.join(out))
PY
ffmpeg -hide_banner -loglevel error -y -ss "$START" -t "$DUR" -i "$V" -ss "$START" -t "$DUR" -i "$A" \
  -vf "subtitles=/tmp/chunk.ass:fontsdir=$FONTS" \
  -c:v libx264 -preset veryfast -crf 20 -pix_fmt yuv420p -c:a aac -b:a 160k "$OUT"
ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$OUT"
