/**
 * DRAWS A BOARD GEM as a solid sitting in its socket (R-GEM-TACTILE-01): its shadow on the bronze, its sides, its face, and the
 * rim's shadow over it once it is pushed in. Canvas 2D, a handful of `drawImage` calls. Everything soft is a picture made once,
 * so nothing is blurred while it moves. Only runs while a gem moves (`useGemFeel.ts`); at rest the canvas just stands there.
 */
import { GEM_FEEL, type GemLook, type GemSpring } from './gemSpring';

/** Each look's picture, the light it gives off, the two colours of its sides, and the tint of the rim's shade on it. */
export const GEM_LOOKS: Record<GemLook, { art: string; light: string; low: [string, string]; high: [string, string]; shade: string; rim: string }> = {
  shop: { art: 'frames/button_gem.webp', light: '46,130,255', low: ['#123fb4', '#0a2478'], high: ['#3f8ef6', '#2263e0'], shade: '70,84,190', rim: '22,14,70' },
  off: { art: 'frames/button_gem_off.webp', light: '46,130,255', low: ['#123fb4', '#0a2478'], high: ['#3f8ef6', '#2263e0'], shade: '70,84,190', rim: '22,14,70' },
  wait: { art: 'frames/button_gem_grey.webp', light: '120,128,146', low: ['#3a3e48', '#22252c'], high: ['#767c88', '#4d525e'], shade: '112,116,130', rim: '24,20,34' },
  fast: { art: 'frames/button_gem_gold.webp', light: '255,196,44', low: ['#a85c04', '#6e3602'], high: ['#ffcf42', '#e08c10'], shade: '206,140,60', rim: '80,30,4' },
  back: { art: 'frames/button_gem_vivid.webp', light: '30,140,255', low: ['#0a4fd0', '#062c8c'], high: ['#46b0ff', '#1676f4'], shade: '70,100,200', rim: '10,14,90' },
  ready: { art: 'frames/button_gem_green.webp', light: '70,220,110', low: ['#0c7a44', '#06482a'], high: ['#4fe08a', '#1fa85c'], shade: '60,150,100', rim: '4,50,40' },
};

type Pic = CanvasImageSource & { width: number; height: number };
/** The canvas is this many gem widths and heights across: room for the shadow, the light and the dust. */
export const GEM_CANVAS = 2.3;
/** The gem's and the socket's corner radius, and how much wider the socket is than the gem (shares of the gem's width). */
const LIP_ROUND = 0.03, FACE_ROUND = 0.035, LIP = 1.012;
const TIPS = [[0, -0.5], [0.5, 0], [0, 0.5], [-0.5, 0]] as const;
const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

function make(w: number, h: number, f: (g: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  if (g) { g.imageSmoothingQuality = 'high'; f(g); }
  return c;
}
/** A diamond with a soft edge: many faint diamonds, each a little larger. */
const soft = (rgb: string): HTMLCanvasElement => make(256, 256, (g) => {
  g.fillStyle = `rgba(${rgb},${1.9 / 40})`;
  for (let i = 0; i < 40; i++) {
    const r = 64 + (62 * i) / 40;
    g.beginPath(); g.moveTo(128, 128 - r); g.lineTo(128 + r, 128); g.lineTo(128, 128 + r); g.lineTo(128 - r, 128); g.fill();
  }
});
let sprites: { shadow: Pic; puff: Pic; mote: Pic } | null = null;
const spritesOf = (): { shadow: Pic; puff: Pic; mote: Pic } => (sprites ??= {
  shadow: soft('66,26,8'),
  mote: make(48, 48, (g) => {
    const r = g.createRadialGradient(24, 24, 0, 24, 24, 24);
    r.addColorStop(0, '#fff'); r.addColorStop(0.2, 'rgba(130,215,255,.95)'); r.addColorStop(0.45, 'rgba(130,215,255,.3)'); r.addColorStop(1, 'rgba(130,215,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 48, 48);
  }),
  puff: make(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(246,230,204,.8)'); r.addColorStop(0.5, 'rgba(238,216,184,.3)'); r.addColorStop(1, 'rgba(238,216,184,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  }),
});
const lights = new Map<string, Pic>();
function lightOf(rgb: string): Pic {
  let p = lights.get(rgb);
  if (!p) lights.set(rgb, (p = soft(rgb)));
  return p;
}

/** A picture shrunk in halves to about the size it is drawn at, so its edges stay smooth. */
function shrink(img: Pic, want: number): Pic {
  let src = img, w = img.width, h = img.height;
  while (w > want * 1.01) {
    const nw = Math.max(want, Math.ceil(w / 2)), nh = Math.round((h * nw) / w), from = src;
    src = make(nw, nh, (g) => g.drawImage(from, 0, 0, nw, nh));
    w = nw; h = nh;
  }
  return src;
}
/** The gem's outline filled with one blue sweep: a slice of its side. */
const slice = (face: Pic, left: string, right: string): Pic => make(face.width, face.height, (g) => {
  g.drawImage(face, 0, 0);
  g.globalCompositeOperation = 'source-in';
  const G = g.createLinearGradient(face.width * 0.2, 0, face.width * 0.8, 0);
  G.addColorStop(0, left); G.addColorStop(0.47, left); G.addColorStop(0.53, right); G.addColorStop(1, right);
  g.fillStyle = G; g.fillRect(0, 0, face.width, face.height);
});

/** One look's pictures at one drawn size. */
interface Skin { face: Pic; low: Pic; high: Pic }
/** The drawn sizes are stepped, so a window being resized does not make a new set for every pixel. */
export const skinSize = (devicePx: number): number => Math.ceil(devicePx / 24) * 24;
/** Made the first time a look is drawn at a size, and shared by the two buttons. */
let skins = new Map<string, Skin>();
let sizes: number[] = [];
export function skinOf(look: GemLook, img: HTMLImageElement | undefined, px: number): Skin | null {
  if (!img?.naturalWidth) return null;
  const key = `${look}${px}`, had = skins.get(key);
  if (had) return had;
  if (!sizes.includes(px)) { // two gems, and the size before a resize
    sizes = [...sizes.slice(-2), px];
    skins = new Map([...skins].filter(([k]) => sizes.some((s) => k.endsWith(String(s)))));
  }
  const L = GEM_LOOKS[look], face = shrink(img, px), skin = { face, low: slice(face, ...L.low), high: slice(face, ...L.high) };
  skins.set(key, skin);
  return skin;
}

/** Where a gem at height `z` is drawn: nearer the camera is bigger, and the camera looks from a little below. Shares of the gem's width. */
export const gemPose = (z: number): { scale: number; y: number } => ({ scale: 1 + z * 0.62, y: -z * GEM_FEEL.lean });

/** Rounded corners through the four tips. */
function diamond(g: CanvasRenderingContext2D, w: number, h: number, y: number, r: number): void {
  const p = TIPS.map(([tx, ty]) => [tx * w, ty * h + y] as const);
  g.beginPath();
  g.moveTo((p[0]![0] + p[3]![0]) / 2, (p[0]![1] + p[3]![1]) / 2);
  for (let i = 0; i < 4; i++) { const a = p[i]!, b = p[(i + 1) % 4]!; g.arcTo(a[0], a[1], b[0], b[1], r); }
  g.closePath();
}

/** Draw the gem, `gw` x `gh` page px, in the middle of a `gw`·`GEM_CANVAS` canvas with `d` device px to the page px. */
export function drawGem(g: CanvasRenderingContext2D, s: GemSpring, now: Skin, was: Skin, gw: number, gh: number, d: number): void {
  const { shadow, puff, mote } = spritesOf(), look = GEM_LOOKS[s.look], glow = lightOf(look.light);
  const z = s.z, up = Math.max(0, z), at = gemPose(z), W = gw * at.scale, H = gh * at.scale, Y = at.y * gw;
  const centred = (img: Pic, w: number, h: number, x = 0, y = 0): void => { g.drawImage(img, x - w / 2, y - h / 2, w, h); };
  g.setTransform(d, 0, 0, d, 0, 0);
  g.clearRect(0, 0, gw * GEM_CANVAS, gh * GEM_CANVAS);
  g.translate((gw * GEM_CANVAS) / 2, (gh * GEM_CANVAS) / 2);
  g.imageSmoothingQuality = 'high';

  // Blue light inside the socket.
  const seam = clamp(GEM_FEEL.gapLight * (s.glow * 0.75 + s.flash * (s.look === 'fast' || s.look === 'back' ? 0.5 : 1.2)), 0, 1);
  if (seam > 0.01) {
    g.save();
    diamond(g, gw * LIP, gh * LIP, 0, gw * LIP_ROUND); g.clip();
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = seam * 0.2;
    centred(glow, gw * 1.7, gh * 1.7);
    g.restore();
  }
  // The shadow a raised gem drops on the bronze, and the light that leaks round it.
  if (up > 0.002) {
    const o = up * gw, k = 1.42 + up * 0.9;
    g.globalAlpha = clamp(up * 9, 0, 0.62) * (1 - up * 0.8);
    centred(shadow, gw * k, gh * k, o * 0.42, o * 0.6);
    g.globalAlpha = 1;
  }
  if (seam > 0.01) {
    const k = 1.5 + s.flash * 0.3;
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = seam * (0.06 + 0.26 * clamp(up * 8, 0, 1));
    centred(glow, gw * k, gh * k);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }

  g.save();
  if (z < 0) { diamond(g, gw * LIP, gh * LIP, 0, gw * LIP_ROUND); g.clip(); } // the rim cuts off what is under it
  // Its sides: slices of its outline, close enough together to read as one smooth wall.
  if (up > 0.001) {
    const n = Math.max(2, Math.ceil(up * GEM_FEEL.lean * gw * d * 0.8));
    for (let i = 0; i < n; i++) {
      const u = i / n, k = 1 + (at.scale - 1) * u;
      g.globalAlpha = 1; centred(now.low, gw * k, gh * k, 0, Y * u);
      g.globalAlpha = u * u; centred(now.high, gw * k, gh * k, 0, Y * u);
    }
    g.globalAlpha = 1;
  }
  // Its face, or the new one fading in over the old.
  centred(s.turn < 0.99 ? was.face : now.face, W, H, 0, Y);
  if (s.turn < 0.99) { g.globalAlpha = s.turn; centred(now.face, W, H, 0, Y); g.globalAlpha = 1; }
  const shine = clamp(s.glow * 0.2 * clamp(z * 12 + 0.4, 0, 1) + s.flash * 0.14, 0, 0.5);
  if (shine > 0.005) {
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = shine;
    centred(now.face, W, H, 0, Y);
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }
  // Pushed in: the face loses light, and the rim throws its shadow over the two far edges.
  if (z < -0.004) {
    const dp = -z, GW = W * 1.03, GH = H * 1.03;
    g.globalCompositeOperation = 'multiply';
    diamond(g, GW, GH, Y, gw * FACE_ROUND); g.fillStyle = `rgba(${look.shade},${clamp(dp * 3.4, 0, 0.6)})`; g.fill();
    for (const side of [-1, 1]) {
      const n = Math.hypot(W / 2, H / 2), nx = (-side * (H / 2)) / n, ny = W / 2 / n, wd = gw * clamp(dp * 1.5, 0.01, 0.34), mx = (side * W) / 4, my = Y - H / 4;
      const G = g.createLinearGradient(mx, my, mx + nx * wd, my + ny * wd);
      G.addColorStop(0, `rgba(${look.rim},${clamp(dp * 7, 0, 0.85)})`); G.addColorStop(1, `rgba(${look.rim},0)`);
      g.fillStyle = G; g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  }
  g.restore();
  for (const p of s.dust) {
    const e = 1 - (1 - p.t) ** 3, r = gw * p.s * (0.6 + e), k = LIP + p.far * 2 * e;
    g.globalAlpha = (1 - p.t) * (p.lit ? 1 : 0.75);
    centred(p.lit ? mote : puff, r * 2, r * 2, p.x * gw * k, p.y * gh * k);
  }
  g.globalAlpha = 1;
}
