# Set: `stairStreet` — a narrow building stairwell and the street outside it

Scenes 6 (the boy and the old man on the stairs) and 9 (the water arriving). Built to `docs/SET_STYLE_SPEC.md`.
Source: `src/engine/sets/stairStreet.ts`, registered as `sets.add("stairStreet", ...)` in `src/engine/sets/index.ts`.

## STATUS (unfinished — read this first)

- The set builds, typechecks (`npx tsc --noEmit` clean) and renders. Both hero shots were framed and inspected at
  800x450 in this clone: the day frame is at the quality bar; the night frame is **not** (see below).
- **The 1920x1080 renders did not complete.** This machine has 2 GB of RAM; Chrome under `--gl=swangle` dies at
  1920x1080 (twice, taking the box down with it). They must be rendered on the 4-core runner or a bigger box:
  `npx remotion still src/index.ts Final out/hero_day.png --props=projects/sets/stairStreet/day.json --frame=0 --gl=swangle`
  (same for `night.json`).
- **The night hero is overexposed** in the last frame I have. The bulb was at the spec's night-interior intensity
  (95 / distance 30) and blew the shaft to white; it now runs at 34 / 22 with the bulb's `emissiveIntensity` at 1.15.
  That change is in the source but **has not been re-rendered**, so it is unverified.
- **Cost is not measured.** `NOTES.md` must carry a before/after number (§7) and it does not yet.

## What is fixed

Everything the set builds. Geometry, all textures, the palette, prop placement, the practical lights, the lettering.
A scene builder never edits the set file.

## What a scene builder may move

- Camera position, target, fov, camera keys; `lookOverrides` (exposure / light intensity within +-15%).
- Actors, from `spots` only. The set returns `{ spots }` (`[x, y, z]`, y = the surface the feet stand on):

| spot | where |
| --- | --- |
| `[-3.6, 0, 1.05]` | seated, back to the first step, facing the door (yaw 180) |
| `[-2.4, 0, -1.05]` | seated, back to the back wall, facing up the stairs (yaw 0) |
| `[-1.35, 0, 0.35]` | standing in the lobby, by the handrail |
| `[-4.85, 0, -0.45]` | standing in the lobby, by the bench |
| `[-1.2, 0, -0.6]` | standing in the street door opening |
| `[1.25, 0.14, -2.4]` | pavement, in front of the stairwell door |
| `[2.5, 0.14, -5.2]` | pavement, between the shop door and the kiosk |
| `[1.5, 0.14, -13.8]` | pavement, by the far end of the shop window |
| `[4.9, 0, -6.2]` | gutter, road level |
| `[6.4, 0, -15.0]` | road, mid street |
| `[7.2, 0, -26.5]` | road, at the harbour end, by the parapet |

Two characters cannot sit side by side in a 5.2-stud shaft: the avatar is 4 studs wide (torso 2 + arms 1 each side).
The pair spots above are staggered along Z for that reason, not for taste. A two-shot of them sitting together wants
a camera from the door side or from above, not a frontal wide.

`setParams` flags this set exposes: `seed`, `lamps` (the three warm practicals, default true), `shopSign`,
`kioskSign` (only the glyphs in the file's `FONT` exist), `dado` (`"green"` | `"red"`).

## Engine changes this set needed (two files, both backwards compatible)

1. `src/engine/sets/index.ts`: `SetBuilder` may now return `{ spots }` as the spec's §1 requires (it was `void | Vfx[]`).
2. `src/engine/programs/reel.ts`: it used to iterate the set's return value as an array of effects; it now takes an
   array as effects and reads `spots` off an object return. Every existing set behaves exactly as before.

## Deviations from the spec, and why

1. **Point lights, night:** the bulb runs at `34 / 22` and the kiosk lamp at `16 / 14`, not the §4 range of
   `60-130 / 20-38`. §4's numbers are for a room 12-16 studs across; this shaft is 5.2 studs wide with the bulb 3.5
   studs above the steps, where 95 measured as a white frame (both hero passes came back blank white). 34/22 gives
   the same illuminance at the tread as 95 gives at bedroom distance. Documented rather than silently changed.
2. **Sea colour:** the locked palette blue `#2b3a67` is the base of the water texture, lifted (`#2b3a67` x1.15 to x1.95)
   so it reads as water at 40 studs instead of ink. Nothing else in the palette was changed.
3. **Pavement height 0.14, not a real kerb.** The reel places every actor at `y = 0` (`reel.ts`, `av.root.position`),
   so a raised pavement sinks the feet. 0.14 is hidden by the shoes and the contact shadow; the kerb still reads from
   the kerb stone and the gutter channel.
4. **No `sit` clip exists** in `src/engine/anim/clips.ts`, and actors are always at y = 0, so the "sitting on the
   stairs" pair is staged on the lobby floor with the first riser behind them. The set cannot fix this; it needs a
   seated pose and a per-actor `y`.

## Structure (for the next person)

- Stairwell: interior x -5.6..-0.4, z -1.8..11.5, ceiling 10.4. Nine steps, rise 0.52, run 0.86 from z 1.5, landing at
  4.68. Walls are built as segments around two real openings (the street door, the high window), never with a decal.
- Street: pavement x 0..4 (top 0.14), road x 4..15, the stairwell building and the shop on the left (facade x = 0),
  a block row across the road from x 15.4, the street ends at a parapet at z -31 with the sea beyond.
- Tier 2 furniture: chair, stone bench, crate table (stairwell); kiosk, bench, shop fittings (street).
- Tier 3 clutter: 12 pieces inside (bucket, bottle, tin, rag over the rail, newspaper, broken tile, matchbox, sack,
  broom, sandals, wire coil, bowl), 14 outside (crates, sacks, buckets, bin, rope, basket, chair, sandals, carton,
  bottles, puddle, hoop).
