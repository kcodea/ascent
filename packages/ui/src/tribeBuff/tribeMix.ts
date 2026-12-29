/**
 * THE TRIBE BUFFS, their sounds (R-TRIBE-BUFF-01): the first sound of each approved concept (2026-12-20), once per play however
 * many allies it reaches. `[from, ms at 1x, clip, level, rate, seconds into the clip, seconds of the clip played (0: to its end)]`:
 * a cue counts from the play's start, or (`hit`) from the moment the first ally is reached. Each starts early enough that what is
 * HEARD (the clip's first sound, or its loudest moment) is where the concept has it, and its level is the concept's.
 */
import type { TribeLook } from './tribeTiming';
import { CORE_GIFT_MIX } from '../coreShard/coreGiftMix';

export type TribeCue = readonly ['start' | 'hit', number, string, number, number, number, number];
/** clip → [first sound, loudest moment, loudness], as measured for the concepts. */
const CLIPS = {
  'fx/taunt-whoosh': [0, 0.34, 0.18], 'fx/evolve-land': [0, 0.02, 0.59], equipclang: [0.04, 0.04, 0.26], 'fx/ink-brush': [0, 0.28, 0.1],
  'fx/whoosh-03': [0.52, 0.68, 0.3], 'fx/ancient-tendril-time-launch': [0, 0, 0.24], 'fel-spike-echo-land': [0.02, 0.12, 0.2],
  'fx/evolve-whoosh': [0.14, 0.32, 0.3], 'fx/ancient-slam': [0.08, 0.3, 0.38], 'fx/pa-hit': [0, 0, 0.39], rubywhoosh: [0.12, 0.46, 0.79],
  'fx/sonic-thump': [0, 0.08, 0.33], 'fx/glass-sing': [0, 0.68, 0.28], 'fx/reaping-wind': [0.04, 0.48, 0.14], 'fx/rise-wisp': [0.04, 0.22, 0.15],
  'fx/flurry-whoosh': [0.04, 0.12, 0.31],
} as const;
const cue = (from: 'start' | 'hit', ms: number, clip: keyof typeof CLIPS, gain: number, rate = 1, sec = 0, onLoudest = false, page = 1): TribeCue => {
  const [first, loud, rms] = CLIPS[clip], lead = onLoudest ? loud : first, at = ms - (lead / rate) * 1000;
  // a cue on the play's start can not begin before it: the clip is entered part way in instead
  const into = from === 'start' && at < 0 ? (-at / 1000) * rate : 0;
  return [from, into > 0 ? 0 : at, clip, gain * page * Math.min(3.2, 0.17 / Math.max(0.02, rms)) * 0.62, rate, into, sec * rate];
};
export const TRIBE_MIX: Readonly<Record<TribeLook, readonly TribeCue[]>> = {
  dwarf: [cue('start', 40, 'equipclang', 0.2, 1.7, 0.3, true), cue('hit', 20, 'fx/evolve-land', 0.4, 1.2)],
  demon: [cue('start', 10, 'fx/ink-brush', 0.2, 1.1, 0.35, false, 1.87), cue('hit', 0, 'fx/evolve-land', 0.45, 0.9, 0, true, 1.87)],
  spirit: [cue('start', 0, 'fel-spike-echo-land', 0.08, 1.6, 0.35, false, 3.24), cue('start', 0, 'fx/whoosh-03', 0.12, 1.1, 0.7, false, 3.24), cue('hit', 0, 'fx/evolve-land', 0.4, 1.1, 0, true, 3.24)],
  mech: [cue('start', 40, 'fx/evolve-whoosh', 0.2, 1.4, 0.35), cue('hit', -5, 'equipclang', 0.13, 1.9, 0.2, true), cue('hit', 0, 'fx/evolve-land', 0.4, 1, 0, true)],
  neutral: [cue('start', 0, 'fx/ancient-tendril-time-launch', 0.08, 0.8, 0.5), cue('hit', 0, 'fx/evolve-land', 0.45, 1, 0, true)],
  paragon: [cue('hit', -60, 'fx/taunt-whoosh', 0.62, 1.15, 0.46, true, 0.63), cue('hit', 0, 'fx/pa-hit', 1.15, 0.9, 0, false, 0.63), cue('hit', 0, 'fx/ancient-slam', 0.3, 1.25, 0.4, false, 0.63)],
  uncoil: [cue('start', 0, 'rubywhoosh', 0.14, 1.2, 0.45, false, 2.47), cue('hit', 0, 'fx/sonic-thump', 0.16, 1.5, 0.35, false, 2.47), cue('hit', 0, 'fx/evolve-land', 0.42, 1, 0, true, 2.47), cue('hit', 60, 'fx/glass-sing', 0.1, 1.6, 0.4, true, 2.47)],
  softBreath: [cue('start', 0, 'fx/reaping-wind', 0.2, 0.8, 0.6), cue('hit', 0, 'fx/evolve-land', 0.4, 1, 0, true)],
  packRun: [cue('start', 20, 'fx/flurry-whoosh', 0.22, 1.5), cue('hit', 10, 'fx/evolve-land', 0.45, 1.1, 0, true)], // Mike's "Before" sound
  greenLights: [cue('start', 0, 'fx/rise-wisp', 0.16, 1.2, 0.4, false, 1.9), cue('hit', 0, 'fx/evolve-land', 0.45, 1.1, 0, true, 1.9)],
  emerge: [], // the Refresh plays its own
  soulDive: [cue('start', 0, 'fx/reaping-wind', 0.18, 0.7, 0.7, false, 2.6), cue('hit', 0, 'fx/evolve-land', 0.35, 0.8, 0, true, 2.6)], // Grave Fog's sound, about -26 dB
  ...CORE_GIFT_MIX,
};

/** Plays close together: each heard within `PILE_MS` of the ones before is softer, at most `PILE_MAX` are heard in that window, and
 *  two within `SAME_MS` are heard once. Pure: `recent` are the start times (ms) of the plays heard, newest last. */
export const PILE_MS = 700, PILE_MAX = 3, PILE_SOFT = 0.7, SAME_MS = 60;
export function tribeLevel(recent: readonly number[], now: number): number {
  const live = recent.filter((t) => now - t < PILE_MS);
  if (live.length >= PILE_MAX || (live.length && now - live[live.length - 1]! < SAME_MS)) return 0;
  return PILE_SOFT ** live.length;
}
