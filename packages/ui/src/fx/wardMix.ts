import { WARD_BREAK_HOLD_MS, WARD_GROWN_MS, WARD_HIT_MS, WARD_RIM_MEET_MS, WARD_SEAT_MS } from './wardSnapClock';

/**
 * WARD SOUNDS (R-FX-WARD-SNAP-01), cue for cue from the concept page the owner approved. Two mixes are kept whole:
 * "todayPlus" (the game's own two Ward clips lead, everything else sits under them) and "softSeal". WARD_MIX picks the one
 * the game plays; nothing else has to change to swap them.
 * `at` = ms from the effect's start at 1x. Pure data; `sfx.ts` plays it.
 */
export type WardMixName = 'todayPlus' | 'softSeal';
export const WARD_MIX: WardMixName = 'todayPlus';

export interface WardCue {
  clip: string;
  at: number;
  /** Rides the sound's own fader. */
  gain: number;
  rate: number;
  /** Real ms from the clip's start to its loudest moment, for a cue that must LAND on `at`: it starts this much early, and
   *  when there is no room for that (a Ward that forms where it stands, a fast fight) it starts part way in. */
  lead: number;
}

const GAIN = 'shieldgain';
const BREAK = 'divineshieldbreak';
const SEAL_LOW = 'fx/ward-seal1';
const SEAL = 'fx/ward-seal2';
const WHOOSH = 'fx/duos-drop-whoosh';
const POP = 'fx/glass-pop';
/** Each clip at the page's level 1: evens out how loud the files are, on this sound's fader (`shield` / `divineshieldbreak`). */
const LEVEL: Record<string, number> = { [GAIN]: 1.842, [BREAK]: 1.11, [SEAL_LOW]: 0.38, [SEAL]: 0.894, [WHOOSH]: 1.067, [POP]: 1.279 };
/** How far into each clip its loudest moment is (ms). */
const PEAK: Record<string, number> = { [GAIN]: 540, [SEAL_LOW]: 180, [SEAL]: 60 };

const starts = (clip: string, at: number, level: number, rate = 1): WardCue => ({ clip, at, gain: level * LEVEL[clip]!, rate, lead: 0 });
const lands = (clip: string, at: number, level: number, rate = 1): WardCue => ({ clip, at, gain: level * LEVEL[clip]!, rate, lead: PEAK[clip]! / rate });

interface WardMix {
  /** A Ward arriving. `second`: the second of two that one minion gives at once. */
  gain(given: boolean, resilient: boolean, second: boolean): WardCue[];
  /** A Ward a minion gives itself (R-FX-WARD-OWN-01): quieter, and it lands as the two lights meet. */
  own: readonly WardCue[];
  /** The shots on their way, from the moment they leave the giver. */
  whoosh: readonly WardCue[];
  /** A Ward bursting. */
  break: readonly WardCue[];
  /** A Resilient Ward losing its orange layer. */
  crack: readonly WardCue[];
}

/** Brings the page's level down so the game's own Ward sound is as loud here as it has always been. */
const T = 1 / (0.95 * LEVEL[GAIN]!);

export const WARD_MIXES: Record<WardMixName, WardMix> = {
  todayPlus: {
    gain: (given, resilient, second) => {
      const r = resilient ? 0.88 : 1;
      return [
        lands(GAIN, WARD_SEAT_MS, (second ? 0.57 : 0.95) * T, given ? 1 : r),
        starts(SEAL, WARD_HIT_MS, (given ? 0.3 : 0.28) * T, 0.78 * r),
        lands(SEAL_LOW, WARD_SEAT_MS, 0.5 * T, 1.06 * r),
        lands(SEAL, WARD_SEAT_MS, 0.4 * T, 0.55 * r),
      ];
    },
    own: [lands(GAIN, WARD_RIM_MEET_MS, 0.5 * T)],
    whoosh: [starts(WHOOSH, 110, 0.28 * T, 1.5)],
    break: [starts(BREAK, WARD_BREAK_HOLD_MS, 0.95), starts(POP, WARD_BREAK_HOLD_MS, 0.45, 0.62), starts(POP, 0, 0.25, 1.5)],
    crack: [starts(BREAK, 0, 0.8, 1.12), starts(POP, 0, 0.35, 1.2)],
  },
  softSeal: {
    gain: (given, resilient) => {
      const r = resilient ? 0.86 : 1;
      return [
        starts(SEAL, WARD_HIT_MS, given ? 0.7 : 0.6, 0.78 * r),
        lands(SEAL, WARD_GROWN_MS, 0.45, r),
        lands(SEAL_LOW, WARD_SEAT_MS, given ? 1.4 : 1.45, 1.06 * r),
        lands(SEAL, WARD_SEAT_MS, given ? 1.25 : 1.3, 0.55 * r),
      ];
    },
    own: [starts(SEAL, 0, 0.22, 0.9), lands(SEAL_LOW, WARD_RIM_MEET_MS, 0.75, 1.1)],
    whoosh: [starts(WHOOSH, 110, 0.45, 1.5)],
    break: [starts(POP, 0, 0.55, 1.5), starts(POP, WARD_BREAK_HOLD_MS, 1.25), starts(POP, WARD_BREAK_HOLD_MS, 0.85, 0.62)],
    crack: [starts(POP, 0, 0.9, 1.2)],
  },
};

/** Several Wards inside this long (real ms) are one group... */
export const WARD_GROUP_MS = 250;
/** ...and only its first sound, or its first two when one minion gives them, are heard. The second is quieter. */
export const wardGroupLevel = (nth: number, given: boolean): number => (nth === 0 ? 1 : nth === 1 && given ? 0.7 : 0);
