/**
 * THE CARD IN THE PLAYER'S HAND RIGHT NOW (R-DRAG-LIVE-01). An effect may leave a COPY of a dragged card on screen, in its
 * own classes so it draws the same: a sold minion or a cast spell turning to light, a passed card in flight. A copy carries `data-copy`.
 * It comes first in the page, so plain `.dragcard` found the copy: a minion played within a second of a sale fell from where
 * the other one was sold. Look the held card up with this, never with `.dragcard`.
 */
export const LIVE_DRAG = '.dragcard:not([data-copy])';
