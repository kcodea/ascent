import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { STORY_ADVENTURES, STORY_GOALS } from '@game/content';
import { fableText, storyGoalPlain } from '../heroMinionText';
import { relatedCardIds } from '../cardRefs';
import { FireBuf } from '../felFire/fireMesh';
import { drawScrollEnergy, leftAt } from './scrollEnergyDraw';
import { arriveAt, DROP, openAt, PICK } from './scrollTimes';
import { openMix, pickMix } from './storyScrollMix';

/** R-FX-STORY-SCROLL-01 */
describe("Fable's adventure scrolls", () => {
  it('every adventure has the painting of the minion it ends in', () => {
    for (const a of STORY_ADVENTURES) expect(existsSync(fileURLToPath(new URL(`../art/minions/${a.legend}.webp`, import.meta.url))), a.id).toBe(true);
  });
  it("Fable's own card says how he grows, the goal and the reward, and nothing else", () => {
    for (const g of STORY_GOALS) expect(storyGoalPlain(g.goal(7)), g.id).toMatch(/^[a-z*][^.]{6,45}$/);
    expect(fableText({ goal: { kind: 'friendDeath', count: 5 }, reward: { kind: 'evolve', into: 'fable_bard' } }, () => 'Bard'))
      .toBe('**End of Turn:** gain **+1/+1**. **Quest:** **5** friendly minions die. **Reward:** become the **Bard** and keep your stats.');
  });
  it('his hover shows the legend he will be, never another one', () => {
    expect(relatedCardIds('pip')).toEqual([]);
    expect(relatedCardIds('pip', 'fable_bard')).toEqual(['fable_bard']);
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
  it('it arrives in place, never across the title or its neighbour, and comes to rest before the seal breaks open', () => {
    for (let t = 0; t <= DROP.end; t += 10) { const a = arriveAt(t); expect(Math.abs(a.y)).toBeLessThanOrEqual(34); expect(a.s).toBeLessThanOrEqual(1.13); }
    expect(arriveAt(DROP.open)).toEqual({ al: 1, y: expect.closeTo(0, 6), s: expect.closeTo(1, 6) }); expect(DROP.rest).toBeLessThan(DROP.open);
  });
  it('one landing sound for each scroll, and the pick lands with Fable', () => {
    expect(openMix(3).filter((c) => c[1] === 'cardlanding')).toHaveLength(3);
    expect(pickMix().at(-1)![0]).toBe(PICK.land);
  });
});
