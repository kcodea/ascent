/**
 * THE RUNES', QUESTS' AND ANCIENTS' EFFECTS (R-FX-RUNE-LOOKS-01), as Mike picked them on the effects page (2026-12-28). Written the way
 * `looks.ts` is. A rune's effect is played in the rune's own colour and an Ancient's in that Ancient's (`runeColour.ts`); the colour
 * here is what plays when a caller names none.
 */
import { type Look, look } from './look';
import { FLY, RIB } from './moveKit';
import { TENDRIL } from './runeMoves';

const CARD: [number, number] = [90, 108], NODE: [number, number] = [50, 50];
/** The player's rune and quest nodes, and the hero-power button (an Ancient is one, and a hero's own rune sits there). A line of light
 *  round one is drawn in front (`over`): the socket's gold frame, which the size here takes in, lies over the table's effects. */
const node = { find: '.questbadges .questbadge, .statusbar .heropowerbtn', rx: 0.56, ry: 0.56, w: 89.5, light: '.questbadge-art, .hpb-art, .anc-split-half .anc-face-img' };
/** An Ancient's tendril: the same for all six but its shape and colour, and how long after the last ally's each next one leaves. */
const tendril = (c: Look['c'], style: number, stagger: number): Look => ({ ...look(c, CARD, [
  ['core', 0, { s: 0.8 }, 'S'], ['tendril', 0, { style, edge: 0.6, over: 1 }], ['hot', 190, { amt: 0.45 }], ['core', 190],
  ['mistring', 200, { from: 0.2, far: 1.45, ms: 760, over: 1 }], ['fly', 200, { shape: FLY.mote, n: 20, far: 100, from: 0.1, over: 1 }],
], { from: { ...node, find: '.statusbar .heropowerbtn' } }), stagger });

export const RUNE_LOOKS = {
  'rune-burst': look('gold', NODE, [
    ['rim', 0, { turns: 1, len: 2.6, w: 27, ms: 340, over: 1 }], ['punch', 270], ['hot', 270], ['streaks', 270, { n: 18, far: 0.75 }], ['aura', 290, { far: 0.65 }], ['core', 270], ['motes', 290, { n: 12 }],
  ], { el: node }),
  'epic-rune-burst': look('gold', NODE, [
    ['seal', 0, { r: 1.25, turn: 1.1, ms: 760, over: 1 }], ['core', 0], ['punch', 380], ['hot', 380, { amt: 0.8 }], ['mistring', 390, { far: 1.8 }], ['fly', 390, { shape: FLY.mote, n: 34, far: 170, from: 1.2, s: 1.3 }],
  ], { el: node }),
  'rune-buff-trail': look('gold', CARD, [
    ['run', 0, { kind: RIB.wisp, w: 28, bow: 0.24, ms: 380, head: 0, over: 1 }], ['orb', 0, { bow: -0.24, over: 1, s: 1.15 }], // (each next step bows the other way: this keeps the bead on its ribbon)
    ['core', 340, { s: 1.2 }], ['hot', 350, { amt: 0.7 }], ['mistring', 350, { far: 1.4, over: 1 }], ['motes', 350, { n: 12, over: 1 }],
  ], { from: node }),
  'rune-buff-unit': look('gold', CARD, [['punch', 0, { amt: 0.09 }], ['hot', 0, { amt: 0.6 }], ['motes', 0, { n: 28, far: 62 }], ['aura', 0, { far: 0.3, al: 0.6 }]]),
  // A rune's cast is two plays, because not every cast sends something: the rune lights up, and its bead of light flies to where the spell lands.
  'rune-cast-flourish': look('gold', NODE, [['ripple', 0, { far: 1.8, n: 1 }], ['rim', 0, { turns: 1, len: 2.2, w: 24, ms: 300, over: 1 }]], { el: node }),
  'rune-cast-mote': look('gold', CARD, [
    ['orb', 100, { over: 1, s: 1.1, ms: 320 }], ['core', 400], ['ripple', 410, { far: 1.45, n: 1 }], ['aura', 410, { far: 0.35, over: 1 }], ['hot', 410, { amt: 0.5 }],
  ], { from: node }),
  'rune-select-implosion': look('gold', NODE, [
    ['come', 0, { from: 1.4, ms: 200 }], ['squash', 190], ['rim', 200, { turns: 1, len: 3, w: 28, over: 1 }], ['core', 480, { s: 1.4 }], ['hot', 480, { amt: 0.7 }], ['mistring', 490, { far: 1.8 }], ['motes', 500, { n: 14 }],
  ], { el: node }),
  'rune-slot-break': look('gold', NODE, [
    ['shiver', 0, { ms: 160, amt: 3 }], ['ripple', 130, { far: 2.6 }], ['ring', 150, { far: 2.8, w: 0.06, ms: 560 }], ['hot', 130], ['punch', 130, { amt: 0.15 }],
    ['fly', 130, { shape: FLY.mote, n: 80, far: 380, s: 1.5, ms: 1250 }], ['fly', 130, { n: 40, far: 340, s: 1.8, ms: 1150 }],
  ], { el: { find: '.questbadges .rune-chains', rx: 0.472, ry: 0.472, w: 106, light: '' } }),
  discover: { ...look('blue', [78, 101], [['edge', 0, { r: 1.04, gap: 90 }]]), above: true },
  'quest-complete': look('gold', NODE, [['outline', 0, { n: 1, draw: 0.42, ms: 900, r: 1.14, w: 24, over: 1 }], ['hot', 380], ['aura', 380, { far: 0.7 }], ['punch', 380]], { el: node }),
  'quest-trigger': look('gold', NODE, [['core', 0, { s: 1.3 }], ['aura', 40, { far: 0.45, ms: 460 }]], { el: node }),
  // An Ancient steps out of its own light on the offer…
  'ancient-pick': { ...look('gold', [92, 92], [
    ['wisps', 0, { inn: 1, n: 24, far: 1.4, w: 14, ms: 420 }], ['come', 260, { from: 1.14, ms: 240 }], ['squash', 480, { amt: 0.05 }], ['hot', 470], ['well', 440, { far: 2.6 }], ['mistring', 480, { far: 1.7, ms: 900 }],
    ['fly', 480, { shape: FLY.mote, n: 40, far: 130, ms: 950 }],
  ], { el: { find: '.anc-offer .anc-art-frame', rx: 0.495, ry: 0.495, w: 186, light: '.anc-face-img' } }), above: true },
  // …and the one picked lands on the hero power, which is already there: the same effect from its landing on.
  'ancient-pick-land': look('gold', NODE, [['hot', 0], ['well', 0, { far: 2.6 }], ['mistring', 10, { far: 1.7, ms: 900 }], ['fly', 10, { shape: FLY.mote, n: 40, far: 130, ms: 950 }]], { el: { ...node, find: '.statusbar .heropowerbtn' } }),
  'ancient-tendril-death': tendril('teal', TENDRIL.death, 100),
  'ancient-tendril-fortune': tendril('gold', TENDRIL.fortune, 100),
  'ancient-tendril-war': tendril('blood', TENDRIL.war, 80),
  'ancient-tendril-genesis': tendril('green', TENDRIL.genesis, 120),
  'ancient-tendril-time': tendril('silver', TENDRIL.time, 60),
  'ancient-tendril-bonds': tendril('pink', TENDRIL.bonds, 40),
} satisfies Record<string, Look>;

/** When each reaches what it is sent to (ms from its start): the number, the next effect and the sound wait for it. */
export const TRAIL_HIT = 350, TENDRIL_HIT = 190, CAST_HIT = 400, OFFER_HIT = 480;
/** The Discover's cards are outlined one after the other, and each fades in this long after its own outline starts. */
export const OFFER_GAP = 90, OFFER_IN = 160;
/** The chains are taken away under the flash, this long after they start to shake. */
export const CHAINS_GONE = 210;
