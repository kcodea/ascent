import { describe, expect, it } from 'vitest';
import type { CrateRarity, PackCard } from '@game/progression';
import { flipHalfMs } from './cardFlip';
import { HOLO_CHARGE_MS, HOLO_HOLD_MS } from './holoPull';
import { runPace, runPlan, STACK_RUN } from './stackRun';

const card = (rarity: CrateRarity, over: Partial<PackCard> = {}): PackCard => ({ rewardId: 'x', rarity, guaranteed: false, duplicate: null, ...over });
const HOLD = 450;
const waitOf = (c: PackCard): number => runPlan([c], HOLD).cards[0]!.wait;

describe('the pace of a stack that plays itself (R-PROG-PACK-51)', () => {
  it('keeps the numbers the owner sent', () => {
    expect(STACK_RUN).toMatchObject({ packMs: 1200, cardMs: 140, epicExtraMs: 500, lookMs: 650 });
  });

  it('a Legendary, an Ancient and a holographic version play at the standard speed', () => {
    for (const r of ['legendary', 'ancient'] as const) {
      const c = runPlan([card(r)], HOLD).cards[0]!;
      expect(c).toMatchObject({ pace: 'standard', turn: 2 * flipHalfMs(r, false), wait: 2 * flipHalfMs(r, false) + HOLD });
    }
    const h = runPlan([card('common', { holo: true })], HOLD).cards[0]!;
    expect(h).toMatchObject({ pace: 'standard', turn: 2 * flipHalfMs('common', false), wait: 2 * flipHalfMs('common', false) + HOLO_CHARGE_MS + HOLO_HOLD_MS });
  });

  it('an Epic is slower than a Common, and quicker than an Epic opened by hand', () => {
    expect(runPace(card('epic'))).toBe('epic');
    expect(waitOf(card('epic'))).toBe(640);
    expect(waitOf(card('epic'))).toBeGreaterThan(waitOf(card('common')));
    expect(runPlan([card('epic')], HOLD).cards[0]!.turn).toBeLessThan(2 * flipHalfMs('epic', false));
  });

  it('the cards turn one after another, and the look waits for the last of them', () => {
    const p = runPlan([card('common'), card('epic'), card('rare', { guaranteed: true })], HOLD);
    expect(p.cards.map((c) => c.at)).toEqual([0, 140, 780]);
    expect(p.end).toBe(780 + STACK_RUN.turnMs); // a quick card still turning when the next would have started
    expect(runPlan([card('legendary')], HOLD).end).toBe(2 * flipHalfMs('legendary', false) + HOLD);
  });
});
