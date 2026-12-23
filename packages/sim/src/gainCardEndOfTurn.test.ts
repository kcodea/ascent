/**
 * R-GAIN-CARD-EOT-01: a card an End of Turn effect adds to your hand fires "card added to hand" reactions in that same
 * step. Steward of Spells used to push its copy straight into the hand, so Gangplank fired from `reduce`'s end-of-action
 * hand diff: after the fight was built (the buff missed that fight) and with no beat (the beat conservation sweep,
 * seed 11, found it once a tier change moved its path).
 */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { CONFIG, createRun, reduce, reduceWithPresentation, type BoardCard, type RunState } from './index';

const bc = (uid: string, cardId: string): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false } as BoardCard;
};
const run = (over: Partial<RunState>): RunState =>
  ({ ...createRun(11, 'warden', 'ascent', CONFIG.defaultLine, 'set2'), phase: 'recruit', tier: 4, embers: 10, hand: [], ...over } as RunState);
// Gangplank never picks itself (R-TARGET-03), so the board carries a second Dwarf to take the buff.
const staged = (): RunState => run({ board: [bc('g', 'dw_gangplank'), bc('st', 'stewardofspells'), bc('y', 'dw_pimm')], lastSpellCastId: 'growth' });
const pimm = CARD_INDEX['dw_pimm']!;

describe('End of Turn: a card added to hand fires Gangplank in that step (R-GAIN-CARD-EOT-01)', () => {
  it('Steward of Spells copies the spell, and Gangplank has buffed the other Dwarf before the fight is built', () => {
    const after = reduce(staged(), { type: 'faceOmen' });
    expect(after.hand.filter((c) => c.cardId === 'growth'), 'the copy arrived').toHaveLength(1);
    expect(after.phase).toBe('combat');
    const fought = after.lastCombat!.initial.player.find((m) => m.cardId === 'dw_pimm')!;
    expect([fought.attack, fought.health], 'the +3/+2 is IN the fight').toEqual([pimm.attack + 3, pimm.health + 2]);
    const home = after.board.find((c) => c.uid === 'y')!;
    expect([home.attack, home.health], 'paid once, not again by the end-of-action hand check').toEqual([pimm.attack + 3, pimm.health + 2]);
  });

  it('the buff is a presentation event under Steward of Spells\' End of Turn beat', () => {
    const { batch } = reduceWithPresentation(staged(), { type: 'faceOmen' }, true);
    const trigger = batch!.events.find((e) => e.type === 'sourceTrigger' && e.source.uid === 'st')!;
    const stat = batch!.events.find((e) => e.type === 'statsChanged' && e.target.uid === 'y');
    expect(stat, 'the buff has an event').toBeTruthy();
    expect(stat!.parentId, 'claimed by the End of Turn beat').toBe(trigger.id);
  });

  it('without a Steward nothing is copied and Gangplank does not fire', () => {
    const after = reduce(run({ board: [bc('g', 'dw_gangplank'), bc('y', 'dw_pimm')], lastSpellCastId: 'growth' }), { type: 'faceOmen' });
    const home = after.board.find((c) => c.uid === 'y')!;
    expect([home.attack, home.health]).toEqual([pimm.attack, pimm.health]);
  });
});

// Stopwatch moved to End of Turn on 2026-12-15. Its gift was pushed straight into the hand, the same gap as Steward's copy.
describe('End of Turn: Stopwatch\'s minion fires Gangplank in that step (R-GAIN-CARD-EOT-01)', () => {
  const sw = (): RunState => run({ board: [bc('g', 'dw_gangplank'), bc('w', 'n2_stopwatch_done'), bc('y', 'dw_pimm')] });
  it('the minion arrives, and Gangplank has buffed the other Dwarf before the fight is built', () => {
    const after = reduce(sw(), { type: 'faceOmen' });
    expect(after.hand.filter((c) => !CARD_INDEX[c.cardId]!.spell), 'Stopwatch gave a minion').toHaveLength(1);
    const fought = after.lastCombat!.initial.player.find((m) => m.cardId === 'dw_pimm')!;
    expect([fought.attack, fought.health], 'the +3/+2 is IN the fight').toEqual([pimm.attack + 3, pimm.health + 2]);
    const home = after.board.find((c) => c.uid === 'y')!;
    expect([home.attack, home.health], 'paid once').toEqual([pimm.attack + 3, pimm.health + 2]);
  });
  it('the buff is a presentation event under Stopwatch\'s End of Turn beat', () => {
    const { batch } = reduceWithPresentation(sw(), { type: 'faceOmen' }, true);
    const trigger = batch!.events.find((e) => e.type === 'sourceTrigger' && e.source.uid === 'w')!;
    const stat = batch!.events.find((e) => e.type === 'statsChanged' && e.target.uid === 'y');
    expect(stat, 'the buff has an event').toBeTruthy();
    expect(stat!.parentId, 'claimed by the End of Turn beat').toBe(trigger.id);
  });
});
