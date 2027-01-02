/** What the Core's gifts sound like (R-FX-CORE-GIFTS-01): the first mix of each concept, at the level its page played it. In this folder so the
 *  clips count as the Core's own (`CARD_FX_CLIPS`): a phone decodes them only for a table with a Core. */
import type { TribeCue } from '../tribeBuff/tribeMix';

/** Ms from the play's start, clip, level, rate. */
const raw = (ms: number, clip: string, gain: number, rate = 1): TribeCue => ['start', ms, clip, gain, rate, 0, 0];
export const CORE_GIFT_MIX = {
  coreWave: [raw(150, 'fx/sonic-whoomp', 0.4), raw(260, 'fx/rune-buff-trail-impact', 0.35), raw(440, 'fx/rune-buff-trail-impact', 0.3, 1.1)],
  coreRally: [raw(0, 'fx/sonic-whoomp', 0.42, 1.1), raw(270, 'fx/rune-buff-trail-impact', 0.42)],
  coreEcho: [raw(0, 'fx/reaping-orb', 0.35), raw(170, 'fx/evolve-whoosh', 0.4, 0.95), raw(560, 'fx/rune-buff-trail-impact', 0.5, 0.92)],
  coreGlass: [raw(20, 'fx/multicast-shimmer', 0.35), raw(340, 'fx/evolve-whoosh', 0.36, 1.1), raw(530, 'fx/rune-buff-trail-impact', 0.44)],
  coreMirror: [raw(110, 'fx/multicast-shimmer', 0.35), raw(380, 'fx/evolve-whoosh', 0.34, 1.15), raw(560, 'fx/rune-buff-trail-impact', 0.4, 1.08)],
  coreGiant: [raw(0, 'fx/evolve-charge', 0.32, 0.85), raw(160, 'fx/evolve-whoosh', 0.4, 0.8), raw(330, 'fx/sonic-whoomp', 0.5, 0.8)],
  coreBorn: [raw(0, 'fx/multicast-shimmer', 0.35, 1.1), raw(380, 'fx/glass-pop', 0.5, 0.95), raw(385, 'fx/rune-buff-trail-impact', 0.4, 1.05)],
};
