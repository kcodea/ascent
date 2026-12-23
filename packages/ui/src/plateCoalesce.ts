/**
 * ARCANE PLATE COALESCE: what plays when a card is GENERATED (it arrives in the hand, the Shop or on the board from
 * nowhere). Dust curls inward and lands on the card's own outline, the outline tightens and lights, and the card fades up
 * inside it. The mirror of `plateDissolve` (a card is played).
 *
 * THE LIGHTER BUILD (owner 2026-12-22: "build the today's lighter animation but make it at the quicker pace",
 * R-FX-COALESCE-01). The same look as the 2026-07-22 effect in 282 ms instead of 512, with far less in it:
 *   - every glow is a picture made ONCE per outline and colour (`warm`, on idle), then only moved, scaled and faded by
 *     Web Animations: no live blur, no live mask, no style write per frame;
 *   - 180 specks a card, one blit each (it was 390, two each), spread evenly round the outline so fewer leave no gaps,
 *     and a second picture of specks already landed keeps the outline as sparkly;
 *   - cards that arrive together start together on the NEXT frame, share ONE canvas, and are all measured before anything
 *     is added, so the frame that mounts them does no more than it must.
 *
 * NOT for a card you BUY (it slides over, `buySlide`), a GILD (its own effect; `golden` is not the test, a gilded Discover
 * is a generation) or a bounce back to hand. The callers decide that.
 *
 * THE OUTLINE is the card's real one: the plate's wireframe in the hand (and the foe's face-down hand), and in the Shop and
 * on the board the frame the card wears: the oval, the Taunt shield, the spell arch, the Whisper arch. A frame's lines are
 * drawn from its own picture (`frameLines`), so a new frame shape needs one row in `SHAPES`.
 *
 * THE CARD ALWAYS ENDS VISIBLE (`end` runs once, from the frame clock or, if frames stop, a timer). It is hidden only
 * from the call to the fade, never longer. Reduced motion, a hidden tab or a browser without Web Animations: no effect,
 * the card is simply there.
 */
import { WIRE_SRC, REF_W, sprite, rgba } from './plateFx';
import { CardFollow } from './cardFollow';
import { publicArt } from './phoneArt';
import { rectToStage, stageHost, stageViewport, toStage } from './stage';

export interface PlateCoalesceConfig {
  /** The whole effect's speed: every time below is multiplied by it. */
  pace: number;
  /** How long the dust takes to rush in and land on the outline, ms (before `pace`, as every time here). */
  gatherMs: number;
  /** The outline's fade in, ms: it builds as the dust arrives. */
  wireIn: number;
  /** How long the finished outline holds before the card, ms. */
  holdMs: number;
  /** Crossfade from the outline to the real card, ms. */
  cardIn: number;
  /** How far out the specks start, as a fraction of the card's width, and the randomness in it. */
  dist: number; distVar: number;
  /** Sideways curl on the way in. */
  swirl: number;
  /** Approach easing. Below 1 they drift, then accelerate home. */
  ease: number;
  /** Spread in arrival times. */
  stag: number;
  /** How long a speck stays after landing, as a fraction of the gather. */
  linger: number;
  /** Specks a card. */
  count: number;
  size: number;
  /** How much bigger the outline starts before it tightens. */
  puff: number;
  /** The outline's glow radius. */
  g1: number;
  cDeep: string; cMid: string; cCore: string;
  /** 0 = flat mid colour, 1 = the full ramp across the card. */
  grad: number;
}

/** The look is the owner's of 2026-07-22; the lighter build and the pace are the owner's of 2026-12-22. */
export const PC_DEFAULTS: PlateCoalesceConfig = {
  pace: 0.55,
  gatherMs: 328, wireIn: 72, holdMs: 36, cardIn: 148,
  dist: 0.82, distVar: 0.88, swirl: 1.24, ease: 0.4, stag: 0.14, linger: 0.18,
  count: 180, size: 3.1, puff: 1.28, g1: 94,
  cDeep: '#75d6ff', cMid: '#b3e2ff', cCore: '#c7e9ff', grad: 0.64,
};
export const PC_RANGES: Record<string, [number, number, number]> = {
  pace: [0.3, 2, 0.05], gatherMs: [40, 1200, 10], wireIn: [5, 600, 5], holdMs: [0, 800, 5], cardIn: [20, 900, 5],
  dist: [0.1, 3, 0.02], distVar: [0, 1, 0.02], swirl: [0, 2, 0.02], ease: [0.4, 4, 0.05], stag: [0, 0.9, 0.02],
  linger: [0, 1.5, 0.02], count: [0, 600, 10], size: [0.5, 8, 0.1], puff: [1, 1.4, 0.005], g1: [0, 120, 1], grad: [0, 1, 0.02],
};
export const PC_COLOR_KEYS = ['cDeep', 'cMid', 'cCore'] as const;

/** Gold for a Gilded card and for the Triple Reward token (`data-triple-reward`), owner 2026-07-24. Never tuned. */
const GOLD = { cDeep: '#a9700f', cMid: '#f1cb5e', cCore: '#fff6d5' } as const;

/** The dust draws at most this often, whatever the display rate (owner 2026-10-27, R-PERF-COALESCE-DUST-01). */
export const DUST_FPS = 120;
/** The most specks alive at once, all cards together: five cards' worth. Past it the cards of a batch share what is left, so
 *  a big batch still gathers dust on every card (R-PERF-COALESCE-DUST-01). */
export const MAX_SPECKS = 900;

const KEY = 'ascent.platecoalesce.light'; // a new key: values saved for the old build mean something else here
let cfg: PlateCoalesceConfig = (() => {
  // DEV-ONLY override, per the #615 prod-leak fix.
  if (!import.meta.env.DEV) return { ...PC_DEFAULTS };
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { ...PC_DEFAULTS, ...(saved && typeof saved === 'object' ? (saved as Partial<PlateCoalesceConfig>) : {}) };
  } catch {
    return { ...PC_DEFAULTS };
  }
})();
export const getPlateCoalesceConfig = (): PlateCoalesceConfig => cfg;
export function setPlateCoalesceValue(key: keyof PlateCoalesceConfig, value: number | string): void {
  cfg = { ...cfg, [key]: value };
  try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { /* ignore */ }
  rewarm();
}
export function resetPlateCoalesceConfig(): void {
  cfg = { ...PC_DEFAULTS };
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  rewarm();
}
/** From the call to the card fully there, ms. Anything that waits for an arrival waits for this. */
export const plateCoalesceMs = (c = cfg): number => (c.gatherMs + c.holdMs + c.cardIn) * c.pace;
/** When the last speck is gone, ms. */
const dustMs = (c: PlateCoalesceConfig): number => (c.gatherMs + c.gatherMs * (1 - c.stag) * c.linger + 8) * c.pace;

// ───────────────────────────────────────────── the pictures, made once ─────────────────────────────────────────────
type Shape = 'plate' | 'ring' | 'classic' | 'taunt' | 'spell' | 'whisper';
type Pal = 'blue' | 'gold';
/** Each outline's source picture, and what its own frame image is called on a card. */
const SHAPES: Record<Shape, { src: string; is?: RegExp; oval?: true }> = {
  plate: { src: WIRE_SRC },
  ring: { src: publicArt('frames/minion/outline.webp'), is: /frames\/minion\//, oval: true },
  spell: { src: publicArt('frames/spell/silver.webp'), is: /frames\/spell\// },
  taunt: { src: publicArt('frames/taunt/outline.webp'), is: /frames\/taunt\// },
  whisper: { src: publicArt('frames/whisper-spell-frame.webp'), is: /whisper-spell-frame/ },
  classic: { src: publicArt('frames/minion-classic/outline.webp'), is: /frames\/minion-classic\//, oval: true },
};
/** The room round the card in a picture, as a share of its width. */
const PAD = 0.5;
interface Outline {
  /** The outline drawn white on transparent, `REF_W` wide with `PAD` round it. */
  mask: HTMLCanvasElement; h: number;
  /** Points on its lines, in order round it, as shares of its box. */
  pts: [number, number][];
  /** Where the outline sits inside its source picture, as shares of it (a frame's picture has empty edges). */
  at: { x: number; y: number; w: number; h: number };
}
const outlines = new Map<Shape, Outline>();
/** The lit outline and the landed specks, ready to show, per shape and colour. */
const pictures = new Map<string, { wire: string; landed: string }>();
const specks: Partial<Record<Pal, HTMLCanvasElement>> = {};
const held: HTMLImageElement[] = []; // keeps each picture loaded

const canvas = (w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return [c, c.getContext('2d')];
};
const pad = REF_W * PAD;
/** Even noise for a picture's speckle, the same every time it is made. */
const grain = (i: number, s: number): number => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };

/** The lines a frame's outline is drawn with: how far inside its edge, how thick, how bright (at `REF_W` wide). They match
 *  the plate's wireframe, so every card forms the same way. */
const FRAME_LINES: readonly (readonly [number, number, number])[] = [[2, 3, 1], [9, 2, 0.35], [15, 2.4, 0.5], [20, 2.4, 0.55], [25, 1.6, 0.3]];

/** A frame's lines from its own picture: fill its window, measure every pixel's distance in from the edge, draw the lines at
 *  their depths. `d` is the picture's pixels, `W` by `H`. Pure. */
export function frameLines(d: Uint8ClampedArray, W: number, H: number): Uint8ClampedArray {
  const n = W * H, out = new Uint8Array(n), stack: number[] = [];
  const push = (i: number): void => { if (!out[i] && d[i * 4 + 3]! < 128) { out[i] = 1; stack.push(i); } };
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  while (stack.length) {
    const i = stack.pop()!, x = i % W;
    if (x > 0) push(i - 1);
    if (x < W - 1) push(i + 1);
    if (i >= W) push(i - W);
    if (i < n - W) push(i + W);
  }
  const far = 1e6, D = new Float32Array(n), S = Math.SQRT2;
  for (let i = 0; i < n; i++) D[i] = out[i] ? 0 : far;
  const near = (i: number, j: number, c: number): void => { if (D[j]! + c < D[i]!) D[i] = D[j]! + c; };
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; near(i, i - 1, 1); near(i, i - W, 1); near(i, i - W - 1, S); near(i, i - W + 1, S); }
  for (let y = H - 2; y > 0; y--) for (let x = W - 2; x > 0; x--) { const i = y * W + x; near(i, i + 1, 1); near(i, i + W, 1); near(i, i + W + 1, S); near(i, i + W - 1, S); }
  const px = new Uint8ClampedArray(n * 4);
  for (let i = 0; i < n; i++) {
    if (out[i]) continue;
    let a = 0;
    for (const [inset, wide, alpha] of FRAME_LINES) a = Math.max(a, alpha * Math.min(1, Math.max(0, wide / 2 + 0.5 - Math.abs(D[i]! - inset))));
    px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = 255; px[i * 4 + 3] = a * 255;
  }
  return px;
}

function outlineOf(shape: Shape, img: HTMLImageElement): Outline | null {
  let at = { x: 0, y: 0, w: 1, h: 1 };
  if (shape !== 'plate') {
    // Find the frame inside its picture, on a small copy.
    const w = 200, h = Math.round((w * img.naturalHeight) / img.naturalWidth), [, g] = canvas(w, h);
    if (!g) return null;
    g.drawImage(img, 0, 0, w, h);
    const d = g.getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3]! > 128) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
    if (x1 <= x0) return null;
    if (SHAPES[shape].oval) {
      // The gems stick out of its sides: its true width, from its width a quarter of the way down.
      const y = Math.round(y0 + (y1 - y0) / 4), row = Array.from({ length: w }, (_, x) => x).filter((x) => d[(y * w + x) * 4 + 3]! > 128);
      const mid = (x0 + x1) / 2, half = (row[row.length - 1]! + 1 - row[0]!) / 2 / Math.sqrt(0.75);
      x0 = mid - half; x1 = mid + half;
    }
    at = { x: x0 / w, y: y0 / h, w: (x1 - x0) / w, h: (y1 - y0) / h };
  }
  const h = Math.round((REF_W * at.h * img.naturalHeight) / (at.w * img.naturalWidth));
  const W = REF_W + 2 * pad, H = h + 2 * pad, [mask, g] = canvas(W, H);
  if (!g) return null;
  const nw = img.naturalWidth, nh = img.naturalHeight;
  if (SHAPES[shape].oval) { g.ellipse(W / 2, H / 2, REF_W / 2, h / 2, 0, 0, Math.PI * 2); g.fill(); }
  else g.drawImage(img, at.x * nw, at.y * nh, at.w * nw, at.h * nh, pad, pad, REF_W, h);
  if (shape !== 'plate') {
    const d = g.getImageData(0, 0, W, H);
    d.data.set(frameLines(d.data, W, H));
    g.putImageData(d, 0, 0);
  }
  const d = g.getImageData(pad, pad, REF_W, h).data, pts: [number, number][] = [];
  for (let y = 0; y < h; y += 2) for (let x = 0; x < REF_W; x += 2) if (d[(y * REF_W + x) * 4 + 3]! > 60) pts.push([x / REF_W, y / h]);
  const turn = (p: [number, number]): number => Math.atan2((p[1] - 0.5) * h, (p[0] - 0.5) * REF_W);
  pts.sort((a, b) => turn(a) - turn(b));
  return pts.length ? { mask, h, pts, at } : null;
}

const colours = (pal: Pal): { cDeep: string; cMid: string; cCore: string } => (pal === 'gold' ? GOLD : cfg);
/** One speck: its core and its halo together, so a speck is one blit. */
function speckOf(pal: Pal): HTMLCanvasElement {
  const [s, g] = canvas(64, 64), p = colours(pal), core = 32 / 1.7;
  if (g) {
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.5; g.drawImage(sprite(p.cMid, 32), 0, 0, 64, 64);
    g.globalAlpha = 0.9; g.drawImage(sprite(p.cCore, 32), 32 - core, 32 - core, core * 2, core * 2);
  }
  return s;
}
const toUrl = (c: HTMLCanvasElement): Promise<string> => new Promise((ok) => {
  c.toBlob((b) => ok(b ? URL.createObjectURL(b) : ''), 'image/webp', 0.95);
});
async function paint(o: Outline, pal: Pal): Promise<{ wire: string; landed: string } | null> {
  const p = colours(pal), W = o.mask.width, H = o.mask.height, side = 50 - 31 * cfg.grad;
  const [tint, t] = canvas(W, H), [wire, w] = canvas(W, H), [landed, l] = canvas(W, H);
  if (!t || !w || !l) return null;
  const ramp = t.createLinearGradient(pad, 0, pad + REF_W, 0);
  for (const [at, c] of [[0, p.cDeep], [side / 100, p.cMid], [0.5, p.cCore], [1 - side / 100, p.cMid], [1, p.cDeep]] as const) ramp.addColorStop(at, c);
  t.drawImage(o.mask, 0, 0);
  t.globalCompositeOperation = 'source-in';
  t.fillStyle = ramp; t.fillRect(0, 0, W, H);
  // The glow is baked in. (`shadowBlur` is twice the blur's spread; canvas `filter` does not exist in Safari.)
  w.shadowColor = rgba(p.cMid, 0.85); w.shadowBlur = cfg.g1 * 2;
  w.drawImage(tint, 0, 0);
  const speck = specks[pal]!;
  l.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 260; i++) {
    const [u, v] = o.pts[(grain(i, 3) * o.pts.length) | 0]!, r = cfg.size * 1.7 * (1 + (grain(i, 4) - 0.5) * 1.3) * 0.82;
    l.globalAlpha = 0.55 + 0.45 * grain(i, 5);
    l.drawImage(speck, pad + u * REF_W - r, pad + v * o.h - r, r * 2, r * 2);
  }
  const [a, b] = await Promise.all([toUrl(wire), toUrl(landed)]);
  if (!a || !b) return null;
  for (const url of [a, b]) { const i = new Image(); i.src = url; held.push(i); await i.decode().catch(() => undefined); }
  return { wire: a, landed: b };
}

const idle = (cb: () => void): void => {
  const ric = (window as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
  if (ric) ric(cb, { timeout: 1500 });
  else window.setTimeout(cb, 60);
};
const loaded = (src: string): Promise<HTMLImageElement | null> => new Promise((ok) => {
  const i = new Image();
  i.onload = () => ok(i); i.onerror = () => ok(null);
  i.src = src;
});
let warming = 0;
/** Make every picture ahead of time, one per idle moment: the first card of a run must not pay for it. The hand's first. */
async function warm(): Promise<void> {
  const mine = ++warming;
  const jobs: [Shape, Pal][] = [['plate', 'blue'], ['plate', 'gold'], ['ring', 'blue'], ['spell', 'blue'], ['taunt', 'blue'], ['ring', 'gold'], ['taunt', 'gold'],
    ['whisper', 'blue'], ['classic', 'blue'], ['classic', 'gold'], ['spell', 'gold'], ['whisper', 'gold']];
  for (const [shape, pal] of jobs) {
    await new Promise<void>((ok) => idle(ok));
    if (mine !== warming) return;
    try {
      if (!outlines.has(shape)) {
        const img = await loaded(SHAPES[shape].src), o = img && outlineOf(shape, img);
        if (!o) continue;
        outlines.set(shape, o);
        await new Promise<void>((ok) => idle(ok));
      }
      specks[pal] ??= speckOf(pal);
      const made = await paint(outlines.get(shape)!, pal);
      if (made && mine === warming) pictures.set(`${shape}-${pal}`, made);
    } catch { /* this outline stays without its picture: its cards simply appear */ }
  }
}
let again = 0;
/** DEV: a slider moved. Make the pictures again once it rests. */
function rewarm(): void {
  window.clearTimeout(again);
  again = window.setTimeout(() => { delete specks.blue; delete specks.gold; void warm(); }, 250);
}
// On load, not on first use: made on first use, the first effect of a run would play with nothing in it (#635).
if (typeof window !== 'undefined' && typeof document !== 'undefined' && import.meta.env.MODE !== 'test') void warm();

// ───────────────────────────────────────────── playing it ─────────────────────────────────────────────
interface Speck { tx: number; ty: number; sx: number; sy: number; nx: number; ny: number; curl: number; born: number; r: number }
/** One card forming. Lengths are stage px; `x`, `y` is the middle of its outline. */
interface Forming {
  el: HTMLElement; anims: Animation[]; ended: boolean;
  wrap: HTMLDivElement | null; follow: CardFollow | null;
  x: number; y: number; fx: number; fy: number; dx: number; dy: number;
  specks: Speck[]; speck: HTMLCanvasElement | null;
}
interface Measured { f: Forming; box: { w: number; h: number; tilt: number; o: Outline; pal: Pal; shape: Shape } }
const waiting = new Map<HTMLElement, number>();
const live = new Map<HTMLElement, Forming>();
let queued = 0;
let speckCount = 0;
/** How many specks are flying right now (tests). */
export const plateCoalesceSpecksLive = (): number => speckCount;

const reduced = (): boolean => {
  try { return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};
/** `!important` outranks a running CSS animation: a new card carries `.popin`, whose keyframes set opacity. */
const hide = (el: HTMLElement): void => { el.style.setProperty('opacity', '0', 'important'); };
const show = (el: HTMLElement): void => { el.style.removeProperty('opacity'); };

/**
 * Form `target`: it is hidden now, the effect starts on the next frame with every other card asked for in this one, and it
 * is there `plateCoalesceMs()` later. `z`: the overlay's level (114; the Versus room, over the title, passes its own).
 */
export function playPlateCoalesce(target: HTMLElement, z = 114): void {
  if (typeof document === 'undefined') return;
  finish(live.get(target)); // asked for again: the new one takes over
  if (document.hidden || reduced() || typeof target.animate !== 'function') { show(target); return; }
  hide(target);
  waiting.set(target, z);
  if (queued) return;
  queued = requestAnimationFrame(start);
  // If frames stop here (the tab is hidden), the card must not wait for them.
  window.setTimeout(() => { if (queued) { cancelAnimationFrame(queued); start(); } }, 250);
}

function start(): void {
  queued = 0;
  const asked = [...waiting];
  waiting.clear();
  // The pop a new card carries plays out behind the hide: end it, so the card is measured where it rests.
  for (const [el] of asked) for (const a of el.getAnimations?.() ?? []) if (/pop/.test((a as CSSAnimation).animationName ?? '')) a.finish();
  // MEASURE every card, then add. Reading after adding would lay the page out once a card.
  const byLevel = new Map<number, Measured[]>();
  for (const [el, z] of asked) {
    const m = document.hidden ? null : measure(el);
    if (!m) { show(el); continue; }
    const list = byLevel.get(z) ?? [];
    byLevel.set(z, list);
    list.push(m);
  }
  for (const [z, cards] of byLevel) launch(cards, z);
}

/** The card's outline, where it is and how it leans. Null when there is nothing to draw it on or with. */
function measure(el: HTMLElement): Measured | null {
  if (!el.isConnected) return null;
  const plate = el.querySelector<HTMLElement>('.cardplate:not(.plate-interior)') ?? el.querySelector<HTMLElement>('.cardplate');
  const frame = plate ? null : el.querySelector<HTMLImageElement>('.tframe-img:not(.cshadow), .cframe-img:not(.cshadow)');
  const src = frame?.getAttribute('src') ?? '';
  // With neither, the card IS a plate (the foe's face-down hand).
  const shape = frame ? (Object.keys(SHAPES) as Shape[]).find((s) => SHAPES[s].is?.test(src)) ?? 'ring' : 'plate';
  const pal: Pal = el.classList.contains('golden') || el.hasAttribute('data-triple-reward') ? 'gold' : 'blue';
  const o = outlines.get(shape);
  if (!o || !pictures.has(`${shape}-${pal}`)) return null; // still being made, just after the page loads
  const on = plate ?? frame ?? el, r = on.getBoundingClientRect();
  if (r.width <= 0) return null;
  const follow = CardFollow.of(el), tilt = follow?.now.tilt ?? 0, s = rectToStage(r);
  // Its own size, out of the box round its tilt (a card never leans near 45 degrees).
  const C = Math.cos(tilt), S = Math.sin(tilt), lean = Math.abs(S), k = C * C - S * S;
  const w = (s.width * C - s.height * lean) / k, h = (s.height * C - s.width * lean) / k;
  const ax = (o.at.x + o.at.w / 2 - 0.5) * w, ay = (o.at.y + o.at.h / 2 - 0.5) * h;
  return {
    f: {
      el, anims: [], ended: false, wrap: null, follow,
      x: s.left + s.width / 2 + ax * C - ay * S, y: s.top + s.height / 2 + ax * S + ay * C,
      fx: follow?.now.x ?? 0, fy: follow?.now.y ?? 0, dx: 0, dy: 0, specks: [], speck: specks[pal] ?? null,
    },
    box: { w: o.at.w * w, h: o.at.h * h, tilt, o, pal, shape },
  };
}

/** Web Animations take one offset per keyframe: `at` is in the look's own ms, before the pace. */
function run(el: Element, frames: [number, Keyframe][], pace: number): Animation {
  const from = frames[0]![0], span = Math.max(1, frames[frames.length - 1]![0] - from);
  return el.animate(frames.map(([at, k]) => ({ ...k, offset: (at - from) / span })), { duration: span * pace, delay: from * pace, fill: 'both' });
}

function launch(cards: Measured[], z: number): void {
  const c = cfg, pace = c.pace, host = stageHost(), wireAt = c.gatherMs - c.wireIn, cardAt = c.gatherMs + c.holdMs, over = cardAt + c.cardIn;
  const each = Math.min(c.count, Math.max(0, Math.floor((MAX_SPECKS - speckCount) / cards.length)));
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const { f, box } of cards) {
    const { w, h, tilt, o, pal, shape } = box, p = w * PAD, k = w / REF_W, pic = pictures.get(`${shape}-${pal}`)!;
    const wrap = document.createElement('div');
    wrap.className = 'platecoalesce';
    wrap.style.cssText = `position:fixed;left:${f.x - w / 2 - p}px;top:${f.y - h / 2 - p}px;width:${w + 2 * p}px;height:${h + 2 * p}px;pointer-events:none;z-index:${z};transform:translate(0px,0px) rotate(${tilt}rad)`;
    const add = (url: string): HTMLImageElement => {
      const i = document.createElement('img');
      i.decoding = 'sync'; i.alt = ''; i.src = url;
      i.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;opacity:0;will-change:transform,opacity';
      wrap.appendChild(i);
      return i;
    };
    const wire = add(pic.wire), landed = add(pic.landed);
    host.appendChild(wrap);
    f.wrap = wrap;
    f.anims.push(
      run(wire, [[wireAt, { opacity: 0, transform: `scale(${c.puff})` }], [c.gatherMs, { opacity: 1, transform: 'scale(1)' }], [cardAt, { opacity: 1, transform: 'scale(1)' }], [over, { opacity: 0, transform: 'scale(1)' }]], pace),
      run(landed, [[c.gatherMs - 30, { opacity: 0, transform: 'scale(1.05)' }], [c.gatherMs - 2, { opacity: 1, transform: 'scale(1)' }], [c.gatherMs + 30, { opacity: 0, transform: 'scale(1)' }]], pace),
      run(f.el, [[0, { opacity: 0 }], [cardAt, { opacity: 0 }], [over, { opacity: 1 }]], pace),
    );
    show(f.el); // the animation holds it from here (an `!important` style would outrank it)
    live.set(f.el, f);
    x0 = Math.min(x0, f.x - w * 1.3); x1 = Math.max(x1, f.x + w * 1.3); y0 = Math.min(y0, f.y - h * 1.3); y1 = Math.max(y1, f.y + h * 1.3);
    const C = Math.cos(tilt), S = Math.sin(tilt);
    for (let i = 0; i < each; i++) {
      // Evenly round the outline, so few specks still leave no gaps.
      const [u, v] = o.pts[(((i + Math.random()) / each) * o.pts.length) | 0]!, ux = (u - 0.5) * w, uy = (v - 0.5) * h;
      const tx = ux * C - uy * S, ty = ux * S + uy * C, m = Math.hypot(tx, ty) || 1, dx = tx / m, dy = ty / m;
      const d = w * c.dist * (1 + (Math.random() - 0.5) * 2 * c.distVar);
      f.specks.push({ tx, ty, sx: tx + dx * d, sy: ty + dy * d, nx: -dy, ny: dx, curl: (Math.random() - 0.5) * c.swirl * w * 0.5, born: Math.random() * c.stag, r: c.size * k * (0.62 + 1.12 * Math.random()) * 1.7 });
    }
  }
  let flying = each * cards.length;
  speckCount += flying;
  // ONE canvas for all of them, no bigger than what is on screen.
  const view = stageViewport();
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(view.w, Math.ceil(x1)); y1 = Math.min(view.h, Math.ceil(y1));
  let cv: HTMLCanvasElement | null = null, g: CanvasRenderingContext2D | null = null;
  if (flying > 0 && x1 > x0 && y1 > y0) {
    [cv, g] = canvas(x1 - x0, y1 - y0);
    cv.style.cssText = `position:fixed;left:${x0}px;top:${y0}px;width:${x1 - x0}px;height:${y1 - y0}px;pointer-events:none;z-index:${z}`;
    host.appendChild(cv);
    if (g) g.globalCompositeOperation = 'lighter';
  }
  const landDust = (): void => { cv?.remove(); cv = null; g = null; speckCount -= flying; flying = 0; };
  const span = Math.max(1, c.gatherMs * (1 - c.stag)), dustEnd = dustMs(c), end = over * pace, t0 = performance.now();
  const draw = (ms: number): void => {
    if (!g || !cv) return;
    g.clearRect(0, 0, cv.width, cv.height);
    for (const { f } of cards) {
      if (f.ended || !f.speck) continue;
      const ox = f.x + f.dx - x0, oy = f.y + f.dy - y0;
      for (const p of f.specks) {
        const t = (ms / pace - p.born * c.gatherMs) / span;
        if (t < 0 || t > 1 + c.linger) continue;
        const e = Math.min(1, t), a = 1 - Math.pow(1 - e, c.ease), curl = Math.sin(e * Math.PI) * p.curl; // the curl is widest half way
        const alpha = t <= 1 ? Math.min(1, e * 2.2) : 1 - (t - 1) / Math.max(0.01, c.linger), r = p.r * (0.7 + 0.3 * e);
        if (alpha <= 0) continue;
        g.globalAlpha = alpha;
        g.drawImage(f.speck, ox + p.sx + (p.tx - p.sx) * a + p.nx * curl - r, oy + p.sy + (p.ty - p.sy) * a + p.ny * curl - r, r * 2, r * 2);
      }
    }
  };
  let raf = 0, next = 0, over_ = false;
  const done = (): void => {
    if (over_) return;
    over_ = true;
    cancelAnimationFrame(raf);
    window.clearTimeout(guard);
    landDust();
    for (const { f } of cards) finish(f);
  };
  const frame = (now: number): void => {
    const ms = now - t0;
    if (ms >= end) { done(); return; }
    raf = requestAnimationFrame(frame);
    if (now < next) return; // the pictures and the card's fade run by themselves: only the dust and the following tick
    next = Math.max(now, next + 1000 / DUST_FPS);
    let any = false;
    for (const { f, box } of cards) {
      if (f.ended) continue;
      // It left (sold, played, the screen closed) or was picked up: its light goes with it.
      if (!f.el.isConnected || f.el.classList.contains('dragsrc')) { finish(f); continue; }
      any = true;
      if (!f.follow) continue;
      // It moves with its card (R-FX-CARD-FOLLOW-01): the hand makes room, a row slides.
      const at = f.follow.update().now, dx = toStage(at.x - f.fx), dy = toStage(at.y - f.fy);
      if (Math.abs(dx - f.dx) < 0.1 && Math.abs(dy - f.dy) < 0.1) continue;
      f.dx = dx; f.dy = dy;
      if (f.wrap) f.wrap.style.transform = `translate(${dx}px,${dy}px) rotate(${box.tilt}rad)`;
    }
    if (!any) { done(); return; }
    if (cv && ms >= dustEnd) landDust();
    else draw(ms);
  };
  // Frames can stop (a hidden tab); a card must not stay hidden because of it.
  const guard = window.setTimeout(done, end + 120);
  raf = requestAnimationFrame(frame);
}

/** Take the effect off a card and leave the card as it is without it: visible. Safe to call twice. */
function finish(f: Forming | undefined): void {
  if (!f || f.ended) return;
  f.ended = true;
  if (live.get(f.el) === f) live.delete(f.el);
  for (const a of f.anims) a.cancel();
  f.wrap?.remove();
  if (!waiting.has(f.el)) show(f.el);
}

/** Tests: stand-in pictures, so an effect can play without a browser's canvas. */
export function primePlateCoalesceForTests(): void {
  const mask = document.createElement('canvas');
  for (const s of Object.keys(SHAPES) as Shape[]) {
    outlines.set(s, { mask, h: 370, pts: [[0, 0], [1, 0], [1, 1], [0, 1]], at: { x: 0, y: 0, w: 1, h: 1 } });
    for (const p of ['blue', 'gold']) pictures.set(`${s}-${p}`, { wire: `wire-${s}-${p}`, landed: `landed-${s}-${p}` });
  }
  specks.blue = specks.gold = mask;
}
