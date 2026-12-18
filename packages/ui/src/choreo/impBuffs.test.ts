import { describe, expect, it } from 'vitest';
import type { CombatEvent } from '@game/core';
import { buffsAnImp, fromImpBuff, grinsInShop, isImpCard, lonelyImpAuras } from './impBuffs';

const ev = (e: object): CombatEvent => e as CombatEvent;
const buff = (target: string, step: number, key: string, srcCard: string): CombatEvent => ev({ type: 'buff', source: 's', target, attack: 1, health: 1, step, key, srcCard });
const aura = (step: number, key: string, srcCard: string): CombatEvent => ev({ type: 'tribeAura', aura: 'imp', side: 'player', attack: 1, health: 1, step, key, srcCard });
const cards = new Map([['i1', 'impscrap'], ['b1', 'beetle']]);

describe('which buffs are Imp buffs (R-IMP-GRIN-01)', () => {
  it('Imps are told apart by their card', () => {
    expect(isImpCard('impscrap')).toBe(true);
    expect(isImpCard('beetle')).toBe(false);
    expect(isImpCard(undefined)).toBe(false);
  });

  it('an Imp buff is one that raised the Imp Aura; "give your minions" that lands on an Imp keeps its ribbon (Chef Raag)', () => {
    const all = buff('i1', 3, 'minions', 'chefraag'), imps = buff('i1', 3, 'imps', 'chefraag');
    const log = [all, buff('b1', 3, 'minions', 'chefraag'), imps, aura(3, 'imps', 'chefraag')];
    expect(fromImpBuff(all, log)).toBe(false);
    expect(fromImpBuff(imps, log)).toBe(true);
    expect(buffsAnImp(log, 0, 2, cards)).toBe(false);
    expect(buffsAnImp(log, 0, 4, cards)).toBe(true);
  });

  it('Rouge Rogue counts too: its buff is for this combat only, so it raises no aura', () => {
    const b = buff('i1', 1, 'onImpAttackBuffImps', 'dm_chancellor');
    expect(fromImpBuff(b, [b])).toBe(true);
  });

  it('an aura with no Imp to land on is found; one that buffed an Imp is not', () => {
    const lonely = aura(5, 'x', 'dm_todd');
    const log = [buff('i1', 4, 'x', 'dm_todd'), aura(4, 'x', 'dm_todd'), lonely];
    expect(lonelyImpAuras(log, 0, 3, cards)).toEqual([lonely]);
  });

  it('in the Shop, an Imp on the board grins; another minion or a card in hand does not', () => {
    const b = [{ uid: 'i1', cardId: 'impscrap' }, { uid: 'b1', cardId: 'beetle' }];
    expect(grinsInShop(b, { targetUid: 'i1' })).toBe(true);
    expect(grinsInShop(b, { targetUid: 'b1' })).toBe(false);
    expect(grinsInShop(b, { targetUid: 'hand1' })).toBe(false);
    expect(grinsInShop(b, { targetUid: 'i1', damage: 2 })).toBe(false);
  });
});
