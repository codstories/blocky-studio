# Set: `egyptianFlat` — Egyptian apartment interior (kitchen + living room, one connected set)

Scenes 2 (morning kitchen argument), 5 (afternoon living room) and 9 (the flood reaching the flat).
Built to `docs/SET_STYLE_SPEC.md`. Source: `src/engine/sets/egyptianFlat.ts`, registered in
`src/engine/sets/index.ts` as `sets.add("egyptianFlat", ...)`.

## What is fixed

Everything in the set file. A scene builder never edits it (spec §8).

- **Shell**: one continuous tiled floor at `y = 0` for the whole flat, one ceiling at `y = 8.6`, plaster walls
  0.5 studs thick, a 0.12-stud dark skirting at the base of every wall, a cornice at the ceiling line, and a beam
  over the dividing wall. Kitchen: `x -13.6..0`, `z -11.2..0.4`. Living room: `x 0..14.2`, `z -12.6..0.4`.
  The two rooms are joined by a cased opening in the dividing wall at `x = 0`, `z -7.6..-3.0`, `7.4` studs high.
- **Openings**: kitchen window over the sink (`x -10.9..-6.2`, `y 4.9..8.2`) with frame, iron grille, sill and a
  net curtain; living-room balcony door (`x 5.8..9.4`, `0..7.2`) with a green metal frame, one leaf standing ajar,
  a balcony slab, railing and washing line, and the block of flats opposite.
- **The flat's front door** (added after the script agent asked for a corridor): a real opening cut into the
  living-room right wall at `x 14.2`, `z -2.6..0.0`, `6.5` studs high. Wooden casing standing proud of the wall, a
  shut leaf with two recessed panels, a lock plate, a handle, a chain and a peephole, a threshold, a doormat, a shoe
  rack with two pairs of shoes beside it and a switch plate. Behind the leaf is a shallow landing
  (`3.4 x 3.6`, its own lower ceiling at `7.9`, one dim bulb at intensity 14) and the stair going down away from the
  door. **There is no corridor in this set**: scenes 8a and 8c shoot from inside the living room with this door in
  frame, and the door is the flat's entrance in every living-room shot.
- **Kitchen**: counter with a real sink hole, basin, tap, dish rack, two-burner stove on the counter, gas cylinder
  on the floor with a sagging hose, fridge with door line, handle and magnets, formica table with an aluminium rim
  and three different chairs (plastic garden chair, wooden chair, metal stool), plank shelf with pots, bucket,
  broom, crate of onions, and the table clutter (tea for two, kettle, bread, matches, newspaper).
- **Living room**: three-seat sofa with three cushions, two pillows and a throw, CRT TV on a wooden stand angled
  into the room with satellite receiver and a sagging aerial, nine framed photographs on the back wall plus a wall
  clock, round mirror and coat rack on the dividing wall, patterned rug, low tabla with tea, remote, ashtray and a
  bottle, standing fan, slippers, potted plant, a cable that sags from the TV to the socket.
- **Practicals**: a pendant lamp over each table (emissive bulb and shade, cord to the ceiling).
- **Textures and materials**: all procedural, built once at build time and cached in module-level `let`s.
  Plaster 512 `noiseCanvas` + stains + hairline cracks → `reliefMaterial` `[2,2] strength 1.2 cavity 0.35
  roughness 0.9`. Floor tiles 512 `noiseCanvas` grid → `fieldFromCanvas` `[8,8] strength 1.4 cavity 0.15
  roughness 0.62`, with one row offset and 2% of the tiles missing. Wood and painted metal flat colours
  (roughness 0.9 / 0.6 + metalness 0.45). Fabric 256 `noiseCanvas` `[2,2]` roughness 1.0. Rug and photographs are
  their own small canvases.
- **Worn edges**, in the spec's order: cavity baked by `reliefMaterial`; 8-12 low-alpha grime blobs per surface;
  skirting under every wall and a dark base under every large prop; per-instance colour jitter of ±8% luminance
  (four cached variants per colour) and per-instance rotation; chipped tile corners, an offset tile row and
  missing tiles.
- **Prop tiers**: architecture (walls, openings, floor, ceiling); four kitchen furniture pieces and five living
  room pieces, each different; 14+ small objects in the kitchen and 12+ in the living room, all ≤1.2 studs across,
  placed on the surfaces the camera looks at (table, counter, fridge top, shelf, tabla, floor).

## What a scene builder may change

- **Camera**: position, target, fov (47 default), keys, shake, roll. Hero camera at `y = 4.2`.
- **Actors**: place on the returned `spots` only. Standing eye line `y = 4.6`, seated `y = 3.4`.
  Kitchen spots: `[-6.55,0,-3.05]`, `[-11.9,0,-4.2]`, `[-5.2,0,-5.2]`, `[-10.4,0,-8.2]`, `[-2.6,0,-6.6]`,
  doorway `[0,0,-5.3]`. Living room: `[10.4,0,-6.2]`, `[10.4,0,-8.4]`, `[5.6,0,-3.6]`, `[3.2,0,-9.6]`,
  `[7.4,0,-1.6]`, balcony `[6.2,0,-11.2]`, at the front door `[12.0,0,-1.3]` and `[12.8,0,0.7]`.
- **`lookOverrides`** for exposure and light intensity within ±15%.
- **Two `setParams` flags**, both default `false`:
  - `night: true` — turns on the warm practical point lights (`#ffb066`, intensity 78 / 72 / 58, distance 26-28,
    decay 2, never shadow-casting) and swaps the sky seen through the window and the balcony door to the locked
    night sky with stars and a few lit windows opposite, and brightens the TV screen. **Every night shot needs
    this flag**; the set cannot know the look.
  - `flood: <studs>` — standing water at that height (0..2.6) across both rooms: a translucent blue sheet with a
    ripple bump map, for scene 9. Pair it with the `water` vfx for movement.

## Cost (measured)

Harness: `remotion render ... --gl=swangle` (software WebGL, SwiftShader), 1920x1080, `INTERIOR_HIGHKEY`,
`shadow.extent 26`, measured back to back on the same 2-core box, timing the whole CLI run and subtracting the
1-frame run to cancel bundling and browser launch (~11.6 s):

| run | wall | net per frame |
| --- | --- | --- |
| 1 frame | 15.8 s | - |
| 8 frames | 45.1 s | **4.2 s / frame** (1 sample, static camera) |
| 1 frame, `motionBlur` forced (8 samples) | 43.5 s | ~32 s / frame (8 samples) |
| reference `fireStreet`, same harness, 1 frame | 16.5 s | ~4.9 s / frame |

So the set costs the same as the reference lantern street per frame (4.2 s vs 4.9 s on this box), which is the
comparison the budget is written against: the spec's 13.9 s for the street was measured on the 4-core CI runner,
and this box has 2 cores. Detail pass (clutter, photo wall, cables, practicals) is included in the 4.2 s figure;
it added ~0.9 s per frame over the bare shell. The 8-sample motion-blur figure is the renderer's cost, not the
set's: the street pays the same on the same box. If the film needs to cut that, reduce `samples` per shot rather
than the set.

## Deviations from the spec, and why

1. **`src/engine/sets/bedroom.ts` and `projects/sets/bedroom/hero.png` (the spec's reference implementation) are
   not in the repository** (checked `main` and all history). The set was matched to the lantern street
   (`src/engine/sets/townStreet.ts`) plus the spec text instead.
2. **`spots` are returned on the result array**, not as a bare `{ spots }` object: the engine's `SetBuilder` type
   is `(scene, params, seed) => void | Vfx[]` and `reel.ts` iterates the result (`for (const v of setFx)`), so a
   plain object would throw. The array carries `spots` as a property, which is iterable and keeps both contracts.
3. **`night` and `flood` flags** are new exposed `setParams` (spec §8 allows flags the set explicitly exposes).
   Without them a night shot would show a day sky through the openings, and scene 9 could not show water.
4. **Rug and photograph textures** are not in the spec's surface table. They are procedural canvases built the
   same way (`noiseCanvas` + drawn motifs, 512 and 96x72), roughness 1.0 and 0.85, cached once.
5. **The front door, landing and stair** are an addition to the two-room shell. The set had no entrance at all, so
   every living-room shot read as a sealed box and scene 8 had nothing to lock.
6. **Window/balcony sky** is a `MeshBasicMaterial` plane (like the existing `kitchen.ts` reference) rather than
   lit geometry, so it stays a flat, readable sky. Its night variant is the locked night-sky palette.

## Hero frames

`projects/sets/egyptian-flat/hero.json` renders both, 1920x1080, `scale: 1`:

- `hero_day_1080.png` — kitchen, `INTERIOR_HIGHKEY`, camera `[-12.9, 4.2, 4.2]` → `[-5.6, 3.2, -7.8]`, showing
  the window, counter, table and the doorway into the living room.
- `hero_night_1080.png` — living room, `NIGHT_STARS` + `night: true`, camera `[2.2, 4.2, 4.8]` →
  `[9.2, 3.2, -10.2]`, showing the photo wall, balcony door, lit TV, sofa and pendant.

Measured on the rendered frames: caption band (bottom 12%) mean luma 142 (day) / 109 (night), no light source or
bright prop in the band; top 8% mean 167 / 144, nothing face-level.
