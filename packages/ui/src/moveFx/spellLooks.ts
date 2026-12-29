/**
 * SPELLS AND RUBIES (R-FX-SPELL-LOOKS-01), as Mike picked them on the effects page, 2026-12-28. The moves, times and settings are his approved
 * list's; `over: 1` is his standing rule that what lands on a minion lands on its front. A ring, a band or a mist round the rim stays behind it:
 * in front it would run over its Attack and Health.
 */
import { type Look, look } from './look';
import { FLY, PATH, RIB } from './moveKit';

const CARD: [number, number] = [90, 108];
/** Half a spell card as it is held, its whole plate. */
export const SPENT: [number, number] = [132, 205];
/** The rope is tight at 610 and the card dissolves from 670: now it is gone, and leaves the Shop for the hand (`lassoHolds.ts`). */
export const LASSO_HIT = 820;
/** When a spell's own effect reaches the minion, so its number goes up then. By the spell's card id. */
export const SPELL_HIT: Readonly<Record<string, number>> = { greatpot: 340, w4_runebind: 320 };

export const SPELL_LOOKS = {
  // It plays on the one who casts, whoever the spell is for.
  'spell-cast': look('purple', CARD, [['core', 0, { s: 1.4 }], ['dip', 0, { amt: 0.04 }], ['mistring', 60, { far: 1.5, ms: 680 }]], { self: true }),
  // THE CARD TURNS TO LIGHT: a spell with no target (Mike, 2026-12-29). No clear ripple.
  // It plays on a copy of the card (`holdSpent`). Without one (a repeat, a watched cast) the light opens on the bare place, as big as the
  // shrunk card. `size` is half the whole hand card, its plate with it.
  'spell-light': look('blue', SPENT, [
    ['tuck', 0, { to: 0.725, ms: 200 }], ['warm', 40, { amt: 0.95, ms: 170, out: 30 }], ['hot', 170, { amt: 1, ms: 220 }], ['leave', 180, { to: 0.92, ms: 150 }],
    ['fly', 175, { shape: FLY.mote, n: 34, far: 62, from: 0.72, s: 0.95, ms: 640, over: 1 }], ['fly', 175, { shape: FLY.mote, n: 18, far: 80, from: 0.2, s: 0.9, ms: 680, over: 1 }],
    ['mistring', 180, { from: 0.8, far: 1.2, thick: 0.17, ms: 520, al: 0.8 }], ['core', 170, { s: 1.1, ms: 300, al: 0.75, over: 1 }],
  ], { bare: 0.84 }, { pace: 1.3 }), // his own dials: size 145%, speed 130%
  // On the minion a spell was aimed at: a small flash, then sparks and a soft glow ("lets make C the new target spell effect instead of the bubble
  // effect", Mike, 2026-12-29; his own dials: size 155% of half a card, strength 70%, speed 130%). The sparks
  // leave from under the card, so none crosses its Attack or Health. No clear ripple.
  'spell-sparks': look('blue', [CARD[0] * 0.775, CARD[1] * 0.775], [
    ['core', 0, { s: 1.5, ms: 340, over: 1 }], ['fly', 20, { shape: FLY.mote, n: 46, far: 120, from: 0.75, s: 1.25, ms: 820 }], ['aura', 40, { al: 0.8 }],
  ], {}, { pace: 1.3, strength: 0.7 }),
  'spell-bounce': look('blue', CARD, [['ring', 0, { far: 1.25, al: 0.7 }, 'S'], ['run', 0, { over: 1 }], ['ring', 330, { far: 1.4 }], ['hot', 330]]),
  'spell-progress': look('blue', CARD, [['core', 0, { ms: 260, s: 1.1 }], ['dip', 0, { amt: 0.03, ms: 220 }], ['rim', 20, { turns: 0.35, len: 1.3, ms: 340, w: 24 }]], {}, { pace: 1 / 1.2, size: 1.2, strength: 1.4 }),
  greatpot: look('green', CARD, [
    ['run', 0, { kind: RIB.wisp, n: 2, w: 40, over: 1 }], ['run', 60, { kind: RIB.wisp, n: 2, w: 40, bow: 0.34, over: 1 }, undefined, 'purple'], ['run', 110, { kind: RIB.wisp, n: 2, w: 40, bow: 0.1, over: 1 }, undefined, 'blue'],
    ['coil', 340, { n: 3, turn: 2.4 }], ['coil', 380, { n: 3, turn: 2.4, from: 1.2, far: 1.45 }, undefined, 'purple'],
  ]),
  runebind: look('pearl', CARD, [['run', 0, { kind: RIB.thread, w: 16, over: 1 }, undefined, 'blue'], ['bubble', 320, { far: 1.14, ms: 700, pop: 0.8, over: 1 }], ['outline', 340, { ms: 700, r: 1.12, over: 1 }, undefined, 'blue']]),
  // The rope shuts, the card heats up in it and is gone in a flash; the rope burns away with it (Mike, 2026-12-29: no pull).
  lasso: look('gold', CARD, [
    ['dip', 0, { amt: 0.07 }, 'S'], ['rope', 0, { turns: 2.4, wave: 38, reach: 520, tight: 610, let: 680, ms: 960, w: 10 }],
    ['warm', 520, { amt: 0.9, ms: 200, out: 40 }], ['hot', 670, { amt: 1, ms: 200 }], ['leave', 670, { to: 1.06, ms: 150 }],
    ['core', 660, { s: 1.7, ms: 420 }], ['ring', 690, { far: 1.65, w: 0.035, al: 0.6 }], ['mistring', 690, { far: 1.5, ms: 600, al: 0.8 }],
    ['fly', 690, { shape: FLY.mote, n: 40, far: 90, from: 0.55, s: 1.1, ms: 720, over: 1 }],
  ], { stays: true }),
  'coin-shout': look('gold', CARD, [['punch', 0], ['hot', 0, { amt: 0.7 }], ['discs', 0, { n: 11, far: 0.8, over: 1 }], ['ring', 0, { far: 1.4 }]], { put: true, stays: true }), // it stays in the slot when he is picked up or sold (Mike, playing it, 2026-12-28)
  'ruby-lance': look('ruby', CARD, [
    ['dip', 0, {}, 'S'], ['run', 80, { path: PATH.line, kind: RIB.silk, w: 20, ms: 230, len: 0.7, over: 1 }], ['hot', 300], ['ring', 300, { far: 1.6 }], ['streaks', 300, { n: 18, far: 0.6, over: 1 }], ['knock', 300],
  ]),
  'ale-bubbles': look('gold', CARD, [['band', 0, { turns: 1.1, len: 3.4, w: 30, ms: 700 }], ['rise', 160]]),
  'ruby-bounce': look('ruby', CARD, [['run', 0, { bow: 0.32, over: 1 }], ['ring', 330, { far: 1.4 }], ['hot', 330], ['punch', 330, { amt: 0.08 }]]),
} satisfies Record<string, Look>;
