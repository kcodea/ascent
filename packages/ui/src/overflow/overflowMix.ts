/**
 * "GRAVE MAGIC" (R-SQUATIMUS-WRAITHS-01, owner 2026-12-20): the sound of an Overflow. [ms at 1x from the leap, clip, level, rate, seconds
 * into the clip, seconds of the clip played, fade out ms]. One cue as the bodies come apart, one as the magic is all in; then Squatimus's
 * slam and its hum (a softer pair for a second slam), or for a card that picks, or buffs only itself, the hum alone as the buff lands.
 * A clip whose loudest moment comes late starts early, so each is HEARD on its moment: the first at 60, the slams at 620 and 710, their
 * hum 60 later. No whoosh and no breath, on purpose.
 *
 * Every level is the approved mix times one number: change them together.
 */
import type { CutCue } from '../cleanCut/cutSound';
import type { Settled } from './payoff';
import { OVERFLOW } from './overflowTiming';

const L = 0.62;
const OPENING: readonly CutCue[] = [
  [-288, 'fx/ancient-tendril-death-launch', 0.167 * L, 1.15, 0, 0.805, 280],
  [600, 'fx/ancient-tendril-genesis-hit', 0.159 * L, 1, 0, 1.6, 60],
];
/** The slam and its hum, for a slam at 620, and the second one's, for 710. */
const SLAM: readonly CutCue[] = [
  [334, 'fx/ancient-slam', 0.149 * L, 1.05, 0, 1.6, 60],
  [300, 'undeadaurabuff', 0.344 * L, 1, 0, 1.2, 60],
];
const AGAIN: readonly CutCue[] = [
  [438, 'fx/ancient-slam', 0.1086 * L, 1.1025, 0, 1.6, 60],
  [408, 'undeadaurabuff', 0.2407 * L, 1.05, 0, 1.2, 60],
];
/** The hum's loudest moment, ms into the clip. */
const HUM_PEAK = 380;
const hum = (at: number, level: number, rate: number): CutCue => [Math.round(at - HUM_PEAK / rate), 'undeadaurabuff', level * L, rate, 0, 1.2, 60];
const later = (c: CutCue, ms: number): CutCue => [c[0] + ms, c[1], c[2], c[3], c[4], c[5], c[6]] as CutCue;

export function graveMix(s: Settled): CutCue[] {
  const out: CutCue[] = [...OPENING], [first, second] = s.slams;
  if (first) out.push(...SLAM.map((c) => later(c, first.at - OVERFLOW.slam)));
  if (second) out.push(...AGAIN.map((c) => later(c, second.at - OVERFLOW.slam - OVERFLOW.step)));
  // A card on its own hums on each payout; beside another one, only once and softly.
  const lone = s.slams.length === 0 ? s.payers[0]?.uid : undefined;
  let n = 0;
  for (const a of s.own) {
    if (a.uid === lone) out.push(hum(a.at + (a.kind === 'self' ? 0 : 140), a.lead ? 0.344 : 0.2407, a.lead ? 1 : 1.05));
    else if (a.lead) out.push(hum(a.at + (a.kind === 'self' ? 0 : OVERFLOW.send), 0.179, n++ % 2 ? 1.12 : 0.95));
  }
  return out;
}
