/** WHERE A SPELL BUFF COMES FROM, on screen: a card, a rune's badge, the hero's power or the Equipment slot (R-SPELL-EDGE-FIRE-01). */
import { SEASON1_FORK_PREFIX } from '@game/core';
import { EQUIPMENT_FX_ANCHOR, HERO_FX_ANCHOR, RUNE_FX_ANCHOR } from '@game/sim';
import { runeNodeEl } from '../heroSlotRune';

/** The hero's own power button (not the second power, not the Equipment). */
export const heroPowerEl = (): HTMLElement | null =>
  document.querySelector<HTMLElement>('.statusbar .heropanel:not(.heropanel2):not(.equipslot) .heropowerbtn') ?? document.querySelector<HTMLElement>('.statusbar .heropowerbtn');

/** `by`: a card's uid, or one of the sim's anchors. Null when it is not on screen. */
export function spellBuffSourceEl(by: string | undefined): HTMLElement | null {
  if (!by || typeof document === 'undefined') return null;
  if (by === EQUIPMENT_FX_ANCHOR) return document.querySelector<HTMLElement>('.equipslot .heropowerbtn');
  if (by === HERO_FX_ANCHOR) return heroPowerEl();
  if (by.startsWith(RUNE_FX_ANCHOR)) { const id = by.slice(RUNE_FX_ANCHOR.length); return runeNodeEl(id) ?? runeNodeEl(SEASON1_FORK_PREFIX + id); }
  return document.querySelector<HTMLElement>(`[data-uid="${by}"]`);
}
