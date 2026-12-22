import { WARD_BREAK_HOLD_MS, WARD_CLOSE_MS, WARD_HIT_MS, WARD_SEAT_MS } from './wardSnapClock';

/**
 * WARD SOUNDS (R-FX-WARD-SNAP-01): the concept page's own mix for the pick, cue for cue. "Soft seal" for a Ward arriving
 * (the owner: "soft seal is a good sound effect"), a whoosh for the shots that carry one, layered glass pops for a break.
 * `at` = ms from the effect's start at 1x. `gain` rides the category's fader. Pure data; `sfx.ts` plays it.
 */
export interface WardCue { clip: string; at: number; gain: number; rate: number }

const SEAL_LOW = 'fx/ward-seal1';
const SEAL = 'fx/ward-seal2';
const WHOOSH = 'fx/duos-drop-whoosh';
const POP = 'fx/glass-pop';
/** Each clip at the page's level 1: evens out how loud the files are, on this sound's fader (`shield` / `divineshieldbreak`). */
const LEVEL: Record<string, number> = { [SEAL_LOW]: 0.38, [SEAL]: 0.894, [WHOOSH]: 1.067, [POP]: 1.279 };
/** How far into each clip its loudest moment is (ms). A cue that must LAND on a moment starts this much early. */
const PEAK: Record<string, number> = { [SEAL_LOW]: 180, [SEAL]: 60 };

const starts = (clip: string, at: number, level: number, rate = 1): WardCue => ({ clip, at, gain: level * LEVEL[clip]!, rate });
const lands = (clip: string, at: number, level: number, rate = 1): WardCue => ({ clip, at: at - PEAK[clip]! / rate, gain: level * LEVEL[clip]!, rate });

/** A Ward arriving: the light lands, the shell closes, the ring seats. */
export function wardGainMix(given: boolean, resilient: boolean): WardCue[] {
  const low = resilient ? 0.86 : 1;
  return [
    starts(SEAL, WARD_HIT_MS, given ? 0.7 : 0.6, 0.78 * low),
    lands(SEAL, WARD_CLOSE_MS, 0.7, low),
    lands(SEAL_LOW, WARD_SEAT_MS, given ? 1.4 : 1.45, 1.06 * low),
    lands(SEAL, WARD_SEAT_MS, given ? 1.25 : 1.3, 0.55 * low),
  ];
}
/** The shots on their way, from the moment they leave the giver. */
export const WARD_WHOOSH_MIX: readonly WardCue[] = [starts(WHOOSH, 110, 0.45, 1.5)];
/** A Ward bursting: a tick as it is hit, then the pop and a deeper one under it. */
export const WARD_BREAK_MIX: readonly WardCue[] = [starts(POP, 0, 0.55, 1.5), starts(POP, WARD_BREAK_HOLD_MS, 1.25), starts(POP, WARD_BREAK_HOLD_MS, 0.85, 0.62)];
/** A Resilient Ward losing its orange layer. */
export const WARD_CRACK_MIX: readonly WardCue[] = [starts(POP, 0, 0.9, 1.2)];

/** Several Wards inside this long (real ms) are one group... */
export const WARD_GROUP_MS = 250;
/** ...and only its first sound, or its first two when one minion gives them, are heard. The second is quieter. */
export const wardGroupLevel = (nth: number, given: boolean): number => (nth === 0 ? 1 : nth === 1 && given ? 0.7 : 0);
