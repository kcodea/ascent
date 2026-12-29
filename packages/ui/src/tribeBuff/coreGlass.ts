/**
 * THE MIRROR CORE'S FACE (R-FX-CORE-GIFTS-01): it turns to silver glass and shows who stands beside it, the wrong way round. After a Mirror
 * Shard both neighbours, one in each half; for the awakened copy, the one whose gain is copied. It lies inside the card's own picture window, so
 * it goes wherever the card goes and never covers a number. Only opacity and one transform move.
 */
import { GLASS } from './looks/core';

const FADE = 220, IN = 190;
const live = new Set<() => void>();
/** The minions beside `core` in its row, left then right. */
function beside(core: Element): (Element | null)[] {
  const row = core.closest('.row'), cards = row ? [...row.querySelectorAll('.card')] : [], me = core.matches('.card') ? core : core.querySelector('.card'), i = me ? cards.indexOf(me) : -1;
  return i < 0 ? [null, null] : [cards[i - 1] ?? null, cards[i + 1] ?? null];
}
function face(of: Element, side: '' | 'l' | 'r'): HTMLElement | null {
  const img = of.querySelector<HTMLImageElement>('.artimg');
  if (!img?.currentSrc) return null;
  const half = document.createElement('span'), pic = document.createElement('img');
  half.className = `cg-half ${side}`;
  pic.src = img.currentSrc; pic.alt = ''; pic.decoding = 'sync';
  pic.style.objectPosition = getComputedStyle(img).objectPosition;
  half.appendChild(pic);
  return half;
}
export function playCoreGlass(core: Element, kind: 'shard' | 'copy', to: readonly { el: Element | null; d: number }[], speed: number): void {
  const art = core.querySelector<HTMLElement>('.art');
  if (!art || typeof art.animate !== 'function') return;
  const [l, r] = beside(core), glass = document.createElement('span'), { on, off } = GLASS[kind], ms = off + FADE - on;
  glass.className = 'coreglass'; glass.setAttribute('aria-hidden', 'true');
  // a copy goes to the side `d`: it shows the minion on the other one
  const shown = kind === 'copy' ? [(to[0]?.d ?? 1) > 0 ? l : r] : [l, r].filter((c) => c);
  const halves = shown.map((c, i) => (c ? face(c, shown.length > 1 ? (i ? 'r' : 'l') : '') : null)).filter((h) => h !== null);
  if (!halves.length) return;
  const glint = document.createElement('i');
  glass.append(...halves, glint);
  if (halves.length > 1) glass.classList.add('two');
  art.appendChild(glass);
  const time = { duration: ms / speed, delay: on / speed, fill: 'both' as const };
  const a = glass.animate([{ opacity: 0 }, { opacity: 1, offset: IN / ms }, { opacity: 1, offset: 1 - FADE / ms }, { opacity: 0 }], time);
  glint.animate([{ transform: 'translateX(-130%)' }, { transform: 'translateX(-130%)', offset: 0.16 }, { transform: 'translateX(230%)', offset: 0.72 }, { transform: 'translateX(230%)' }], time);
  const end = (): void => { live.delete(end); a.onfinish = null; a.cancel(); glass.remove(); };
  a.onfinish = end;
  live.add(end);
}
export function clearCoreGlass(): void { for (const end of [...live]) end(); }
