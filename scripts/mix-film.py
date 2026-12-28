#!/usr/bin/env python3
"""Mix the whole film's voice track and write the matching captions.

    python3 scripts/mix-film.py --voices /downloads/voices --manifest projects/scenes/script-dialogue.json \
        --out /tmp/film_voice.wav --ass /tmp/film.ass

Every line of the manifest is placed once, in film time:

  * a line with a mouth window starts at that window's start and never earlier;
  * a line with no window goes into the largest free gap in its own scene, in script order, so it
    never lands on top of a line that does have a mouth to match;
  * a line that runs past its window is sped up with atempo only, capped at --max-tempo, pitch
    untouched; anything still too long keeps its length and pushes the next line, never overlapping;
  * written silences are left alone: gaps are only filled, never closed, and a scene's free lines
    are spread over the slack it actually has.

Captions are written from the same placement, so the burned text always matches the audio you hear.
"""
import argparse
import json
import os
import re
import subprocess

FPS = 30
DEFAULT_PITCH = {"pip": 1.35, "mariam": 1.20, "nana": 1.0, "am": 1.0}


def duration(path):
    p = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                        "-of", "default=nw=1:nk=1", path], capture_output=True, text=True, check=True)
    return float(p.stdout.strip())


def scene_bounds(film):
    secs = {}
    off = 0
    for s in film["shots"]["shots"]:
        m = re.match(r"s(\d+)", s["id"])
        sc = int(m.group(1))
        secs.setdefault(sc, [off / FPS, 0.0])
        off += s["frames"]
        secs[sc][1] = off / FPS
    return secs


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--voices", required=True, help="folder of <id>.wav")
    ap.add_argument("--manifest", default="projects/scenes/script-dialogue.json")
    ap.add_argument("--film", default="projects/scenes/film.json")
    ap.add_argument("--out", required=True)
    ap.add_argument("--ass", default=None)
    ap.add_argument("--srt", default=None)
    ap.add_argument("--max-tempo", type=float, default=1.15)
    ap.add_argument("--min-gap", type=float, default=0.35)
    ap.add_argument("--lead-in", type=float, default=0.6)
    ap.add_argument("--sr", type=int, default=48000)
    ap.add_argument("--report", default=None)
    ap.add_argument("--ending-id", default=None, help="line that must be the last sound in the film")
    ap.add_argument("--levels", default=None, help="levels.json from scripts/voice-levels.py")
    args = ap.parse_args()

    film = json.load(open(args.film))
    total = sum(s["frames"] for s in film["shots"]["shots"]) / FPS
    bounds = scene_bounds(film)
    lines = json.load(open(args.manifest))["lines"]

    levels = json.load(open(args.levels)) if args.levels else {}
    placed, missing = [], []
    for ln in lines:
        path = os.path.join(args.voices, ln["id"] + ".wav")
        if not os.path.exists(path):
            missing.append(ln["id"])
            continue
        ln = dict(ln)
        ln["file"] = path
        ln["dur"] = duration(path)
        placed.append(ln)
    if missing:
        print(json.dumps({"missing": missing, "count": len(missing)}, indent=1))

    by_scene = {}
    for ln in placed:
        by_scene.setdefault(ln["scene"], []).append(ln)

    schedule = []
    fit = []
    for sc in sorted(by_scene):
        s0, s1 = bounds[sc]
        span = s1 - s0
        fixed = sorted([ln for ln in by_scene[sc] if ln["window_start"] is not None],
                       key=lambda l: l["window_start"])
        free = [ln for ln in by_scene[sc] if ln["window_start"] is None]
        for ln in fixed:
            win = ln["window_end"] - ln["window_start"]
            ln["tempo"] = min(ln["dur"] / win, args.max_tempo) if ln["dur"] > win else 1.0
            ln["play"] = ln["dur"] / ln["tempo"]
            ln["start"] = max(ln["window_start"], s0)
            ln["end"] = ln["start"] + ln["play"]
        fixed_play = sum(l["play"] for l in fixed)
        free_clip = sum(l["dur"] for l in free)
        available = span - args.lead_in - fixed_play
        need = (free_clip + args.min_gap * max(0, len(free) - 1) + 0.2) / available if available > 0 else 99
        scene_tempo = min(max(1.0, need), args.max_tempo)
        for ln in free:
            ln["tempo"] = scene_tempo
            ln["play"] = ln["dur"] / scene_tempo
        slack = span - args.lead_in - fixed_play - sum(l["play"] for l in free)
        gap = max(0.12, min(2.5, slack / (len(free) + 1))) if free else 0
        cursor = s0 + args.lead_in
        for ln in free:
            for a in fixed:
                if cursor < a["end"] + 0.12 and cursor + ln["play"] > a["start"]:
                    cursor = a["end"] + 0.12
            ln["start"] = cursor
            ln["end"] = ln["start"] + ln["play"]
            cursor = ln["end"] + gap
        last = max([l["end"] for l in fixed + free], default=s0)
        fit.append({"scene": sc, "span": round(span, 1), "speech": round(fixed_play + free_clip, 1),
                    "scene_tempo": round(scene_tempo, 3), "need": round(need, 3),
                    "last_end": round(last, 2), "overflow": round(max(0.0, last - s1), 2),
                    "lines": len(fixed) + len(free)})
        schedule.extend(sorted(fixed + free, key=lambda l: l["start"]))

    if args.ending_id:
        for ln in schedule:
            if ln["id"] == args.ending_id:
                ln["start"] = max(0.0, total - ln["dur"] - 0.3)
                ln["end"] = ln["start"] + ln["dur"]
    schedule.sort(key=lambda l: l["start"])
    prev = None
    for ln in schedule:
        if prev is not None and ln["start"] < prev["end"] + 0.05:
            shift = prev["end"] + 0.05 - ln["start"]
            ln["start"] += shift
            ln["end"] += shift
        prev = ln

    # atempo where a line runs past its window
    inputs = ["-f", "lavfi", "-t", f"{total:.3f}", "-i", f"anullsrc=r={args.sr}:cl=stereo"]
    chains, labels, rows = [], [], []
    for i, ln in enumerate(schedule, start=1):
        tempo = ln.get("tempo", 1.0)
        pitch = DEFAULT_PITCH.get(ln["character"], 1.0)
        inputs += ["-i", ln["file"]]
        chain = ""
        gain = 0.0
        if args.levels:
            gain = float(levels.get(ln["id"], {}).get("gain", 0.0))
            gain = max(-12.0, min(12.0, gain))
        if abs(gain) > 1e-6:
            chain += f"volume={gain}dB,"
        if abs(pitch - 1.0) > 1e-6:
            chain += f"asetrate={args.sr}*{pitch},aresample={args.sr},atempo={1/pitch:.6f},"
        if abs(tempo - 1.0) > 1e-6:
            chain += f"atempo={tempo:.6f},"
        delay = int(round(ln["start"] * 1000))
        chains.append(f"[{i}:a]{chain}aformat=sample_rates={args.sr}:channel_layouts=stereo,"
                      f"adelay={delay}|{delay}[v{i}]")
        labels.append(f"[v{i}]")
        ln["play"] = ln["dur"] / tempo
        rows.append({"id": ln["id"], "scene": ln["scene"], "character": ln["character"],
                     "start": round(ln["start"], 2), "end": round(ln["start"] + ln["play"], 2),
                     "clip": round(ln["dur"], 2), "tempo": round(tempo, 3),
                     "gain": round(gain, 1),
                     "window": None if ln["window_start"] is None else
                     [round(ln["window_start"], 2), round(ln["window_end"], 2)],
                     "text": ln["caption"]})

    chains.append("[0:a]" + "".join(labels) +
                  f"amix=inputs={len(labels)+1}:normalize=0,alimiter=limit=0.891:level=disabled[out]")
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *inputs,
                    "-filter_complex", ";".join(chains), "-map", "[out]",
                    "-ar", str(args.sr), "-ac", "2", args.out], check=True)

    stats = None
    if args.ass:
        stats = write_ass(rows, args.ass)
    if args.srt:
        write_srt(rows, args.srt)
    if args.report:
        json.dump({"total_seconds": total, "fit": fit, "captions": stats, "lines": rows,
                   "tempo_used": sum(1 for r in rows if r["tempo"] > 1.0),
                   "late": sum(1 for r in rows if r["window"] and r["start"] > r["window"][0] + 0.01)},
                  open(args.report, "w"), ensure_ascii=False, indent=1)
    print(json.dumps({"fit": fit, "out": args.out, "lines": len(rows),
                      "tempo_used": sum(1 for r in rows if r["tempo"] > 1.0),
                      "last_end": rows[-1]["end"] if rows else 0,
                      "ass": args.ass, "captions": stats}, indent=1))


def ass_time(t):
    h = int(t // 3600); m = int((t % 3600) // 60); s = t % 60
    return f"{h}:{m:02d}:{s:05.2f}"


def _font(size):
    try:
        from PIL import ImageFont
        return ImageFont.truetype(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..",
                                               "public", "fonts", "Almarai-Bold.ttf"), int(size))
    except Exception:
        return None


def caption_width(text, size):
    f = _font(size)
    if f is None:
        return len(text) * size * 0.5
    return f.getlength(text)


def fit_caption(text, max_w=1800.0, size=74.0, floor=52.0):
    """Return [(text, share, size)] so a long line is shrunk to fit, or split at word boundaries."""
    w = caption_width(text, size)
    if w <= max_w:
        return [(text, 1.0, size)]
    shrunk = size * max_w / w
    if shrunk >= floor:
        return [(text, 1.0, shrunk)]
    words, chunks, cur = text.split(" "), [], ""
    for word in words:
        trial = (cur + " " + word).strip()
        if cur and caption_width(trial, size) > max_w:
            chunks.append(cur)
            cur = word
        else:
            cur = trial
    if cur:
        chunks.append(cur)
    total = sum(len(c) for c in chunks) or 1
    return [(c, len(c) / total, size) for c in chunks]


def srt_time(t):
    h = int(t // 3600); m = int((t % 3600) // 60); s = int(t % 60); ms = int(round((t - int(t)) * 1000))
    if ms == 1000:
        s, ms = s + 1, 0
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def write_srt(rows, path):
    out, n = [], 0
    for i, r in enumerate(rows):
        text = (r["text"] or "").strip()
        if not text:
            continue
        end = rows[i + 1]["start"] - 0.02 if i + 1 < len(rows) else r["end"]
        end = max(end, r["end"])
        t = r["start"]
        pieces = fit_caption(text)
        for piece, share, _size in pieces:
            d = max(0.4, (end - t) * share) if len(pieces) > 1 else end - t
            n += 1
            out.append(f"{n}\n{srt_time(t)} --> {srt_time(t + d)}\n{piece}\n\n")
            t += d
    open(path, "w", encoding="utf-8").write("".join(out))
    return n


def write_ass(rows, path):
    head = """[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,Almarai,74,&H00FCFCFC,&H00FCFCFC,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,4.5,2.25,2,60,60,86,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    out, events, shrunk, split = [head], 0, 0, 0
    for i, r in enumerate(rows):
        text = (r["text"] or "").strip()
        if not text:
            continue
        end = rows[i + 1]["start"] - 0.02 if i + 1 < len(rows) else r["end"]
        end = max(end, r["end"])
        pieces = fit_caption(text)
        if len(pieces) > 1:
            split += 1
        elif pieces[0][2] < 73:
            shrunk += 1
        t = r["start"]
        for piece, share, size in pieces:
            d = max(0.4, (end - t) * share) if len(pieces) > 1 else end - t
            fs = "" if abs(size - 74) < 0.5 else "{\\fs%d}" % int(size)
            out.append(f"Dialogue: 0,{ass_time(t)},{ass_time(t + d)},Cap,,0,0,0,,{fs}{piece}\n")
            events += 1
            t += d
    open(path, "w", encoding="utf-8").write("".join(out))
    return {"events": events, "split": split, "shrunk": shrunk}




if __name__ == "__main__":
    main()
