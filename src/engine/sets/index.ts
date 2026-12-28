// Set library: a set builds static scenery into a scene from a params object (defaults merged with per-shot overrides).
import type * as THREE from "three";
import plazaDefaults from "../../../params/plaza_defaults.json";
import { Registry } from "../core/registry";
import { buildTabletPlaza, type TabletPlazaParams } from "./tabletPlaza";
import aerialDefaults from "../../../params/aerial_defaults.json";
import { buildAerialKingdoms, type AerialParams } from "./aerialKingdoms";
import { buildTownStreet, FIRE_STREET, WATER_STREET, type TownStreetParams } from "./townStreet";
import { vfx, type Vfx } from "../vfx";
import { buildCourtyard, FIRE_COURTYARD, WATER_COURTYARD, type CourtyardParams } from "./courtyard";
import { buildVolcano, VOLCANO_DEFAULTS, type VolcanoParams } from "./volcano";
import { buildKitchen, KITCHEN_DEFAULTS, type KitchenParams } from "./kitchen";
import { buildNightField, NIGHT_FIELD_DEFAULTS, type NightFieldParams } from "./nightField";
import { buildBedroom, BEDROOM_DEFAULTS, type BedroomParams } from "./bedroom";
import { buildEgyptianFlat, EGYPTIAN_FLAT_DEFAULTS, type EgyptianFlatParams } from "./egyptianFlat";
import { buildStairStreet, STAIR_STREET_DEFAULTS, type StairStreetParams } from "./stairStreet";
import { buildEgyptRoof, ROOF_DEFAULTS, ROOF_NIGHT, type EgyptRoofParams } from "./egyptRoof";

/** a set may return effects it placed itself (e.g. flames on its fire bowls) and the positions a scene builder may
 *  put an actor or a light on. Both are optional: a set that returns nothing is valid. */
export type SetResult = { vfx?: Vfx[]; spots?: [number, number, number][] };
export type SetBuilder = (scene: THREE.Scene, params: Record<string, unknown>, seed: number) => void | Vfx[] | SetResult;

/** normalise the three accepted return shapes (nothing, a bare Vfx array, or a result object) in one place, so a set
 *  never has to invent its own convention and reel.ts never has to guess. */
export const setResult = (r: void | Vfx[] | SetResult): { vfx: Vfx[]; spots: [number, number, number][] } => {
  if (!r) return { vfx: [], spots: [] };
  if (Array.isArray(r)) {
    const legacy = r as Vfx[] & { spots?: [number, number, number][]; bowlSpots?: [number, number, number][] };
    return { vfx: r, spots: legacy.spots ?? legacy.bowlSpots ?? [] };
  }
  return { vfx: r.vfx ?? [], spots: r.spots ?? [] };
};
export const sets = new Registry<SetBuilder>("set");

sets.add("tabletPlaza", (scene, p) => buildTabletPlaza(scene, { ...(plazaDefaults as unknown as TabletPlazaParams), ...p }));
sets.add("nightField", (scene, p) => {
  const q = p as Partial<NightFieldParams>;
  buildNightField(scene, { ground: { ...NIGHT_FIELD_DEFAULTS.ground, ...q.ground }, houses: { ...NIGHT_FIELD_DEFAULTS.houses, ...q.houses }, canal: q.canal });
});
sets.add("aerialKingdoms", (scene, p) => buildAerialKingdoms(scene, { ...(aerialDefaults as unknown as AerialParams), ...p }));

const street = (base: TownStreetParams): SetBuilder => (scene, p, seed) => {
  const q = p as Partial<TownStreetParams> & { flames?: boolean };
  const params: TownStreetParams = {
    seed: q.seed ?? base.seed, ground: { ...base.ground, ...q.ground }, houses: { ...base.houses, ...q.houses },
    kerb: q.kerb === null ? null : base.kerb ? { ...base.kerb, ...q.kerb } : q.kerb ?? null,
    bowls: q.bowls === null ? null : base.bowls ? { ...base.bowls, ...q.bowls } : q.bowls ?? null,
  };
  const { bowlSpots } = buildTownStreet(scene, params);
  if (q.flames === false) return;
  return bowlSpots.map((pos, i) => {
    const f = vfx.get("flame")({ pos, size: 1.5 * (params.bowls?.scale ?? 1), light: i < 3 ? 9 : 0 }, seed + i * 17); // only the nearest bowls carry a light
    scene.add(f.object);
    return f;
  });
};
sets.add("fireStreet", street(FIRE_STREET));
sets.add("waterStreet", street(WATER_STREET));
sets.add("kitchen", (scene, p) => {
  const q = p as Partial<KitchenParams>;
  buildKitchen(scene, { ...KITCHEN_DEFAULTS, ...q, window: { ...KITCHEN_DEFAULTS.window, ...q.window }, table: q.table === null ? null : { ...KITCHEN_DEFAULTS.table!, ...q.table } });
});
sets.add("bedroom", (scene, p) => {
  const q = p as Partial<BedroomParams>;
  buildBedroom(scene, { ...BEDROOM_DEFAULTS, ...q, clock: { ...BEDROOM_DEFAULTS.clock, ...q.clock }, rug: { ...BEDROOM_DEFAULTS.rug, ...q.rug } });
});
sets.add("egyptianFlat", (scene, p, seed) => {
  const q = p as Partial<EgyptianFlatParams>;
  return buildEgyptianFlat(scene, { ...EGYPTIAN_FLAT_DEFAULTS, ...q }, seed);
});
sets.add("stairStreet", (scene, p) => buildStairStreet(scene, { ...STAIR_STREET_DEFAULTS, ...(p as Partial<StairStreetParams>) }));
sets.add("fireCourtyard", (scene, p, seed) => buildCourtyard(scene, { ...FIRE_COURTYARD, ...(p as Partial<CourtyardParams>) }, seed));
sets.add("waterCourtyard", (scene, p, seed) => buildCourtyard(scene, { ...WATER_COURTYARD, ...(p as Partial<CourtyardParams>) }, seed));
sets.add("volcano", (scene, p, seed) => {
  const q = p as Partial<VolcanoParams>;
  return buildVolcano(scene, { ...VOLCANO_DEFAULTS, ...q, houses: q.houses === null ? null : { ...VOLCANO_DEFAULTS.houses!, ...q.houses } }, seed);
});

/** the rooftop: day and night are the same geometry, only the practicals and the town windows change */
const roof = (base: EgyptRoofParams): SetBuilder => (scene, p) => {
  const q = p as Partial<EgyptRoofParams>;
  return buildEgyptRoof(scene, { ...base, ...q, deck: { ...base.deck, ...q.deck }, town: { ...base.town, ...q.town } });
};
sets.add("egyptRoof", roof(ROOF_DEFAULTS));
sets.add("egyptRoofNight", roof(ROOF_NIGHT));
