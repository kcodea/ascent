/**
 * THE AWAKENED CORE WEARS ITS AWAKENING (owner 2026-12-26: "the awakened version doesnt even show right now"): its
 * picture and its name, on every surface, because `Card` itself asks here. On the Shop board the change plays as an
 * Evolve: the card lifts, flips and lands as the new form (the same scene a minion's Evolve plays).
 */
import { useLayoutEffect, useState } from 'react';
import { CORE_AWAKENING_INDEX } from '@game/content';
import type { CardView } from './Card';
import { questArt } from './art';
import { playEvolve } from './questFx/questFx';

export const coreAwakeningArt = (id: string): string | undefined => questArt(`core_${id}`);

export function useCoreFace(card: CardView, uid: string | undefined, onBoard: boolean): CardView {
  const awake = card.core?.awake[0];
  const [shown, setShown] = useState(awake);
  useLayoutEffect(() => {
    if (awake === shown) return undefined;
    const el = awake && onBoard && uid ? document.querySelector<HTMLElement>(`.board-row .card[data-uid="${uid}"], .card[data-uid="${uid}"]`) : null;
    if (!el) { setShown(awake); return undefined; }
    const r = (el.querySelector<HTMLElement>('.archbox') ?? el).getBoundingClientRect();
    return playEvolve(uid!, el, { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width, h: r.height }, { from: 'nexuscore', onEdge: () => setShown(awake) });
  }, [awake]); // not `shown`: the play itself moves it
  if (!shown) return card;
  return { ...card, name: CORE_AWAKENING_INDEX[shown]?.name ?? card.name, artUrl: coreAwakeningArt(shown) ?? card.artUrl };
}
