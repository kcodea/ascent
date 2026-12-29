/**
 * THE EQUIPMENT ITEMS' EFFECTS (R-FX-GEAR-LOOKS-01), as Mike picked them on the effects page, 2026-12-28. The format is `looks.ts`'s.
 * An item is either the giver (`from`: the light leaves its button) or the thing itself (`el`). What lands on a minion lands on its front.
 */
import { type Look, look } from './look';
import { FLY, PATH, RIB } from './moveKit';

const CARD: [number, number] = [90, 108];
/** The Equipment in its socket, which is a little bigger than its box. */
const SLOT = { find: '.equipslot .hpwrap', rx: 0.545, ry: 0.535, w: 128, light: '.hpb-art' } as const;
const ON_CARDS = { from: SLOT, front: true, stays: true } as const;
const ON_SLOT = { el: SLOT } as const;

export const GEAR_LOOKS = {
  bloodpot: look('blood', CARD, [
    ['run', 0, { kind: RIB.thread, w: 16 }], ['punch', 330, { amt: 0.07 }], ['sway', 330, { far: 1.25, ms: 380 }], ['punch', 530], ['sway', 530, { far: 1.5 }],
  ], ON_CARDS),
  'titan-hammer': look('pearl', CARD, [['lift', 0, { amt: 0.1, ms: 280 }], ['squash', 270, { amt: 0.18 }], ['ripple', 270, { far: 2.6, ms: 620 }], ['hot', 270, {}, undefined, 'gold']], ON_CARDS),
  // It opens the Choose One window, so it is drawn over that window, and its ribbons run to the two cards in it.
  'prismatic-pick': look('pearl', CARD, [
    ['run', 0, { bow: 0.06, w: 14 }, undefined, 'ruby'], ['run', 50, { bow: 0.12, w: 14 }, undefined, 'blue'], ['run', 100, { bow: 0.18, w: 14 }, undefined, 'green'],
    ['aura', 340, { gap: 30 }, undefined, 'gold'], ['hot', 340, { gap: 30, amt: 0.6 }],
  ], { ...ON_CARDS, above: true }),
  'dueling-rabettas': look('ruby', CARD, [
    ['shiver', 0, { amt: 4 }, 'S'], ['run', 0, { gap: 60, path: PATH.line, w: 14, ms: 150, len: 0.8 }], ['hot', 140, { gap: 60 }], ['ring', 140, { gap: 60, far: 1.4 }],
    ['streaks', 140, { gap: 60, n: 14, far: 0.4 }], ['knock', 140, { gap: 60, amt: 14 }],
  ], ON_CARDS),
  deathfibrillator: look('teal', CARD, [['run', 0, { path: PATH.snake, kind: RIB.thread, w: 18, len: 1, ms: 420 }], ['core', 400, { s: 1.6 }], ['sway', 400, { far: 1.5 }], ['punch', 400]], ON_CARDS),
  spiritbinder: look('orange', CARD, [['run', 0, { kind: RIB.wisp, n: 2, w: 44, head: 0 }], ['run', 0, { kind: RIB.silk, w: 14 }], ['hot', 330], ['ring', 330]], ON_CARDS),
  revelmaker: look('gold', [66, 66], [
    ['crank', 0, { ms: 340, amt: 0.07 }], ['punch', 120, { amt: 0.08 }], ['fly', 120, { shape: FLY.mote, n: 14, far: 80 }, undefined, 'pink'],
    ['punch', 340, { amt: 0.16 }], ['hot', 340], ['ring', 340, { far: 1.8, al: 0.7 }], ['wisps', 340, { n: 10, far: 1.1, w: 19, curl: 0.9 }],
    ['wisps', 370, { n: 9, far: 1.1, w: 19, curl: -0.9 }, undefined, 'pink'], ['wisps', 400, { n: 9, far: 1.1, w: 19 }, undefined, 'green'],
    ['fly', 340, { shape: FLY.mote, n: 18, far: 130 }, undefined, 'blue'], ['fly', 360, { shape: FLY.mote, n: 18, far: 130 }],
  ], ON_SLOT),
  comet: look('ice', [66, 66], [['wisps', 0, { inn: 1, n: 16, far: 1.3, w: 14, ms: 420 }], ['frame', 360, { over: 1 }], ['core', 360, { s: 1.5 }]], ON_SLOT),
  'stellar-lens': look('star', CARD, [
    ['run', 0, { gap: 30, kind: RIB.thread, w: 20, len: 1, ms: 820, bow: 0.08 }], ['lean', 200, { gap: 60, amt: 0.05 }], ['hop', 330, { gap: 60, amt: 0.15 }], ['hot', 340, { gap: 60, amt: 0.5 }],
    ['core', 330, { gap: 60, s: 1.5 }], ['fly', 350, { gap: 60, shape: FLY.mote, n: 16, far: 100, from: 0.15, s: 1.3 }],
  ], ON_CARDS, { pace: 1 / 0.85, size: 1.6, strength: 1.2 }),
  'spell-generator-activate': look('blue', [66, 66], [
    ['shiver', 0, { ms: 480, amt: -3.5 }], ['crank', 60, { ms: 440, amt: 0.045, beats: 5 }], ['bands', 0, { over: 1 }], ['punch', 450, { amt: 0.17 }], ['core', 440, { s: 1.6 }], ['aura', 460, { far: 0.6 }], ['motes', 460, { n: 14 }],
  ], ON_SLOT),
  'blast-pump': look('ruby', CARD, [
    ['orb', 0, { gap: 25, bow: 0.18 }], ['core', 345, { gap: 25, s: 1.2 }], ['hot', 350, { gap: 25 }], ['punch', 350, { gap: 25, amt: 0.13 }], ['lean', 350, { gap: 25, amt: 0.06 }],
    ['fly', 350, { gap: 25, shape: FLY.shard, n: 14, far: 90, from: 0.1, s: 1.2 }], ['ring', 350, { gap: 25, from: 0.3, far: 1.3, w: 0.04 }],
  ], ON_CARDS),
} satisfies Record<string, Look>;
/** When Spiritbinder's beam reaches its Spirit, and Deathfibrillator's line its Undead (ms). */
export const SPIRIT_HIT = 330, SHOCK_HIT = 400;
