#!/usr/bin/env python3
"""Join the rendered segments, lay the voice on them and burn the captions, all in one pass.

    python3 scripts/assemble-local.py --segments /tmp/segs --voice /tmp/film_voice.wav \
        --ass /tmp/film.ass --out /tmp/film_final.mp4 [--frames 3,290,585]

Segments are seg_NN.mp4, NN the plan index. The script refuses to build anything unless the frame
counts add up to the film's total, so a missing or short segment is a stop rather than a silent gap.
"""
import argparse
import glob
import json
import os
import re
import subprocess
import sys


def probe_frames(path):
    p = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-count_frames",
                        "-show_entries", "stream=nb_read_frames", "-of", "default=nw=1:nk=1", path],
                       capture_output=True, text=True, check=True)
    return int(p.stdout.strip())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--segments", required=True)
    ap.add_argument("--voice", required=True)
    ap.add_argument("--ass", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--film", default="projects/scenes/film.json")
    ap.add_argument("--crf", default="18")
    ap.add_argument("--preset", default="medium")
    args = ap.parse_args()

    film = json.load(open(args.film))
    total = sum(s["frames"] for s in film["shots"]["shots"])
    files = glob.glob(os.path.join(args.segments, "seg_*.mp4"))
    rows = []
    for f in files:
        m = re.search(r"seg_(\d+)\.mp4$", os.path.basename(f))
        rows.append((int(m.group(1)), f, probe_frames(f)))
    rows.sort()
    missing = [i for i in range(len(rows)) if i not in [r[0] for r in rows]]
    got = sum(r[2] for r in rows)
    print(json.dumps({"segments": len(rows), "frames": got, "expected": total,
                      "missing_indices": missing,
                      "short": [(r[0], r[2]) for r in rows if r[2] < 2]}, indent=1))
    if missing or got != total:
        print("refusing to assemble: the segments do not add up", file=sys.stderr)
        return 2

    lst = os.path.join(args.segments, "list.txt")
    with open(lst, "w") as fh:
        for _, f, _ in rows:
            fh.write(f"file '{os.path.abspath(f)}'\n")
    joined = os.path.join(args.segments, "video_only.mp4")
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0",
                    "-i", lst, "-c", "copy", joined], check=True)

    fonts = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "fonts")
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", joined, "-i", args.voice,
                    "-vf", f"subtitles={args.ass}:fontsdir={fonts}",
                    "-c:v", "libx264", "-preset", args.preset, "-crf", args.crf, "-pix_fmt", "yuv420p",
                    "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", args.out],
                   check=True)
    p = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration,size",
                        "-show_entries", "stream=codec_name,width,height,nb_frames",
                        "-of", "default=nw=1", args.out], capture_output=True, text=True, check=True)
    print(p.stdout)
    return 0


if __name__ == "__main__":
    sys.exit(main())
