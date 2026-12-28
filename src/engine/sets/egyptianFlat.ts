// SET — Egyptian flat: a tiled kitchen and a small living room in one connected set, built for scenes 2, 5 and 9
// (the morning kitchen argument, the afternoon living room, the flood reaching the flat).
// Units are studs (1 stud = 0.35 m): a character is 5 studs tall, the floor is y = 0, the ceiling is at 8.6.
// Everything here follows docs/SET_STYLE_SPEC.md: palette, texture recipes, worn edges, prop tiers, safe area, cost.
// Scene builders never edit this file. They move the camera, place actors on the returned `spots`, and may pass the
// two flags documented in projects/sets/egyptian-flat/NOTES.md: `flood` and `lamps`.
import * as THREE from "three";
import { rng } from "../core/rng";
import { makeCanvas, noiseCanvas, scatterStrokes, toTexture } from "../tex/textures";
import { fieldFromCanvas, noiseField, reliefMaterial } from "../tex/relief";
import type { Vfx } from "../vfx";

/** the locked palette (docs/SET_STYLE_SPEC.md#3) */
export const PALETTE = {
  plaster: "#e8ddc8", plasterWorn: "#c9b89c", plasterDark: "#a8957c",
  tile: "#d9cbb2", tileVar: "#b8a68c", joint: "#8a7a66",
  wood: "#6b4a30", woodDark: "#49321f", metal: "#3f6b4a", red: "#8a3a32", blue: "#2b3a67",
  lampGlow: "#ffd9a0", lampPool: "#ffb066",
};

export type EgyptianFlatParams = {
  seed: number;
  /** depth of standing water in studs, 0 = dry floor (scene 9). 0..2.6 */
  flood: number;
  /** night shot: warm practical point lights on, and the sky through the window and the balcony door at night */
  night: boolean;
  /** where the front-door key sits: omitted = standing in the lock. A point puts it in the room, e.g. a hand in scene 8c.
   *  The point is the grip end; the key runs from there toward -x, bow outermost. */
  keyAt?: [number, number, number] | null;
  /** heading of the key in degrees, when keyAt is set: 0 keeps it pointing toward -x, as in the lock */
  keyYaw?: number;
  /** tilt of the key about its own side axis in degrees: -90 stands it upright, bow down, as a hand holds it out */
  keyTilt?: number;
};
export const EGYPTIAN_FLAT_DEFAULTS: EgyptianFlatParams = { seed: 41, flood: 0, night: false };

/** spots: every position a scene builder may put an actor or a light on. Returned on the builder's result array. */
export type EgyptianFlatResult = Vfx[] & { spots: [number, number, number][] };

// ---------------------------------------------------------------- textures (built once, cached at module level)
const shade = (hex: string, k: number) => "#" + new THREE.Color(hex).multiplyScalar(k).getHexString();

/** 6-12 low-alpha grime blobs, painted into any canvas: the second step of the worn-edge recipe */
const stains = (ctx: CanvasRenderingContext2D, r: () => number, S: number, count = 9) => {
  for (let i = 0; i < count; i++) {
    const x = r() * S, y = r() * S, rad = S * (0.05 + r() * 0.16), a = 0.05 + r() * 0.07;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, `rgba(90,70,50,${a})`);
    g.addColorStop(1, "rgba(90,70,50,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
};

/** plaster: mottled fBm, stains, hairline cracks. 512, repeat [2,2], strength 1.2, cavity 0.35, roughness 0.9 */
const plasterMaterial = () => {
  const S = 512, { canvas, ctx } = makeCanvas(S), r = rng(311);
  ctx.drawImage(noiseCanvas({ size: S, seed: 7, dark: PALETTE.plasterWorn, light: PALETTE.plaster, baseCells: 5, octaves: 5, contrast: 1.06, grain: 0.34 }), 0, 0);
  stains(ctx, r, S, 11);
  scatterStrokes(canvas, r, 34, "rgba(96,80,64,0.55)", [16, 70], [0.5, 1.5], [0.1, 0.3]); // hairline cracks
  scatterStrokes(canvas, r, 40, "rgba(255,248,232,0.35)", [8, 26], [0.6, 1.8], [0.08, 0.2]); // rubbed patches
  return reliefMaterial(canvas, fieldFromCanvas(canvas), { repeat: [2, 2], strength: 1.2, cavity: 0.35, roughness: 0.9 });
};

/** floor tiles: 8x8 grid with chips, one row knocked out of line, 2% of the tiles missing. 512, repeat [8,8] */
const floorMaterial = () => {
  const S = 512, n = 8, t = S / n, { canvas, ctx } = makeCanvas(S), r = rng(407);
  ctx.fillStyle = PALETTE.joint;
  ctx.fillRect(0, 0, S, S);
  const a = new THREE.Color(PALETTE.tileVar), b = new THREE.Color(PALETTE.tile), c = new THREE.Color();
  const offsetRow = 2 + Math.floor(r() * 5), offset = r() * 0.3 * t;
  for (let row = 0; row < n; row++)
    for (let col = -1; col < n + 1; col++) {
      if (r() < 0.02) continue; // a tile lifted out of the floor
      const x = col * t + (row === offsetRow ? offset : 0), y = row * t;
      c.copy(a).lerp(b, r());
      const g = ctx.createLinearGradient(x, y, x + t, y + t);
      g.addColorStop(0, "#" + c.clone().multiplyScalar(1.06).getHexString());
      g.addColorStop(1, "#" + c.clone().multiplyScalar(0.9).getHexString());
      ctx.fillStyle = g;
      ctx.fillRect(x + 2, y + 2, t - 4, t - 4);
      if (r() < 0.16) { // a chipped corner, joint colour showing through
        const cx = x + (r() < 0.5 ? 2 : t - 10), cy = y + (r() < 0.5 ? 2 : t - 10);
        ctx.fillStyle = PALETTE.joint;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + 9, cy + 2); ctx.lineTo(cx + 2, cy + 9); ctx.fill();
      }
    }
  ctx.globalAlpha = 0.13; ctx.drawImage(noiseCanvas({ size: S, seed: 9, dark: "#3a3028", light: "#ffffff", baseCells: 34, octaves: 4, contrast: 1.1, grain: 0.6 }), 0, 0); ctx.globalAlpha = 1;
  stains(ctx, r, S, 8);
  return reliefMaterial(canvas, fieldFromCanvas(canvas), { repeat: [8, 8], strength: 1.4, cavity: 0.15, roughness: 0.62 });
};

/** fabric: 256 fBm in one colour, repeat [2,2], roughness 1.0. Cached per colour. */
const fabrics = new Map<string, THREE.MeshStandardMaterial>();
const fabricMaterial = (color: string) => {
  const hit = fabrics.get(color);
  if (hit) return hit;
  const c = noiseCanvas({ size: 256, seed: 21, dark: shade(color, 0.78), light: shade(color, 1.14), baseCells: 26, octaves: 4, contrast: 1.1, grain: 0.5 });
  const m = new THREE.MeshStandardMaterial({ map: toTexture(c, [2, 2]), bumpMap: toTexture(c, [2, 2]), bumpScale: 0.35, roughness: 1, metalness: 0 });
  fabrics.set(color, m);
  return m;
};

/** wood and painted metal are flat colours (spec table); the material cache gives the +-8% per-instance jitter */
const flats = new Map<string, THREE.MeshStandardMaterial>();
const flatMaterial = (color: string, kind: "wood" | "metal" | "matte") => {
  const key = kind + color;
  const hit = flats.get(key);
  if (hit) return hit;
  const m = kind === "metal"
    ? new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.45 })
    : kind === "wood"
      ? new THREE.MeshStandardMaterial({ color, roughness: 0.9 })
      : new THREE.MeshStandardMaterial({ color, roughness: 0.8 });
  flats.set(key, m);
  return m;
};
/** per-instance colour jitter: +-8% luminance, one of four cached variants per colour */
const jittered = (color: string, kind: "wood" | "metal" | "matte", k: number) =>
  flatMaterial(shade(color, 0.92 + 0.055 * (k % 4)), kind);

/** the rug: red ground, blue border, cream medallion, worn patches. 512, roughness 1.0 */
const rugMaterial = () => {
  const S = 512, { canvas, ctx } = makeCanvas(S), r = rng(517);
  ctx.fillStyle = PALETTE.red; ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = PALETTE.blue;
  ctx.fillRect(0, 0, S, 54); ctx.fillRect(0, S - 54, S, 54); ctx.fillRect(0, 0, 54, S); ctx.fillRect(S - 54, 0, 54, S);
  ctx.strokeStyle = PALETTE.plaster; ctx.lineWidth = 4;
  ctx.strokeRect(34, 34, S - 68, S - 68); ctx.strokeRect(64, 64, S - 128, S - 128);
  for (let i = 0; i < 4; i++) { // corner diamonds
    const x = i % 2 ? S - 96 : 96, y = i < 2 ? 96 : S - 96;
    ctx.save(); ctx.translate(x, y); ctx.rotate(Math.PI / 4); ctx.fillStyle = PALETTE.plaster; ctx.fillRect(-22, -22, 44, 44); ctx.restore();
  }
  ctx.save(); ctx.translate(S / 2, S / 2);
  for (let i = 0; i < 8; i++) { // medallion
    ctx.rotate(Math.PI / 4); ctx.fillStyle = i % 2 ? PALETTE.blue : PALETTE.plaster;
    ctx.beginPath(); ctx.ellipse(0, 0, 120 - i * 12, 44 - i * 4, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 0.22; ctx.drawImage(noiseCanvas({ size: S, seed: 23, dark: "#2a1a14", light: "#ffffff", baseCells: 20, octaves: 4, contrast: 1.2, grain: 0.5 }), 0, 0); ctx.globalAlpha = 1;
  stains(ctx, r, S, 12);
  const m = new THREE.MeshStandardMaterial({ map: toTexture(canvas), bumpMap: toTexture(canvas), bumpScale: 0.5, roughness: 1, metalness: 0 });
  return m;
};

/** a small framed photograph: warm paper, two or three figures, a soft edge. 96x72, one canvas per photo. */
const photoCanvas = (i: number) => {
  const W = 96, H = 72, { canvas, ctx } = makeCanvas(W, H), r = rng(900 + i * 37);
  const bg = new THREE.Color(PALETTE.plasterWorn).lerp(new THREE.Color(PALETTE.blue), 0.15 + r() * 0.3);
  ctx.fillStyle = "#" + bg.getHexString(); ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = shade(PALETTE.plaster, 0.86); ctx.fillRect(0, H * 0.62, W, H * 0.38); // floor
  const n = 1 + Math.floor(r() * 3);
  for (let k = 0; k < n; k++) {
    const x = W * (0.18 + 0.64 * (n === 1 ? 0.5 : k / (n - 1))), y = H * (0.52 + r() * 0.08), s = 0.75 + r() * 0.4;
    ctx.fillStyle = "#" + new THREE.Color(PALETTE.woodDark).lerp(new THREE.Color(PALETTE.red), r()).getHexString();
    ctx.beginPath(); ctx.ellipse(x, y + 16 * s, 11 * s, 17 * s, 0, 0, Math.PI * 2); ctx.fill(); // body
    ctx.fillStyle = r() < 0.5 ? "#c99a72" : "#b98a66";
    ctx.beginPath(); ctx.arc(x, y - 4 * s, 7.5 * s, 0, Math.PI * 2); ctx.fill(); // face
    ctx.fillStyle = "#3a2a22"; // hair
    ctx.beginPath(); ctx.arc(x, y - 7 * s, 7.6 * s, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
  }
  ctx.globalAlpha = 0.12; ctx.fillStyle = "#f4e6c8"; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; // faded print
  return canvas;
};

/** the same window at night: the locked night-sky palette, stars, and a few lit windows in the block opposite */
const nightSkyCanvas = () => {
  const W = 128, H = 128, { canvas, ctx } = makeCanvas(W, H), r = rng(613);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#0a1636"); g.addColorStop(0.62, "#1e3d70"); g.addColorStop(1, "#243f6a");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) { // stars
    const x = r() * W, y = r() * H * 0.6, s2 = r() < 0.15 ? 1.4 : 0.9;
    ctx.fillStyle = `rgba(246,242,226,${0.35 + r() * 0.6})`;
    ctx.fillRect(x, y, s2, s2);
  }
  ctx.fillStyle = "#141d33"; ctx.fillRect(0, H * 0.62, W, H * 0.38); // the block opposite, in silhouette
  for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) {
    const lit = r() < 0.55;
    ctx.fillStyle = lit ? "#ffd9a0" : "#1c2740";
    ctx.fillRect(10 + i * 30, H * 0.68 + k * 22, 14, 12);
    if (lit) { ctx.fillStyle = "rgba(255,186,110,0.25)"; ctx.fillRect(7 + i * 30, H * 0.68 + k * 22 - 3, 20, 18); }
  }
  ctx.strokeStyle = "#2a3a58"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(0, H * 0.3); ctx.quadraticCurveTo(W * 0.5, H * 0.42, W, H * 0.26); ctx.stroke();
  return canvas;
};

/** sky seen through a window: warm pale day gradient, a wall of the block opposite, a wire */
const skyCanvas = () => {
  const W = 128, H = 128, { canvas, ctx } = makeCanvas(W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#cfe2f4"); g.addColorStop(0.55, "#e6eef6"); g.addColorStop(1, "#efe4cf");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#cbbfa8"; ctx.fillRect(0, H * 0.62, W, H * 0.38); // the block opposite
  ctx.fillStyle = "#b9ad96";
  for (let i = 0; i < 4; i++) for (let k = 0; k < 2; k++) ctx.fillRect(10 + i * 30, H * 0.68 + k * 22, 14, 12); // its windows
  ctx.strokeStyle = "#8a8478"; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(0, H * 0.3); ctx.quadraticCurveTo(W * 0.5, H * 0.42, W, H * 0.26); ctx.stroke(); // a wire
  return canvas;
};

// ---------------------------------------------------------------- the set
/** room boxes in studs: kitchen left of x = 0, living room right of it */
const K = { x0: -13.6, x1: 0, z0: -11.2, z1: 0.4 };
const L = { x0: 0, x1: 14.2, z0: -12.6, z1: 0.4 };
const CEIL = 8.6;
const DOOR = { z0: -7.6, z1: -3.0, top: 7.4 };         // the opening between the two rooms
const WIN = { x0: -10.9, x1: -6.2, y0: 4.9, y1: 8.2 };  // the kitchen window over the sink
const BAL = { x0: 5.8, x1: 9.4, top: 7.2 };            // the balcony door in the living room
const ENTRY = { z0: -2.6, z1: 0.0, top: 6.5 };         // the flat's front door, in the living-room right wall

let TEX: { plaster?: THREE.MeshStandardMaterial; floor?: THREE.MeshStandardMaterial; rug?: THREE.MeshStandardMaterial; sky?: THREE.Texture; nightSky?: THREE.Texture } | null = null;
const textures = () => (TEX ??= { plaster: plasterMaterial(), floor: floorMaterial(), rug: rugMaterial(), sky: toTexture(skyCanvas()), nightSky: toTexture(nightSkyCanvas()) });

export const buildEgyptianFlat = (scene: THREE.Scene, p: EgyptianFlatParams, seed = 0): EgyptianFlatResult => {
  const r = rng(p.seed + seed * 17);
  const T = textures();
  const spots: [number, number, number][] = [];
  const flood = Math.max(0, Math.min(2.6, p.flood));

  // ---- helpers --------------------------------------------------------------------------------------------
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, ry = 0) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = true; o.receiveShadow = true;
    scene.add(o); return o;
  };
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, ry = 0) =>
    mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, ry);
  const cyl = (rt: number, rb: number, h: number, seg: number, m: THREE.Material, x: number, y: number, z: number, ry = 0) =>
    mesh(new THREE.CylinderGeometry(rt, rb, h, seg), m, x, y, z, ry);
  /** the dark skirt every wall and every large prop stands on: nothing meets the floor in a clean line */
  const skirt = (w: number, d: number, color: string, x: number, z: number, ry = 0) =>
    box(w, 0.12, d, flatMaterial(shade(color, 0.55), "matte"), x, 0.06, z, ry);

  // ---- shell: one tiled floor for the whole flat, one ceiling, plaster walls with their openings --------------
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), T.floor!);
  floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -6); floor.receiveShadow = true;
  scene.add(floor);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(29.6, 14.2), flatMaterial(shade(PALETTE.plaster, 0.8), "matte"));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0.3, CEIL, -6.1); ceil.receiveShadow = true;
  scene.add(ceil);
  box(0.9, 0.5, 13.4, flatMaterial(shade(PALETTE.plaster, 0.8), "matte"), 0.1, CEIL - 0.25, -6.1); // beam over the doorway wall
  const cornice = flatMaterial(shade(PALETTE.plasterDark, 0.9), "matte");
  box(K.x1 - K.x0, 0.22, 0.18, cornice, (K.x0 + K.x1) / 2, CEIL - 0.11, K.z0 + 0.1);
  box(L.x1 - L.x0, 0.22, 0.18, cornice, (L.x0 + L.x1) / 2, CEIL - 0.11, L.z0 + 0.1);
  box(0.18, 0.22, K.z1 - K.z0, cornice, K.x0 + 0.1, CEIL - 0.11, (K.z0 + K.z1) / 2);
  box(0.18, 0.22, L.z1 - L.z0, cornice, L.x1 - 0.1, CEIL - 0.11, (L.z0 + L.z1) / 2);

  const wall = (w: number, h: number, d: number, x: number, y: number, z: number) => box(w, h, d, T.plaster!, x, y, z);
  const skirting = (w: number, d: number, x: number, z: number) => skirt(w, d, PALETTE.plasterDark, x, z);

  // kitchen: back wall with the window cut into it, left wall
  wall(WIN.x0 - K.x0 + 0.3, CEIL, 0.5, (K.x0 + WIN.x0) / 2 - 0.15, CEIL / 2, K.z0);
  wall(K.x1 - WIN.x1 + 0.3, CEIL, 0.5, (WIN.x1 + K.x1) / 2 + 0.15, CEIL / 2, K.z0);
  wall(WIN.x1 - WIN.x0, WIN.y0, 0.5, (WIN.x0 + WIN.x1) / 2, WIN.y0 / 2, K.z0);
  wall(WIN.x1 - WIN.x0, CEIL - WIN.y1, 0.5, (WIN.x0 + WIN.x1) / 2, (CEIL + WIN.y1) / 2, K.z0);
  wall(0.5, CEIL, K.z1 - K.z0, K.x0, CEIL / 2, (K.z0 + K.z1) / 2);
  skirting(WIN.x0 - K.x0, 0.14, (K.x0 + WIN.x0) / 2, K.z0 + 0.3);
  skirting(K.x1 - WIN.x1, 0.14, (WIN.x1 + K.x1) / 2, K.z0 + 0.3);
  skirting(0.14, K.z1 - K.z0, K.x0 + 0.3, (K.z0 + K.z1) / 2);

  // living room: back wall with the balcony door, right wall with the flat's front door cut into it
  wall(BAL.x0 - L.x0 + 0.3, CEIL, 0.5, (L.x0 + BAL.x0) / 2 - 0.15, CEIL / 2, L.z0);
  wall(L.x1 - BAL.x1 + 0.3, CEIL, 0.5, (BAL.x1 + L.x1) / 2 + 0.15, CEIL / 2, L.z0);
  wall(BAL.x1 - BAL.x0, CEIL - BAL.top, 0.5, (BAL.x0 + BAL.x1) / 2, (CEIL + BAL.top) / 2, L.z0);
  const eMid = (ENTRY.z0 + ENTRY.z1) / 2, eW = ENTRY.z1 - ENTRY.z0;
  wall(0.5, CEIL, ENTRY.z0 - L.z0, L.x1, CEIL / 2, (L.z0 + ENTRY.z0) / 2);
  wall(0.5, CEIL, L.z1 + 6.0 - ENTRY.z1, L.x1, CEIL / 2, (ENTRY.z1 + L.z1 + 6.0) / 2); // runs well past any camera, so no shot sees round the end of it
  wall(0.5, CEIL - ENTRY.top, eW, L.x1, (CEIL + ENTRY.top) / 2, eMid);
  skirting(BAL.x0 - L.x0, 0.14, (L.x0 + BAL.x0) / 2, L.z0 + 0.3);
  skirting(L.x1 - BAL.x1, 0.14, (BAL.x1 + L.x1) / 2, L.z0 + 0.3);
  skirting(0.14, ENTRY.z0 - L.z0, L.x1 - 0.3, (L.z0 + ENTRY.z0) / 2);
  skirting(0.14, L.z1 + 6.0 - ENTRY.z1, L.x1 - 0.3, (ENTRY.z1 + L.z1 + 6.0) / 2);

  // the wall between the rooms, with its wide cased opening
  const dz = (DOOR.z0 + DOOR.z1) / 2;
  wall(0.55, CEIL, K.z1 - DOOR.z1, 0, CEIL / 2, (DOOR.z1 + K.z1) / 2);
  wall(0.55, CEIL, DOOR.z0 - L.z0, 0, CEIL / 2, (L.z0 + DOOR.z0) / 2);
  wall(0.55, CEIL - DOOR.top, DOOR.z1 - DOOR.z0, 0, (CEIL + DOOR.top) / 2, dz);
  const casing = flatMaterial(PALETTE.wood, "wood");
  box(0.74, 0.18, DOOR.z1 - DOOR.z0 + 0.4, casing, 0, DOOR.top + 0.09, dz);
  box(0.74, DOOR.top, 0.18, casing, 0, DOOR.top / 2, DOOR.z1 + 0.09);
  box(0.74, DOOR.top, 0.18, casing, 0, DOOR.top / 2, DOOR.z0 - 0.09);

  // ---- the flat's front door: a real opening, a closed leaf with a lock, and a shallow landing with the stair beyond.
  // Scene 8 locks this door; without it every living-room shot reads as a sealed box.
  const doorWood = flatMaterial(PALETTE.wood, "wood"), doorDark = flatMaterial(shade(PALETTE.woodDark, 0.92), "wood");
  const doorMetal = flatMaterial("#3a3a42", "metal"); // dark ironmongery: the palette's green metal is the balcony's
  // casing: two jambs and a head, standing proud of the wall
  box(0.7, ENTRY.top, 0.24, doorDark, L.x1 - 0.04, ENTRY.top / 2, ENTRY.z0 - 0.12);
  box(0.7, ENTRY.top, 0.24, doorDark, L.x1 - 0.04, ENTRY.top / 2, ENTRY.z1 + 0.12);
  box(0.7, 0.26, eW + 0.48, doorDark, L.x1 - 0.04, ENTRY.top + 0.13, eMid);
  // the leaf, shut, with two recessed panels, a lock plate, a handle, a chain and a peephole
  box(0.22, ENTRY.top - 0.12, eW - 0.14, doorWood, L.x1 + 0.04, (ENTRY.top - 0.12) / 2, eMid);
  for (const py of [4.6, 2.0]) {
    box(0.05, 1.95, eW - 0.62, doorDark, L.x1 - 0.08, py, eMid);
    box(0.06, 1.75, eW - 0.82, doorWood, L.x1 - 0.1, py, eMid);
  }
  box(0.07, 0.6, 0.4, doorMetal, L.x1 - 0.13, 3.05, eMid + eW * 0.32);   // lock plate
  box(0.12, 0.13, 0.46, doorMetal, L.x1 - 0.17, 3.05, eMid + eW * 0.32); // handle
  box(0.05, 0.09, 0.42, doorMetal, L.x1 - 0.12, 4.35, eMid - eW * 0.3);  // chain
  // the key, standing in the lock: a shaft, a bit and a bow. Scene 8c is about this object.
  const brass = flatMaterial(shade(PALETTE.lampGlow, 0.78), "metal");
  const kz = eMid + eW * 0.32;
  const kp = p.keyAt ?? [L.x1, 3.05, kz];
  const keyG = new THREE.Group();
  keyG.position.set(kp[0], kp[1], kp[2]);
  keyG.rotation.y = THREE.MathUtils.degToRad(p.keyYaw ?? 0);
  keyG.rotation.z = THREE.MathUtils.degToRad(p.keyTilt ?? 0);
  scene.add(keyG);
  const kShaft = cyl(0.055, 0.055, 0.46, 6, brass, -0.36, 0, 0); kShaft.rotation.z = Math.PI / 2; keyG.add(kShaft);
  const kBow = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.038, 6, 12), brass);
  kBow.position.set(-0.66, 0, 0); kBow.castShadow = true; keyG.add(kBow); // the bow: a ring, so the key reads as a key
  const kBit = box(0.06, 0.17, 0.11, brass, -0.18, -0.10, 0); keyG.add(kBit);
  cyl(0.06, 0.06, 0.08, 8, doorMetal, L.x1 - 0.12, 5.0, eMid);           // peephole
  // threshold, doormat, a shoe rack and a switch plate
  box(1.0, 0.09, eW + 0.3, flatMaterial(shade(PALETTE.plasterDark, 0.8), "matte"), L.x1 - 0.35, 0.045, eMid);
  box(1.9, 0.07, 1.1, fabricMaterial(shade(PALETTE.red, 0.8)), L.x1 - 1.6, 0.035, eMid, 0.06);
  for (let i = 0; i < 2; i++) box(0.34, 0.26, 0.6, fabricMaterial(i ? PALETTE.blue : PALETTE.plasterWorn), L.x1 - 0.55, 0.13, eMid + (i ? 0.42 : -0.4), 0.15 + r() * 0.2); // a pair of shoes by the mat
  box(0.1, 0.42, 0.3, flatMaterial(shade(PALETTE.plaster, 1.02), "matte"), L.x1 - 0.28, 3.7, ENTRY.z0 - 0.55);
  // the landing beyond the door: a darker floor, walls, a lower ceiling, the stair going down, one dim bulb
  const landingMat = flatMaterial(shade(PALETTE.plasterWorn, 0.82), "matte");
  box(3.4, 0.1, 3.6, flatMaterial(shade(PALETTE.tileVar, 0.8), "matte"), L.x1 + 2.0, 0.05, eMid);
  box(0.4, CEIL, 3.6, landingMat, L.x1 + 3.8, CEIL / 2, eMid);                 // landing back wall
  box(3.4, CEIL, 0.4, landingMat, L.x1 + 2.0, CEIL / 2, eMid - 1.8);           // landing side walls
  box(3.4, CEIL, 0.4, landingMat, L.x1 + 2.0, CEIL / 2, eMid + 1.8);
  box(3.6, 0.3, 4.0, flatMaterial(shade(PALETTE.plasterWorn, 0.7), "matte"), L.x1 + 2.0, 7.9, eMid); // lower ceiling
  for (let i = 0; i < 5; i++) { // the stair going down away from the door
    const sx = L.x1 + 3.6 - i * 0.0, sy = -0.55 * (i + 1);
    box(0.55, 0.22, 2.6, flatMaterial(shade(PALETTE.tileVar, 0.72 - i * 0.05), "matte"), L.x1 + 0.9 + i * 0.55, sy + 0.11, eMid + 0.2);
  }
  const landingBulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), new THREE.MeshStandardMaterial({ color: PALETTE.lampGlow, emissive: new THREE.Color(PALETTE.lampGlow), emissiveIntensity: 1.4, roughness: 0.6 }));
  landingBulb.position.set(L.x1 + 2.4, 7.3, eMid); scene.add(landingBulb);
  const landingLight = new THREE.PointLight(new THREE.Color(PALETTE.lampPool), 14, 11, 2);
  landingLight.position.set(L.x1 + 2.2, 6.9, eMid); scene.add(landingLight);
  spots.push([L.x1 - 2.2, 0, eMid], [L.x1 - 1.4, 0, eMid + 2.0]);

  // outside the kitchen window: sky, the block opposite, frame, grille, sill, a net curtain
  const skyTex = p.night ? T.nightSky! : T.sky!;
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(26, 14), new THREE.MeshBasicMaterial({ map: skyTex, fog: false }));
  sky.position.set(-8.5, 6.2, K.z0 - 2.4);
  scene.add(sky);
  const frameMat = flatMaterial(PALETTE.plasterWorn, "matte");
  box(WIN.x1 - WIN.x0 + 0.4, 0.28, 0.34, frameMat, (WIN.x0 + WIN.x1) / 2, WIN.y0 + 0.1, K.z0 + 0.16);
  box(WIN.x1 - WIN.x0 + 0.2, 0.22, 0.3, frameMat, (WIN.x0 + WIN.x1) / 2, WIN.y1 - 0.05, K.z0 + 0.14);
  box(0.22, WIN.y1 - WIN.y0, 0.3, frameMat, WIN.x0 + 0.1, (WIN.y0 + WIN.y1) / 2, K.z0 + 0.14);
  box(0.22, WIN.y1 - WIN.y0, 0.3, frameMat, WIN.x1 - 0.1, (WIN.y0 + WIN.y1) / 2, K.z0 + 0.14);
  box(0.16, WIN.y1 - WIN.y0, 0.26, frameMat, (WIN.x0 + WIN.x1) / 2, (WIN.y0 + WIN.y1) / 2, K.z0 + 0.14);
  box(WIN.x1 - WIN.x0, 0.14, 0.24, frameMat, (WIN.x0 + WIN.x1) / 2, WIN.y0 + (WIN.y1 - WIN.y0) * 0.52, K.z0 + 0.14);
  const grille = flatMaterial(shade(PALETTE.woodDark, 0.75), "metal");
  for (let i = 0; i < 4; i++) box(0.09, WIN.y1 - WIN.y0 - 0.2, 0.09, grille, WIN.x0 + 0.55 + i * 1.35, (WIN.y0 + WIN.y1) / 2, K.z0 + 0.36);
  box(WIN.x1 - WIN.x0 - 0.3, 0.09, 0.09, grille, (WIN.x0 + WIN.x1) / 2, WIN.y0 + (WIN.y1 - WIN.y0) * 0.45, K.z0 + 0.36);
  cyl(0.07, 0.07, WIN.x1 - WIN.x0 + 1.2, 6, flatMaterial(shade(PALETTE.woodDark, 1.1), "metal"), (WIN.x0 + WIN.x1) / 2, WIN.y1 + 0.45, K.z0 + 0.55);
  const netCurtain = fabricMaterial(shade(PALETTE.plaster, 0.82));
  for (let i = 0; i < 3; i++) box(0.44, WIN.y1 - WIN.y0 - 0.3, 0.24 + r() * 0.12, netCurtain, WIN.x1 - 0.45 - i * 0.42, (WIN.y0 + WIN.y1) / 2 - 0.1, K.z0 + 0.62 + r() * 0.1);

  // the balcony door: green metal frame, panes, one leaf ajar, the balcony and the block across the street
  const balSky = new THREE.Mesh(new THREE.PlaneGeometry(24, 14), new THREE.MeshBasicMaterial({ map: skyTex, fog: false }));
  balSky.position.set((BAL.x0 + BAL.x1) / 2, 4.4, L.z0 - 2.6);
  scene.add(balSky);
  const bframe = flatMaterial(PALETTE.metal, "metal");
  box(BAL.x1 - BAL.x0 + 0.3, 0.3, 0.36, bframe, (BAL.x0 + BAL.x1) / 2, BAL.top - 0.1, L.z0 + 0.16);
  box(0.24, BAL.top, 0.32, bframe, BAL.x0 + 0.1, BAL.top / 2, L.z0 + 0.14);
  box(0.24, BAL.top, 0.32, bframe, BAL.x1 - 0.1, BAL.top / 2, L.z0 + 0.14);
  box(0.16, BAL.top, 0.28, bframe, (BAL.x0 + BAL.x1) / 2 + 0.1, BAL.top / 2, L.z0 + 0.14);
  for (const y of [2.4, 4.8]) box(BAL.x1 - BAL.x0, 0.14, 0.28, bframe, (BAL.x0 + BAL.x1) / 2, y, L.z0 + 0.14);
  const leaf = new THREE.Group();
  const leafW = (BAL.x1 - BAL.x0) / 2 - 0.16;
  const glass = new THREE.MeshStandardMaterial({ color: "#dfeaf4", transparent: true, opacity: 0.16, roughness: 0.1, metalness: 0 });
  const addLeaf = (w: number, h: number, d: number, x: number, y: number, z: number, m: THREE.Material = bframe) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; leaf.add(o);
  };
  addLeaf(leafW, 0.14, 0.22, leafW / 2, 0.6, 0); addLeaf(leafW, 0.14, 0.22, leafW / 2, BAL.top - 0.7, 0);
  addLeaf(0.14, BAL.top - 1.3, 0.22, 0.07, BAL.top / 2 - 0.05, 0); addLeaf(0.14, BAL.top - 1.3, 0.22, leafW - 0.07, BAL.top / 2 - 0.05, 0);
  addLeaf(leafW, 0.12, 0.2, leafW / 2, BAL.top * 0.5, 0);
  addLeaf(leafW - 0.1, BAL.top - 1.4, 0.05, leafW / 2, BAL.top / 2, 0.02, glass);
  leaf.position.set((BAL.x0 + BAL.x1) / 2 + 0.1, 0, L.z0 + 0.2);
  leaf.rotation.y = -0.38;
  scene.add(leaf);
  box(BAL.x1 - BAL.x0 + 1.2, 0.3, 2.2, flatMaterial(shade(PALETTE.plasterDark, 0.95), "matte"), (BAL.x0 + BAL.x1) / 2, 0.15, L.z0 - 1.1);
  const rail = flatMaterial(shade(PALETTE.metal, 0.85), "metal");
  box(BAL.x1 - BAL.x0 + 1.2, 0.12, 0.12, rail, (BAL.x0 + BAL.x1) / 2, 2.5, L.z0 - 2.1);
  for (let i = 0; i <= 8; i++) box(0.1, 2.2, 0.1, rail, BAL.x0 - 0.5 + i * ((BAL.x1 - BAL.x0 + 1) / 8), 1.35, L.z0 - 2.1);
  box(20, 12, 0.4, flatMaterial(shade(PALETTE.plasterWorn, p.night ? 0.34 : 0.82), "matte"), 4, 6, L.z0 - 7.5);
  const wash = fabricMaterial(PALETTE.plaster);
  for (let i = 0; i < 2; i++) box(1.4, 1.7 + r() * 0.4, 0.06, wash, BAL.x0 + 0.9 + i * 2.2, 3.9, L.z0 - 2.05);
  box(BAL.x1 - BAL.x0 + 1.4, 0.05, 0.05, rail, (BAL.x0 + BAL.x1) / 2, 4.85, L.z0 - 2.05);

  // ---- shared prop materials (flat colours, +-8% jitter variants) -------------------------------------------
  const wood = flatMaterial(PALETTE.wood, "wood"), woodDark = flatMaterial(PALETTE.woodDark, "wood");
  const greenMetal = flatMaterial(PALETTE.metal, "metal"), chrome = flatMaterial(shade(PALETTE.plasterWorn, 0.72), "metal");
  const formica = new THREE.MeshStandardMaterial({ color: shade(PALETTE.plasterWorn, 1.02), roughness: 0.42, metalness: 0.04 });
  const white = flatMaterial(shade(PALETTE.plaster, 1.02), "matte"), redMat = flatMaterial(PALETTE.red, "matte");
  const blueMat = flatMaterial(PALETTE.blue, "matte"), darkMat = flatMaterial(shade(PALETTE.woodDark, 0.7), "matte");
  /** a lathe bowl: the one curved prop shape the spec allows */
  const bowl = (rad: number, h: number, m: THREE.Material, x: number, y: number, z: number, ry = 0) => {
    const pts = [new THREE.Vector2(0.02, 0), new THREE.Vector2(rad * 0.55, 0), new THREE.Vector2(rad * 0.92, h * 0.4), new THREE.Vector2(rad, h * 0.72), new THREE.Vector2(rad * 0.94, h)];
    const o = new THREE.Mesh(new THREE.LatheGeometry(pts, 10), m);
    o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = true; o.receiveShadow = true; scene.add(o); return o;
  };
  /** a tea glass on its saucer: the glass, the amber tea inside it, the rim and a spoon - at phone size the amber
   * is what says "tea", a plain cylinder says nothing */
  const teaMat = flatMaterial("#a85c16", "matte"), rimMat = flatMaterial("#efe7d8", "matte");
  const cup = (x: number, z: number, y: number, m: THREE.Material) => {
    cyl(0.34, 0.3, 0.06, 8, white, x, y + 0.03, z);                                   // saucer
    cyl(0.2, 0.16, 0.36, 10, m, x, y + 0.24, z);                                      // the glass
    cyl(0.178, 0.15, 0.3, 10, teaMat, x, y + 0.23, z);                                // the tea
    cyl(0.205, 0.205, 0.03, 10, rimMat, x, y + 0.42, z);                              // the rim
    box(0.045, 0.02, 0.44, chrome, x + 0.24, y + 0.07, z, 0.35);                      // the spoon
  };

  // ---- kitchen furniture: counter with the sink, stove, fridge, formica table, three chairs ------------------
  const cTop = 2.6;                                    // counter height
  const counter = (x0: number, x1: number) => {
    box(x1 - x0, cTop - 0.12, 2.25, woodDark, (x0 + x1) / 2, (cTop - 0.12) / 2 + 0.12, -10.07);
    for (let i = 0; i < Math.floor((x1 - x0) / 1.9); i++) { // doors, each a touch out of line
      const x = x0 + 0.95 + i * 1.9;
      box(1.7, 2.0, 0.1, jittered(PALETTE.wood, "wood", i), x, 1.25, -8.99, (r() - 0.5) * 0.03);
      box(0.1, 0.1, 0.12, chrome, x + 0.6, 1.9, -8.93);
    }
    skirt(x1 - x0, 2.2, PALETTE.woodDark, (x0 + x1) / 2, -10.07);
  };
  counter(-11.9, -4.3);
  // the counter top, built in four slabs so the sink is a real hole
  const topY = cTop + 0.12;
  box(1.5, 0.25, 2.25, formica, -11.15, topY, -10.07);
  box(3.7, 0.25, 2.25, formica, -6.15, topY, -10.07);
  box(2.4, 0.25, 0.7, formica, -9.2, topY, -10.72);
  box(2.4, 0.25, 0.7, formica, -9.2, topY, -9.42);
  box(2.3, 0.55, 1.5, flatMaterial(shade(PALETTE.plasterWorn, 0.6), "metal"), -9.2, cTop - 0.2, -10.07); // the basin
  cyl(0.09, 0.09, 1.1, 6, chrome, -9.2, topY + 0.65, -10.6);
  const arm = cyl(0.07, 0.07, 0.7, 6, chrome, -9.2, topY + 1.15, -10.35); arm.rotation.x = Math.PI / 2;
  cyl(0.11, 0.06, 0.16, 6, chrome, -9.2, topY + 1.1, -10.02);
  // the dish rack, plates upright and a cup draining beside them
  const rackX = -7.4, rackZ = -10.1;
  for (const dz2 of [-0.55, 0.55]) box(1.5, 0.06, 0.06, chrome, rackX, topY + 0.35, rackZ + dz2);
  for (const dx2 of [-0.7, 0, 0.7]) box(0.06, 0.34, 1.1, chrome, rackX + dx2, topY + 0.18, rackZ);
  for (let i = 0; i < 4; i++) {
    const pl = cyl(0.52, 0.52, 0.06, 10, jittered(PALETTE.plaster, "matte", i), rackX - 0.55 + i * 0.34, topY + 0.55, rackZ + 0.1);
    pl.rotation.x = Math.PI / 2; pl.rotation.z = 0.06 * (i - 1.5);
  }
  // two-burner gas stove on the counter's right end, its cylinder on the floor beside it
  box(1.8, 0.6, 1.5, white, -5.35, topY + 0.3, -10.1);
  box(1.72, 0.1, 1.42, chrome, -5.35, topY + 0.64, -10.1);
  for (const [bx, bz] of [[-5.75, -10.1], [-4.95, -10.1]]) {
    cyl(0.34, 0.3, 0.12, 10, darkMat, bx, topY + 0.7, bz);
    cyl(0.16, 0.16, 0.05, 8, chrome, bx, topY + 0.78, bz);
    for (const a of [0, 1]) box(0.7, 0.05, 0.05, chrome, bx, topY + 0.76, bz, a * Math.PI / 2);
  }
  for (const kx of [-5.85, -5.35, -4.85]) cyl(0.11, 0.11, 0.1, 8, darkMat, kx, topY + 0.28, -9.36).rotation.x = Math.PI / 2;
  const cylinderAt = (-4.85);
  cyl(0.55, 0.58, 2.5, 12, redMat, cylinderAt, 1.25, -8.3);
  cyl(0.3, 0.55, 0.45, 12, redMat, cylinderAt, 2.7, -8.3);
  cyl(0.12, 0.12, 0.3, 6, chrome, cylinderAt, 3.05, -8.3);
  skirt(1.1, 1.1, PALETTE.red, cylinderAt, -8.3);
  { // the hose: three segments, sagging, from the valve up to the stove's side
    const a = new THREE.Vector3(cylinderAt, 3.15, -8.3), b = new THREE.Vector3(-4.6, 3.0, -9.4), mid = a.clone().lerp(b, 0.5); mid.y -= 0.45;
    const seg = (p0: THREE.Vector3, p1: THREE.Vector3) => {
      const d = new THREE.Vector3().subVectors(p1, p0), len = d.length();
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, len, 5), darkMat);
      m.position.copy(p0).addScaledVector(d, 0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      m.castShadow = true; scene.add(m);
    };
    seg(a, mid); seg(mid, b);
  }
  // the fridge, its door ajar a finger's width, magnets and the things kept on top of it
  box(2.3, 4.9, 1.9, flatMaterial(shade(PALETTE.plaster, 0.99), "matte"), -2.75, 2.45, -10.25, 0.02);
  box(2.22, 2.75, 0.1, flatMaterial(shade(PALETTE.plaster, 1.03), "matte"), -2.75, 1.5, -9.29, 0.02);
  box(2.22, 1.45, 0.1, flatMaterial(shade(PALETTE.plaster, 1.03), "matte"), -2.75, 4.05, -9.29, 0.02);
  box(2.26, 0.12, 0.12, flatMaterial(shade(PALETTE.plaster, 0.8), "matte"), -2.75, 3.3, -9.28);
  cyl(0.07, 0.07, 0.9, 6, chrome, -1.8, 2.5, -9.2);
  box(0.34, 0.34, 0.06, blueMat, -3.5, 2.9, -9.22, 0.2);
  box(0.26, 0.26, 0.06, redMat, -3.0, 1.9, -9.22, -0.3);
  skirt(2.4, 2.0, PALETTE.plaster, -2.75, -10.25);
  bowl(0.8, 0.5, jittered(PALETTE.plasterWorn, "matte", 1), -3.3, 4.9, -10.3);
  box(0.9, 0.5, 0.7, jittered(PALETTE.wood, "wood", 2), -2.2, 5.15, -10.6, 0.4);
  const bag = box(0.85, 0.7, 0.6, flatMaterial(shade(PALETTE.plaster, 0.92), "matte"), -1.9, 5.2, -9.7, 0.9);
  bag.rotation.z = 0.12;
  // the formica table: laminate top with an aluminium edge, tubular legs, and its clutter
  const TB = { x: -8.5, z: -5.4, w: 5.9, d: 3.0, h: 2.15, ry: 0.1 };
  const tableTop = box(TB.w, 0.16, TB.d, formica, TB.x, TB.h + 0.08, TB.z, TB.ry);
  { const rimY = TB.h + 0.11, cr = Math.cos(TB.ry), sr = Math.sin(TB.ry);
    box(TB.w + 0.08, 0.09, 0.08, chrome, TB.x - sr * (TB.d / 2), rimY, TB.z - cr * (TB.d / 2), TB.ry);
    box(TB.w + 0.08, 0.09, 0.08, chrome, TB.x + sr * (TB.d / 2), rimY, TB.z + cr * (TB.d / 2), TB.ry);
    box(0.08, 0.09, TB.d, chrome, TB.x - cr * (TB.w / 2), rimY, TB.z + sr * (TB.w / 2), TB.ry);
    box(0.08, 0.09, TB.d, chrome, TB.x + cr * (TB.w / 2), rimY, TB.z - sr * (TB.w / 2), TB.ry); }
  const tb = new THREE.Group();
  for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, TB.h, 8), greenMetal);
    leg.position.set(lx * (TB.w / 2 - 0.45), TB.h / 2, lz * (TB.d / 2 - 0.4));
    leg.rotation.z = -lx * 0.03; leg.rotation.x = lz * 0.03; leg.castShadow = true;
    tb.add(leg);
  }
  const brace = new THREE.Mesh(new THREE.BoxGeometry(TB.w - 1.2, 0.12, 0.12), greenMetal);
  brace.position.y = 0.7; tb.add(brace);
  tb.position.set(TB.x, 0, TB.z); tb.rotation.y = TB.ry; scene.add(tb);
  skirt(TB.w - 0.6, TB.d - 0.6, PALETTE.wood, TB.x, TB.z, TB.ry);
  // table clutter: tea for two, a kettle, bread, matches, a newspaper
  cup(-10.3, -6.0, TB.h + 0.16, white);
  cup(-9.9, -5.75, TB.h + 0.16, jittered(PALETTE.plaster, "matte", 2));
  cyl(0.55, 0.62, 0.9, 10, jittered(PALETTE.metal, "metal", 1), -7.2, TB.h + 0.61, -6.2);
  cyl(0.5, 0.5, 0.08, 10, chrome, -7.2, TB.h + 1.1, -6.2);
  const spout = cyl(0.1, 0.13, 0.7, 6, greenMetal, -6.6, TB.h + 0.95, -6.35); spout.rotation.z = -0.9;
  box(0.5, 0.1, 0.12, darkMat, -7.75, TB.h + 1.02, -6.2);
  cyl(0.72, 0.72, 0.06, 12, jittered(PALETTE.plaster, "matte", 3), -9.6, TB.h + 0.19, -4.5, 0.3);
  // three baladi loaves: a domed crust with a darker top, not flat white discs
  for (let i = 0; i < 3; i++) {
    const bx = -9.85 + i * 0.52, bz = -4.6 + (i % 2) * 0.3, ry = r() * 1.2;
    const g = new THREE.SphereGeometry(0.46, 10, 6); g.scale(1, 0.36, 0.94);
    const loaf = new THREE.Mesh(g, flatMaterial(shade("#c9924e", 0.95 + r() * 0.12), "matte"));
    loaf.position.set(bx, TB.h + 0.3, bz); loaf.rotation.y = ry; loaf.castShadow = true; loaf.receiveShadow = true; scene.add(loaf);
    const topG = new THREE.SphereGeometry(0.38, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.5); topG.scale(1, 0.24, 0.94);
    const top = new THREE.Mesh(topG, flatMaterial(shade("#9c5f28", 1), "matte"));
    top.position.set(bx, TB.h + 0.34, bz); top.rotation.y = ry; top.castShadow = true; scene.add(top);
  }
  box(0.5, 0.1, 0.3, redMat, -7.9, TB.h + 0.2, -4.6, 0.7);
  box(0.95, 0.05, 0.7, flatMaterial(shade(PALETTE.plaster, 0.8), "matte"), -10.3, TB.h + 0.19, -4.3, -0.5);
  // three chairs, none alike: a white plastic garden chair, a wooden chair, a metal stool
  const plasticChair = (x: number, z: number, ry: number) => {
    const g = new THREE.Group(), pl = flatMaterial(shade(PALETTE.plaster, 0.93), "matte");
    const add = (w: number, h: number, d: number, px: number, py: number, pz: number, rx = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), pl); m.position.set(px, py, pz); m.rotation.x = rx; m.castShadow = true; m.receiveShadow = true; g.add(m);
    };
    add(2.2, 0.18, 2.1, 0, 1.35, 0);
    for (const sx of [-0.75, -0.25, 0.25, 0.75]) add(0.3, 2.0, 0.14, sx, 2.35, -1.0, -0.12);
    add(2.2, 0.4, 0.16, 0, 3.4, -1.14, -0.12);
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(0.2, 1.35, 0.2, lx * 0.95, 0.67, lz * 0.9);
    g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g);
  };
  plasticChair(-6.55, -3.05, Math.PI + 0.5);
  { // wooden chair, its back a little loose
    const g = new THREE.Group(), wm = jittered(PALETTE.wood, "wood", 3);
    const add = (w: number, h: number, d: number, px: number, py: number, pz: number, rx = 0, rz = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wm); m.position.set(px, py, pz); m.rotation.x = rx; m.rotation.z = rz; m.castShadow = true; m.receiveShadow = true; g.add(m);
    };
    add(1.9, 0.16, 1.9, 0, 1.3, 0);
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(0.18, 1.3, 0.18, lx * 0.8, 0.65, lz * 0.8);
    add(0.18, 1.7, 0.18, -0.8, 2.2, -0.85, -0.06); add(0.18, 1.7, 0.18, 0.8, 2.2, -0.85, 0.03);
    add(1.75, 0.5, 0.14, 0, 2.9, -0.88, -0.02);
    g.position.set(-10.7, 0, -7.75); g.rotation.y = -0.12; scene.add(g);
  }
  { // metal stool, paint worn off the seat
    cyl(0.72, 0.68, 0.12, 10, jittered(PALETTE.metal, "metal", 2), -4.75, 1.62, -4.7);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      const leg = cyl(0.08, 0.08, 1.7, 6, jittered(PALETTE.metal, "metal", 1), -4.75 + Math.cos(a) * 0.5, 0.8, -4.7 + Math.sin(a) * 0.5);
      leg.rotation.z = -Math.cos(a) * 0.16; leg.rotation.x = Math.sin(a) * 0.16;
    }
  }
  // the left wall: a plank shelf with pots, a bucket, a broom, a crate of onions
  box(2.8, 0.14, 1.3, wood, -12.85, 4.4, -8.6, 0.02);
  for (const bz of [-1, 1]) box(0.14, 0.5, 0.14, darkMat, -13.35, 4.15, -8.6 + bz * 1.1);
  cyl(0.55, 0.5, 0.9, 10, jittered(PALETTE.metal, "metal", 3), -12.9, 4.9, -9.2);
  bowl(0.62, 0.45, flatMaterial(shade(PALETTE.plasterWorn, 1.0), "matte"), -12.7, 4.48, -8.1);
  cyl(0.5, 0.5, 0.45, 10, chrome, -12.95, 4.7, -7.5);
  cyl(0.62, 0.55, 1.5, 10, jittered(PALETTE.blue, "matte", 1), -12.9, 0.75, -2.6);
  const broomHandle = cyl(0.08, 0.08, 5.2, 6, wood, -13.2, 2.6, -1.2); broomHandle.rotation.x = 0.16;
  box(0.7, 0.9, 0.18, jittered(PALETTE.woodDark, "wood", 1), -13.05, 0.45, -0.82, 0.3);
  box(1.3, 1.0, 1.1, jittered(PALETTE.woodDark, "wood", 2), -12.7, 0.5, -6.7, 0.4);
  for (let i = 0; i < 3; i++) bowl(0.28, 0.24, jittered(PALETTE.plasterWorn, "matte", i), -12.55 + i * 0.4, 1.0, -6.5 + (i % 2) * 0.35, i);
  spots.push([-6.55, 0, -3.05], [-11.9, 0, -4.2], [-5.2, 0, -5.2], [-10.4, 0, -8.2], [-2.6, 0, -6.6], [0, 0, -5.3]);

  // ---- living room: rug, sofa, TV on its stand, the photo wall, the tabla, a fan ----------------------------
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 5.8), T.rug!);
  rug.rotation.x = -Math.PI / 2; rug.rotation.z = 0.07; rug.position.set(7.0, 0.02, -6.2); rug.receiveShadow = true;
  scene.add(rug);
  // sofa: cheap, low, three cushions, one arm sagging; a throw over the back
  const sofaFabric = fabricMaterial("#3f4e58"); // muted slate, not the palette's saturated blue: the sofa was the loudest thing in the room
  const SX = 12.8, SZ = -6.2;
  box(2.2, 0.9, 6.0, sofaFabric, SX, 0.55, SZ);
  for (let i = 0; i < 3; i++) {
    box(1.95, 0.42, 1.85, sofaFabric, SX - 0.1, 1.2, SZ - 1.95 + i * 1.95, (r() - 0.5) * 0.03);
    const back = box(0.55, 1.35, 1.8, sofaFabric, SX + 0.78, 2.0, SZ - 1.95 + i * 1.95, (r() - 0.5) * 0.04);
    back.rotation.z = -0.07;
  }
  box(2.25, 1.45, 0.7, sofaFabric, SX, 1.05, SZ - 2.95);
  box(2.25, 1.45, 0.7, sofaFabric, SX, 1.05, SZ + 2.95);
  const throwCloth = box(0.45, 2.0, 1.5, fabricMaterial(PALETTE.red), SX + 0.78, 2.05, SZ + 1.7, 0.08);
  throwCloth.rotation.z = 0.1;
  skirt(2.3, 6.1, PALETTE.blue, SX, SZ);
  for (const [pz, col] of [[SZ - 1.9, PALETTE.red], [SZ + 1.1, PALETTE.plasterWorn]] as const) {
    const pil = box(0.35, 1.0, 1.0, fabricMaterial(col), SX + 0.5, 1.9, pz, 0.2); pil.rotation.z = -0.22;
  }
  // the TV: a 90s CRT on a wooden stand in the far corner, angled into the room, its screen the cool light
  const tv = new THREE.Group();
  const tvAdd = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, ry = 0) => {
    const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = true; o.receiveShadow = true; tv.add(o); return o;
  };
  tvAdd(new THREE.BoxGeometry(2.6, 1.4, 1.4), woodDark, 0, 0.7, 0);
  tvAdd(new THREE.BoxGeometry(2.7, 0.1, 1.5), wood, 0, 1.45, 0);
  for (const dx of [-0.65, 0.65]) tvAdd(new THREE.BoxGeometry(1.1, 0.95, 0.08), jittered(PALETTE.wood, "wood", 1), dx, 0.6, 0.72);
  for (const dx of [-0.5, 0.5]) tvAdd(new THREE.BoxGeometry(0.12, 0.1, 0.12), chrome, dx, 0.95, 0.76);
  tvAdd(new THREE.BoxGeometry(2.0, 1.85, 1.5), flatMaterial(shade(PALETTE.woodDark, 1.2), "matte"), 0, 2.42, -0.15);
  tvAdd(new THREE.BoxGeometry(1.75, 1.5, 0.1), flatMaterial("#1b1f2a", "matte"), -0.05, 2.45, 0.61);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.3), new THREE.MeshStandardMaterial({
    color: "#26303f", emissive: new THREE.Color("#93b0e0"), emissiveIntensity: p.night ? 0.32 : 0.18, roughness: 0.25,
  }));
  screen.position.set(-0.05, 2.45, 0.67); tv.add(screen);
  for (let i = 0; i < 3; i++) tvAdd(new THREE.CylinderGeometry(0.08, 0.08, 0.1, 6), chrome, 0.78, 1.95 + i * 0.28, 0.64).rotation.x = Math.PI / 2;
  tvAdd(new THREE.BoxGeometry(0.9, 0.35, 0.7), flatMaterial(shade(PALETTE.woodDark, 1.0), "matte"), -0.6, 1.68, -0.1); // satellite receiver
  tvAdd(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 4), darkMat, -0.6, 1.95, 0.28).rotation.z = 0.4;               // its aerial
  tv.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
  tv.position.set(11.9, 0, -11.5); tv.rotation.y = -0.38; scene.add(tv);
  skirt(2.7, 1.5, PALETTE.woodDark, 11.9, -11.5, -0.38);
  // the photo wall: nine frames, one crooked, a clock beside them
  const photoMats = Array.from({ length: 9 }, (_, i) => new THREE.MeshStandardMaterial({ map: toTexture(photoCanvas(i)), roughness: 0.85 }));
  for (let i = 0; i < 9; i++) {
    const gx = i % 3, gy = Math.floor(i / 3);
    const px = 1.9 + gx * 1.35, py = 5.9 - gy * 1.25;
    const w = 1.05 + (i % 2) * 0.12, h = 0.85 + ((i + 1) % 2) * 0.1;
    const f = box(w, h, 0.1, i === 4 ? jittered(PALETTE.metal, "metal", 2) : jittered(PALETTE.woodDark, "wood", i), px, py, L.z0 + 0.3, (r() - 0.5) * 0.06);
    f.rotation.z = i === 7 ? 0.07 : 0;
    const p = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.16, h - 0.16), photoMats[i]);
    p.position.set(px, py, L.z0 + 0.36); p.rotation.z = f.rotation.z; scene.add(p);
  }
  const clockBody = cyl(0.62, 0.62, 0.14, 12, jittered(PALETTE.metal, "metal", 1), 0.32, 6.5, -10.3);
  clockBody.rotation.z = Math.PI / 2;
  const clockFace = new THREE.Mesh(new THREE.CircleGeometry(0.54, 12), flatMaterial(shade(PALETTE.plaster, 1.0), "matte"));
  clockFace.rotation.y = Math.PI / 2; clockFace.position.set(0.4, 6.5, -10.3); scene.add(clockFace);
  const hand = (len: number, ang: number) => { const m = box(0.03, len, 0.06, darkMat, 0.42, 6.5 + Math.cos(ang) * len / 2, -10.3 + Math.sin(ang) * len / 2); m.rotation.x = ang; };
  hand(0.34, 0.6); hand(0.24, -1.9);
  // a mirror and a coat rack on the dividing wall, so the wall the camera passes is not blank
  const mirror = cyl(0.95, 0.95, 0.12, 12, jittered(PALETTE.woodDark, "wood", 2), 0.35, 5.5, -1.9);
  mirror.rotation.z = Math.PI / 2;
  const mirrorGlass = new THREE.Mesh(new THREE.CircleGeometry(0.82, 12), new THREE.MeshStandardMaterial({ color: "#9aa8b4", roughness: 0.12, metalness: 0.6 }));
  mirrorGlass.rotation.y = Math.PI / 2; mirrorGlass.position.set(0.43, 5.5, -1.9); scene.add(mirrorGlass);
  { const g = new THREE.Group(), pm = jittered(PALETTE.wood, "wood", 1);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 5.6, 6), pm); pole.position.y = 2.8; g.add(pole);
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4; const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.5, 5), pm); peg.position.set(Math.cos(a) * 0.25, 5.0 - i * 0.5, Math.sin(a) * 0.25); peg.rotation.z = Math.cos(a) * 0.9; g.add(peg); }
    const coat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.95, 0.18), fabricMaterial(shade(PALETTE.blue, 1.25))); coat.position.set(0.26, 4.42, 0.05); coat.rotation.z = 0.06; g.add(coat);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.6, 0.14), fabricMaterial(shade(PALETTE.blue, 1.1))); sleeve.position.set(0.1, 4.2, 0.16); sleeve.rotation.z = -0.2; g.add(sleeve);
    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), pm); hook.position.set(0.14, 4.9, 0.04); g.add(hook);
    g.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
    g.position.set(1.0, 0, -0.9); scene.add(g); }

  // the tabla in front of the sofa, with tea, a remote, an ashtray, a bottle
  const TT = { x: 8.3, z: -6.0, w: 3.4, d: 2.4, h: 1.35, ry: 0.13 };
  box(TT.w, 0.16, TT.d, wood, TT.x, TT.h + 0.08, TT.z, TT.ry);
  for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) box(0.18, TT.h, 0.18, jittered(PALETTE.woodDark, "wood", 1), TT.x + lx * (TT.w / 2 - 0.35), TT.h / 2, TT.z + lz * (TT.d / 2 - 0.35), TT.ry);
  skirt(TT.w - 0.5, TT.d - 0.4, PALETTE.wood, TT.x, TT.z, TT.ry);
  cup(7.4, -5.5, TT.h + 0.16, white);
  cyl(0.3, 0.34, 0.28, 8, jittered(PALETTE.plaster, "matte", 1), 9.0, TT.h + 0.3, -5.6);
  box(0.14, 0.1, 0.6, darkMat, 7.9, TT.h + 0.2, -6.5, 0.9);
  cyl(0.34, 0.4, 0.22, 10, chrome, 8.8, TT.h + 0.27, -6.9);
  cyl(0.16, 0.16, 0.9, 8, flatMaterial(shade(PALETTE.plaster, 0.9), "matte"), 9.5, TT.h + 0.6, -6.6);
  // slippers by the sofa (the standing fan that used to sit here read as white blades and a cage on a stem)
  // a pair of slippers: a sole with a strap across it, side by side - as two bare boxes they read as loose boards
  for (let i = 0; i < 2; i++) {
    const sx = 11.05 + i * 0.72, sz = -3.35 + i * 0.1;
    box(0.5, 0.09, 0.98, flatMaterial(shade(PALETTE.woodDark, 1.15), "matte"), sx, 0.045, sz, 0.35);
    box(0.52, 0.1, 0.3, fabricMaterial(shade(PALETTE.blue, 0.9)), sx, 0.13, sz - 0.24, 0.35);
  }
  // the TV cable: three segments sagging from the set down to the socket
  { const a = new THREE.Vector3(13.1, 1.9, -11.2), b = new THREE.Vector3(14.05, 0.6, -9.2), mid = a.clone().lerp(b, 0.5); mid.y -= 0.55;
    const seg = (p0: THREE.Vector3, p1: THREE.Vector3) => {
      const d = new THREE.Vector3().subVectors(p1, p0), len = d.length();
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, len, 4), darkMat);
      m.position.copy(p0).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      scene.add(m);
    };
    seg(a, mid); seg(mid, b); }
  // a potted plant on the TV stand's end, a folded newspaper on the floor, a plastic bottle under the tabla
  cyl(0.5, 0.38, 0.7, 8, flatMaterial(shade(PALETTE.red, 0.9), "matte"), 9.95, 0.35, -12.0);
  for (let i = 0; i < 6; i++) { const lf = box(0.11, 1.1, 0.11, flatMaterial(shade(PALETTE.metal, 1.05), "matte"), 9.95 + (r() - 0.5) * 0.5, 1.15, -12.0 + (r() - 0.5) * 0.5); lf.rotation.z = (r() - 0.5) * 0.9; }
  box(1.1, 0.05, 1.5, flatMaterial(shade(PALETTE.plaster, 0.9), "matte"), 10.6, 0.03, -8.9, 0.6);
  cyl(0.18, 0.18, 0.8, 8, flatMaterial(shade(PALETTE.blue, 1.4), "matte"), 9.7, 0.4, -7.4);
  spots.push([10.4, 0, -6.2], [10.4, 0, -8.4], [5.6, 0, -3.6], [3.2, 0, -9.6], [7.4, 0, -1.6], [6.2, 0, -11.2]);

  // ---- practicals: a pendant over each table, and the warm point lights a night shot asks for -----------------
  const bulbMat = new THREE.MeshStandardMaterial({ color: PALETTE.lampGlow, emissive: new THREE.Color(PALETTE.lampGlow), emissiveIntensity: 1.5, roughness: 0.6 });
  const shadeMat = flatMaterial(shade(PALETTE.metal, 0.95), "metal");
  const pendant = (x: number, z: number, drop: number) => {
    cyl(0.03, 0.03, CEIL - drop, 4, darkMat, x, (CEIL + drop) / 2, z);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.7, 10, 1, true), shadeMat);
    cone.position.set(x, drop + 0.1, z); cone.rotation.x = Math.PI; cone.castShadow = true; scene.add(cone);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), bulbMat);
    bulb.position.set(x, drop - 0.15, z); scene.add(bulb);
  };
  pendant(-8.7, -5.4, 6.3);
  pendant(8.3, -6.0, 6.1);
  if (p.night) {
    const add = (x: number, y: number, z: number, intensity: number, distance: number) => {
      const pl = new THREE.PointLight(new THREE.Color(PALETTE.lampPool), intensity, distance, 2);
      pl.position.set(x, y, z); pl.castShadow = false; scene.add(pl);
    };
    add(-8.7, 6.0, -5.4, 78, 26);   // kitchen pendant
    add(8.3, 5.9, -6.0, 72, 26);    // living-room pendant
    add(11.4, 2.6, -10.4, 58, 20);  // the TV's spill
  }

  // ---- scene 9: standing water, a flat sheet with a little ripple in its normals -----------------------------
  if (flood > 0.01) {
    const n = noiseField(256, 71, 24, 3);
    const c = document.createElement("canvas"); c.width = c.height = 256;
    const g = c.getContext("2d")!, img = g.createImageData(256, 256);
    for (let i = 0; i < 256 * 256; i++) { const v = 120 + n.data[i] * 135; img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0);
    const water = new THREE.Mesh(new THREE.PlaneGeometry(28, 13.4), new THREE.MeshStandardMaterial({
      color: PALETTE.blue, transparent: true, opacity: 0.78, roughness: 0.12, metalness: 0.3, bumpMap: toTexture(c, [6, 6]), bumpScale: 0.35,
    }));
    water.rotation.x = -Math.PI / 2; water.position.set(0.3, flood, -6.1); water.receiveShadow = true;
    scene.add(water);
  }

  const out = [] as unknown as EgyptianFlatResult;
  out.spots = spots;
  return out;
};
