/**
 * THE BOARD'S OWN EFFECTS (R-FX-BOARD-LOOKS-01), exactly as Mike picked them on the effects page, 2026-12-28 ("ok they are all done").
 * One list of moves each: [move, when it starts (ms), its own settings]. `on: 'S'`: on the giver, not the targets. `on: 'top'`: on the
 * part of the thing that moves by itself (the Upgrade button's arrow). Last, a colour of the step's own. `over: 1`: in front of the thing.
 */
import { HAND_LOOKS } from './handLooks';
import { COMBAT_LOOKS } from './combatLooks';
import { FORGE_LOOKS } from './forgeLook';
import { DISCOVER_LOOKS } from './discoverLook';
import { type Look, look } from './look';
import { GEAR_LOOKS } from './gearLooks';
import { FLY, RIB } from './moveKit';
import { RUNE_LOOKS } from './runeLooks';
import { POWER_LOOKS } from './powerLooks';
import { SPELL_LOOKS } from './spellLooks';
export type { Look, Step } from './look';

const G = 60; // smart refresh: one card after the other
export const LOOKS = {
  'shop-tier-up': look('blue', [62, 62], [
    ['bubble', 0, { far: 1.5, ms: 860, pop: 0.72 }], ['coil', 80, { n: 3, from: 1.25, far: 1.65, w: 26, ms: 900, turn: 2.4 }],
    ['grow', 0, { amt: 0.42, at: 610, ms: 860 }, 'top'], ['warm', 0, { ms: 760, amt: 0.85 }, 'top'], ['build', 0, { ms: 620 }, 'top'], ['punch', 610, { amt: 0.1 }],
    ['fly', 610, { shape: FLY.spark, n: 46, far: 215, from: 1.4, s: 1.3, ms: 820 }], ['fly', 610, { shape: FLY.mote, n: 24, far: 150, from: 1.35, ms: 900 }], ['ripple', 620, { far: 2.4, n: 2 }],
  ], { el: { find: '.tvbwrap', rx: 0.413, ry: 0.38, w: 150, top: { find: '.tvb-arrow', x: -1 / 330, y: -4.5 / 330 } } }, { pace: 1.3 }), // 30% faster than drawn (Mike, playing it, 2026-12-28)
  // A soft bar of light sweeps across the button and spills off its far end as motes ("lets make B, light wash at 145% speed the new refresh
  // animation", with motes that "last a bit longer and travel a bit more" than drawn; Mike, 2026-12-29). No clear ripple.
  refresh: look('refresh', [118, 36], [['dip', 0, { amt: 0.05, ms: 260 }], ['pillwash', 0, { over: 1 }], ['pillglow', 200, { al: 0.4, far: 10 }], ['pilldust', 270, { side: 1, n: 16, far: 50, ms: 760, over: 1 }]],
    { el: { find: '.rfbwrap', rx: 0.502, ry: 0.356, w: 236, light: '.rfb-art' } }, { pace: 1.45 }),
  'end-turn': look('blue', [60, 64], [['dip', 0, { amt: 0.05 }], ['core', 40, { s: 1.3 }], ['aura', 120, { far: 0.65 }], ['ripple', 100, { far: 1.6, n: 1 }]],
    { el: { find: '.etbwrap', rx: 0.43, ry: 0.42, w: 140, pose: '.etb-gembox' } }),
  'freeze-blast': look('ice', [56, 60], [
    ['punch', 0], ['hot', 0, { amt: 0.9 }], ['ring', 0, { far: 24, w: 0.012, trail: 0.12, ms: 430 }], ['mistring', 30, { far: 21, from: 1, thick: 0.17, ms: 1150 }],
    ['fog', 20], ['fly', 40, { n: 170, far: 1900, s: 3.4, ms: 1250 }],
  ], { el: { find: '.frzwrap', rx: 0.424, ry: 0.414, w: 132, light: '.frz-base' } }, { pace: 1.25, size: 0.75, strength: 0.4 }),
  // Shards half the size, mist 30% smaller and 20% fainter than drawn (Mike, playing it, 2026-12-28).
  'freeze-break': look('ice', [90, 108], [['shiver', 0, { ms: 140, amt: 3 }], ['hot', 0, { amt: 0.7 }], ['fly', 0, { n: 80, far: 140, from: 1.1, swirl: 0.4, s: 0.75, ms: 950 }], ['mistring', 40, { far: 1.61, thick: 0.18, al: 0.8, ms: 950 }]]),
  'final-countdown-tick': look('fire', [60, 24], [
    ['rim', 0, { turns: 1, len: 2, ms: 560, r: 1.12, w: 23 }], ['close', 100, { far: 1.8, ms: 380 }], ['punch', 460, { amt: 0.08 }], ['hot', 460, { amt: 0.55, ms: 340 }], ['motes', 460, { n: 10 }],
  ], { el: { find: '.statcell.time', rx: 0.46, ry: 0.46, w: 130, pose: '.sc-v' }, front: true }),
  'gold-fuse-break': look('gold', [24, 24], [['close', 0, { far: 3, ms: 260 }], ['ripple', 240, { far: 3, n: 2 }], ['dip', 200, { amt: 0.2 }]], { front: true }),
  // It is always a minion that brings the Gold: the mist rolls off its rim, on the table, and the coins ride out in front.
  coins: look('gold', [90, 108], [
    ['punch', 0, { amt: 0.06 }], ['halo', 0, { far: 1.2 }], ['mistring', 0, { far: 1.6, thick: 0.24, ms: 760, heat: 0.66 }], ['mistring', 90, { far: 1.95, thick: 0.18, ms: 760, heat: 0.55, al: 0.7 }], ['discs', 40, { n: 9, far: 0.95, s: 1.1, over: 1 }],
  ]),
  sell: look('gold', [90, 108], [['hot', 0, { amt: 1, ms: 420 }], ['leave', 120, { to: 0.72, ms: 260 }], ['discs', 150, { n: 14, far: 0.94, s: 0.68, ms: 820 }], ['motes', 150, { n: 20, far: 72, s: 0.65 }]], { front: true }, { pace: 1 / 0.6 }), // 40% shorter than drawn, and the coins 35% smaller and nearer (Mike, playing it, 2026-12-28)
  // 70% smaller than drawn (Mike, playing it, 2026-12-28). Everything in it follows this size.
  'click-puff': look('sand', [7.8, 7.8], [['mist', 0, { n: 7, s: 90, far: 0.9, ms: 520 }], ['ring', 0, { from: 0.3, far: 1.7, w: 0.06, al: 0.4, ms: 340 }]]),
  'cursor-swap-burst': look('blue', [26, 26], [['core', 0, { s: 2 }], ['streaks', 0, { n: 12, far: 1.6, s: 1.8 }], ['ring', 0, { from: 0.4, far: 2, w: 0.05 }]], { front: true }),
  'smart-refresh': look('refresh', [90, 108], [
    ['dip', 0, { amt: 0.06 }, 'S'], ['hot', 0, { amt: 0.4 }, 'S'], ['run', 0, { kind: RIB.silk, head: 0, n: 2, w: 17, gap: G, bow: 0.14 }], ['ripple', 290, { gap: G, far: 1.5, n: 1 }], ['aura', 290, { gap: G, far: 0.45 }],
    ['mistring', 300, { gap: G, far: 1.6, thick: 0.22, ms: 720 }], ['hot', 300, { gap: G, amt: 0.35 }],
  ]),
  ...RUNE_LOOKS,
  ...POWER_LOOKS,
  ...SPELL_LOOKS,
  ...GEAR_LOOKS,
  ...HAND_LOOKS,
  ...COMBAT_LOOKS,
  ...FORGE_LOOKS,
  ...DISCOVER_LOOKS,
} satisfies Record<string, Look>;
export type LookId = keyof typeof LOOKS;
export const isLook = (id: string): id is LookId => Object.hasOwn(LOOKS, id);
/** Smart Refresh: the first card is reached this long after the threads leave, and each next one `SMART_GAP` later. */
export const SMART_HIT = 290, SMART_GAP = G;
