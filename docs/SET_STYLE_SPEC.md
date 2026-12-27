# Set style spec (locked)

Every set in the film is built to this spec so that twelve scenes cut together look like one film.
Numbers here are the contract. If a value is not here, copy it from the reference implementation.

Reference implementation: `src/engine/sets/bedroom.ts` (hero frame in `projects/sets/bedroom/hero.png`).

## 1. Engine conventions

- Units are studs. A character is 5 studs tall, the ground plane is `y = 0`, the street runs along `-Z`.
- A set is a function `(scene: THREE.Scene, params, seed)` registered in `src/engine/sets/index.ts` with
  `sets.add("<name>", ...)`. It returns a `SetResult` - `{ vfx?: Vfx[]; spots?: [number, number, number][] }` - or
  nothing at all. `spots` lists every position a scene builder may put an actor or a light on; that is the only
  placement API. The engine normalises the return shape in `setResult()` (`src/engine/sets/index.ts`), so a bare
  `Vfx[]`, a `SetResult`, and `undefined` are all accepted. Do not invent a fourth shape: if a set needs to return
  something new, it goes on `SetResult` and every set gets it.
- Frame: 1920x1080, 30 fps, vertical fov 47 by default (`Engine.makeCamera`, `src/engine/Engine.ts:55`).
- Shadows: `PCFShadowMap` only (`PCFSoftShadowMap` does not exist in this three.js build). Never set
  `renderer.shadowMap.autoUpdate = false`; it hides cast-shadow-only geometry such as hair and hats.
- A shadow box is fitted once per shot around the actor (`applyLook(scene, look, focus, extent)`), not per frame.
  `extent` 26 for interiors, 40 for the street, 70 for wide shots.
- Geometry budget: props are boxes, cylinders, cones and lathes with 4 to 12 segments. No imported models, no
  subdivisions. Detail comes from texture and small objects, never from heavy geometry: one 1080p frame must stay
  at or under 14 s on a GitHub 4-core runner (measured: `docs/SET_STYLE_SPEC.md#7`).

## 2. Textures and materials

Build every surface texture procedurally at build time, then cache it (module-level `let`), never per frame.

| surface | size | builder | repeat | material params |
| --- | --- | --- | --- | --- |
| plaster wall | 512 | `courstedStones`/`noiseCanvas` + painted stains, `reliefMaterial` | [2,2] | `strength 1.2, cavity 0.35, roughness 0.9` |
| stone/rubble wall | 512 | `courstedStones` + `reliefMaterial` | [2,2] | `strength 3, cavity 0.3, roughness 0.85` |
| floor tiles | 512 | `noiseCanvas` grid, `fieldFromCanvas` | [8,8] | `strength 1.4, cavity 0.15, roughness 0.62` |
| wood (furniture) | flat colour | none | - | `roughness 0.9`, `MeshStandardMaterial` |
| painted metal | flat colour | none | - | `roughness 0.6, metalness 0.45` |
| fabric (bedding, sofa) | 256 | `noiseCanvas` | [2,2] | `roughness 1.0` |

Worn edges and age, in this order, all cheap:
1. Cavity: raise `cavity` on `reliefMaterial` (0.3-0.4) so joints and openings go dark.
2. Stains: 6-12 low-alpha blobs (`rgba(90,70,50,0.05..0.12)`) at random sizes, painted into the same canvas.
3. Skirts: a 0.12-stud dark box at the base of every wall and under every large prop (`#" + multiplyScalar(0.55)`),
   so nothing meets the floor in a clean line.
4. Variation: per-instance colour jitter of +-8% luminance and per-instance rotation `r()*PI*2` on every prop;
   never two identical props at the same angle.
5. Edge chips: on tiles, offset one row of the grid by `r()*0.3` of a tile and skip 2% of the tiles.

## 3. Palette (locked)

Approved day look, saturated and flat:
- plaster light `#e8ddc8`, plaster worn `#c9b89c`, plaster dark `#a8957c`
- tile floor `#d9cbb2` / variation `#b8a68c` / joint `#8a7a66`
- wood `#6b4a30`, wood dark `#49321f`, painted metal `#3f6b4a`, red accent `#8a3a32`, blue `#2b3a67`
- skin/cloth and character colours come from the cast file, never from a set.
- warm lamp glow `#ffd9a0`, warm spill `rgba(255,186,110,0.55)`, lamp pool `#ffb066`
- night sky `#0a1636` top to `#1e3d70` horizon, blue ambient `#6e9cd8` over `#34364a`

## 4. Lighting rigs (locked, from `src/engine/looks/index.ts`)

Day interior - `INTERIOR_HIGHKEY`: hemi `#ffffff`/`#cfd6dd` intensity 2.6, key `#fffdf6` 1.9 from `[-0.7,0.9,0.4]`
with shadow, exposure 1.1, bloom 0.12/1.0, saturation 1.2, vignette 0.
Day exterior - `DAY_HIGHKEY`: hemi `#ffffff`/`#c8d2dc` 2.7, key `#fffdf5` 2.0 from `[-0.5,1,0.55]`, exposure 1.12,
saturation 1.22, vignette 0.
Night - `NIGHT_STARS`: sky with star field (`stars 1.0, starBright 1.0`) and a moon (`size 0.022`), hemi `#6e9cd8`
over `#34364a` at 1.75, dim cool key `#a8c4ee` 0.55, bloom 0.42/0.86, exposure 1.3, saturation 1.24, vignette 0.
Night interiors use `INTERIOR_NIGHT` (dim cool ambient, exposure 1.0, bloom threshold 1.0 so practicals glow without clipping) plus one warm point light per practical source (clock, lamp, screen):
`PointLight(#ffb066, intensity 60-130, distance 20-38, decay 2)`, never a shadow-casting point light.
A set may override lights per shot with `lookOverrides.lights` (see `projects/example-ar/final_highkey.json`, shot 3).

No vignette, no haze above density 0.0016, no tone mapping curve. The frame must stay readable at phone size.

## 5. Prop density and tiers

Three tiers, all present in every set:
- Tier 1 architecture: walls, openings, floor, ceiling/roof, stairs. Large, fixed.
- Tier 2 furniture: 2 to 5 pieces per room, each different in size and colour. Fixed.
- Tier 3 clutter: at least 8 small objects per room, at most 1.2 studs across, spread over the surfaces a camera
  looks at: cups, books, cables, a chair that does not match another, a bucket, a bag, a bottle, a rag, a bowl.
  40 to 60% of the frame's interest comes from tier 3. Place them where the camera looks, not in the corners.

Rules: nothing perfectly centred, nothing perfectly aligned to a wall, no two props of the same kind within 3 studs
unless they are a deliberate pair (two chairs at a table). Cables sag: three segments, never a straight line.

## 6. Framing and caption-safe area

- The caption sits at the bottom: baseline at `0.92 * frame height`, type about 74 px at 1080p
  (`CAPTION_TUNE` in `src/remotion/Captions.tsx`).
- Safe area: keep every character's body above `0.88 * frame height` and the face inside
  `[0.12, 0.88]` horizontally and `[0.08, 0.72]` vertically. A set must never put a bright prop or a light source
  inside the caption band (bottom 12%), and never put a face-level detail in the top 8%.
- No counters, no numbers, no badges, no UI of any kind over the picture. Story only.
- Set the eye line of a seated character at `y = 3.4` studs and a standing character's eyes at `y = 4.6`; the hero
  camera sits at `y = 4.2` unless the shot says otherwise.

## 7. Cost budget

Measured on a GitHub 4-core runner, 1920x1080, 30 fps, high-key look: 13.9 s per frame for the lantern street
before the detail pass. A set must land at or under 14 s per frame with its detail in; the film's budget is
12 scenes x ~46 s each = 556 frames, about 2.1 h of machine time, 25-35 min wall on 6 parallel jobs.
Measure before and after any detail pass and record both numbers in the set's `NOTES.md`.

## 8. What a scene builder may change, and what is fixed

Fixed: the set's geometry, its textures, the palette, the light rigs, the prop placement.
May change: camera position, target, fov and camera keys; actor placement from `spots`; `lookOverrides` for
exposure and light intensity within +-15%; per-shot `setParams` flags that the set explicitly exposes.

A builder never edits the set file. If a set needs a new exposed flag, it is added by the set owner and the spec
version bumped at the top of this file.
