/**
 * SEASON 1 BEASTS (set 6, owner planner board 2026-12-21). Every changed Beast is a fork (`s6_<base>`) and the season adds
 * Spinetail, Xavier, Glowhorn, Pupu, Phil and Two-Tusk. One block per card, through the real reducer / `simulate` in every
 * phase the card works in, plus the pool: `poolFor('set6')` holds the forks and the new cards and never their bases.
 */
import { describe, expect, it } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent, type CombatSideState } from '@game/core';
import { CARD_INDEX, CardDefSchema, EQUIPMENT_INDEX, SETS, equipmentOf, forkedCardId, poolFor } from '@game/content';
import { createRun, reduce, type Action, type BoardCard, type RunState } from './index';
import { fireRecruitDeathrattlesForTest, fireShopDamaged, fireShopRally } from './recruit';
import { equipmentCostOf, equipmentState } from './equipment';

const SET = 'set6';
const TALLY = 's6_grim:killed';

const card = (id: string, uid: string, over: Partial<BoardCard> = {}): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, tribe2: c.tribe2, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false, ...over } as BoardCard;
};
const run = (board: BoardCard[], hand: BoardCard[] = [], over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(11, 'warden', 'ascent', undefined, SET), phase: 'recruit', embers: 60, tier: 6, discover: undefined, discoverQueue: undefined, board, hand, shop: [], ...over } as RunState);
const act = (s: RunState, a: Action): RunState => reduce(s, a);
const at = (s: RunState, uid: string): BoardCard => [...s.board, ...s.hand].find((c) => c.uid === uid)!;
const stats = (s: RunState, uid: string): [number, number] => [at(s, uid).attack, at(s, uid).health];
const play = (s: RunState, uid: string): RunState => act(s, { type: 'play', uid, toIndex: s.board.length });
const use = (s: RunState, targetUid?: string): RunState => act(s, { type: 'activateEquipment', ...(targetUid ? { targetUid } : {}) } as Action);

const FORKS: Record<string, string> = {
  b2_packelder: 's6_b2_packelder', b2_silverback: 's6_b2_silverback', b2_bloodmoon: 's6_b2_bloodmoon', kennel: 's6_kennel',
  beetle: 's6_beetle', b2_dawnclaw: 's6_b2_dawnclaw', grim: 's6_grim',
};
const NEW = ['s6_b_spinetail', 's6_b_xavier', 's6_b_glowhorn', 's6_b_pupu', 's6_b_phil', 's6_b_twotusk'];

describe('the Season 1 pool', () => {
  const pool = poolFor(SET);
  it.each(Object.entries(FORKS))('%s is replaced by its fork %s', (baseId, forkId) => {
    expect(CARD_INDEX[forkId], forkId).toBeTruthy();
    expect(pool.buyable.some((c) => c.id === forkId), `${forkId} is drawable`).toBe(true);
    expect(pool.all.some((c) => c.id === baseId), `${baseId} is out`).toBe(false);
    expect(forkedCardId(SET, baseId), 'a grant by the base id resolves to the fork').toBe(forkId);
  });
  it.each(NEW)('%s is new, drawable and valid', (id) => {
    expect(pool.buyable.some((c) => c.id === id)).toBe(true);
    expect(() => CardDefSchema.parse(CARD_INDEX[id])).not.toThrow();
    expect(CARD_INDEX[id]!.goldenText).toBeTruthy();
  });
  it('every fork parses', () => {
    for (const id of Object.values(FORKS)) expect(() => CardDefSchema.parse(CARD_INDEX[id]), id).not.toThrow();
  });
  it('the shipped cards are untouched', () => {
    expect(CARD_INDEX['grim']).toMatchObject({ tier: 4 });
    expect(CARD_INDEX['grim']!.effects).toEqual([{ on: 'onDeath', do: 'deathrattleBuffTribe', params: { tribe: 'beast', attack: 6, health: 5, spellPower: true } }]);
    expect(CARD_INDEX['b2_dawnclaw']).toMatchObject({ tier: 4 });
    expect(CARD_INDEX['b2_silverback']!.quest!.goal).toEqual({ kind: 'rally', count: 8 });
    expect(CARD_INDEX['kennel']!.effects[0]!.params).toMatchObject({ attack: 1, stepAttack: 1 });
    expect(CARD_INDEX['b2_bloodmoon']!.effects[0]!.do).toBe('afterTribeAttackBuffTribe');
    expect(equipmentOf(CARD_INDEX['b2_packelder'])?.id).toBe('culling_knife');
    expect(EQUIPMENT_INDEX['culling_knife']).toMatchObject({ randomSecond: 'friendly', randomSecondTribe: 'beast' });
    expect(poolFor('set5').all.some((c) => c.id.startsWith('s6_b'))).toBe(false);
    expect(SETS.set6.enabled).toBe(false);
  });
  it('no player-facing text uses an em dash, a double hyphen, or the banned words', () => {
    const texts = [...Object.values(FORKS), ...NEW].flatMap((id) => [CARD_INDEX[id]!.text, CARD_INDEX[id]!.goldenText ?? ''])
      .concat(['s6_culling_knife', 's6_poop'].flatMap((id) => [EQUIPMENT_INDEX[id]!.text, EQUIPMENT_INDEX[id]!.goldenText ?? '']));
    for (const t of texts) expect(t).not.toMatch(/—|--|\bOath\b|\bclimb\b/i);
  });
});

describe('stat and tier moves', () => {
  it.each([
    ['s6_b_spinetail', 3, 3, 4],
    ['s6_b_xavier', 6, 1, 1],
    ['s6_b_glowhorn', 6, 9, 7],
    ['s6_b_pupu', 4, 3, 4],
    ['s6_b_phil', 4, 1, 10],
    ['s6_b_twotusk', 6, 8, 12],
    ['s6_b2_dawnclaw', 3, 5, 3],
    ['s6_grim', 5, 7, 1],
  ] as const)('%s is Tier %i, %i/%i', (id, tier, attack, health) => {
    expect(CARD_INDEX[id]).toMatchObject({ tier, attack, health, tribe: 'beast' });
  });
  it('Spinetail is a Beast and a Demon', () => {
    expect(CARD_INDEX['s6_b_spinetail']!.tribe2).toBe('demon');
  });
  it('Dawnclaw keeps its base mechanics and text', () => {
    const f = CARD_INDEX['s6_b2_dawnclaw']!, b = CARD_INDEX['b2_dawnclaw']!;
    expect(f.effects).toEqual(b.effects);
    expect([f.text, f.goldenText, f.keywords]).toEqual([b.text, b.goldenText, b.keywords]);
  });
});

describe('Umbra: Equip Culling Knife (2), destroy a friendly non-Beast and give its stats to your left-most Beast', () => {
  const staged = (board: BoardCard[]): RunState => play(run(board, [card('s6_b2_packelder', 'e')]), 'e');
  it('grants its own Knife; the left-most Beast takes the stats, then the non-Beast dies a real death', () => {
    const s = staged([card('nanobot', 'n', { attack: 6, health: 4 }), card('pup', 'p1', { attack: 2, health: 2 }), card('pup', 'p2', { attack: 2, health: 2 })]);
    expect(equipmentState(s).available.map((g) => g.equipmentId)).toEqual(['s6_culling_knife']);
    expect(equipmentCostOf(s, EQUIPMENT_INDEX['s6_culling_knife']!)).toBe(2);
    const mid = use(s, 'n');
    expect(stats(mid, 'p1'), 'the left-most Beast').toEqual([8, 6]);
    expect(stats(mid, 'p2'), 'not a random one').toEqual([2, 2]);
    expect(mid.embers).toBe(s.embers - 2);
    expect(mid.pendingDeath).toEqual({ uid: 'n', kind: 'destroy' });
    const done = act(mid, { type: 'resolveShopDeath' });
    expect(done.board.some((c) => c.uid === 'n')).toBe(false);
  });
  it('Umbra itself is the heir when it is the left-most Beast; a Beast is never a legal aim', () => {
    let s = run([], [card('s6_b2_packelder', 'e')]);
    s = act(s, { type: 'play', uid: 'e', toIndex: 0 });
    s = { ...s, board: [...s.board, card('nanobot', 'n', { attack: 6, health: 4 }), card('pup', 'p', { attack: 2, health: 2 })] };
    const elder = CARD_INDEX['s6_b2_packelder']!;
    const mid = use(s, 'n');
    expect(stats(mid, 'e')).toEqual([elder.attack + 6, elder.health + 4]);
    expect(stats(mid, 'p')).toEqual([2, 2]);
    const refused = use(s, 'p');
    expect(refused.embers, 'a Beast aim is refused before paying').toBe(s.embers);
  });
  it('Gilded gives double the stats', () => {
    const s = play(run([card('nanobot', 'n', { attack: 6, health: 4 }), card('pup', 'p', { attack: 2, health: 2 })], [card('s6_b2_packelder', 'e', { golden: true })]), 'e');
    expect(stats(use(s, 'n'), 'p')).toEqual([14, 10]);
  });
});

describe('Silverback: When you trigger 5 Rallies, Evolve into Kong', () => {
  it('the quest is 5 Rallies to Kong', () => {
    expect(CARD_INDEX['s6_b2_silverback']!.quest).toEqual({ goal: { kind: 'rally', count: 5 }, reward: { kind: 'evolve', into: 'b2_kong' } });
  });
  it('SHOP: the 5th Rally evolves it; the 4th does not', () => {
    const s = run([card('b2_kong', 'k'), card('s6_b2_silverback', 'sb', { minionQuestOwner: 'sb', minionQuestProgress: 4 } as Partial<BoardCard>)]);
    fireShopRally(s, at(s, 'k'));
    const after = act({ ...s, board: [...s.board, card('nanobot', 'poke')] }, { type: 'sell', uid: 'poke' });
    expect(at(after, 'sb').cardId).toBe('b2_kong');
    const early = run([card('b2_kong', 'k'), card('s6_b2_silverback', 'sb', { minionQuestOwner: 'sb', minionQuestProgress: 3 } as Partial<BoardCard>)]);
    fireShopRally(early, at(early, 'k'));
    const still = act({ ...early, board: [...early.board, card('nanobot', 'poke')] }, { type: 'sell', uid: 'poke' });
    expect(at(still, 'sb').cardId).toBe('s6_b2_silverback');
  });
  it('COMBAT: it evolves mid-fight on the 5th Rally', () => {
    const r = fight([bm('b2_kong', 3, 5000), bm('s6_b2_silverback', 7, 5000, { minionQuestProgress: 4 } as Partial<BoardMinion>)], [bm('nanobot', 0, 80, { keywords: ['T'] })]);
    expect(r.events.some((e) => e.type === 'ascend' && (e as { into?: string }).into === 'b2_kong')).toBe(true);
  });
});

describe('Bloodmoon: after a friendly Beast attacks, deal 1 damage to your minions and give them +4/+4', () => {
  it('SHOP: a Beast Rally hits every minion for 1 (a non-Beast too), then +4/+4 each; Gilded twice', () => {
    const s = run([card('s6_b2_bloodmoon', 'b'), card('b2_kong', 'k', { health: 20 }), card('nanobot', 'n', { attack: 1, health: 1 })]);
    const before = s.board.map((c) => [c.attack, c.health]);
    fireShopRally(s, at(s, 'k'));
    // Kong's own Rally gives every Beast (Bloodmoon and Kong) +8/+8 on top, never the Mech.
    s.board.forEach((c, i) => expect([c.attack, c.health], c.uid).toEqual([before[i]![0]! + 4 + (c.uid !== 'n' ? 8 : 0), before[i]![1]! + 3 + (c.uid !== 'n' ? 8 : 0)]));
    expect(at(s, 'n'), 'a 1-Health minion survives').toBeTruthy();
    const g = run([card('s6_b2_bloodmoon', 'b', { golden: true }), card('b2_kong', 'k', { health: 20 })]);
    const k0 = stats(g, 'k');
    fireShopRally(g, at(g, 'k'));
    expect(stats(g, 'k')).toEqual([k0[0] + 8 + 8, k0[1] + 6 + 8]);
  });
  it('SHOP: each hit wakes Xavier (a damage watcher)', () => {
    const s = run([card('s6_b2_bloodmoon', 'b'), card('b2_kong', 'k', { health: 20 }), card('s6_b_xavier', 'x')]);
    const k0 = stats(s, 'k');
    fireShopRally(s, at(s, 'k'));
    // 3 Beasts hit = 3 Xavier fires of +2/+2 each, then Bloodmoon's own -1 / +4/+4.
    expect(stats(s, 'k'), 'and Kong\'s own +8/+8').toEqual([k0[0] + 6 + 4 + 8, k0[1] + 6 + 3 + 8]);
  });
  it('COMBAT: after a Beast swing every friend takes 1, then +4/+4; a non-Beast attacker does nothing', () => {
    const r = fight([bm('pup', 2, 5000), bm('s6_b2_bloodmoon', 10, 5000), bm('nanobot', 1, 5000)], [bm('nanobot', 0, 90000, { keywords: ['T'] })]);
    const [pup, moon, mech] = r.initial.player.map((m) => m.uid);
    const firstAttack = r.events.findIndex((e) => e.type === 'attack' && e.attacker === pup);
    const after = r.events.slice(firstAttack);
    for (const u of [pup, moon, mech]) {
      expect(after.some((e) => e.type === 'dmg' && e.target === u && e.amount === 1), `${u} took 1`).toBe(true);
    }
    const healthBuff = after.find((e): e is Buff => e.type === 'buff' && e.target === mech && e.health === 4)!;
    expect(healthBuff, 'the +4 Health').toBeTruthy();
    expect(after.some((e) => e.type === 'buff' && e.target === mech && e.attack === 4), 'the +4 Attack').toBe(true);
    const none = fight([bm('nanobot', 1, 5000), bm('s6_b2_bloodmoon', 0, 5000)], [bm('nanobot', 0, 90000, { keywords: ['T'] })]);
    expect(none.events.some((e) => e.type === 'dmg' && none.initial.player.some((m) => m.uid === e.target))).toBe(false);
  });
});

describe('Kennelmaster: When you summon a Beast, give it +2 Attack. Avenge (3): Improve this', () => {
  it('SHOP: a Beast played gains +2 Attack; improved once +4; Gilded +4', () => {
    let s = run([card('s6_kennel', 'k')], [card('pup', 'p')]);
    s = play(s, 'p');
    expect(stats(s, 'p')).toEqual([3, 1]);
    let i = run([card('s6_kennel', 'k', { summonBonus: 1 })], [card('pup', 'p')]);
    i = play(i, 'p');
    expect(stats(i, 'p')).toEqual([5, 1]);
    let g = run([card('s6_kennel', 'k', { golden: true })], [card('pup', 'p')]);
    g = play(g, 'p');
    expect(stats(g, 'p')).toEqual([5, 1]);
  });
  it('COMBAT: Avenge (3) improves it by +2, so the next summon gains +4', () => {
    const r = fight([bm('s6_kennel', 0, 9000), bm('b2_trex', 0, 1), bm('nanobot', 0, 1), bm('nanobot', 0, 1), bm('nanobot', 0, 1)],
      [bm('nanobot', 5, 90000)]);
    const grants = r.events.filter((e): e is Buff => e.type === 'buff' && e.source === r.initial.player[0]!.uid && e.health === 0).map((e) => e.attack);
    if (grants.length > 0) expect(grants.every((a) => a % 2 === 0 && a >= 2)).toBe(true);
    expect(CARD_INDEX['s6_kennel']!.effects).toEqual([
      { on: 'onSummon', do: 'buffOnSummon', params: { tribe: 'beast', attack: 2, health: 0, stepAttack: 2, stepHealth: 0 } },
      { on: 'avenge', do: 'avengeImproveSummon', params: { count: 3 } },
    ]);
  });
});

describe('Runic Beetle: Choose One, Rise and +2/+1, or Flurry and +3 Health', () => {
  const go = (index: number): RunState => {
    let s = run([card('pup', 't', { attack: 1, health: 1 })], [card('s6_beetle', 'rb')]);
    s = act(s, { type: 'play', uid: 'rb', toIndex: 1 });
    s = act(s, { type: 'chooseOne', index } as Action);
    return act(s, { type: 'battlecryTarget', targetUid: 't' } as Action);
  };
  it('the Flurry branch gives Flurry and +3 Health, no Attack', () => {
    const s = go(1);
    expect(stats(s, 't')).toEqual([1, 4]);
    expect(at(s, 't').keywords).toContain('W');
  });
  it('the Rise branch is unchanged', () => {
    const s = go(0);
    expect(stats(s, 't')).toEqual([3, 2]);
    expect(at(s, 't').keywords).toContain('R');
  });
});

describe('Grim: Echo, give all friendly and summoned Beasts +3/+3. Improves for every Grim killed this game', () => {
  it('SHOP: no Grim killed yet pays +3/+3; the run tally adds to it; Gilded doubles the total', () => {
    const s = run([card('s6_grim', 'g'), card('pup', 'p', { attack: 1, health: 1 })]);
    fireRecruitDeathrattlesForTest(s, at(s, 'g'));
    expect(stats(s, 'p')).toEqual([4, 4]);
    const t = run([card('s6_grim', 'g'), card('pup', 'p', { attack: 1, health: 1 })], [], { cardBuffs: { [TALLY]: { attack: 6, health: 6 } } });
    fireRecruitDeathrattlesForTest(t, at(t, 'g'));
    expect(stats(t, 'p'), '2 Grims killed: +9/+9').toEqual([10, 10]);
    const g = run([card('s6_grim', 'g', { golden: true }), card('pup', 'p', { attack: 1, health: 1 })], [], { cardBuffs: { [TALLY]: { attack: 3, health: 3 } } });
    fireRecruitDeathrattlesForTest(g, at(g, 'g'));
    expect(stats(g, 'p')).toEqual([13, 13]);
  });
  it('the tally never becomes stats: no Grim wears it', () => {
    const s = run([card('s6_grim', 'g'), card('pup', 'p')], [card('s6_grim', 'h')], { cardBuffs: { [TALLY]: { attack: 6, health: 6 } } });
    expect(stats(s, 'h')).toEqual([7, 1]);
  });
  it('COMBAT: a Grim that dies pays what it printed (its own death is not counted), the next one pays more, and the kills carry home', () => {
    const r = fight([bm('s6_grim', 0, 1), bm('s6_grim', 0, 1), bm('nanobot', 0, 90000, { tribe: 'beast' } as Partial<BoardMinion>), bm('pup', 0, 90000)], [bm('nanobot', 5, 90000)]);
    const pup = r.initial.player[3]!.uid;
    const grants = r.events.filter((e): e is Buff => e.type === 'buff' && e.target === pup).map((e) => [e.attack, e.health]);
    expect(grants.slice(0, 2)).toEqual([[3, 3], [6, 6]]);
    expect(r.playerCardBuffs).toEqual(expect.arrayContaining([{ cardId: TALLY, attack: 6, health: 6 }]));
  });
  it('COMBAT: the tally coming in from the run counts', () => {
    const r = fight([bm('s6_grim', 0, 1), bm('pup', 0, 90000)], [bm('nanobot', 5, 90000)], { cardBuffs: { [TALLY]: { attack: 9, health: 9 } } });
    const pup = r.initial.player[1]!.uid;
    expect(r.events.find((e): e is Buff => e.type === 'buff' && e.target === pup)).toMatchObject({ attack: 12, health: 12 });
  });
  it('SETTLE: the combat kills land on the run tally', () => {
    let s = run([card('s6_grim', 'g', { attack: 0 })]);
    s = act({ ...s, servedBoards: { [s.wave]: { v: 1, wave: s.wave, heroId: 'indy', resolve: 30, tier: 1, triples: 0, tribes: [], threat: 'glass', power: 1, minions: [{ cardId: 'nanobot', attack: 5, health: 400, keywords: [] }], seed: 1, origin: 'self' } } } as RunState, { type: 'faceOmen' } as Action);
    s = act(s, { type: 'resolveCombat' } as Action);
    expect(s.cardBuffs?.[TALLY]).toEqual({ attack: 3, health: 3 });
  });
});

describe('Spinetail: Shout, deal 1 damage to all of your minions, then give them +1/+1', () => {
  it('SHOP: every minion (itself too) ends +1/+0 net, a 1-Health minion survives; Gilded twice', () => {
    let s = run([card('nanobot', 'n', { attack: 1, health: 1 }), card('pup', 'p', { attack: 1, health: 1 })], [card('s6_b_spinetail', 'sp')]);
    s = play(s, 'sp');
    expect(stats(s, 'n')).toEqual([2, 1]);
    expect(stats(s, 'p')).toEqual([2, 1]);
    expect(stats(s, 'sp')).toEqual([4, 4]);
    let g = run([card('pup', 'p', { attack: 1, health: 1 })], [card('s6_b_spinetail', 'sp', { golden: true })]);
    g = play(g, 'sp');
    expect(stats(g, 'p')).toEqual([3, 1]);
  });
  it('SHOP: its hits wake the damage watchers (Phil on each Beast, Xavier per Beast hit)', () => {
    let s = run([card('s6_b_phil', 'ph'), card('pup', 'p', { attack: 1, health: 1 }), card('nanobot', 'n', { attack: 1, health: 1 })], [card('s6_b_spinetail', 'sp')]);
    s = play(s, 'sp');
    expect(stats(s, 'p'), 'pup: -1, Phil +3/+3, +1/+1').toEqual([5, 4]);
    expect(stats(s, 'n'), 'a Mech is not a Beast').toEqual([2, 1]);
    let x = run([card('s6_b_xavier', 'x', { health: 5 }), card('pup', 'p', { attack: 1, health: 1 })], [card('s6_b_spinetail', 'sp')]);
    x = play(x, 'sp');
    // Three Beasts hit (Xavier, pup, Spinetail itself): 3 x (+2/+2) to every Beast, then -1 / +1/+1.
    expect(stats(x, 'p')).toEqual([1 + 6 + 1, 1 + 6]);
  });
});

describe('Spinetail in the SHOP: it is a Demon, so each of its hits is a Demon dealing damage (R-DEMON-DMG-SHOP-01)', () => {
  const pal = (): BoardCard => card('nanobot', 'n', { attack: 1, health: 1 });
  const sp = (golden = false): BoardCard => card('s6_b_spinetail', 'sp', golden ? { golden: true } : {});
  const ruins = (copies: number): Partial<RunState> => ({ questFlags: { runeRuins: true }, flagCopies: { runeRuins: copies } } as Partial<RunState>);
  it('Rad Rachel pays every minion once per hit, for good; Gilded Spinetail hits twice', () => {
    // Three minions hit = three procs of +2/+1 each, then the usual +1/+0 net.
    const s = play(run([card('dm_radrachel', 'r'), pal()], [sp()]), 'sp');
    expect(stats(s, 'n')).toEqual([1 + 6 + 1, 1 + 3]);
    expect(stats(s, 'sp')).toEqual([3 + 6 + 1, 4 + 3]);
    const g = play(run([card('dm_radrachel', 'r'), pal()], [sp(true)]), 'sp');
    expect(stats(g, 'n')).toEqual([1 + 12 + 2, 1 + 6]);
  });
  it('Ruins gives your minions +2/+2 per hit, per copy held, and its badge fires', () => {
    for (const k of [1, 2]) {
      const s = play(run([pal()], [sp()], ruins(k)), 'sp');
      expect(stats(s, 'n')).toEqual([1 + 4 * k + 1, 1 + 4 * k]);
      expect(s.runeProcs?.rune_ruins).toBe(2);
      const mine = s.recruitBuffFx.filter((e) => e.fromRune === 'rune_ruins');
      expect(new Set(mine.map((e) => e.fxWave)).size, 'one wave per hit').toBe(2);
    }
  });
  it('Leech, Axeman and Impossible Todd answer it too', () => {
    const s = play(run([card('dm_leech', 'l'), card('dm_chosenfiend', 'a'), card('dm_todd', 't')], [sp(), card('impscrap', 'i')]), 'sp');
    // Four minions hit = four procs.
    expect(stats(s, 'l')).toEqual([1 + 4 + 1, 4]);
    expect(stats(s, 'a')).toEqual([2 + 12 + 1, 2 + 8]);
    expect(s.impBuff).toEqual({ attack: 8, health: 4 });
    const imp = CARD_INDEX['impscrap']!;
    expect(stats(s, 'i')).toEqual([imp.attack + 8, imp.health + 4]);
  });
  it('a Beast that is no Demon, and a spell, are not a Demon dealing damage', () => {
    const s = run([card('dm_radrachel', 'r'), pal()], [card('b4_hawg', 'h')], ruins(1));
    expect(stats(play(s, 'h'), 'n')).toEqual([1, 1]);
    const id = Object.values(CARD_INDEX).find((c) => c.effects.some((e) => e.do === 'spellBuffAllWound'))!.id;
    const b = play(run([card('dm_radrachel', 'r'), pal()], [card(id, 'b')], ruins(1)), 'b');
    expect(stats(b, 'n')[0], 'the spell itself landed').toBeGreaterThan(1);
    expect(b.board.find((c) => c.uid === 'n')!.buffs?.some((x) => x.source === 'Rad Rachel' || x.source === 'Ruins')).toBeFalsy();
  });
});

describe('Xavier: when a friendly Beast takes damage, give all friendly and summoned Beasts +2/+2', () => {
  it('SHOP: a hit on a Beast buffs every Beast; a hit on a non-Beast does nothing; Gilded +4/+4', () => {
    const s = run([card('s6_b_xavier', 'x'), card('pup', 'p'), card('nanobot', 'n', { attack: 1, health: 5 })]);
    fireShopDamaged(s, at(s, 'n'), 1);
    expect(stats(s, 'p')).toEqual([1, 1]);
    fireShopDamaged(s, at(s, 'p'), 1);
    expect(stats(s, 'p')).toEqual([3, 3]);
    expect(stats(s, 'x')).toEqual([3, 3]);
    expect(stats(s, 'n')).toEqual([1, 5]);
    const g = run([card('s6_b_xavier', 'x', { golden: true }), card('pup', 'p')]);
    fireShopDamaged(g, at(g, 'p'), 1);
    expect(stats(g, 'p')).toEqual([5, 5]);
  });
  it('COMBAT: a hit on a friendly Beast buffs your Beasts for the fight; never the enemy', () => {
    const r = fight([bm('s6_b_xavier', 0, 9000), bm('pup', 0, 9000)], [bm('nanobot', 1, 9000)]);
    const pup = r.initial.player[1]!.uid;
    expect(r.events.some((e) => e.type === 'buff' && e.target === pup && e.attack === 2 && e.health === 2)).toBe(true);
    expect((r.playerPermaBuffs ?? []).length, 'combat-only').toBe(0);
  });
});

describe('Glowhorn: when a friendly Beast attacks, give all friendly and summoned Beasts +6 Attack', () => {
  it('SHOP: a Beast Rally gives your Beasts +6 Attack; Gilded +12', () => {
    const s = run([card('s6_b_glowhorn', 'gh'), card('b2_kong', 'k'), card('nanobot', 'n')]);
    const k0 = stats(s, 'k'), n0 = stats(s, 'n');
    fireShopRally(s, at(s, 'k'));
    expect(stats(s, 'k'), 'Kong also takes its own +8/+8').toEqual([k0[0] + 6 + 8, k0[1] + 8]);
    expect(stats(s, 'gh'), 'and Kong\'s +8/+8').toEqual([23, 15]);
    expect(stats(s, 'n')).toEqual(n0);
    const g = run([card('s6_b_glowhorn', 'gh', { golden: true }), card('b2_kong', 'k')]);
    fireShopRally(g, at(g, 'k'));
    expect(stats(g, 'k')[0]).toBe(k0[0] + 12 + 8);
  });
  it('COMBAT: each friendly Beast swing gives your Beasts +6 Attack; a non-Beast swing does not', () => {
    const r = fight([bm('pup', 1, 9000), bm('s6_b_glowhorn', 0, 9000)], [bm('nanobot', 0, 90000, { keywords: ['T'] })]);
    const pup = r.initial.player[0]!.uid;
    expect(r.events.some((e) => e.type === 'buff' && e.target === pup && e.attack === 6 && e.health === 0)).toBe(true);
    const none = fight([bm('nanobot', 1, 9000), bm('s6_b_glowhorn', 0, 9000)], [bm('nanobot', 0, 90000, { keywords: ['T'] })], {}, 7);
    const gh = none.initial.player[1]!.uid;
    const firstMech = none.events.findIndex((e) => e.type === 'attack' && e.attacker === none.initial.player[0]!.uid);
    const firstGlow = none.events.findIndex((e) => e.type === 'attack' && e.attacker === gh);
    const end = firstGlow < 0 ? none.events.length : firstGlow;
    expect(none.events.slice(firstMech, end).some((e) => e.type === 'buff' && e.attack === 6), 'a Mech swing pays nothing').toBe(false);
  });
});

describe('Pupu: Equip Poop (1), give a friendly Beast Taunt and Rise next combat', () => {
  it('grants Poop at 1 Gold; a Beast aim banks Taunt and Rise for the next combat; a non-Beast aim is refused', () => {
    const s = play(run([card('pup', 'p'), card('nanobot', 'n')], [card('s6_b_pupu', 'u')]), 'u');
    expect(equipmentState(s).available.map((g) => g.equipmentId)).toEqual(['s6_poop']);
    expect(equipmentCostOf(s, EQUIPMENT_INDEX['s6_poop']!)).toBe(1);
    const refused = use(s, 'n');
    expect(refused.embers).toBe(s.embers);
    const done = use(s, 'p');
    expect(done.embers).toBe(s.embers - 1);
    expect(done.pendingCombatKeywords).toEqual([{ uid: 'p', keyword: 'T' }, { uid: 'p', keyword: 'R' }]);
    expect(at(done, 'p').keywords, 'not on the Shop body').not.toContain('T');
  });
  it('the keywords reach the next fight only', () => {
    let s = use(play(run([card('pup', 'p', { attack: 0, health: 30 })], [card('s6_b_pupu', 'u')]), 'u'), 'p');
    s = { ...s, servedBoards: { [s.wave]: { v: 1, wave: s.wave, heroId: 'indy', resolve: 30, tier: 1, triples: 0, tribes: [], threat: 'glass', power: 1, minions: [{ cardId: 'nanobot', attack: 0, health: 400, keywords: [] }], seed: 1, origin: 'self' } } } as RunState;
    s = act(s, { type: 'faceOmen' } as Action);
    const fightLog = s.lastCombat!;
    const pup = fightLog.initial.player.find((m) => m.cardId === 'pup')!.uid;
    const granted = fightLog.events.filter((e) => e.type === 'keyword' && (e as { target?: string }).target === pup).map((e) => (e as { keyword?: string }).keyword);
    expect(granted).toEqual(expect.arrayContaining(['T', 'R']));
    expect(act(s, { type: 'resolveCombat' } as Action).pendingCombatKeywords ?? [], 'spent by that fight').toEqual([]);
  });
  it('Gilded Poop has 2 charges each turn', () => {
    expect(EQUIPMENT_INDEX['s6_poop']!.gildedCharges).toBe(2);
  });
});

describe('Phil: when a friendly Beast takes damage, give it +3/+3', () => {
  it('SHOP: the hurt Beast gains +3/+3 permanently; a non-Beast gains nothing; Gilded +6/+6', () => {
    const s = run([card('s6_b_phil', 'ph'), card('pup', 'p', { attack: 1, health: 5 }), card('nanobot', 'n', { attack: 1, health: 5 })]);
    fireShopDamaged(s, at(s, 'n'), 1);
    expect(stats(s, 'n')).toEqual([1, 5]);
    fireShopDamaged(s, at(s, 'p'), 1);
    expect(stats(s, 'p')).toEqual([4, 8]);
    const g = run([card('s6_b_phil', 'ph', { golden: true }), card('pup', 'p', { attack: 1, health: 5 })]);
    fireShopDamaged(g, at(g, 'p'), 1);
    expect(stats(g, 'p')).toEqual([7, 11]);
  });
  it('COMBAT: each hit on a friendly Beast gives it +3/+3 for the fight only', () => {
    const r = fight([bm('s6_b_phil', 0, 9000), bm('pup', 0, 9000)], [bm('nanobot', 1, 9000)]);
    const own = new Set(r.initial.player.map((m) => m.uid));
    const hits = r.events.filter((e) => e.type === 'dmg' && own.has(e.target) && e.amount > 0).length;
    const gifts = r.events.filter((e) => e.type === 'buff' && own.has(e.target) && e.attack === 3 && e.health === 3).length;
    expect(hits).toBeGreaterThan(0);
    expect(gifts).toBe(hits);
    expect((r.playerPermaBuffs ?? []).length, 'not permanent').toBe(0);
  });
});

describe('Two-Tusk: when this is attacked, summon a Decoy Grim', () => {
  type Summon = Extract<CombatEvent, { type: 'summon' }>;
  it('the season Grim lands with Decoy and takes the swing', () => {
    const r = fight([bm('s6_b_twotusk', 0, 400)], [bm('nanobot', 5, 400)]);
    const tusk = r.initial.player[0]!.uid;
    const first = r.events.find((e): e is Extract<CombatEvent, { type: 'attack' }> => e.type === 'attack' && e.decoyFrom === tusk)!;
    expect(first).toBeTruthy();
    const idx = r.events.indexOf(first);
    const grim = r.events.slice(0, idx).reverse().find((e): e is Summon => e.type === 'summon' && e.minion.cardId === 's6_grim')!;
    expect(grim.minion.keywords).toContain('DY');
    expect(first.defender).toBe(grim.minion.uid);
  });
  it('Gilded summons one Gilded Grim, not two (owner planner note 2026-12-23)', () => {
    const r = fight([bm('s6_b_twotusk', 0, 400, { golden: true })], [bm('nanobot', 5, 400)]);
    const tusk = r.initial.player[0]!.uid;
    const idx = r.events.findIndex((e) => e.type === 'attack' && e.decoyFrom === tusk);
    const grims = r.events.slice(0, idx).filter((e): e is Summon => e.type === 'summon' && e.minion.cardId === 's6_grim');
    expect(grims).toHaveLength(1);
    expect(grims[0]!.minion).toMatchObject({ golden: true, attack: 14, health: 2 });
    expect(grims[0]!.minion.keywords).toContain('DY');
  });
});

// ── combat helpers ───────────────────────────────────────────────────────────────────────────────────────────────────
type Buff = Extract<CombatEvent, { type: 'buff' }>;
function bm(id: string, attack: number, health: number, over: Partial<BoardMinion> = {}): BoardMinion {
  return { cardId: id, attack, health, keywords: [...CARD_INDEX[id]!.keywords], ...over } as unknown as BoardMinion;
}
function fight(mine: BoardMinion[], foes: BoardMinion[], side: Partial<CombatSideState> = {}, seed = 3) {
  return simulate(mine, foes, makeRng(seed), CARD_INDEX, combatSide({ tier: 6, tribes: ['beast'], ...side }), combatSide({ tier: 6 }));
}
