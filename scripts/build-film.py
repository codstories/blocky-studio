#!/usr/bin/env python3
"""Build the film's single props file from the per-set scene files.

The renderer takes ONE props file for the Final composition, so every delivered scene file is
concatenated here in scene order. Run it after any scene file changes; it refuses to write a
film whose frame count is not the script's 18,000.

    python3 scripts/build-film.py            # writes projects/scenes/film.json
"""
import json
import sys

# scene order of «الولد اللي بيشوف بكرة»: id -> (file, expected frames)
ORDER = [
    ("s01", "projects/scenes/bedroom.json", 1200),
    ("s02", "projects/scenes/apartment/s02.json", 2100),
    ("s03", "projects/scenes/bedroom.json", 900),
    ("s04", "projects/scenes/bedroom.json", 1350),
    ("s05", "projects/scenes/apartment/s05.json", 1650),
    ("s06", "projects/scenes/s06.json", 1800),
    ("s07", "projects/scenes/bedroom.json", 1650),
    ("s08a", "projects/scenes/apartment/s08a.json", 660),
    ("s08b", "projects/scenes/bedroom.json", 720),
    ("s08c", "projects/scenes/apartment/s08c.json", 420),
    ("s09a", "projects/scenes/apartment/s09a.json", 900),
    ("s09b", "projects/scenes/s09b.json", 750),
    ("s10", "projects/scenes/s10.json", 1800),
    ("s11", "projects/scenes/s11.json", 1050),
    ("s12", "projects/scenes/s12.json", 1050),
]
TOTAL = 18000


def shots_of(path):
    d = json.load(open(path))
    inner = d["shots"] if isinstance(d.get("shots"), dict) else d
    return inner


def main():
    film_shots, cast, captions = [], None, []
    for scene, path, want in ORDER:
        inner = shots_of(path)
        for s in inner["shots"]:
            if scene == "s01" and s["id"] != "s01_wake":
                continue
            if scene == "s03" and s["id"] != "s03_tape2":
                continue
            if scene == "s04" and s["id"] != "s04_mother":
                continue
            if scene == "s07" and s["id"] != "s07_tape3":
                continue
            if scene == "s08b" and s["id"] != "s08b_lock":
                continue
            film_shots.append(s)
        cast = cast or inner.get("cast")
        captions = captions or (json.load(open(path)).get("captions") or [])
        if cast is None:
            sys.exit(f"{path}: no cast block")
    total = sum(s["frames"] for s in film_shots)
    if total != TOTAL:
        sys.exit(f"film is {total} frames, expected {TOTAL}: fix the scene files, do not patch the total")
    out = {"shots": {"fps": 30, "width": 1920, "height": 1080, "shots": film_shots, "cast": cast}, "captions": captions}
    json.dump(out, open("projects/scenes/film.json", "w"), indent=1, ensure_ascii=False)
    print(f"projects/scenes/film.json: {len(film_shots)} shots, {total} frames = {total/30:.1f} s")


if __name__ == "__main__":
    main()
