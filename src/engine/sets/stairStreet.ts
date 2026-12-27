// SET — a narrow building stairwell and the street outside it. Built for scenes 6 and 9 of the film: the boy and
// the old man sitting on the bottom steps, and the water arriving at the street end.
//
// Conventions (docs/SET_STYLE_SPEC.md §1): studs, ground y = 0, the street runs along -Z, the stairwell building
// stands on the left (x < 0) with its facade on the x = 0 plane facing the street. The sea is at the far end (-Z).
// Everything here is boxes, cylinders, cones and lathes, 4 to 12 segments. Textures are procedural, built once.
//
// The set returns the placement API a scene builder may use: `spots` (see the bottom of this file).
import * as THREE from "three";
import { rng } from "../core/rng";
import { makeCanvas, noiseCanvas, scatterStrokes, toTexture } from "../tex/textures";
import { coursedStones, fieldFromCanvas, reliefMaterial, type Courses, type Field } from "../tex/relief";

export type StairStreetParams = {
  seed: number;
  /** the warm practicals: the stairwell bulb, the kiosk lamp and the wall lamp over the street door */
  lamps: boolean;
  /** the lettering painted on the shop front and on the kiosk. Only the glyphs in FONT are available. */
  shopSign: string;
  kioskSign: string;
  /** the painted dado band in the stairwell: "green" or "red" (both from the locked palette) */
  dado: "green" | "red";
};

export const STAIR_STREET_DEFAULTS: StairStreetParams = { seed: 61, lamps: true, shopSign: "BAKERY", kioskSign: "COLD DRINKS", dado: "green" };

/** palette (docs/SET_STYLE_SPEC.md §3) — the only colours this file may use besides per-instance jitter */
export const P = {
  plaster: "#e8ddc8", plasterWorn: "#c9b89c", plasterDark: "#a8957c",
  tile: "#d9cbb2", tileVar: "#b8a68c", joint: "#8a7a66",
  wood: "#6b4a30", woodDark: "#49321f", metal: "#3f6b4a", red: "#8a3a32", blue: "#2b3a67",
  glow: "#ffd9a0", spill: "#ffba6e", pool: "#ffb066",
};

// ---------------------------------------------------------------- geometry helpers
const MAT = new Map<string, THREE.MeshStandardMaterial>();
/** one shared material per colour + finish, so the frame does not pay for a new program per prop */
const mat = (color: string, o: { roughness?: number; metalness?: number; emissive?: string; emissiveIntensity?: number; map?: THREE.Texture; side?: THREE.Side } = {}) => {
  const key = [color, o.roughness ?? 0.9, o.metalness ?? 0, o.emissive ?? "", o.emissiveIntensity ?? 0, o.map?.uuid ?? "", o.side ?? 0].join("|");
  let m = MAT.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness: o.roughness ?? 0.9, metalness: o.metalness ?? 0, map: o.map, side: o.side ?? THREE.FrontSide });
    if (o.emissive) { m.emissive = new THREE.Color(o.emissive); m.emissiveIntensity = o.emissiveIntensity ?? 1; }
    MAT.set(key, m);
  }
  return m;
};
const DARK = (hex: string, k = 0.55) => "#" + new THREE.Color(hex).multiplyScalar(k).getHexString();
const LIGHT = (hex: string, k = 1.12) => "#" + new THREE.Color(hex).multiplyScalar(k).getHexString();

const BOX = new THREE.BoxGeometry(1, 1, 1);
const CYL = new THREE.CylinderGeometry(1, 1, 1, 10);

type Add = (o: THREE.Object3D) => THREE.Object3D;
const adder = (scene: THREE.Scene, shadow = true): Add => (o) => {
  o.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh) { m.castShadow = shadow; m.receiveShadow = true; } });
  scene.add(o);
  return o;
};

/** axis-aligned box by its size and centre */
const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number, ry = 0) => {
  const o = new THREE.Mesh(BOX, m);
  o.scale.set(w, h, d);
  o.position.set(x, y, z);
  o.rotation.y = ry;
  return o;
};
/** a cylinder standing on y between two points (posts, rails, cables, cords) */
const tube = (a: [number, number, number], b: [number, number, number], r: number, m: THREE.Material, seg = 8) => {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), len = d.length();
  const g = seg === 10 ? CYL : new THREE.CylinderGeometry(1, 1, 1, seg);
  const o = new THREE.Mesh(g, m);
  o.scale.set(r, len, r);
  o.position.copy(A).add(B).multiplyScalar(0.5);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return o;
};

// ---------------------------------------------------------------- textures (built once, cached in module scope)
/** a wobbly blob path: peeling paint chips and stains are never round */
const blob = (ctx: CanvasRenderingContext2D, x: number, y: number, rad: number, r: () => number, pts = 11) => {
  ctx.beginPath();
  for (let i = 0; i <= pts; i++) {
    const a = (i / pts) * Math.PI * 2, rr = rad * (0.55 + r() * 0.75);
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr * 0.85;
    if (i === 0) ctx.moveTo(px, py); else ctx.quadraticCurveTo(x + Math.cos(a - 0.2) * rr * 1.15, y + Math.sin(a - 0.2) * rr * 1.1, px, py);
  }
  ctx.closePath();
};

/** plaster under flaking paint: paint layer proud, chips showing the worn plaster, stains on top (§2 recipe) */
const peelSurface = (seed: number, paint: string, o: { chips?: number; stains?: number; size?: number } = {}) => {
  const S = o.size ?? 512, r = rng(seed);
  const base = noiseCanvas({ size: S, seed, dark: P.plasterDark, light: P.plaster, baseCells: 5, octaves: 4, contrast: 0.85, grain: 0.3 });
  const { ctx } = { ctx: base.getContext("2d")! };
  // the paint itself is not flat: a low-contrast cloud of the same hue
  const paintCloud = noiseCanvas({ size: S, seed: seed + 3, dark: DARK(paint, 0.86), light: LIGHT(paint, 1.05), baseCells: 3, octaves: 4, contrast: 0.7, grain: 0.22 });
  ctx.globalAlpha = 1;
  ctx.drawImage(paintCloud, 0, 0);
  // chips: paint missing down to the plaster, with a lit broken edge and a dark shadow inside the chip
  const h = new Float32Array(S * S).fill(1);
  const stamp = (cx: number, cy: number, rad: number, v: number) => {
    for (let y = Math.max(0, cy - rad * 1.6) | 0; y < Math.min(S, cy + rad * 1.6); y++)
      for (let x = Math.max(0, cx - rad * 1.6) | 0; x < Math.min(S, cx + rad * 1.6); x++) {
        const d = Math.hypot(x - cx, y - cy) / rad;
        if (d < 1) h[y * S + x] = Math.min(h[y * S + x], v + (1 - v) * d * d);
      }
  };
  const chips = o.chips ?? 14;
  for (let i = 0; i < chips; i++) {
    const x = r() * S, y = r() * S, rad = S * (0.055 + r() * 0.1);
    ctx.save();
    blob(ctx, x, y, rad, r);
    ctx.fillStyle = "rgba(60,45,32,0.35)"; ctx.translate(1.5, 1.5); ctx.fill(); ctx.translate(-1.5, -1.5); // shadow lip
    blob(ctx, x, y, rad, rng(seed + i * 31 + 7));
    ctx.fillStyle = "#" + new THREE.Color(P.plasterWorn).lerp(new THREE.Color(P.plasterDark), 0.25 + r() * 0.65).getHexString();
    ctx.fill();
    ctx.strokeStyle = LIGHT(paint, 1.1); ctx.lineWidth = 3; ctx.globalAlpha = 0.5; ctx.stroke(); ctx.globalAlpha = 1; // the broken paint edge catches light
    ctx.restore();
    stamp(x, y, rad * 0.95, 0.35);
  }
  // rain has run down this wall for years: soft vertical streaks, dark at the top of the run
  for (let i = 0; i < 12; i++) {
    const x = r() * S, y0 = r() * S * 0.6, len = S * (0.2 + r() * 0.6), w = 3 + r() * 12;
    const g = ctx.createLinearGradient(0, y0, 0, y0 + len);
    g.addColorStop(0, `rgba(70,55,42,${0.05 + r() * 0.07})`); g.addColorStop(1, "rgba(70,55,42,0)");
    ctx.fillStyle = g; ctx.fillRect(x, y0, w, len);
  }
  // hairline cracks and a little graffiti-grade scuff
  scatterStrokes(base, rng(seed + 11), 26, "rgba(70,55,42,0.35)", [8, 34], [0.6, 1.6], [0.3, 0.7]);
  // stains last, so they sit on both paint and chips (§2 step 2)
  for (let i = 0; i < (o.stains ?? 10); i++) {
    const x = r() * S, y = r() * S, rad = S * (0.05 + r() * 0.16);
    ctx.save();
    blob(ctx, x, y, rad, rng(seed + 200 + i * 13));
    const g = ctx.createRadialGradient(x, y, 1, x, y, rad);
    g.addColorStop(0, `rgba(90,70,50,${0.05 + r() * 0.07})`); g.addColorStop(1, "rgba(90,70,50,0)");
    ctx.fillStyle = g; ctx.fill();
    ctx.restore();
  }
  return { canvas: base, height: { data: h, size: S } as Field };
};

let PLASTER: ReturnType<typeof peelSurface> | null = null;
let DADO: ReturnType<typeof peelSurface> | null = null;
let STEP_MAT: THREE.Material | null = null;
let FLOOR_MAT: THREE.Material | null = null;
let PAVE_MAT: THREE.Material | null = null;
let ROAD_MAT: THREE.Material | null = null;
let FACADE: THREE.Material[] | null = null;

// ---------------------------------------------------------------- painted lettering
/** 5x7 blocky glyphs, drawn as filled rectangles: no font file, no text measurement, same shapes every machine */
const FONT: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01110"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["11111", "00100", "00100", "00100", "00100", "00100", "11111"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

/** hand-painted sign: a flat ground, a brush line frame, letters a little off-grid and chipped at the edges */
const signCanvas = (text: string, o: { bg: string; ink: string; w?: number; h?: number; seed: number; frame?: string }) => {
  const W = o.w ?? 512, H = o.h ?? 192, { canvas, ctx } = makeCanvas(W, H), r = rng(o.seed);
  ctx.fillStyle = o.bg; ctx.fillRect(0, 0, W, H);
  // uneven paint: a cloud of the ground colour, a wash of dirt at the bottom
  const cloud = noiseCanvas({ size: 256, seed: o.seed + 1, dark: DARK(o.bg, 0.86), light: LIGHT(o.bg, 1.08), baseCells: 4, octaves: 3, contrast: 0.6, grain: 0.3 });
  ctx.drawImage(cloud, 0, 0, W, H);
  if (o.frame) { ctx.strokeStyle = o.frame; ctx.lineWidth = Math.max(3, H * 0.05); ctx.strokeRect(H * 0.09, H * 0.09, W - H * 0.18, H - H * 0.18); }
  // letters: 7 rows tall, 5 wide, 1 column of space, scaled to fit with a margin
  const glyphs = text.toUpperCase().split("").map((c) => FONT[c] ?? FONT[" "]);
  const cols = glyphs.reduce((n, g) => n + 6, -1);
  const cell = Math.min((W * 0.84) / Math.max(1, cols), (H * 0.56) / 7);
  const x0 = (W - cols * cell) / 2, y0 = (H - 7 * cell) / 2;
  ctx.fillStyle = o.ink;
  glyphs.forEach((g, gi) => {
    const jx = (r() - 0.5) * cell * 0.16, jy = (r() - 0.5) * cell * 0.18; // a brush is not a ruler
    for (let y = 0; y < 7; y++)
      for (let x = 0; x < 5; x++)
        if (g[y][x] === "1") ctx.fillRect(x0 + gi * 6 * cell + x * cell + jx, y0 + y * cell + jy, cell * 1.02, cell * 1.02);
  });
  // chips out of the lettering and a dusting of grime, so the sign is painted, not printed
  for (let i = 0; i < 40; i++) {
    ctx.save(); blob(ctx, r() * W, r() * H, 2 + r() * 7, rng(o.seed + 40 + i * 7));
    ctx.fillStyle = i % 3 ? `rgba(90,70,50,${0.05 + r() * 0.1})` : "rgba(0,0,0,0.12)";
    ctx.fill(); ctx.restore();
  }
  return canvas;
};

// ---------------------------------------------------------------- surface materials
const STONE_COURSES: Courses = { rows: 2, width: [1.6, 3.2], rowVar: 0.2, joint: 0.16, round: 0.3, wobble: 0.12 };

/** worn stone steps: two courses of dressed stone, joints dark, faces a little paler where feet have polished them */
const stepMaterial = (seed: number) => {
  const S = 512, { height, id } = coursedStones(S, seed, STONE_COURSES), { canvas, ctx } = makeCanvas(S);
  const a = new THREE.Color(P.plasterWorn), b = new THREE.Color(P.plaster), c = new THREE.Color(P.plasterDark), r = rng(seed + 5);
  const grain = noiseCanvas({ size: S, seed: seed + 9, dark: "#000000", light: "#ffffff", baseCells: 60, octaves: 2, contrast: 1, grain: 0.9 });
  const gd = grain.getContext("2d")!.getImageData(0, 0, S, S).data;
  const img = ctx.createImageData(S, S);
  for (let i = 0; i < S * S; i++) {
    const t = 0.35 + 0.65 * ((id[i] * 0.618033) % 1), face = Math.min(1, height.data[i] / 0.35), g = gd[i * 4] / 255;
    const col = c.clone().lerp(a.clone().lerp(b, t), face);
    const k = (0.86 + g * 0.22) * (0.55 + 0.45 * face);
    img.data[i * 4] = Math.min(255, col.r * k * 255); img.data[i * 4 + 1] = Math.min(255, col.g * k * 255);
    img.data[i * 4 + 2] = Math.min(255, col.b * k * 255); img.data[i * 4 + 3] = 255;
    height.data[i] = Math.min(1, height.data[i] * 0.85 + g * 0.15);
  }
  ctx.putImageData(img, 0, 0);
  for (let i = 0; i < 6; i++) { // stains on the risers and treads
    ctx.save(); blob(ctx, r() * S, r() * S, 20 + r() * 60, rng(seed + 70 + i * 9));
    const grd = ctx.createRadialGradient(S / 2, S / 2, 4, S / 2, S / 2, 80);
    ctx.fillStyle = `rgba(90,70,50,${0.05 + r() * 0.06})`; ctx.fill(); ctx.restore();
  }
  return reliefMaterial(canvas, height, { repeat: [1, 1], strength: 3, cavity: 0.3, roughness: 0.85 });
};

/** floor tiles: a grid of squares with dark joints, one row offset and a few tiles missing (§2 step 5) */
const tileMaterial = (seed: number, repeat: [number, number], o: { size?: number; n?: number; light?: string; dark?: string } = {}) => {
  const S = o.size ?? 512, n = o.n ?? 8, h = S / n, r = rng(seed);
  const { canvas, ctx } = makeCanvas(S);
  ctx.fillStyle = P.joint; ctx.fillRect(0, 0, S, S);
  const A = new THREE.Color(o.dark ?? P.tileVar), B = new THREE.Color(o.light ?? P.tile);
  for (let row = 0; row < n; row++) {
    const off = row === 2 ? r() * 0.3 * h : 0; // one row laid a little out of true
    for (let col = -1; col <= n; col++) {
      if (r() < 0.02) continue; // a tile that has come up
      const c = A.clone().lerp(B, 0.25 + r() * 0.75).multiplyScalar(0.9 + r() * 0.2);
      ctx.fillStyle = "#" + c.getHexString();
      ctx.fillRect(col * h + off + 2.5, row * h + 2.5, h - 5, h - 5);
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.fillRect(col * h + off + 2.5, row * h + 2.5, h - 5, 2); // a lit top edge on each tile
    }
  }
  const f = fieldFromCanvas(canvas);
  for (let i = 0; i < 8; i++) { ctx.save(); blob(ctx, r() * S, r() * S, 12 + r() * 40, rng(seed + 30 + i * 5)); ctx.fillStyle = `rgba(90,70,50,${0.05 + r() * 0.06})`; ctx.fill(); ctx.restore(); }
  return reliefMaterial(canvas, f, { repeat, strength: 1.4, cavity: 0.15, roughness: 0.62 });
};

/** a plastered street facade: a wall with painted window openings and a shutter on some of them */
const facadeMaterial = (seed: number, o: { wall: string; cols: number; rows: number; shutter: string; lit?: number; repeat?: [number, number] }) => {
  const S = 512, r = rng(seed);
  const base = noiseCanvas({ size: S, seed, dark: DARK(o.wall, 0.78), light: LIGHT(o.wall, 1.06), baseCells: 6, octaves: 4, contrast: 0.9, grain: 0.25 });
  const { ctx } = { ctx: base.getContext("2d")! };
  const h = new Float32Array(S * S).fill(1);
  const w = S / o.cols, hh = S / o.rows;
  for (let a = 0; a < o.cols; a++)
    for (let b = 0; b < o.rows; b++) {
      const ww = w * 0.34, wh = hh * 0.44, x = a * w + (w - ww) / 2 + (r() - 0.5) * 4, y = b * hh + hh * 0.3 + (r() - 0.5) * 3;
      ctx.fillStyle = "rgba(0,0,0,0.3)"; ctx.fillRect(x - 5, y - 5, ww + 10, wh + 10); // reveal
      ctx.fillStyle = r() < (o.lit ?? 0.35) ? P.glow : "#2a2a34"; ctx.fillRect(x, y, ww, wh);
      ctx.fillStyle = DARK(o.wall, 0.55); ctx.fillRect(x, y + wh * 0.5 - 1.5, ww, 3); // transom
      if (r() < 0.45) { // a shutter half pushed back
        ctx.fillStyle = o.shutter; ctx.fillRect(x - ww * 0.5, y - 2, ww * 0.44, wh + 4);
        for (let k = 1; k < 5; k++) { ctx.fillStyle = "rgba(0,0,0,0.18)"; ctx.fillRect(x - ww * 0.5, y + (wh * k) / 5, ww * 0.44, 1.5); }
      }
      for (let yy = Math.floor(y); yy < Math.min(S, y + wh); yy++) for (let xx = Math.floor(x); xx < Math.min(S, x + ww); xx++) h[yy * S + xx] = 0.25;
      ctx.fillStyle = LIGHT(o.wall, 1.14); ctx.fillRect(x - 6, y + wh + 2, ww + 12, 4); // sill
    }
  for (let i = 0; i < 7; i++) { ctx.save(); blob(ctx, r() * S, r() * S, 20 + r() * 70, rng(seed + 60 + i * 11)); ctx.fillStyle = `rgba(90,70,50,${0.04 + r() * 0.07})`; ctx.fill(); ctx.restore(); }
  const m = reliefMaterial(base, { data: h, size: S } as Field, { repeat: o.repeat ?? [1, 1], strength: 1.2, cavity: 0.35, roughness: 0.9 });
  return m;
};

// ---------------------------------------------------------------- the stairwell (scene 6)
/** step geometry, shared by the build and the seat spots so they can never drift apart */
const STEPS = 9, RISE = 0.52, RUN = 0.86, STAIR_Z0 = 1.5;
const STEP_TOP = (i: number) => (i + 1) * RISE;          // top of step i (0 = the first step up from the lobby)
const STEP_FRONT = (i: number) => STAIR_Z0 + i * RUN;
const LANDING_Y = STEPS * RISE, LANDING_Z = STAIR_Z0 + STEPS * RUN;
const IX0 = -4.2, IX1 = -0.4;      // interior faces of the left and right wall
const IZ0 = -1.8, IZ1 = 11.5;      // interior faces of the back and top wall
const CEIL = 10.4;
const DOOR = { z0: -1.15, z1: 0.55, h: 3.4 };  // the street door: an opening in the right (facade) wall

const buildStairwell = (scene: THREE.Scene, p: StairStreetParams, add: Add, spots: [number, number, number][]) => {
  const r = rng(p.seed);
  PLASTER = PLASTER ?? peelSurface(p.seed + 1, P.plaster, { chips: 11, stains: 14 });
  DADO = DADO ?? peelSurface(p.seed + 2, p.dado === "red" ? P.red : P.metal, { chips: 13, stains: 8 });
  const plaster = reliefMaterial(PLASTER.canvas, PLASTER.height, { repeat: [2, 2], strength: 1.2, cavity: 0.35, roughness: 0.9 });
  const dado = reliefMaterial(DADO.canvas, DADO.height, { repeat: [2, 1], strength: 1.2, cavity: 0.35, roughness: 0.9 });
  STEP_MAT = STEP_MAT ?? stepMaterial(p.seed + 3);
  FLOOR_MAT = FLOOR_MAT ?? tileMaterial(p.seed + 4, [8, 8], { n: 6 });
  const skirt = mat(DARK(P.plaster, 0.55), { roughness: 0.95 });
  const stoneEdge = mat(P.plasterWorn, { roughness: 0.9 });

  // --- floor, ceiling, and the mass of the building above it (a roof block and a parapet, not a solid shell:
  // a solid box would fill the street door)
  add(box(IX1 - IX0 + 0.8, 0.4, IZ1 - IZ0 + 0.8, FLOOR_MAT, (IX0 + IX1) / 2, -0.2, (IZ0 + IZ1) / 2));
  add(box(5.4, 2.2, IZ1 - IZ0 + 1.4, mat(P.plaster, { roughness: 0.9 }), -2.7, CEIL + 1.5, (IZ0 + IZ1) / 2));
  add(box(5.6, 0.34, IZ1 - IZ0 + 1.6, mat(DARK(P.plaster, 0.62), { roughness: 0.95 }), -2.7, CEIL + 2.77, (IZ0 + IZ1) / 2));
  add(box(IX1 - IX0 + 0.8, 0.4, IZ1 - IZ0 + 0.8, mat(P.plasterWorn, { roughness: 0.95 }), (IX0 + IX1) / 2, CEIL + 0.2, (IZ0 + IZ1) / 2));

  // --- walls, built as segments around the two openings so nothing is faked with a decal
  const wall = (w: number, h: number, d: number, x: number, y: number, z: number) => add(box(w, h, d, plaster, x, y, z));
  // left wall (x -4.6..-4.2) with the high window
  const WIN = { z0: 6.4, z1: 8.2, y0: 5.2, y1: 7.2 };
  wall(0.4, CEIL + 0.4, WIN.z0 - IZ0 + 0.2, -4.4, (CEIL + 0.4) / 2, (IZ0 + WIN.z0) / 2 - 0.1);
  wall(0.4, CEIL + 0.4, IZ1 - WIN.z1 + 0.2, -4.4, (CEIL + 0.4) / 2, (WIN.z1 + IZ1) / 2 + 0.1);
  wall(0.4, WIN.y0, WIN.z1 - WIN.z0, -4.4, WIN.y0 / 2, (WIN.z0 + WIN.z1) / 2);
  wall(0.4, CEIL - WIN.y1 + 0.2, WIN.z1 - WIN.z0, -4.4, (WIN.y1 + CEIL) / 2 + 0.1, (WIN.z0 + WIN.z1) / 2);
  // right wall = the street facade, with the door
  wall(0.4, CEIL + 0.4, DOOR.z0 - IZ0 + 0.2, -0.2, (CEIL + 0.4) / 2, (IZ0 + DOOR.z0) / 2 - 0.1);
  wall(0.4, CEIL + 0.4, IZ1 - DOOR.z1 + 0.2, -0.2, (CEIL + 0.4) / 2, (DOOR.z1 + IZ1) / 2 + 0.1);
  wall(0.4, CEIL - DOOR.h + 0.2, DOOR.z1 - DOOR.z0, -0.2, (DOOR.h + CEIL) / 2 + 0.1, (DOOR.z0 + DOOR.z1) / 2);
  // back wall (behind the lobby) and the top wall with the doorway up to the next floor
  add(box(IX1 - IX0 + 0.8, CEIL + 0.4, 0.4, plaster, (IX0 + IX1) / 2, (CEIL + 0.4) / 2, IZ0 - 0.2));
  const TOP = { x0: -3.6, x1: -1.4, h: 7.7 };
  add(box(TOP.x0 - IX0 + 0.4, CEIL + 0.4, 0.4, plaster, (IX0 - 0.4 + TOP.x0) / 2, (CEIL + 0.4) / 2, IZ1 + 0.2));
  add(box(IX1 - TOP.x1 + 0.4, CEIL + 0.4, 0.4, plaster, (TOP.x1 + IX1 + 0.4) / 2, (CEIL + 0.4) / 2, IZ1 + 0.2));
  add(box(TOP.x1 - TOP.x0, CEIL - TOP.h + 0.2, 0.4, plaster, (TOP.x0 + TOP.x1) / 2, (TOP.h + CEIL) / 2 + 0.1, IZ1 + 0.2));
  add(box(TOP.x1 - TOP.x0, LANDING_Y, 0.4, plaster, (TOP.x0 + TOP.x1) / 2, LANDING_Y / 2, IZ1 + 0.2));
  add(box(TOP.x1 - TOP.x0 + 0.2, TOP.h - LANDING_Y, 0.1, mat(DARK(P.woodDark, 0.7), { roughness: 0.95 }), (TOP.x0 + TOP.x1) / 2, (LANDING_Y + TOP.h) / 2, IZ1 + 0.42)); // the dark of the floor above

  // --- the dado band: a thin proud skin of peeling paint over the plaster, with a dark skirt under it (§2 step 3)
  const band = (w: number, d: number, x: number, z: number) => {
    add(box(w, 2.4, d, dado, x, 1.2, z));
    add(box(w, 0.12, d, skirt, x, 0.06, z));
  };
  band(0.06, IZ1 - IZ0, IX0 + 0.03, (IZ0 + IZ1) / 2);
  band(0.06, DOOR.z0 - IZ0, IX1 - 0.03, (IZ0 + DOOR.z0) / 2);
  band(0.06, IZ1 - DOOR.z1, IX1 - 0.03, (DOOR.z1 + IZ1) / 2);
  band(IX1 - IX0, 0.06, (IX0 + IX1) / 2, IZ0 + 0.03);

  // --- the steps: solid blocks to the floor, each one's nose rounded off so the edge reads worn, not cut
  for (let i = 0; i < STEPS; i++) {
    const top = STEP_TOP(i), zf = STEP_FRONT(i);
    const m = i % 3 === 2 ? mat("#" + new THREE.Color(P.plaster).multiplyScalar(0.94).getHexString(), { roughness: 0.85 }) : STEP_MAT;
    add(box(IX1 - IX0, top, RUN, m, (IX0 + IX1) / 2, top / 2, zf + RUN / 2));
    add(tube([IX0 + 0.02, top - 0.03, zf + 0.02], [IX1 - 0.02, top - 0.03, zf + 0.02], 0.06, stoneEdge, 8));
    add(box(IX1 - IX0, 0.06, 0.1, mat(DARK(P.plasterWorn, 0.7), { roughness: 0.95 }), (IX0 + IX1) / 2, top - 0.14, zf + 0.05)); // shadow line under the nose
  }
  // the top landing, its edge and a worn threshold
  add(box(IX1 - IX0, LANDING_Y, IZ1 - LANDING_Z, FLOOR_MAT, (IX0 + IX1) / 2, LANDING_Y / 2, (LANDING_Z + IZ1) / 2));
  add(tube([IX0 + 0.02, LANDING_Y - 0.03, LANDING_Z + 0.02], [IX1 - 0.02, LANDING_Y - 0.03, LANDING_Z + 0.02], 0.06, stoneEdge, 8));

  // --- handrail: painted iron, two posts to every second step, a bracket plate into the wall, a landing run
  const railM = mat(P.metal, { roughness: 0.6, metalness: 0.45 });
  const RX = IX1 - 0.42, RAIL = 2.7;
  for (let i = 0; i < STEPS; i += 2) {
    const top = STEP_TOP(i), z = STEP_FRONT(i) + 0.4;
    add(tube([RX, top, z], [RX, top + RAIL, z], 0.055, railM, 8));
  }
  add(tube([RX, STEP_TOP(0) + RAIL, STEP_FRONT(0) + 0.4], [RX, LANDING_Y + RAIL, LANDING_Z + 0.1], 0.085, railM, 10));
  add(tube([RX, LANDING_Y + RAIL, LANDING_Z + 0.1], [RX, LANDING_Y + RAIL, IZ1 - 0.2], 0.085, railM, 10));
  add(tube([RX, STEP_TOP(0) + RAIL, STEP_FRONT(0) + 0.4], [RX, STEP_TOP(0) + RAIL, STEP_FRONT(0) - 0.5], 0.085, railM, 10)); // the run turns down into the lobby
  add(tube([RX, STEP_TOP(0) + RAIL, STEP_FRONT(0) - 0.5], [RX, 1.05, STEP_FRONT(0) - 0.5], 0.085, railM, 10));
  for (let i = 0; i < STEPS; i += 2) { // brackets to the wall, so the rail is fixed, not floating
    const top = STEP_TOP(i);
    add(box(0.36, 0.1, 0.1, railM, RX + 0.2, top + RAIL - 0.1, STEP_FRONT(i) + 0.4));
  }
  // --- the street door: wooden leaf, iron straps, chain and padlock, a stone threshold
  const doorM = mat(P.wood, { roughness: 0.9 }), doorDark = mat(P.woodDark, { roughness: 0.95 });
  const dz = (DOOR.z0 + DOOR.z1) / 2, dw = DOOR.z1 - DOOR.z0;
  add(box(0.16, DOOR.h - 0.06, dw - 0.08, doorM, -0.24, (DOOR.h - 0.06) / 2, dz));
  for (const t of [0.34, 0.68]) add(box(0.19, 0.1, dw - 0.08, doorDark, -0.24, (DOOR.h - 0.06) * t, dz)); // plank seams
  add(box(0.1, 0.22, dw + 0.06, mat(P.metal, { roughness: 0.6, metalness: 0.45 }), -0.14, 2.9, dz));
  add(box(0.1, 0.22, dw + 0.06, mat(P.metal, { roughness: 0.6, metalness: 0.45 }), -0.14, 0.5, dz));
  add(box(0.14, 0.4, 0.4, mat(DARK(P.plasterWorn, 0.8), { roughness: 0.95 }), -0.4, 0.02, dz)); // threshold stone
  const lock = mat("#2a2a30", { roughness: 0.5, metalness: 0.5 });
  add(box(0.1, 0.3, 0.26, lock, -0.1, 1.35, dz + 0.34));
  add(tube([-0.1, 1.5, dz + 0.34], [-0.1, 1.62, dz + 0.34], 0.035, lock, 6));
  for (let k = 0; k < 5; k++) add(tube([-0.08, 1.5 + k * 0.06, dz + 0.1], [-0.08, 1.44 + k * 0.06, dz + 0.34], 0.028, lock, 6)); // the chain, link by link
  add(box(0.12, 0.12, 0.12, lock, -0.12, 1.4, dz + 0.1));
  add(tube([-0.16, 1.05, dz - 0.5], [-0.16, 1.05, dz + 0.02], 0.05, mat("#3a3a42", { roughness: 0.5, metalness: 0.5 }), 6)); // handle

  // --- the high window: frame, cross mullion, and the sky beyond it (the pane sits outside the wall)
  const frameM = mat(P.plasterWorn, { roughness: 0.9 });
  const wz = (WIN.z0 + WIN.z1) / 2, wy = (WIN.y0 + WIN.y1) / 2;
  add(box(0.3, 0.14, WIN.z1 - WIN.z0 + 0.28, frameM, -4.34, WIN.y1, wz));
  add(box(0.3, 0.14, WIN.z1 - WIN.z0 + 0.28, frameM, -4.34, WIN.y0, wz));
  add(box(0.3, WIN.y1 - WIN.y0, 0.14, frameM, -4.34, wy, WIN.z0));
  add(box(0.3, WIN.y1 - WIN.y0, 0.14, frameM, -4.34, wy, WIN.z1));
  add(box(0.16, WIN.y1 - WIN.y0, 0.09, frameM, -4.34, wy, wz));
  add(box(0.16, 0.09, WIN.z1 - WIN.z0, frameM, -4.34, wy, wz));
  add(box(0.1, WIN.y1 - WIN.y0, WIN.z1 - WIN.z0, mat("#bcd8f0", { roughness: 0.9, emissive: "#9ec8ee", emissiveIntensity: 0.55 }), -4.62, wy, wz));
  add(box(0.34, 0.1, WIN.z1 - WIN.z0 + 0.4, mat(LIGHT(P.plasterWorn, 1.05), { roughness: 0.9 }), -4.3, WIN.y0 - 0.12, wz)); // sill

  // --- the street face of this building: windows with shutters, a stone lintel over the door, a downpipe
  const win = (z: number, y: number, w = 1.5, h = 1.7) => {
    add(box(0.1, h, w, mat(DARK(P.blue, 0.5), { roughness: 0.45 }), 0.05, y, z));          // the dark behind the glass
    add(box(0.16, 0.14, w + 0.24, frameM, 0.07, y + h / 2, z));                            // head
    add(box(0.16, 0.12, w + 0.24, frameM, 0.07, y - h / 2, z));                            // cill
    add(box(0.22, 0.12, w + 0.34, mat(LIGHT(P.plasterWorn, 1.04), { roughness: 0.9 }), 0.1, y - h / 2 - 0.1, z)); // sill
    const sh = box(0.08, h - 0.1, w * 0.46, mat(r() < 0.5 ? P.metal : P.blue, { roughness: 0.85 }), 0.12, y, z - w * 0.72);
    add(sh);                                                                               // a shutter pushed back
    add(box(0.12, 0.08, w, mat(P.plasterWorn, { roughness: 0.9 }), 0.06, y + h / 2 - 0.24, z)); // transom
  };
  win(3.5, 7.0); win(7.4, 7.0); win(5.5, 9.8, 1.3, 1.4);
  add(box(0.24, 0.26, DOOR.z1 - DOOR.z0 + 0.7, mat(LIGHT(P.plasterWorn, 1.02), { roughness: 0.9 }), 0.06, DOOR.h + 0.13, (DOOR.z0 + DOOR.z1) / 2)); // lintel
  add(tube([0.16, 0, 11.6], [0.16, 11.5, 11.6], 0.11, mat(DARK(P.metal, 0.7), { roughness: 0.6, metalness: 0.4 }), 8)); // downpipe
  add(box(0.2, 0.14, 0.2, mat(DARK(P.metal, 0.7), { roughness: 0.6, metalness: 0.4 }), 0.16, 4.2, 11.6));
  add(box(0.2, 0.14, 0.2, mat(DARK(P.metal, 0.7), { roughness: 0.6, metalness: 0.4 }), 0.16, 8.4, 11.6));
  // --- the bare bulb: cord from the ceiling, brass fitting, a bulb that reads as the only warm source in here
  const bulbX = -2.45, bulbZ = 3.9;
  add(tube([bulbX, CEIL, bulbZ], [bulbX, 7.55, bulbZ], 0.03, mat("#2a2622", { roughness: 0.9 }), 5));
  add(tube([bulbX, 7.55, bulbZ], [bulbX, 7.42, bulbZ], 0.09, mat("#8a7a52", { roughness: 0.5, metalness: 0.5 }), 8));
  const glass = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 8), mat(P.glow, { roughness: 0.35, emissive: P.pool, emissiveIntensity: 1.15 }));
  glass.position.set(bulbX, 7.2, bulbZ);
  add(glass);
  if (p.lamps) {
    const pl = new THREE.PointLight(new THREE.Color(P.pool), 34, 22, 2); // §4: one warm point light per practical, never casting. 34/22, not 60-130: see NOTES.md
    pl.position.set(bulbX, 7.1, bulbZ);
    scene.add(pl);
  }
  return { bulbX, bulbZ };
};

// ---------------------------------------------------------------- the street outside (scene 9)
const PAVE_X = 4.0, PAVE_Y = 0.14, ROAD_X = 15.0, STREET_Z0 = 13, STREET_Z1 = -31;

const buildStreet = (scene: THREE.Scene, p: StairStreetParams, add: Add, spots: [number, number, number][]) => {
  const r = rng(p.seed + 100);
  PAVE_MAT = PAVE_MAT ?? tileMaterial(p.seed + 5, [3, 12], { n: 5, light: P.plasterWorn, dark: P.plasterDark });
  ROAD_MAT = ROAD_MAT ?? (() => {
    // setts: rounded stones in rows, dark joints, the same drawing as the bump map
    const S = 512, n = 9, h = S / n, { canvas, ctx } = makeCanvas(S), rr = rng(p.seed + 6);
    ctx.fillStyle = DARK(P.joint, 0.85); ctx.fillRect(0, 0, S, S);
    const A = new THREE.Color(P.tileVar), B = new THREE.Color(P.tile);
    for (let row = 0; row < n; row++) {
      let x = -rr() * h * 1.2;
      while (x < S) {
        const w = h * (1.1 + rr() * 0.9), c = A.clone().lerp(B, rr() * 0.8).multiplyScalar(0.82 + rr() * 0.22);
        ctx.fillStyle = "#" + c.getHexString();
        ctx.beginPath(); ctx.roundRect(x + 3, row * h + 3, w - 6, h - 6, h * 0.28); ctx.fill();
        ctx.fillStyle = "rgba(255,255,255,0.05)"; ctx.fillRect(x + 3, row * h + 3, w - 6, 2);
        if (x + w > S) { ctx.beginPath(); ctx.roundRect(x - S + 3, row * h + 3, w - 6, h - 6, h * 0.28); ctx.fill(); }
        x += w;
      }
    }
    for (let i = 0; i < 9; i++) { ctx.save(); blob(ctx, rr() * S, rr() * S, 14 + rr() * 46, rng(p.seed + 120 + i * 7)); ctx.fillStyle = `rgba(70,58,44,${0.05 + rr() * 0.07})`; ctx.fill(); ctx.restore(); }
    return reliefMaterial(canvas, fieldFromCanvas(canvas), { repeat: [10, 26], strength: 1.4, cavity: 0.05, roughness: 0.62 });
  })();

  // ground: a plain base far past the street, the road, then the raised pavement in front of the buildings
  add(box(600, 0.4, 600, mat(P.plasterDark, { roughness: 0.95 }), 4, -0.2, -60));
  add(box(ROAD_X - PAVE_X, 0.06, STREET_Z0 - STREET_Z1, ROAD_MAT, (PAVE_X + ROAD_X) / 2, 0.01, (STREET_Z0 + STREET_Z1) / 2));
  add(box(PAVE_X, PAVE_Y, STREET_Z0 - STREET_Z1, PAVE_MAT, PAVE_X / 2, PAVE_Y / 2, (STREET_Z0 + STREET_Z1) / 2));
  add(box(0.34, 0.26, STREET_Z0 - STREET_Z1, mat(LIGHT(P.plasterWorn, 1.02), { roughness: 0.9 }), PAVE_X - 0.17, 0.13, (STREET_Z0 + STREET_Z1) / 2)); // kerb stone
  add(box(0.5, 0.08, STREET_Z0 - STREET_Z1, mat(DARK(P.joint, 0.9), { roughness: 0.7 }), ROAD_X - 0.6, 0.045, (STREET_Z0 + STREET_Z1) / 2)); // gutter channel
  for (let i = 0; i < 5; i++) { // drains along the gutter, so the road is not a blank sheet
    const z = -4 - i * 6.5 + r();
    add(box(0.55, 0.04, 0.8, mat("#2a2a30", { roughness: 0.6, metalness: 0.4 }), ROAD_X - 0.75, 0.05, z));
  }

  // buildings: flat-roofed blocks with a parapet, a water tank or a chimney, and a painted facade
  FACADE = FACADE ?? [
    facadeMaterial(p.seed + 21, { wall: P.plaster, cols: 4, rows: 3, shutter: P.blue, lit: 0.3 }),
    facadeMaterial(p.seed + 22, { wall: P.plasterWorn, cols: 3, rows: 4, shutter: P.red, lit: 0.25 }),
    facadeMaterial(p.seed + 23, { wall: "#" + new THREE.Color(P.plaster).lerp(new THREE.Color(P.plasterWorn), 0.5).getHexString(), cols: 4, rows: 3, shutter: P.metal, lit: 0.35 }),
  ];
  const roofM = mat(DARK(P.plasterWorn, 0.72), { roughness: 0.95 });
  const roofEdge = mat(DARK(P.plaster, 0.62), { roughness: 0.95 });
  /** one building: a block whose street side carries the painted facade */
  const building = (x0: number, x1: number, z0: number, z1: number, h: number, faceMat: THREE.Material, dir: 1 | -1, extra = true, skin = true) => {
    const d = Math.abs(x1 - x0), w = Math.abs(z1 - z0), cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const body = new THREE.Mesh(BOX, [faceMat, faceMat, roofM, roofM, faceMat, faceMat]);
    body.scale.set(d, h, w); body.position.set(cx, h / 2, cz);
    add(body);
    if (skin) add(box(0.06, h, w, faceMat, dir > 0 ? x1 + 0.03 : x0 - 0.03, h / 2, cz));
    add(box(d + 0.3, 0.35, w + 0.3, roofEdge, cx, h + 0.1, cz)); // parapet
    add(box(d + 0.02, 0.12, w + 0.02, roofEdge, cx, 0.06, cz));   // skirt at the base (§2 step 3)
    if (extra) {
      if (r() < 0.5) add(box(1.6, 1.3, 1.6, mat(DARK(P.wood, 0.8), { roughness: 0.9 }), cx + (r() - 0.5) * d * 0.4, h + 0.85, cz + (r() - 0.5) * w * 0.5)); // water tank
      else add(box(1.2, 2.4, 1.2, roofEdge, cx + (r() - 0.5) * d * 0.4, h + 1.3, cz + (r() - 0.5) * w * 0.5)); // chimney
    }
  };
  // the left row: the stairwell building stands between z -2.2 and 11.9 (built above); the shop next door, then a
  // gap that lets the sea glint through, then the last block before the street opens at the harbour
  building(-9.2, 0, -16, -2.2, 10, FACADE[0], 1, false);   // the shop building (its front is dressed below)
  building(-9.2, 0, -30.5, -19.5, 12.5, FACADE[1], 1);     // far left block: the gap at z -19.5..-16 is a slot to the sea
  
  // the right row, seen across the road: staggered blocks with a gap at z -24..-21
  let z = 12, i = 0;
  while (z > -38) {
    const w = 8 + r() * 5, h = 9 + r() * 5.5;
    building(ROAD_X + 0.4, ROAD_X + 10, z - w, z, h, FACADE[i % 3], -1);
    z -= w + (i === 3 ? 3.2 : 0.35);
    i++;
  }
  // the harbour end: the street stops at a low parapet, the sea lies beyond it
  const par = mat(LIGHT(P.plasterWorn, 0.98), { roughness: 0.9 });
  add(box(ROAD_X + 0.6, 1.35, 0.5, par, (ROAD_X + 0.6) / 2, 0.67, STREET_Z1 - 0.25));
  add(box(ROAD_X + 0.6, 0.16, 0.72, mat(LIGHT(P.plaster, 1.02), { roughness: 0.85 }), (ROAD_X + 0.6) / 2, 1.42, STREET_Z1 - 0.25)); // coping
  add(box(ROAD_X + 0.6, 1.6, 0.5, mat(DARK(P.plasterWorn, 0.6), { roughness: 0.95 }), (ROAD_X + 0.6) / 2, -0.6, STREET_Z1 - 0.4)); // quay face
  // the sea: palette blue lifted until it reads as water at forty studs, a slow swell in the map
  const seaCanvas = noiseCanvas({ size: 256, seed: p.seed + 31, dark: DARK(P.blue, 1.15), light: LIGHT(P.blue, 1.95), baseCells: 6, octaves: 4, contrast: 1.1, grain: 0.2 });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 520), new THREE.MeshStandardMaterial({
    map: toTexture(seaCanvas, [30, 20]), color: "#ffffff", roughness: 0.42, metalness: 0.1,
  }));
  sea.rotation.x = -Math.PI / 2; sea.position.set(0, 0.2, STREET_Z1 - 280);
  sea.receiveShadow = false; sea.castShadow = false;
  scene.add(sea);
  // a breakwater and two boats, so the water has something in it to give it distance
  add(box(150, 1.1, 3, mat(DARK(P.plasterWorn, 0.8), { roughness: 0.95 }), -10, 0.7, STREET_Z1 - 95));
  for (const [bx, bz, yaw] of [[9.5, -44, 0.35], [-13, -52, -0.2]] as [number, number, number][]) {
    const hull = new THREE.Mesh(BOX, mat(DARK(P.wood, 0.9), { roughness: 0.9 }));
    hull.scale.set(3.2, 1.1, 9); hull.position.set(bx, 0.45, bz); hull.rotation.y = yaw;
    const rim = box(3.5, 0.22, 9.3, mat(P.red, { roughness: 0.85 }), bx, 1.05, bz, yaw);
    const cabin = box(2, 1.4, 2.6, mat(P.blue, { roughness: 0.85 }), bx + 0.4, 1.8, bz - 2.4, yaw);
    const mast = tube([bx, 1, bz + 2.2], [bx, 8.5, bz + 2.2], 0.09, mat(P.woodDark, { roughness: 0.9 }), 6);
    add(hull); add(rim); add(cabin); add(mast);
  }
};

// ---------------------------------------------------------------- the shop front, the kiosk, the wires
const buildFronts = (scene: THREE.Scene, p: StairStreetParams, add: Add) => {
  const r = rng(p.seed + 200);
  const wood = mat(P.wood, { roughness: 0.9 }), woodDark = mat(P.woodDark, { roughness: 0.95 });
  const paint = mat(P.metal, { roughness: 0.6, metalness: 0.45 }), red = mat(P.red, { roughness: 0.85 });
  const cream = mat(P.plaster, { roughness: 0.9 });

  // --- the big painted shop sign: a board fixed proud of the wall, the lettering painted on its face
  const signTex = toTexture(signCanvas(p.shopSign, { bg: P.metal, ink: P.plaster, frame: LIGHT(P.plaster, 1.02), seed: p.seed + 41, w: 1024, h: 256 }), [1, 1]);
  const signFace = mat("#ffffff", { roughness: 0.85, map: signTex });
  const SZ0 = -14.0, SZ1 = -5.4, SY0 = 4.7, SY1 = 6.9;
  const board = new THREE.Mesh(BOX, [signFace, cream, cream, cream, cream, cream]);
  board.scale.set(0.14, SY1 - SY0, SZ1 - SZ0);
  board.position.set(0.09, (SY0 + SY1) / 2, (SZ0 + SZ1) / 2);
  add(board);
  add(box(0.2, 0.12, SZ1 - SZ0 + 0.2, paint, 0.1, SY1 + 0.06, (SZ0 + SZ1) / 2)); // rails the board is nailed to
  add(box(0.2, 0.12, SZ1 - SZ0 + 0.2, paint, 0.1, SY0 - 0.06, (SZ0 + SZ1) / 2));
  add(box(0.2, 0.12, 0.2, paint, 0.1, (SY0 + SY1) / 2, SZ0 - 0.06));
  add(box(0.2, 0.12, 0.2, paint, 0.1, (SY0 + SY1) / 2, SZ1 + 0.06));

  // --- the shop window: a deep reveal, a cream frame, a dark pane with a warm strip of shop light behind it
  const WZ0 = -13.4, WZ1 = -6.6, WY0 = 0.9, WY1 = 3.5;
  add(box(0.22, WY1 - WY0, WZ1 - WZ0, mat(DARK(P.blue, 0.55), { roughness: 0.5 }), 0.02, (WY0 + WY1) / 2, (WZ0 + WZ1) / 2)); // glass
  add(box(0.3, 0.16, WZ1 - WZ0 + 0.3, cream, 0.06, WY1, (WZ0 + WZ1) / 2));
  add(box(0.3, 0.16, WZ1 - WZ0 + 0.3, cream, 0.06, WY0, (WZ0 + WZ1) / 2));
  add(box(0.3, WY1 - WY0, 0.16, cream, 0.06, (WY0 + WY1) / 2, WZ0));
  add(box(0.3, WY1 - WY0, 0.16, cream, 0.06, (WY0 + WY1) / 2, WZ1));
  for (const z of [-11.5, -8.6]) add(box(0.26, WY1 - WY0, 0.1, cream, 0.05, (WY0 + WY1) / 2, z)); // mullions
  add(box(0.12, 0.08, WZ1 - WZ0 - 0.4, mat(P.glow, { roughness: 0.6, emissive: P.pool, emissiveIntensity: 0.8 }), -0.06, WY1 - 0.35, (WZ0 + WZ1) / 2)); // shop light inside
  add(box(0.4, 0.1, WZ1 - WZ0 + 0.5, mat(LIGHT(P.plasterWorn, 1.03), { roughness: 0.9 }), 0.14, WY0 - 0.1, (WZ0 + WZ1) / 2)); // sill
  // --- the shop door and its step
  const SD = -14.6; // the shop door, at the far end of the shop
  add(box(0.18, 3.1, 1.4, wood, 0.04, 1.55, SD));
  add(box(0.2, 1.2, 1.1, mat(DARK(P.blue, 0.6), { roughness: 0.5 }), 0.09, 2.3, SD)); // glass panel
  add(box(0.3, 0.16, 1.7, cream, 0.08, 3.16, SD));
  add(box(0.12, 0.12, 0.12, mat("#3a3a42", { roughness: 0.5, metalness: 0.5 }), 0.16, 1.2, SD + 0.55));
  add(box(0.9, 0.14, 1.9, mat(LIGHT(P.plasterWorn, 1.02), { roughness: 0.9 }), 0.45, 0.07, SD)); // the shop's step onto the pavement

  // --- a striped awning over the window: a slope of red with a scalloped hem
  const aw = 1.55, ay0 = 3.62, ay1 = 4.1;
  const slope = box(aw, 0.1, WZ1 - WZ0 + 0.5, red, aw / 2, (ay0 + ay1) / 2, (WZ0 + WZ1) / 2);
  slope.rotation.z = -0.34;
  add(slope);
  for (let k = 0; k < 11; k++) {
    const z = WZ0 - 0.1 + (k * (WZ1 - WZ0 + 0.5)) / 10;
    add(box(0.14, 0.26, 0.34, k % 2 ? cream : red, aw - 0.06, ay0 - 0.06, z)); // the hem, one tab at a time
  }
  add(box(aw, 0.12, 0.1, woodDark, aw / 2, ay1 + 0.02, (WZ0 + WZ1) / 2)); // the head rail
  add(tube([0.05, ay0 - 0.5, WZ0], [aw, ay0 + 0.02, WZ0], 0.05, woodDark, 6)); // the stays
  add(tube([0.05, ay0 - 0.5, WZ1], [aw, ay0 + 0.02, WZ1], 0.05, woodDark, 6));

  // --- a small hanging sign on a bracket by the door, square on to the street so it reads in depth
  const hang = new THREE.Mesh(BOX, [cream, cream, cream, cream, signFace, cream]);
  hang.scale.set(0.06, 0.75, 0.75);
  (hang as THREE.Mesh).material = [cream, cream, cream, cream, signFace, signFace];
  hang.position.set(0.62, 4.2, -5.9);
  add(hang);
  add(tube([0.02, 4.7, -5.9], [0.66, 4.7, -5.9], 0.05, paint, 6));
  add(tube([0.62, 4.7, -5.9], [0.62, 4.58, -5.9], 0.03, paint, 5));

  // --- the kiosk on the pavement: a green box with a real opening, a counter, a roof and a lamp under it
  const KX0 = 2.2, KX1 = 4.0, KZ0 = -18.9, KZ1 = -15.9, KY = PAVE_Y;
  const kx = (KX0 + KX1) / 2, kz = (KZ0 + KZ1) / 2, kw = KZ1 - KZ0;
  add(box(KX1 - KX0, 1.9, kw, paint, kx, KY + 0.95, kz));                     // body below the counter
  add(box(KX1 - KX0, 1.0, kw, paint, kx, KY + 3.0, kz));                      // the band above the opening
  add(box(KX1 - KX0 - 0.2, 1.0, kw - 0.28, mat(DARK(P.metal, 0.4), { roughness: 0.85 }), kx - 0.05, KY + 2.4, kz)); // the dark of the inside
  add(box(KX1 - KX0 + 0.12, 0.12, kw + 0.12, red, kx, KY + 1.94, kz));        // counter lip
  add(box(0.5, 0.09, kw - 0.2, wood, KX1 - 0.24, KY + 2.0, kz));              // counter board
  add(box(KX1 - KX0 + 0.62, 0.16, kw + 0.62, red, kx, KY + 3.56, kz));        // roof
  add(box(KX1 - KX0 + 0.3, 0.1, kw + 0.3, cream, kx, KY + 3.44, kz));         // ceiling under the roof
  const kioskTex = toTexture(signCanvas(p.kioskSign, { bg: P.red, ink: P.plaster, seed: p.seed + 43, w: 512, h: 128 }), [1, 1]);
  const kioskFace = mat("#ffffff", { roughness: 0.85, map: kioskTex });
  const kSign = new THREE.Mesh(BOX, [kioskFace, cream, cream, cream, cream, cream]);
  kSign.scale.set(0.06, 0.82, kw - 0.24); kSign.position.set(KX1 + 0.04, KY + 3.0, kz); add(kSign);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), mat(P.glow, { roughness: 0.4, emissive: P.pool, emissiveIntensity: 0.55 }));
  lamp.position.set(KX1 - 0.35, KY + 3.22, KZ0 + 0.55); add(lamp);
  add(tube([KX1 - 0.35, KY + 3.44, KZ0 + 0.55], [KX1 - 0.35, KY + 3.32, KZ0 + 0.55], 0.03, mat("#2a2622", { roughness: 0.9 }), 5));
  if (p.lamps) { const pl = new THREE.PointLight(new THREE.Color(P.pool), 16, 14, 2); pl.position.set(KX1 + 0.15, KY + 2.6, KZ0 + 1.0); scene.add(pl); }

  // --- the wires: two segments per span so every one sags (§5); the long run rides the poles down the pavement
  const wire = mat("#22242c", { roughness: 0.8 });
  for (let k = 0; k < 4; k++) {
    const z = -2.2 - k * 6.4 - r() * 1.4, y = 9.0 + r() * 1.7, sag = 0.55 + r() * 0.5;
    add(tube([0.05, y, z], [7.6, y - sag, z + 0.15], 0.045, wire, 5));
    add(tube([7.6, y - sag, z + 0.15], [ROAD_X - 0.1, y + 0.15 + r() * 0.5, z - 0.1], 0.045, wire, 5));
  }
  const poles = [8.6, -12.5, -24.5];
  for (const z of poles) {
    add(tube([3.62, 0, z], [3.62, 8.6, z], 0.09, wood, 7));
    add(box(0.11, 0.11, 1.1, wood, 3.62, 8.2, z));
  }
  for (let k = 0; k < poles.length - 1; k++) {
    const z0 = poles[k], z1 = poles[k + 1], zm = (z0 + z1) / 2;
    add(tube([3.62, 8.4, z0], [3.62, 7.7, zm], 0.05, wire, 5));
    add(tube([3.62, 7.7, zm], [3.62, 8.4, z1], 0.05, wire, 5));
  }
  // one bulb strung off a span, so the night has a warm point over the street that is not a lamp post
  add(tube([7.6, 9.0, -6.1], [7.6, 8.3, -6.1], 0.02, wire, 4));
  const strung = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), mat(P.glow, { roughness: 0.4, emissive: P.pool, emissiveIntensity: 0.95 }));
  strung.position.set(7.6, 8.2, -6.1); add(strung);

  // --- the wall lamp over the stairwell door: a bracket, a shade, a bulb
  add(tube([0.05, 4.35, -0.3], [0.55, 4.35, -0.3], 0.045, mat("#2a2a30", { roughness: 0.5, metalness: 0.5 }), 6));
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.3, 8, 1, true), mat(P.metal, { roughness: 0.6, metalness: 0.45 }));
  shade.position.set(0.55, 4.3, -0.3); shade.rotation.x = Math.PI; add(shade);
  const doorBulb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), mat(P.glow, { roughness: 0.4, emissive: P.pool, emissiveIntensity: 0.95 }));
  doorBulb.position.set(0.55, 4.16, -0.3); add(doorBulb);
};

// ---------------------------------------------------------------- dressing: tier 2 furniture and tier 3 clutter
const dressing = (scene: THREE.Scene, p: StairStreetParams, add: Add) => {
  const r = rng(p.seed + 300);
  const wood = mat(P.wood, { roughness: 0.9 }), woodDark = mat(P.woodDark, { roughness: 0.95 });
  const paint = mat(P.metal, { roughness: 0.6, metalness: 0.45 }), red = mat(P.red, { roughness: 0.85 });
  const blue = mat(P.blue, { roughness: 0.85 }), cream = mat(P.plaster, { roughness: 0.9 });
  const tin = mat("#8d8a80", { roughness: 0.55, metalness: 0.4 });
  /** every prop gets its own yaw and a colour jitter (§2 step 4) */
  const yaw = () => r() * Math.PI * 2;
  const jit = (m: THREE.MeshStandardMaterial) => {
    const c = m.clone(); c.color.multiplyScalar(0.92 + r() * 0.16); return c;
  };

  // --- tier 2: a chair that does not match anything, a stone bench along the wall, a crate used as a table
  const chair = (x: number, y: number, z: number, a: number, m: THREE.Material) => {
    const seat = box(1.15, 0.14, 1.15, m, x, y + 1.0, z, a);
    add(seat);
    add(box(1.15, 0.9, 0.12, m, x - Math.sin(a) * 0.52, y + 1.5, z - Math.cos(a) * 0.52, a)); // back
    for (const [dx, dz] of [[-0.48, -0.48], [0.48, -0.48], [-0.48, 0.48], [0.48, 0.48]])
      add(box(0.12, 1.0, 0.12, m, x + dx * Math.cos(a) + dz * Math.sin(a), y + 0.5, z - dx * Math.sin(a) + dz * Math.cos(a), a));
  };
  chair(-5.05, 0, -1.35, 0.5, jit(wood));
  // stone bench against the left wall of the lobby
  add(box(0.75, 0.5, 2.4, mat(P.plasterWorn, { roughness: 0.9 }), -5.18, 0.25, -0.15));
  add(box(0.9, 0.14, 2.5, mat(LIGHT(P.plasterWorn, 1.02), { roughness: 0.85 }), -5.16, 0.57, -0.15));
  add(box(0.9, 0.12, 2.5, mat(DARK(P.plasterWorn, 0.6), { roughness: 0.95 }), -5.16, 0.06, -0.15));
  // crate table
  add(box(1.1, 0.9, 1.1, jit(woodDark), -4.75, 0.45, 0.95, 0.35));

  // --- stairwell clutter: on the floor, the bench, the steps and the rail, where the camera looks
  const bucket = (x: number, y: number, z: number, m: THREE.Material) => {
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.3, 0.72, 9), m)).position.set(x, y + 0.36, z);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.06, 9), mat(DARK(P.red, 0.8), { roughness: 0.8 }))).position.set(x, y + 0.72, z);
  };
  bucket(-0.95, 0, -1.45, jit(red));
  const bottle = (x: number, y: number, z: number, m: THREE.Material, h = 0.52) => {
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, h, 8), m)).position.set(x, y + h / 2, z);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.16, 6), m)).position.set(x, y + h + 0.08, z);
  };
  bottle(-1.25, STEP_TOP(1), STEP_FRONT(1) + 0.6, mat("#2f5a3a", { roughness: 0.4 }));
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.24, 8), tin)).position.set(-2.05, STEP_TOP(3) + 0.12, STEP_FRONT(3) + 0.55);
  const rag = box(0.5, 0.06, 0.34, blue, -0.86, STEP_TOP(2) + 2.72, STEP_FRONT(2) + 0.3);
  rag.rotation.z = 0.16; rag.rotation.x = 0.1; add(rag); // a rag left over the rail
  add(box(0.62, 0.03, 0.46, cream, -1.35, 0.03, -0.65, 0.6));  // a newspaper on the lobby floor
  const tile = box(0.62, 0.05, 0.62, mat(P.tileVar, { roughness: 0.62 }), -5.42, 0.32, 0.55);
  tile.rotation.x = -1.35; tile.rotation.y = 0.2; add(tile); // a broken tile leaning on the wall
  add(box(0.24, 0.1, 0.16, mat(P.red, { roughness: 0.8 }), -1.05, STEP_TOP(0) + 0.05, STEP_FRONT(0) + 0.6, 0.7)); // matchbox
  const sack = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), jit(cream));
  sack.scale.set(1, 1.1, 0.85); sack.position.set(-5.1, 0.5, -1.55); add(sack);
  add(tube([-5.5, 0, 1.45], [-5.32, 2.3, 1.3], 0.05, woodDark, 6)); // broom handle
  const bristle = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.5, 7), mat("#a08a52", { roughness: 1 }));
  bristle.position.set(-5.3, 0.24, 1.31); add(bristle);
  for (const dz of [-0.16, 0.16]) add(box(0.24, 0.07, 0.13, mat(DARK(P.woodDark, 0.9), { roughness: 0.95 }), -0.72, 0.035, -0.85 + dz, yaw())); // a pair of sandals by the door
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 10), tin)).position.set(-3.4, STEP_TOP(4) + 0.05, STEP_FRONT(4) + 0.6); // a coil of wire
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.16, 8), cream)).position.set(-5.05, 0.72, 0.35); // a bowl on the bench

  // --- street clutter: pavement level, clear of the kiosk and the shop's step
  const PY = PAVE_Y;
  const crate = (x: number, y: number, z: number, a: number, s = 1) => {
    add(box(1.1 * s, 0.85 * s, 1.1 * s, jit(woodDark), x, y + 0.43 * s, z, a));
    for (const [dx, dz] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]])
      add(box(0.1, 0.9 * s, 0.1, wood, x + (dx * s) * Math.cos(a) + (dz * s) * Math.sin(a), y + 0.45 * s, z - (dx * s) * Math.sin(a) + (dz * s) * Math.cos(a), a));
  };
  add(box(0.95, 0.02, 0.72, mat(DARK(P.blue, 0.62), { roughness: 0.18, metalness: 0.25 }), 2.85, PY + 0.01, -1.9, 0.4)); // a puddle
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.09, 10), tin)).position.set(2.0, PY + 0.05, -7.3); // a hoop of wire
  crate(1.3, PY, -1.35, 0.9, 0.75);
  crate(0.9, PY, -13.3, 0.25);
  crate(1.0, PY + 0.85, -13.25, 0.55, 0.8);
  add(box(1.15, 0.1, 1.15, wood, 1.0, PY + 1.5, -13.25, 0.4)); // a board on top of the stack
  const streetSack = new THREE.Mesh(new THREE.SphereGeometry(0.46, 8, 6), jit(cream));
  streetSack.scale.set(1, 1.15, 0.8); streetSack.position.set(0.45, PY + 0.52, -9.6); add(streetSack);
  bucket(0.45, PY, -15.6, jit(red));
  bucket(2.35, PY, -17.4, jit(blue));
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.3, 0.9, 9), jit(paint))).position.set(3.1, PY + 0.45, -11.9); // a bin by the kerb
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.08, 9), red)).position.set(3.1, PY + 0.94, -11.9);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.12, 10), mat("#a08a52", { roughness: 1 }))).position.set(1.05, PY + 0.06, -11.4); // coiled rope
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.16, 10), mat("#a08a52", { roughness: 1 }))).position.set(1.05, PY + 0.14, -11.4);
  add(new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.44, 0.3, 9), mat("#9a7a4a", { roughness: 1 }))).position.set(2.3, PY + 0.15, -19.2); // a fish basket
  chair(0.75, PY, -6.6, -0.7, jit(woodDark));
  for (const dz of [-0.15, 0.15]) add(box(0.22, 0.07, 0.12, mat(DARK(P.woodDark, 0.9), { roughness: 0.95 }), 0.42, PY + 0.035, -15.5 + dz, yaw())); // sandals by the shop door
  add(box(0.5, 0.02, 0.36, cream, 1.7, PY + 0.01, -14.9, 0.9)); // a flattened carton on the pavement
  for (const dz of [-0.16, 0.16]) add(box(0.24, 0.07, 0.13, mat(DARK(P.woodDark, 0.9), { roughness: 0.95 }), 0.5, PY + 0.035, -1.35 + dz, yaw())); // sandals left by the stairwell door
  // three bottles on the kiosk counter, each at its own angle
  for (let k = 0; k < 3; k++) bottle(3.8, PAVE_Y + 2.04, -18.35 + k * 0.75, mat(k === 1 ? "#2f5a3a" : P.blue, { roughness: 0.4 }), 0.5);
  crate(3.55, PY, -15.0, 0.15, 0.7);
  // a bench outside the shop, facing the street
  const BZ = 4.6;
  add(box(0.72, 0.14, 2.6, wood, 0.62, PY + 0.95, BZ, 0));              // seat
  add(box(0.12, 0.9, 2.6, wood, 0.32, PY + 1.55, BZ, 0));               // back
  add(box(0.1, 0.1, 2.6, woodDark, 0.32, PY + 2.02, BZ, 0));            // top rail
  for (const dz of [-1.05, 1.05]) {                                     // legs and arms, so it cannot read as a table
    add(box(0.5, 0.95, 0.14, woodDark, 0.62, PY + 0.47, BZ + dz, 0));
    add(box(0.6, 0.1, 0.1, woodDark, 0.62, PY + 1.6, BZ + dz, 0));
  }
};

// ---------------------------------------------------------------- the set
export const buildStairStreet = (scene: THREE.Scene, p: StairStreetParams) => {
  const spots: [number, number, number][] = [];
  const add = adder(scene);
  buildStairwell(scene, p, add, spots);
  buildStreet(scene, p, add, spots);
  buildFronts(scene, p, add);
  dressing(scene, p, add);

  // Placement API. y is the surface the feet stand on; the reel currently puts every actor at y = 0, so the
  // pavement spots carry their 0.14 kerb height in y and a 0.14 sink on screen (invisible under the shoes).
  spots.push(
    [-3.6, 0, 1.05],   // seated, back to the first step, facing the door (yaw 180)
    [-2.4, 0, -1.05],  // seated, back to the back wall, facing up the stairs (yaw 0)
    [-1.35, 0, 0.35],  // standing in the lobby, by the rail
    [-4.85, 0, -0.45], // standing in the lobby, by the bench
    [-1.2, 0, -0.6],   // standing in the door opening
    [1.25, PAVE_Y, -2.4],   // pavement, in front of the stairwell door
    [2.5, PAVE_Y, -5.2],    // pavement, between the shop door and the kiosk
    [1.5, PAVE_Y, -13.8],   // pavement, by the far end of the shop window
    [4.9, 0, -6.2],    // gutter, road level
    [6.4, 0, -15.0],   // road, mid street
    [7.2, 0, -26.5],   // road, at the harbour end by the parapet
  );
  return { spots };
};
