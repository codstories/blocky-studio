# Set 1 — bedroom (reference implementation)

Built to `docs/SET_STYLE_SPEC.md`. Set name: `bedroom`. Builder: `src/engine/sets/bedroom.ts`.
Hero frame: `projects/sets/bedroom/hero.json` (1920x1080, one shot, 2 frames).

## What is in it

Room 13 x 12 studs, 9 studs to the ceiling, open on the +Z side. Painted plaster walls (512 canvas, mottling,
stains, grain overlay, relief cavity 0.35), a tiled floor (8x8 grid, 2% missing tiles, offset rows), dark skirting
so nothing meets the floor in a clean line, a bed against the left wall (frame, mattress, blanket, pillow, headboard),
a desk under a window opening with a shutter ajar, a chair that does not match the desk, a wardrobe on the right wall,
a bedside table with a digital clock whose display is emissive and throws a red point light, a patterned rug,
and clutter: stacked books, a cup, a pen, a school bag, slippers, a bottle, a clothes pile, a crooked picture, and a
cable in three sagging segments.

Lighting: `NIGHT_STARS` as the base, plus a warm street lamp outside the window (90 / 26 studs) and the red clock
light (4 / 5.5). The hero shot lifts the night ambient with `lookOverrides.lights` to hemi 2.1 / key 0.9.

## What a scene builder may move

- The camera: position, target, fov, keys, shake. The room is open toward +Z, so a camera at z between 4 and 6 sees
  the bed, the desk and the window; a camera inside the room can also face the wardrobe.
- Actors: place them at the six returned `spots` positions, or anywhere on the floor that is not inside a piece of
  furniture. Seated eye line is y = 3.4, standing y = 4.6.
- Exposure and light intensity through `lookOverrides`, within +-15% of the hero values.
- `setParams`: `clock.glow` (0-2) to dim the clock, `rug` colours, `bedding` colours, and the palette keys
  (`plaster`, `tile`, `wood`, `red`, `blue`).

## What is fixed

Geometry and prop placement, the wall and floor textures, the palette, the two light rigs. Do not edit
`src/engine/sets/bedroom.ts`; ask the set owner for a new exposed flag instead.

## Cost

2-frame hero render: render job 92 s including a ~60 s build, so about 16 s per frame in a short job. A 40-frame
range is the honest measurement and is still to be run; the spec ceiling is 14 s per frame at 1080p.
