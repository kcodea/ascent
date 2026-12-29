/**
 * THE HAND, RANK AND HERO EFFECTS (R-FX-HAND-LOOKS-01), as Mike picked them on the effects page, 2026-12-28. The same form as `looks.ts`.
 */
import { type Look, look } from './look';
import { FLY, RIB } from './moveKit';
import type { Colour } from './moveMesh';

/** The Duos pass: a clear ring opens where it leaves, and closes where it lands. */
const PASS = [
  ['ripple', 0, { far: 1.5, n: 2 }, 'S'], ['run', 60, { kind: RIB.pearl, w: 26, ms: 420 }], ['close', 180, { far: 1.8, ms: 320 }, undefined, 'blue'], ['ripple', 480, { far: 1.4, n: 1 }],
] satisfies Parameters<typeof look>[2];
/** When a pass reaches the other end (ms at its own speed). */
export const PASS_LANDS = 480;
/** The post-game medal: `.rankbar-crests` holds the old one and the new one, one on the other. */
const MEDAL = { find: '.rankend .rankbar-crests', rx: 0.456, ry: 0.456, w: 180 };
/** When the new medal takes the old one's place (ms). */
export const RANK_UP_AT = 340, RANK_DOWN_AT = 220;

export const HAND_LOOKS = {
  'hand-buff': look('gold', [90, 108], [['rim', 0, { turns: 1, len: 2.4, w: 22, over: 1 }], ['core', 360], ['halo', 380, { far: 1.5 }], ['punch', 360, { amt: 0.07 }]]),
  'duos-pass-send': look('pearl', [62, 62], PASS, { el: { find: '.duosdock-disc', rx: 0.5, ry: 0.5, w: 124 }, fromSize: [90, 108], front: true }),
  'duos-pass-arrive': look('pearl', [90, 108], PASS, { fromSize: [62, 62], front: true }),
  // The portrait itself fades with its row on the rail (lobbyRail.css `lobbyko`).
  'lobby-knockout': look('gold', [62, 62], [['outline', 0, { draw: 0.1, ms: 560 }], ['sway', 260, { from: 1.05, far: 1.8, ms: 800 }]], { el: { find: '.lobbyrail .lrv-tileart, .lobbyrail .lobbyface', rx: 0.5, ry: 0.5, w: 124 }, front: true }),
  'rank-up': look('gold', [82, 82], [
    ['well', 0, { far: 2.5, ms: 1500 }], ['gather', 0, { n: 22, far: 90, ms: 380 }], ['punch', RANK_UP_AT, { amt: 0.15 }], ['hot', RANK_UP_AT, { amt: 1, ms: 600 }], ['mistring', RANK_UP_AT, { far: 1.6, ms: 800 }],
    ['fly', RANK_UP_AT, { shape: FLY.spark, n: 44, far: 130, ms: 850 }], ['glint', 760],
  ], { el: MEDAL, above: { face: '.rankcrest' } }),
  'down-rank': look('pearl', [82, 82], [['lean', 0, { amt: 0.1 }], ['dip', 0, { amt: 0.1, ms: 460 }], ['ripple', RANK_DOWN_AT, { far: 1.4, n: 1, amt: 0.7 }]], { el: MEDAL, above: {} }),
  'auctioneer-hp': look('gold', [90, 108], [
    ['glint', 0, { w: 60 }], ['outline', 160, { draw: 0.15, ms: 720, over: 1 }], ['core', 190, { s: 1.3 }], ['hot', 190, { amt: 0.5 }], ['punch', 190, { amt: 0.08 }], ['aura', 200, { far: 0.5, over: 1 }],
  ]),
  // ── these two last ──
  'funeral-on-loan': look('smoke', [90, 108], [['veil', 0, { reach: 1.05, cap: 1.2, n: 14, s: 44, drift: 0.3, heat: 0.36 }], ['mistloop', 0]], { lasts: true }),
  // Red hearts with a gold outline and a red glow (Mike 2026-12-28).
  'cia-hp': look('blood', [90, 108], [
    ['hold', 0, { r: 1, al: 0.6, beats: 6, w: 20, over: 1 }], ['ringof', 0, { n: 10, turns: 0.5, r: 1.02, s: 0.95, over: 1 }], ['ringof', 0, { n: 2, turns: 2, s: 1.6, r: 1.02, over: 1 }], ['drift', 0, { n: 14, far: 44, s: 0.9, over: 1 }],
  ], { lasts: true }),
} satisfies Record<string, Look>;

const MEDAL_COLOUR: Readonly<Record<string, Colour>> = { bronze: 'bronze', silver: 'silver', gold: 'gold', platinum: 'teal', diamond: 'blue', ascendant: 'purple' };
/** Rank up is in the colour of the medal it lands on. */
export const medalColour = (medal: string): Colour => MEDAL_COLOUR[medal.toLowerCase()] ?? 'gold';
