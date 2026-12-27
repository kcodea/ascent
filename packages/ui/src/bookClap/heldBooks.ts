/** The copies of Front to Back you hold, on screen now: each takes the improvement every cast makes (R-FX-FRONT-TO-BACK-01). */
import { handCardElement } from '../handBuffFx';
import { useGame } from '../store';
import { isFrontToBack } from './bookTiming';

export const heldBooks = (): (HTMLElement | null)[] => useGame.getState().run.hand.filter((c) => isFrontToBack(c.cardId)).map((c) => handCardElement(c.uid));
