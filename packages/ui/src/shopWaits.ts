import { ancientOfferOpen, modalOpen } from '@game/sim';
import { useGame } from './store';

/**
 * A CHOICE IS WAITING, SO THE SHOP REFUSES THIS PRESS (R-SHOP-REFUSED-FX-01, Kevin 2027-01-02). The Shop's buttons play
 * their press effect on the click, before the run answers; each asks here first, and a press that will be refused plays
 * none of it (the Return button's shake is the answer). The handler is still called, so the refusal is still reported.
 *
 * `endTurn`: End Turn is allowed while only a target is being picked, so an open aim alone does not refuse it.
 */
export function shopWaits(press?: 'endTurn'): boolean {
  const { run } = useGame.getState();
  if (run.phase !== 'recruit') return false;
  return modalOpen(press === 'endTurn' ? { ...run, pendingTarget: undefined } : run) || ancientOfferOpen(run);
}
