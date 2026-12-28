#!/usr/bin/env python3
"""Rebuild caption timing from the mixed track when the per-line voice files are gone."""
import argparse
import json
import re
import subprocess
import sys


def detect(audio, noise="-35dB", min_sil=0.20):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-i", audio, "-af",
                        f"silencedetect=noise={noise}:d={min_sil}", "-f", "null", "-"],
                       capture_output=True, text=True).stderr
    starts = [float(m) for m in re.findall(r"silence_start: ([\d.]+)", r)]
    ends = [float(m) for m in re.findall(r"silence_end: ([\d.]+)", r)]
    return starts, ends


def speech_intervals(starts, ends, total):
    iv, cur = [], 0.0
    for s, e in zip(starts, ends):
        if s > cur:
            iv.append([cur, s])
        cur = e
    if cur < total:
        iv.append([cur, total])
    return [x for x in iv if x[1] - x[0] > 0.05]


def anchored_fit(intervals, lines, tol=1.6):
    """Match intervals to lines, using each known mouth window as an anchor where it exists."""
    iv = [list(x) for x in intervals]
    n = len(lines)
    if len(iv) != n:
        iv = fit(iv, n)
    used = [False] * len(iv)
    assigned = [None] * n
    for i, ln in enumerate(lines):
        w = ln.get("window_start")
        if w is None:
            continue
        best, bestd = None, tol
        for j in range(len(iv)):
            if used[j]:
                continue
            d = abs(iv[j][0] - w)
            if d < bestd:
                best, bestd = j, d
        if best is not None:
            assigned[i] = iv[best]
            used[best] = True
    free = [iv[j] for j in range(len(iv)) if not used[j]]
    k = 0
    for i in range(n):
        if assigned[i] is None and k < len(free):
            assigned[i] = free[k]
            k += 1
    for i in range(n):
        if assigned[i] is None:
            assigned[i] = iv[min(i, len(iv) - 1)]
    return assigned


def fit(intervals, n):
    iv = [list(x) for x in intervals]
    while len(iv) > n:
        gaps = [(iv[i + 1][0] - iv[i][1], i) for i in range(len(iv) - 1)]
        gaps.sort()
        i = gaps[0][1]
        iv[i] = [iv[i][0], iv[i + 1][1]]
        del iv[i + 1]
    while len(iv) < n:
        lengths = [(b - a, i) for i, (a, b) in enumerate(iv)]
        lengths.sort(reverse=True)
        _, i = lengths[0]
        a, b = iv[i]
        mid = (a + b) / 2
        iv[i] = [a, mid]
        iv.insert(i + 1, [mid, b])
    return iv


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--audio", required=True)
    ap.add_argument("--manifest", default="projects/scenes/script-dialogue.json")
    ap.add_argument("--film", default="projects/scenes/film.json")
    ap.add_argument("--ass", required=True)
    ap.add_argument("--srt", default=None)
    ap.add_argument("--report", default=None)
    args = ap.parse_args()

    film = json.load(open(args.film))
    fps = film["shots"].get("fps", 30)
    bounds, off = {}, 0
    for s in film["shots"]["shots"]:
        m = re.match(r"s(\d+)", s["id"])
        sc = int(m.group(1))
        bounds.setdefault(sc, [off / fps, 0.0])
        off += s["frames"]
        bounds[sc][1] = off / fps
    total = off / fps

    starts, ends = detect(args.audio)
    iv = speech_intervals(starts, ends, total)
    lines = json.load(open(args.manifest))["lines"]
    by_scene = {}
    for ln in lines:
        by_scene.setdefault(ln["scene"], []).append(ln)

    rows, drift = [], []
    for sc in sorted(by_scene):
        s0, s1 = bounds[sc]
        mine = [x for x in iv if x[0] >= s0 - 0.4 and x[1] <= s1 + 0.4]
        scene_lines = by_scene[sc]
        fitted = anchored_fit(mine, scene_lines)
        for ln, ab in zip(scene_lines, fitted):
            a, b = ab
            w = ln.get("window_start")
            if w is not None:
                a = float(w)
            rows.append({"id": ln["id"], "character": ln["character"], "start": round(a, 2),
                         "end": round(b, 2), "text": ln["caption"]})
            if ln.get("window_start") is not None:
                drift.append({"id": ln["id"], "window": ln["window_start"], "start": round(a, 2),
                              "end": round(b, 2), "drift": round(a - ln["window_start"], 2),
                              "text": ln["caption"]})
    rows.sort(key=lambda r: r["start"])

    from importlib.machinery import SourceFileLoader
    mf = SourceFileLoader("mf", "scripts/mix-film.py").load_module()
    stats = mf.write_ass(rows, args.ass)
    if args.srt:
        mf.write_srt(rows, args.srt)
    bad = [d for d in drift if abs(d["drift"]) > 0.35]
    out = {"lines": len(rows), "captions": stats, "checked": len(drift),
           "drift_over_0.35s": len(bad),
           "worst": sorted(drift, key=lambda d: -abs(d["drift"]))[:8]}
    if args.report:
        json.dump(out, open(args.report, "w"), ensure_ascii=False, indent=1)
    print(json.dumps(out, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
