// SET 1 — a small Egyptian bedroom at night: painted plaster walls with stains and worn skirting, tiled floor,
// a bed against one wall, a desk under a shuttered window, a wardrobe, a bedside table with a digital clock that
// glows red, a rug, and the clutter of a boy's room. Built to docs/SET_STYLE_SPEC.md.
// Room: x in [-W/2, W/2], z in [-D/2, D/2], floor at y = 0, ceiling at H. The camera side (+Z) is open.
import * as THREE from "three";
import { rng } from "../core/rng";
import { makeCanvas, noiseCanvas, toTexture } from "../tex/textures";
import { fieldFromCanvas, reliefMaterial } from "../tex/relief";
import { wornPlasterCanvas } from "../tex/plaster";
import { signCanvas } from "../tex/signage";

export type BedroomParams = {
  width: number; depth: number; height: number;
  plaster: string; plasterDark: string; plasterStain: string;
  skirting: string; ceiling: string;
  tile: string; tileDark: string; joint: string;
  wood: string; woodDark: string; metal: string; red: string; blue: string;
  bedding: string; beddingAlt: string;
  /** clock display colour and the strength of the red glow it throws */
  clock: { color: string; glow: number; text?: string };
  /** an open notebook on the blanket (default on) */
  notebook?: boolean;
  /** rug size and colours */
  rug: { w: number; d: number; a: string; b: string; c: string };
};

export const BEDROOM_DEFAULTS: BedroomParams = {
  width: 13, depth: 12, height: 9,
  // one warm palette, four tones: cream plaster, terracotta, warm oak, olive accent. The wardrobe and the bed are the
  // same oak, so the room reads as chosen rather than assembled (spec §3).
  plaster: "#eadfc6", plasterDark: "#cdbda0", plasterStain: "#a8957c",
  skirting: "#b9a583", ceiling: "#f0e8d6",
  tile: "#d8c9ae", tileDark: "#b9a688", joint: "#8f7f68",
  wood: "#7a5638", woodDark: "#4e3520", metal: "#3a3a42", red: "#8a3a32", blue: "#6f7a4e",
  bedding: "#b06a3c", beddingAlt: "#e3d3b8",
  clock: { color: "#ff3a2a", glow: 1, text: "3:03" },
  rug: { w: 6.4, d: 4.2, a: "#8a5a3a", b: "#c9a45a", c: "#6f7a4e" },
};

const plasterCanvas = (p: BedroomParams, seed: number) =>
  // the shared worn-plaster recipe: scuffs, a faded band at the base and hairline cracks, never big soft clouds
  wornPlasterCanvas({ seed, paint: p.plaster, plaster: p.plaster, plasterDark: p.plasterDark, baseBand: 0.6, scuffs: 34, cracks: 6 }).canvas;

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
    return reliefMaterial(c, plasterH, { repeat: [Math.max(1, len / 6), 1], strength: 1.1, cavity: 0.35, roughness: 0.9 });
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
  const DR = { z0: 3.4, z1: 5.8, top: 6.6 }; // the bedroom door, in the right wall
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
  // both side walls run past the camera side and past the corridor, so no shot can see round the end of them
  const wl = new THREE.Mesh(new THREE.BoxGeometry(0.5, H, D + 3), wallMat(D + 3, H));
  wl.position.set(-W / 2, H / 2, 1.5); wl.receiveShadow = true; scene.add(wl);
  // the right wall carries the bedroom door, so scenes 4 and 8b have a real doorway and a corridor beyond it
  const rightPiece = (d: number, hh: number, z: number, y: number) => {
    if (d <= 0.01 || hh <= 0.01) return;
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.5, hh, d), wallMat(d, hh));
    m.position.set(W / 2, y, z); m.receiveShadow = true; m.castShadow = true; scene.add(m);
  };
  rightPiece(DR.z0 + D / 2, H, (-D / 2 + DR.z0) / 2, H / 2);
  rightPiece(D / 2 + 3 - DR.z1, H, (DR.z1 + D / 2 + 3) / 2, H / 2);
  rightPiece(DR.z1 - DR.z0, H - DR.top, (DR.z0 + DR.z1) / 2, (H + DR.top) / 2);
  // skirting: a darker skirt so nothing meets the floor in a clean line
  const skirtMat = flat(p.skirting, { roughness: 0.95 });
  for (const [x, z, w, d] of [[0, -D / 2 + 0.3, W, 0.2], [-W / 2 + 0.3, 0, 0.2, D], [W / 2 - 0.3, 0, 0.2, D]] as [number, number, number, number][]) {
    const sk = new THREE.Mesh(new THREE.BoxGeometry(w, 0.42, d), skirtMat);
    sk.position.set(x, 0.21, z); sk.receiveShadow = true; scene.add(sk);
  }

  // ---- the bedroom door: casing, a leaf standing ajar, a lock, and the lit corridor beyond it ----------------
  {
    const doorWood = flat(p.wood, { roughness: 0.9 }), doorDark = flat(p.woodDark, { roughness: 0.95 }), iron = flat(p.metal, { roughness: 0.5, metalness: 0.5 });
    const dMid = (DR.z0 + DR.z1) / 2, dW = DR.z1 - DR.z0;
    const jamb = (z: number) => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.72, DR.top, 0.24), doorDark); m.position.set(W / 2 - 0.05, DR.top / 2, z); m.castShadow = true; scene.add(m); };
    jamb(DR.z0 - 0.12); jamb(DR.z1 + 0.12);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.26, dW + 0.5), doorDark); head.position.set(W / 2 - 0.05, DR.top + 0.13, dMid); scene.add(head);
    const leafPivot = new THREE.Group(); leafPivot.position.set(W / 2 - 0.1, 0, DR.z1 - 0.08); leafPivot.rotation.y = 0.14; // ajar, not swung into the room: an open leaf ate half of scenes 4 and 8b scene.add(leafPivot);
    const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.16, DR.top - 0.14, dW - 0.16), doorWood);
    leaf.position.set(0, (DR.top - 0.14) / 2, -(dW - 0.16) / 2); leaf.castShadow = true; leaf.receiveShadow = true; leafPivot.add(leaf);
    for (const py of [4.7, 2.1]) {
      const reb = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.95, dW - 0.66), doorDark); reb.position.set(-0.1, py, -(dW - 0.16) / 2); leafPivot.add(reb);
      const pan = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.75, dW - 0.86), doorWood); pan.position.set(-0.12, py, -(dW - 0.16) / 2); leafPivot.add(pan);
    }
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), iron); knob.position.set(-0.16, 3.1, -(dW - 0.46)); leafPivot.add(knob);
    const lockPlate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.5, 0.3), iron); lockPlate.position.set(-0.13, 3.1, -(dW - 0.46)); leafPivot.add(lockPlate);
    const corrMat = flat(p.plasterDark, { roughness: 0.95 });
    const cf = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.1, 3.2), flat(p.skirting, { roughness: 0.95 })); cf.position.set(W / 2 + 1.6, 0.05, dMid); cf.receiveShadow = true; scene.add(cf);
    // the corridor is one inside-out box, so it is closed on every side by construction and no shot can find a gap
    const corrBox = new THREE.Mesh(new THREE.BoxGeometry(3.4, H, 4.4), new THREE.MeshStandardMaterial({ color: p.plasterDark, roughness: 0.95, side: THREE.BackSide }));
    corrBox.position.set(W / 2 + 1.5, H / 2, dMid); corrBox.receiveShadow = true; scene.add(corrBox);
    const bulbMat = new THREE.MeshStandardMaterial({ color: "#ffd9a0", emissive: new THREE.Color("#ffd9a0"), emissiveIntensity: 1.5, roughness: 0.6 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), bulbMat); bulb.position.set(W / 2 + 1.5, 6.4, dMid); scene.add(bulb);
    const corrLight = new THREE.PointLight(new THREE.Color("#ffb066"), 16, 12, 2); corrLight.position.set(W / 2 + 1.4, 6.2, dMid); scene.add(corrLight);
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
  chair.position.set(3.5, 0, -D / 2 + 2.9); chair.rotation.y = 0.75; // tucked at the desk's end, out of the bed's camera line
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
  // bedside lamp: a metal base, a stem and a conical shade over a bulb, so the light has a visible source
  const lamp = new THREE.Group();
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.14, 10), flat(p.metal, { roughness: 0.55, metalness: 0.5 }));
  const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.25, 8), flat(p.metal, { roughness: 0.55, metalness: 0.5 }));
  lampStem.position.y = 0.7;
  // the shade opens downward and is lit from the inside: a single-sided cone shows nothing of its inside, so the
  // lamp read as a funnel with a bulb hanging under it
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.66, 14, 1, true),
    new THREE.MeshStandardMaterial({ color: "#e9d9b8", roughness: 0.9, side: THREE.DoubleSide, emissive: new THREE.Color("#ffb877"), emissiveIntensity: 0.32 }));
  shade.position.y = 1.52;
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), new THREE.MeshStandardMaterial({ color: "#ffe6bd", emissive: new THREE.Color("#ffca8a"), emissiveIntensity: 1.6, roughness: 0.5 }));
  bulb.position.y = 1.3;
  lamp.add(lampBase, lampStem, shade, bulb);
  lamp.position.set(night.position.x + 0.55, 2.2, night.position.z + 0.15);
  lamp.traverse((o) => { o.castShadow = true; });
  scene.add(lamp);
  const lampLight = new THREE.PointLight(new THREE.Color("#ffc48a"), 3.2, 7, 2);
  lampLight.position.set(night.position.x + 0.55, 3.45, night.position.z + 0.15);
  scene.add(lampLight);
  const clockBody = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.62, 0.7), flat("#1a1a20", { roughness: 0.7 }));
  clockBody.position.set(night.position.x, 2.5, night.position.z);
  clockBody.castShadow = true; scene.add(clockBody);
  // the time itself, drawn on the display with the shared signage helper so it stays crisp at 1080p
  const clockTex = toTexture(signCanvas({ text: p.clock.text ?? "3:03", w: 256, h: 128, size: 78, bg: "#1a0503", ink: "#ff5a3a", frame: null, wear: 0 }), [1, 1]);
  const display = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.4), new THREE.MeshStandardMaterial({ map: clockTex, emissive: new THREE.Color("#ffffff"), emissiveMap: clockTex, emissiveIntensity: 2.2 * p.clock.glow, roughness: 0.5 }));
  display.position.set(night.position.x, 2.5, night.position.z + 0.36); scene.add(display);
  const clockLight = new THREE.PointLight(new THREE.Color(p.clock.color), 0.6 * p.clock.glow, 2.2, 2);
  clockLight.position.set(night.position.x, 2.55, night.position.z + 0.55); scene.add(clockLight);

  // wardrobe on the right wall
  const ward = new THREE.Group();
  const wb = new THREE.Mesh(new THREE.BoxGeometry(3.2, 7.4, 2.2), woodMat); wb.position.y = 3.7;
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.32, 2.45), flat(p.woodDark, { roughness: 0.9 }));
  cornice.position.y = 7.56;
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.34, 0.36, 2.32), flat(p.woodDark, { roughness: 0.95 }));
  plinth.position.y = 0.18;
  ward.add(wb, cornice, plinth);
  for (const dx of [-0.8, 0.8]) {
    // oak doors, not near-black: at night the wardrobe has to read as furniture instead of a hole in the wall
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.5, 6.7, 0.1), flat(p.wood, { roughness: 0.9 }));
    door.position.set(dx, 3.95, -1.14); ward.add(door);
    // two raised panels per door, with a dark rebate around each, so the surface catches the room light
    for (const py of [5.4, 2.6]) {
      const rebate = new THREE.Mesh(new THREE.BoxGeometry(1.06, 2.1, 0.05), flat(p.woodDark, { roughness: 0.95 }));
      rebate.position.set(dx, py, -1.09); ward.add(rebate);
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.96, 0.06), flat(p.wood, { roughness: 0.88 }));
      panel.position.set(dx, py, -1.07); ward.add(panel);
    }
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), flat(p.metal, { roughness: 0.5, metalness: 0.6 }));
    knob.position.set(dx + (dx < 0 ? 0.6 : -0.6), 3.95, -1.22); ward.add(knob);
  }
  const wardGap = new THREE.Mesh(new THREE.BoxGeometry(0.07, 6.7, 0.05), flat("#241a12", { roughness: 1 }));
  wardGap.position.set(0, 3.95, -1.13); ward.add(wardGap);
  ward.position.set(W / 2 - 1.4, 0, 1.2); ward.rotation.y = Math.PI / 2;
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
  // a small framed print on the back wall, slightly crooked: a dark frame, a pale mount and a two-tone print, so it
  // reads as a picture and not as a bare tan rectangle hanging in the dark
  const pic = new THREE.Group();
  const picFrame = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.4, 0.1), flat(p.woodDark, { roughness: 0.9 }));
  const picMount = new THREE.Mesh(new THREE.BoxGeometry(1.58, 1.08, 0.05), flat("#e4dcc8", { roughness: 0.95 }));
  const picSky = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.42, 0.02), flat("#9fb0c2", { roughness: 0.95 }));
  const picLand = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.3, 0.02), flat(p.blue, { roughness: 0.95 }));
  picSky.position.set(0, 0.14, 0.04); picLand.position.set(0, -0.15, 0.04);
  pic.add(picFrame, picMount, picSky, picLand);
  pic.position.set(-3.4, 5.4, -D / 2 + 0.3); pic.rotation.z = 0.04;
  pic.traverse((o) => { o.castShadow = true; });
  scene.add(pic);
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

  // an open notebook, for the scenes where it matters
  if (p.notebook !== false) {
    const nb = new THREE.Group();
    const cover = flat(p.blue, { roughness: 0.9 }), page = flat("#f4efe3", { roughness: 1 }), pageEdge = flat("#dbd0b8", { roughness: 1 });
    for (const sx of [-1, 1]) {
      // a cover board, then a stack of leaves whose edges stagger, so it reads as pages and not a white tile
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.06, 0.98), cover);
      board.position.set(sx * 0.38, -0.05, 0); board.rotation.z = sx * 0.05; nb.add(board);
      for (let k = 0; k < 5; k++) {
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.7 - k * 0.008, 0.03, 0.94 - k * 0.01), k === 4 ? page : pageEdge);
        leaf.position.set(sx * (0.37 + (k % 2) * 0.008), 0.015 + k * 0.028, (k % 2 ? 1 : -1) * 0.006);
        leaf.rotation.z = sx * (0.05 + k * 0.004);
        nb.add(leaf);
      }
    }
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.1, 0.98), cover);
    nb.add(spine);
    // a pen resting on the open page
    const pen = new THREE.Group();
    const penBody = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.86, 8), flat("#2a2a30", { roughness: 0.5 }));
    penBody.rotation.z = Math.PI / 2; pen.add(penBody);
    const penNib = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.13, 8), flat("#c9b48a", { roughness: 0.4, metalness: 0.4 }));
    penNib.rotation.z = -Math.PI / 2; penNib.position.x = 0.49; pen.add(penNib);
    const penClip = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.02, 0.05), flat("#c9b48a", { roughness: 0.4, metalness: 0.4 }));
    penClip.position.set(-0.2, 0.05, 0); pen.add(penClip);
    pen.position.set(0.06, 0.16, 0.6); pen.rotation.y = -0.22;
    nb.add(pen);
    nb.position.set(bed.position.x + 0.6, 1.78, bed.position.z + 0.9); nb.rotation.y = 0.35;
    nb.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
    scene.add(nb);
  }

  /** places a scene builder may stand an actor or hang a light */
  const spots: [number, number, number][] = [
    [-1.2, 0, 1.2], [0.4, 0, 2.4], [-2.4, 0, 3.2], [1.4, 0, -1.6], [3.0, 0, 1.0], [0, 0, -0.6],
  ];
  return { spots };
};
