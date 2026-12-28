// Shared worn plaster: one recipe for every painted wall in the film, so walls read as worn plaster and not as
// camouflage. Order: a plaster ground, a low-contrast paint layer, thin irregular scuffs, a faded band where the wall
// meets the ground, hairline cracks, fine grime. It never draws large soft blobs - those read as mould at phone size
// and both set builders hit that failure independently.
import * as THREE from "three";
import { rng } from "../core/rng";
import { makeCanvas, noiseCanvas } from "./textures";
import type { Field } from "./relief";

export type WornPlasterOpts = {
  seed: number;
  paint: string;
  plaster?: string;
  plasterDark?: string;
  size?: number;
  scuffs?: number;
  cracks?: number;
  baseBand?: number;
};

const shade = (hex: string, k: number) => "#" + new THREE.Color(hex).multiplyScalar(k).getHexString();

export const wornPlasterCanvas = (o: WornPlasterOpts): { canvas: HTMLCanvasElement; height: Field } => {
  const S = o.size ?? 512, r = rng(o.seed);
  const plaster = o.plaster ?? "#e8ddc8", plasterDark = o.plasterDark ?? "#a8957c";
  const { canvas, ctx } = makeCanvas(S);
  const ground = noiseCanvas({ size: S, seed: o.seed, dark: plasterDark, light: plaster, baseCells: 6, octaves: 4, contrast: 0.8, grain: 0.35 });
  ctx.drawImage(ground, 0, 0);
  const paint = noiseCanvas({ size: S, seed: o.seed + 3, dark: shade(o.paint, 0.9), light: shade(o.paint, 1.04), baseCells: 4, octaves: 3, contrast: 0.55, grain: 0.25 });
  ctx.globalAlpha = 0.88; ctx.drawImage(paint, 0, 0); ctx.globalAlpha = 1;
  for (let i = 0; i < (o.scuffs ?? 90); i++) {
    const x = r() * S, y = r() * S, len = 4 + r() * 26, a = r() * Math.PI, w = 0.6 + r() * 1.4;
    ctx.strokeStyle = r() < 0.6 ? `rgba(120,100,80,${0.10 + r() * 0.14})` : `rgba(255,252,244,${0.06 + r() * 0.10})`;
    ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a) * len * 0.5 + (r() - 0.5) * 4, y + Math.sin(a) * len * 0.5 + (r() - 0.5) * 4, x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
  const band = o.baseBand ?? 0.5;
  if (band > 0) {
    const g = ctx.createLinearGradient(0, S, 0, S * 0.78);
    g.addColorStop(0, `rgba(92,74,56,${0.30 * band})`);
    g.addColorStop(0.5, `rgba(92,74,56,${0.12 * band})`);
    g.addColorStop(1, "rgba(92,74,56,0)");
    ctx.fillStyle = g; ctx.fillRect(0, S * 0.78, S, S * 0.22);
  }
  const heightData = new Float32Array(S * S).fill(1);
  for (let i = 0; i < (o.cracks ?? 7); i++) {
    let x = r() * S, y = r() * S * 0.7, a = Math.PI / 2 + (r() - 0.5) * 0.8;
    ctx.strokeStyle = `rgba(60,48,38,${0.22 + r() * 0.2})`; ctx.lineWidth = 0.8 + r() * 0.7;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let k = 0; k < 3 + Math.floor(r() * 3); k++) {
      const len = 10 + r() * 34; a += (r() - 0.5) * 0.9;
      x += Math.cos(a) * len; y += Math.sin(a) * len; ctx.lineTo(x, y);
      for (let yy = Math.max(0, y - 1) | 0; yy < Math.min(S, y + 1); yy++)
        for (let xx = Math.max(0, x - 1) | 0; xx < Math.min(S, x + 1); xx++) heightData[yy * S + xx] = 0.55;
    }
    ctx.stroke();
  }
  const grime = noiseCanvas({ size: S, seed: o.seed + 9, dark: "#000000", light: "#ffffff", baseCells: 70, octaves: 4, contrast: 1.05, grain: 0.7 });
  ctx.globalAlpha = 0.07; ctx.globalCompositeOperation = "overlay"; ctx.drawImage(grime, 0, 0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  return { canvas, height: { data: heightData, size: S } as Field };
};
