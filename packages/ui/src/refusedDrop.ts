import { reduce, type Action, type RunState } from '@game/sim';

/**
 * A REFUSED BUY OR PLAY (R-REFUSED-DROP-01, owner 2027-01-01): the card glides home, gives a small shake of the head and
 * the deny sound plays. When more Gold would have bought it, the Gold counter also glows red for a moment. No message.
 */
export const REFUSED_DROP = { glideMs: 160, shakePx: 3, shakeMs: 300, goldMs: 600 } as const;

/**
 * Was Gold the ONLY thing in the way? Asked of the run's own rules (the same buy, with plenty of Gold), so no price,
 * discount or hand limit is repeated here. Called once, on a refusal.
 */
export function refusedForGold(run: RunState, buy: Extract<Action, { type: 'buy' }>): boolean {
  const asIs: RunState = { ...run }; // copies: `reduce` may note an effect marker on the run it is given
  if (reduce(asIs, buy) !== asIs) return false;
  const rich: RunState = { ...run, embers: run.embers + 1000 };
  return reduce(rich, buy) !== rich;
}

/** The shake at `p` (0..1) of its time, as sideways px: three swings that die away, starting and ending at rest. */
export const shakeAt = (p: number, px: number): number => (p <= 0 || p >= 1 ? 0 : Math.sin(p * Math.PI * 6) * px * (1 - p));

/** The shake as sideways px at even steps. */
export function shakeSteps(px: number, steps = 24): number[] {
  return Array.from({ length: steps + 1 }, (_, i) => shakeAt(i / steps, px));
}

/** Shake the card in its slot, once it is home. `translate` is its own property, so the row's `transform` slides are untouched. */
export function shakeRefused(uid: string): void {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const el = document.querySelector<HTMLElement>(`.row .card[data-uid="${CSS.escape(uid)}"]`);
  el?.animate?.(shakeSteps(REFUSED_DROP.shakePx).map((x) => ({ translate: `${x.toFixed(2)}px 0` })), { duration: REFUSED_DROP.shakeMs });
}

/** One red glow: `el` is a still red shadow and only its opacity moves, so nothing is repainted per frame. */
export function glowShort(el: HTMLElement | null): void {
  if (!el?.animate) return;
  el.getAnimations().forEach((a) => a.cancel()); // a second refusal starts it again
  el.animate([{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], { duration: REFUSED_DROP.goldMs, easing: 'ease-out' });
}

/** The Gold counter's red glow. */
export const glowGoldShort = (): void => glowShort(document.querySelector<HTMLElement>('.goldpill-short'));
