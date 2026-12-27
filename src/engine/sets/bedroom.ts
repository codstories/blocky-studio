// SET 1 — a small Egyptian bedroom at night: painted plaster walls with stains and worn skirting, tiled floor,
// a bed against one wall, a desk under a shuttered window, a wardrobe, a bedside table with a digital clock that
// glows red, a rug, and the clutter of a boy's room. Built to docs/SET_STYLE_SPEC.md.
// Room: x in [-W/2, W/2], z in [-D/2, D/2], floor at y = 0, ceiling at H. The camera side (+Z) is open.
import * as THREE from "three";
import { rng } from "../core/rng";
import { makeCanvas, noiseCanvas, toTexture } from "../tex/textures";
import { fieldFromCanvas, reliefMaterial } from "../tex/relief";

export type BedroomParams = {
  width: number; depth: number; height: number;
  plaster: string; plasterDark: string; plasterStain: string;
  skirting: string; ceiling: string;
  tile: string; tileDark: string; joint: string;
  wood: string; woodDark: string; metal: string; red: string; blue: string;
  bedding: string; beddingAlt: string;
  /** clock display colour and the strength of the red glow it throws */
  clock: { color: string; glow: number };
  /** rug size and colours */
  rug: { w: number; d: number; a: string; b: string; c: string };
};

export const BEDROOM_DEFAULTS: BedroomParams = {
  width: 13, depth: 12, height: 9,
  plaster: "#e8ddc8", plasterDark: "#c9b89c", plasterStain: "#a8957c",
  skirting: "#b8a68c", ceiling: "#efe7d6",
  tile: "#d9cbb2", tileDark: "#b8a68c", joint: "#8a7a66",
  wood: "#6b4a30", woodDark: "#49321f", metal: "#3a3a42", red: "#8a3a32", blue: "#2b3a67",
  bedding: "#3f6b4a", beddingAlt: "#c9d6c0",
  clock: { color: "#ff3a2a", glow: 1 },
  rug: { w: 6.4, d: 4.2, a: "#8a3a32", b: "#c9a45a", c: "#2b3a67" },
};

const plasterCanvas = (p: BedroomParams, seed: number) => {
  const S = 512, { canvas, ctx } = makeCanvas(S), r = rng(seed);
  ctx.fillStyle = p.plaster; ctx.fillRect(0, 0, S, S);
  // mottling: a few soft patches a shade darker, then a grain overlay
  const a = new THREE.Color(p.plasterDark), c = new THREE.Color();
  for (let i = 0; i < 90; i++) {
    c.copy(a).lerp(new THREE.Color(p.plaster), r() * 0.5);
    ctx.globalAlpha = 0.04 + r() * 0.06;
    ctx.fillStyle = "#" + c.getHexString();
    const w = 14 + r() * 46, h = 10 + r() * 40;
    ctx.beginPath(); ctx.ellipse(r() * S, r() * S, w / 2, h / 2, r() * 3, 0, Math.PI * 2); ctx.fill();
  }
  // stains: low alpha, near the floor line and around the window
  for (let i = 0; i < 9; i++) {
    ctx.globalAlpha = 0.05 + r() * 0.07;
    ctx.fillStyle = p.plasterStain;
    const x = r() * S, y = r() * S, w = 20 + r() * 80, h = 30 + r() * 140;
    ctx.beginPath(); ctx.ellipse(x, y, w / 2, h / 2, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
  const n = noiseCanvas({ size: S, seed: seed + 2, dark: "#000000", light: "#ffffff", baseCells: 60, octaves: 4, contrast: 1.1, grain: 0.6 });
  ctx.globalAlpha = 0.10; ctx.globalCompositeOperation = "overlay"; ctx.drawImage(n, 0, 0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  return canvas;
};

const tileCanvas = (p: BedroomParams, seed: number) => {
  const S = 512, n = 8, h = S / n, { canvas, ctx } = makeCanvas(S), r = rng(seed);
  ctx.fillStyle = p.joint; ctx.fillRect(0, 0, S, S);
  const a = new THREE.Color(p.tileDark), b = new THREE.Color(p.tile), c = new THREE.Color();
  for (let row = 0; row < n; row++) {
    const off = (row % 2) * h * 0.5;
    for (let col = -1; col <= n; col++) {
      if (r() < 0.02) continue; // a missing tile
      c.copy(a).lerp(b, r());
      ctx.fillStyle = "#" + c.getHexString();
      ctx.fillRect(col * h + off + 2, row * h + 2, h - 4, h - 4);
    }
  }
  const nz = noiseCanvas({ size: S, seed: seed + 5, dark: "#000000", light: "#ffffff", baseCells: 30, octaves: 4, contrast: 1.2, grain: 0.5 });
  ctx.globalAlpha = 0.12; ctx.globalCompositeOperation = "overlay"; ctx.drawImage(nz, 0, 0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  return canvas;
};

const rugCanvas = (p: BedroomParams, seed: number) => {
  const S = 256, { canvas, ctx } = makeCanvas(S), r = rng(seed);
  ctx.fillStyle = p.rug.a; ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = p.rug.b; ctx.lineWidth = 6;
  for (let i = 0; i < 4; i++) ctx.strokeRect(10 + i * 12, 10 + i * 12, S - 20 - i * 24, S - 20 - i * 24);
  ctx.fillStyle = p.rug.c;
  for (let i = 0; i < 18; i++) {
    const x = 24 + r() * (S - 48), y = 24 + r() * (S - 48), s = 6 + r() * 12;
    ctx.globalAlpha = 0.6; ctx.fillRect(x, y, s, s);
  }
  ctx.globalAlpha = 1;
  return canvas;
};

export const buildBedroom = (scene: THREE.Scene, p: BedroomParams) => {
  const W = p.width, D = p.depth, H = p.height, r = rng(41);
  const plaster = plasterCanvas(p, 7);
  const plasterH = fieldFromCanvas(plaster);
  const wallMat = (len: number, hh: number) => {
    const c = document.createElement("canvas"); c.width = c.height = plaster.width;
    c.getContext("2d")!.drawImage(plaster, 0, 0);
    return reliefMaterial(c, plasterH, { repeat: [Math.max(1, len / 6), Math.max(1, hh / 6)], strength: 1.1, cavity: 0.35, roughness: 0.9 });
  };
  const tiles = tileCanvas(p, 11);
  const floorMat = reliefMaterial(tiles, fieldFromCanvas(tiles), { repeat: [W / 3.2, D / 3.2], strength: 1.3, cavity: 0.18, roughness: 0.62 });
  const flat = (color: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...o });

  // floor and ceiling
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, D * 2), floorMat);
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  const ceilMat = flat(p.ceiling, { roughness: 1 });
  ceilMat.emissive = new THREE.Color(p.ceiling); ceilMat.emissiveIntensity = 0.22;
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, D * 2), ceilMat);
  ceil.rotation.x = Math.PI / 2; ceil.position.y = H; scene.add(ceil);

  // walls: back (-Z), left (-X), right (+X)
  // the back wall is built in four pieces so the window is a real opening onto the night, not a frame on plaster
  const WIN = { x: 2.6, y0: 4.2, y1: 7.4, w: 3.6 };
  const wallPiece = (w: number, hh: number, x: number, y: number) => {
    if (w <= 0.01 || hh <= 0.01) return;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, hh, 0.5), wallMat(w, hh));
    m.position.set(x, y, -D / 2); m.receiveShadow = true; m.castShadow = true; scene.add(m);
  };
  const wx0 = WIN.x - WIN.w / 2, wx1 = WIN.x + WIN.w / 2;
  wallPiece(wx0 + W / 2, H, (wx0 - W / 2) / 2, H / 2);
  wallPiece(W / 2 - wx1, H, (wx1 + W / 2) / 2, H / 2);
  wallPiece(WIN.w, WIN.y0, WIN.x, WIN.y0 / 2);
  wallPiece(WIN.w, H - WIN.y1, WIN.x, (WIN.y1 + H) / 2);
  for (const s of [-1, 1]) {
    const wl = new THREE.Mesh(new THREE.BoxGeometry(0.5, H, D), wallMat(D, H));
    wl.position.set(s * W / 2, H / 2, 0); wl.receiveShadow = true; scene.add(wl);
  }
  // skirting: a darker skirt so nothing meets the floor in a clean line
  const skirtMat = flat(p.skirting, { roughness: 0.95 });
  for (const [x, z, w, d] of [[0, -D / 2 + 0.3, W, 0.2], [-W / 2 + 0.3, 0, 0.2, D], [W / 2 - 0.3, 0, 0.2, D]] as [number, number, number, number][]) {
    const sk = new THREE.Mesh(new THREE.BoxGeometry(w, 0.42, d), skirtMat);
    sk.position.set(x, 0.21, z); sk.receiveShadow = true; scene.add(sk);
  }

  // window in the back wall, right of centre, with a shutter panel ajar and the night outside
  const winX = WIN.x, winY0 = WIN.y0, winY1 = WIN.y1, winW = WIN.w;
  const skyCanvas = (() => {
    const S = 256, { canvas, ctx } = makeCanvas(S), sr = rng(77);
    const grd = ctx.createLinearGradient(0, 0, 0, S);
    grd.addColorStop(0, "#081026"); grd.addColorStop(1, "#1e3d70");
    ctx.fillStyle = grd; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 130; i++) {
      const x = sr() * S, y = sr() * S * 0.8, rad = 0.4 + sr() * 1.1;
      ctx.globalAlpha = 0.35 + sr() * 0.65; ctx.fillStyle = "#fdf6e6";
      ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    return canvas;
  })();
  const skyMat = new THREE.MeshStandardMaterial({ map: toTexture(skyCanvas, [1, 1]), color: "#ffffff", emissive: new THREE.Color("#ffffff"), emissiveMap: toTexture(skyCanvas, [1, 1]), emissiveIntensity: 0.75, roughness: 1 });
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(winW, winY1 - winY0), skyMat);
  sky.position.set(winX, (winY0 + winY1) / 2, -D / 2 - 0.05); scene.add(sky);
  const frameMat = flat(p.woodDark, { roughness: 0.95 });
  for (const [x, y, w, h] of [[winX, winY1 + 0.15, winW + 0.6, 0.3], [winX, winY0 - 0.15, winW + 0.6, 0.3], [winX - winW / 2 - 0.15, (winY0 + winY1) / 2, 0.3, winY1 - winY0], [winX + winW / 2 + 0.15, (winY0 + winY1) / 2, 0.3, winY1 - winY0], [winX, (winY0 + winY1) / 2, 0.14, winY1 - winY0]] as [number, number, number, number][]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.22), frameMat);
    b.position.set(x, y, -D / 2 + 0.18); b.castShadow = true; scene.add(b);
  }
  const outside = new THREE.PointLight(new THREE.Color("#ffb066"), 90, 26, 2);
  outside.position.set(winX - 2.2, 6.2, -D / 2 - 3.4); scene.add(outside);
  const shutter = new THREE.Mesh(new THREE.BoxGeometry(winW / 2, winY1 - winY0, 0.16), flat(p.wood, { roughness: 0.92 }));
  shutter.position.set(winX - winW / 4 - 0.1, (winY0 + winY1) / 2, -D / 2 + 0.42);
  shutter.rotation.y = -0.55; shutter.castShadow = true; scene.add(shutter);

  // bed along the left wall
  const bedX0 = -W / 2 + 0.5, bedW = 4.6, bedZ0 = -3.6, bedL = 6.4, bedH = 1.5;
  const woodMat = flat(p.wood, { roughness: 0.9 }), woodDarkMat = flat(p.woodDark, { roughness: 0.95 });
  const bed = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.BoxGeometry(bedW, 0.7, bedL), woodMat); frame.position.y = 0.55;
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(bedW - 0.3, 0.7, bedL - 0.3), flat(p.beddingAlt, { roughness: 1 })); mattress.position.y = 1.2;
  const blanket = new THREE.Mesh(new THREE.BoxGeometry(bedW - 0.2, 0.35, bedL * 0.62), flat(p.bedding, { roughness: 1 }));
  blanket.position.set(0.1, 1.55, bedL * 0.16);
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(bedW - 1.4, 0.5, 1.5), flat("#f2ece0", { roughness: 1 }));
  pillow.position.set(0, 1.6, -bedL / 2 + 1.0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(bedW + 0.2, 3.0, 0.35), woodDarkMat);
  head.position.set(0, 1.6, -bedL / 2 - 0.2);
  bed.add(frame, mattress, blanket, pillow, head);
  bed.position.set(bedX0 + bedW / 2, 0, bedZ0 + bedL / 2);
  bed.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
  scene.add(bed);

  // desk under the window, with a chair that does not match it
  const desk = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.24, 2.0), woodMat); top.position.y = 3.0;
  desk.add(top);
  for (const [dx, dz] of [[-1.9, -0.8], [1.9, -0.8], [-1.9, 0.8], [1.9, 0.8]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.0, 0.2), woodDarkMat);
    leg.position.set(dx, 1.5, dz); desk.add(leg);
  }
  desk.position.set(2.4, 0, -D / 2 + 1.6);
  desk.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
  scene.add(desk);
  const chair = new THREE.Group();
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.18, 1.5), flat(p.blue, { roughness: 0.85 })); seat.position.y = 1.9;
  const chairBack = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.6, 0.16), flat(p.blue, { roughness: 0.85 })); chairBack.position.set(0, 2.7, -0.65);
  chair.add(seat, chairBack);
  for (const [dx, dz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.9, 0.14), flat(p.metal, { roughness: 0.6, metalness: 0.4 }));
    leg.position.set(dx, 0.95, dz); chair.add(leg);
  }
  chair.position.set(2.0, 0, -D / 2 + 3.9); chair.rotation.y = 0.42;
  chair.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
  scene.add(chair);

  // bedside table with the digital clock
  const night = new THREE.Group();
  const ntTop = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.2, 1.6), woodMat); ntTop.position.y = 2.1;
  const ntBody = new THREE.Mesh(new THREE.BoxGeometry(1.8, 2.0, 1.4), woodDarkMat); ntBody.position.y = 1.05;
  night.add(ntTop, ntBody);
  night.position.set(bedX0 + bedW + 1.2, 0, bedZ0 + 1.4);
  night.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
  scene.add(night);
  const clockBody = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.62, 0.7), flat("#1a1a20", { roughness: 0.7 }));
  clockBody.position.set(night.position.x, 2.5, night.position.z);
  clockBody.castShadow = true; scene.add(clockBody);
  const display = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.4), new THREE.MeshStandardMaterial({ color: "#2a0806", emissive: new THREE.Color(p.clock.color), emissiveIntensity: 2.6 * p.clock.glow, roughness: 0.5 }));
  display.position.set(night.position.x, 2.5, night.position.z + 0.36); scene.add(display);
  const clockLight = new THREE.PointLight(new THREE.Color(p.clock.color), 1.6 * p.clock.glow, 3.6, 2);
  clockLight.position.set(night.position.x, 2.55, night.position.z + 0.55); scene.add(clockLight);

  // wardrobe on the right wall
  const ward = new THREE.Group();
  const wb = new THREE.Mesh(new THREE.BoxGeometry(3.2, 7.4, 2.2), woodMat); wb.position.y = 3.7;
  ward.add(wb);
  for (const dx of [-0.8, 0.8]) {
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.5, 7.0, 0.1), flat(p.woodDark, { roughness: 0.92 }));
    door.position.set(dx, 3.6, -1.16); ward.add(door);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), flat(p.metal, { roughness: 0.5, metalness: 0.6 }));
    knob.position.set(dx + (dx < 0 ? 0.55 : -0.55), 3.7, -1.24); ward.add(knob);
  }
  ward.position.set(W / 2 - 1.4, 0, 1.2); ward.rotation.y = -Math.PI / 2;
  ward.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
  scene.add(ward);

  // rug
  const rugTex = toTexture(rugCanvas(p, 3), [1, 1]);
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(p.rug.w, p.rug.d), new THREE.MeshStandardMaterial({ map: rugTex, roughness: 1 }));
  rug.rotation.x = -Math.PI / 2; rug.position.set(-0.6, 0.03, 1.4); rug.receiveShadow = true; scene.add(rug);

  // clutter: books, a cup, a pen, a bag, slippers, a bottle, a clothes pile, a picture on the wall, cables
  const put = (o: THREE.Object3D, x: number, y: number, z: number, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = true; o.receiveShadow = true; scene.add(o); return o; };
  const bookCols = [p.red, p.blue, "#c9a45a", "#3f6b4a"];
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.16, 0.9), flat(bookCols[i % bookCols.length], { roughness: 0.95 }));
    put(b, 1.1 + r() * 0.5, 3.2 + i * 0.16, -D / 2 + 1.5 + r() * 0.3, r() * 0.5);
  }
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.42, 10), flat("#e8e2d6", { roughness: 0.8 }));
  put(cup, 3.6, 3.33, -D / 2 + 1.9, 0);
  const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.7, 6), flat(p.blue, { roughness: 0.6 }));
  pen.rotation.z = Math.PI / 2; put(pen, 2.9, 3.14, -D / 2 + 2.0, 0.3);
  const bag = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.5, 0.7), flat("#4a5a6a", { roughness: 0.95 }));
  put(bag, -1.9, 0.75, 2.6, 0.7);
  for (let i = 0; i < 2; i++) {
    const sl = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, 1.05), flat("#7a5a48", { roughness: 1 }));
    put(sl, -2.6 + i * 0.8, 0.09, -0.4 + i * 0.15, 0.2 + i * 0.1);
  }
  const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.9, 10), flat("#8aa2a8", { roughness: 0.4, metalness: 0.1 }));
  put(bottle, night.position.x + 1.3, 0.45, night.position.z + 1.2, 0);
  for (let i = 0; i < 3; i++) {
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.0 + r() * 0.6, 0.22, 0.8 + r() * 0.5), flat(i % 2 ? p.beddingAlt : "#c9a45a", { roughness: 1 }));
    put(cloth, -3.2 + i * 0.4, 0.12 + i * 0.22, -2.2 + i * 0.3, r() * 2);
  }
  // a picture on the back wall, slightly crooked
  const pic = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.3, 0.08), flat("#c9a45a", { roughness: 0.9 }));
  pic.position.set(-3.4, 5.4, -D / 2 + 0.3); pic.rotation.z = 0.04; pic.castShadow = true; scene.add(pic);
  // a cable from the desk down to the floor, in three sagging segments
  const cableMat = flat("#22242c", { roughness: 0.8 });
  let cx = 3.9, cy = 2.95, cz = -D / 2 + 1.7;
  for (let i = 0; i < 3; i++) {
    const len = 1.5;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, len, 5), cableMat);
    seg.position.set(cx + 0.18 * i, cy - len / 2 + 0.1, cz + 0.06 * i);
    seg.rotation.z = -0.35 + i * 0.18; seg.rotation.x = 0.1;
    scene.add(seg);
    cy -= len * 0.92;
  }

  /** places a scene builder may stand an actor or hang a light */
  const spots: [number, number, number][] = [
    [-1.2, 0, 1.2], [0.4, 0, 2.4], [-2.4, 0, 3.2], [1.4, 0, -1.6], [3.0, 0, 1.0], [0, 0, -0.6],
  ];
  return { spots };
};
