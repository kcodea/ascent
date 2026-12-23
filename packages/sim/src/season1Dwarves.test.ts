/**
 * SEASON 1 DWARVES (set 6, owner planner board 2026-12-21). Every changed Dwarf is a fork (`s6_<base>`) and the season adds
 * Charlie. One block per card, through the real reducer / `simulate` in every phase the card works in, plus the pool:
 * `poolFor('set6')` holds the forks and Charlie and never their bases.
 */
import { describe, expect, it } from 'vitest';
import { ALE_IDS, combatSide, makeRng, simulate, type BoardMinion, type CardDef, type CombatEvent } from '@game/core';
import { CARD_INDEX, EQUIPMENT_INDEX, SETS, equipmentOf, forkedCardId, poolFor } from '@game/content';
import { createRun, reduce, type Action, type BoardCard, type RunState } from './index';
import { equipmentCostOf, equipmentState } from './equipment';
import { applyGoldSpent, BRILL_ID, goldSpentEvery, noteSpellCast } from './recruit';

const SET = 'set6';
const card = (id: string, uid: string, over: Partial<BoardCard> = {}): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false, ...over } as BoardCard;
};
const run = (board: BoardCard[], hand: BoardCard[] = [], over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(11, 'warden', 'ascent', undefined, SET), phase: 'recruit', embers: 60, tier: 6, discover: undefined, discoverQueue: undefined, board, hand, ...over } as RunState);
const act = (s: RunState, a: Action): RunState => reduce(s, a);
const at = (s: RunState, uid: string): BoardCard => [...s.board, ...s.hand].find((c) => c.uid === uid)!;
const play = (s: RunState, uid: string): RunState => act(s, { type: 'play', uid, toIndex: s.board.length });
const sell = (s: RunState, uid: string): RunState => act(s, { type: 'sell', uid });
const from = (c: BoardCard, source: string) =>
  (c.buffs ?? []).filter((b) => b.source === source).reduce((t, b) => ({ attack: t.attack + b.attack, health: t.health + b.health }), { attack: 0, health: 0 });
const armed = (id: string, uid: string, progress = 0, over: Partial<BoardCard> = {}): BoardCard =>
  card(id, uid, { minionQuestOwner: uid, minionQuestProgress: progress, ...over });
/** Any successful action reaches the boundary that pays a full Quest: sell a filler. */
const poke = (s: RunState): RunState => sell({ ...s, board: [...s.board, card('sandbag', 'poke')] }, 'poke');
const discovers = (s: RunState): number => (s.discover ? 1 : 0) + (s.discoverQueue?.length ?? 0);
const isDwarf = (id: string): boolean => [CARD_INDEX[id]!.tribe, CARD_INDEX[id]!.tribe2].includes('dwarf') || !!CARD_INDEX[id]!.universalTribe;
/** Distinct plain non-Dwarf bodies to sell (distinct ids, so nothing triples). */
const FODDER_IDS = Object.values(CARD_INDEX)
  .filter((c) => !c.spell && !c.universalTribe && c.tribe !== 'dwarf' && c.tribe2 !== 'dwarf' && c.tier <= 3 && c.effects.length === 0 && !c.ruby && !c.keywords.includes('M') && !c.quest && !/Choose One|Discover|Shout|Magnetic/.test(c.text))
  .map((c) => c.id);
let fodderN = 0;
const FODDER = (uid: string) => card(FODDER_IDS[fodderN++ % FODDER_IDS.length]!, uid);

const FORKS: Record<string, string> = {
  dw3_salezarsails: 's6_dw3_salezarsails', dw_piggy: 's6_dw_piggy', dw3_pourman: 's6_dw3_pourman', dw_brunni: 's6_dw_brunni',
  dw_goldminer: 's6_dw_goldminer', dw_wardkeeper: 's6_dw_wardkeeper', dw_bladethrower: 's6_dw_bladethrower', dw_anvilshade: 's6_dw_anvilshade',
  dw3_championinu: 's6_dw3_championinu', dw_chef: 's6_dw_chef', dw_brill: 's6_dw_brill', dw3_valyou: 's6_dw3_valyou', dw3_tankerchief: 's6_dw3_tankerchief',
};

describe('the Season 1 pool', () => {
  const pool = poolFor(SET);
  it.each(Object.entries(FORKS))('%s is replaced by its fork %s', (baseId, forkId) => {
    expect(CARD_INDEX[forkId], forkId).toBeTruthy();
    expect(pool.buyable.some((c) => c.id === forkId), `${forkId} is drawable`).toBe(true);
    expect(pool.all.some((c) => c.id === baseId), `${baseId} is out`).toBe(false);
    expect(forkedCardId(SET, baseId), 'a grant by the base id resolves to the fork').toBe(forkId);
  });
  it('Charlie is new and drawable; the Rushing Soldier token replaces the Charging Soldier', () => {
    expect(pool.buyable.some((c) => c.id === 's6_dw_charlie')).toBe(true);
    expect(pool.all.some((c) => c.id === 'dw_soldier')).toBe(false);
    expect(CARD_INDEX['s6_dw_soldier']).toMatchObject({ name: 'Rushing Soldier', token: true, attackOnSummon: true, attack: 3, health: 1 });
    expect(pool.buyable.some((c) => c.id === 's6_dw_soldier'), 'a token is never drawable').toBe(false);
  });
  it('the shipped cards are untouched', () => {
    expect(CARD_INDEX['dw3_salezarsails']).toMatchObject({ attack: 3, health: 1 });
    expect(CARD_INDEX['dw_brill']).toMatchObject({ tier: 6, attack: 5, health: 8 });
    expect(CARD_INDEX['dw_chef']!.text).toBe('Whenever you play a **Dwarf**, give your **Dwarves +6/+5**.');
    expect(CARD_INDEX['dw_soldier']!.name).toBe('Charging Soldier');
    expect(poolFor('set5').buyable.some((c) => c.id === 'dw_chef')).toBe(true);
    expect(poolFor('set5').all.some((c) => c.id.startsWith('s6_'))).toBe(false);
    expect(SETS.set6.enabled).toBe(false);
  });
});

describe('stat and tier moves', () => {
  it.each([
    ['s6_dw_brunni', 3, 5, 2],
    ['s6_dw_goldminer', 2, 3, 4],
    ['s6_dw_wardkeeper', 3, 6, 2],
    ['s6_dw_bladethrower', 3, 4, 4],
    ['s6_dw3_championinu', 4, 6, 5],
    ['s6_dw_brill', 7, 8, 10],
    ['s6_dw3_tankerchief', 6, 5, 11],
    ['s6_dw3_salezarsails', 2, 2, 5],
    ['s6_dw_piggy', 1, 2, 3],
    ['s6_dw3_pourman', 2, 3, 4],
    ['s6_dw_charlie', 5, 6, 10],
  ] as const)('%s is Tier %i, %i/%i', (id, tier, attack, health) => {
    expect(CARD_INDEX[id]).toMatchObject({ tier, attack, health, tribe: 'dwarf' });
  });
  it.each(['dw_brunni', 'dw_wardkeeper', 'dw_bladethrower', 'dw_brill', 'dw3_tankerchief'])('%s keeps its base mechanics and text', (baseId) => {
    const f = CARD_INDEX[FORKS[baseId]!]!;
    const b = CARD_INDEX[baseId]!;
    expect(f.effects).toEqual(b.effects);
    expect(f.keywords).toEqual(b.keywords);
    expect([f.text, f.goldenText]).toEqual([b.text, b.goldenText]);
  });
});

describe('Sailsey: when you Sell a minion, give your Dwarves +1/+2', () => {
  it('selling ANOTHER minion buffs every Dwarf, itself included, and no non-Dwarf; permanent', () => {
    let s = run([card('s6_dw3_salezarsails', 'z'), card('dw_brunni', 'a'), FODDER('n'), FODDER('m')]);
    s = sell(s, 'n');
    expect(from(at(s, 'z'), 'Sailsey')).toEqual({ attack: 1, health: 2 });
    expect(from(at(s, 'a'), 'Sailsey')).toEqual({ attack: 1, health: 2 });
    expect(from(at(s, 'm'), 'Sailsey')).toEqual({ attack: 0, health: 0 });
    expect(at(s, 'a').attack).toBe(CARD_INDEX['dw_brunni']!.attack + 1);
    s = sell(s, 'm');
    expect(from(at(s, 'a'), 'Sailsey'), 'every sale').toEqual({ attack: 2, health: 4 });
  });
  it('selling Sailsey itself does nothing (it has left the board)', () => {
    const s = sell(run([card('s6_dw3_salezarsails', 'z'), card('dw_brunni', 'a')]), 'z');
    expect(from(at(s, 'a'), 'Sailsey')).toEqual({ attack: 0, health: 0 });
  });
  it('Gilded gives +2/+4', () => {
    const s = sell(run([card('s6_dw3_salezarsails', 'z', { golden: true }), card('dw_brunni', 'a'), FODDER('n')]), 'n');
    expect(from(at(s, 'a'), 'Sailsey')).toEqual({ attack: 2, health: 4 });
  });
});

describe('Piggy: Quest, Sell 5 minions, +1 max Gold', () => {
  it('pays at 5, not at 4; Gilded +2', () => {
    expect(CARD_INDEX['s6_dw_piggy']!.quest!.goal).toEqual({ kind: 'sell', count: 5 });
    expect(poke(run([armed('s6_dw_piggy', 'q', 4)])).maxGoldBonus ?? 0).toBe(1);
    expect(poke(run([armed('s6_dw_piggy', 'q', 3)])).maxGoldBonus ?? 0, 'not at 4').toBe(0);
    expect(poke(run([armed('s6_dw_piggy', 'q', 4, { golden: true })])).maxGoldBonus ?? 0).toBe(2);
  });
});

describe('Pluck: Tier 2, Quest spend 30 Gold, Discover a Tier 5 Dwarf', () => {
  it('pays at 30, not at 29; Gilded opens two', () => {
    expect(CARD_INDEX['s6_dw_goldminer']!.quest!.goal).toEqual({ kind: 'goldSpent', count: 30 });
    const s = poke(run([armed('s6_dw_goldminer', 'q', 30)]));
    expect(discovers(s)).toBe(1);
    for (const id of s.discover!) {
      expect(CARD_INDEX[id]!.tier, id).toBe(5);
      expect(isDwarf(id), id).toBe(true);
    }
    expect(discovers(poke(run([armed('s6_dw_goldminer', 'q', 29)]))), 'not at 29').toBe(0);
    expect(discovers(poke(run([armed('s6_dw_goldminer', 'q', 30, { golden: true })])))).toBe(2);
  });
});

describe("Pourman: Equip Pourman's Keg (1), get a random Dwarven Ale", () => {
  const equipped = (golden = false): RunState => play(run([], [card('s6_dw3_pourman', 'p', { golden })]), 'p');
  it('grants the Season 1 Keg at 1 Gold', () => {
    const s = equipped();
    expect(equipmentOf(CARD_INDEX['s6_dw3_pourman'])?.id).toBe('s6_pourmans_keg');
    expect(equipmentState(s).available.map((g) => g.equipmentId)).toEqual(['s6_pourmans_keg']);
    expect(equipmentCostOf(s, EQUIPMENT_INDEX.s6_pourmans_keg!)).toBe(1);
  });
  it('a use puts one Dwarven Ale in HAND (not cast); Gilded gets two', () => {
    const before = equipped();
    const s = act(before, { type: 'activateEquipment' });
    expect(before.embers - s.embers).toBe(1);
    expect(s.hand).toHaveLength(1);
    expect(ALE_IDS).toContain(s.hand[0]!.cardId);
    expect(s.equipmentSpellCasts ?? [], 'nothing was cast').toHaveLength(0);
    const g = act(equipped(true), { type: 'activateEquipment' }).hand.filter((c) => c.cardId !== 'discoverspell');
    expect(g).toHaveLength(2);
    expect(g.every((c) => ALE_IDS.includes(c.cardId))).toBe(true);
  });
  it('the shipped Pourman still casts', () => {
    expect(equipmentOf(CARD_INDEX['dw3_pourman'])?.id).toBe('pourmans_keg');
  });
});

describe('Champion Inu: after you cast a Dwarven Ale, give your Dwarves +2/+3', () => {
  it('SHOP: an Ale cast gives each Dwarf +2/+3, never a non-Dwarf', () => {
    const s = run([card('s6_dw3_championinu', 'inu'), card('dw_brunni', 'd'), FODDER('n')]);
    noteSpellCast(s, CARD_INDEX['wo_mine']!);
    expect(from(at(s, 'inu'), 'Champion Inu')).toEqual({ attack: 2, health: 3 });
    expect(from(at(s, 'd'), 'Champion Inu')).toEqual({ attack: 2, health: 3 });
    expect(from(at(s, 'n'), 'Champion Inu')).toEqual({ attack: 0, health: 0 });
  });
  it('SHOP: Gilded gives +4/+6', () => {
    const s = run([card('s6_dw3_championinu', 'inu', { golden: true }), card('dw_brunni', 'd')]);
    noteSpellCast(s, CARD_INDEX['wo_mine']!);
    expect(from(at(s, 'd'), 'Champion Inu')).toEqual({ attack: 4, health: 6 });
  });
  it('COMBAT: a mid-fight Ale cast gives +2/+3 too', () => {
    const caster: CardDef = {
      id: 's6_inu_caster', name: 'Ale Caster', tribe: 'neutral', tier: 1, attack: 1, health: 80, keywords: ['RL'],
      effects: [{ on: 'onAttack', do: 'rallyCastNamedSpell', params: { spellId: 'wo_mine' } }], text: '',
    };
    const cards: Record<string, CardDef> = { ...CARD_INDEX, [caster.id]: caster };
    const bm = (id: string, over: Partial<BoardMinion> = {}): BoardMinion =>
      ({ cardId: id, attack: cards[id]!.attack, health: cards[id]!.health, keywords: [...cards[id]!.keywords], ...over } as unknown as BoardMinion);
    const out = simulate([bm(caster.id), bm('s6_dw3_championinu', { health: 200 })], [bm('sandbag', { attack: 0, health: 300 })], makeRng(1), cards, combatSide({ tier: 6 }), combatSide({ tier: 6 }));
    const inu = out.initial.player[1]!.uid;
    const buffs = out.events.filter((e): e is Extract<CombatEvent, { type: 'buff' }> => e.type === 'buff' && e.target === inu);
    expect(buffs.length).toBeGreaterThan(0);
    expect(buffs[0]).toMatchObject({ attack: 2, health: 3 });
  });
});

describe('Chef Gary Toast: whenever you play a Dwarf, give your minions +2/+3', () => {
  it('a Dwarf played buffs EVERY friendly minion (non-Dwarves too, the Chef too)', () => {
    let s = run([card('s6_dw_chef', 'c'), FODDER('n')], [card('dw_brunni', 'b')]);
    s = play(s, 'b');
    expect(from(at(s, 'c'), 'Chef Gary Toast')).toEqual({ attack: 2, health: 3 });
    expect(from(at(s, 'n'), 'Chef Gary Toast')).toEqual({ attack: 2, health: 3 });
    expect(from(at(s, 'b'), 'Chef Gary Toast')).toEqual({ attack: 2, health: 3 });
  });
  it('a non-Dwarf played does nothing', () => {
    const f = FODDER('x');
    const s = play(run([card('s6_dw_chef', 'c'), FODDER('n')], [f]), 'x');
    expect(from(at(s, 'n'), 'Chef Gary Toast')).toEqual({ attack: 0, health: 0 });
  });
  it('Gilded gives +4/+6; the shipped Chef still buffs Dwarves only', () => {
    let s = run([card('s6_dw_chef', 'c', { golden: true }), FODDER('n')], [card('dw_brunni', 'b')]);
    s = play(s, 'b');
    expect(from(at(s, 'n'), 'Chef Gary Toast')).toEqual({ attack: 4, health: 6 });
    let o = run([card('dw_chef', 'c'), FODDER('n')], [card('dw_brunni', 'b')]);
    o = play(o, 'b');
    expect(from(at(o, 'n'), 'Chef Gary Toast')).toEqual({ attack: 0, health: 0 });
  });
});

describe('Valyou: when you Sell a minion, gain +3/+3; every 3 triggers also 1 Gold', () => {
  it('the 3rd sale pays 1 extra Gold, every sale +3/+3', () => {
    let s = run([card('s6_dw3_valyou', 'v'), FODDER('a'), FODDER('b'), FODDER('c')]);
    const d: number[] = [];
    for (const u of ['a', 'b', 'c']) { const before = s.embers; s = sell(s, u); d.push(s.embers - before); }
    expect(d[1]).toBe(d[0]);
    expect(d[2]! - d[1]!).toBe(1);
    expect(from(at(s, 'v'), 'Valyou')).toEqual({ attack: 9, health: 9 });
    expect(at(s, 'v').soldProgress).toBe(0);
  });
  it('Gilded: +6/+6 and 2 Gold every 3', () => {
    let s = run([card('s6_dw3_valyou', 'v', { golden: true }), FODDER('a'), FODDER('b'), FODDER('c')]);
    const d: number[] = [];
    for (const u of ['a', 'b', 'c']) { const before = s.embers; s = sell(s, u); d.push(s.embers - before); }
    expect(d[2]! - d[1]!).toBe(2);
    expect(from(at(s, 'v'), 'Valyou')).toEqual({ attack: 18, health: 18 });
  });
});

describe('Dwarf King, Brill: High King follows the fork', () => {
  it("the rune's 8 Gold rule reads the fork; without the rune it is the printed 10", () => {
    expect(goldSpentEvery('s6_dw_brill', 10, false, true)).toBe(8);
    expect(goldSpentEvery('s6_dw_brill', 10, false, false)).toBe(10);
    expect(goldSpentEvery(BRILL_ID, 10, false, true)).toBe(8);
    const s = run([card('s6_dw_brill', 'k')]);
    s.questFlags = { ...(s.questFlags ?? {}), runeHighKing: true };
    applyGoldSpent(s, 7);
    expect(s.hand).toHaveLength(0);
    applyGoldSpent(s, 1);
    expect(s.hand).toHaveLength(1);
    expect(isDwarf(s.hand[0]!.cardId)).toBe(true);
  });
});

// ── combat ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const bm = (id: string, over: Partial<BoardMinion> = {}): BoardMinion =>
  ({ cardId: id, attack: CARD_INDEX[id]!.attack, health: CARD_INDEX[id]!.health, keywords: [...CARD_INDEX[id]!.keywords], ...over } as unknown as BoardMinion);
const fight = (mine: BoardMinion[], foes: BoardMinion[], seed = 3) =>
  simulate(mine, foes, makeRng(seed), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 6 }));
type Attack = Extract<CombatEvent, { type: 'attack' }>;
const attacks = (evs: CombatEvent[]): Attack[] => evs.filter((e): e is Attack => e.type === 'attack');

describe('Anvilshade: Echo, summon a Rushing Soldier that gains its Attack and attacks immediately', () => {
  it('summons the Season 1 token, which attacks at once with Anvilshade\'s Attack', () => {
    const out = fight([bm('s6_dw_anvilshade', { attack: 9, health: 1 })], [bm('sandbag', { attack: 5, health: 300 })]);
    type Summon = Extract<CombatEvent, { type: 'summon' }>;
    const sum = out.events.find((e): e is Summon => e.type === 'summon' && e.minion.cardId === 's6_dw_soldier');
    expect(sum, 'the Rushing Soldier is summoned').toBeTruthy();
    expect(sum!.minion.name).toBe('Rushing Soldier');
    const strike = attacks(out.events).find((a) => a.attacker === sum!.minion.uid);
    expect(strike, 'it attacks immediately').toBeTruthy();
    expect(out.events.some((e) => e.type === 'summon' && e.minion.cardId === 'dw_soldier'), 'never the old token').toBe(false);
  });
});

describe('Charlie: Charge. After 4 minions attack, this attacks', () => {
  /** Big, slow bodies so the fight runs long and nobody dies early. */
  const wall = (n: number) => Array.from({ length: n }, () => bm('sandbag', { attack: 1, health: 400 }));
  /** Replays the rule over the log: after every 4th attack by ANOTHER minion (either side), Charlie's next strike comes
   *  next, out of turn. Returns how many times it was owed and how many of those it took. */
  function check(evs: CombatEvent[], charlie: string, strikes = 1): { owed: number; taken: number } {
    const as = attacks(evs);
    let seen = 0; let owed = 0; let taken = 0;
    for (let i = 0; i < as.length; i++) {
      if (as[i]!.attacker === charlie) continue;
      seen++;
      if (seen % 4 !== 0) continue;
      // Charlie must still be alive at that point: stop once it has died.
      const deadAt = evs.findIndex((e) => e.type === 'death' && e.target === charlie);
      if (deadAt >= 0 && evs.indexOf(as[i]!) > deadAt) break;
      owed++;
      const next = as.slice(i + 1, i + 1 + strikes);
      if (next.length === strikes && next.every((a) => a.attacker === charlie)) taken++;
    }
    return { owed, taken };
  }

  it('strikes out of turn after every 4th attack by another minion, counting both sides', () => {
    const out = fight([bm('s6_dw_charlie', { health: 900 }), ...wall(2)], wall(3));
    const charlie = out.initial.player[0]!.uid;
    const r = check(out.events, charlie);
    expect(r.owed).toBeGreaterThanOrEqual(3);
    expect(r.taken).toBe(r.owed);
    // Both sides fed the count: the 4 swings before its first bonus strike include an enemy swing.
    const as = attacks(out.events).filter((a) => a.attacker !== charlie).slice(0, 4);
    const enemyUids = new Set(out.initial.enemy.map((m) => m.uid));
    expect(as.some((a) => enemyUids.has(a.attacker))).toBe(true);
    expect(as.some((a) => !enemyUids.has(a.attacker))).toBe(true);
  });

  it('its own swings never count', () => {
    const out = fight([bm('s6_dw_charlie', { health: 900 }), ...wall(1)], wall(1));
    const charlie = out.initial.player[0]!.uid;
    const others = attacks(out.events).filter((a) => a.attacker !== charlie);
    const firstBonusIdx = out.events.indexOf(others[3]!);
    const nextAttack = attacks(out.events.slice(firstBonusIdx + 1))[0]!;
    expect(nextAttack.attacker, 'the 4th OTHER swing, not the 4th swing overall').toBe(charlie);
  });

  it('works the same on the enemy side', () => {
    const out = fight(wall(3), [bm('s6_dw_charlie', { health: 900 }), ...wall(2)]);
    const charlie = out.initial.enemy[0]!.uid;
    const r = check(out.events, charlie);
    expect(r.owed).toBeGreaterThanOrEqual(3);
    expect(r.taken).toBe(r.owed);
  });

  it('Gilded strikes twice each time', () => {
    const out = fight([bm('s6_dw_charlie', { health: 900, golden: true }), ...wall(2)], wall(3));
    const charlie = out.initial.player[0]!.uid;
    const r = check(out.events, charlie, 2);
    expect(r.owed).toBeGreaterThanOrEqual(2);
    expect(r.taken).toBe(r.owed);
  });

  it('has Charge: its own swings take half the hit back', () => {
    const out = fight([bm('s6_dw_charlie', { health: 900 })], [bm('sandbag', { attack: 4, health: 400 })]);
    const charlie = out.initial.player[0]!.uid;
    const swing = out.events.findIndex((e) => e.type === 'attack' && e.attacker === charlie);
    const hitBack = out.events.slice(swing).find((e): e is Extract<CombatEvent, { type: 'dmg' }> => e.type === 'dmg' && e.target === charlie);
    expect(out.events[swing]).toMatchObject({ charge: true });
    expect(hitBack?.amount).toBe(2);
  });

  it('is deterministic', () => {
    const a = fight([bm('s6_dw_charlie'), ...wall(2)], wall(3), 9);
    const b = fight([bm('s6_dw_charlie'), ...wall(2)], wall(3), 9);
    expect(JSON.stringify(a.events)).toBe(JSON.stringify(b.events));
  });
});
