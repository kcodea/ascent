import { stageHost } from './stage';

/**
 * GLASS PLATE REFRACTION, a DEV SPIKE (owner 2026-12-09: "what would be the cost of putting that glass refraction
 * effect on the simple glass card back and acually had it render in real time?", then "Yes, build it").
 *
 * The Simple Glass card plate's interior is a live blur of whatever is behind the card (`.plate-frosted` in
 * styles.css, a `backdrop-filter`). This adds one step in front of that blur: near the plate's edge the picture
 * behind the card is bent toward the middle, as thick glass would bend it. Because it bends the LIVE board, it
 * updates as the card moves.
 *
 *   refraction  how hard the picture bends at the edge
 *   reach       how far in from the edge the bend starts, as a share of the plate's half-width
 *   curve       how the bend builds: 1 = evenly, higher = gentle inside and piled up at the edge
 *   dispersion  red, green and blue bent by different amounts (colour fringes). Triples the work; 0 = one pass.
 *   blur        the frost over the top, in px (the shipped plate uses 7)
 *
 * DEV ONLY and OFF by default: nothing here runs in a production build, and nothing changes until the Glass Edge
 * tuner's "Simple Glass plate" switch is turned on. CHROMIUM ONLY: other browsers ignore a `backdrop-filter` that
 * names an SVG filter, so they would keep the plain frost. Not measured yet: profile before this ships.
 *
 * The map is traced from the plate interior's own outline (`frames/plates/interiors/frosted.webp`), so the bend
 * follows the plate's real shape. One shared filter for every glass card, sized in fractions of the element.
 */
export interface GlassPlate { on: boolean; refraction: number; reach: number; curve: number; dispersion: number; blur: number }

export const GLASS_PLATE_DEFAULTS: GlassPlate = { on: false, refraction: 0.12, reach: 0.3, curve: 1.6, dispersion: 0, blur: 7 };

const ID = 'glass-plate';
const STYLE_ID = 'glass-plate-style';
const STORE = 'ascent.glassPlate.v1';
const MAP_W = 128, MAP_H = 221; // the frosted interior's own shape (812 x 1401)
const DEV = import.meta.env.DEV;

function stored(): Partial<GlassPlate> {
  if (!DEV || typeof localStorage === 'undefined') return {};
  try { return JSON.parse(localStorage.getItem(STORE) ?? '{}') as Partial<GlassPlate>; } catch { return {}; }
}

let current: GlassPlate = { ...GLASS_PLATE_DEFAULTS, ...stored() };
export const glassPlate = (): GlassPlate => current;

/**
 * Distance from each pixel inside the shape to its edge, in pixels (0 outside): two chamfer passes, then a small
 * smoothing so the direction read from it has no stair-steps. Pure, exported for its test.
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

/**
 * The refraction map's pixels: red = how far to pull the picture sideways, green = vertically, mid grey = leave it.
 * The pull points away from the nearest edge (into the plate) and grows from nothing at `reach` to full at the edge.
 * Pure, exported for its test.
 */
export function plateMapPixels(inside: Uint8Array, w: number, h: number, reach: number, curve: number): Uint8ClampedArray {
  const d = edgeDistance(inside, w, h);
  const band = Math.max(1, reach * w / 2);
  const px = new Uint8ClampedArray(w * h * 4);
  const at = (x: number, y: number): number => d[Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))]!;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    let r = 127.5, g = 127.5;
    if (inside[y * w + x]) {
      const t = Math.max(0, 1 - d[y * w + x]! / band) ** curve;
      let nx = at(x + 1, y) - at(x - 1, y), ny = at(x, y + 1) - at(x, y - 1); // uphill = away from the edge
      const nl = Math.hypot(nx, ny);
      if (nl > 1e-4 && t > 0) { nx /= nl; ny /= nl; r += 127.5 * nx * t; g += 127.5 * ny * t; }
    }
    px[i] = Math.round(r); px[i + 1] = Math.round(g); px[i + 2] = 128; px[i + 3] = 255;
  }
  return px;
}

/** The filter's SVG markup for a set of values and a map image. One pass without dispersion, three with. Pure. */
export function glassPlateMarkup(g: GlassPlate, map: string): string {
  const { refraction: s, dispersion: d } = g;
  const move = (scale: number): string => `<feDisplacementMap in="SourceGraphic" in2="map" scale="${scale.toFixed(4)}" xChannelSelector="R" yChannelSelector="G"`;
  const open = `<filter id="${ID}" x="0" y="0" width="1" height="1" primitiveUnits="objectBoundingBox" color-interpolation-filters="sRGB">`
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

let shape: Uint8Array | null = null; // the plate interior's outline, read once
let shapeAsked = false;
let svg: SVGSVGElement | null = null;
let drawn: { reach: number; curve: number; url: string } | null = null;

function loadShape(): void {
  if (shapeAsked || typeof Image === 'undefined') return;
  shapeAsked = true;
  const img = new Image();
  img.onload = () => {
    try {
      const cv = document.createElement('canvas'); cv.width = MAP_W; cv.height = MAP_H;
      const ctx = cv.getContext('2d'); if (!ctx) return;
      ctx.drawImage(img, 0, 0, MAP_W, MAP_H);
      const a = ctx.getImageData(0, 0, MAP_W, MAP_H).data;
      shape = new Uint8Array(MAP_W * MAP_H);
      for (let i = 0; i < shape.length; i++) shape[i] = a[i * 4 + 3]! > 128 ? 1 : 0;
      paint();
    } catch { /* no canvas: the plate keeps its plain frost */ }
  };
  img.src = `${import.meta.env.BASE_URL}frames/plates/interiors/frosted.webp`;
}

function mapUrl(reach: number, curve: number): string {
  if (!shape) return '';
  try {
    const cv = document.createElement('canvas'); cv.width = MAP_W; cv.height = MAP_H;
    const ctx = cv.getContext('2d'); if (!ctx) return '';
    const img = ctx.createImageData(MAP_W, MAP_H);
    img.data.set(plateMapPixels(shape, MAP_W, MAP_H, reach, curve));
    ctx.putImageData(img, 0, 0);
    return cv.toDataURL('image/png');
  } catch { return ''; }
}

function paint(): void {
  if (!DEV || typeof document === 'undefined') return;
  let style = document.getElementById(STYLE_ID);
  if (!current.on) { style?.remove(); svg?.remove(); svg = null; return; }
  if (!shape) { loadShape(); return; }
  if (svg === null || !svg.isConnected) {
    document.querySelectorAll('#' + ID).forEach((el) => el.closest('svg')?.remove()); // a hot reload leaves the old one
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.setAttribute('aria-hidden', 'true');
    svg.style.position = 'fixed'; svg.style.top = '0'; svg.style.left = '0'; svg.style.overflow = 'hidden'; svg.style.pointerEvents = 'none';
    stageHost().appendChild(svg);
  }
  if (!drawn || drawn.reach !== current.reach || drawn.curve !== current.curve) drawn = { reach: current.reach, curve: current.curve, url: mapUrl(current.reach, current.curve) };
  svg.innerHTML = `<defs>${glassPlateMarkup(current, drawn.url)}</defs>`;
  if (!style) { style = document.createElement('style'); style.id = STYLE_ID; document.head.appendChild(style); }
  const f = `url(#${ID}) blur(${current.blur}px)`;
  style.textContent = `html .card.plated .cardplate.plate-interior.plate-frosted { -webkit-backdrop-filter: ${f}; backdrop-filter: ${f}; }`;
}

/** DEV tuner: change the values live (every Simple Glass card on screen updates) and remember them in this browser. */
export function setGlassPlate(next: Partial<GlassPlate>): void {
  current = { ...current, ...next };
  if (DEV && typeof localStorage !== 'undefined') { try { localStorage.setItem(STORE, JSON.stringify(current)); } catch { /* private mode */ } }
  paint();
}

if (DEV && current.on) paint(); // a reload keeps the spike on
