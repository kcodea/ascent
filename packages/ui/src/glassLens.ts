import { stageHost, toStage, xToStage, yToStage } from './stage';

/**
 * THE GLASS LENS (owner 2026-12-09, after the Simple Glass spike: "looks amazing! we will want to use this effect
 * elsehwere for certain things like spell effects, and more", then "Build the lens").
 *
 * A lens is an element that BENDS WHATEVER IS BEHIND IT on the page: the board, cards, UI. It is a browser
 * `backdrop-filter` that names an SVG filter; the filter moves each pixel by an amount read from a small map image.
 * The lens is live: it re-bends every frame the lens or the picture behind it changes.
 *
 * TWO WAYS TO USE IT
 *  - `lensFilter(spec)`  the `backdrop-filter` value for a look, to put on an element of your own (the Simple Glass
 *                        card plate does this: glassPlate.ts).
 *  - `spawnLens(opts)`   a short-lived lens at a place on screen (a ripple, a shimmer). It grows / fades with
 *                        transform and opacity only, then removes itself.
 *
 * SHAPES (`profile`)
 *  - `edge`  a slab of glass: the picture is pulled toward the middle near the rim, untouched inside. The rim is
 *            the element's own oval unless `mask` names an image, whose outline is traced instead.
 *  - `dome`  a magnifying bead: the whole disc is pulled toward its centre, most at the rim.
 *  - `ring`  a ripple: one band around the disc pushes the picture out on its inner half and in on its outer half.
 *
 * RULES OF USE (measured 2026-12-09/10 on an RTX 4090 in real Chrome, by how long each frame took while lenses moved.
 *  One lens was in the noise at any size up to 1400px. What cost was the COUNT: ten card-sized lenses added about
 *  1.1 ms a frame, forty about 8 ms; colour fringes tripled it. A weaker GPU was not measured.)
 *  - CHROMIUM ONLY. `lensSupported()` is false elsewhere; `spawnLens` then does nothing and returns null, so an
 *    effect must still read without it. A lens is seasoning, never the only sign that something happened.
 *  - Keep lenses FEW and SHORT. `spawnLens` refuses a new one past `MAX_LIVE` at once.
 *  - A lens sees only what paints BEFORE it inside the same backdrop root. An ancestor with a `filter`, `opacity`
 *    below 1, a `mask` or its own `backdrop-filter` cuts the lens off from the board (see `.plate-frosted` in
 *    styles.css for the card cases already handled).
 *  - Animate a lens with transform and opacity only.
 */
export type LensProfile = 'edge' | 'dome' | 'ring';

export interface LensSpec {
  profile: LensProfile;
  /** How hard the picture bends, as a share of the lens's size. */
  refraction: number;
  /** edge: how far in from the rim the bend starts (share of the half-width). ring: the band's width (share of the radius). */
  reach?: number;
  /** How the bend builds: 1 = evenly, higher = gentle inside and piled up at the rim. */
  curve?: number;
  /** Red, green and blue bent by different amounts (colour fringes). Triples the cost; 0 = none. */
  dispersion?: number;
  /** ring: where the band sits, as a share of the radius (default 0.8). */
  radius?: number;
  /** edge: a public image whose outline is the rim (traced once). Without it the rim is an oval. */
  mask?: string;
  /** The map's shape, width / height (default 1). Match the element the lens goes on. */
  aspect?: number;
  /** A fixed filter id, rebuilt in place when the values change (for a live tuner). Without it, looks are cached by value. */
  id?: string;
}

/** Most short-lived lenses alive at once; `spawnLens` drops any beyond this (cost follows how many are alive). */
export const MAX_LIVE = 8;
const MAP_SHORT = 128; // the map's shorter side, in pixels: the browser smooths it up to the lens's size

let supported: boolean | null = null;
/** Can this browser bend the page behind an element? Chromium only (others ignore an SVG filter in `backdrop-filter`). */
export function lensSupported(): boolean {
  if (supported !== null) return supported;
  try {
    const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
    supported = typeof CSS !== 'undefined' && CSS.supports('backdrop-filter', 'url(#a)') && /\bChrom(e|ium)\//.test(ua);
  } catch { supported = false; }
  return supported;
}

/**
 * Distance from each pixel inside the shape to its edge, in pixels (0 outside): two chamfer passes, then a small
 * smoothing so the direction read from it has no stair-steps. Pure.
 */
export function edgeDistance(inside: Uint8Array, w: number, h: number): Float32Array {
  const BIG = 1e6, A = 1, B = Math.SQRT2;
  const d = new Float32Array(w * h);
  for (let i = 0; i < d.length; i++) d[i] = inside[i] ? BIG : 0;
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? 0 : d[y * w + x]!);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; if (!inside[i]) continue;
    d[i] = Math.min(d[i]!, at(x - 1, y) + A, at(x, y - 1) + A, at(x - 1, y - 1) + B, at(x + 1, y - 1) + B);
  }
  for (let y = h - 1; y >= 0; y--) for (let x = w - 1; x >= 0; x--) {
    const i = y * w + x; if (!inside[i]) continue;
    d[i] = Math.min(d[i]!, at(x + 1, y) + A, at(x, y + 1) + A, at(x + 1, y + 1) + B, at(x - 1, y + 1) + B);
  }
  let src = d;
  for (let pass = 0; pass < 2; pass++) {
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let s = 0, n = 0;
      for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        const xx = x + ox, yy = y + oy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        s += src[yy * w + xx]!; n++;
      }
      out[y * w + x] = s / n;
    }
    src = out;
  }
  return src;
}

const put = (px: Uint8ClampedArray, i: number, ox: number, oy: number): void => {
  px[i] = Math.round(127.5 + 127.5 * ox); px[i + 1] = Math.round(127.5 + 127.5 * oy); px[i + 2] = 128; px[i + 3] = 255;
};

/**
 * An `edge` map traced from a shape: red = how far to pull the picture sideways, green = vertically, mid grey =
 * leave it. The pull points away from the nearest edge and grows from nothing at `reach` to full at the edge. Pure.
 */
export function edgeMapPixels(inside: Uint8Array, w: number, h: number, reach: number, curve: number): Uint8ClampedArray {
  const d = edgeDistance(inside, w, h);
  const band = Math.max(1, reach * Math.min(w, h) / 2);
  const px = new Uint8ClampedArray(w * h * 4);
  const at = (x: number, y: number): number => d[Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))]!;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let ox = 0, oy = 0;
    if (inside[y * w + x]) {
      const t = Math.max(0, 1 - d[y * w + x]! / band) ** curve;
      const nx = at(x + 1, y) - at(x - 1, y), ny = at(x, y + 1) - at(x, y - 1); // uphill = away from the edge
      const nl = Math.hypot(nx, ny);
      if (nl > 1e-4 && t > 0) { ox = nx / nl * t; oy = ny / nl * t; }
    }
    put(px, (y * w + x) * 4, ox, oy);
  }
  return px;
}

/**
 * A map for one of the round shapes, on the element's own oval. `dome` pulls the whole disc toward the centre;
 * `ring` pushes out on the inner half of one band and in on its outer half; `edge` is the oval slab. Pure.
 */
export function roundMapPixels(profile: LensProfile, w: number, h: number, reach: number, curve: number, radius: number): Uint8ClampedArray {
  const px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (x + 0.5 - w / 2) / (w / 2), dy = (y + 0.5 - h / 2) / (h / 2);
    const r = Math.hypot(dx, dy);
    let k = 0; // signed pull along the outward direction: negative = sample from nearer the centre
    if (r < 1 && r > 1e-4) {
      if (profile === 'dome') k = -(r ** curve) * Math.min(1, (1 - r) * 12); // eased to nothing at the very rim
      else if (profile === 'edge') k = -(Math.max(0, 1 - (1 - r) / Math.max(0.01, reach)) ** curve);
      else {
        const u = (r - (radius - reach / 2)) / Math.max(0.01, reach); // 0..1 across the band
        if (u > 0 && u < 1) k = -Math.sin(u * Math.PI * 2) * Math.sin(u * Math.PI) ** (curve - 1 > 0 ? curve - 1 : 0);
      }
    }
    put(px, (y * w + x) * 4, r > 1e-4 ? dx / r * k : 0, r > 1e-4 ? dy / r * k : 0);
  }
  return px;
}

/**
 * A map for a WARBLE: the whole box ripples like something seen through moving water. Two crossed waves shift the
 * picture sideways and up and down, eased to nothing at every side so the box has no visible edge. `fx` / `fy` are
 * how many waves fit across and down. Pure.
 */
export function warbleMapPixels(w: number, h: number, fx: number, fy: number): Uint8ClampedArray {
  const px = new Uint8ClampedArray(w * h * 4);
  const ease = (u: number, m: number): number => { const t = Math.min(1, Math.min(u, 1 - u) / m); return t * t * (3 - 2 * t); };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = (x + 0.5) / w, v = (y + 0.5) / h, e = ease(u, 0.06) * ease(v, 0.2);
    put(px, (y * w + x) * 4,
      Math.sin((v * fy + 0.35 * Math.sin(u * fx * Math.PI)) * Math.PI * 2) * e,
      Math.sin((u * fx + 0.2 * Math.sin(v * fy * Math.PI * 2)) * Math.PI * 2) * e * 0.7);
  }
  return px;
}

export type BandProfile = 'tube' | 'wake';

/**
 * A map for a BAND along a path (a tendril, a beam): each pixel within `half` of the path is moved along the line
 * to its nearest point on it. `tube` pulls the picture toward the path, most at the band's edge (a glass rod);
 * `wake` pushes it out near the path and in further off (a ripple running beside it). `taper` is the share of
 * the path's length, at each end, over which the bend eases to nothing. `pts` and `half` are in map pixels. Pure.
 */
export function bandMapPixels(pts: readonly { x: number; y: number }[], w: number, h: number, half: number, profile: BandProfile, curve: number, taper: number): Uint8ClampedArray {
  const px = new Uint8ClampedArray(w * h * 4);
  const n = pts.length;
  // each segment's share of the whole length, to know how far along the path a pixel's nearest point is
  const lens: number[] = []; let total = 0;
  for (let i = 0; i + 1 < n; i++) { const l = Math.hypot(pts[i + 1]!.x - pts[i]!.x, pts[i + 1]!.y - pts[i]!.y); lens.push(l); total += l; }
  const hw = Math.max(1e-3, half);
  // Nearest point on the path, per pixel. Walked SEGMENT BY SEGMENT over only the pixels within the band of each
  // (not every pixel against every segment): the band is a sliver of the box, and this is drawn at the moment an
  // effect fires, where 5 ms of script is a dropped frame.
  const size = w * h;
  const best = new Float32Array(size).fill(Infinity), nx = new Float32Array(size), ny = new Float32Array(size), al = new Float32Array(size);
  let run = 0;
  for (let i = 0; i + 1 < n; i++) {
    const p = pts[i]!, q = pts[i + 1]!, l = lens[i]!;
    const ex = q.x - p.x, ey = q.y - p.y;
    const x0 = Math.max(0, Math.floor(Math.min(p.x, q.x) - hw)), x1 = Math.min(w - 1, Math.ceil(Math.max(p.x, q.x) + hw));
    const y0 = Math.max(0, Math.floor(Math.min(p.y, q.y) - hw)), y1 = Math.min(h - 1, Math.ceil(Math.max(p.y, q.y) + hw));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const cx = x + 0.5, cy = y + 0.5;
      const t = l > 1e-6 ? Math.max(0, Math.min(1, ((cx - p.x) * ex + (cy - p.y) * ey) / (l * l))) : 0;
      const qx = p.x + ex * t, qy = p.y + ey * t;
      const d = (cx - qx) * (cx - qx) + (cy - qy) * (cy - qy);
      const j = y * w + x;
      if (d < best[j]!) { best[j] = d; nx[j] = cx - qx; ny[j] = cy - qy; al[j] = run + l * t; }
    }
    run += l;
  }
  for (let j = 0; j < size; j++) {
    const d = Math.sqrt(best[j]!), u = d / hw;
    let ox = 0, oy = 0;
    if (u < 1 && d > 1e-4) {
      const s = total > 1e-6 ? al[j]! / total : 0;
      const ends = taper > 0 ? Math.min(1, s / taper, (1 - s) / taper) : 1;
      const k = profile === 'tube'
        ? -(u ** curve) * Math.min(1, (1 - u) * 8)
        : Math.sin(u * Math.PI * 2) * Math.sin(u * Math.PI) ** (curve - 1 > 0 ? curve - 1 : 0);
      const e = k * Math.max(0, ends);
      ox = nx[j]! / d * e; oy = ny[j]! / d * e;
    }
    put(px, j * 4, ox, oy);
  }
  return px;
}

/** The filter's SVG markup. One pass without dispersion, three with. Sized in fractions of the element. Pure. */
export function lensMarkup(id: string, refraction: number, dispersion: number, map: string): string {
  const s = refraction, d = dispersion;
  const move = (scale: number): string => `<feDisplacementMap in="SourceGraphic" in2="map" scale="${scale.toFixed(4)}" xChannelSelector="R" yChannelSelector="G"`;
  const open = `<filter id="${id}" x="0" y="0" width="1" height="1" primitiveUnits="objectBoundingBox" color-interpolation-filters="sRGB">`
    + `<feImage href="${map}" x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="map"/>`;
  if (d <= 0) return `${open}${move(s)}/></filter>`;
  const pass = (scale: number, keep: string, name: string): string => `${move(scale)}/><feColorMatrix type="matrix" values="${keep}" result="${name}"/>`;
  return open
    + pass(s * (1 - d), '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', 'r')
    + pass(s, '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', 'g')
    + pass(s * (1 + d), '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0', 'b')
    + `<feComposite in="r" in2="g" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="rg"/>`
    + `<feComposite in="rg" in2="b" operator="arithmetic" k1="0" k2="1" k3="1" k4="0"/>`
    + `</filter>`;
}

interface Filled { profile: LensProfile; refraction: number; reach: number; curve: number; dispersion: number; radius: number; mask: string; aspect: number }
const fill = (s: LensSpec): Filled => ({
  profile: s.profile, refraction: s.refraction, reach: s.reach ?? (s.profile === 'ring' ? 0.35 : 0.3), curve: s.curve ?? (s.profile === 'dome' ? 2 : 1.6),
  dispersion: s.dispersion ?? 0, radius: s.radius ?? 0.8, mask: s.mask ?? '', aspect: s.aspect ?? 1,
});
const mapKey = (f: Filled): string => [f.profile, f.reach, f.curve, f.radius, f.mask, f.aspect].join('|');

const maps = new Map<string, string>(); // map look -> data URL
const shapes = new Map<string, { inside: Uint8Array | null; w: number; h: number; waiting: (() => void)[] }>();
const ids = new Map<string, string>(); // whole look -> filter id
let svg: SVGSVGElement | null = null;
let nextId = 0;

function host(): SVGSVGElement {
  if (svg === null || !svg.isConnected) {
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
    // pinned to the corner so a 0x0 svg at the end of the stage can never lengthen the page (see cardNameFilter.ts)
    svg.style.position = 'fixed'; svg.style.top = '0'; svg.style.left = '0'; svg.style.overflow = 'hidden'; svg.style.pointerEvents = 'none';
    svg.setAttribute('data-glass-lens', '');
    svg.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'defs'));
    stageHost().appendChild(svg);
    ids.clear(); // a new host holds no filters yet
  }
  return svg;
}

const dims = (aspect: number): { w: number; h: number } => (aspect >= 1
  ? { w: Math.round(MAP_SHORT * aspect), h: MAP_SHORT }
  : { w: MAP_SHORT, h: Math.round(MAP_SHORT / aspect) });

function toUrl(px: Uint8ClampedArray, w: number, h: number): string {
  try {
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const ctx = cv.getContext('2d'); if (!ctx) return '';
    const img = ctx.createImageData(w, h); img.data.set(px); ctx.putImageData(img, 0, 0);
    return cv.toDataURL('image/png');
  } catch { return ''; }
}

/** The map image for a look, or '' while a traced outline is still loading (`then` runs when it arrives). */
function mapFor(f: Filled, then?: () => void): string {
  const key = mapKey(f);
  const have = maps.get(key);
  if (have !== undefined) return have;
  const { w, h } = dims(f.aspect);
  if (!f.mask || f.profile !== 'edge') {
    const url = toUrl(roundMapPixels(f.profile, w, h, f.reach, f.curve, f.radius), w, h);
    maps.set(key, url);
    return url;
  }
  const skey = `${f.mask}|${f.aspect}`;
  let shape = shapes.get(skey);
  if (!shape) {
    shape = { inside: null, w, h, waiting: [] };
    shapes.set(skey, shape);
    const s = shape;
    const img = new Image();
    img.onload = () => {
      try {
        const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
        const ctx = cv.getContext('2d'); if (!ctx) return;
        ctx.drawImage(img, 0, 0, w, h);
        const a = ctx.getImageData(0, 0, w, h).data;
        s.inside = new Uint8Array(w * h);
        for (let i = 0; i < s.inside.length; i++) s.inside[i] = a[i * 4 + 3]! > 128 ? 1 : 0;
        for (const fn of s.waiting.splice(0)) fn();
      } catch { /* no canvas, or a cross-origin image: this lens stays off */ }
    };
    img.src = f.mask;
  }
  if (!shape.inside) { if (then) shape.waiting.push(then); return ''; }
  const url = toUrl(edgeMapPixels(shape.inside, w, h, f.reach, f.curve), w, h);
  maps.set(key, url);
  return url;
}

/**
 * The `backdrop-filter` value for a look (`url(#…)`), building its filter on first use. Returns '' where the browser
 * cannot do it, and while a `mask` outline is still loading: pass `onReady` to be called once it can be asked again.
 * Follow it with your own functions as needed, e.g. `${lensFilter(spec)} blur(7px)`.
 */
export function lensFilter(spec: LensSpec, onReady?: () => void): string {
  if (typeof document === 'undefined' || !lensSupported()) return '';
  const f = fill(spec);
  const key = `${mapKey(f)}|${f.refraction}|${f.dispersion}`;
  const defs = host().firstChild as SVGDefsElement;
  if (!spec.id) { const had = ids.get(key); if (had) return `url(#${had})`; }
  const map = mapFor(f, onReady);
  if (!map) return '';
  const id = spec.id ?? `glass-lens-${nextId++}`;
  // a hot reload can leave an older copy with this id elsewhere in the page: the browser would keep reading that one
  document.querySelectorAll(`[id="${id}"]`).forEach((el) => el.remove());
  defs.insertAdjacentHTML('beforeend', lensMarkup(id, f.refraction, f.dispersion, map));
  if (!spec.id) ids.set(key, id);
  return `url(#${id})`;
}

export interface SpawnLens extends LensSpec {
  /** Centre, in SCREEN pixels (as `getBoundingClientRect` / `clientX` give them). */
  x: number; y: number;
  /** Size at full scale, in SCREEN pixels. `height` defaults to `width`. */
  width: number; height?: number;
  /** How long it lives, in ms. */
  duration: number;
  /** Scale at the start and the end (default 1 and 1). A ripple grows: `from: 0.2, to: 1`. */
  from?: number; to?: number;
  /** Fade in / out, as shares of the life (default 0.1 and 0.4). */
  fadeIn?: number; fadeOut?: number;
  /** Stacking order (default 190: over the board and cards in a run, under the top FX canvas). A lens bends only
   *  what paints UNDER it, so on a screen whose content sits higher (the home screen does) it needs a higher value. */
  z?: number;
  /** A frost over the bend, in px (default 0). */
  blur?: number;
  easing?: string;
}

let live = 0;
/** How many short-lived lenses are alive right now (for the DEV perf readout and tests). */
export const liveLenses = (): number => live;

export interface OpenLens extends LensSpec {
  /** Size, in SCREEN pixels. `height` defaults to `width`. */
  width: number; height?: number;
  z?: number;
  blur?: number;
}

/**
 * The bare lens element, for a caller that moves and fades it itself (the FX engine's `lens` layer does, on the
 * effect's own clock). It sits at the stage's top-left corner: place it with `transform` (and `opacity`), nothing
 * else. Counts toward `MAX_LIVE` until `close()`. Null when nothing was made, exactly as `spawnLens`.
 */
export function openLens(o: OpenLens): { el: HTMLElement; close: () => void } | null {
  if (typeof document === 'undefined' || !lensSupported() || live >= MAX_LIVE) return null;
  if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const h = o.height ?? o.width;
  const filter = lensFilter({ ...o, mask: undefined, aspect: o.width / h });
  if (!filter) return null;
  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  const f = o.blur ? `${filter} blur(${o.blur}px)` : filter;
  el.style.cssText = `position:fixed;left:0;top:0;width:${toStage(o.width)}px;height:${toStage(h)}px;`
    + `z-index:${o.z ?? 190};pointer-events:none;border-radius:50%;-webkit-backdrop-filter:${f};backdrop-filter:${f};will-change:transform,opacity;`;
  stageHost().appendChild(el);
  live++;
  let gone = false;
  return { el, close: (): void => { if (gone) return; gone = true; live--; el.remove(); } };
}

export interface OpenPathLens {
  /** The path, in SCREEN pixels, start to end (a dozen or more points for a curve). */
  points: readonly { x: number; y: number }[];
  /** The band's full width across the path, in SCREEN pixels. */
  thickness: number;
  /** How hard the picture bends, as a share of the band's width. */
  refraction: number;
  profile: BandProfile;
  curve?: number;
  /** Share of the path, at each end, over which the bend eases to nothing (default 0.15). */
  taper?: number;
  dispersion?: number;
  blur?: number;
  z?: number;
  /** The filter id to build in place. A path lens is made for ONE path, so it is never cached by value. */
  id: string;
}

/** A path lens's element and where its box sits, in SCREEN pixels (for a caller that masks or wipes it). */
export interface PathLens { el: HTMLElement; close: () => void; left: number; top: number; width: number; height: number }

/**
 * A lens shaped as a BAND along a path: the bend runs beside a tendril or a beam instead of round a point. The
 * element is the path's bounding box, placed for you; show and hide it with `opacity` and a `mask`. The map is
 * drawn for this one path (a few ms of script when it opens), so open one per play, not per frame. Counts toward
 * `MAX_LIVE`. Null when nothing was made, exactly as `spawnLens`.
 */
export function openPathLens(o: OpenPathLens): PathLens | null {
  if (typeof document === 'undefined' || !lensSupported() || live >= MAX_LIVE || o.points.length < 2) return null;
  if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const pad = o.thickness / 2 + 2;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of o.points) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  const left = x0 - pad, top = y0 - pad, width = x1 - x0 + pad * 2, height = y1 - y0 + pad * 2;
  if (!(width > 4) || !(height > 4)) return null;
  // the map: small enough to draw in a few ms, fine enough that the band is at least a few pixels across
  let k = Math.min(1, 256 / Math.max(width, height));
  if (o.thickness / 2 * k < 5) k = Math.min(1, 5 / (o.thickness / 2), 512 / Math.max(width, height));
  const mw = Math.max(8, Math.round(width * k)), mh = Math.max(8, Math.round(height * k));
  const pts = o.points.map((p) => ({ x: (p.x - left) * mw / width, y: (p.y - top) * mh / height }));
  const map = toUrl(bandMapPixels(pts, mw, mh, o.thickness / 2 * k, o.profile, o.curve ?? 1.6, o.taper ?? 0.15), mw, mh);
  if (!map) return null;
  const defs = host().firstChild as SVGDefsElement;
  document.querySelectorAll(`[id="${o.id}"]`).forEach((el) => el.remove());
  // the filter measures its bend against the box's size (the root-mean-square of its sides), so a bend meant in
  // pixels of the BAND is rescaled to that
  const scale = o.refraction * o.thickness / Math.sqrt((width * width + height * height) / 2);
  defs.insertAdjacentHTML('beforeend', lensMarkup(o.id, scale, o.dispersion ?? 0, map));
  const filter = `url(#${o.id})`;
  const f = o.blur ? `${filter} blur(${o.blur}px)` : filter;
  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = `position:fixed;left:${xToStage(left)}px;top:${yToStage(top)}px;width:${toStage(width)}px;height:${toStage(height)}px;`
    + `z-index:${o.z ?? 190};pointer-events:none;-webkit-backdrop-filter:${f};backdrop-filter:${f};will-change:opacity;`;
  stageHost().appendChild(el);
  live++;
  let gone = false;
  return { el, left, top, width, height, close: (): void => { if (gone) return; gone = true; live--; el.remove(); } };
}

/**
 * A short-lived lens at a place on screen. It scales and fades (compositor-only) and removes itself. Returns a
 * function that removes it early, or null when nothing was made: the browser cannot do it, the reader asked for
 * reduced motion, or `MAX_LIVE` are already alive.
 */
export function spawnLens(o: SpawnLens): (() => void) | null {
  const lens = openLens(o);
  if (!lens) return null;
  const { el, close: remove } = lens;
  el.style.left = `${xToStage(o.x) - toStage(o.width) / 2}px`;
  el.style.top = `${yToStage(o.y) - toStage(o.height ?? o.width) / 2}px`;
  const from = o.from ?? 1, to = o.to ?? 1, fi = o.fadeIn ?? 0.1, fo = o.fadeOut ?? 0.4;
  const at = (t: number): string => `scale(${(from + (to - from) * t).toFixed(4)})`;
  const frames: Keyframe[] = [
    { transform: at(0), opacity: fi > 0 ? 0 : 1, offset: 0 },
    ...(fi > 0 ? [{ transform: at(fi), opacity: 1, offset: fi }] : []),
    ...(fo > 0 && 1 - fo > fi ? [{ transform: at(1 - fo), opacity: 1, offset: 1 - fo }] : []),
    { transform: at(1), opacity: fo > 0 ? 0 : 1, offset: 1 },
  ];
  if (typeof el.animate === 'function') el.animate(frames, { duration: o.duration, easing: o.easing ?? 'linear', fill: 'forwards' }).onfinish = remove;
  else setTimeout(remove, o.duration);
  return remove;
}

export interface OpenWarble {
  /** The box to warble, in SCREEN pixels. */
  left: number; top: number; width: number; height: number;
  /** Waves across and down. */
  waves?: readonly [number, number];
  /** Colour fringe, as in `LensSpec.dispersion`. */
  dispersion?: number;
  z?: number;
}

/**
 * A WARBLE over a box: everything behind it ripples by `set(px)` screen pixels (signed; 0 = clear), driven by the caller
 * frame by frame for one short play. It rewrites the filter's strength, which repaints the box, so it is for a one-shot of
 * a few hundred ms and never a loop. Counts toward `MAX_LIVE`. Null exactly as `openLens`.
 */
export function openWarble(o: OpenWarble): { set: (px: number) => void; close: () => void } | null {
  if (typeof document === 'undefined' || !lensSupported() || live >= MAX_LIVE || !(o.width > 4) || !(o.height > 4)) return null;
  if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) return null;
  const [fx, fy] = o.waves ?? [5, 2];
  const w = 320, h = Math.max(16, Math.round(320 * o.height / o.width));
  const key = `warble|${fx}|${fy}|${h}`;
  let map = maps.get(key);
  if (map === undefined) { map = toUrl(warbleMapPixels(w, h, fx, fy), w, h); maps.set(key, map); }
  if (!map) return null;
  const id = `glass-warble-${nextId++}`, d = o.dispersion ?? 0;
  const defs = host().firstChild as SVGDefsElement;
  defs.insertAdjacentHTML('beforeend', lensMarkup(id, 0, d, map));
  const filter = defs.lastElementChild!;
  const moves = [...filter.querySelectorAll('feDisplacementMap')];
  const share = d > 0 ? [1 - d, 1, 1 + d] : [1];
  const unit = Math.sqrt((o.width ** 2 + o.height ** 2) / 2) / 2; // a full map pixel moves the picture by half the scale
  const el = document.createElement('div');
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = `position:fixed;left:${xToStage(o.left)}px;top:${yToStage(o.top)}px;width:${toStage(o.width)}px;height:${toStage(o.height)}px;`
    + `z-index:${o.z ?? 190};pointer-events:none;-webkit-backdrop-filter:url(#${id});backdrop-filter:url(#${id});`;
  stageHost().appendChild(el);
  live++;
  let gone = false;
  return {
    set: (px): void => { moves.forEach((m, i) => m.setAttribute('scale', (px / unit * share[i]!).toFixed(5))); },
    close: (): void => { if (gone) return; gone = true; live--; el.remove(); filter.remove(); },
  };
}
