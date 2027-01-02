/**
 * The burn on the copy of a card that goes into its arrow (R-FX-ARROW-DISSOLVE-01): pictures of how much of it is left, one for each step,
 * painted once on idle time (`formMask.ts` `warmMasks`). The copy stands in a frame larger than itself that wears one picture at a time. The
 * frame slides to where the burn closes while the copy in it stays put.
 */
import { burnAt, frontAt, keepAt } from './arrowDraw';

/** Small sheets, under 512 KB each unpacked: see `formMask.ts`. */
const COLS = 4, ROWS = 2, PER = COLS * ROWS, SHEETS = 4, STEPS = PER * SHEETS, W = 108, H = 144;
/** How much of a box width one picture covers. */
const WIDE = 1.5, HIGH = 2;
const FIRST = frontAt(0), LAST = frontAt(1);
export const stepOf = (front: number): number => Math.max(0, Math.min(STEPS - 1, Math.round(((front - FIRST) / (LAST - FIRST)) * (STEPS - 1))));
let sheets: readonly string[] | null = null;

/** Paint sheet `n` (0 to 3). */
export function paintArrowSheet(n: number, noise: (x: number, y: number) => number): HTMLCanvasElement | null {
  const cv = document.createElement('canvas');
  cv.width = W * COLS; cv.height = H * ROWS;
  const g = cv.getContext('2d');
  if (!g) return null;
  const d = g.createImageData(cv.width, cv.height);
  for (let k = 0; k < PER; k++) {
    const front = FIRST + ((n * PER + k) / (STEPS - 1)) * (LAST - FIRST), left = (k % COLS) * W, top = Math.floor(k / COLS) * H;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d.data[((top + y) * cv.width + left + x) * 4 + 3] = 255 * keepAt(burnAt(((x + 0.5) / W - 0.5) * WIDE, ((y + 0.5) / H - 0.5) * HIGH, front, noise), front);
  }
  g.putImageData(d, 0, 0);
  return cv;
}
export const ARROW_SHEETS = SHEETS;
export function setArrowSheets(urls: readonly string[] | null): void { sheets = urls; }

/** Stage px. */
export interface Seat { x: number; y: number; w: number; tilt: number }
export class BurnMask {
  readonly el = document.createElement('div');
  private readonly inner = document.createElement('div');
  private readonly urls = sheets;
  private step = -1; private sheet = -1;
  constructor(face: HTMLElement, private seat: Seat) {
    if (this.urls) this.el.style.setProperty('-webkit-mask-size', `${COLS * 100}% ${ROWS * 100}%`);
    this.fit(seat);
    this.inner.appendChild(face);
    this.el.appendChild(this.inner);
  }
  /** Stand the frame round the card. The copy itself does not move. */
  fit(seat: Seat): void {
    this.seat = seat;
    const { x, y, w } = seat, left = x - (WIDE * w) / 2, top = y - (HIGH * w) / 2;
    Object.assign(this.el.style, { position: 'absolute', left: `${left}px`, top: `${top}px`, width: `${WIDE * w}px`, height: `${HIGH * w}px` });
    Object.assign(this.inner.style, { position: 'absolute', left: `${-left}px`, top: `${-top}px`, transformOrigin: `${x}px ${y}px` });
    this.move(0, 0);
  }
  private move(px: number, py: number): void {
    const { w, tilt } = this.seat;
    this.el.style.transform = `rotate(${tilt}rad) translate(${px * w}px, ${py * w}px)`;
    this.inner.style.transform = `translate(${-px * w}px, ${-py * w}px) rotate(${-tilt}rad)`; // never none: a fixed copy is placed from here
  }
  /** What is left with the burn at `front`, closing on (px, py) box widths from the card's middle. Without its pictures the card fades. */
  show(front: number, px: number, py: number): void {
    if (!this.urls) { this.el.style.opacity = Math.max(0, Math.min(1, (front - LAST) / (FIRST - LAST))).toFixed(3); return; }
    this.move(px, py);
    const k = stepOf(front);
    if (k === this.step) return;
    this.step = k;
    const n = Math.floor(k / PER), i = k % COLS, j = Math.floor((k % PER) / COLS);
    if (n !== this.sheet) { this.sheet = n; this.el.style.setProperty('-webkit-mask-image', `url("${this.urls[n]!}")`); }
    this.el.style.setProperty('-webkit-mask-position', `${(i / (COLS - 1)) * 100}% ${(j / (ROWS - 1)) * 100}%`);
  }
}
