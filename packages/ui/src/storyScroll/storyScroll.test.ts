import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { STORY_ADVENTURES, STORY_GOALS } from '@game/content';
import { storyGoalLine } from '../heroMinionText';
import { DROP, fallAt, openAt, PICK } from './scrollTimes';
import { openMix, pickMix } from './storyScrollMix';

/** R-FX-STORY-SCROLL-01 */
describe("Fable's adventure scrolls", () => {
  it('every adventure has its own wax seal', () => {
    for (const a of STORY_ADVENTURES) expect(existsSync(fileURLToPath(new URL(`./art/seal_${a.id}.webp`, import.meta.url))), a.id).toBe(true);
  });
  it('every goal has a tale for every adventure and Quest, with its number, in plain player text', () => {
    for (const g of STORY_GOALS) for (const a of STORY_ADVENTURES) for (const step of [1, 2, 3] as const) {
      const line = storyGoalLine(g.goal(7, step), a.id, step);
      expect(line, g.id).toMatch(/\*\*7( Gold| Attack)?\*\*/); expect(line).toMatch(/^[A-Z*].{20,95}\.$/); expect(line).not.toMatch(/—|--|undefined/);
    }
  });
  it('it is shut until its seal has flared, then opens all the way and never past it', () => {
    expect(openAt(0)).toBe(0); expect(openAt(DROP.open)).toBe(0);
    for (let t = 0; t <= DROP.end; t += 10) expect(openAt(t)).toBeLessThanOrEqual(1);
    expect(openAt(DROP.opened)).toBeCloseTo(1, 6); expect(openAt(DROP.end)).toBeCloseTo(1, 6);
  });
  it('it falls from above the screen and comes to rest', () => {
    expect(fallAt(0).y).toBeLessThan(-5); expect(Math.abs(fallAt(DROP.land).y)).toBeLessThan(0.01);
    expect(Math.abs(fallAt(700).y)).toBeLessThan(0.005);
  });
  it('one landing sound for each scroll, and the pick lands with Fable', () => {
    expect(openMix(3).filter((c) => c[1] === 'cardlanding')).toHaveLength(3);
    expect(pickMix().at(-1)![0]).toBe(PICK.land);
  });
});
