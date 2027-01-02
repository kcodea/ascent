/**
 * What every fire effect shares (fel fire attacks, the Imp's grin): a play's two layers, and a card move that the browser's
 * compositor runs alone. Both are given back by whoever took them.
 */
import { Container } from 'pixi.js';
import { noteMove } from '../cardMoves';
import { pixiFx } from '../pixiFx';
import { FEL, FireLayer, type Fuel } from './fireMesh';

export interface RectLike { left: number; top: number; width: number; height: number }

/** A play's two layers: in front of the minions and behind them. */
export class FireStage {
  readonly over: FireLayer;
  readonly under: FireLayer;
  /** Everything drawn in front of the minions, so an effect can add its own picture to it. */
  readonly overBox = new Container();
  /** …and behind them. */
  readonly underBox = new Container();
  private offs: Array<() => void> = [];
  /** `underMax`: how many pictures the layer behind the minions may hold, for an effect that needs more than the usual. */
  constructor(fuel: Fuel = FEL, underMax?: number) {
    this.over = new FireLayer(fuel);
    this.under = new FireLayer(fuel, underMax);
    this.overBox.addChild(this.over.mesh);
    this.underBox.addChild(this.under.mesh);
  }
  /** `above`: both on the canvas over a full screen that covers the board, one on the other. `behind: false`: this play never draws behind the
   *  minions, so that canvas is left alone: with anything mounted on it, even an empty box, it is cleared and shown again every frame
   *  (R-PERF-FX-UNDER-IDLE-01). */
  mount(scale: number, above = false, behind = true): void {
    this.overBox.scale.set(scale);
    this.underBox.scale.set(scale);
    this.offs = above ? [pixiFx.mountLayer(this.underBox, 'above'), pixiFx.mountLayer(this.overBox, 'above')] : [pixiFx.mountLayer(this.overBox)];
    if (!above && behind) this.offs.push(pixiFx.mountLayer(this.underBox, 'under'));
  }
  /** Bring what is in front of the minions over the card in the player's hand (it is held above the usual canvas), or put it back. */
  lift(up: boolean): void {
    if (this.offs.length === 0) return;
    this.offs[0]!();
    this.offs[0] = up ? pixiFx.mountLayer(this.overBox, 'above') : pixiFx.mountLayer(this.overBox);
  }
  unmount(): void {
    for (const off of this.offs) off();
    this.offs = [];
    this.over.clear(); this.under.clear();
  }
  destroy(): void { this.over.destroy(); this.under.destroy(); this.overBox.destroy(); this.underBox.destroy(); }
}

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The cards a move holds, with how many. A held card keeps the picture it has while it changes size; the last move to end
 *  lets go, and it is painted sharp again once. */
const held = new Map<HTMLElement, number>();
function hold(el: HTMLElement, by: 1 | -1): void {
  const n = (held.get(el) ?? 0) + by;
  if (n > 0) { held.set(el, n); el.style.willChange = 'transform'; } else { held.delete(el); el.style.willChange = ''; }
}
/** A move the fire adds to a card, on top of whatever else moves it. It uses `scale` and `translate`, never `transform`: the
 *  compositor runs those alone, so the card is not painted again at every size (an additive `transform` was, and it stalled). */
export function moveCard(el: Element | null, frames: Keyframe[], ms: number, speed: number, fill: FillMode = 'none'): Animation | null {
  if (!el || prefersReducedMotion() || typeof (el as HTMLElement).animate !== 'function') return null;
  try {
    const a = (el as HTMLElement).animate(frames, { duration: ms / speed, easing: 'linear', fill });
    noteMove(el, a, frames[0]);
    hold(el as HTMLElement, 1);
    const off = (): void => { a.onfinish = a.oncancel = null; hold(el as HTMLElement, -1); };
    a.oncancel = off;
    if (fill === 'none') a.onfinish = off;
    return a;
  } catch { return null; }
}
