/** TANKERCHIEF, FRESH FROM THE FORGE (R-TANKERCHIEF-FORGE-01), as Kevin picked it on the concept page (2027-01-02). `tankerForge/` plays it.
 *  Everything that leaves him is drawn on the table, under the cards, so no other minion is touched by it. */
import { FORGE } from '../tankerForge/forgeTiming';
import { type Look, look } from './look';
import { FLY } from './moveKit';

const { hit } = FORGE;
export const FORGE_LOOKS = {
  'tankerchief-forge': look('gold', [90, 108], [
    ['warm', 0, { ms: 430, out: 150, amt: 0.6 }], ['grow', 0, { amt: 0.17, at: hit, ms: 520 }], ['halo', 120, { far: 1.5, ms: 480, heat: 0.5 }],
    ['mistring', hit, { far: 1.5, ms: 460, thick: 0.1, heat: 0.62 }], ['streaks', hit, { n: 26, far: 0.8, ms: 420 }], ['fly', hit, { shape: FLY.spark, n: 16, far: 78, ms: 560, s: 0.9 }],
  ], { ember: true }),
} satisfies Record<string, Look>;
