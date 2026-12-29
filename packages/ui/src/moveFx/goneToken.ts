/** A copy of a card that has just left the Shop's row, where it stood, for an effect to play on (R-FX-COMBAT-LOOKS-01). Whoever asks takes it away. */
import { cardCentre, frameBox } from '../shardStream/cardCut';
import { stageHost, toStage, xToStage, yToStage } from '../stage';
import type { LookEnd } from './moveFx';

const SKETCH_CARD = 190;
/** `at`: the middle of its slot and its size, in screen px. Null when there is nothing to copy. */
export function goneToken(card: HTMLElement | null, at: { cx: number; cy: number; w: number; h: number } | undefined): LookEnd | null {
  if (!card || !at || typeof document === 'undefined') return null;
  const el = document.createElement('div'), body = card.cloneNode(true) as HTMLElement;
  for (const n of [body, ...body.querySelectorAll('[data-uid]')]) n.removeAttribute('data-uid');
  el.className = 'fodderghost';
  el.setAttribute('aria-hidden', 'true');
  Object.assign(el.style, { left: `${xToStage(at.cx - at.w / 2)}px`, top: `${yToStage(at.cy - at.h / 2)}px`, width: `${toStage(at.w)}px`, height: `${toStage(at.h)}px` });
  el.appendChild(body);
  stageHost().appendChild(el);
  const f = frameBox(body);
  if (!f) { el.remove(); return null; }
  return { ...cardCentre(f), still: { k: f.w / SKETCH_CARD, el } };
}
