/**
 * R-S6-FORK-BASE-01: a Season 1 fork (`s6_<base>`) behaves like its base wherever the engine keyed a rule on the base id.
 * Before this, the combat Chef payout and two High King checks compared against the shipped id only.
 */
import { describe, expect, it } from 'vitest';
import { combatSide, forkBaseId, isCardOrFork, makeRng, simulate, SEASON1_FORK_PREFIX, type CombatSideState } from '@game/core';
import { CARD_INDEX, season1ForkBase } from '@game/content';
import { applyGoldSpent, HIGH_KING_EVERY } from './recruit';
import { createRun, reduce, type BoardCard, type RunState } from './index';
import { pinLiveSet } from './testPin';

pinLiveSet('set5'); // written for Season 0's Cascades and its cards

describe('the one helper', () => {
  it('maps a fork to its base and leaves every other id alone', () => {
    expect(SEASON1_FORK_PREFIX).toBe('s6_');
    expect([forkBaseId('s6_grim'), forkBaseId('grim'), forkBaseId('s6_u3_squatimus')]).toEqual(['grim', 'grim', 'u3_squatimus']);
    expect(season1ForkBase).toBe(forkBaseId); // content re-exports the core helper, not a copy
    expect([isCardOrFork('s6_dw_chef', 'dw_chef'), isCardOrFork('dw_chef', 'dw_chef'), isCardOrFork('dw_chefx', 'dw_chef'), isCardOrFork(undefined, 'dw_chef')])
      .toEqual([true, true, false, false]);
  });
});

describe('Rune of the Chef in combat: the fork pays its banked tally', () => {
  const mods = (m: Partial<CombatSideState['questMods']>) => ({ questMods: m as CombatSideState['questMods'] });
  const chefBuffs = (chefId: string) => {
    const r = simulate(
      [{ cardId: chefId, attack: 4, health: 400, chefGrantedLast: 12 }, { cardId: 'dw_soldier', attack: 1, health: 400 }],
      [{ cardId: 'sandbag', attack: 0, health: 40000 }], makeRng(4), CARD_INDEX,
      combatSide({ tier: 6, tribes: ['dwarf'], ...mods({ runeChef: true }) }), combatSide({ tier: 1 }));
    const chef = r.initial.player.find((m) => m.cardId === chefId)!;
    return r.events.filter((e) => e.type === 'buff' && e.source === chef.uid);
  };
  it('buffs a Dwarf by exactly the banked total, as the base does', () => {
    expect(CARD_INDEX['s6_dw_chef']).toBeDefined();
    const fork = chefBuffs('s6_dw_chef');
    expect(fork.length, "the fork's Rally never fired").toBeGreaterThan(0);
    expect(fork.every((b) => b.type === 'buff' && b.attack === 12 && b.health === 12)).toBe(true);
    expect(fork.length).toBe(chefBuffs('dw_chef').length);
  });
});

describe('Rune of the High King: the fork Brill', () => {
  const brill = (uid: string, goldTick: number, cardId = 's6_dw_brill'): BoardCard =>
    ({ uid, cardId, tribe: 'dwarf', attack: 8, health: 10, keywords: [], golden: false, goldTick } as unknown as BoardCard);
  const buyHighKing = (board: BoardCard[]): RunState => {
    const s = { ...createRun(7), wave: 7, phase: 'recruit', embers: 60, hand: [], board, runeforgeOffer: ['rune_high_king'] } as RunState;
    const after = reduce(s, { type: 'buyRune', index: 0 }) as RunState;
    expect(after.ownedRunes, 'High King was bought').toContain('rune_high_king');
    return after;
  };
  it('a fork already past the new 8 is held just short of a payout, exactly as the base Brill is', () => {
    // The purchase itself spends Gold after the clamp, so compare against the base rather than a fixed number.
    const tick = (cardId: string) => buyHighKing([brill('k', 9, cardId)]).board.find((c) => c.uid === 'k')!.goldTick;
    expect(tick('s6_dw_brill')).toBe(tick('dw_brill'));
    expect(tick('s6_dw_brill')).toBeLessThan(HIGH_KING_EVERY);
  });
  it("the fork's payout pulses the rune", () => {
    const s = { ...buyHighKing([brill('k', 0)]), hand: [] } as RunState;
    const before = s.runeProcs?.['rune_high_king'] ?? 0;
    applyGoldSpent(s, HIGH_KING_EVERY);
    expect(s.hand.length, 'the fork paid').toBeGreaterThan(0);
    expect(s.runeProcs?.['rune_high_king'] ?? 0).toBe(before + 1);
  });
});

describe('next-combat banks: the cast beat names the run\'s own fork', () => {
  const casts = (questMods: CombatSideState['questMods'], poolIds?: string[]) => {
    const r = simulate(
      [{ cardId: 'dw_soldier', attack: 1, health: 400 }],
      [{ cardId: 'sandbag', attack: 0, health: 40000 }], makeRng(3), CARD_INDEX,
      combatSide({ tier: 6, questMods, ...(poolIds ? { poolIds } : {}) }), combatSide({ tier: 1 }));
    return r.events.filter((e) => e.type === 'bankedCast').map((e) => (e.type === 'bankedCast' ? e.spellId : ''));
  };
  it('Overflowing Crypt (cast inline at Start of Combat)', () => {
    expect(CARD_INDEX['s6_sp_overflowingcrypt']).toBeDefined();
    expect(casts({ bankedSkeletons: 3 }, ['s6_sp_overflowingcrypt', 'dw_soldier'])).toEqual(['s6_sp_overflowingcrypt']);
    expect(casts({ bankedSkeletons: 2 })).toEqual(['sp_overflowingcrypt']); // no pinned pool: the shipped spell
    expect(casts({ bankedSkeletons: 2 }, ['sp_overflowingcrypt'])).toEqual(['sp_overflowingcrypt']); // a pool without the fork
  });
  it('Rally Offensive (cast in the opening)', () => {
    expect(CARD_INDEX['s6_rallyoffensive']).toBeDefined();
    expect(casts({ rallyDouble: true }, ['s6_rallyoffensive'])).toEqual(['s6_rallyoffensive']);
    expect(casts({ rallyDouble: true })).toEqual(['rallyoffensive']);
  });
});

describe('Veinstorm rune grants hand over the pinned set\'s fork', () => {
  const buy = (runeId: string, setId: 'set6' | undefined) => {
    const base = setId ? createRun(7, undefined, 'ascent', undefined, setId) : createRun(7);
    const s = { ...base, wave: 7, phase: 'recruit', embers: 60, hand: [], board: [], runeforgeOffer: [runeId] } as RunState;
    const after = reduce(s, { type: 'buyRune', index: 0 }) as RunState;
    expect(after.ownedRunes, `${runeId} was bought`).toContain(runeId);
    return after.hand.map((c) => c.cardId);
  };
  it.each(['rune_red_storm', 'rune_storming_veins'])('%s', (runeId) => {
    expect(buy(runeId, 'set6')).toContain('s6_veinstorm');
    expect(buy(runeId, 'set6')).not.toContain('veinstorm');
    expect(buy(runeId, undefined)).toContain('veinstorm'); // a set without the fork keeps the shipped spell
  });
});
