/**
 * THREE BECOME ONE, playing it (R-FX-TRIPLE-BRAID-01). The picture is `braidDraw.ts`. The run has already combined the copies when this
 * starts: the Gilded card is in its row, out of sight until the lights meet, and each copy the player could see stands where it was as a
 * copy of itself until its turn comes.
 *
 * The Gilded card can never stay hidden: a tap on it, the end, a hidden tab, a missing renderer and leaving the Shop all show it.
 *
 * PERF: one draw a triple. Scenes are pooled, one built and its shader linked at boot (`warmBraid`). Layout is read once, as it starts.
 */
import { Container, type Renderer } from 'pixi.js';
import { CardFollow } from '../cardFollow';
import { FireLayer } from '../felFire/fireMesh';
import { LITE_ART } from '../phoneArt';
import { pixiFx } from '../pixiFx';
import { sfx } from '../sfx';
import { rectToStage, stageHost, toScreen, toStage } from '../stage';
import type { GildSource } from '../gildTrailSources';
import { braidConfig } from './braidConfig';
import { BRAID_FUEL, BRAID_MAX, braidPace, braidTimes, copyLook, drawBraid, goldScale, planBraid, type Place } from './braidDraw';

/** A card on a 1920 x 1080 table: how wide its plate (hand) or frame (board) is, how wide its own box is, and how far the middle of its
 *  shape lies below the middle of that box. A copy's pictures may not be laid out yet, so its place comes from its box alone. */
const REF = { hand: { shape: 224, box: 149, drop: 62.5 }, board: { shape: 175, box: 142, drop: -1.5 } };
const POOL_MAX = 3;

class Stage {
  private readonly over = new Container();
  readonly layer = new FireLayer(BRAID_FUEL, BRAID_MAX);
  private off: (() => void) | null = null;
  constructor() { this.over.addChild(this.layer.mesh); }
  mount(scale: number): void { this.over.scale.set(scale); this.off = pixiFx.mountLayer(this.over, 'over'); }
  release(): void { this.off?.(); this.off = null; this.layer.clear(); }
  destroy(): void { this.release(); this.layer.destroy(); this.over.destroy(); }
}
const pool: Stage[] = [];
const live = new Set<() => void>();
export const braidsLive = (): number => live.size;

const isHand = (card: Element): boolean => card.closest('[data-zone="hand"]') !== null;
const shapeOf = (card: Element, hand: boolean): HTMLElement | null => card.querySelector<HTMLElement>(hand ? '.cardplate' : '.cframe-img:not(.cshadow), .tframe-img:not(.cshadow)');

export interface Ghost { box: HTMLElement; place: Place; /** Its size where it stood: a dragged card and a Discover option are larger. */ k: number }
/** The copy as the player last saw it, built but not on the page yet. It never carries the card's name: nothing may find it. The three
 *  steps (all built, all measured, all placed) are what keeps the page to ONE layout for a triple. */
export interface Raised { s: GildSource; hand: boolean; box: HTMLElement; copy: HTMLElement }
export function raise(s: GildSource): Raised | null {
  if (!s.el) return null;
  const hand = s.hand === true, box = document.createElement('div'), copy = s.el.cloneNode(true) as HTMLElement;
  for (const n of [copy, ...copy.querySelectorAll('[data-uid]')]) n.removeAttribute('data-uid');
  copy.classList.remove('popin', 'popdelay', 'dragsrc');
  for (const p of ['opacity', 'visibility', 'transform', 'translate']) copy.style.removeProperty(p);
  copy.style.animation = copy.style.transition = 'none';
  copy.style.margin = '0';
  box.setAttribute('aria-hidden', 'true');
  const at = rectToStage({ left: s.x, top: s.y, width: 0, height: 0 });
  let inner: HTMLElement = copy;
  box.style.zIndex = '109'; // right under the effects canvas, so its light lies on it
  if (hand) {
    box.className = 'alefist-card gildghost';
    const zone = document.createElement('div'), row = document.createElement('div'), slot = document.createElement('div');
    zone.className = 'zone'; zone.dataset.zone = 'hand'; row.className = 'row hand'; slot.className = 'alefist-slot';
    slot.appendChild(copy); row.appendChild(slot); zone.appendChild(row); inner = zone;
  } else box.className = 'fodderghost gildghost';
  // Laid out at the size its row gives it, then scaled: what is in a card is sized off the row, not off the card's own box.
  Object.assign(box.style, { left: `${at.left}px`, top: `${at.top}px`, width: hand ? `${toStage(s.w ?? 0)}px` : 'var(--ccw)', height: hand ? `${toStage(s.h ?? 0)}px` : 'var(--ccw)' });
  box.appendChild(inner);
  return { s, hand, box, copy };
}
export interface Sized extends Raised { r: DOMRect; b: DOMRect; own: number; tilt: number }
/** Only reads. */
export const size = (g: Raised): Sized => ({ ...g, r: g.copy.getBoundingClientRect(), b: g.box.getBoundingClientRect(), own: g.copy.offsetWidth, tilt: g.hand ? turnOf(g.copy) : 0 });
/** Only writes: standing exactly where it stood. */
export function stand({ s, hand, box, r, b, own, tilt }: Sized): Ghost | null {
  if (r.width <= 0) { box.remove(); return null; }
  const ref = hand ? REF.hand : REF.board, k = hand ? 1 : (s.w ?? r.width) / r.width, s0 = (own * k) / ref.box, drop = toScreen(ref.drop * s0);
  // Its middle goes back exactly where it was, whatever its row used to do to it, and it shrinks about the middle of its shape.
  const mx = r.left + r.width / 2, my = r.top + r.height / 2, px = mx - Math.sin(tilt) * (drop / k), py = my + Math.cos(tilt) * (drop / k), cx = s.x - Math.sin(tilt) * drop, cy = s.y + Math.cos(tilt) * drop;
  box.style.transformOrigin = `${toStage(px - b.left)}px ${toStage(py - b.top)}px`;
  box.style.translate = `${toStage(cx - px)}px ${toStage(cy - py)}px`;
  box.style.scale = `${k}`;
  return { box, k, place: { x: cx, y: cy, hand, tilt, s: s0 } };
}
/** The turn of a card in the fan, radians. */
function turnOf(el: HTMLElement): number { const m = /^matrix\(([^,]+),([^,]+)/.exec(getComputedStyle(el).transform); return m ? Math.atan2(+m[2]!, +m[1]!) : 0; }

/** DEV: the last set played, for the Triple panel. */
let last: { sources: readonly GildSource[]; uid: string | undefined } | null = null;
export function replayLastBraid(): boolean {
  const card = last?.uid ? document.querySelector<HTMLElement>(`:is([data-zone="hand"], [data-zone="warband"]) .card[data-uid="${CSS.escape(last.uid)}"]`) : null;
  if (!last || !card) return false;
  clearBraids();
  return playBraid(last.sources, card);
}

export interface BraidOpts { /** Which set of the same action this is. */ index?: number }
/**
 * Play one set: its copies into `card`, the real Gilded card. False when nothing could be drawn (the card then simply shows).
 */
export function playBraid(sources: readonly GildSource[], card: HTMLElement, o: BraidOpts = {}): boolean {
  if (typeof document === 'undefined' || !sources.length || !pixiFx.renderer) return false;
  const hand = isHand(card), shape = shapeOf(card, hand);
  if (!shape) return false;
  const raised = sources.map(raise), page = document.createDocumentFragment();
  for (const g of raised) if (g) page.appendChild(g.box);
  stageHost().appendChild(page);
  // Everything is read here, in one go, before anything is written.
  const f = CardFollow.of(card), q = shape.getBoundingClientRect(), sized = raised.map((g) => g && size(g));
  if (!f || q.width <= 0) { for (const g of raised) g?.box.remove(); return false; }
  const big = shape.offsetWidth / (hand ? REF.hand : REF.board).shape, scale = toScreen(1) * big;
  // From the middle of the frame (what `f` follows) to the middle of the whole shape, on the level card.
  const ox = q.left + q.width / 2 - f.now.x, oy = q.top + q.height / 2 - f.now.y, c0 = Math.cos(f.now.tilt), s0 = Math.sin(f.now.tilt), vx = ox * c0 + oy * s0, vy = oy * c0 - ox * s0, k0 = f.now.s;
  const Z: Place = { x: 0, y: 0, hand, tilt: 0, s: 1 };
  const ghosts: (Ghost | null)[] = [];
  const P = sources.map((src, i): Place => {
    const at = sized[i], g = at ? stand(at) : null;
    ghosts.push(g);
    const p = g?.place ?? { x: src.x, y: src.y, hand: false, tilt: 0, s: big, bare: true };
    return { ...p, x: p.x / scale, y: p.y / scale, s: (p.s ?? 1) / big };
  });
  const plan = planBraid(P.length), stage = pool.pop() ?? new Stage(), pace = braidPace(), wait = (o.index ?? 0) * braidConfig().next * pace, look = { s: 1, a: 1, hot: 0, glow: 0 };
  if (import.meta.env.DEV) last = { sources, uid: card.dataset.uid };
  // `!important`: a new card mounts with an entrance of its own that animates `opacity`.
  card.style.setProperty('opacity', '0', 'important');
  let t = -wait, seen = 1, shown = false, done = false;
  const show = (pop: boolean): void => {
    if (shown) return;
    shown = true;
    card.removeEventListener('pointerdown', touched);
    card.style.removeProperty('opacity');
    if (!pop || !card.isConnected || typeof card.animate !== 'function') return;
    // `scale`, not `transform`: it goes with the fan's own turn and place.
    card.animate(Array.from({ length: 13 }, (_, i) => ({ scale: goldScale(i * 25).toFixed(4), opacity: Math.min(1, (i * 25) / 66) })), { duration: 300 / pace });
  };
  const touched = (): void => show(false);
  card.addEventListener('pointerdown', touched);
  const sounds = sfx.gildBraid(P.length, wait / pace, pixiFx.getTimeScale());
  stage.mount(scale);
  const end = (): void => {
    if (done) return;
    done = true;
    clearTimeout(wall); stop(); live.delete(end);
    show(false);
    for (const g of ghosts) g?.box.remove();
    stage.release();
    if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
  };
  const wall = setTimeout(end, 5000 + wait); // a hidden tab stops the frame clock
  const stop = pixiFx.addUpdater((dt) => {
    t += dt * pace;
    const { now } = f.update(), c = Math.cos(now.tilt), s = Math.sin(now.tilt), k = now.s / k0;
    Z.x = (now.x + (vx * c - vy * s) * k) / scale; Z.y = (now.y + (vx * s + vy * c) * k) / scale; Z.tilt = now.tilt;
    // The Gilded card was sold or played before it was done: what is left fades where it is.
    if (f.gone) { if (seen === 1) sounds?.stop(); seen -= (dt * pace) / 300; }
    if (seen <= 0 || t >= plan.end) { end(); return; }
    for (let i = 0; i < ghosts.length; i++) {
      const g = ghosts[i];
      if (!g) continue;
      copyLook(plan, i, t, look);
      if (look.s <= 0 || look.a <= 0) { g.box.remove(); ghosts[i] = null; continue; }
      if (t > plan.a[i]! - 160) { g.box.style.scale = (look.s * g.k).toFixed(4); g.box.style.opacity = look.a.toFixed(3); }
    }
    if (t >= plan.gild) show(true);
    stage.layer.buf.reset();
    drawBraid(stage.layer.buf, plan, P, Z, t, seen, LITE_ART);
    stage.layer.commit();
  });
  live.add(end);
  return true;
}
/** How long the rows hold still for the copies standing in them, real ms (`rowSlide.ts` `holdSlides`). */
export const braidHoldMs = (copies: number, sets = 1): number => braidTimes(copies).gone + (sets - 1) * braidConfig().next;
/** Real ms until the last of `sets` triples of one action turns gold: what else that action gives appears then, never before
 *  (R-FX-TRIPLE-FIRST-01; Mike, 2026-12-30: "yes 660ms works perfect for that scenario"). `copies`: how many the last set had. */
export const braidGoldMs = (copies: number, sets = 1): number => braidTimes(copies).gild + (sets - 1) * braidConfig().next;
/** End every one now, its card in sight: leaving the Shop, a reset. */
export function clearBraids(): void { for (const end of [...live]) end(); }

let warmed = false;
/** WARM-UP, once at boot (`Game.tsx`): one scene built, its shader linked, its two sounds decoded. */
export function warmBraid(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  sfx.warmGildBraid();
  pixiFx.onRendererReady((renderer: Renderer, slot) => {
    if (slot !== 'over') return;
    setTimeout(() => { if (pool.length === 0) pool.push(new Stage()); pool[0]!.layer.link(renderer); }, 0);
  });
}
// DEV / perf bench: how many are on screen. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  (window as unknown as { __braidsLive?: () => number }).__braidsLive = braidsLive;
}
