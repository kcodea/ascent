/**
 * ONE OF SPINETAIL'S BONE NEEDLES (R-SPINETAIL-WHIP-01), painted once: ridged ivory bone with small swept-back thorns and a glowing
 * green root. The concept's own picture, line for line. Its tip is at the right (98.5% along, half way up), and it is drawn 0.34 as
 * tall as it is long.
 */
import { Texture } from 'pixi.js';

const W = 640, H = 180, Y = 90;
const wd = (v: number): number => (v < 0.2 ? 31 * (v / 0.2) ** 0.55 : 31 * (1 - (v - 0.2) / 0.8) ** 0.9), X = (v: number): number => 60 + v * 570, cy = (v: number): number => Y + 7 * Math.sin(v * 3.1);
function shape(g: CanvasRenderingContext2D): void {
  g.beginPath(); g.moveTo(X(0), cy(0));
  for (let i = 1; i <= 70; i++) g.lineTo(X(i / 70), cy(i / 70) - wd(i / 70));
  for (let i = 70; i >= 0; i--) g.lineTo(X(i / 70), cy(i / 70) + wd(i / 70));
  g.closePath();
}
function canvas(): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } | null {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  if (!g) return null;
  g.lineCap = 'round'; g.lineJoin = 'round';
  return { c, g };
}

export function paintNeedle(): HTMLCanvasElement | null {
  const made = canvas();
  if (!made) return null;
  const { c, g } = made;
  // the glow it gives off
  g.save(); g.filter = 'blur(11px)'; g.strokeStyle = 'rgba(130,255,40,.5)'; g.lineWidth = 20; shape(g); g.stroke(); g.restore();
  const bone = g.createLinearGradient(X(0), 0, X(1), 0);
  for (const [p, k] of [[0, '#3c9a10'], [0.1, '#8fea20'], [0.19, '#d6ec84'], [0.27, '#f3e6b8'], [0.7, '#fff6dc'], [1, '#ffffff']] as const) bone.addColorStop(p, k);
  // bone thorns, swept back
  for (let i = 0; i < 7; i++) for (const d of [-1, 1]) {
    const v = 0.2 + i * 0.085 + (d > 0 ? 0.035 : 0), x = X(v), y = cy(v) + d * wd(v) * 0.72, L = 46 - i * 4.4, h = 25 - i * 2.3;
    g.beginPath(); g.moveTo(x + 13, y); g.quadraticCurveTo(x - L * 0.2, y + d * h * 0.5, x - L, y + d * h); g.quadraticCurveTo(x - L * 0.45, y + d * h * 0.1, x - 13, y - d * 3); g.closePath();
    g.strokeStyle = '#4a3a1c'; g.lineWidth = 6; g.stroke(); g.fillStyle = d < 0 ? '#fff6dc' : '#dccba0'; g.fill();
  }
  shape(g); g.lineWidth = 7; g.strokeStyle = '#4a3a1c'; g.stroke(); g.fillStyle = bone; g.fill();
  g.save(); shape(g); g.clip();
  // shaded underside, bone ridges, lit top edge
  g.fillStyle = 'rgba(120,88,44,.38)'; g.beginPath(); g.moveTo(X(0), cy(0) + 6);
  for (let i = 0; i <= 40; i++) g.lineTo(X(i / 40), cy(i / 40) + wd(i / 40) * 0.22);
  g.lineTo(X(1), Y + 70); g.lineTo(X(0), Y + 70); g.fill();
  for (let i = 0; i < 9; i++) {
    const v = 0.3 + i * 0.066, w = wd(v);
    g.strokeStyle = 'rgba(120,88,44,.5)'; g.lineWidth = 3.4 - i * 0.2; g.beginPath(); g.moveTo(X(v) - 7, cy(v) - w); g.quadraticCurveTo(X(v) + 10, cy(v), X(v) - 7, cy(v) + w); g.stroke();
    g.strokeStyle = 'rgba(255,255,240,.7)'; g.lineWidth = 2.2; g.beginPath(); g.moveTo(X(v) - 2, cy(v) - w); g.quadraticCurveTo(X(v) + 14, cy(v) - 2, X(v) + 7, cy(v) + w * 0.3); g.stroke();
  }
  // the energy core at the root, running up into the bone
  g.globalCompositeOperation = 'lighter';
  const q = g.createRadialGradient(X(0.17), cy(0.17), 2, X(0.13), cy(0.13), 52);
  q.addColorStop(0, 'rgba(235,255,150,1)'); q.addColorStop(0.3, 'rgba(140,255,40,.8)'); q.addColorStop(1, 'rgba(40,160,0,0)');
  g.fillStyle = q; g.fillRect(0, 0, W, H);
  g.filter = 'blur(2px)'; g.strokeStyle = 'rgba(110,225,40,.45)'; g.lineWidth = 4; g.beginPath(); g.moveTo(X(0.17), cy(0.17));
  for (let i = 1; i <= 5; i++) { const v = 0.17 + i * 0.05; g.lineTo(X(v), cy(v) + (i & 1 ? -1 : 1) * wd(v) * 0.26); }
  g.stroke(); g.restore();
  return c;
}
/** Its soft shadow on the cards it flies over. */
export function paintShadow(): HTMLCanvasElement | null {
  const made = canvas();
  if (!made) return null;
  const { c, g } = made;
  g.filter = 'blur(7px)'; g.fillStyle = '#000'; shape(g); g.fill();
  return c;
}

let needle: Texture | null = null, shadow: Texture | null = null;
const textureOf = (c: HTMLCanvasElement | null): Texture => (c ? Texture.from(c, true) : Texture.WHITE);
export const needleTexture = (): Texture => (needle ??= textureOf(paintNeedle()));
export const shadowTexture = (): Texture => (shadow ??= textureOf(paintShadow()));
