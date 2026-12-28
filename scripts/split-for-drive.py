#!/usr/bin/env python3
"""Split a finished MP4 into parts small enough for the Drive upload tool, without re-encoding."""
import argparse
import json
import os
import subprocess


def duration(path):
    p = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of",
                        "default=nw=1:nk=1", path], capture_output=True, text=True, check=True)
    return float(p.stdout.strip())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", required=True)
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--limit-mb", type=float, default=22.0)
    ap.add_argument("--prefix", default="blocky-film")
    args = ap.parse_args()
    os.makedirs(args.out_dir, exist_ok=True)
    total = duration(args.input)
    size = os.path.getsize(args.input)
    parts = max(1, int(size / (args.limit_mb * 1024 * 1024)) + 1)
    seg = total / parts
    out = []
    for i in range(parts):
        start = i * seg
        length = min(seg, total - start)
        path = os.path.join(args.out_dir, f"{args.prefix}-part{i + 1:02d}of{parts:02d}.mp4")
        subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-ss", f"{start:.3f}",
                        "-t", f"{length:.3f}", "-i", args.input, "-c", "copy", "-avoid_negative_ts",
                        "make_zero", path], check=True)
        out.append({"file": os.path.basename(path), "start": round(start, 2),
                    "duration": round(duration(path), 2), "bytes": os.path.getsize(path)})
    print(json.dumps({"input": args.input, "total": round(total, 2), "parts": out}, indent=1))


if __name__ == "__main__":
    main()
