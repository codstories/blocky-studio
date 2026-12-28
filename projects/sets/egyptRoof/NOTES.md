# Set: egyptRoof — a flat Egyptian rooftop

Scenes 10, 11 and 12: the roof at 4:38, the railing giving way, the morning after.
Source: `src/engine/sets/egyptRoof.ts`, registered in `src/engine/sets/index.ts` as
`egyptRoof` (day) and `egyptRoofNight` (night). Both names build the same geometry; only the
practicals and the town windows differ.

## What is fixed

- Tier 1: the deck slab and tiled deck (26 x 18 studs, deck at `y = 0`), the parapet with its
  coping on all four sides, the iron railing on the front parapet and short returns on the two
  side walls, the stair bulkhead with its door, the water tanks on their steel frame, the
  laundry pole, the satellite dish, the town, the palms, the minaret, the sea.
- Tier 2: bulkhead, two corrugated tanks, the poly tank on the bulkhead roof, the stool.
- Tier 3: clay jar, bucket, jerrycan, gas cylinder, laundry basket, folded blanket, sack, tea
  tray with two glasses, crate of bottles, cinder block, broom, rag, coiled hose, chipped pot,
  cable clips. All under 1.2 studs across, all on surfaces the hero camera looks at.
- Textures and their parameters, the palette, the prop placement and the light rigs.

## What a scene builder may move

- Camera position, target, fov, camera keys, `lookOverrides` within +-15% exposure/intensity.
- Actors, only on the positions the set returns in `spots` (x, y, z, y = 0 on the deck):

  | # | position | use |
  | --- | --- | --- |
  | 1 | `[-1.8, 0, -6.8]` | at the railing, the sea in front of them |
  | 2 | `[1.2, 0, -3.4]` | centre deck |
  | 3 | `[-5.6, 0, -1.6]` | left of centre, clear of the hanging clothes |
  | 4 | `[5.6, 0, -1.4]` | by the bulkhead door |
  | 5 | `[-9.4, 0, -4.2]` | far corner, by the dish |
  | 6 | `[-7.6, 0, 0.4]` | between the tanks and the line |
  | 7 | `[3.4, 0, 1.6]` | by the stool |
  | 8 | `[8.0, 4.55, -0.25]` | the door bulb (a light, not an actor) |
  | 9 | `[-6.2, 4.85, -1.2]` | the cage bulb over the deck (a light) |
  | 10 | `[0, 6.4, -3.0]` | free point above the deck for a top light |

  Spot 1 is where the railing is: at `railing: "broken"` the bay in front of it is torn out,
  which is the shot in scene 11.
- Per-shot flags (the only ones the set exposes):
  - `night: boolean` — town windows glow, the door bulb and the cage bulb light up. `egyptRoofNight`
    defaults it to true.
  - `railing: "intact" | "broken"` — broken removes one bay of the front railing, bends three
    bars outward, leaves the top rail hanging and the torn bay lying on the deck with chips and
    a scuff under it.
  - `laundry: boolean` — drops the clothes from the line (the line and pole stay).
  - `deck` and `town` are merged per key but are not meant for shots: they change the set's
    footprint and the town's depth.

## Framing notes

- The open side faces `-Z`; the town roofs stand from `z = -12` to `z = -44`, tops between
  `y = -6` and `y = -1`, the sea beyond at `y = -15`.
- Hero camera used for the two frames below: `pos [1.2, 4.2, 7.8]`, `target [-0.6, 3.3, -9]`,
  fov 47. Nothing bright and no light source sits in the bottom 12% of that frame; the deck's
  near foreground is empty tile.
- A standing character's eyes are at `y = 4.6`, so the railing top (`y = 2.95`) sits at their
  chest and the town is below their eye line. The laundry line runs at `y = 5.2..5.85`, above a
  standing head at the pole and level with it at the bulkhead end.

## Cost

Measured on my own box, which is not the spec's runner: 2 vCPU, 1.9 GB, software WebGL (Chrome ANGLE/SwiftShader), 1280x720, `scale 1`, motion blur off, stage build included in the first frame.

| set | 6 frames | per frame |
| --- | --- | --- |
| `egyptRoof` (day, all detail in) | 22 s wall | ~2.8 s |
| `fireStreet` (lantern street, same box, same settings) | 24 s wall | ~3.2 s |

So the roof costs about 0.88x the lantern street on identical settings. The spec's 13.9 s/frame for the lantern street on a 4-core runner therefore puts this set at roughly 12 s/frame at 1080p on that runner, inside the 14 s ceiling, with no detail cut. This is a ratio estimate, not a measurement on the real runner: measure it there before the render pass and cut the town (3 rows to 2) if it comes in heavy.

Not measured here: 1920x1080. Chrome's GPU process was OOM-killed on this box at 1920x1080 (`GPU process exited unexpectedly: exit_code=9`, then a white or black frame), while 1280x720 renders correctly. Both hero frames below are 1280x720 for that reason. The 1920x1080 hero frames must be rendered on the real runners, where the same shot files are already set to 1920x1080.


## Hero frames

`hero_day.json` and `hero_night.json` in `projects/roof/` are the two frames I rendered and inspected (1280x720
because of the limit above; the files are set to 1920x1080 for the real runners). Camera `pos [0.2, 5.4, 9.2]`,
`target [-0.8, 2.0, -11.5]`, fov 47, `shadow: {focus [0,1,-4], extent 40}`.

What the two frames show and what I checked: the deck runs to the parapet with the blue dado and the iron railing
above it, the town roofs and the sea beyond, the tanks at the left, the laundry across the frame, the dish against
the sky, the stair door with its warm bulb at the right. Nothing floats: every prop sits on the deck, the coping or
the bulkhead roof, and every large prop has its 0.12-stud skirt. The bottom 12% is deck tile only, no bright prop
and no light source, and nothing face-level sits in the top 8%. At night the two practicals light the door wall and
the deck warm, the town goes to silhouette and the stars read.

## Deviations from `docs/SET_STYLE_SPEC.md`, with the reason

1. **Return value.** The spec says a set returns `{ spots }`. `src/engine/programs/reel.ts`
   iterates a set's return value as an array of effects (`for (const v of setFx) v.update(...)`),
   so a bare object throws on the first frame. The builder therefore returns an empty `Vfx[]`
   with the `spots` array attached to it: the engine sees no effects, and `spots` is still the
   only placement API. No engine file was edited.
2. **Sea colour.** The locked palette has no water value. The sea is the locked blue `#2b3a67`
   mixed 55% toward the locked night-ambient blue `#6e9cd8` by day, and `#1e3d70` (the locked
   night horizon) darkened 0.55 by night. No new hue enters the film.
3. **Two point lights at night** (`#ffb066`, intensity 95 / 70, distance 26 / 22, decay 2, no
   shadows). The spec's "one warm point light per practical source" is written for interiors;
   the roof has two practicals (the door bulb and the cage bulb over the deck) and each gets one.
   A shot that wants a single pool can pass `setParams: { night: false }` and add its own light
   from spot 8 or 9.
4. **The town and the sea cast no shadows** (`castShadow = false`, `receiveShadow = false`). They
   sit outside the shadow box (`extent 40`) and inside it they would cost shadow-map draws for
   detail no one can resolve at phone size.
5. **Fabric tint.** The spec's fabric texture is one 256 noise canvas at `[2,2]`, roughness 1.0.
   Each garment reuses that one texture and is tinted per instance from the palette, which is
   the spec's own variation rule (section 2.4) applied to cloth.
