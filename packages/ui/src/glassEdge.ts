import { absoluteCssUrl } from './floatConfig';
import { stageHost } from './stage';
import frames from './minionFrame/minionFrames.json';
import { applyGlassLook, distOf, paintGlass, type GlassLook, type GlassOpening, type GlassRecipe } from './minionFrame/glassPaint.js';

/**
 * GLASS EDGE (spike 2026-12-09, owner's Figma Glass settings: Refraction 78, Depth 66, Dispersion 100, Frost 0,
 * Splay 82). The oval minion's art is drawn a second time, only in the band inside the ring (`.artwarp` in
 * styles.css), and that copy is run through this filter, which bends it toward the rim.
 *
 *   refraction  the picture in the band is pulled in toward the ring, more the closer it gets
 *   dispersion  red, green and blue are bent by slightly different amounts, so edges in the art split into faint
 *               colour fringes near the ring
 *   reach       how far in from the ring the bend starts, as a share of the oval's radius (Figma's splay)
 *   curve       how the bend builds across the band: 1 = evenly, higher = gentle inside and piled up at the ring
 *   frost       none: nothing is blurred
 *
 * ONE shared filter for every minion. It is sized in fractions of the element it is applied to, so it fits a card of
 * any size. Static in play: the copy never changes, so the browser draws it once per card and reuses it. The values
 * are live only for the DEV tuner (GlassEdgeTuner.tsx), which calls `setGlassEdge`.
 */
export interface GlassEdge {
  /** How far the picture is pulled at the ring, as a share of the art window. */
  refraction: number;
  /** How much further blue bends than green, and green than red (0 = no colour fringe). */
  dispersion: number;
  /** How far in from the ring the bend reaches, as a share of the radius. */
  reach: number;
  /** >1 keeps the inner part of the band gentle and piles the bend up at the ring. */
  curve: number;
}

/**
 * OFF for now (owner 2026-12-09: "for now i want to keep the glass effects off"). While false no minion draws the bent
 * copy of its art and the tuner hides the Edge sliders; the highlights and shadow are unaffected. Flip to bring it back.
 */
export const GLASS_EDGE_ON = false;

export const GLASS_EDGE_DEFAULTS: GlassEdge ={ refraction: 0, dispersion: 0, reach: 0.03, curve: 0.4 };

const ID = 'glass-edge';
const STORE = 'ascent.glassEdge.v2'; // v2: the owner's values became the defaults (2026-12-09); old saved values would stack on them
// the ring opening inside the art window (see `.artwarp` in styles.css; from minionFrame.measured.json)
const OPEN_RX = 0.4784, OPEN_RY = 0.4833;
const MAP_W = 256, MAP_H = 332; // the art window's own shape (1 : 1.295)

function stored(): Partial<GlassEdge> {
  if (!import.meta.env.DEV || typeof localStorage === 'undefined') return {};
  try { return JSON.parse(localStorage.getItem(STORE) ?? '{}') as Partial<GlassEdge>; } catch { return {}; }
}

let current: GlassEdge = { ...GLASS_EDGE_DEFAULTS, ...stored() };
export const glassEdge = (): GlassEdge => current;

/**
 * The refraction map as a data URL: red = how far to pull the picture sideways, green = vertically, mid grey = leave
 * it alone. The pull points at the middle of the oval and grows from nothing at the inner edge of the band to full
 * strength at the ring. '' where there is no canvas (tests).
 */
function mapUrl(reach: number, curve: number): string {
  try {
    const cv = document.createElement('canvas');
    cv.width = MAP_W; cv.height = MAP_H;
    const ctx = cv.getContext('2d');
    if (!ctx) return '';
    const img = ctx.createImageData(MAP_W, MAP_H);
    const rx = OPEN_RX * MAP_W, ry = OPEN_RY * MAP_H;
    for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
      const dx = x + 0.5 - MAP_W / 2, dy = y + 0.5 - MAP_H / 2;
      const r = Math.hypot(dx / rx, dy / ry);
      const t = Math.max(0, Math.min(1, (r - (1 - reach)) / reach)) ** curve;
      let nx = dx / (rx * rx), ny = dy / (ry * ry);
      const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
      const i = (y * MAP_W + x) * 4;
      img.data[i] = Math.round(127.5 - 127.5 * nx * t); // sample from further in: the offset points at the centre
      img.data[i + 1] = Math.round(127.5 - 127.5 * ny * t);
      img.data[i + 2] = 128;
      img.data[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    return cv.toDataURL('image/png');
  } catch { return ''; }
}

/** The filter's SVG markup for a set of values and a map image. Pure, so it can be tested directly. */
export function glassEdgeMarkup(g: GlassEdge, map: string): string {
  const { refraction: s, dispersion: d } = g;
  const pass = (scale: number, keep: string, name: string): string =>
    `<feDisplacementMap in="SourceGraphic" in2="map" scale="${scale.toFixed(4)}" xChannelSelector="R" yChannelSelector="G"/>`
    + `<feColorMatrix type="matrix" values="${keep}" result="${name}"/>`;
  return `<filter id="${ID}" x="0" y="0" width="1" height="1" primitiveUnits="objectBoundingBox" color-interpolation-filters="sRGB">`
    + `<feImage href="${map}" x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="map"/>`
    + pass(s * (1 - d), '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', 'r')
    + pass(s, '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', 'g')
    + pass(s * (1 + d), '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0', 'b')
    + `<feComposite in="r" in2="g" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="rg"/>`
    + `<feComposite in="rg" in2="b" operator="arithmetic" k1="0" k2="1" k3="1" k4="0"/>`
    + `</filter>`;
}

let svg: SVGSVGElement | null = null;
let drawn: { reach: number; curve: number; url: string } | null = null;

function paint(): void {
  if (typeof document === 'undefined') return;
  if (svg === null || !svg.isConnected) {
    // a hot reload of this module leaves the previous copy's filter in the page; with two filters sharing the id the
    // cards keep reading the OLD one and the tuner appears dead, so clear any earlier copy first
    document.querySelectorAll('#' + ID).forEach((el) => el.closest('svg')?.remove());
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.setAttribute('aria-hidden', 'true');
    // pinned to the corner so a 0x0 svg at the end of the stage can never lengthen the page (see cardNameFilter.ts)
    svg.style.position = 'fixed';
    svg.style.top = '0';
    svg.style.left = '0';
    svg.style.overflow = 'hidden';
    svg.style.pointerEvents = 'none';
    stageHost().appendChild(svg);
  }
  if (!drawn || drawn.reach !== current.reach || drawn.curve !== current.curve) {
    drawn = { reach: current.reach, curve: current.curve, url: mapUrl(current.reach, current.curve) };
  }
  svg.innerHTML = `<defs>${glassEdgeMarkup(current, drawn.url)}</defs>`;
  // the band's inner edge, read by the `.artwarp` mask in styles.css
  stageHost().style.setProperty('--glass-reach', String(current.reach));
}

/** The `filter` value for the glass-edge copy of a minion's art, building the shared filter on first use. */
export function glassEdgeFilter(): string {
  if (svg === null || !svg.isConnected) paint();
  return `url(#${ID})`;
}

/** DEV tuner: change the values live (every minion on screen updates) and remember them in this browser. */
export function setGlassEdge(next: Partial<GlassEdge>): void {
  current = { ...current, ...next };
  if (typeof localStorage !== 'undefined') { try { localStorage.setItem(STORE, JSON.stringify(current)); } catch { /* private mode */ } }
  paint();
}

/* ---- LIGHT AND SHADOW (DEV tuner only) ---------------------------------------------------------------------------
 * The highlights and the shadow are a baked image (`.cinner`, /frames/minion/shadow-<metal>.webp, built by
 * `npm run frames:build` from minionFrames.json `minionGlass`). For the tuner they are repainted in the browser with
 * the SAME painter the build uses (minionFrame/glassPaint.js), on the silver ring's opening
 * (/frames/minion/opening.png), and handed to `.cinner` as `--glass-paint`. At the default look nothing is repainted
 * and the baked image shows. Both metals wear the one repaint while tuning (their openings differ by a few pixels).
 */
const RECIPE = (frames as unknown as { minionGlass: GlassRecipe }).minionGlass;
export const GLASS_LOOK_DEFAULTS: GlassLook = {
  angle: Math.round(Math.atan2(RECIPE.light[0], -RECIPE.light[1]) * 180 / Math.PI),
  intensity: 1,
  darkness: 1,
  reach: RECIPE.vignette.to,
};
const LOOK_STORE = 'ascent.glassLook.v2';

function storedLook(): Partial<GlassLook> {
  if (!import.meta.env.DEV || typeof localStorage === 'undefined') return {};
  try { return JSON.parse(localStorage.getItem(LOOK_STORE) ?? '{}') as Partial<GlassLook>; } catch { return {}; }
}

let look: GlassLook = { ...GLASS_LOOK_DEFAULTS, ...storedLook() };
export const glassLook = (): GlassLook => look;
const isDefaultLook = (): boolean => (Object.keys(GLASS_LOOK_DEFAULTS) as (keyof GlassLook)[]).every((k) => look[k] === GLASS_LOOK_DEFAULTS[k]);

interface Ring { o: GlassOpening; w: number; h: number; k: number }
let ring: Promise<Ring> | null = null;

/** The silver ring's opening, read once from the mask the frame build writes (255 = open, 128 = metal). */
function loadRing(): Promise<Ring> {
  ring ??= new Promise<Ring>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth, h = img.naturalHeight;
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      if (!ctx) { reject(new Error('no canvas')); return; }
      ctx.drawImage(img, 0, 0);
      const px = ctx.getImageData(0, 0, w, h).data;
      const open = new Uint8Array(w * h);
      let x0 = w, x1 = 0, y0 = h, y1 = 0, fx0 = w, fx1 = -1;
      for (let p = 0; p < w * h; p++) {
        const v = px[p * 4]!;
        if (v < 64) continue;
        const x = p % w, y = (p - x) / w;
        if (v > 191) { open[p] = 1; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        else { if (x < fx0) fx0 = x; if (x > fx1) fx1 = x; }
      }
      resolve({ o: { open, dist: distOf(open, w, h), x0, x1, y0, y1 }, w, h, k: RECIPE.ringWidth / (fx1 - fx0 + 1) });
    };
    img.onerror = () => reject(new Error('opening.png failed to load'));
    img.src = import.meta.env.BASE_URL + 'frames/minion/opening.png'; // BASE_URL-relative: a root path 404s on a CDN sub-path
  });
  return ring;
}

let painting = false, stale = false, lastUrl = '';

/** Repaint `.cinner` for the current look (or hand it back to the baked image at the defaults). One at a time. */
async function repaintLook(): Promise<void> {
  if (typeof document === 'undefined') return;
  if (painting) { stale = true; return; }
  painting = true;
  try {
    do {
      stale = false;
      if (isDefaultLook()) { stageHost().style.removeProperty('--glass-paint'); continue; }
      const r = await loadRing();
      const out = paintGlass(r.o, r.w, r.h, r.k, applyGlassLook(RECIPE, look));
      const cv = document.createElement('canvas');
      cv.width = r.w; cv.height = r.h;
      const img = new ImageData(r.w, r.h);
      img.data.set(out.data);
      cv.getContext('2d')?.putImageData(img, 0, 0);
      const blob = await new Promise<Blob | null>((res) => cv.toBlob(res, 'image/png'));
      if (!blob) continue;
      const url = URL.createObjectURL(blob);
      stageHost().style.setProperty('--glass-paint', absoluteCssUrl(url)); // R-ASSET-CSSVAR-01
      if (lastUrl) { const old = lastUrl; setTimeout(() => URL.revokeObjectURL(old), 1000); }
      lastUrl = url;
    } while (stale);
  } catch { /* the tuner is a dev tool: a failed repaint leaves the last image up */ } finally { painting = false; }
}

/** DEV tuner: change the light and shadow live and remember them in this browser. */
export function setGlassLook(next: Partial<GlassLook>): void {
  look = { ...look, ...next };
  if (typeof localStorage !== 'undefined') { try { localStorage.setItem(LOOK_STORE, JSON.stringify(look)); } catch { /* private mode */ } }
  void repaintLook();
}

// a look left in the tuner comes back on reload (DEV only: `storedLook` is empty in a shipped build)
if (import.meta.env.DEV && typeof document !== 'undefined' && !isDefaultLook()) void repaintLook();
