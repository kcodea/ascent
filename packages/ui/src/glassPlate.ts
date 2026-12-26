import { lensFilter } from './glassLens';
import { publicArt } from './phoneArt';

/**
 * GLASS PLATE REFRACTION (owner 2026-12-09: "what would be the cost of putting that glass refraction effect on the
 * simple glass card back and acually had it render in real time?"; 2026-12-11: "turn on the simple glass refraction
 * for players"). The first user of the glass lens (glassLens.ts).
 *
 * The Simple Glass card plate's interior is a live blur of whatever is behind the card (`.plate-frosted` in
 * styles.css, a `backdrop-filter`). This adds one step in front of that blur: near the plate's edge the picture
 * behind the card is bent toward the middle, as thick glass would bend it. Because it bends the LIVE board, it
 * updates as the card moves. The rim is traced from the plate interior's own outline.
 *
 *   refraction  how hard the picture bends at the edge
 *   reach       how far in from the edge the bend starts, as a share of the plate's half-width
 *   curve       how the bend builds: 1 = evenly, higher = gentle inside and piled up at the edge
 *   dispersion  red, green and blue bent by different amounts (colour fringes). Triples the work; 0 = one pass.
 *   blur        the frost over the top, in px. 0 = clear glass (shipped, owner 2026-12-15: at 7 the bend could not be
 *               seen). The plain plate, where the browser cannot bend, keeps its own 7.
 *
 * ON for players, with the values in `GLASS_PLATE_DEFAULTS`. It starts the first time a Simple Glass card is drawn
 * (`startGlassPlate`, called by Card.tsx), so a player who never sees that plate pays nothing. The plate keeps its
 * plain frost where the browser cannot bend (see `lensSupported`: Chromium only) and on the touch layout
 * (`html[data-touch-ui]`, phones and tablets), where the cost on a weak GPU is unmeasured. The Glass Edge tuner can
 * change the values or switch it off in DEV, remembered in that browser only. Cost: see glassLens.ts.
 */
export interface GlassPlate { on: boolean; refraction: number; reach: number; curve: number; dispersion: number; blur: number }

export const GLASS_PLATE_DEFAULTS: GlassPlate = { on: true, refraction: 0.245, reach: 0.67, curve: 2.5, dispersion: 0, blur: 0 };

const ID = 'glass-plate';
const STYLE_ID = 'glass-plate-style';
const STORE = 'ascent.glassPlate.v1';
const ASPECT = 812 / 1401; // the frosted interior's own shape
const DEV = import.meta.env.DEV;

function stored(): Partial<GlassPlate> {
  if (!DEV || typeof localStorage === 'undefined') return {};
  try { return JSON.parse(localStorage.getItem(STORE) ?? '{}') as Partial<GlassPlate>; } catch { return {}; }
}

let current: GlassPlate = { ...GLASS_PLATE_DEFAULTS, ...stored() };
let started = false;
export const glassPlate = (): GlassPlate => current;

/** The stylesheet rule that puts a filter on every Simple Glass interior. Pure, exported for its test. */
export function glassPlateRule(filter: string, blur: number): string {
  const f = blur > 0 ? `${filter} blur(${blur}px)` : filter;
  return `html:not([data-touch-ui]) .card.plated .cardplate.plate-interior.plate-frosted { -webkit-backdrop-filter: ${f}; backdrop-filter: ${f}; }`;
}

function paint(): void {
  if (typeof document === 'undefined') return;
  let style = document.getElementById(STYLE_ID);
  if (!current.on) { style?.remove(); return; }
  const filter = lensFilter({
    profile: 'edge', id: ID, aspect: ASPECT, mask: publicArt(`frames/plates/interiors/frosted.webp`),
    refraction: current.refraction, reach: current.reach, curve: current.curve, dispersion: current.dispersion,
  }, paint); // the outline loads once; `paint` runs again when it has
  if (!filter) { style?.remove(); return; } // not ready yet, or this browser cannot bend: the plain frost shows
  if (!style) { style = document.createElement('style'); style.id = STYLE_ID; document.head.appendChild(style); }
  style.textContent = glassPlateRule(filter, current.blur);
}

/**
 * Called when a Simple Glass card is drawn. The first call builds the filter (off the render, in a microtask);
 * every later call is one boolean check.
 */
export function startGlassPlate(): void {
  if (started) return;
  started = true;
  queueMicrotask(paint);
}

/** DEV tuner: change the values live (every Simple Glass card on screen updates) and remember them in this browser. */
export function setGlassPlate(next: Partial<GlassPlate>): void {
  current = { ...current, ...next };
  if (DEV && typeof localStorage !== 'undefined') { try { localStorage.setItem(STORE, JSON.stringify(current)); } catch { /* private mode */ } }
  started = true;
  paint();
}
