/**
 * WHO IS MOVING A CARD (R-FX-CARD-FOLLOW-01). An effect that makes a card swell or flinch already draws that swell in its own picture, so
 * when it asks where the card is (`cardFollow.ts`) its own move has to be left out. A card can wear several moves at once and the newest
 * one with a property wins it, as in the browser: this keeps that order, per card.
 */
export type MoveProp = 'translate' | 'rotate' | 'scale';
interface Move { a: Animation; frame: Keyframe }
const worn = new WeakMap<Element, Move[]>();
const runs = (a: Animation): boolean => (a.playState === 'finished' ? a.effect?.getTiming().fill !== 'none' : a.playState !== 'idle');

/** A card has just been given this move. `frame`: any of its keyframes, for which properties it has. */
export function noteMove(el: Element, a: Animation, frame: Keyframe | undefined): void {
  if (!frame) return;
  const l = (worn.get(el) ?? []).filter((m) => runs(m.a));
  l.push({ a, frame });
  worn.set(el, l);
}
/** The move that has this property of the card right now, or null. */
export function moveOn(el: Element, prop: MoveProp): Animation | null {
  const l = worn.get(el);
  if (l) for (let i = l.length - 1; i >= 0; i--) if (prop in l[i]!.frame && runs(l[i]!.a)) return l[i]!.a;
  return null;
}
