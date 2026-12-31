import { isCardOrFork } from '@game/core';
/**
 * TANKERCHIEF'S GOLD RUSH (R-TANKERCHIEF-GOLD-01, owner 2026-12-31): what the clocks need to know, with nothing drawn behind it. A quick
 * rush of golden light goes up through his own art, from the bottom to the top, and his numbers go up as it gets there. All ms at 1x.
 */
export const TANKERCHIEF_ID = 'dw3_tankerchief';
/** Tankerchief or his Season 1 fork. */
export const isTankerchief = (cardId: string | null | undefined): boolean => isCardOrFork(cardId, TANKERCHIEF_ID);

/** Time 0: the light leaves the bottom of his art. `top`: it is at the top and his numbers go up. `fade`: it starts to go out. `end`: gone.
 *  `gap`: triggers closer together than this share one rush. */
export const GOLD = { top: 230, fade: 380, end: 520, gap: 240 } as const;

/** How far up his art the light has come: -1 is the bottom of the frame's opening, 1 the top. */
export const frontAt = (u: number): number => (u < GOLD.top ? -1.12 + 2.24 * Math.pow(Math.max(0, u) / GOLD.top, 1.08) : 1.12 + (u - GOLD.top) * 0.0098);
const smooth = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export const lightAt = (u: number): number => (u <= 0 || u >= GOLD.end ? 0 : 1 - smooth(GOLD.fade, GOLD.end, u));
/** He swells a little with it, and settles after. */
export const swellAt = (u: number): number => {
  if (u <= 0) return 1;
  if (u >= GOLD.top) return 1 + 0.055 * Math.exp(-(u - GOLD.top) * 0.011);
  const t = u / GOLD.top;
  return 1 + 0.055 * (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
};

/** The moments (ms) the light is to reach the top on one card. A new one too close to one already coming shares that rush: a fast
 *  chain of triggers is a few whole rushes, never a pile. */
export function addTop(tops: readonly number[], at: number): number[] {
  if (tops.some((t) => Math.abs(t - at) < GOLD.gap)) return [...tops];
  return [...tops, at].sort((a, b) => a - b);
}
/** Which rush is on the card at `t`, as ms since it left the bottom (below 0: none yet), and whether any light is still to come. */
export function rushAt(tops: readonly number[], t: number): { u: number; over: boolean } {
  let u = -1;
  for (const top of tops) if (t >= top - GOLD.top) u = t - (top - GOLD.top);
  return { u, over: tops.every((top) => t - (top - GOLD.top) >= GOLD.end) };
}
/** When the light reaches the top (ms from now): as the gains that set it off land, and never before it has had time to rise. */
export const topFor = (lands: readonly number[], speed = 1): number => Math.max(GOLD.top / speed, ...lands);
