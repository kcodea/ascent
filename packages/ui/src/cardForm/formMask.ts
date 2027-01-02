/**
 * The burn itself, on the real card (R-FX-COALESCE-01): a sheet of pictures of how much of the card is there, one for each step of the burn, worn
 * as a mask. Painted once, on idle time after the page loads, from the same noise and the same sum the light is drawn with (`cutAt`), so the
 * lit edge lies on the edge. A step of the burn picks another picture of the sheet.
 *
 * It is a mask BOX image, not a `mask-image`: that one covers the element's own box alone, and a card's plate, badges and shadow stand well
 * outside of theirs. Its `outset` reaches them, and its `slice` is what picks the picture.
 */
import { paintNoise } from '../felFire/fireMesh';
import { stageHost } from '../stage';
import { ARROW_SHEETS, paintArrowSheet, setArrowSheets } from './arrowMask';
import { cutAt, cutFrom, CUTS, cutScale, PATTERNS } from './formDraw';

const COLS = 4, ROWS = 2, PER = COLS * ROWS, SHEETS = 4, STEPS = PER * SHEETS;
/**
 * Each burn's pictures are on a few SMALL sheets: Chrome draws a picture of 512 KB or more (unpacked) late, after the page it is on, so a card
 * wearing one stood there half whole until the picture came. A sheet is 432 x 288 px, 486 KB. Never make one bigger.
 */
/** One picture: px, and how much of a box width it covers. Past the card there is room for its badges and shadow. */
const W = 108, H = 144, WIDE = 1.5, HIGH = 2;
const FROM = -0.02, TO = 1.14;
export const stepOf = (front: number): number => Math.max(0, Math.min(STEPS - 1, Math.round(((front - FROM) / (TO - FROM)) * (STEPS - 1))));

const BOX_IMAGE = '-webkit-mask-box-image';
/** Every sheet of each burn, in order. */
const sheets: (readonly string[] | null)[] = [];
const able = (): boolean => typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('-webkit-mask-box-image-outset', '1px');

let noise: Uint8Array | null = null;
/** The noise the way the graphics card reads it: between four dots, wrapped round. */
function read(x: number, y: number): number {
  const n = noise!, u = (x - Math.floor(x)) * 256 - 0.5, v = (y - Math.floor(y)) * 256 - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j;
  const at = (p: number, q: number): number => n[(((q + 256) & 255) * 256 + ((p + 256) & 255)) * 4]!;
  return ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b) / 255;
}
function paint(cut: number, pattern: number): HTMLCanvasElement[] {
  const c = CUTS[cut]!, sc = cutScale(c), [ox, oy] = cutFrom(pattern), when = new Float32Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const qx = ((x + 0.5) / W - 0.5) * WIDE, qy = ((y + 0.5) / H - 0.5) * HIGH; when[y * W + x] = cutAt(c.rim, Math.hypot(qx, qy), read(qx * sc + ox, qy * sc + oy)); }
  const out: HTMLCanvasElement[] = [];
  for (let n = 0; n < SHEETS; n++) {
    const cv = document.createElement('canvas');
    cv.width = W * COLS; cv.height = H * ROWS;
    const g = cv.getContext('2d');
    if (!g) return [];
    const d = g.createImageData(cv.width, cv.height), px = d.data;
    for (let k = 0; k < PER; k++) {
      const front = FROM + ((n * PER + k) / (STEPS - 1)) * (TO - FROM), left = (k % COLS) * W, top = Math.floor(k / COLS) * H;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = (when[y * W + x]! - front) / 0.024 + 0.5, a = u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u); px[((top + y) * cv.width + left + x) * 4 + 3] = a * 255; }
    }
    g.putImageData(d, 0, 0);
    out.push(cv);
  }
  return out;
}

let warming = false;
const idle = (cb: () => void): void => { const r = (globalThis as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback; if (r) r(cb, { timeout: 1500 }); else setTimeout(cb, 60); };
/** Load a painted sheet, and keep it loaded: one unseen element wears it for good, so a card that puts it on has it at once. */
const load = (cv: HTMLCanvasElement): Promise<string> => new Promise((done, fail) => {
  cv.toBlob((b) => {
    if (!b) { fail(new Error('no picture')); return; }
    const url = URL.createObjectURL(b), img = new Image();
    img.onerror = fail;
    img.onload = () => {
      const worn = document.createElement('div');
      worn.setAttribute('aria-hidden', 'true');
      worn.style.cssText = 'position:absolute;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
      worn.style.setProperty(`${BOX_IMAGE}-source`, `url("${url}")`);
      stageHost().append(worn);
      setTimeout(done, 400, url);
    };
    img.src = url;
  }, 'image/png');
});
/** Paint them all, one burn at a time. A card that forms before its sheets are ready fades in instead. */
export function warmMasks(): void {
  if (warming || !able()) return;
  warming = true;
  let i = 0;
  const arrow: HTMLCanvasElement[] = [];
  const next = (): void => {
    const all = CUTS.length * PATTERNS;
    if (i >= all + ARROW_SHEETS) { noise = null; void Promise.all(arrow.map(load)).then(setArrowSheets, () => undefined); return; }
    const at = i++;
    noise ??= paintNoise();
    if (at >= all) { const cv = paintArrowSheet(at - all, read); if (cv) arrow.push(cv); idle(next); return; } // the card that goes into its arrow
    const made = paint(Math.floor(at / PATTERNS), at % PATTERNS);
    if (made.length) void Promise.all(made.map(load)).then((urls) => { sheets[at] = urls; }, () => undefined);
    idle(next);
  };
  idle(next);
}

/** Where the card's box is on the element that wears the mask: its middle and its width, and that element's own size and the point it
 *  turns about, in its own px. */
export interface On { x: number; y: number; w: number; own: number; tall: number; ox: number; oy: number }
export class CardMask {
  private step = -2;
  private sheet = -1;
  private constructor(private readonly el: HTMLElement, private readonly urls: readonly string[]) {}
  /** Null when its sheet is not there: the card fades instead. */
  static on(el: HTMLElement, on: On, cut: number, pattern: number): CardMask | null {
    const urls = sheets[cut * PATTERNS + pattern];
    if (!urls) return null;
    const s = el.style, { x, y, w, own, tall } = on, hw = (WIDE * w) / 2, hh = (HIGH * w) / 2;
    s.setProperty(`${BOX_IMAGE}-width`, '0');
    s.setProperty(`${BOX_IMAGE}-repeat`, 'stretch');
    s.setProperty(`${BOX_IMAGE}-outset`, [hh - y, x + hw - own, y + hh - tall, hw - x].map((v) => `${Math.max(0, v).toFixed(2)}px`).join(' '));
    return new CardMask(el, urls);
  }
  /** Show what is left of the card with the burn at `front`. Writes only when the step changes. */
  show(front: number): void {
    const k = stepOf(front);
    if (k === this.step) return;
    this.step = k;
    const n = Math.floor(k / PER), i = k % COLS, j = Math.floor((k % PER) / COLS);
    if (n !== this.sheet) {
      // An unseen outline, put on WITH the first picture: it makes Chrome work out anew how far the card reaches, `outset` and all. Without it
      // (or put on sooner) the mask covered the card's own box alone, and its plate stood there whole round a hole.
      if (this.sheet < 0) this.el.style.setProperty('outline', '1px solid transparent');
      this.sheet = n;
      this.el.style.setProperty(`${BOX_IMAGE}-source`, `url("${this.urls[n]!}")`);
    }
    this.el.style.setProperty(`${BOX_IMAGE}-slice`, `${j * H} ${(COLS - 1 - i) * W} ${(ROWS - 1 - j) * H} ${i * W} fill`);
  }
  off(): void { for (const p of ['source', 'width', 'repeat', 'outset', 'slice']) this.el.style.removeProperty(`${BOX_IMAGE}-${p}`); this.el.style.removeProperty('outline'); }
}
/** Tests: stand-in sheets. */
export function primeMasksForTests(on = true): void { sheets.length = 0; if (on) for (let i = 0; i < CUTS.length * PATTERNS; i++) sheets[i] = Array.from({ length: SHEETS }, (_, n) => `blob:sheet-${n}`); }
