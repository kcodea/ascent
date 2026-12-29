/**
 * THE ECHO SKULL, when things happen (R-FX-ECHO-SKULL-01), in ms at 1x from the skull's first frame. The burst is
 * `ECHO_BURST_MS` (grimSkull/skullTiming.ts): everything that follows an Echo is timed to it.
 */
import { ECHO_BURST_MS } from '../grimSkull/skullTiming';

export const ECHO = {
  /** The skull bounces in. */
  pop: 320,
  /** The dying card starts to come apart in small holes: its picture takes over here, and the first hole shows at about 60. */
  melt: 25,
  /** What is left of it goes into the skull, holes and all: from, to. */
  pull: 272, gone: 456,
  /** Its Attack and Health fade: from, to. */
  numbers: 110, numbersGone: 260,
  burst: ECHO_BURST_MS,
  /** After the burst: how long the skull takes to come apart, the smoke ring to roll out, the curls and embers to go. */
  skullGone: 170, ring: 560, end: ECHO_BURST_MS + 660,
} as const;

/** How long the killing blow's number stays on a dying Echo minion, counted from the blow: read, then gone as the skull takes the card
 *  (the number stands in front of the skull). A minion that dies on its own attack goes home first, and its skull with it. */
export const echoNumberMs = (speed: number, attacker: boolean): number =>
  Math.round((attacker ? 340 / speed : 0) + 300 / Math.max(1, speed));
