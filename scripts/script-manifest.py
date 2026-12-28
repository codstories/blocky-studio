#!/usr/bin/env python3
"""Turn the dialogue script into the voice/caption manifest.

    python3 scripts/script-manifest.py [--docx /downloads/<script>.docx]

Writes projects/scenes/script-dialogue.json: one entry per spoken line, in script order, with

  id        stable and meaningless, scene and line number: s02_07
  scene     1..12
  character pip | nana | mariam | am
  caption   the script's words, stage directions in brackets removed, digits kept as written
  spoken    the same words with numbers written the way they are said, for the voice engine
  window    {start, end} in seconds of film, only when the scene's window count for that character
            matches its line count exactly; null where the props cannot say where the line sits

The script is the source of truth for wording. Nothing here paraphrases it.
"""
import argparse
import json
import re
import sys
import zipfile

SPEAKER = {"الولد": "pip", "الأم": "nana", "مريم": "mariam", "العم": "am"}
# the only digits spoken inside dialogue: clock times, said the Egyptian way
SPOKEN_NUMBERS = {
    "٣:٠٣": "تلاتة وتلاتة", "٣:٠٤": "تلاتة وأربعة", "٤:٠٠": "أربعة",
    "٤:٢٠": "أربعة وعشرين", "٤:٣٨": "أربعة وتمانية وتلاتين", "٤:٤٠": "أربعة وأربعين",
    "٨:١٠": "تمانية وعشرة",
}
AR_DIGITS = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")


def paragraphs(docx):
    xml = zipfile.ZipFile(docx).read("word/document.xml").decode("utf8")
    out = []
    for p in re.findall(r"<w:p[ >].*?</w:p>", xml, flags=re.S):
        t = "".join(re.findall(r"<w:t[^>]*>(.*?)</w:t>", p, flags=re.S))
        t = re.sub(r"\s+", " ", t).strip()
        if t:
            out.append(t)
    return out


def dialogue(docx):
    lines = paragraphs(docx)
    start = next(i for i, l in enumerate(lines) if l.startswith("الجزء التاني"))
    end = next(i for i, l in enumerate(lines) if l.startswith("الجزء التالت"))
    scene_re = re.compile(r"^مشهد\s+([٠-٩0-9]+)")
    spk_re = re.compile(r"^(%s)\s*:" % "|".join(SPEAKER))
    scenes, cur = {}, None
    for l in lines[start:end]:
        m = scene_re.match(l)
        if m:
            cur = int(m.group(1).translate(AR_DIGITS))
            scenes[cur] = []
            continue
        m = spk_re.match(l)
        if m and cur is not None:
            scenes[cur].append((SPEAKER[m.group(1)], l[m.end():].strip()))
    return scenes


def clean(text):
    t = re.sub(r"\([^)]*\)", " ", text)      # stage direction in brackets
    t = re.sub(r"\s+", " ", t).strip()
    return t


def spoken_of(caption):
    out = caption
    for k, v in SPOKEN_NUMBERS.items():
        out = out.replace(k, v)
    return out


def clusters(shot, gap=12):
    out = {}
    for a in shot.get("actors") or []:
        cl = []
        for r in a.get("talk") or []:
            if cl and r[0] - cl[-1][1] <= gap:
                cl[-1][1] = r[1]
            else:
                cl.append([r[0], r[1]])
        if cl:
            out.setdefault(a["character"], []).extend(cl)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--docx", default="/downloads/الولد-اللي-بيشوف-بكرة-حوار-1986c9cc.docx")
    ap.add_argument("--film", default="projects/scenes/film.json")
    ap.add_argument("--out", default="projects/scenes/script-dialogue.json")
    args = ap.parse_args()

    scenes = dialogue(args.docx)
    film = json.load(open(args.film))
    shots = film["shots"]["shots"]
    fps = film["shots"].get("fps", 30)

    # absolute frame where each scene starts, and its per-character windows
    scene_start, windows, offset = {}, {}, 0
    for s in shots:
        m = re.match(r"s(\d+)", s["id"])
        if not m:
            offset += s["frames"]
            continue
        sc = int(m.group(1))
        scene_start.setdefault(sc, offset)
        for ch, cl in clusters(s).items():
            windows.setdefault(sc, {}).setdefault(ch, []).extend(
                [((offset + a) / fps, (offset + b) / fps) for a, b in cl])
        offset += s["frames"]

    entries = []
    for sc in sorted(scenes):
        seq = scenes[sc]                       # script order, characters interleaved
        per_char_total, per_char_seen = {}, {}
        for ch, _ in seq:
            per_char_total[ch] = per_char_total.get(ch, 0) + 1
        wins_by_char = windows.get(sc, {})
        for i, (ch, raw) in enumerate(seq, start=1):
            per_char_seen[ch] = per_char_seen.get(ch, 0) + 1
            caption = clean(raw)
            wins = wins_by_char.get(ch, [])
            w = None
            if len(wins) == per_char_total[ch]:
                a, b = wins[per_char_seen[ch] - 1]
                w = (a, b)
            entries.append({
                "id": f"s{sc:02d}_{i:02d}",
                "legacy_id": f"s{sc:02d}_{per_char_seen[ch]:02d}",
                "scene": sc, "character": ch,
                "script": raw, "caption": caption, "spoken": spoken_of(caption),
                "window_start": None if w is None else round(w[0], 3),
                "window_end": None if w is None else round(w[1], 3),
            })

    json.dump({"source": "script dialogue, part 2", "fps": fps, "lines": entries},
              open(args.out, "w"), ensure_ascii=False, indent=1)
    csv_path = args.out.replace(".json", ".csv")
    cols = ["id", "legacy_id", "scene", "character", "spoken", "caption", "script", "window_start", "window_end"]
    with open(csv_path, "w", encoding="utf-8") as f:
        f.write(",".join(cols) + "\n")
        for e in entries:
            f.write(",".join('""' if e[c] is None else str(e[c]) if isinstance(e[c], (int, float))
                             else '"' + str(e[c]).replace('"', '""') + '"' for c in cols) + "\n")
    total = len(entries)
    placed = sum(1 for e in entries if e["window_start"] is not None)
    print(f"{total} lines, {placed} placed at a mouth window, {total - placed} without one -> {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
