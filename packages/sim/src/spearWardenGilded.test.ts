import { describe, expect, it } from 'vitest';
import { makeRng, simulate, combatSide } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { createRun, gildMinion, goldenStatsFromCopies, offerBuyStats, reduce, type BoardCard, type RunState, type ShopCard } from './index';
import { bakedAuraOf, buildBoughtBody, conjuredStats, foldedAuraOf, shopArenaFor } from './recruit';
import { ARENA_EFFECTS } from '@game/core';

/** R-SPEARWARDEN-GILD-01 (owner 2026-12-24): a Gilded Spear Warden wears its death bonus exactly doubled, everywhere. */
const KNIT = CARD_INDEX['knit']!;
const D = 3;
const ench = { attack: 4 * D, health: 2 * D };
const warden = (uid: string, deaths = 0, golden = false): BoardCard => {
  const x = golden ? 2 : 1;
  return { uid, cardId: 'knit', tribe: 'undead', attack: x * (4 + 4 * deaths), health: x * (2 + 2 * deaths), keywords: [], golden } as BoardCard;
};
const run = (over: Partial<RunState> = {}): RunState => ({ ...createRun(5), phase: 'recruit', board: [], hand: [], ...over }) as RunState;
const stats = (c: { attack: number; health: number }): [number, number] => [c.attack, c.health];
type Body = { cardId: string; attack: number; health: number; golden?: boolean; keywords?: string[] };
const fight = (p: Body[], e: Body[], cardBuffs = {}) =>
  simulate(p as never, e as never, makeRng(3), CARD_INDEX, combatSide({ tier: 6, cardBuffs }), combatSide({ tier: 6 }));
const settle = (s: RunState, lastCombat: unknown): RunState =>
  reduce({ ...s, phase: 'combat', combatSettled: false, lastCombat } as unknown as RunState, { type: 'resolveCombat' });

describe('Gilded Spear Warden: exactly double the death bonus', () => {
  it('Gilded after 3 deaths: 32/16', () => {
    const c = warden('g', D);
    gildMinion(c, run({ cardBuffs: { knit: ench } }));
    expect(stats(c)).toEqual([32, 16]);
  });
  it('tripled after 3 deaths: 32/16, two copies the same, and a copy keeps its own other buffs', () => {
    const of = (n: number): BoardCard[] => Array.from({ length: n }, (_, i) => warden(`w${i}`, D));
    expect(stats(goldenStatsFromCopies(KNIT, of(3), ench))).toEqual([32, 16]);
    expect(stats(goldenStatsFromCopies(KNIT, of(2), ench))).toEqual([32, 16]);
    const [a, b, c] = of(3);
    a!.attack += 5; a!.health += 7; a!.buffs = [{ source: 'Apple', attack: 5, health: 7, count: 1 }];
    const g = goldenStatsFromCopies(KNIT, [a!, b!, c!], ench);
    expect(stats(g)).toEqual([37, 23]);
    expect(g.buffs.reduce((n, x) => n + x.attack, 0) + KNIT.attack * 2, 'the breakdown adds up').toBe(37);
  });
  it('a real triple in the run', () => {
    let s = run({ board: [warden('a', D), warden('b', D)], hand: [warden('c', D)], cardBuffs: { knit: ench } });
    s = reduce(s, { type: 'play', uid: 'c', toIndex: 0 } as never);
    const g = [...s.board, ...s.hand].find((c) => c.golden)!;
    expect(stats(g)).toEqual([32, 16]);
  });
  it('one more death: the Gilded copy gains +8/+4, the plain one +4/+2, and the run counts ONE death', () => {
    const r = fight([{ cardId: 'knit', attack: 4, health: 2 }], [{ cardId: 'omen', attack: 9, health: 40 }]);
    const s = settle(run({ board: [warden('G', 0, true), warden('P')] }), r);
    expect(stats(s.board.find((c) => c.uid === 'G')!)).toEqual([16, 8]);
    expect(stats(s.board.find((c) => c.uid === 'P')!)).toEqual([8, 4]);
    expect(s.cardBuffs.knit).toEqual({ attack: 4, health: 2 });
  });
  it('in combat a living Gilded Warden gains +8/+4 the moment another dies, on either side', () => {
    const ours: Body[] = [{ cardId: 'knit', attack: 4, health: 2 }, { cardId: 'knit', attack: 8, health: 400, golden: true }];
    const foe: Body[] = [{ cardId: 'omen', attack: 9, health: 60 }];
    for (const side of ['player', 'enemy'] as const) {
      const r = side === 'player' ? fight(ours, foe) : fight(foe, ours);
      const g = r.initial[side][1]!.uid;
      const buff = r.events.find((e) => e.type === 'buff' && e.target === g) as { attack: number; health: number } | undefined;
      expect(buff && stats(buff), side).toEqual([8, 4]);
    }
  });
  it('Rises with the doubled bonus (its own death counted once)', () => {
    const r = fight([{ cardId: 'knit', attack: 32, health: 1, golden: true, keywords: ['R'] }], [{ cardId: 'omen', attack: 9, health: 900 }], { knit: ench });
    const back = r.events.find((e) => e.type === 'reborn') as { attack: number; hp: number };
    expect([back.attack, back.hp]).toEqual([8 + 8 * (D + 1), 1 + 4 * (D + 1)]);
  });
  it('a Gilded Shop offer shows the stats it is bought at', () => {
    const s = run({ cardBuffs: { knit: ench } });
    const offer = { uid: 'o', cardId: 'knit', golden: true } as ShopCard;
    const bought = buildBoughtBody(s, offer, KNIT, false);
    expect(stats(bought)).toEqual([32, 16]);
    expect(stats(offerBuyStats(s, offer))).toEqual([32, 16]);
    expect(bakedAuraOf(s, bought)).toEqual({ attack: 24, health: 12 });
  });
  it('no other card changes: a Gilded Salandaman keeps the single bonus', () => {
    const def = CARD_INDEX['duo_salandaman']!;
    const c = { uid: 's', cardId: def.id, tribe: 'beast', attack: 8, health: 8, keywords: [], golden: false } as BoardCard;
    gildMinion(c, run({ cardBuffs: { duo_salandaman: { attack: 4, health: 4 } } }));
    expect(stats(c)).toEqual([12, 12]);
  });
});

describe('Keeper Rodrick, Gilded: ONE Gilded Spear Warden (R-RODRICK-GILDED-01)', () => {
  const ROD = 's6_u3_rodrick';
  it('combat, both sides: one Warden, Gilded, wearing the doubled bonus; plain Rodrick summons a plain one', () => {
    for (const golden of [true, false]) for (const side of ['player', 'enemy'] as const) {
      const rod: Body[] = [{ cardId: ROD, attack: 8, health: 1, golden, keywords: [] }];
      const foe: Body[] = [{ cardId: 'omen', attack: 9, health: 900 }];
      const st = combatSide({ tier: 6, cardBuffs: { knit: ench } });
      const r = side === 'player' ? simulate(rod as never, foe as never, makeRng(3), CARD_INDEX, st, combatSide({ tier: 6 })) : simulate(foe as never, rod as never, makeRng(3), CARD_INDEX, combatSide({ tier: 6 }), st);
      const made = r.events.flatMap((e) => (e.type === 'summon' && e.minion.cardId === 'knit' ? [e.minion] : []));
      expect(made, `${side} ${golden}`).toHaveLength(1);
      expect([!!made[0]!.golden, ...stats(made[0]!)]).toEqual(golden ? [true, 32, 16] : [false, 16, 8]);
    }
  });
  it('the Shop: the same Gilded body, with the Undead Aura counted once', () => {
    const rod = { uid: 'r', cardId: ROD, tribe: 'undead', attack: 8, health: 14, keywords: [], golden: true } as BoardCard;
    const s = run({ board: [rod], cardBuffs: { knit: ench }, undeadBuyAtk: 10 });
    ARENA_EFFECTS.deathrattleSummon!(shopArenaFor(s, rod), CARD_INDEX[ROD]!.effects[0]!.params!);
    const made = s.board.filter((c) => c.cardId === 'knit');
    expect(made).toHaveLength(1);
    expect([made[0]!.golden, ...stats(made[0]!)]).toEqual([true, 42, 16]);
  });
});

describe('the Undead Aura counts once on a triple (R-GILD-AURA-ONCE-01)', () => {
  const id = 's6_u3_poochy', def = CARD_INDEX[id]!;
  const triple = (fold: number, baked: number, extra = 0): { g: BoardCard; shown: number } => {
    const s0 = run({ undeadAttackBonus: fold, undeadBuyAtk: baked });
    const mk = (uid: string): BoardCard => ({ uid, cardId: id, tribe: 'undead', ...conjuredStats(s0, def), keywords: [], golden: false }) as BoardCard;
    const a = mk('a');
    if (extra) { a.attack += extra; a.buffs = [{ source: 'Apple', attack: extra, health: 0, count: 1 }]; }
    const s = reduce({ ...s0, board: [a, mk('b')], hand: [mk('c')] }, { type: 'play', uid: 'c', toIndex: 0 } as never);
    const g = [...s.board, ...s.hand].find((c) => c.golden)!;
    return { g, shown: g.attack + foldedAuraOf(s, g).attack };
  };
  it('+10 is +10, whichever card raised it, and the other buffs still add up', () => {
    const base = def.attack * 2;
    expect(triple(10, 0).shown).toBe(base + 10);
    expect(triple(0, 10).shown).toBe(base + 10);
    expect(triple(6, 4).shown).toBe(base + 10);
    const t = triple(0, 10, 7);
    expect(t.shown).toBe(base + 17);
    expect(t.g.buffs!.reduce((n, b) => n + b.attack, 0), 'the breakdown adds up').toBe(17);
  });
  it('a copy that never took the Aura does not bring the others down', () => {
    const aura = 10, c = (attack: number) => ({ attack, health: def.health, buffs: undefined });
    expect(goldenStatsFromCopies(def, [c(def.attack), c(def.attack + aura), c(def.attack + aura)], undefined, aura).attack).toBe(def.attack * 2 + aura);
  });
});
