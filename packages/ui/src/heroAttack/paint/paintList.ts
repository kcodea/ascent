/**
 * ONE FRAME OF A PAINTED ATTACK, as a list of draws (2026-12-30). An attack's `draw` writes this list from the sequence
 * clock (light, fire, painted pictures, liquid, and the portraits' poses); `paintRenderer.ts` then puts it on screen. The list
 * is plain numbers with no renderer behind it, so an attack runs, and is tested, headless.
 *
 * Coordinates are the concept page's own: 1600 across for a 1920 px stage, so every size the owner approved is used as is.
 */
import { TAU } from './paintMath';

/** The light and fire shapes (the shader's kinds). */
export const K = { GLOW: 0, SPARK: 1, FLAME: 2, RING: 4, STRIP: 6, STAR: 8 } as const;

export type PaletteId = 'gold' | 'juice' | 'teal' | 'green' | 'dust' | 'white';
/** Five steps, dark to hot: every light shape is coloured by its own heat along one of these. */
export const PALETTES: Record<PaletteId, readonly [string, string, string, string, string]> = {
  gold: ['#3a1a02', '#b86a06', '#ffb91e', '#ffe26a', '#fffbe0'],
  juice: ['#5a3300', '#d88a08', '#ffd21c', '#ffee7a', '#fffdec'],
  teal: ['#021a1c', '#0a6a68', '#22b8a8', '#8ff3e2', '#f0fffb'],
  green: ['#04240a', '#0f7a20', '#3ed32b', '#b6ff4d', '#f7ffdc'],
  dust: ['#5b4637', '#8d7159', '#b99b80', '#dcc6ab', '#fff6e8'],
  white: ['#6a7486', '#aab4c6', '#dfe6f2', '#f7faff', '#ffffff'],
};

/** The pictures an attack can draw: painted art, a plain disc and its soft shadow, and each hero's own portrait picture. */
export type PictureId = 'banana' | 'stake' | 'cannon' | 'cannonFired' | 'disc' | 'shade' | 'me' | 'foe';
/** Height over width, so a draw needs no loaded image. */
export const PICTURE_ASPECT: Record<PictureId, number> = {
  banana: 1, stake: 290 / 508, cannon: 390 / 570, cannonFired: 390 / 570, disc: 1, shade: 1, me: 1, foe: 1,
};

export type Rgb = readonly [number, number, number];
export type LiquidId = 'juice' | 'venom';

export interface ImageOpts {
  rot?: number; flip?: boolean; sx?: number; sy?: number;
  /** Squash by `sq` along the direction `sa`. */
  sq?: number; sa?: number;
  al?: number;
  /** Blend toward the colour `tc` by `flash`. */
  flash?: number; tc?: Rgb; mul?: Rgb;
  /** Recolour by brightness along the palette (0..1), lifted by `lift`. */
  ramp?: number; lift?: number;
  /** Mip bias: higher is softer. */
  blur?: number;
  /** Keep only a disc of this fraction of the picture. */
  clip?: number;
  /** Keep only this span across the picture. */
  x0?: number; x1?: number;
  /** Add light instead of covering. */
  add?: boolean;
  /** Rub out whatever is under it (how a portrait shows through the light in front of it). */
  cut?: boolean;
}

interface FxCommand { k: 'fx'; pal: PaletteId; from: number; count: number }
interface ImageCommand {
  k: 'im'; id: PictureId; pal: PaletteId; x: number; y: number; m: [number, number, number, number]; al: number;
  flash: number; tc: Rgb; mul: Rgb; ramp: number; lift: number; blur: number; clip: number; x0: number; x1: number;
  mode: 'over' | 'add' | 'cut';
}
interface PourCommand { k: 'pour'; liquid: LiquidId; al: number; t: number; from: number; count: number; box: [number, number, number, number] }
export type PaintCommand = FxCommand | ImageCommand | PourCommand;

/** Where an attack put a portrait this frame. Null = resting in its seat. */
export interface PortraitPose { x: number; y: number; s: number; rot: number; sq: number; sa: number }

const FX_STRIDE = 12;
const GOO_STRIDE = 6;
/** Drops of liquid in one frame, at most. */
export const MAX_BLOBS = 1800;
const WHITE: Rgb = [1, 1, 1];

export type StripPoint = readonly [x: number, y: number, halfWidth: number, heat: number, alpha: number, erode: number];

export class PaintList {
  verts = new Float32Array(FX_STRIDE * 6000);
  index = new Uint32Array(12000);
  readonly goo = new Float32Array(GOO_STRIDE * 6 * MAX_BLOBS);
  nVerts = 0;
  nIndex = 0;
  nBlobs = 0;
  readonly commands: PaintCommand[] = [];
  readonly poses: { me: PortraitPose | null; foe: PortraitPose | null } = { me: null, foe: null };
  private pal: PaletteId = 'gold';
  private pourFrom = 0;
  private box: [number, number, number, number] = [Infinity, Infinity, -Infinity, -Infinity];

  begin(): void {
    this.nVerts = 0; this.nIndex = 0; this.nBlobs = 0; this.pourFrom = 0; this.commands.length = 0;
    this.poses.me = null; this.poses.foe = null; this.pal = 'gold';
    this.box = [Infinity, Infinity, -Infinity, -Infinity];
  }

  get palette(): PaletteId { return this.pal; }
  use(p: PaletteId): void { this.pal = p; }

  private room(v: number, i: number): void {
    if ((this.nVerts + v) * FX_STRIDE > this.verts.length) { const a = new Float32Array(this.verts.length * 2); a.set(this.verts); this.verts = a; }
    if (this.nIndex + i > this.index.length) { const a = new Uint32Array(this.index.length * 2); a.set(this.index); this.index = a; }
  }

  private vert(x: number, y: number, u: number, v: number, k: number, heat: number, al: number, add: number, sd: number, p0: number, p1: number, p2: number): number {
    const a = this.verts;
    let o = this.nVerts * FX_STRIDE;
    a[o++] = x; a[o++] = y; a[o++] = u; a[o++] = v; a[o++] = k; a[o++] = heat; a[o++] = al; a[o++] = add; a[o++] = sd; a[o++] = p0; a[o++] = p1; a[o] = p2;
    return this.nVerts++;
  }

  private tri(a: number, b: number, c: number): void {
    const last = this.commands[this.commands.length - 1];
    if (last && last.k === 'fx' && last.pal === this.pal) last.count += 3;
    else this.commands.push({ k: 'fx', pal: this.pal, from: this.nIndex, count: 3 });
    this.index[this.nIndex++] = a; this.index[this.nIndex++] = b; this.index[this.nIndex++] = c;
  }

  /** One light shape, half sizes `w`, `h`. `add`: 1 = light, 0 = covers. */
  q(k: number, x: number, y: number, w: number, h: number, rot: number, heat: number, al: number, add: number, sd = 0, p0 = 0, p1 = 1, p2 = 0): void {
    if (!(al > 0.003) || !(w > 0) || !(h > 0)) return;
    this.room(4, 6);
    const c = Math.cos(rot), s = Math.sin(rot), n = this.nVerts;
    for (let i = 0; i < 4; i++) {
      const u = i & 1 ? 1 : -1, v = i & 2 ? 1 : -1;
      this.vert(x + u * w * c - v * h * s, y + u * w * s + v * h * c, u, v, k, heat, al, add, sd, p0, p1, p2);
    }
    this.tri(n, n + 1, n + 2); this.tri(n + 1, n + 3, n + 2);
  }

  /** A ribbon of live light through `pts`. */
  strip(pts: readonly StripPoint[], sd: number, freq: number, ph: number, add = 0): void {
    if (pts.length < 2) return;
    this.room(pts.length * 2, pts.length * 6);
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i]!, a = pts[Math.max(0, i - 1)]!, c = pts[Math.min(pts.length - 1, i + 1)]!;
      let dx = c[0] - a[0], dy = c[1] - a[1];
      const l = Math.hypot(dx, dy) || 1;
      dx /= l; dy /= l;
      const t = i / (pts.length - 1);
      const n = this.vert(p[0] - dy * p[2], p[1] + dx * p[2], t, 1, K.STRIP, p[3], p[4], add, sd, p[5], freq, ph);
      this.vert(p[0] + dy * p[2], p[1] - dx * p[2], t, -1, K.STRIP, p[3], p[4], add, sd, p[5], freq, ph);
      if (i) { this.tri(n - 2, n - 1, n); this.tri(n - 1, n + 1, n); }
    }
  }

  /** A picture `w` wide, centred. */
  im(id: PictureId, x: number, y: number, w: number, o: ImageOpts = {}): void {
    const al = o.al ?? 1;
    if (!(al > 0.003) || !(w > 0)) return;
    const c = Math.cos(o.rot ?? 0), s = Math.sin(o.rot ?? 0);
    const sx = ((o.sx ?? 1) * (o.flip ? -1 : 1) * w) / 2, sy = ((o.sy ?? 1) * w * PICTURE_ASPECT[id]) / 2;
    const m = squashed([sx * c, sx * s, -sy * s, sy * c], o.sq ?? 0, o.sa ?? 0);
    this.commands.push({
      k: 'im', id, pal: this.pal, x, y, m, al, flash: Math.min(1, Math.max(0, o.flash ?? 0)), tc: o.tc ?? WHITE, mul: o.mul ?? WHITE,
      ramp: o.ramp ?? 0, lift: o.lift ?? 0, blur: o.blur ?? -0.4, clip: o.clip ?? 0, x0: o.x0 ?? -1, x1: o.x1 ?? 2,
      mode: o.cut ? 'cut' : o.add ? 'add' : 'over',
    });
  }

  /** One drop of liquid (`r` is about its visible radius), stretched `st` along `a`, lit from inside by `hot`. Drops merge. */
  blob(x: number, y: number, r: number, o: { st?: number; a?: number; hot?: number } = {}): void {
    if (!(r >= 0.8) || this.nBlobs >= MAX_BLOBS) return;
    const st = o.st ?? 1, c = Math.cos(o.a ?? 0), s = Math.sin(o.a ?? 0), rr = r * 1.55, X = rr * st, Y = rr / Math.sqrt(st), hot = o.hot ?? 0;
    const g = this.goo;
    let k = this.nBlobs * GOO_STRIDE * 6;
    for (let v = 0; v < 6; v++) {
      const i = v === 1 || v >= 4 ? 1 : -1, j = v === 2 || v === 3 || v === 5 ? 1 : -1;
      g[k++] = x + i * X * c - j * Y * s; g[k++] = y + i * X * s + j * Y * c; g[k++] = i; g[k++] = j; g[k++] = 1; g[k++] = hot;
    }
    this.nBlobs++;
    const m = Math.max(X, Y) + 48, b = this.box;
    b[0] = Math.min(b[0], x - m); b[1] = Math.min(b[1], y - m); b[2] = Math.max(b[2], x + m); b[3] = Math.max(b[3], y + m);
  }

  /** Light and draw every drop added since the last pour, as one liquid. */
  pour(liquid: LiquidId, al = 1, t = 0): void {
    const count = this.nBlobs - this.pourFrom;
    if (count > 0) this.commands.push({ k: 'pour', liquid, al, t, from: this.pourFrom, count, box: this.box });
    this.pourFrom = this.nBlobs;
    this.box = [Infinity, Infinity, -Infinity, -Infinity];
  }
}

/** Squash a 2x2 matrix (its two columns) by `sq` along `sa`: shorter that way, a little wider across. */
export function squashed(a: [number, number, number, number], sq: number, sa: number): [number, number, number, number] {
  if (!sq) return a;
  const q = Math.cos(sa % TAU), z = Math.sin(sa % TAU), k1 = 1 - sq, k2 = 1 + sq * 0.6;
  const f = (X: number, Y: number): [number, number] => { const p = (X * q + Y * z) * k1, v = (-X * z + Y * q) * k2; return [p * q - v * z, p * z + v * q]; };
  return [...f(a[0], a[1]), ...f(a[2], a[3])];
}
