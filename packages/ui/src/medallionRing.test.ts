// @vitest-environment node
/** R-MEDALLION-RING-01: every Attack and Health medallion is the same ring, with the number's space clear and its parts behind it. */
import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { RING_ART } from './fx/milestoneCoin';
import { partAngles, RING_R } from './fx/lockInPose';
import { MILESTONE_FRAME_DEFAULTS as D } from './milestoneFrameConfig';

const TIERS = [1, 2, 3, 4, 5, 6] as const;
const STATS = ['atk', 'hp'] as const;
/** The picture's alpha at `r` (a fraction of its width) from its centre, every 5 degrees. */
async function alphaRing(file: string, rs: readonly number[]): Promise<number[]> {
  const { data, info } = await sharp(`apps/web/public/frames/${file}.webp`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  expect([info.width, info.height], file).toEqual([512, 512]);
  const out: number[] = [];
  for (const r of rs) for (let a = 0; a < 360; a += 5) {
    const x = Math.round(info.width * (0.5 + r * Math.cos((a * Math.PI) / 180)));
    const y = Math.round(info.height * (0.5 + r * Math.sin((a * Math.PI) / 180)));
    out.push(data[(y * info.width + x) * 4 + 3]!);
  }
  return out;
}

describe('the medallions share one ring', () => {
  it('all twelve pictures: clear inside for the number, solid ring at the same place', async () => {
    for (const stat of STATS) for (const tier of TIERS) {
      const f = `milestone-${stat}-${tier}`;
      expect(Math.max(...await alphaRing(f, [0, 0.05, 0.1, 0.15, 0.19])), `${f}: number space`).toBeLessThan(8);
      expect(Math.min(...await alphaRing(f, [0.24, 0.27])), `${f}: ring`).toBeGreaterThan(200);
    }
  });
  it('the plain first medallion ends where the animation says the ring ends', async () => {
    for (const stat of STATS) expect(Math.max(...await alphaRing(`milestone-${stat}-1`, [RING_ART.r + 0.012]))).toBeLessThan(40);
  });
  it('they are drawn at one size, and the light in the animation is that size too', () => {
    expect(new Set([D.scale1, D.scale2, D.scale3, D.scale4, D.scale5, D.scale6]).size).toBe(1);
    expect(Math.abs(60 * D.scale1 * RING_ART.r - RING_R)).toBeLessThan(0.5);
    // the colour behind the number fills the opening and never shows outside the ring
    const tint = (60 * D.scale1 * D.tintFrac) / 2;
    expect(tint).toBeGreaterThan(60 * D.scale1 * 0.21);
    expect(tint).toBeLessThan(RING_R - 2);
  });
  it('the number keeps its size and place', () => { expect([D.numSize, D.numDx, D.numDy]).toEqual([26, -1, -1.5]); });
});

describe('the parts that fly in are the ones in the picture', () => {
  it('one sword at 50 and 150, a crossed pair from 500; a heart is two lobes and a point', () => {
    expect(TIERS.map((t) => partAngles('attack', t).length)).toEqual([0, 2, 2, 4, 4, 4]);
    expect(TIERS.map((t) => partAngles('health', t).length)).toEqual([0, 3, 3, 3, 3, 3]);
  });
  it('every part has art outside the ring in its direction', async () => {
    for (const [stat, key] of [['attack', 'atk'], ['health', 'hp']] as const) for (const tier of [2, 3, 4, 5, 6]) {
      const a = await alphaRing(`milestone-${key}-${tier}`, [0.32]);
      for (const q of partAngles(stat, tier)) {
        const i = Math.round((((q * 180) / Math.PI + 360) % 360) / 5) % 72;
        expect(Math.max(a[i]!, a[(i + 1) % 72]!, a[(i + 71) % 72]!), `${key} ${tier} at ${q.toFixed(2)}`).toBeGreaterThan(150);
      }
    }
  });
});

describe('a full board', () => {
  it('the badges step in on every board row, so a medallion never covers the next minion\'s number', () => {
    const css = readFileSync('packages/ui/src/styles.css', 'utf8');
    for (const [cls, side] of [['atk', 'left'], ['hp', 'right']]) {
      const m = css.match(new RegExp(`\\.zone:is\\(\\[data-zone='tavern'\\], \\[data-zone='warband'\\]\\) \\.card\\.compact \\.${cls} \\{ ${side}: calc\\(var\\(--ccw\\) \\* ([\\d.]+)\\)`));
      expect(Number(m?.[1]), cls).toBeGreaterThanOrEqual(0.03);
    }
  });
});
