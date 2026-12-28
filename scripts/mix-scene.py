#!/usr/bin/env python3
"""Place one generated voice file per talk cluster and mix a scene's soundtrack.

    python3 scripts/mix-scene.py --scene projects/scenes/bedroom.json --shot s01_wake \
        --lines lines.json --out /tmp/s01_voice.wav [--pitch 1.12] [--max-tempo 1.15]

lines.json is a list of {"id": "s01_01", "character": "pip", "cluster": 0, "file": "/downloads/x.wav"}.

Rules this follows, in order:
  * a line starts at the start of its talk cluster, never earlier;
  * a line that runs past its window is sped up with atempo only, capped at --max-tempo, so the
    pitch never changes; anything still too long keeps its full length and pushes the next line
    back just enough that two lines never overlap;
  * --pitch lifts pitch and formants together with asetrate and restores the tempo with atempo,
    which is how a child is made from an adult baseline without the words getting faster.
"""
import argparse
import json
import subprocess

FPS = 30


def shot_of(scene_path, shot_id):
    d = json.load(open(scene_path))
    shots = d["shots"]["shots"] if isinstance(d.get("shots"), dict) else d["shots"]
    for s in shots:
        if s.get("id") == shot_id:
            return s
    raise SystemExit(f"shot {shot_id} not in {scene_path}")


def clusters(shot, gap):
    out = {}
    for a in shot.get("actors") or []:
        cl = []
        for r in a.get("talk") or []:
            if cl and r[0] - cl[-1][1] <= gap:
                cl[-1][1] = r[1]
            else:
                cl.append([r[0], r[1]])
        if cl:
            out[a.get("character")] = cl
    return out


def duration(path):
    p = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", path],
        capture_output=True, text=True, check=True)
    return float(p.stdout.strip())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--scene", required=True)
    ap.add_argument("--shot", required=True)
    ap.add_argument("--lines", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--pitch", type=float, default=1.0)
    ap.add_argument("--max-tempo", type=float, default=1.15)
    ap.add_argument("--gap", type=int, default=12)
    ap.add_argument("--sr", type=int, default=48000)
    ap.add_argument("--tail", type=float, default=0.0, help="extra seconds after the shot, for a proof clip")
    args = ap.parse_args()

    shot = shot_of(args.scene, args.shot)
    total = shot["frames"] / FPS + args.tail
    cl = clusters(shot, args.gap)
    lines = json.load(open(args.lines))
    lines.sort(key=lambda ln: cl[ln["character"]][int(ln["cluster"])][0])

    inputs = ["-f", "lavfi", "-t", f"{total:.3f}", "-i", f"anullsrc=r={args.sr}:cl=stereo"]
    chains, labels, report = [], [], []
    prev_end = 0.0
    for i, ln in enumerate(lines, start=1):
        ch, idx, path = ln["character"], int(ln["cluster"]), ln["file"]
        if ch not in cl or idx >= len(cl[ch]):
            raise SystemExit(f"{path}: no talk cluster {idx} for {ch} in {args.shot}")
        start_f, end_f = cl[ch][idx]
        want = start_f / FPS
        window = (end_f - start_f) / FPS
        dur = duration(path)
        tempo = min(max(dur / window, 1.0), args.max_tempo) if dur > window else 1.0
        play = dur / tempo
        start = max(want, prev_end + 0.05)
        end = start + play
        prev_end = end
        inputs += ["-i", path]
        chain = ""
        if abs(args.pitch - 1.0) > 1e-6:
            chain += f"asetrate={args.sr}*{args.pitch},aresample={args.sr},atempo={1/args.pitch:.6f},"
        if abs(tempo - 1.0) > 1e-6:
            chain += f"atempo={tempo:.6f},"
        delay = int(round(start * 1000))
        chains.append(f"[{i}:a]{chain}aformat=sample_rates={args.sr}:channel_layouts=stereo,"
                      f"adelay={delay}|{delay}[v{i}]")
        labels.append(f"[v{i}]")
        report.append({"id": ln.get("id", f"line{i}"), "character": ch, "cluster": idx,
                       "window_start": round(want, 2), "window": round(window, 2),
                       "clip": round(dur, 2), "tempo": round(tempo, 3),
                       "start": round(start, 2), "end": round(end, 2),
                       "drift": round(start - want, 2), "over": round(max(0.0, play - window), 2)})

    chains.append("[0:a]" + "".join(labels) + f"amix=inputs={len(labels)+1}:normalize=0,"
                  "alimiter=limit=0.95[out]")
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", *inputs,
                    "-filter_complex", ";".join(chains), "-map", "[out]",
                    "-ar", str(args.sr), "-ac", "2", args.out], check=True)

    print(json.dumps({"out": args.out, "shot": args.shot, "seconds": round(total, 2),
                      "pitch": args.pitch, "max_tempo": args.max_tempo,
                      "lines": report,
                      "tempo_used": sum(1 for r in report if r["tempo"] > 1.0),
                      "drifted": sum(1 for r in report if r["drift"] > 0.01),
                      "last_end": report[-1]["end"] if report else 0}, indent=2))


if __name__ == "__main__":
    main()
