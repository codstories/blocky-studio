// SET — a flat Egyptian rooftop: tiled deck, low parapet with an iron railing, water tanks, a laundry line,
// a satellite dish, a stair bulkhead with a door, and beyond it the town roofs and the sea.
// Scenes 10 (the roof at 4:38), 11 (the railing gives way), 12 (the morning after).
// Units are studs, the deck is y = 0, the open side of the roof faces -Z (the town and the sea).
// Every value here is a pure function of (params, seed): no Math.random, no clocks.
import * as THREE from "three";
import { rng } from "../core/rng";
import { makeCanvas, noiseCanvas, toTexture } from "../tex/textures";
import { fieldFromCanvas, reliefMaterial, type Field } from "../tex/relief";
import type { Vfx } from "../vfx";

export type EgyptRoofParams = {
  seed: number;
  /** night version: town windows glow, the two practicals burn warm */
  night: boolean;
  /** "intact" for scenes 10 and 12's untouched stretch; "broken" is the railing that gave way in scene 11 */
  railing: "intact" | "broken";
  /** the railing giving way inside a single shot: at frame `at` the bay in front of the boy tears out over `dur`
   *  frames and the wreckage is left in place. Scene 11's break is one continuous action, so it is driven from the
   *  shot's own timeline instead of being two static states either side of a cut. */
  railingBreak: { at: number; dur: number } | null;
  /** the laundry line; a shot may drop it to clear the frame */
  laundry: boolean;
  /** deck size in studs: half width (x) and half depth (z) */
  deck: { halfX: number; halfZ: number };
  /** how far the town stands beyond the parapet and how far the sea starts */
  town: { z0: number; z1: number; sea: number };
};

export const ROOF_DEFAULTS: EgyptRoofParams = {
  seed: 38,
  night: false,
  railing: "intact",
  railingBreak: null,
  laundry: true,
  deck: { halfX: 13, halfZ: 9 },
  town: { z0: 12, z1: 44, sea: 52 },
};

/** the same roof at night: only the practicals and the town change, the geometry is identical */
export const ROOF_NIGHT: EgyptRoofParams = { ...ROOF_DEFAULTS, night: true };

// ---------------------------------------------------------------- palette (docs/SET_STYLE_SPEC.md section 3, locked)
const C = {
  plaster: "#e8ddc8", plasterWorn: "#c9b89c", plasterDark: "#a8957c",
  tile: "#d9cbb2", tileVar: "#b8a68c", tileJoint: "#8a7a66",
  wood: "#6b4a30", woodDark: "#49321f", metal: "#3f6b4a", red: "#8a3a32", blue: "#2b3a67",
  lamp: "#ffd9a0", pool: "#ffb066", nightSky: "#1e3d70",
};
const darken = (hex: string, k: number) => "#" + new THREE.Color(hex).multiplyScalar(k).getHexString();

// ---------------------------------------------------------------- textures (built once per module, per spec section 2)
const stain = (ctx: CanvasRenderingContext2D, S: number, r: () => number, n: number) => {
  for (let i = 0; i < n; i++) {
    const x = r() * S, y = r() * S, rad = S * (0.04 + r() * 0.12);
    const g = ctx.createRadialGradient(x, y, 1, x, y, rad);
    g.addColorStop(0, `rgba(90,70,50,${(0.05 + r() * 0.07).toFixed(3)})`);
    g.addColorStop(1, "rgba(90,70,50,0)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
  }
};

/** plaster: noise base, painted stains, a few hairline cracks; relief comes from the same drawing */
let plasterTex: { canvas: HTMLCanvasElement; field: Field } | null = null;
const plasterSurface = (seed: number) => {
  if (plasterTex) return plasterTex;
  const S = 512, base = noiseCanvas({ size: S, seed, dark: C.plasterWorn, light: C.plaster, baseCells: 5, octaves: 4, contrast: 1.1, grain: 0.16 });
  const ctx = base.getContext("2d")!, r = rng(seed + 5);
  stain(ctx, S, r, 9);
  // trowel marks: short arcs of a slightly lighter plaster, and a few blown patches showing the darker render below
  ctx.strokeStyle = "rgba(255,250,235,0.10)"; ctx.lineWidth = 3; ctx.lineCap = "round";
  for (let i = 0; i < 40; i++) {
    const x = r() * S, y = r() * S, a = r() * Math.PI * 2, l = 20 + r() * 60;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 6, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
  }
  for (let i = 0; i < 5; i++) {
    const x = r() * S, y = r() * S, w = 20 + r() * 50, h = 14 + r() * 40;
    ctx.fillStyle = C.plasterDark; ctx.globalAlpha = 0.35; ctx.fillRect(x, y, w, h); ctx.globalAlpha = 1;
  }
  const f = fieldFromCanvas(base);
  const n = noiseCanvas({ size: S, seed: seed + 9, dark: "#000000", light: "#ffffff", baseCells: 30, octaves: 3, contrast: 1, grain: 0.5 });
  const nf = fieldFromCanvas(n);
  for (let i = 0; i < f.data.length; i++) f.data[i] = f.data[i] * 0.82 + nf.data[i] * 0.18;
  plasterTex = { canvas: base, field: f };
  return plasterTex;
};
const plasterMat = (seed: number) => {
  const p = plasterSurface(seed);
  return reliefMaterial(copyCanvas(p.canvas), p.field, { repeat: [2, 2], strength: 1.2, cavity: 0.35, roughness: 0.9 });
};

/** roof deck tiles: a grid drawn into noise, joints dark, one row offset, 2% of tiles missing */
let deckTex: { canvas: HTMLCanvasElement; field: Field } | null = null;
const deckSurface = (seed: number) => {
  if (deckTex) return deckTex;
  const S = 512, n = 8, h = S / n, r = rng(seed + 31);
  const { canvas, ctx } = makeCanvas(S);
  const base = noiseCanvas({ size: S, seed: seed + 3, dark: C.tileVar, light: C.tile, baseCells: 6, octaves: 4, contrast: 1.15, grain: 0.2 });
  ctx.drawImage(base, 0, 0);
  const a = new THREE.Color(C.tileVar), b = new THREE.Color(C.tile), c = new THREE.Color();
  for (let row = 0; row < n; row++) {
    const off = (row === 3 ? 0.3 : 0) * h;           // one row of the grid is offset (edge chip rule)
    for (let col = -1; col < n + 1; col++) {
      if (r() < 0.02) continue;                       // 2% of the tiles are gone
      c.copy(a).lerp(b, r());
      const x = col * h + off, y = row * h;
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = "#" + c.getHexString();
      ctx.fillRect(x + 3, y + 3, h - 6, h - 6);
      ctx.globalAlpha = 1;
      // a bright worn arris along the top edge of each tile and a dark joint below
      ctx.fillStyle = "rgba(255,250,238,0.18)"; ctx.fillRect(x + 3, y + 3, h - 6, 2);
      ctx.fillStyle = "rgba(60,48,38,0.22)"; ctx.fillRect(x + 3, y + h - 4, h - 6, 2);
    }
  }
  ctx.strokeStyle = C.tileJoint; ctx.lineWidth = 3;
  for (let i = 0; i <= n; i++) { ctx.beginPath(); ctx.moveTo(0, i * h); ctx.lineTo(S, i * h); ctx.stroke(); }
  stain(ctx, S, r, 7);
  const f = fieldFromCanvas(canvas);
  deckTex = { canvas, field: f };
  return deckTex;
};
const deckMat = (seed: number) => {
  const d = deckSurface(seed);
  return reliefMaterial(copyCanvas(d.canvas), d.field, { repeat: [8, 8], strength: 1.4, cavity: 0.15, roughness: 0.62 });
};

/** fabric: a coarse weave for the laundry, one texture reused with per-item tint */
let fabricTex: THREE.Texture | null = null;
const fabricMap = (seed: number) => {
  if (fabricTex) return fabricTex;
  const S = 256, { canvas, ctx } = makeCanvas(S);
  ctx.drawImage(noiseCanvas({ size: S, seed, dark: "#cfc6b4", light: "#ffffff", baseCells: 8, octaves: 4, contrast: 0.9, grain: 0.35 }), 0, 0);
  ctx.globalAlpha = 0.10; ctx.strokeStyle = "#6b6154"; ctx.lineWidth = 1;
  for (let i = 0; i < S; i += 4) { ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(S, i); ctx.stroke(); ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, S); ctx.stroke(); }
  ctx.globalAlpha = 1;
  fabricTex = toTexture(canvas, [2, 2]);
  return fabricTex;
};

// ---------------------------------------------------------------- small builders
type Mat = THREE.Material;
const M = (color: string, roughness = 0.9, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
/** per-instance colour jitter of +-8% luminance: never two props at exactly the same value */
const jitter = (m: THREE.MeshStandardMaterial, r: () => number) => {
  const k = 0.92 + r() * 0.16, c = m.clone();
  c.color = m.color.clone().multiplyScalar(k);
  return c;
};
/** a fresh copy of a cached canvas: reliefMaterial bakes cavity into the canvas it is given, so never hand it the cache */
const copyCanvas = (src: HTMLCanvasElement) => {
  const { canvas, ctx } = makeCanvas(src.width, src.height);
  ctx.drawImage(src, 0, 0);
  return canvas;
};
const mesh = (g: THREE.BufferGeometry, m: Mat, cast = true, receive = true) => {
  const o = new THREE.Mesh(g, m);
  o.castShadow = cast; o.receiveShadow = receive;
  return o;
};
const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; return o; };
/** a 0.12-stud dark skirt so nothing meets the deck in a clean line */
const skirt = (parent: THREE.Object3D, w: number, d: number, x: number, z: number, h = 0.12, m: Mat) => {
  parent.add(at(mesh(new THREE.BoxGeometry(w, h, d), m), x, h / 2, z));
};
/** a cable that sags: three segments, never a straight line */
const sag = (a: THREE.Vector3, b: THREE.Vector3, drop: number, m: Mat, radius = 0.045) => {
  const g = new THREE.Group(), mid = a.clone().add(b).multiplyScalar(0.5);
  const pts = [a, a.clone().lerp(mid, 0.5).setY(a.y + (mid.y - a.y) * 0.5 - drop * 0.72), mid.clone().setY(mid.y - drop), b.clone().lerp(mid, 0.5).setY(b.y + (mid.y - b.y) * 0.5 - drop * 0.72), b];
  for (let i = 0; i < 4; i++) {
    const p = pts[i], q = pts[i + 1], d = q.clone().sub(p), len = d.length();
    const seg = mesh(new THREE.CylinderGeometry(radius, radius, len, 4), m);
    seg.position.copy(p).add(q).multiplyScalar(0.5);
    seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    g.add(seg);
  }
  return g;
};

// ---------------------------------------------------------------- the set
export const buildEgyptRoof = (scene: THREE.Scene, p: EgyptRoofParams) => {
  const r = rng(p.seed);
  const HX = p.deck.halfX, HZ = p.deck.halfZ;
  const root = new THREE.Group();
  scene.add(root);

  const mDeck = deckMat(p.seed);
  const mPlaster = plasterMat(p.seed);
  const mCoping = M(C.plaster, 0.85);
  const mWood = M(C.wood, 0.9);
  const mWoodDark = M(C.woodDark, 0.95);
  const mMetal = M(C.metal, 0.6, 0.45);       // painted metal: the railing, the door, the tank frame
  const mIron = M(darken(C.blue, 0.42), 0.5, 0.55);
  const mRed = M(C.red, 0.75, 0.15);
  const mSkirt = M(darken(C.plasterDark, 0.55), 0.95);
  const mDark = M(darken(C.woodDark, 0.7), 0.9);
  const mFabric = (hex: string, rough = 1) => new THREE.MeshStandardMaterial({ map: fabricMap(p.seed), color: hex, roughness: rough });

  // ---- tier 1: the deck slab, its parapet and the coping
  const slab = mesh(new THREE.BoxGeometry(2 * HX, 1.2, 2 * HZ), mPlaster);
  at(slab, 0, -0.62, 0);
  root.add(slab);
  const deck = mesh(new THREE.PlaneGeometry(2 * HX, 2 * HZ), mDeck, false, true);
  deck.rotation.x = -Math.PI / 2; deck.position.y = 0.002;
  root.add(deck);
  // a dark edge under the slab so the roof does not end in a clean line against the town
  root.add(at(mesh(new THREE.BoxGeometry(2 * HX + 0.5, 0.5, 2 * HZ + 0.5), mSkirt), 0, -1.4, 0));

  const PW = 1.3, PT = 0.9;                     // parapet height and thickness
  const wall = (w: number, d: number, x: number, z: number, h = PW) => {
    const g = new THREE.Group();
    g.add(at(mesh(new THREE.BoxGeometry(w, h, d), mPlaster), 0, h / 2, 0));
    g.add(at(mesh(new THREE.BoxGeometry(w + 0.24, 0.16, d + 0.24), mCoping), 0, h + 0.07, 0)); // coping slab, slightly proud
    g.position.set(x, 0, z);
    root.add(g);
    return g;
  };
  wall(2 * HX, PT, 0, -HZ + PT / 2);            // front (the sea side)
  wall(2 * HX, PT, 0, HZ - PT / 2);             // back
  wall(PT, 2 * HZ - 2 * PT, -HX + PT / 2, 0);   // left
  wall(PT, 2 * HZ - 2 * PT, HX - PT / 2, 0);    // right
  // skirts: a dark line at the foot of every parapet, inside
  skirt(root, 2 * HX - 0.2, 0.16, 0, -HZ + PT + 0.06, 0.12, mSkirt);
  skirt(root, 0.16, 2 * HZ - 0.2, -HX + PT + 0.06, 0, 0.12, mSkirt);
  skirt(root, 0.16, 2 * HZ - 0.2, HX - PT - 0.06, 0, 0.12, mSkirt);
  skirt(root, 2 * HX - 0.2, 0.16, 0, HZ - PT - 0.06, 0.12, mSkirt);

  const dado = mesh(new THREE.BoxGeometry(2 * HX - 2 * PT, 0.42, 0.05), M(darken(C.blue, 0.95), 0.85));
  at(dado, 0, 0.62, -HZ + PT + 0.03);
  root.add(dado);
  // a folded chair leaning on the parapet, and a broom, to break the long band
  const chair = new THREE.Group();
  chair.add(at(mesh(new THREE.BoxGeometry(1.3, 0.12, 1.2), jitter(mWood, r)), 0, 1.05, 0));
  chair.add(at(mesh(new THREE.BoxGeometry(1.3, 1.1, 0.12), jitter(mWood, r)), 0, 1.55, -0.5));
  for (const dx of [-0.55, 0.55]) for (const dz of [-0.5, 0.5]) chair.add(at(mesh(new THREE.BoxGeometry(0.1, 1.05, 0.1), mWoodDark), dx, 0.52, dz));
  at(chair, 2.1, 0, -7.0, -0.5); chair.rotation.z = 0.06;
  root.add(chair);

  // ---- the iron railing on the front parapet (and short returns on the two side walls)
  const RAIL_H = 1.15, bar = new THREE.CylinderGeometry(0.055, 0.055, RAIL_H, 5);
  const railTop = (len: number) => mesh(new THREE.CylinderGeometry(0.075, 0.075, len, 6), mIron);
  const railingRun = (len: number, n: number, skip: number) => {
    const g = new THREE.Group(), step = len / n;
    const postX = (i: number) => -len / 2 + i * step;
    for (let i = 0; i <= n; i++) {
      if (i === skip) continue;
      const post = mesh(new THREE.CylinderGeometry(0.075, 0.075, RAIL_H, 6), mIron);
      post.position.set(postX(i), RAIL_H / 2, 0);
      g.add(post);
      if (i < n) for (let b = 1; b < 4; b++) {          // vertical bars between two posts
        const v = mesh(bar, mIron);
        v.position.set(postX(i) + (b / 4) * step, RAIL_H / 2, 0);
        g.add(v);
      }
    }
    // rails run post to post, so a torn-out bay leaves a real gap rather than a rail crossing it
    for (let i = 0; i < n; i++) {
      if (i === skip || i + 1 === skip) continue;
      for (const [y, r2] of [[RAIL_H, 0.085], [RAIL_H * 0.52, 0.055]] as [number, number][]) {
        const seg = mesh(new THREE.CylinderGeometry(r2, r2, step + 0.1, 6), mIron);
        seg.rotation.z = Math.PI / 2;
        seg.position.set(postX(i) + step / 2, y, 0);
        g.add(seg);
      }
    }
    return g;
  };
  const breaking = !!p.railingBreak;
  const front = railingRun(2 * HX - 2, 10, p.railing === "broken" || breaking ? 5 : -1);
  at(front, 0, PW + 0.15, -HZ + PT / 2);
  root.add(front);
  for (const sx of [-1, 1]) {
    const side = railingRun(6, 3, -1);
    at(side, sx * (HX - PT / 2), PW + 0.15, -HZ + PT + 3.1);
    side.rotation.y = Math.PI / 2;
    root.add(side);
  }
  const RAIL_Z = -HZ + PT / 2, RAIL_Y = PW + 0.15;
  // the bay that tears out in scene 11: the same geometry the run leaves out, built as its own group so a shot can
  // tip it out of the gap and drop it while the camera watches, instead of cutting between two static states
  let breakBay: THREE.Group | null = null;
  if (breaking) {
    const step = (2 * HX - 2) / 10, g = new THREE.Group();
    for (let i = 4; i <= 6; i++) {
      const post = mesh(new THREE.CylinderGeometry(0.075, 0.075, RAIL_H, 6), mIron);
      post.position.set((i - 5) * step, RAIL_H / 2, 0);
      g.add(post);
    }
    for (let i = 4; i < 6; i++) {
      for (let b = 1; b < 4; b++) {
        const v = mesh(bar, mIron);
        v.position.set((i - 5) * step + (b / 4) * step, RAIL_H / 2, 0);
        g.add(v);
      }
      for (const [y, r2] of [[RAIL_H, 0.085], [RAIL_H * 0.52, 0.055]] as [number, number][]) {
        const seg = mesh(new THREE.CylinderGeometry(r2, r2, step + 0.1, 6), mIron);
        seg.rotation.z = Math.PI / 2;
        seg.position.set((i - 5) * step + step / 2, y, 0);
        g.add(seg);
      }
    }
    g.position.set(0, RAIL_Y, RAIL_Z);
    root.add(g);
    breakBay = g;
  }
  let debris: THREE.Group | null = null;
  if (p.railing === "broken" || breaking) {
    // scene 11: one bay torn out. Two bars bent outward, a top rail hanging by one end, the torn bay on the deck.
    debris = new THREE.Group();
    root.add(debris);
    const bx = -2 * HX / 10 * 1.2 + 0.2, bz = -HZ + PT / 2;
    const g = new THREE.Group();
    for (const [dx, tilt, len] of [[-0.5, 0.55, 0.95], [0.15, -0.35, 1.25], [0.62, 0.9, 0.7]] as [number, number, number][]) {
      const b = mesh(new THREE.CylinderGeometry(0.05, 0.05, len, 5), mIron);
      b.position.set(dx, RAIL_H - len / 2 + 0.15, 0.06);
      b.rotation.z = tilt; b.rotation.x = 0.25;
      g.add(b);
    }
    const hang = railTop(2.1); hang.rotation.z = Math.PI / 2 - 0.42; hang.rotation.x = 0.16;
    hang.position.set(0.75, RAIL_H - 0.18, 0.1);
    g.add(hang);
    const hang2 = railTop(1.3); hang2.rotation.z = Math.PI / 2 + 0.9; hang2.position.set(-1.1, RAIL_H * 0.5, 0.12);
    g.add(hang2);
    at(g, bx, PW + 0.15, bz);
    debris.add(g);
    // the torn bay lying on the deck, one end still hooked on the coping
    const fallen = railingRun(2.4, 2, -1);
    at(fallen, bx - 2.2, 0.1, bz + 1.7);
    fallen.rotation.set(-Math.PI / 2 + 0.08, 0.7, 0.12);
    debris.add(fallen);
    // scuff and chips where the coping broke
    const chipM = M(darken(C.plasterDark, 0.85), 0.95);
    for (let i = 0; i < 7; i++) {
      const c = mesh(new THREE.BoxGeometry(0.18 + r() * 0.3, 0.12 + r() * 0.16, 0.16 + r() * 0.3), chipM);
      at(c, bx + (r() - 0.5) * 3, 0.08, bz + 0.6 + r() * 1.9, r() * Math.PI * 2);
      c.rotation.z = (r() - 0.5) * 0.4;
      debris.add(c);
    }
    const scuff = mesh(new THREE.CircleGeometry(0.9, 10), M(darken(C.tileJoint, 0.9), 0.95), false, true);
    scuff.rotation.x = -Math.PI / 2; at(scuff, bx - 0.6, 0.012, bz + 2.4);
    debris.add(scuff);
    if (breaking) debris.visible = false;   // hidden until the bay has gone
  }

  // ---- tier 1: the stair bulkhead with its door (the only way down from the roof)
  const BX = 6.2, BZ = 2.8, BW = 5.6, BD = 5, BH = 5.4;
  const bulk = new THREE.Group();
  bulk.add(at(mesh(new THREE.BoxGeometry(BW, BH, BD), mPlaster), 0, BH / 2, 0));
  // its flat roof, a small lip round the edge and a bit of the building's own parapet
  bulk.add(at(mesh(new THREE.BoxGeometry(BW + 0.3, 0.2, BD + 0.3), mCoping), 0, BH + 0.08, 0));
  for (const [w, d, x, z] of [[BW + 0.3, 0.22, 0, -BD / 2 - 0.04], [BW + 0.3, 0.22, 0, BD / 2 + 0.04], [0.22, BD + 0.3, -BW / 2 - 0.04, 0], [0.22, BD + 0.3, BW / 2 + 0.04, 0]] as [number, number, number, number][])
    bulk.add(at(mesh(new THREE.BoxGeometry(w, 0.3, d), mCoping), x, BH + 0.3, z));
  // the door: a recessed frame, a painted metal leaf worn at the handle and the foot, a step
  const door = new THREE.Group();
  door.add(at(mesh(new THREE.BoxGeometry(2.5, 4.0, 0.24), M(C.plasterWorn, 0.9)), 0, 2.0, 0));      // surround
  const leaf = mesh(new THREE.BoxGeometry(1.95, 3.65, 0.16), jitter(M(darken(C.metal, 0.78), 0.7, 0.3), r));
  door.add(at(leaf, 0, 1.86, -0.16));
  door.add(at(mesh(new THREE.BoxGeometry(1.5, 0.55, 0.06), M(darken(C.metal, 0.8), 0.7, 0.3)), 0, 2.75, -0.25)); // a small window panel
  door.add(at(mesh(new THREE.BoxGeometry(1.5, 0.9, 0.06), M(darken(C.metal, 0.7), 0.75, 0.3)), 0, 1.05, -0.25)); // kick plate
  door.add(at(mesh(new THREE.SphereGeometry(0.13, 6, 5), mIron), 0.72, 1.95, -0.27));                            // handle
  door.add(at(mesh(new THREE.BoxGeometry(2.3, 0.22, 0.5), M(C.plasterWorn, 0.92)), 0, 0.11, -0.34));            // threshold step
  at(door, -BW / 2 - 0.06, 0, 0);
  door.rotation.y = Math.PI / 2;
  bulk.add(door);
  // a bare bulb over the door on a bracket, its wire clipped up the wall (a practical: lit at night)
  const bulbPos = new THREE.Vector3(-BW / 2 - 0.8, 4.55, 0);
  bulk.add(at(mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.55, 4), mIron), -BW / 2 - 0.3, 4.9, 0).rotateZ(Math.PI / 2.2) as unknown as THREE.Object3D);
  const shade = mesh(new THREE.ConeGeometry(0.42, 0.3, 8, 1, true), jitter(mMetal, r), false, false);
  at(shade, -BW / 2 - 0.62, 4.72, 0);
  bulk.add(shade);
  const bulbMat = new THREE.MeshStandardMaterial({ color: C.lamp, roughness: 0.5, emissive: new THREE.Color(C.pool), emissiveIntensity: p.night ? 0.75 : 0.1 });
  const bulb = mesh(new THREE.SphereGeometry(0.12, 8, 6), bulbMat, false, false);
  at(bulb, -BW / 2 - 0.62, 4.52, 0);
  bulk.add(bulb);
  const wire = sag(new THREE.Vector3(-BW / 2 - 0.62, 4.9, 0), new THREE.Vector3(-BW / 2 + 0.05, 5.3, 0), 0.05, mDark, 0.03);
  bulk.add(wire);
  at(bulk, BX, 0, BZ);
  root.add(bulk);
  skirt(root, BW + 0.1, BD + 0.1, BX, BZ, 0.14, mSkirt);
  // a vent pipe up the bulkhead wall and a junction box, both cheap and readable at phone size
  root.add(at(mesh(new THREE.CylinderGeometry(0.1, 0.1, BH + 0.9, 6), mIron), BX + BW / 2 + 0.16, (BH + 0.9) / 2, BZ - 1.2));
  root.add(at(mesh(new THREE.BoxGeometry(0.22, 0.8, 0.6), M(darken(C.plasterWorn, 0.9), 0.9)), BX - BW / 2 - 0.12, 2.2, BZ - 1.9, 0.06));
  // a small barred window on the stair wall, and the tank's overflow dripping down it
  const win = new THREE.Group();
  win.add(at(mesh(new THREE.BoxGeometry(0.2, 1.5, 1.5), M(C.plasterWorn, 0.92)), 0, 0, 0));
  win.add(at(mesh(new THREE.BoxGeometry(0.12, 1.2, 1.2), M(darken(C.blue, 0.75), 0.4, 0.2), false, false), 0.08, 0, 0));
  for (let i = 0; i < 4; i++) win.add(at(mesh(new THREE.BoxGeometry(0.1, 1.3, 0.07), mIron), 0.14, 0, -0.45 + i * 0.3));
  at(win, BX - BW / 2 - 0.05, 3.5, BZ - 1.85);
  root.add(win);
  root.add(at(mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.6, 5), mIron), BX - BW / 2 - 0.3, 1.6, BZ + 1.7, 0.2));

  // ---- tier 2: the water tanks on their steel frame
  const tanks = new THREE.Group();
  const TY = 1.35;
  for (const [dx, dz] of [[-1.15, -1.05], [1.15, -1.05], [-1.15, 1.05], [1.15, 1.05]])
    tanks.add(at(mesh(new THREE.BoxGeometry(0.16, TY, 0.16), mIron), dx, TY / 2, dz));
  tanks.add(at(mesh(new THREE.BoxGeometry(2.9, 0.14, 2.5), mIron), 0, TY + 0.07, 0));
  tanks.add(at(mesh(new THREE.BoxGeometry(2.4, 0.1, 0.1), mIron), 0, 0.55, 0));   // a brace
  const tankShell = (hex: string, rad: number, h: number) => {
    const g = new THREE.Group();
    const body = mesh(new THREE.CylinderGeometry(rad, rad, h, 12), jitter(M(hex, 0.72, 0.12), r));
    g.add(at(body, 0, h / 2, 0));
    for (const yy of [0.22, 0.5, 0.78]) {                                            // corrugation rings
      const ring = mesh(new THREE.CylinderGeometry(rad + 0.04, rad + 0.04, 0.1, 12), M(darken(hex, 0.82), 0.7, 0.2));
      g.add(at(ring, 0, h * yy, 0));
    }
    g.add(at(mesh(new THREE.CylinderGeometry(rad * 0.55, rad, 0.34, 12), M(darken(hex, 0.9), 0.75, 0.15)), 0, h + 0.17, 0)); // lid
    g.add(at(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.5, 5), mIron), rad * 0.6, h + 0.2, 0));                            // inlet
    return g;
  };
  const t1 = tankShell(C.plaster, 1.35, 2.5); at(t1, -1.35, TY + 0.14, 0, 0.2); tanks.add(t1);
  const t2 = tankShell(darken(C.plasterWorn, 0.92), 1.2, 2.1); at(t2, 1.45, TY + 0.14, 0.15, 1.1); tanks.add(t2);
  // the down pipe and a valve: two runs that reach the deck
  tanks.add(at(mesh(new THREE.CylinderGeometry(0.12, 0.12, 3.6, 6), mIron), 2.35, 1.9, 0.55));
  tanks.add(at(mesh(new THREE.SphereGeometry(0.19, 6, 5), mRed), 2.35, 1.5, 0.55));
  at(tanks, -8.2, 0, 0.2);
  root.add(tanks);
  skirt(root, 2.9, 2.5, -8.2, 0.2, 0.14, mSkirt);
  // a black plastic tank low on the deck beside them, and the pipes crossing to the bulkhead
  const poly = new THREE.Group();
  poly.add(at(mesh(new THREE.BoxGeometry(2.3, 1.7, 1.8), jitter(M(darken(C.blue, 0.75), 0.8), r)), 0, 0.85, 0));
  poly.add(at(mesh(new THREE.BoxGeometry(2.4, 0.16, 1.9), M(darken(C.blue, 0.6), 0.8)), 0, 1.75, 0));
  for (const [dx, dz] of [[-0.85, -0.65], [0.85, -0.65], [-0.85, 0.65], [0.85, 0.65]]) poly.add(at(mesh(new THREE.BoxGeometry(0.18, 0.3, 0.18), mIron), dx, 0.15, dz));
  at(poly, -1.0, BH + 0.55, -0.9, 0.15);
  bulk.add(poly);
  root.add(at(mesh(new THREE.CylinderGeometry(0.13, 0.13, 7.5, 6), mIron), -3.0, 0.42, 4.6).rotateZ(Math.PI / 2) as unknown as THREE.Object3D);

  // ---- the satellite dish on its pole, aimed high over the town
  const dish = new THREE.Group();
  dish.add(at(mesh(new THREE.CylinderGeometry(0.11, 0.14, 5.0, 6), mIron), 0, 2.5, 0));
  dish.add(at(mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.3, 8), mIron), 0, 0.16, 0));
  const head = new THREE.Group();
  const profile: [number, number][] = [];
  for (let i = 0; i <= 5; i++) { const t = i / 5; profile.push([0.12 + t * 1.5, 0.42 * (1 - t * t)]); }
  const shell = mesh(new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 12), jitter(M(C.plasterWorn, 0.6, 0.28), r), true, true);
  head.add(at(shell, 0, 0, 0));
  const rim = mesh(new THREE.TorusGeometry(1.55, 0.05, 4, 12), mIron, true, true);
  rim.rotation.x = Math.PI / 2; at(rim, 0, 0.02, 0); head.add(rim);
  head.add(at(mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.1, 6), mIron), 0, 0.24, 0));
  const armL = mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.55, 4), mIron);
  armL.rotation.x = Math.PI / 2.35; at(armL, 0, 0.42, -0.62); head.add(armL);
  head.add(at(mesh(new THREE.BoxGeometry(0.24, 0.24, 0.3), M(darken(C.blue, 0.8), 0.6, 0.3)), 0, 0.78, -1.24));
  head.rotation.set(-0.95, 0.55, 0.15);
  at(head, 0, 5.05, 0.1);
  dish.add(head);
  at(dish, -6.6, 0, -7.4, 0.35);
  root.add(dish);
  skirt(root, 0.9, 0.9, -6.6, -7.4, 0.12, mSkirt);

  // ---- the laundry line: a pole at the far corner, the line anchored on the bulkhead, clothes pinned along it
  const pole = new THREE.Group();
  pole.add(at(mesh(new THREE.CylinderGeometry(0.09, 0.11, 6.1, 6), mIron), 0, 3.05, 0));
  pole.add(at(mesh(new THREE.BoxGeometry(0.9, 0.1, 0.1), mIron), 0.3, 5.85, 0));
  at(pole, -11.8, 0, -2.6);
  root.add(pole);
  skirt(root, 0.6, 0.6, -11.8, -2.6, 0.12, mSkirt);
  const A = new THREE.Vector3(-11.4, 5.0, -2.6), B = new THREE.Vector3(4.0, 4.5, 1.4);
  root.add(sag(A, B, 0.45, mIron, 0.022));
  root.add(sag(A.clone().add(new THREE.Vector3(0, -0.1, 0)), B.clone().add(new THREE.Vector3(0, -0.1, 0)), 0.42, mIron, 0.018));
  if (p.laundry) {
    const pegM = jitter(mWood, r);
    const cloth = (x: number, w: number, h: number, hex: string, ry: number) => {
      const t = (x - A.x) / (B.x - A.x);                        // follow the sag
      const y = A.y + (B.y - A.y) * t - 0.45 * Math.sin(Math.PI * t);
      const z = A.z + (B.z - A.z) * t;
      const g = new THREE.Group();
      const m = mFabric(hex);
      const body = mesh(new THREE.BoxGeometry(w, h, 0.055), m);
      g.add(at(body, 0, -h / 2, 0));
      g.add(at(mesh(new THREE.BoxGeometry(w * 0.9, 0.06, 0.075), m), 0, -0.02, 0));   // the hem over the line
      for (const px of [-w * 0.32, w * 0.32]) g.add(at(mesh(new THREE.BoxGeometry(0.09, 0.22, 0.05), pegM), px, 0.06, 0));
      at(g, x, y, z, ry);
      g.rotation.z = (r() - 0.5) * 0.05;
      root.add(g);
    };
    // a sheet at the far end, then a shirt, trousers, a towel and a small cloth: never the same shape twice
    cloth(-9.6, 2.1, 2.3, "#e8ddc8", 0.06);
    cloth(-6.9, 1.3, 1.7, "#2b3a67", -0.04);
    cloth(-4.9, 1.05, 1.9, "#8a3a32", 0.1);
    cloth(-3.0, 1.5, 1.2, "#c9b89c", 0.02);
    cloth(-1.2, 0.8, 1.0, "#3f6b4a", -0.08);
    // a shirt with sleeves on the line, to break the run of rectangles
    const shirt = new THREE.Group(), sm = mFabric("#e8ddc8");
    shirt.add(at(mesh(new THREE.BoxGeometry(1.5, 1.6, 0.06), sm), 0, -0.8, 0));
    for (const sx of [-1, 1]) { const sl = mesh(new THREE.BoxGeometry(0.42, 0.85, 0.06), sm); at(sl, sx * 0.9, -0.5, 0); sl.rotation.z = sx * 0.22; shirt.add(sl); }
    at(shirt, -8.2, 4.55, -1.55, 0.05);
    root.add(shirt);
  }
  // a caged bulb hanging from the line's pole: the second practical
  const cagePos = new THREE.Vector3(-5.4, 4.35, -2.4);
  root.add(sag(new THREE.Vector3(-11.7, 4.9, -2.6), cagePos.clone().add(new THREE.Vector3(0, 0.16, 0)), 0.3, mDark, 0.026));
  const cage = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const b = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.5, 4), mIron);
    b.position.set(Math.cos(i * 1.256) * 0.2, -0.05, Math.sin(i * 1.256) * 0.2);
    cage.add(b);
  }
  cage.add(at(mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 8), mIron), 0, -0.3, 0));
  const bulb2 = mesh(new THREE.SphereGeometry(0.11, 8, 6), bulbMat, false, false);
  at(bulb2, 0, -0.05, 0);
  cage.add(bulb2);
  at(cage, cagePos.x, cagePos.y, cagePos.z);
  root.add(cage);

  // ---- tier 3: clutter on the surfaces the camera looks at (never in the corners, nothing perfectly aligned)
  const junk = new THREE.Group();
  const jarM = jitter(M(C.plasterWorn, 0.85), r), ragM = mFabric("#b8a68c");
  // clay water jar by the door
  const jar = new THREE.Group();
  jar.add(at(mesh(new THREE.CylinderGeometry(0.42, 0.3, 1.1, 10), jarM), 0, 0.55, 0));
  jar.add(at(mesh(new THREE.CylinderGeometry(0.2, 0.38, 0.34, 10), jarM), 0, 1.25, 0));
  at(jar, 5.35, 0, -0.85, 0.6); junk.add(jar);
  // a bucket with water in it
  const bucket = new THREE.Group();
  bucket.add(at(mesh(new THREE.CylinderGeometry(0.46, 0.36, 0.8, 10), jitter(M(C.metal, 0.7, 0.3), r)), 0, 0.4, 0));
  bucket.add(at(mesh(new THREE.CircleGeometry(0.4, 10), M(darken(C.blue, 0.9), 0.25, 0.4), false, false), 0, 0.72, 0).rotateX(-Math.PI / 2) as unknown as THREE.Object3D);
  at(bucket, -1.9, 0, -6.4, 1.2); junk.add(bucket);
  // jerrycan and a gas cylinder against the bulkhead
  const can = new THREE.Group();
  can.add(at(mesh(new THREE.BoxGeometry(0.9, 1.15, 0.45), jitter(M(C.blue, 0.65, 0.2), r)), 0, 0.58, 0));
  can.add(at(mesh(new THREE.BoxGeometry(0.3, 0.14, 0.14), mIron), 0, 1.22, 0));
  at(can, 4.9, 0, 0.9, -0.4); junk.add(can);
  const gas = new THREE.Group();
  gas.add(at(mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.75, 12), jitter(mRed, r)), 0, 0.88, 0));
  gas.add(at(mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.12, 12), M(darken(C.red, 0.7), 0.7, 0.3)), 0, 1.7, 0));
  gas.add(at(mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.22, 6), mIron), 0, 1.85, 0));
  at(gas, 5.6, 0, 2.1, 0.9); junk.add(gas);
  // laundry basket, folded blanket, a sack
  const basket = new THREE.Group();
  basket.add(at(mesh(new THREE.BoxGeometry(1.15, 0.85, 0.95), mFabric("#c9b89c")), 0, 0.43, 0));
  basket.add(at(mesh(new THREE.BoxGeometry(1.2, 0.1, 1.0), mWoodDark), 0, 0.87, 0));
  at(basket, -7.4, 0, 2.4, 0.35); junk.add(basket);
  const blanket = new THREE.Group();
  blanket.add(at(mesh(new THREE.BoxGeometry(1.5, 0.34, 1.0), mFabric("#8a3a32")), 0, 0.17, 0));
  blanket.add(at(mesh(new THREE.BoxGeometry(1.45, 0.3, 0.95), mFabric("#c9b89c")), 0.06, 0.46, 0.03).rotateY(0.12) as unknown as THREE.Object3D);
  at(blanket, -0.2, 0, 3.2, -0.5); junk.add(blanket);
  const sack = mesh(new THREE.SphereGeometry(0.55, 8, 6), M(C.plasterWorn, 0.95));
  sack.scale.set(1, 1.2, 0.9); at(sack, -4.4, 0.66, 3.4, 0.8); junk.add(sack);
  // a stool with a tea tray and two glasses, near the railing where people sit
  const stool = new THREE.Group();
  stool.add(at(mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.12, 10), jitter(mWood, r)), 0, 1.05, 0));
  for (let i = 0; i < 3; i++) { const lg = mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.05, 5), mWoodDark); at(lg, Math.cos(i * 2.09) * 0.42, 0.52, Math.sin(i * 2.09) * 0.42); stool.add(lg); }
  const tray = mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.05, 10), M(C.plasterWorn, 0.6, 0.2));
  at(tray, 0.02, 1.13, 0); stool.add(tray);
  for (const [gx, gz] of [[-0.18, 0.1], [0.2, -0.12]]) {
    const gl = mesh(new THREE.CylinderGeometry(0.09, 0.075, 0.24, 6), M("#ffffff", 0.25, 0.1), false, false);
    at(gl, gx, 1.27, gz); stool.add(gl);
    const tea = mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.17, 6), M(C.woodDark, 0.5), false, false);
    at(tea, gx, 1.23, gz); stool.add(tea);
  }
  at(stool, 1.4, 0, -6.2, 0.5); junk.add(stool);
  // a crate of bottles, a cinder block, a broom, a rag, a coiled hose, a chipped pot
  const crate = new THREE.Group();
  crate.add(at(mesh(new THREE.BoxGeometry(1.15, 0.6, 0.85), jitter(mWoodDark, r)), 0, 0.3, 0));
  for (let i = 0; i < 4; i++) {
    const b = mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.62, 6), M(C.metal, 0.3, 0.1));
    at(b, -0.4 + (i % 2) * 0.42, 0.62, -0.2 + Math.floor(i / 2) * 0.4); crate.add(b);
  }
  at(crate, -9.0, 0, 0.2, 0.7); junk.add(crate);
  const block = mesh(new THREE.BoxGeometry(1.0, 0.5, 0.5), M(C.plasterWorn, 0.95));
  at(block, -3.4, 0.25, -4.9, 0.25); block.rotation.z = 0.03; junk.add(block);
  const broom = new THREE.Group();
  broom.add(at(mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 5), mWood), 0, 1.25, 0));
  broom.add(at(mesh(new THREE.BoxGeometry(0.5, 0.7, 0.16), mWoodDark), 0, 0.3, 0));
  at(broom, 6.4, 0, -0.2, 0.4); broom.rotation.z = 0.16; junk.add(broom);
  const rag = mesh(new THREE.BoxGeometry(0.7, 0.05, 0.5), ragM);
  at(rag, -2.7, 0.03, -6.9, 0.9); junk.add(rag);
  const hose = mesh(new THREE.TorusGeometry(0.55, 0.11, 5, 12), M(C.metal, 0.75, 0.2));
  hose.rotation.x = -Math.PI / 2; at(hose, -10.2, 0.12, 3.6); junk.add(hose);
  const pot = new THREE.Group();
  pot.add(at(mesh(new THREE.CylinderGeometry(0.34, 0.24, 0.5, 8), jitter(mRed, r)), 0, 0.25, 0));
  at(pot, 3.4, 0, -6.6, 0.2); pot.rotation.z = 0.1; junk.add(pot);
  // a length of antenna cable clipped along the coping, sagging between the clips
  for (let i = 0; i < 4; i++) {
    const x0 = -10 + i * 4.6;
    junk.add(sag(new THREE.Vector3(x0, PW + 0.16, -HZ + PT / 2 - 0.05), new THREE.Vector3(x0 + 4.6, PW + 0.16, -HZ + PT / 2 - 0.05), 0.22, mDark, 0.025));
  }
  const matM = new THREE.MeshStandardMaterial({ map: fabricMap(p.seed + 4), color: darken(C.plasterWorn, 0.6), roughness: 1 });
  const mat = mesh(new THREE.BoxGeometry(3.4, 0.06, 2.4), matM);
  at(mat, -3.6, 0.03, 3.4, 0.22); junk.add(mat);
  const pot2 = new THREE.Group();
  pot2.add(at(mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.55, 8), M(darken(C.plasterWorn, 0.8), 0.8)), 0, 0.3, 0));
  pot2.add(at(mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.3, 6), M(darken(C.plasterWorn, 0.8), 0.8)), 0, 0.68, 0));
  pot2.add(at(mesh(new THREE.TorusGeometry(0.16, 0.035, 4, 8), mIron), 0.3, 0.42, 0));
  at(pot2, -3.0, 0.06, 3.1, 0.4); junk.add(pot2);
  const can2 = new THREE.Group();
  can2.add(at(mesh(new THREE.BoxGeometry(0.8, 1.0, 0.4), jitter(M(darken(C.red, 0.8), 0.7, 0.2), r)), 0, 0.52, 0));
  can2.add(at(mesh(new THREE.BoxGeometry(0.26, 0.12, 0.12), mIron), 0, 1.1, 0));
  at(can2, -5.2, 0.06, 3.6, -0.3); junk.add(can2);
  junk.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
  root.add(junk);

  // ---- beyond the parapet: the town roofs, palms, then the sea
  const town = new THREE.Group();
  const wallM = [M(C.plaster, 0.92), M(C.plasterWorn, 0.93), M(darken(C.plaster, 0.94), 0.92)];
  const roofM = [M(darken(C.plasterWorn, 0.8), 0.95), M(darken(C.red, 0.85), 0.9), M(darken(C.woodDark, 0.9), 0.95)];
  const litM = new THREE.MeshBasicMaterial({ color: C.lamp, fog: true });
  const glassM = new THREE.MeshStandardMaterial({ color: darken(C.blue, 0.8), roughness: 0.35, metalness: 0.2 });
  const BASE = -10;
  for (let row = 0; row < 3; row++) {
    const zc = -p.town.z0 - 1.2 - row * 7.4;
    for (let i = 0; i < 8; i++) {
      const x = -42 + i * 13 + (r() - 0.5) * 4 + row * 2.3;
      const w = 6 + r() * 4.5, d = 6 + r() * 3.5, h = 8 + r() * 4.5;
      const b = new THREE.Group();
      b.add(at(mesh(new THREE.BoxGeometry(w, h, d), r() < 0.34 ? M(darken(C.plasterWorn, 0.82), 0.93) : wallM[Math.floor(r() * 3)]), 0, h / 2, 0));
      b.add(at(mesh(new THREE.BoxGeometry(w + 0.3, 0.35, d + 0.3), roofM[Math.floor(r() * 3)]), 0, h + 0.14, 0)); // parapet lip
      // the stair box and the tank every town roof carries
      b.add(at(mesh(new THREE.BoxGeometry(2.4 + r(), 1.8, 2.2 + r()), wallM[Math.floor(r() * 3)]), (r() - 0.5) * w * 0.4, h + 1.2, (r() - 0.5) * d * 0.3));
      if (r() < 0.6) {
        const tk = mesh(new THREE.CylinderGeometry(0.85, 0.85, 1.5, 8), M(darken(C.plasterWorn, 0.95), 0.8));
        at(tk, (r() - 0.5) * w * 0.6, h + 1.05, (r() - 0.5) * d * 0.6);
        b.add(tk);
      }
      if (r() < 0.45) b.add(at(mesh(new THREE.CylinderGeometry(0.04, 0.04, 3.2, 4), mIron), (r() - 0.5) * w * 0.7, h + 1.7, (r() - 0.5) * d * 0.7));
      // windows on the face that looks at us; some are lit at night
      for (let k = 0; k < 2; k++) {
        const wy = h * (0.32 + 0.26 * k), wx = (k - 0.5) * w * 0.3 + (r() - 0.5) * 0.6;
        const lit = p.night && r() < 0.45;
        const win = mesh(new THREE.PlaneGeometry(0.75, 1.15), lit ? litM : glassM, false, false);
        at(win, wx, wy, d / 2 + 0.03);
        b.add(win);
      }
      at(b, x, BASE, zc);
      town.add(b);
    }
  }
  // palms between the buildings, and a minaret further off: the skyline of an Egyptian town
  for (let i = 0; i < 4; i++) {
    const px = -28 + i * 19 + (r() - 0.5) * 5, pz = -p.town.z0 - 3 - r() * 12, th = 7 + r() * 3;
    const palm = new THREE.Group();
    palm.add(at(mesh(new THREE.CylinderGeometry(0.16, 0.28, th, 6), M(darken(C.woodDark, 0.9), 0.95)), 0, th / 2, 0));
    for (let f = 0; f < 7; f++) {
      const frond = mesh(new THREE.BoxGeometry(2.4, 0.09, 0.5), M(darken(C.metal, 0.85), 0.9));
      frond.position.set(Math.cos(f * 0.9) * 1.0, th + 0.2 + Math.sin(f) * 0.12, Math.sin(f * 0.9) * 1.0);
      frond.rotation.set(0, -f * 0.9, -0.35 - r() * 0.2);
      palm.add(frond);
    }
    at(palm, px, BASE, pz, r() * 3);
    town.add(palm);
  }
  const minaret = new THREE.Group();
  minaret.add(at(mesh(new THREE.BoxGeometry(2.6, 14, 2.6), wallM[1]), 0, 7, 0));
  minaret.add(at(mesh(new THREE.CylinderGeometry(1.1, 1.6, 3.2, 8), wallM[1]), 0, 15.4, 0));
  minaret.add(at(mesh(new THREE.ConeGeometry(0.9, 3.4, 8), M(darken(C.metal, 0.8), 0.9)), 0, 18.6, 0));
  at(minaret, 26, BASE, -p.town.z0 - 12);
  town.add(minaret);
  town.traverse((o) => { o.castShadow = false; o.receiveShadow = false; });
  root.add(town);

  // the sea: a flat plane beyond the town, its colour from the locked blue and the night-sky blue
  const seaCol = p.night ? darken(C.nightSky, 0.55) : new THREE.Color(C.blue).lerp(new THREE.Color("#6e9cd8"), 0.55);
  const sea = mesh(new THREE.PlaneGeometry(1400, 900), new THREE.MeshStandardMaterial({ color: seaCol, roughness: 0.32, metalness: 0.15 }), false, false);
  sea.rotation.x = -Math.PI / 2;
  at(sea, 0, BASE + 4.6, -p.town.sea - 300);
  scene.add(sea);
  // a breakwater and three boats: enough to read as a harbour at phone size, no more
  const breakw = mesh(new THREE.BoxGeometry(90, 1.6, 2.2), M(darken(C.plasterWorn, 0.9), 0.95), false, false);
  at(breakw, -12, BASE + 5.0, -p.town.sea - 6);
  scene.add(breakw);
  for (let i = 0; i < 3; i++) {
    const boat = new THREE.Group();
    boat.add(at(mesh(new THREE.BoxGeometry(4.2, 1.0, 1.6), M(C.woodDark, 0.9), false, false), 0, 0.4, 0));
    boat.add(at(mesh(new THREE.BoxGeometry(1.6, 1.5, 1.2), M(C.plaster, 0.9), false, false), -0.6, 1.3, 0));
    boat.add(at(mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.5, 4), mIron, false, false), 0.4, 2.4, 0));
    at(boat, -24 + i * 26 + r() * 8, BASE + 4.9, -p.town.sea - 14 - r() * 26, r() * 0.6);
    scene.add(boat);
  }

  // ---- night practicals: two warm points, no shadow casters (spec section 4)
  if (p.night) {
    const l1 = new THREE.PointLight(new THREE.Color(C.pool), 15, 9, 2);
    l1.position.set(BX + bulbPos.x - 0.9, bulbPos.y - 0.25, BZ + bulbPos.z);
    scene.add(l1);
    const l2 = new THREE.PointLight(new THREE.Color(C.pool), 42, 15, 2);
    l2.position.copy(cagePos);
    scene.add(l2);
  }

  // ---- placement API: every position a scene builder may stand an actor or hang a light on
  const spots: [number, number, number][] = [
    [-1.8, 0, -6.8],   // at the railing, looking at the sea
    [1.2, 0, -3.4],    // centre deck
    [-5.6, 0, -1.6],   // left of centre, clear of the hanging clothes
    [5.6, 0, -1.4],    // by the bulkhead door
    [-9.4, 0, -4.2],   // far corner, by the dish
    [-7.6, 0, 0.4],    // between the tanks and the line
    [3.4, 0, 1.6],     // by the stool
    [BX + bulbPos.x, bulbPos.y, BZ + bulbPos.z], // door bulb (a light a shot may hang here)
    [cagePos.x, cagePos.y, cagePos.z],           // cage bulb over the deck
    [0, 6.4, -3.0],                              // a free point above the deck for a top light
  ];
  const out = [] as unknown as Vfx[] & { spots: [number, number, number][] };
  out.spots = spots;
  // the break, as a set effect: the shot's own frame timeline drives it, so one shot carries the whole action -
  // his hand on the rail, the cement letting go, the bay tipping out, and the wreckage left behind it
  if (breakBay) {
    const bay = breakBay, wreck = debris, br = p.railingBreak!;
    const at0 = br.at, dur = Math.max(1, br.dur);
    out.push({
      object: bay,
      update: (f: number) => {
        const u = (f - at0) / dur;
        if (u < 0) {
          bay.visible = true; bay.rotation.set(0, 0, 0); bay.position.set(0, RAIL_Y, RAIL_Z);
          if (wreck) wreck.visible = false;
        } else if (u < 1) {
          bay.visible = true; if (wreck) wreck.visible = false;
          const e = u * u;                     // the cement holds, then lets go all at once
          bay.rotation.x = -1.35 * e;          // tips outward, over the parapet
          bay.position.set(0, RAIL_Y - 1.7 * e, RAIL_Z - 1.2 * e);
        } else {
          bay.visible = false; if (wreck) wreck.visible = true;
        }
      },
    });
  }
  return out;
};
