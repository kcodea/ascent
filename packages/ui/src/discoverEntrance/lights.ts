/** Playing the Discover's lights (R-DISCOVER-ENTER-01). How they look: `moveFx/discoverLook.ts`. Where they leave from: `lightSource.ts`. */
import { LIGHT_MS } from '../moveFx/discoverMoves';
import { playLook } from '../moveFx/moveFx';
import type { LightSource } from './lightSource';

/** One option: its middle and its size (screen px), and when its light leaves (ms from now; past, if the page was slow). */
export interface LightHome { x: number; y: number; w: number; h: number; at: number }

/** A card's box in the sketch. */
const CARD_W = 180, CARD_H = 216;
/** A whole card with its text: the rings stay smaller, so they don't run into the card beside it. */
const TALL = 0.82;

/** One light to each option, in the order given, with the same gap between each. Returns what stops them. */
export function playLights(from: LightSource, to: readonly LightHome[], o: { speed: number; strength: number; flyMs: number }): (() => void)[] {
  const first = to[0];
  if (!first) return [];
  // Times on the look's own clock, whose light always takes LIGHT_MS.
  const speed = o.speed * (LIGHT_MS / Math.max(1, o.flyMs)), gap = to.length > 1 ? ((to[to.length - 1]!.at - first.at) / (to.length - 1)) * speed : 0;
  const call = { speed, intensity: o.strength, wait: Math.max(0, first.at) * speed, into: Math.max(0, -first.at) * speed };
  return [
    playLook('discover-source', { ...call, to: [from], wait: 0, into: 0 }),
    playLook('discover-light', { ...call, from, gap, to: to.map((h) => ({ x: h.x, y: h.y, k: Math.min(h.w / CARD_W, h.h / CARD_H) * (h.h > h.w * 1.5 ? TALL : 1) })) }),
  ].filter((stop): stop is () => void => stop !== null);
}
