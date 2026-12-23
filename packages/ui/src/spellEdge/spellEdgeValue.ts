/** WHAT NUMBER STANDS ON A SPELL: the value it prints, once the buff is in it. Pure. */
import { spellDisplayText } from '@game/sim';
import type { Pair } from './spellEdgeNumber';

const PAIR = /\+(\d+)\/\+(\d+)/g;
const ONE = /\+(\d+) (Attack|Health)/g;
/** Every stat grant a text prints, in order. */
export function grantsIn(text: string): Pair[] {
  const at: [number, Pair][] = [];
  for (const m of text.matchAll(PAIR)) at.push([m.index, { attack: Number(m[1]), health: Number(m[2]) }]);
  for (const m of text.matchAll(ONE)) at.push([m.index, m[2] === 'Attack' ? { attack: Number(m[1]) } : { health: Number(m[1]) }]);
  return at.sort((a, b) => a[0] - b[0]).map(([, p]) => p);
}
const less = (a: number | undefined, b: number | undefined): number => (a ?? 0) - (b ?? 0);
/** Which of a spell's printed grants a gain moves (it can print a flat one first). -1: none that reads as a number. */
export function movedBy(cardId: string, gain: { attack: number; health: number }): number {
  const a = grantsIn(plain(spellDisplayText(cardId, 0, 0, 0))), b = grantsIn(plain(spellDisplayText(cardId, gain.attack, 0, gain.health)));
  for (let i = 0; i < b.length; i++) {
    if (less(b[i]!.attack, a[i]?.attack) > 0 || less(b[i]!.health, a[i]?.health) > 0) return i;
  }
  return -1;
}
const plain = (s: string): string => s.replace(/\*\*|\[\[|\]\]|[{}]/g, '');

/** `printed`: the text on the card now, which already has the gain in it (live text, in every phase). */
export function spellValue(cardId: string, printed: string, gain: { attack: number; health: number }): Pair {
  const now = grantsIn(printed)[movedBy(cardId, gain)];
  if (!now) return { attack: gain.attack, health: gain.health };
  return now;
}
