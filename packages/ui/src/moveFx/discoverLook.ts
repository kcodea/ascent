/**
 * THE DISCOVER'S LIGHTS (R-DISCOVER-ENTER-01), as Kevin picked them on the concept page (2027-01-02: "The lights from the source looks good").
 * Each leaves whatever gave the Discover, arcs to one option's place and opens into it. `discoverEntrance/lights.ts` plays them, and the
 * option itself opens in `discoverEntrance/entrance.ts`, so `LIGHT_MS` and `LIGHT_LANDS` are what the two keep time by.
 */
import { LIGHT_LANDS } from './discoverMoves';
import { type Look, look } from './look';

const CARD: [number, number] = [90, 108];
export const DISCOVER_LOOKS = {
  'discover-source': look('gold', CARD, [['halo', 0, { far: 1.15, ms: 420, heat: 0.5, al: 0.45 }], ['ring', 0, { far: 1.3, w: 0.035, trail: 0.06, ms: 380, al: 0.75 }]], { above: true }),
  'discover-light': look('gold', CARD, [
    ['comet', 0], ['core', LIGHT_LANDS - 40, { s: 1.9, ms: 320 }], ['opening', LIGHT_LANDS], ['ring', LIGHT_LANDS + 60, { from: 0.95, far: 1.32, w: 0.06, ms: 520 }],
  ], { above: true }),
} satisfies Record<string, Look>;
