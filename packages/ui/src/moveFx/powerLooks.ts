/**
 * THE HERO POWER AND THE EQUIPMENT SLOT (R-FX-POWER-LOOKS-01), batch 2 of the approved effects. How a look is written: `looks.ts`.
 * All of it is in front (`front`), since the bar the buttons sit in covers the table's canvas, and what lands on a minion lands on it.
 */
import { type Look, look } from './look';
import { FLY } from './moveKit';

/** The round button of either hero power, and the Equipment slot with its housing (which is wider than its picture). */
const POWER = { find: '.statusbar .heropanel:not(.equipslot) .heropowerbtn', rx: 0.5, ry: 0.5, w: 124, light: '.hpb-art' };
const SLOT = { find: '.statusbar .equipslot:not(.leaving) .hpwrap', rx: 0.57, ry: 0.57, w: 112, light: '.hpb-art' };
/** The heat meets itself, and the Equipment clicks, this long after it starts. */
export const EQUIP_CLICK_MS = 270;
/** Both rings of an Amplified use have left the slot by then. */
export const AMPLIFIED_MS = 420;

export const POWER_LOOKS = {
  'hero-power-spark': look('gold', [62, 62], [['dip', 0, { amt: 0.06 }], ['core', 0, { s: 1.4 }], ['hot', 40, { amt: 0.7 }], ['mistring', 60, { far: 2, thick: 0.19, ms: 820 }], ['motes', 80, { n: 14 }]], { el: POWER, front: true }),
  // The small push as it lands is not on the page: Mike's standing note is that a card moves a little when something hits it.
  'hero-power-target': look('gold', [90, 108], [['dip', 0, {}, 'S'], ['run', 0], ['hot', 330], ['aura', 330], ['punch', 330, { amt: 0.05 }]], { from: { ...POWER, find: '.statusbar .heropowerbtn' }, front: true }),
  'equipment-spark': look('fire', [90, 108], [
    ['meet', 0], ['squash', EQUIP_CLICK_MS, { amt: 0.09 }], ['hot', EQUIP_CLICK_MS, { amt: 0.6 }], ['ripple', EQUIP_CLICK_MS, { far: 1.9, n: 2 }], ['fly', EQUIP_CLICK_MS, { shape: FLY.mote, n: 26, far: 90 }],
  ], { el: SLOT, front: true }),
  // Its picture greys as it cools (`.equipslot.spent`, equipSlot.css) and stays in the slot; `equipment-back` is the light it returns with.
  'equipment-used-up': look('fire', [62, 62], [['hot', 0, { amt: 0.9, ms: 760 }], ['aura', 0, { far: 0.3, ms: 700, al: 0.8 }], ['motes', 120, { n: 13, far: 46, ms: 900 }]], { el: SLOT, front: true }),
  'equipment-back': look('gold', [62, 62], [['hot', 60, { amt: 0.4 }]], { el: SLOT, front: true }),
  'amplified-release': look('blue', [62, 62], [
    ['punch', 0], ['hot', 0, { amt: 0.7 }], ['ring', 0, { far: 1.7 }], ['lifted', 0], ['punch', 170, { amt: 0.08 }], ['ripple', 170, { far: 2.2, n: 1 }], ['lifted', 170, { far: 1.7, al: 0.75 }], ['core', 170, { s: 1.4 }],
  ], { el: SLOT, front: true }),
} satisfies Record<string, Look>;
