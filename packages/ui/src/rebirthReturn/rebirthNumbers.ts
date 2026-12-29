/** The numbers a body comes back from a Rebirth with, put on its hidden card so its picture can be painted before it is there. */
import { CARD_INDEX } from '@game/content';
import { statFit, formatStat } from '../formatStat';
import { tierOf } from '../choreo/statMilestones';
import { publicArt } from '../phoneArt';

/** Adds the two badges beside the card's own, each marked `data-reborn`. Returns what takes them off again. */
export function wearNumbers(card: Element, back: { attack: number; health: number }): () => void {
  const added: Element[] = [];
  for (const [short, stat] of [['atk', 'attack'], ['hp', 'health']] as const) {
    const was = card.querySelector(`.badge.${short}:not([data-reborn])`);
    if (!was) continue;
    const b = was.cloneNode(true) as HTMLElement, tier = tierOf(stat, back[stat]), text = formatStat(back[stat]), value = b.querySelector<HTMLElement>('.value');
    b.setAttribute('data-reborn', ''); b.setAttribute('data-milestone', String(tier));
    if (stat === 'health') { // it comes back unhurt: green when it is over its printed Health
      const base = (CARD_INDEX[card.closest('[data-card]')?.getAttribute('data-card') ?? '']?.health ?? Infinity) * (card.classList.contains('golden') ? 2 : 1);
      b.classList.remove('down');
      b.classList.toggle('up', back.health > base);
    }
    if (value) { value.textContent = text; value.setAttribute('data-fit', String(statFit(text))); }
    const ring = b.querySelector<HTMLImageElement>('.msframe');
    if (tier < 1) for (const x of b.querySelectorAll('.msframe, .mstint, .msglow')) x.remove();
    else if (ring && was.getAttribute('data-milestone') !== String(tier)) ring.src = publicArt(`frames/milestone-${short}-${tier}.webp`);
    was.after(b);
    added.push(b);
  }
  return () => { for (const b of added) b.remove(); };
}
