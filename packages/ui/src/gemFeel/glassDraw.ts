/**
 * DRAWS A GLASS PIECE in its socket (R-GLASS-TACTILE-01): the empty socket, the shadow it drops, its side, its art seen through the glass,
 * and the light lying on top. Everything is a picture baked once per art and size (`bakeGlass`); a frame is a handful of `drawImage` calls,
 * and frames only run while the piece moves (`wirePiece.ts`).
 */
import { type GlassKind, type GlassSpring } from './glassSpring';

type Rgb = readonly [number, number, number];
type Pic = HTMLCanvasElement;
/** How each glass is cut. `inner`: how far out its flat top reaches. `deep`: how far under it the art lies. */
const CUT = { refresh: { inner: 0.76, deep: 1.5 }, hero: { inner: 0.8, deep: 0.8 } } as const;
const SKIN: Record<GlassKind, { light: string; low: Rgb; high: Rgb; tint: Rgb }> = {
  refresh: { light: '150,112,255', low: [29, 20, 88], high: [165, 148, 255], tint: [190, 176, 255] },
  hero: { light: '255,178,52', low: [16, 26, 51], high: [207, 226, 244], tint: [206, 226, 246] },
};
/** The canvas has this much room round the piece, in shares of its height: for the shadow, the light and the dust. */
export const GLASS_PAD = 0.62;
/** A piece is baked at no more device pixels than this. */
export const GLASS_MAX_PX = 150_000;
/** The arrows on the Refresh bar's picture (800 x 233): their middle, and their radius as drawn. */
const BAR = { w: 800, h: 233, x: 278.5, y: 111.5, r: 68 } as const;

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const sm = (a: number, b: number, x: number): number => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };

/** Ask `f` for every pixel of a pill `w` by `h` (a disc when they are equal), with `m` px to spare round it. `q` is 0 on the middle line
 *  and 1 on the outline, `nx, ny` points out. It writes the colour into `o` and answers whether there is anything there. */
function field(w: number, h: number, m: number, f: (q: number, nx: number, ny: number, x: number, y: number, r: number, o: number[]) => boolean): Pic {
  const c = document.createElement('canvas'), W = (c.width = Math.ceil(w + m * 2)), H = (c.height = Math.ceil(h + m * 2));
  const g = c.getContext('2d');
  if (!g) return c;
  const im = g.createImageData(W, H), D = im.data, r = h / 2, a = Math.max(0, w / 2 - r), o = [0, 0, 0, 0];
  for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k += 4) {
    const x = i + 0.5 - W / 2, y = j + 0.5 - H / 2, vx = x - clamp(x, -a, a), l = Math.hypot(vx, y) || 1e-6;
    if (f(l / r, vx / l, y / l, x, y, r, o)) { D[k] = o[0]!; D[k + 1] = o[1]!; D[k + 2] = o[2]!; D[k + 3] = o[3]!; }
  }
  g.putImageData(im, 0, 0);
  return c;
}
const edge = (q: number, r: number): number => clamp((1 - q) * r + 0.5, 0, 1);

export interface Glass {
  kind: GlassKind; w: number; h: number;
  /** The art, and the glass's bevelled rim with the art bent in it. */
  inner: Pic; ring: Pic;
  /** The light lying on the glass, and the rim's own light and shade without any art (to lie over an Ancient's half). */
  shine: Pic; gloss: Pic | null;
  low: Pic; high: Pic; floor: Pic; shade: Pic; drop: Pic; leak: Pic; puff: Pic;
}

/** Bake a piece `w` by `h` device px, one picture to a step, so no step holds up a frame. `plain`: the art does not swell under the dome (an
 *  Ancient's half shares it). Null: it can't be read. */
export function* bakeGlass(kind: GlassKind, art: HTMLImageElement, w: number, h: number, plain: boolean): Generator<undefined, Glass | null> {
  const pill = kind === 'refresh', S = SKIN[kind], I = CUT[kind].inner, M = 2;
  const flat = document.createElement('canvas');
  flat.width = Math.ceil(w); flat.height = Math.ceil(h);
  const g = flat.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.imageSmoothingQuality = 'high';
  const fit = pill ? 0 : Math.max(w / art.naturalWidth, h / art.naturalHeight);
  if (pill) g.drawImage(art, 0, 0, w, h);
  else g.drawImage(art, (w - art.naturalWidth * fit) / 2, (h - art.naturalHeight * fit) / 2, art.naturalWidth * fit, art.naturalHeight * fit);
  let px: Uint8ClampedArray;
  try { px = g.getImageData(0, 0, flat.width, flat.height).data; } catch { return null; }
  const FW = flat.width, FH = flat.height;
  const at = (x: number, y: number, o: number[]): void => {
    x = clamp(x + w / 2 - 0.5, 0, FW - 1.01); y = clamp(y + h / 2 - 0.5, 0, FH - 1.01);
    const i = x | 0, j = y | 0, u = x - i, v = y - j, k = (j * FW + i) * 4, n = k + FW * 4;
    for (let q = 0; q < 3; q++) o[q] = (px[k + q]! * (1 - u) + px[k + 4 + q]! * u) * (1 - v) + (px[n + q]! * (1 - u) + px[n + 4 + q]! * u) * v;
  };
  const inner = field(w, h, M, (q, _nx, _ny, x, y, r, o) => {
    if (q > 1.03) return false;
    const s = pill || plain ? 1 : 0.8 + 0.2 * q * q; // the middle swells under a dome
    at(x * s * 0.985, y * s * (pill ? 0.97 : 0.985), o);
    o[3] = edge(q, r) * 255;
    return true;
  });
  yield;
  // The bevel: glass bends the art the other way near its rim, the upper left catches light, the lower right falls dark.
  const bevel = (bare: boolean): Pic => field(w, h, M, (q, nx, ny, x, y, r, o) => {
    if (q > 1.03 || q < I - 0.03) return false;
    const u = clamp((q - I) / (1 - I), 0, 1), lit = -(nx * 0.55 + ny * 0.83), steep = pill ? 0.55 + 0.45 * u : u * u;
    const back = (pill ? 0.2 : 0.16 * u * u) * r, shade = 1 + lit * 0.5 * steep, add = lit > 0 ? lit * (pill ? 44 : 74) * steep : 0, tint = pill ? 0.36 : 0.3 * u;
    const line = pill ? Math.exp(-(((q - I) * r / (1.1 + r * 0.006)) ** 2)) * mix(0.75, 0.25, sm(-0.3, 0.3, lit)) * 0.6 : 0; // the far lip of the cut
    const rim = Math.exp(-(((1 - q) * r / (1 + r * 0.012)) ** 2)) * 0.45, rimTo = mix(24, 255, sm(-0.6, 0.2, lit));
    const cover = edge(q, r) * (pill ? clamp((q - I) * r + 0.5, 0, 1) : u);
    if (bare) { // the same light and shade, as something to lay over a picture
      const keep = clamp((1 - tint) * shade, 0, 1) * (1 - rim);
      let most = 0;
      for (let n = 0; n < 3; n++) most = Math.max(most, (o[n] = (S.tint[n]! * tint * shade + add) * (1 - rim) + rimTo * rim));
      const a = clamp(Math.max(1 - keep, most / 255), 0.001, 1);
      for (let n = 0; n < 3; n++) o[n] = clamp(o[n]! / a, 0, 255);
      o[3] = a * cover * 255;
      return true;
    }
    at(x - nx * back, y - ny * back, o);
    for (let n = 0; n < 3; n++) o[n] = mix(mix(clamp(mix(o[n]!, S.tint[n]!, tint) * shade + add, 0, 255), 255, line), rimTo, rim);
    o[3] = cover * 255;
    return true;
  });
  const shine = field(w, h, M, (q, nx, ny, x, y, r, o) => {
    if (q > 1.02) return false;
    const X = x / r, Y = y / r;
    let a: number;
    if (pill) { // two slanted bands across the top
      const s = X * 0.55 + Y * 0.9;
      a = ((sm(-1.1, -0.62, s) - sm(-0.3, -0.26, s)) * 0.24 + (sm(-0.16, -0.13, s) - sm(-0.04, -0.01, s)) * 0.2) * sm(I + 0.01, I - 0.03, q) * sm(1.1, -0.6, Y);
    } else { // a soft window of light near the top, and its glow low on the other side
      a = 0.62 * sm(0.9, 0.55, Math.hypot(X / 0.84, (Y + 0.28) / 0.6)) * sm(-0.06, -0.62, Y) + 0.3 * sm(0.66, 0.9, q) * sm(0.1, 0.8, nx * 0.5 + ny * 0.85) * sm(1, 0.9, q);
    }
    o[0] = o[1] = o[2] = 255; o[3] = clamp(a, 0, 1) * edge(q, r) * 255;
    return true;
  });
  const wall = (t: number): Pic => field(w, h, M, (q, nx, _ny, _x, _y, r, o) => {
    if (q > 1.03) return false;
    const l = sm(0.9, -0.7, nx) * t + (1 - t) * 0.1;
    for (let n = 0; n < 3; n++) o[n] = mix(S.low[n]!, S.high[n]!, l);
    o[3] = edge(q, r) * 255;
    return true;
  });
  const soft = (rgb: string, reach: number, core: number): Pic => {
    const c = rgb.split(',').map(Number);
    return field(w / 2, h / 2, (h / 2) * reach, (q, _nx, _ny, _x, _y, _r, o) => {
      const u = clamp((q - 1) / (reach * 2), 0, 1);
      o[0] = c[0]!; o[1] = c[1]!; o[2] = c[2]!; o[3] = (q < 1 ? 1 : (1 - u) ** core * (1 - u * u)) * 255;
      return true;
    });
  };
  const puff = document.createElement('canvas');
  puff.width = puff.height = 64;
  const pg = puff.getContext('2d');
  if (pg) {
    const G = pg.createRadialGradient(32, 32, 0, 32, 32, 32);
    G.addColorStop(0, 'rgba(246,230,204,.8)'); G.addColorStop(0.5, 'rgba(238,216,184,.3)'); G.addColorStop(1, 'rgba(238,216,184,0)');
    pg.fillStyle = G; pg.fillRect(0, 0, 64, 64);
  }
  yield;
  const ring = bevel(false);
  yield;
  const gloss = plain ? bevel(true) : null;
  yield;
  const low = wall(0.25);
  yield;
  const high = wall(1);
  yield;
  const floor = field(w, h, M, (q, _nx, ny, _x, _y, r, o) => {
    if (q > 1.03) return false;
    o[0] = 26; o[1] = 10; o[2] = 20; o[3] = (0.5 + 0.4 * sm(0.5, 1, q) - 0.1 * ny) * edge(q, r) * 255;
    return true;
  });
  yield;
  // The rim's shadow over a piece that is pushed in.
  const shade = field(w, h, M, (q, nx, ny, _x, _y, r, o) => {
    if (q > 1.04) return false;
    const side = clamp(0.16 - ny * 0.84 - nx * 0.16, 0, 1), a = Math.exp(-((Math.max(0, 1 - q) / (0.1 + 0.42 * side)) ** 2)) * (0.34 + 0.66 * side);
    o[0] = 20; o[1] = 8; o[2] = 30; o[3] = a * clamp((1.01 - q) * r + 0.5, 0, 1) * 255;
    return true;
  });
  yield;
  const drop = soft('52,20,10', 0.2, 1.3);
  yield;
  return { kind, w, h, inner, ring, shine, gloss, low, high, puff, floor, shade, drop, leak: soft(S.light, 0.22, 2) };
}

/** Where a piece at height `z` is drawn: how much wider and taller it is, and how far up, in page px. `h` is its height, `U` its size. */
export const glassSize = (kind: GlassKind, h: number): number => (kind === 'refresh' ? h * 1.2 : h);
export function glassPose(s: GlassSpring, h: number, kind: GlassKind): { grow: number; y: number; jolt: number } {
  const U = glassSize(kind, h);
  return { grow: s.z * 0.62 * U, y: -s.z * s.feel.lean * U, jolt: s.k * U * 0.35 };
}

function pill(g: CanvasRenderingContext2D, w: number, h: number, e: number): void {
  const r = h / 2 + e, a = Math.max(0, w / 2 - h / 2);
  g.beginPath();
  g.arc(-a, 0, r, Math.PI / 2, -Math.PI / 2); g.arc(a, 0, r, -Math.PI / 2, Math.PI / 2);
  g.closePath();
}

/** Draw the piece, `w` x `h` page px, in the middle of a canvas with `GLASS_PAD` heights of room round it and `d` device px to the page px. */
export function drawGlass(g: CanvasRenderingContext2D, s: GlassSpring, B: Glass, w: number, h: number, d: number, arrows: HTMLImageElement | null): void {
  const { kind } = B, L = s.glass, F = s.feel, U = glassSize(kind, h), pad = h * GLASS_PAD, z = s.z, up = Math.max(0, z);
  const { grow, y: Y, jolt } = glassPose(s, h, kind), deep = CUT[kind].deep * L.deep;
  g.setTransform(d, 0, 0, d, 0, 0);
  g.clearRect(0, 0, w + pad * 2, h + pad * 2);
  g.imageSmoothingQuality = 'high';
  g.translate(pad + w / 2, pad + h / 2 + jolt);
  /** One of the pictures, `gx`, `gy` page px wider and taller than the piece. `k`: it was baked at 1/k of the size. */
  const put = (img: Pic, a: number, gx = 0, gy = 0, x = 0, y = 0, k = 1): void => {
    const W = ((img.width * k) / B.w) * (w + gx), H = ((img.height * k) / B.h) * (h + gy);
    g.globalAlpha = clamp(a, 0, 1);
    g.drawImage(img, x - W / 2, y - H / 2, W, H);
  };
  put(B.floor, 1);
  const seam = clamp(F.gapLight * (s.glow * 0.75 + s.flash * 0.8), 0, 1);
  if (seam > 0.01) { g.globalCompositeOperation = 'lighter'; put(B.leak, seam * (0.12 + 0.4 * clamp(up * 9, 0, 1)), 0, 0, 0, 0, 2); g.globalCompositeOperation = 'source-over'; }
  if (up > 0.002) put(B.drop, clamp(up * 9, 0, 0.7), up * U * 0.3, up * U * 0.3, up * U * 0.3, up * U * 0.5, 2);

  g.save();
  if (z < 0) { pill(g, w, h, 0.6); g.clip(); } // the rim cuts off what is under it
  if (up > 0.001) { // its side: slices of its outline, close enough together to read as one smooth wall
    const n = Math.max(2, Math.ceil(up * F.lean * U * d * 0.8));
    for (let i = 0; i < n; i++) { const u = i / n; put(B.low, 1, grow * u, grow * u, 0, Y * u); put(B.high, u * u * 0.9, grow * u, grow * u, 0, Y * u); }
  }
  // The art and the glass that holds it: one piece. The art slides a little under the glass as the piece moves.
  const dx = -s.sx * 0.025 * deep * h, dy = z * F.lean * 0.35 * deep * U - s.sy * 0.025 * deep * h;
  g.save();
  g.translate(0, Y); g.scale((w + grow) / w, (h + grow) / h);
  if (s.dull > 0.01) g.filter = `saturate(${1 - s.dull * 0.75}) brightness(${1 - s.dull * 0.5})`;
  put(B.inner, 1);
  if (Math.abs(dx) > 0.05 || Math.abs(dy) > 0.05) {
    g.save();
    pill(g, w, h, (-h / 2) * (1 - CUT[kind].inner) * 0.6); g.clip();
    put(B.inner, 1, h * 0.03, h * 0.03, dx, dy);
    g.restore();
  }
  if (arrows) {
    const k = w / BAR.w, r = BAR.r * k * 1.01;
    g.save();
    g.translate((BAR.x - BAR.w / 2) * k * 1.015 + dx, (BAR.y - BAR.h / 2) * k * 0.98 + dy); g.rotate((s.spin * Math.PI) / 180);
    g.globalAlpha = 1; g.drawImage(arrows, -r, -r, r * 2, r * 2);
    g.restore();
  }
  put(B.ring, 1);
  g.filter = 'none';
  const sx = -s.sx * h * 0.06, sy = -s.sy * h * 0.05, lit = L.shine * (1 - s.dull * 0.6);
  g.save();
  pill(g, w, h, -0.5); g.clip();
  put(B.shine, lit, 0, 0, sx, sy - z * h * 0.1);
  if (lit > 1) put(B.shine, lit - 1, 0, 0, sx, sy - z * h * 0.1);
  g.restore();
  const bright = clamp(s.glow * 0.16 * clamp(z * 12 + 0.4, 0, 1) + s.flash * 0.13, 0, 0.4);
  if (bright > 0.005) { g.globalCompositeOperation = 'lighter'; put(B.inner, bright); g.globalCompositeOperation = 'source-over'; }
  g.restore();
  if (z < -0.002) {
    put(B.shade, clamp(-z * 8, 0, 0.95));
    g.globalAlpha = clamp(-z * 1.9, 0, 0.32); pill(g, w, h, 0); g.fillStyle = '#1a0c2c'; g.fill();
  }
  g.restore();
  for (const p of s.dust) {
    const e = 1 - (1 - p.t) ** 3, r = U * p.s * (0.5 + e), k = U * (p.far * e + 0.02), a = Math.max(0, w / 2 - h / 2);
    g.globalAlpha = (1 - p.t) * 0.75;
    g.drawImage(B.puff, p.x * (h / 2 + k) + Math.sign(p.x) * a - r, p.y * (h / 2 + k) - r, r * 2, r * 2);
  }
  g.globalAlpha = 1;
}

/** Two long soft arcs of light lying along a ring, for a power that is ready. Painted once; the page turns it. */
export function paintArc(c: HTMLCanvasElement): void {
  const g = c.getContext('2d'), n = c.width, m = n / 2;
  if (!g?.createConicGradient) return;
  g.globalCompositeOperation = 'source-over';
  g.clearRect(0, 0, n, n);
  const C = g.createConicGradient(0, m, m), rgb = SKIN.hero.light;
  for (const [o, a] of [[0, 0], [0.34, 0.9], [0.385, 0], [0.5, 0], [0.84, 0.9], [0.885, 0], [1, 0]] as const) C.addColorStop(o, `rgba(${a > 0.5 ? '255,246,214' : rgb},${a})`);
  g.fillStyle = C; g.fillRect(0, 0, n, n);
  g.globalCompositeOperation = 'destination-in';
  const R = g.createRadialGradient(m, m, 0, m, m, m);
  for (const [o, a] of [[0, 0], [0.74, 0], [0.84, 0.3], [0.9, 1], [0.95, 0.3], [1, 0]] as const) R.addColorStop(o, `rgba(0,0,0,${a})`);
  g.fillStyle = R; g.fillRect(0, 0, n, n);
}
