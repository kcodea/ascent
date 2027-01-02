/**
 * WHERE A CARD REALLY IS, THIS FRAME (R-FX-CARD-FOLLOW-01, Mike 2026-12-21: "i noticed that the new dwarf tribe effect doesnt move with
 * the card. this is a must on all of these effects"). Every card effect that draws on or around a card asks here, for the giver and for
 * every card it reaches, and gets the card's place, its tilt and its size with everything that moves it: its row sliding or closing up,
 * a lunge and the way back, a knock, a hover or a make-room shift, the pointer dragging it, a beat's own leap.
 *
 * A card is measured ONCE, when an effect takes hold of it. After that no layout is read: what moves a card is read off its computed
 * transforms, which are the browser's own answer for a script's, a CSS rule's and a running animation's alike, and its row
 * off the slot animations' clocks (`slotFollow.ts`). A Shop card's slot is read again only on the frame its row changes.
 *
 * It only looks: it never moves, holds or slows a card. A card that has left the board keeps its last place, so an effect finishes there.
 */
import { moveOn } from './cardMoves';
import { cardCentre, frameBox, levelBox } from './shardStream/cardCut';
import { followSlot } from './slotFollow';
import { landingSpotOf } from './landingSpot';
import { LIVE_DRAG } from './liveDrag';
import { toScreen, xToScreen, yToScreen } from './stage';

// ───────────────────────────────────────────── what one element adds ─────────────────────────────────────────────
/** An element's own move: `a b c d e f` its `transform`, then `scale`, `rotate` and `translate` over it (CSS px), about a point `ox`,
 *  `oy` from its middle. */
interface Wear { still: boolean; a: number; b: number; c: number; d: number; e: number; f: number; sx: number; sy: number; r: number; tx: number; ty: number; ox: number; oy: number }
interface Node { el: HTMLElement; cs: CSSStyleDeclaration; map: StylePropertyMapReadOnly | null; w: number; h: number; at: number; wear: Wear }

const nodes = new WeakMap<Element, Node>();
function nodeOf(el: HTMLElement): Node {
  let n = nodes.get(el);
  if (!n) {
    n = { el, cs: getComputedStyle(el), map: el.computedStyleMap?.() ?? null, w: 0, h: 0, at: -1, wear: { still: true, a: 1, b: 0, c: 0, d: 1, e: 0, f: 0, sx: 1, sy: 1, r: 0, tx: 0, ty: 0, ox: 0, oy: 0 } };
    nodes.set(el, n);
  }
  return n;
}
/** Its own size and the point it turns about. Read when an effect takes hold of a card, never in a frame. */
function sizeUp(n: Node): Node {
  n.w = n.el.offsetWidth; n.h = n.el.offsetHeight;
  about(n, n.cs.transformOrigin);
  return n;
}
function about(n: Node, origin: string): void {
  const [x, y] = origin.split(' ').map(parseFloat);
  n.wear.ox = n.w > 0 && Number.isFinite(x) ? x! - n.w / 2 : 0; n.wear.oy = n.h > 0 && Number.isFinite(y) ? y! - n.h / 2 : 0;
}
/** The frame's own time: many effects can hold one card, and it is read once a frame for all of them. */
const frameTime = (): number => (typeof document !== 'undefined' && typeof document.timeline?.currentTime === 'number' ? document.timeline.currentTime : -1);
const none = (v: unknown): boolean => { const s = v === null || v === undefined ? '' : String(v); return s === '' || s === 'none'; };
const px = (v: CSSNumericValue | undefined, of: number): number => { const u = v as CSSUnitValue | undefined; return !u || !Number.isFinite(u.value) ? 0 : u.unit === 'percent' ? (u.value * of) / 100 : u.value; };
/** `transform` and `translate` come out of the style MAP: `getComputedStyle` answers those two only after a layout of the whole page
 *  (docs/performance.md), the map with the styles alone. `scale` and `rotate` never need one. */
function wearOf(n: Node, now: number): Wear {
  if (now >= 0 && n.at === now) return n.wear;
  n.at = now;
  if (!n.map) n.cs = getComputedStyle(n.el);
  const { cs, map, wear: w } = n;
  const m = map ? map.get('transform') : cs.transform, t = map ? map.get('translate') : cs.translate, r = cs.rotate, s = cs.scale;
  w.still = none(m) && none(t) && none(r) && none(s);
  if (w.still) return w;
  w.a = w.d = w.sx = w.sy = 1; w.b = w.c = w.e = w.f = w.r = w.tx = w.ty = 0;
  if (!none(m)) {
    const M = matrixOf(m!, n), k = M && !M.is2D && M.m44 ? M.m44 : 1;
    if (M) { w.a = M.m11 / k; w.b = M.m12 / k; w.c = M.m21 / k; w.d = M.m22 / k; w.e = M.m41 / k; w.f = M.m42 / k; }
  }
  if (!none(t)) {
    const v = t as Partial<CSSTranslate>;
    if (typeof t === 'object' && v.x) { w.tx = px(v.x, n.w); w.ty = px(v.y, n.h); }
    else { const [x, y] = String(t).split(' ').map(parseFloat); w.tx = x || 0; w.ty = y || 0; }
  }
  if (!none(r)) w.r = (parseFloat(r) || 0) * (r.endsWith('rad') ? 1 : Math.PI / 180);
  if (!none(s)) { const [x, y] = s.split(' ').map(parseFloat); w.sx = x ?? 1; w.sy = y ?? w.sx; }
  return w;
}
type Matrix = Pick<DOMMatrix, 'm11' | 'm12' | 'm21' | 'm22' | 'm41' | 'm42' | 'm44' | 'is2D'>;
/** The same for a browser with no style map, whose computed `transform` is always one `matrix()`. */
function written(v: string): Matrix {
  let a = 1, b = 0, c = 0, d = 1, e = 0, f = 0, w = 1;
  for (const [, name, args] of v.matchAll(/(\w+)\(([^)]*)\)/g)) {
    const q = args!.split(',').map(parseFloat), r = name === 'rotate' ? (q[0]! * Math.PI) / 180 : 0;
    const [A, B, C, D, E, F] = name === 'matrix' ? (q as [number, number, number, number, number, number]) : name === 'matrix3d' ? [q[0]!, q[1]!, q[4]!, q[5]!, q[12]!, q[13]!]
      : name === 'rotate' ? [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0] : name === 'scale' ? [q[0]!, 0, 0, q[1] ?? q[0]!, 0, 0] : name!.startsWith('translate') ? [1, 0, 0, 1, q[0]!, q[1] ?? 0] : [1, 0, 0, 1, 0, 0];
    if (name === 'matrix3d') w = q[15] ?? 1;
    [a, b, c, d, e, f] = [a * A + c * B, b * A + d * B, a * C + c * D, b * C + d * D, a * E + c * F + e, b * E + d * F + f];
  }
  return { m11: a, m12: b, m21: c, m22: d, m41: e, m42: f, m44: w, is2D: w === 1 };
}
function matrixOf(v: CSSStyleValue | string, n: Node): Matrix | null {
  try {
    if (typeof v === 'string' || !('toMatrix' in v)) return written(String(v));
    let M: DOMMatrix | null = null;
    for (const c of v as CSSTransformValue) {
      // A move across can be a share of the card's own size, which only this knows. A turn and a scale have an x, y and z of their own.
      const q = c as CSSTranslate, at = c instanceof CSSTranslate ? new DOMMatrix().translate(px(q.x, n.w), px(q.y, n.h), px(q.z, 0)) : c.toMatrix();
      const m = new DOMMatrix(Array.from(at.toFloat64Array())); // Chrome calls a perspective's own matrix flat, and will not multiply by it
      M = M ? M.multiply(m) : m;
    }
    return M;
  } catch { return null; }
}

// ───────────────────────────────────────────── a card, held ─────────────────────────────────────────────
/** A card's place this frame (screen px): the middle of its frame, how big it is drawn (1 = its own size) and how far it leans. */
export interface CardNow { x: number; y: number; s: number; tilt: number }

/** Scratch: a point near the card's middle on its way through what its elements wear, and the turn and size it picks up. */
const P = { x: 0, y: 0, a: 1, b: 0, c: 0, d: 1 };
function wearing(w: Wear, noT: boolean, noR: boolean, noS: boolean, flat: boolean): void {
  let x = P.x - w.ox, y = P.y - w.oy;
  const a = flat ? 1 : w.a, b = flat ? 0 : w.b, c = flat ? 0 : w.c, d = flat ? 1 : w.d, sx = noS || flat ? 1 : w.sx, sy = noS || flat ? 1 : w.sy, r = noR || flat ? 0 : w.r, C = Math.cos(r), S = Math.sin(r);
  // its transform, then its scale, then its turn: one matrix, and the point through it
  const A = C * sx * a - S * sy * b, B = S * sx * a + C * sy * b, G = C * sx * c - S * sy * d, D = S * sx * c + C * sy * d;
  const e = sx * w.e, f = sy * w.f;
  const X = A * x + G * y + C * e - S * f, Y = B * x + D * y + S * e + C * f;
  x = X + w.ox; y = Y + w.oy;
  if (!noT) { x += w.tx; y += w.ty; }
  P.x = x; P.y = y;
  const pa = P.a, pb = P.b, pc = P.c, pd = P.d;
  P.a = A * pa + G * pb; P.b = B * pa + D * pb; P.c = A * pc + G * pd; P.d = B * pc + D * pd;
}

export class CardFollow {
  /** Where the card is now. The same object every frame. */
  readonly now: CardNow;
  /** Where its frame's middle rests (screen px), before anything moves it, and how wide its frame is there. */
  x0: number; readonly y0: number; readonly w: number;
  /** It is in the middle of a move of its own (its row sliding is not one). */
  moving = false;
  /** It has left the board: `now` is where it was last. */
  gone = false;
  /** It was picked up a moment after it was played: `now` stays on the spot where it came down (`landingSpot.ts`). */
  planted = false;
  /** Set it for a look the card WEARS: it goes wherever the card goes, also then. */
  worn = false;
  private readonly chain: Node[] = [];
  private readonly mine = new Set<Animation>();
  private readonly slot: (() => number) | null;
  private readonly row: Element | null;
  private readonly unit: HTMLElement;
  /** From the middle of its box to the middle of its frame (CSS px). */
  private vx = 0; private vy = 0;
  /** The same, for a look that sits on another point of the card. */
  get mid(): { x: number; y: number } { return { x: this.vx, y: this.vy }; }
  private kids = 0; private nth = 0; private left = 0;
  private drag: HTMLElement | null = null;

  /**
   * Take hold of a card. `unit`: its element, in a fight the `.unit`, in the Shop the card. `rest`: the middle of its slot on screen,
   * where the caller knows it better than the card's place now does. Null when there is no card to be seen there.
   */
  static of(unit: Element | null | undefined, rest?: { x: number; y: number } | null): CardFollow | null {
    if (!unit || !unit.isConnected || typeof getComputedStyle !== 'function') return null;
    const f = new CardFollow(unit, rest ?? null);
    return f.w > 0 ? f : null;
  }
  private constructor(from: Element, rest: { x: number; y: number } | null) {
    const unit = (from.closest('.unit') ?? from) as HTMLElement, card = (unit.querySelector('.card') ?? unit) as HTMLElement;
    this.card = card; this.unit = unit;
    this.row = unit.closest('.row');
    for (const el of [card, unit === card ? null : unit, this.row as HTMLElement | null]) if (el) this.chain.push(sizeUp(nodeOf(el)));
    P.x = P.y = 0; P.a = P.d = 1; P.b = P.c = 0;
    this.through(-1);
    const tilt = lean(), s = size(), bx = P.x, by = P.y, a = P.a, b = P.b, c = P.c, d = P.d, det = a * d - b * c || 1;
    const box = frameBox(card, levelBox(card, tilt)), at = box && cardCentre(box);
    this.now = { x: 0, y: 0, s, tilt };
    this.w = box ? box.w / s : 0;
    this.slot = unit.classList.contains('unit') ? followSlot(unit) : null;
    if (!at) { this.x0 = this.y0 = 0; return; }
    const r = card.getBoundingClientRect(), k = toScreen(1) || 1, cx = r.left + r.width / 2, cy = r.top + r.height / 2, dx = (at.x - cx) / k, dy = (at.y - cy) / k;
    this.vx = (d * dx - c * dy) / det; this.vy = (a * dy - b * dx) / det;
    this.x0 = (rest?.x ?? cx - bx * k) + this.vx * k; this.y0 = (rest?.y ?? cy - by * k) + this.vy * k;
    if (this.row && !this.slot) { this.kids = this.row.childElementCount; this.nth = this.place(); this.left = unit.offsetLeft; }
    this.now.x = this.x0; this.now.y = this.y0;
    this.update();
  }
  readonly card: HTMLElement;

  /** This move is the effect's own, and already in its picture: leave it out. Hands it back. */
  own(a: Animation | null): Animation | null { if (a) this.mine.add(a); return a; }

  /** Bring `now` up to this frame. */
  update(): this {
    const { now, unit, card } = this;
    if (this.gone || this.planted) return this;
    if (!card.isConnected || (unit.classList.contains('unit') && !unit.isConnected)) { this.gone = true; return this; }
    if (card.classList.contains('dragsrc')) {
      const spot = this.worn ? null : landingSpotOf(card.dataset.uid);
      if (!spot) { this.dragged(); return this; }
      this.planted = true; this.moving = false;
      now.x = spot.fx; now.y = spot.fy; now.s = 1; now.tilt = 0;
      return this;
    }
    if (this.row && !this.slot) this.reseat();
    const k = toScreen(1) || 1;
    P.x = this.vx; P.y = this.vy; P.a = P.d = 1; P.b = P.c = 0;
    this.through(frameTime());
    now.x = this.x0 + (P.x - this.vx) * k + (this.slot?.() ?? 0);
    now.y = this.y0 + (P.y - this.vy) * k;
    now.s = size(); now.tilt = lean();
    this.moving = Math.hypot(P.x - this.vx, P.y - this.vy) * k > this.w * 0.08 || Math.abs(now.s - 1) > 0.04;
    return this;
  }
  private through(at: number): void {
    // A fallen card shrinks and spins away: its light stays its own size and fades where it fell.
    const falling = this.unit.classList.contains('dying');
    this.chain.forEach((n, i) => {
      const w = wearOf(n, at);
      if (w.still) return;
      const not = (p: 'translate' | 'rotate' | 'scale'): boolean => { if (this.mine.size === 0 || i > 1) return false; const a = moveOn(n.el, p); return a !== null && this.mine.has(a); };
      wearing(w, not('translate'), not('rotate'), not('scale'), falling && i === 0);
    });
  }
  /** Its row has gained, lost or changed the order of its cards: its slot has moved (the slide there is in what it wears). */
  private reseat(): void {
    const { row, unit } = this, kids = row!.childElementCount, nth = this.place();
    if (kids === this.kids && nth === this.nth) return;
    this.kids = kids; this.nth = nth;
    const left = unit.offsetLeft;
    this.x0 += toScreen(left - this.left);
    this.left = left;
  }
  private place(): number { let n = 0; for (let e = this.unit.previousElementSibling; e; e = e.previousElementSibling) n++; return n; }
  /** It is in the player's hand: its slot is empty and the copy under the pointer is the card. Without one it stays where it was. */
  private dragged(): void {
    if (!this.drag?.isConnected) this.drag = document.querySelector<HTMLElement>(LIVE_DRAG);
    const el = this.drag, { now } = this;
    this.moving = true;
    if (!el) return;
    const w = parseFloat(el.style.width) || el.offsetWidth, h = parseFloat(el.style.height) || el.offsetHeight, zoom = parseFloat(el.style.zoom) || 1;
    const n = nodeOf(el);
    n.w = w; n.h = h; about(n, el.style.transformOrigin);
    P.x = this.vx; P.y = this.vy; P.a = P.d = 1; P.b = P.c = 0;
    const m = wearOf(n, frameTime());
    if (!m.still) wearing(m, false, false, false, false);
    now.x = xToScreen((w / 2 + P.x) * zoom); now.y = yToScreen((h / 2 + P.y) * zoom);
    now.s = size() * zoom; now.tilt = lean();
  }
}
/** How big, and how far over, what a card has been through leaves it. A card turning about its own middle keeps its height. */
const size = (): number => Math.max(Math.hypot(P.a, P.b), Math.hypot(P.c, P.d)) || 1;
const lean = (): number => (P.a * P.d - P.b * P.c > 0 ? Math.atan2(P.b, P.a) : 0);
