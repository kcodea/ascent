/**
 * CHRONOS REPEATS EVERY END OF TURN EFFECT (owner ruling 2026-12-02, R-CHRONOS-ALL-EOT-01: "yes it all end of turn
 * effects"). The audit found four End of Turn effects that ran OUTSIDE the `endOfTurnRepeats` loop and so fired once
 * whatever Chronos said: Aevor's Tempest, Rune of the Coffers, Rune of Shopkeep (in `applyEndOfTurn`) and Re-Pete's
 * Second Hand (the reducer's End-of-Turn tail; covered in `ancientsRepete.test.ts`). Each now fires once per repeat:
 * Chronos 2, Gilded Chronos 3, two Chronos still 2 (best one counts).
 */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import type { SourceTriggerEvent } from '@game/core';
import { createRun, endOfTurnRepeats, heroPowerText, reduceWithPresentation, tempestGrantOf, type BoardCard, type RunState } from './index';
import { applyEndOfTurn } from './recruit';

const body = (uid: string, cardId = 'b2_packstrider'): BoardCard =>
  ({ uid, cardId, tribe: CARD_INDEX[cardId]!.tribe, attack: 2, health: 2, keywords: [], golden: false }) as BoardCard;
const chronos = (uid: string, golden = false): BoardCard =>
  ({ uid, cardId: 'chronos', tribe: 'neutral', attack: 5, health: 7, keywords: [], golden }) as BoardCard;

/** The Chronos line-ups and the repeat count each must give. Chronos sits in the MIDDLE so it is never an end. */
const LINEUPS: Array<{ name: string; mid: BoardCard[]; reps: number }> = [
  { name: 'no Chronos', mid: [], reps: 1 },
  { name: 'Chronos', mid: [chronos('c')], reps: 2 },
  { name: 'Gilded Chronos', mid: [chronos('c', true)], reps: 3 },
  { name: 'two Chronos (best one counts)', mid: [chronos('c1'), chronos('c2')], reps: 2 },
];
const shop = (heroId: string, mid: BoardCard[], over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(3, heroId), phase: 'recruit', board: [body('L'), ...mid, body('R')], hand: [], ...over }) as RunState;

describe('Aevor\'s Tempest repeats with Chronos', () => {
  for (const { name, mid, reps } of LINEUPS) {
    it(`${name}: both ends gain +4/+4 x${reps}`, () => {
      const s = shop('aevor', mid, { tempestKills: 15 });
      expect(endOfTurnRepeats(s)).toBe(reps);
      expect(tempestGrantOf(s)).toBe(4);
      applyEndOfTurn(s);
      const l = s.board[0]!, r = s.board[s.board.length - 1]!;
      expect([l.attack, l.health]).toEqual([2 + 4 * reps, 2 + 4 * reps]);
      expect([r.attack, r.health]).toEqual([2 + 4 * reps, 2 + 4 * reps]);
    });
  }
  it('one beat per repeat, and the printed grant stays the per-fire +4/+4', () => {
    const s = shop('aevor', [chronos('c', true)], { tempestKills: 15 });
    const { batch } = reduceWithPresentation(s, { type: 'faceOmen' }, true);
    const beats = batch!.events.filter((e): e is SourceTriggerEvent => (e as { type: string }).type === 'sourceTrigger' && (e as SourceTriggerEvent).source.label === 'Tempest');
    expect(beats.length).toBe(3);
    expect(heroPowerText(s)).toContain('+4/+4');
  });
  it('below the 15-kill unlock Chronos still gives nothing', () => {
    const s = shop('aevor', [chronos('c')], { tempestKills: 14 });
    applyEndOfTurn(s);
    expect([s.board[0]!.attack, s.board[0]!.health]).toEqual([2, 2]);
  });
});

describe('Rune of the Coffers repeats with Chronos', () => {
  for (const { name, mid, reps } of LINEUPS) {
    it(`${name}: +${reps} max Gold`, () => {
      const s = shop('warden', mid, { runeCoffers: true, maxGoldBonus: 0, runeCoffersGold: 0 });
      applyEndOfTurn(s);
      expect(s.maxGoldBonus).toBe(reps);
      expect(s.runeCoffersGold, 'the badge total counts every fire').toBe(reps);
    });
  }
});

describe('Rune of Shopkeep repeats with Chronos', () => {
  for (const { name, mid, reps } of LINEUPS) {
    it(`${name}: the upgrade cost drops by ${3 * reps}`, () => {
      const s = shop('warden', mid, { runeShopkeep: true, upgradeCost: 20 });
      applyEndOfTurn(s);
      expect(s.upgradeCost).toBe(20 - 3 * reps);
    });
  }
  it('still floored at the minimum', () => {
    const s = shop('warden', [chronos('c', true)], { runeShopkeep: true, upgradeCost: 4 });
    applyEndOfTurn(s);
    expect(s.upgradeCost).toBe(0);
  });
});

describe('every repeat counts as an End-of-Turn trigger (Parliament of Flame)', () => {
  it('Coffers + Shopkeep + Tempest with Chronos: 6 triggers', () => {
    const s = shop('aevor', [chronos('c')], { tempestKills: 15, runeCoffers: true, runeShopkeep: true, upgradeCost: 20, lastEotFires: 0 });
    applyEndOfTurn(s);
    expect(s.lastEotFires).toBe(6);
  });
});
