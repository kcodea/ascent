/**
 * THE NEXT OPEN HAND SLOT (R-FX-SPELL-LOOKS-01): the place just past the last card in hand, on the screen. A Lasso cast from hand throws its
 * rope from there, because that is where the stolen card arrives. `ahead`: how many cards are on their way to the slots before it.
 */
import { toScreen } from './stage';

/** The middle of a slot from the row as laid out: `lefts` of its cards, one card's width, and the row's own middle for an empty hand. */
export function openSlotX(lefts: readonly number[], w: number, mid: number, ahead: number): number {
  const n = lefts.length;
  if (n === 0) return mid + ahead * w * 0.89;
  const step = n > 1 ? (lefts[n - 1]! - lefts[0]!) / (n - 1) : w * 0.89; // cards in hand overlap by about a tenth
  return lefts[n - 1]! + w / 2 + step * (1 + ahead);
}

/** `uid`: the card that is coming. Read from the layout, so a hand that is still closing up, or a lifted card, does not move it. */
export function nextHandSlot(hand: readonly { uid: string }[], uid: string): { x: number; y: number } | null {
  const row = document.querySelector<HTMLElement>('.row.hand'), r = row?.getBoundingClientRect();
  if (!row || !r || r.width <= 0) return null;
  const cards = [...row.querySelectorAll<HTMLElement>(':scope > .card')], at = hand.findIndex((c) => c.uid === uid);
  const w = cards[0]?.offsetWidth ?? 0, box = cards[0]?.offsetParent?.getBoundingClientRect() ?? r;
  const ahead = Math.max(0, (at < 0 ? hand.length : at) - cards.length);
  if (!w) return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  return { x: Math.min(window.innerWidth - toScreen(w) / 2, box.left + toScreen(openSlotX(cards.map((c) => c.offsetLeft), w, 0, ahead))), y: r.top + r.height / 2 };
}
