// Shared signage: draw text on a canvas so a set can put Arabic (or Latin) lettering on a board.
// Arabic goes through the browser's own shaping engine in canvas 2D, the same one the caption layer uses, so a sign
// and a caption always agree on letterforms. The font is loaded once by CanvasHost before any set is built (see the
// font gate there), so a set can draw with it synchronously.
import * as THREE from "three";
import { rng } from "../core/rng";
import { makeCanvas } from "./textures";

export const SIGN_FONT = "Almarai";
export const SIGN_FONT_FILE = "fonts/Almarai-Bold.ttf";
export const hasArabic = (s: string) => /[\u0600-\u06FF]/.test(s);

export type SignOpts = {
  text: string;
  w?: number;
  h?: number;
  size?: number;
  bg?: string;
  ink?: string;
  frame?: string | null;
  seed?: number;
  wear?: number;
};

export const signCanvas = (o: SignOpts): HTMLCanvasElement => {
  const W = o.w ?? 1024, H = o.h ?? 256, r = rng(o.seed ?? 7);
  const { canvas } = makeCanvas(W);
  canvas.width = W; canvas.height = H;
  const c = canvas.getContext("2d")!;
  c.fillStyle = o.bg ?? "#2b6a4a"; c.fillRect(0, 0, W, H);
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "rgba(255,255,255,0.10)"); g.addColorStop(0.55, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(0,0,0,0.14)");
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  if (o.frame !== null) {
    c.strokeStyle = o.frame ?? "rgba(255,255,255,0.75)"; c.lineWidth = Math.max(3, H * 0.035);
    c.strokeRect(H * 0.08, H * 0.08, W - H * 0.16, H - H * 0.16);
  }
  const size = o.size ?? Math.round(H * 0.62);
  c.font = `700 ${size}px ${SIGN_FONT}, "Segoe UI", system-ui, sans-serif`;
  c.fillStyle = o.ink ?? "#f4f1e6";
  c.textAlign = "center"; c.textBaseline = "middle";
  if (hasArabic(o.text)) (c as CanvasRenderingContext2D & { direction: string }).direction = "rtl";
  c.fillText(o.text, W / 2, H / 2 + size * 0.04);
  const wear = o.wear ?? 1;
  if (wear > 0) {
    for (let i = 0; i < 26 * wear; i++) {
      c.globalAlpha = 0.10 + r() * 0.18;
      c.fillStyle = r() < 0.5 ? (o.bg ?? "#2b6a4a") : "rgba(60,50,40,0.9)";
      const x = r() * W, y = r() * H, w = 2 + r() * 12, hh = 1 + r() * 4;
      c.beginPath(); c.ellipse(x, y, w / 2, hh / 2, r() * 3, 0, Math.PI * 2); c.fill();
    }
    c.globalAlpha = 1;
  }
  return canvas;
};

export const signTexture = (o: SignOpts): THREE.Texture => {
  const t = new THREE.CanvasTexture(signCanvas(o));
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};
