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
  // low-amplitude tonal variation across the wall: patchy paint, no hard edges anywhere
  for (let i = 0; i < 10; i++) {
    const x = r() * S, y = r() * S, rad = S * (0.25 + r() * 0.45);
    const g = ctx.createRadialGradient(x, y, rad * 0.15, x, y, rad);
    const c3 = new THREE.Color(r() < 0.5 ? shade(o.paint, 0.965) : shade(o.paint, 1.03));
    g.addColorStop(0, `rgba(${Math.round(c3.r * 255)},${Math.round(c3.g * 255)},${Math.round(c3.b * 255)},0.10)`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // one or two places where an older coat shows through, with a soft irregular edge
  for (let i = 0; i < 2; i++) {
    const cx = r() * S, cy = r() * S * 0.85, rad = S * (0.10 + r() * 0.08);
    ctx.save();
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2, rr = rad * (0.7 + r() * 0.6);
      const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr * 0.8;
      if (k === 0) ctx.moveTo(px, py); else ctx.quadraticCurveTo(cx + Math.cos(a - 0.3) * rr * 1.1, cy + Math.sin(a - 0.3) * rr * 1.1, px, py);
    }
    ctx.closePath(); ctx.clip();
    ctx.fillStyle = shade(o.paint, 0.92); ctx.globalAlpha = 0.35; ctx.fillRect(cx - rad * 2, cy - rad * 2, rad * 4, rad * 4);
    ctx.globalAlpha = 1; ctx.restore();
  }
  // rubbed wear: short soft smudges with no line in them, a few wider than tall. Long thin strokes read as
  // scratches on glass at any size, which is exactly the note the walls came back with.
  for (let i = 0; i < (o.scuffs ?? 18); i++) {
    const x = r() * S, y = r() * S, rad = 4 + r() * 11, a = r() * Math.PI, stretch = 1.5 + r() * 1.6, dark = r() < 0.6;
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.scale(stretch, 0.6);
    const g2 = ctx.createRadialGradient(0, 0, 0, 0, 0, rad);
    g2.addColorStop(0, dark ? `rgba(124,104,82,${0.05 + r() * 0.05})` : `rgba(255,252,244,${0.04 + r() * 0.04})`);
    g2.addColorStop(1, dark ? "rgba(124,104,82,0)" : "rgba(255,252,244,0)");
    ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(0, 0, rad, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  const band = o.baseBand ?? 0.5;
  if (band > 0) {
    const top = S * 0.80;
    ctx.save();
    ctx.beginPath(); ctx.moveTo(0, S);
    for (let x = 0; x <= S; x += 4) {
      const y = top + Math.sin((x / S) * Math.PI * 4 + o.seed) * S * 0.022 + Math.sin((x / S) * Math.PI * 11 + o.seed * 1.7) * S * 0.012;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(S, S); ctx.closePath(); ctx.clip();
    const g = ctx.createLinearGradient(0, S, 0, top - S * 0.04);
    g.addColorStop(0, `rgba(92,74,56,${0.26 * band})`);
    g.addColorStop(0.55, `rgba(92,74,56,${0.10 * band})`);
    g.addColorStop(1, "rgba(92,74,56,0)");
    ctx.fillStyle = g; ctx.fillRect(0, top - S * 0.05, S, S);
    ctx.restore();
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
