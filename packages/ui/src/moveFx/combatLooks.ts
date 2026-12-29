/**
 * THE FIGHT'S AND THE MINIONS' EFFECTS (R-FX-COMBAT-LOOKS-01), as Mike picked them on the effects page (2026-12-28). Written the way
 * `looks.ts` is. A minion's own effect is in the colour of its tribe: the ribbon that carries its buff, and the keyword or the second
 * life it is given (`tribe`).
 */
import { type Look, look } from './look';
import { FLY, RIB } from './moveKit';
import type { Colour } from './moveMesh';

const CARD: [number, number] = [90, 108], over = 1;
/** A minion's round medallion, at the foot of its card. It is drawn smaller in the game than on the page, so what leaves it is given 1.4 times
 *  the page's reach and width: the same size next to the card as the one Mike picked. */
const medallion: Pick<Look, 'front' | 'part'> = { front: true, part: { find: '.cgem', half: 27, w: 62, light: '.cgem-img' } };

/** The colour a tribe's minions send and wear. */
export const TRIBE_COLOUR = {
  beast: 'green', demon: 'purple', dragon: 'pearl', dwarf: 'gold', kobold: 'red', mech: 'indigo', spirit: 'orange', undead: 'teal', celestial: 'star', neutral: 'sand',
} as const satisfies Record<string, Colour>;
type Tribe = keyof typeof TRIBE_COLOUR;
export const tribeColour = (t: string | undefined): Colour | undefined => (t !== undefined && Object.hasOwn(TRIBE_COLOUR, t) ? TRIBE_COLOUR[t as Tribe] : undefined);

/** The ribbon a minion's buff rides on, thrown over the cards. */
const ribbon = (t: Tribe): Look => look(TRIBE_COLOUR[t], CARD, [
  ['dip', 0, {}, 'S'], ['run', 0, { over, w: 24 }], ['punch', 330, { amt: 0.06 }], ['hot', 330, { amt: 0.7 }], ['mistring', 330, { far: 1.4, over, ms: 600 }],
]);

export const COMBAT_LOOKS = {
  // ── triggers ──
  'pummel-trigger': look('fire', CARD, [
    ['lean', 0, { amt: 0.09, ms: 200 }], ['core', 0, { ms: 200 }], ['sway', 0, { far: 1.25, ms: 360 }], ['lean', 150, { amt: -0.11 }], ['core', 150, { s: 1.4, ms: 260 }], ['sway', 150, { far: 1.5 }],
  ]),
  'shout-icon-effect': { ...look('gold', CARD, [
    ['punch', 0, { amt: 0.25 }], ['lean', 0, { amt: 0.18 }], ['hot', 0, { amt: 0.8 }], ['call', 20, { dir: -0.3, open: 0.6, far: 6, w: 62 }], ['blow', 20, { dir: -0.3, spread: 0.5, n: 14, far: 476, s: 2.7 }],
  ]), ...medallion },
  medallion: { ...look('gold', CARD, [['rim', 0, { turns: 1, len: 2.8, w: 46, ms: 380, r: 1.15 }], ['hot', 260, { amt: 0.9 }], ['punch', 260, { amt: 0.2 }], ['mistring', 270, { far: 3.7, ms: 680 }]]), ...medallion },
  'watcher-pulse': look('blue', CARD, [['core', 0, { s: 1.6 }], ['hot', 0, { amt: 0.5, ms: 300 }], ['mistring', 40, { from: 0.4, far: 1.3, over, ms: 560 }], ['dip', 0, { amt: 0.03 }]]),
  'keghands-watcher-pulse': look('gold', CARD, [['core', 0, { s: 1.7 }], ['well', 60, { far: 1.9, rays: 0.5 }]]),
  // ── what a minion is given, and loses ──
  'keyword-gain': { ...look('sand', CARD, [
    ['orbit', 0, { n: 1, far: 1.6, turn: 4.4, s: 1.6, tail: 1.6, ms: 520, over }], ['hot', 430, { amt: 0.55 }], ['mistring', 440, { far: 1.4, ms: 560 }], ['punch', 430, { amt: 0.08 }], ['knock', 430, { amt: -7, ms: 380 }], ['lean', 430, { amt: 0.05, ms: 420 }],
  ]), tribe: true },
  'keyword-lost': look('silver', CARD, [['sway', 0, { far: 1.4, am: 0.08, w: 20, ms: 700 }]]),
  'stealth-break': look('pearl', CARD, [['come', 0, { from: 1, ms: 160 }], ['bubble', 0, { far: 1.05, ms: 420, pop: 0.5, amt: 1.4, over }], ['ripple', 260, { far: 1.5, n: 2 }]]),
  'flurry-beam': look('white', CARD, [
    ['run', 0, { kind: RIB.haze, n: 1, w: 28, bow: 0.18, head: 0, ms: 300, over }], ['run', 20, { kind: RIB.thread, n: 3, w: 13, bow: 0.14, head: 0, ms: 300, over }], ['coil', 260, { n: 3, turn: 3.4, from: 0.6, far: 1.08, w: 24, ms: 440, over }],
    ['run', 170, { kind: RIB.haze, n: 1, w: 28, bow: -0.18, head: 0, ms: 300, over }], ['run', 190, { kind: RIB.thread, n: 3, w: 13, bow: -0.14, head: 0, ms: 300, over }], ['coil', 430, { n: 3, turn: -3.4, from: 0.6, far: 1.15, w: 24, ms: 480, over }],
    ['lean', 270, { amt: 0.06 }], ['lean', 440, { amt: -0.06 }], ['ripple', 430, { far: 1.5, n: 2 }], ['mistring', 440, { far: 1.4, ms: 560, over }],
  ]),
  'crit-beam': look('blood', CARD, [
    ['run', 0, { w: 20, ms: 280, over }], ['rims', 260, { n: 2, turns: 1.2, len: 2, w: 30, ms: 380, over }], ['fly', 280, { shape: FLY.spark, n: 24, far: 60, swirl: 0.8, ms: 500 }],
    ['slash', 600, { a: -0.65, w: 22, len: 1.45 }], ['hot', 640, { amt: 1 }], ['punch', 640, { amt: 0.13 }], ['ring', 650, { far: 1.65 }], ['fly', 650, { shape: FLY.spark, n: 28, far: 100, ms: 620 }],
  ]),
  'hp-grant': look('green', CARD, [['motes', 0, { n: 16, ms: 560 }], ['hot', 0, { amt: 0.35 }]]),
  'broodfire-buff': look('pearl', CARD, [['ripple', 0, { far: 1.55 }], ['aura', 60, { far: 0.45 }, undefined, 'fire']]),
  'echohorn-target-sparkle': look('teal', CARD, [['sway', 0, { far: 1.3 }, 'S'], ['ring', 200, { far: 1.5 }], ['hot', 200, { amt: 0.6 }], ['motes', 200, { n: 14 }]]),
  'gorun-hp': look('blood', CARD, [
    ['run', 0, { kind: RIB.silk, w: 24, ms: 260, bow: 0.2, heat: 0.6, over }], ['slash', 220, { a: -0.5, w: 20 }], ['hot', 260], ['punch', 260], ['recall', 260, { n: 48, far: 105, s: 1.3, ms: 800 }],
  ], { from: { find: '.heropowerbtn', rx: 0.56, ry: 0.56, w: 89.5 } }),
  /** A number on the board that goes up by itself: the Tier button, the Refresh button, the Gold, an Equipment slot. */
  'self-buff-burst': look('gold', CARD, [['core', 0, { s: 1.5 }], ['outline', 120, { draw: 0.12, ms: 560 }], ['motes', 160, { n: 9 }]],
    { el: { find: '.tvbwrap, .rfbwrap, .goldpill, .equipslot .heropowerbtn', rx: 0.44, ry: 0.4, w: 190 } }),
  // ── the immune swing: the dome holds until the attacker is home again, and rings when it turns a blow aside ──
  'immune-shield-form': { ...look('pearl', CARD, [['bubble', 0, { far: 1.14, ms: 900, pop: 0.85, amt: 0.7, over }]]), rest: 760 },
  'immune-shield-deflect': look('pearl', CARD, [['ripple', 0, { far: 1.2, n: 1, amt: 0.6, over }]]),
  // ── a body that comes, or goes ──
  'rebirth-flame': { ...look('sand', CARD, [
    ['gatherin', 0, { n: 28, far: 110, ms: 460 }], ['core', 320, { s: 1.8 }], ['come', 340, { from: 0.7, ms: 260 }], ['aura', 420, { far: 0.6 }], ['hot', 360],
  ]), tribe: true },
  'starform-create': look('star', CARD, [['gatherin', 0, { n: 30, far: 130, ms: 520 }], ['orbit', 0, { n: 4, far: 1.8, ms: 560 }], ['come', 380, { from: 0.8 }], ['aura', 440, { far: 0.5 }]]),
  'starform-pull': look('star', CARD, [['leave', 0, { to: 0.15, ms: 240 }, 'S'], ['orb', 180, { s: 1.4, over }], ['close', 360, { far: 1.5, ms: 180 }], ['core', 530, { s: 1.6 }], ['aura', 540]]),
  // ── the buff ribbon, one for each tribe ──
  'tendril-trail-beast': ribbon('beast'), 'tendril-trail-demon': ribbon('demon'), 'tendril-trail-dragon': ribbon('dragon'), 'tendril-trail-dwarf': ribbon('dwarf'), 'tendril-trail-kobold': ribbon('kobold'),
  'tendril-trail-mech': ribbon('mech'), 'tendril-trail-spirit': ribbon('spirit'), 'tendril-trail-undead': ribbon('undead'), 'tendril-trail-celestial': ribbon('celestial'),
} satisfies Record<string, Look>;

/** When each reaches the minion it is sent to (ms from its start): the number, the sound and the look it brings wait for it. */
export const RIBBON_HIT = 330, FLURRY_HIT = 270, CRIT_HIT = 640, BLADE_HIT = 260;
