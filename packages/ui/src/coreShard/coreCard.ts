/**
 * WHAT A SHARD SHOWS AFTER IT IS IN (R-FX-CORE-GIFTS-01), on the cards themselves. THE CORE LEARNS IT: a Pulse, Battle or Ember Shard's sign and
 * its new number stand over the Core for a moment and sink into it. OUT OF THE CORE: the card a Frothing or Spellbound Shard gave comes up out of
 * the Core and goes to your hand. IT GROWS: a Giant Shard, its neighbours slide aside. Compositor-only, and nothing shakes.
 */
import { mechMedallionSrc } from '../mechMedallion';
import { moveCard } from '../felFire/fireStage';
import { rise } from '../tribeBuff/looks/core';
import { toStage } from '../stage';
import { SHARD } from './coreShardDraw';

export interface Learned { mech: 'endTurn' | 'rally' | 'echo'; name: string; gain: string }
export const LEARN = { from: SHARD.land + 40, ms: 1150 } as const;
export function playLearned(card: Element, w: Learned, wait: number): void {
  const src = mechMedallionSrc(w.mech);
  if (typeof (card as HTMLElement).animate !== 'function' || !src) return;
  const el = document.createElement('span'), pic = document.createElement('img'), text = document.createElement('b'), n = document.createElement('i');
  el.className = 'corelearn'; el.setAttribute('aria-hidden', 'true');
  pic.src = src; pic.alt = ''; text.textContent = w.name; n.textContent = w.gain;
  el.append(pic, text, n);
  card.appendChild(el);
  setTimeout(() => { if (el.isConnected) card.classList.add('learning'); }, wait + LEARN.from); // over its neighbours while it shows
  const at = (o: number, y: number, s: number, offset: number, easing = 'ease-in-out'): Keyframe => ({ opacity: o, transform: `translate(-50%, ${y}%) scale(${s})`, offset, easing });
  const a = el.animate([at(0, 95, 0.5, 0, 'cubic-bezier(.2,.8,.3,1)'), at(1, 40, 1, 0.26), at(1, 36, 1, 0.68, 'ease-in'), at(0.9, 110, 0.55, 0.94), at(0, 125, 0.4, 1)], { duration: LEARN.ms, delay: wait + LEARN.from, fill: 'both' });
  a.onfinish = a.oncancel = () => { el.remove(); if (!card.querySelector('.corelearn')) card.classList.remove('learning'); };
}

/** The card in the hand waits out of sight, comes up out of the Core as the Shard is in, turns up for a beat, and goes home. */
export const OUT = { up: 260, stay: 240, home: 400 } as const;
export function playOutOfCore(card: HTMLElement, core: Element, nth = 0): boolean {
  const to = card.getBoundingClientRect(), from = core.getBoundingClientRect();
  if (!(to.width > 0) || !(from.width > 0) || typeof card.animate !== 'function') return false;
  const x = toStage(from.left + from.width / 2 - to.left - to.width / 2), y = toStage(from.top + from.height / 2 - to.top - to.height / 2), up = y - toStage(from.height * 0.42);
  const wait = SHARD.land + nth * 160, ms = wait + OUT.up + OUT.stay + OUT.home, k = (t: number): number => t / ms;
  const at = (o: number, X: number, Y: number, s: number, offset: number, easing = 'linear'): Keyframe => ({ opacity: o, translate: `${X.toFixed(1)}px ${Y.toFixed(1)}px`, scale: `${s}`, offset, easing });
  for (const a of card.getAnimations()) if ((a as { animationName?: string }).animationName === 'handpop') a.finish();
  card.classList.add('fromcore');
  const a = card.animate([at(0, x, y, 0.3, 0), at(0, x, y, 0.3, k(wait), 'cubic-bezier(.2,.8,.3,1)'), at(1, x, up, 0.8, k(wait + OUT.up)), at(1, x, up - 4, 0.82, k(wait + OUT.up + OUT.stay), 'cubic-bezier(.5,0,.25,1)'), at(1, 0, 0, 1, 1)], { duration: ms });
  a.onfinish = a.oncancel = () => card.classList.remove('fromcore');
  return true;
}

/** A Giant Shard: how much bigger the Core is, `b` ms after the Shard is in. */
export const GROW = { ms: 1150, by: 0.3 } as const;
export const grown = (b: number): number => 1 + GROW.by * rise(b, GROW.ms, 0.36);
/** Its neighbours make room and come back. `w`: a card's width on screen. */
export function makeRoom(card: Element, w: number): void {
  const cards = [...(card.closest('.row')?.querySelectorAll('.card') ?? [])], i = cards.indexOf(card), n = Math.round(GROW.ms / 16);
  cards.forEach((c, j) => {
    if (j === i || i < 0) return;
    const far = toStage(w * 0.2) * Math.sign(j - i) / (Math.abs(j - i) > 1 ? 1.35 : 1);
    moveCard(c, Array.from({ length: n + 1 }, (_, q): Keyframe => ({ translate: `${(far * rise((GROW.ms * q) / n, GROW.ms, 0.36)).toFixed(2)}px 0px` })), GROW.ms, 1);
  });
}
