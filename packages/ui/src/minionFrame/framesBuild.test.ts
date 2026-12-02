import { describe, expect, it } from 'vitest';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { raw } from '../../../../scripts/frames/lib.mjs';
import { gemStack, stoneMask } from '../../../../scripts/frames/gems.mjs';

// Unit tests of the frame BUILD's recipes (`npm run frames:build`, scripts/build-minion-frames.mjs). The build's
// outputs are checked on disk by minionFrame.test.ts; these pin HOW the non-obvious ones are made.
const here = dirname(fileURLToPath(import.meta.url));
const SRC = join(here, '../../../../assets-src/card-frames');

describe('two-tribe gem pair', () => {
  it('finds the stone in the green gem', async () => {
    const stone = stoneMask(await raw(join(SRC, 'minion/silver/side-green.png')));
    expect(stone.height).toBe(150);
  });

  it('stacks the second gem one stone-height below, without covering the first stone', async () => {
    const green = await raw(join(SRC, 'minion/silver/side-green.png'));
    const white = await raw(join(SRC, 'minion/silver/side-white.png'));
    const stone = stoneMask(green);
    const pair = gemStack(green, white, stone);
    expect([pair.w, pair.h]).toEqual([green.w, green.h + stone.height]);
    // every stone pixel of the upper gem is unchanged in the pair
    let checked = 0;
    for (let p = 0; p < green.w * green.h; p++) {
      if (!stone.mask[p]) continue;
      checked++;
      for (let k = 0; k < 4; k++) if (pair.data[p * 4 + k] !== green.data[p * 4 + k]) throw new Error(`upper stone changed at pixel ${p}, channel ${k}`);
    }
    expect(checked).toBeGreaterThan(5000);
    // and the lower gem's own stone is there, one stone-height down
    const mid = (stone.top + Math.floor(stone.height / 2) + stone.height) * pair.w + Math.floor(pair.w / 2);
    expect(pair.data[mid * 4 + 3]).toBeGreaterThan(240);
  });
});
