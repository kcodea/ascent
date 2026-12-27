import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { STORY_ADVENTURES, STORY_GOALS } from '@game/content';
import { fableText, storyGoalLine, storyGoalPlain } from '../heroMinionText';
import { FireBuf } from '../felFire/fireMesh';
import { drawScrollEnergy, leftAt } from './scrollEnergyDraw';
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
  it("Fable's own card says the goal and the reward and nothing else", () => {
    for (const g of STORY_GOALS) expect(storyGoalPlain(g.goal(7, 2)), g.id).toMatch(/^[a-z*][^.]{6,45}$/);
    expect(fableText({ goal: { kind: 'friendDeath', count: 5 }, reward: { kind: 'story', adventure: 'song', step: 1 } }, false, (x) => x, false))
      .toBe('**Quest:** **5** friendly minions die. **Reward:** **Discover** a **Shout** minion.');
  });
  it('the picked scroll burns away from the bottom and its light ends up in Fable', () => {
    expect(leftAt(0)).toBe(1); expect(leftAt(PICK.burnt)).toBe(0); expect(PICK.burnt).toBeLessThan(PICK.land);
    const under = new FireBuf(80), over = new FireBuf(), paper = { x: 300, y: 100, w: 330, h: 500 };
    let most = 0;
    for (let t = 0; t <= PICK.end; t += 20) for (const c of [{ x: 900, y: 600, s: 1 }, null]) {
      under.reset(); over.reset(); drawScrollEnergy(under, over, t, paper, c);
      most = Math.max(most, over.n); expect(under.n).toBeLessThan(80);
      for (let i = 0; i < over.n * 20; i++) expect(Number.isFinite(over.v[i]!)).toBe(true);
    }
    expect(most).toBeGreaterThan(150); expect(most).toBeLessThan(1000);
    under.reset(); over.reset(); drawScrollEnergy(under, over, PICK.end - 1, paper, { x: 900, y: 600, s: 1 }); expect(over.n).toBeLessThan(5);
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
