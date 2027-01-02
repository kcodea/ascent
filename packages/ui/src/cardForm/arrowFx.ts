/**
 * A CARD GOES INTO ITS ARROW, playing it (R-FX-ARROW-DISSOLVE-01). The moment an aimed spell or Ruby crosses its cast line, a copy of it burns
 * from the outside in and runs into the point its arrow grows from (`arrowDraw.ts`). Taken back, it runs the other way, onto the real card.
 *
 * THE REAL CARD IS NEVER LOST: a card that comes back is shown by the end of the effect, by a timer, and by a new aim. A cast right after the
 * line, a hidden tab and a missing renderer change nothing about the cast itself.
 *
 * PERF: one draw a card, one small mask a frame, no layout read after the first frame (but for the four or so a returning card takes).
 */
import { Container, type Renderer } from 'pixi.js';
import { CardFollow } from '../cardFollow';
import { raise, size, stand } from '../gildBraid/braidFx';
import { LITE_ART } from '../phoneArt';
import { pixiFx } from '../pixiFx';
import { stageHost, toStage, xToStage, yToStage } from '../stage';
import { aimBurn, ARROW, ArrowLayer, BACK, CARD_MS, cl, type Draw, frontAt, LOOSE_MS, pullAt, TAIL_MS, turnAt } from './arrowDraw';
import { BurnMask, type Seat } from './arrowMask';
import { ANCHOR, BOX } from './shapes';

const ROOM = 1 + BOX / ANCHOR.plate[0], MAX = 4;
interface Play {
  uid: string; ruby: boolean; shape: number; layer: ArrowLayer; box: Container; off: () => void;
  /** Where the card was as it crossed the line, and what is drawn this frame. */ home: Draw; now: Draw;
  root: HTMLElement | null; mask: BurnMask | null;
  /** ms into the card's burn (below 0: it is over) and into what has come off it (below 0: nothing has). */ card: number; loose: number;
  /** The real card, when it is on its way back. */ back: HTMLElement | null;
  /** A copy that still has to be laid out: the burn starts when it is. */ ready: ((p: Play) => boolean) | null;
  guard: ReturnType<typeof setTimeout>;
}
const live: Play[] = [], pool: { layer: ArrowLayer; box: Container }[] = [];
export const arrowsLive = (): number => live.length;
let offTick: (() => void) | null = null;

const calm = (): boolean => { try { return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const can = (): boolean => typeof document !== 'undefined' && !document.hidden && !calm() && !!pixiFx.renderer;
const make = (): { layer: ArrowLayer; box: Container } => { const layer = new ArrowLayer(), box = new Container(); box.addChild(layer.mesh); return { layer, box }; };

/** Where a card's plate is: its middle, its box's width, its lean. Reads layout. */
function placeOf(el: HTMLElement, tilt = el.classList.contains('dragcard') ? 0 : CardFollow.of(el)?.now.tilt ?? 0): { x: number; y: number; w: number; tilt: number; shape: number } | null {
  const plate = el.querySelector<HTMLElement>('.cardplate:not(.plate-interior)') ?? el.querySelector<HTMLElement>('.cardplate'), r = plate?.getBoundingClientRect();
  if (!plate || !r || r.width <= 0) return null;
  const c = Math.cos(tilt), s = Math.abs(Math.sin(tilt));
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: ((r.width * c - r.height * s) / (c * c - s * s)) * ROOM, tilt, shape: /whisper/.test(plate.getAttribute('src') ?? '') ? 1 : 0 };
}
const onStage = (q: { x: number; y: number; w: number; tilt: number }): Seat => ({ x: xToStage(q.x), y: yToStage(q.y), w: toStage(q.w), tilt: q.tilt });
/** A hand card under the pointer stands larger than its copy, which is the size it is carried at: the light goes by the copy. */
function seat(p: Play, tilt: number | undefined, copy: HTMLElement): boolean {
  const q = tilt === undefined ? null : placeOf(copy, tilt);
  if (!q) return false;
  Object.assign(p.home, { x: q.x, y: q.y, w: q.w, tilt: q.tilt });
  p.mask?.fit(onStage(q));
  return true;
}
const hide = (el: HTMLElement): void => { el.style.setProperty('opacity', '0', 'important'); };
const show = (el: HTMLElement): void => { el.style.removeProperty('opacity'); };

/** A copy of the floating card as it is this moment. */
function copyHeld(held: HTMLElement): HTMLElement {
  const copy = held.cloneNode(true) as HTMLElement;
  copy.setAttribute('data-copy', ''); // liveDrag.ts: nothing may take it for the card in the player's hand
  copy.classList.remove('willplay');
  for (const n of copy.querySelectorAll<HTMLElement>('[data-uid]')) n.removeAttribute('data-uid');
  for (const n of copy.querySelectorAll<HTMLElement>('.dragshrink')) n.style.animation = 'none'; // it would grow all over again
  show(copy);
  return copy;
}

export interface IntoArrow { uid: string; /** Where the arrow starts, screen px. */ at: { x: number; y: number }; ruby: boolean; /** The floating card. */ held: HTMLElement | null; /** Its card in the hand, for a flick so quick nothing was lifted yet. */ slot: HTMLElement | null }
/** Call it just BEFORE the real card is taken off the screen: the copy is made from it. */
export function intoArrow({ uid, at, ruby, held, slot }: IntoArrow): boolean {
  const was = live.find((p) => p.uid === uid && p.back), from = was ? Math.min(was.card, ARROW.ms) : 0;
  if (was) end(was);
  const card = held ?? slot;
  if (!card || !can()) return false;
  const q = placeOf(card);
  if (!q) return false;
  while (live.length >= MAX) end(live[0]!);
  const { layer, box } = pool.pop() ?? make(), home: Draw = { ox: at.x, oy: at.y, x: q.x, y: q.y, w: q.w, tilt: q.tilt, px: 0, py: 0 };
  let face: HTMLElement | null = null, ready: Play['ready'] = null;
  if (held) face = copyHeld(held);
  else {
    const r = card.getBoundingClientRect(), g = raise({ x: r.left + r.width / 2, y: r.top + r.height / 2, el: card, hand: true, w: r.width, h: r.height });
    if (g) { face = g.box; ready = (p) => seat(p, stand(size(g))?.place.tilt, g.copy); }
  }
  const mask = face ? new BurnMask(face, onStage(q)) : null;
  const root = mask ? document.createElement('div') : null;
  if (root && mask) {
    root.className = 'formcopy'; root.setAttribute('aria-hidden', 'true');
    root.style.cssText = 'position:absolute;inset:0;z-index:109;pointer-events:none;transform-origin:0 0'; // under the effects canvas: its light lies on it
    root.appendChild(mask.el);
    stageHost().appendChild(root);
  }
  const p: Play = { uid, ruby, shape: q.shape, layer, box, off: pixiFx.mountLayer(box, 'over'), home, now: { ...home }, root, mask, card: from, loose: 0, back: null, ready, guard: setTimeout(() => end(p), TAIL_MS + 900) };
  live.push(p);
  offTick ??= pixiFx.addUpdater(frame);
  return true;
}
/** The player took it back: what is drawn runs backwards onto `el`, the real card, which shows once it is whole. */
export function outOfArrow(uid: string, el: HTMLElement | null): void {
  const p = live.find((x) => x.uid === uid && !x.back);
  if (!p) return;
  // A burn that is long over starts from its end again.
  p.card = p.card < 0 ? ARROW.ms : Math.min(p.card, ARROW.ms);
  if (p.loose < LOOSE_MS) p.loose = -1;
  if (!el || !p.root || !can()) { dropCard(p); return; }
  p.root.style.display = '';
  p.back = el;
  hide(el);
  clearTimeout(p.guard);
  p.guard = setTimeout(() => end(p), TAIL_MS + 900);
}

function frame(dt: number): void {
  for (const p of [...live]) step(p, dt);
  if (!live.length) { offTick?.(); offTick = null; }
}
function step(p: Play, dt: number): void {
  if (p.ready) { if (!p.ready(p)) { p.root?.remove(); p.root = null; } p.ready = null; }
  if (p.loose >= 0) { p.loose += dt; if (p.loose >= TAIL_MS) p.loose = -1; }
  if (p.card >= 0) p.card += p.back ? -dt * BACK : dt;
  if (p.back && p.card <= 0) dropCard(p);
  if (!p.back && p.card >= CARD_MS * 1.13) p.card = -1;
  if (p.card < 0 && p.loose < 0) { end(p); return; }
  const u = p.card / ARROW.ms, { home, now } = p;
  Object.assign(now, home);
  if (p.back) {
    // Onto the real card, wherever it is now: the floating one follows the pointer, the one in the hand waits in its slot.
    const to = p.back.isConnected ? placeOf(p.back) : null, k = 1 - cl(u);
    if (!to) dropCard(p);
    else { now.x += (to.x - home.x) * k; now.y += (to.y - home.y) * k; now.ox += (to.x - home.x) * k; now.oy += (to.y - home.y) * k; now.w += (to.w - home.w) * k; now.tilt += (to.tilt - home.tilt) * k; }
  }
  aimBurn(now, u);
  if (p.root && p.mask) {
    const gone = p.card < 0 || u >= 1;
    if (gone !== (p.root.style.display === 'none')) p.root.style.display = gone ? 'none' : '';
    if (!gone) {
      const X = xToStage, Y = yToStage, m = now.w / home.w;
      p.root.style.transform = `translate(${X(now.ox)}px, ${Y(now.oy)}px) rotate(${-turnAt(u)}rad) scale(${pullAt(u)}) translate(${toStage(now.x - now.ox)}px, ${toStage(now.y - now.oy)}px) rotate(${now.tilt - home.tilt}rad) scale(${m}) translate(${-X(home.x)}px, ${-Y(home.y)}px)`;
      p.mask.show(frontAt(u), now.px, now.py);
    }
  }
  p.layer.draw(now, p.card, p.loose, p.ruby, p.shape, LITE_ART ? 0.5 : 1);
}
/** The card is done with: the real one shows, the copy goes, and what has come off it stays. */
function dropCard(p: Play): void {
  p.card = -1;
  if (p.back) { show(p.back); p.back = null; }
  p.root?.remove();
  p.root = null;
}
function end(p: Play): void {
  const i = live.indexOf(p);
  if (i < 0) return;
  live.splice(i, 1);
  clearTimeout(p.guard);
  dropCard(p);
  p.layer.clear(); p.off();
  if (pool.length < MAX) pool.push({ layer: p.layer, box: p.box }); else p.box.destroy({ children: true });
  if (!live.length) { offTick?.(); offTick = null; }
}
/** End every one now: a reset, a skip. */
export function clearArrows(): void { for (const p of [...live]) end(p); }

/** Once at boot (`warmForms`): the shader linked. The masks are painted with the other burns. */
export function warmArrows(renderer: Renderer): void { if (!pool.length) pool.push(make()); pool[0]!.layer.link(renderer); }
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') Object.assign(window, { __arrowsLive: arrowsLive });
