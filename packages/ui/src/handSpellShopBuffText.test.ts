// @vitest-environment jsdom
/**
 * R-HANDSPELL-SHOPBUFF-01 — the hand chain (`instView`, what the shop hand renders) prints Tower Shield's and Clue's
 * BOOSTED value: both are card-minted Shop spells, so the run's spell power and Sugarnova's pending next-Shop-spell
 * bonus fold in, exactly what the cast grants (owner 2026-12-03: "tower shields are not getting shop spell buffs").
 */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, spellAttackBonus, spellHealthBonus, type RunState } from '@game/sim';
import { instView } from './instView';

const runWith = (patch: Partial<RunState>): RunState => ({ ...createRun(11, 'warden', 'practice'), ...patch } as RunState);
const handText = (run: RunState, cardId: string): string => instView(
  { uid: 'h', cardId, tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false },
  run.tier, undefined, spellAttackBonus(run), spellHealthBonus(run), 0, 0, 0, 0, 0, 1, 0, undefined, undefined,
  { nextSpellBonus: run.nextSpellBonus, clueBonus: run.clueBonus ?? 0, anySpellsThisTurn: 0 },
).text;

describe('Tower Shield and Clue print their Shop spell buffs in hand (R-HANDSPELL-SHOPBUFF-01)', () => {
  const BUFFED = { spellBonus: { attack: 1, health: 2 }, nextSpellBonus: { attack: 4, health: 4 } } as Partial<RunState>;

  it('Tower Shield: +2/+1 with +1/+2 spell power and a pending +4/+4 reads +7/+7', () => {
    expect(handText(runWith(BUFFED), 'tower_shield')).toContain('{{+7/+7}}');
    expect(handText(runWith({}), 'tower_shield'), 'no buff: the printed base').toBe(CARD_INDEX['tower_shield']!.text);
  });

  it('Clue: base 1/1 + a Clue value of 2 + the same buffs reads +8/+9; its improve stays +1/+1', () => {
    const t = handText(runWith({ ...BUFFED, clueBonus: 2 }), 'clue');
    expect(t).toContain('{{+8/+9}}');
    expect(t).toContain('Improve your Clues by **+1/+1**');
  });
});
