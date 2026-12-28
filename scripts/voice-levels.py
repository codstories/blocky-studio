#!/usr/bin/env python3
"""Measure each generated line so the mix can put every line at the same level.

    python3 scripts/voice-levels.py --voices /downloads/voices --out /tmp/levels.json [--target -20]

Each file is trimmed of leading and trailing silence first, because a line that starts with 300 ms
of nothing lands 300 ms late against a mouth that is already moving. The level reported is the RMS
of what is left, so a short "لأ." and a long sentence come out equally audible.
"""
import argparse
import json
import os
import re
import subprocess

TRIM = ("silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.02,"
        "areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.02,areverse")


def measure(path):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-i", path, "-af", TRIM + ",astats=metadata=1:measure_overall=RMS_level",
                        "-f", "null", "-"], capture_output=True, text=True).stderr
    m = re.search(r"RMS level dB:\s*(-?\d+\.?\d*)", r)
    d = subprocess.run(["ffmpeg", "-hide_banner", "-i", path, "-af", TRIM,
                        "-f", "null", "-"], capture_output=True, text=True).stderr
    return (float(m.group(1)) if m else None)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--voices", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--target", type=float, default=-20.0)
    args = ap.parse_args()
    out = {}
    for f in sorted(os.listdir(args.voices)):
        if not f.endswith(".wav"):
            continue
        rms = measure(os.path.join(args.voices, f))
        if rms is None or rms < -70:
            out[f[:-4]] = {"rms": rms, "gain": 0.0, "note": "silent or unmeasurable"}
            continue
        out[f[:-4]] = {"rms": round(rms, 1), "gain": round(args.target - rms, 1)}
    json.dump(out, open(args.out, "w"), ensure_ascii=False, indent=0)
    gains = [v["gain"] for v in out.values() if "note" not in v]
    print(json.dumps({"files": len(out), "gain_min": min(gains), "gain_max": max(gains),
                      "gain_median": sorted(gains)[len(gains) // 2], "target_rms": args.target}, indent=1))


if __name__ == "__main__":
    main()
