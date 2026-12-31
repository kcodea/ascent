import { describe, it, expect } from 'vitest';
import { makeRng, simulate, type BoardMinion, type CardDef, type CombatEvent, type MinionQuestDef } from '../index';
import { CARD_INDEX } from '@game/content';

/**
 * QUEST, THE MINION KEYWORD: the combat half (`tickMinionQuests` in simulate.ts).
 *
 * A Quest minion that STARTS the fight on the board with an unfinished Quest counts its goal live, logs its counter
 * per tick (`minionQuestProgress`), completes exactly once (`minionQuestComplete`), evolves mid-fight when its reward
 * is `evolve`, and reports its counter home (`playerMinionQuests` / `enemyCarry.minionQuests`). A body that dies stops
 * counting for the rest of the fight, a returned (Rise) body included; a body with no seeded counter (a copy) never
 * counts. The real Quest cards are another PR's: these are test-only fixture defs in a local card index.
 */
const fixture = (id: string, quest: MinionQuestDef | undefined, over: Partial<CardDef> = {}): CardDef => ({
  id, name: id, tribe: 'neutral', tier: 1, attack: 3, health: 50, keywords: [], effects: [], text: '', token: true,
  ...(quest ? { quest } : {}), ...over,
} as CardDef);
const EVOLVE = { kind: 'evolve', into: 'qf_big' } as const;
const FIXTURES: CardDef[] = [
  fixture('qf_big', undefined, { name: 'Quest Big', keywords: ['T'] }),
  fixture('qf_dmg', { goal: { kind: 'damageDealt', count: 6 }, reward: EVOLVE }),
  fixture('qf_dmg_disc', { goal: { kind: 'damageDealt', count: 6 }, reward: { kind: 'discover', tier: 6, tribe: 'beast' } }),
  fixture('qf_rise', { goal: { kind: 'damageDealt', count: 100 }, reward: EVOLVE }, { keywords: ['R'] }),
  fixture('qf_summon', { goal: { kind: 'summonCombat', count: 2, tribe: 'beast' }, reward: EVOLVE }),
  fixture('qf_summon_dragon', { goal: { kind: 'summonCombat', count: 2, tribe: 'dragon' }, reward: EVOLVE }),
  fixture('qf_rally', { goal: { kind: 'rally', count: 2 }, reward: EVOLVE }, { keywords: ['RL'] }),
  fixture('qf_shout', { goal: { kind: 'shout', count: 1 }, reward: EVOLVE }),
  fixture('qf_spell', { goal: { kind: 'spellCombat', count: 2 }, reward: EVOLVE }),
  fixture('qf_buffed', { goal: { kind: 'buffed', count: 2 }, reward: EVOLVE }),
  // Helpers: a nest whose Echo summons two Strays (Beasts), and a Rally caster (casts Growth on each swing).
  fixture('qf_nest', undefined, { attack: 0, health: 1, effects: [{ on: 'onDeath', do: 'deathrattleSummon', params: { tokenId: 'stray', count: 2 } }] }),
  fixture('qf_caster', undefined, { keywords: ['RL'], effects: [{ on: 'onAttack', do: 'rallyCastSpell', params: { spellId: 'growth' } }] }),
];
const CARDS: Record<string, CardDef> = { ...CARD_INDEX, ...Object.fromEntries(FIXTURES.map((c) => [c.id, c])) };

/** A board body. `quest` seeds the counter (= this body tracks), under run-card uid `sourceUid`. */
const bm = (cardId: string, over: Partial<BoardMinion> = {}, quest?: number): BoardMinion => {
  const d = CARDS[cardId]!;
  return {
    cardId, attack: d.attack, health: d.health, keywords: [...d.keywords], sourceUid: `u_${cardId}`,
    ...(quest !== undefined ? { minionQuestProgress: quest } : {}), ...over,
  } as BoardMinion;
};
const wall = (attack = 0, health = 400): BoardMinion => ({ cardId: 'sandbag', attack, health, keywords: ['T'] } as BoardMinion);
const fight = (mine: BoardMinion[], foes: BoardMinion[], seed = 5) => simulate(mine, foes, makeRng(seed), CARDS);
type Ev<T extends CombatEvent['type']> = Extract<CombatEvent, { type: T }>;
const of = <T extends CombatEvent['type']>(evs: CombatEvent[], type: T): Ev<T>[] => evs.filter((e): e is Ev<T> => e.type === type);

describe('minion Quest in combat: each combat goal counts at its own event', () => {
  it('damageDealt: counts the damage THIS minion deals, completes once, and evolves mid-fight', () => {
    const r = fight([bm('qf_dmg', {}, 0)], [wall()]);
    const uid = r.initial.player[0]!.uid;
    expect(of(r.events, 'minionQuestProgress').filter((e) => e.target === uid).map((e) => e.progress)).toEqual([3, 6]);
    const done = of(r.events, 'minionQuestComplete');
    expect(done.length, 'exactly one completion, however long the fight runs').toBe(1);
    expect(done[0]).toMatchObject({ target: uid, side: 'player', reward: 'evolve' });
    const ascend = of(r.events, 'ascend').find((e) => e.target === uid);
    expect(ascend?.into).toBe('qf_big');
    expect(r.events.indexOf(ascend!), 'the evolve follows the completion').toBeGreaterThan(r.events.indexOf(done[0]!));
    expect(r.playerMinionQuests).toEqual([{ sourceUid: 'u_qf_dmg', progress: 6 }]);
  });

  it('evolve keeps the body: its current stats stay, the new form adds its keywords', () => {
    const r = fight([bm('qf_dmg', { attack: 9, health: 77 }, 0)], [wall(1)]);
    // Taunt arrives with the new form; the body was never rebuilt (9 Attack, and only the wall's chip damage is gone).
    const summonedAgain = of(r.events, 'summon').some((e) => e.side === 'player');
    expect(summonedAgain).toBe(false);
    const dmgToMe = of(r.events, 'dmg').filter((e) => e.target === r.initial.player[0]!.uid);
    expect(dmgToMe[0]!.remainingHp).toBe(76);
  });

  it('a body with no seeded counter (a copy, a hand summon) never counts', () => {
    const r = fight([bm('qf_dmg')], [wall()]);
    expect(of(r.events, 'minionQuestProgress')).toEqual([]);
    expect(of(r.events, 'ascend')).toEqual([]);
    expect(r.playerMinionQuests).toBeUndefined();
  });

  it('a completed Quest (minionQuestDone) does not count or pay again', () => {
    const r = fight([bm('qf_dmg', { minionQuestDone: true }, 6)], [wall()]);
    expect(of(r.events, 'minionQuestProgress')).toEqual([]);
    expect(of(r.events, 'minionQuestComplete')).toEqual([]);
    expect(of(r.events, 'ascend')).toEqual([]);
  });

  it('summonCombat: counts summons of the named type on its side only', () => {
    const r = fight([bm('qf_nest', { keywords: ['T'] }), bm('qf_summon', {}, 0)], [wall(5)]);
    expect(of(r.events, 'minionQuestComplete').length).toBe(1);
    expect(of(r.events, 'ascend').map((e) => e.into)).toEqual(['qf_big']);
    // The same two Strays do nothing for a Quest that wants Dragons.
    const other = fight([bm('qf_nest', { keywords: ['T'] }), bm('qf_summon_dragon', {}, 0)], [wall(5)]);
    expect(of(other.events, 'summon').filter((e) => e.side === 'player').length).toBeGreaterThanOrEqual(2);
    expect(of(other.events, 'minionQuestProgress')).toEqual([]);
  });

  it('rally: counts every Rally trigger on its side', () => {
    const r = fight([bm('qf_rally', {}, 0)], [wall()]);
    const uid = r.initial.player[0]!.uid;
    expect(of(r.events, 'minionQuestProgress').filter((e) => e.target === uid).map((e) => e.progress)).toEqual([1, 2]);
    expect(of(r.events, 'ascend').map((e) => e.into)).toEqual(['qf_big']);
  });

  it('shout: counts a Shout that fires mid-fight (a Parting Cry)', () => {
    const r = fight([bm('alley', { attack: 1, health: 1, partingCry: true }), bm('qf_shout', {}, 0)], [wall(30)]);
    expect(of(r.events, 'minionQuestComplete').map((e) => e.reward)).toEqual(['evolve']);
  });

  it('spellCombat and buffed: a spell cast in combat counts, and so does each stat gain landing on the minion', () => {
    const spell = fight([bm('qf_caster'), bm('qf_spell', {}, 0)], [wall()]);
    expect(of(spell.events, 'spellcast').length).toBeGreaterThanOrEqual(2);
    expect(of(spell.events, 'minionQuestComplete').length).toBe(1);
    const buffed = fight([bm('qf_caster'), bm('qf_buffed', {}, 0)], [wall()]);
    const uid = buffed.initial.player[1]!.uid;
    expect(of(buffed.events, 'minionQuestProgress').filter((e) => e.target === uid).map((e) => e.progress)).toEqual([1, 2]);
    expect(of(buffed.events, 'ascend').some((e) => e.target === uid)).toBe(true);
  });
});

describe('an Evolve earned by the first swing of a Flurry happens before the second (R-EVOLVE-FLURRY-01)', () => {
  /** The log from the first swing of the first Flurry to its second: where the ascend must sit. */
  const swings = (evs: CombatEvent[], uid: string) => {
    const at = evs.map((e, i) => ({ e, i })).filter(({ e }) => e.type === 'attack' && e.attacker === uid);
    return { first: at[0]!.i, second: at.find(({ e }) => e.type === 'attack' && e.swing === 1)!.i };
  };

  for (const side of ['player', 'enemy'] as const) {
    it(`${side} side: the second swing is made as the new form, with its Rally, its keywords and its Cleave`, () => {
      const cub = [bm('b2_silverback', { attack: 6, health: 200, keywords: ['W', 'RL'] }, 7)];
      const bags = [wall(), { cardId: 'sandbag', attack: 0, health: 400, keywords: [] } as BoardMinion];
      const r = side === 'player' ? fight(cub, bags) : fight(bags, cub);
      const uid = r.initial[side][0]!.uid;
      const { first, second } = swings(r.events, uid);
      const evolve = r.events.findIndex((e) => e.type === 'ascend' && e.target === uid);
      expect(evolve, 'after the first swing').toBeGreaterThan(first);
      expect(evolve, 'before the second swing').toBeLessThan(second);
      // Kong's Rally (+8/+8 to your Beasts) and his Cleave are already his on that second swing.
      const next = r.events.findIndex((e, i) => i > second && e.type === 'attack');
      const swing2 = r.events.slice(second, next < 0 ? undefined : next);
      expect(of(swing2, 'buff').some((e) => e.target === uid && e.attack === 8 && e.health === 8)).toBe(true);
      expect(new Set(of(swing2, 'dmg').filter((e) => e.source === uid).map((e) => e.target)).size, 'Cleave hits both').toBe(2);
      expect(r.events.slice(first, evolve).some((e) => e.type === 'buff' && e.target === uid), 'nothing of Kong before he is Kong').toBe(false);
    });
  }

  it('an ally whose count the first swing filled evolves there too', () => {
    const r = fight([bm('sandbag', { attack: 3, health: 200, keywords: ['W', 'RL'] }), bm('qf_rally', { attack: 0 }, 1)], [wall()]);
    const [flurry, ally] = r.initial.player.map((m) => m.uid);
    const { first, second } = swings(r.events, flurry!);
    const evolve = r.events.findIndex((e) => e.type === 'ascend' && e.target === ally);
    expect(evolve).toBeGreaterThan(first);
    expect(evolve).toBeLessThan(second);
  });

  it('a Flurry gained by evolving does not add a swing to the attack that earned it', () => {
    const r = fight([bm('b2_silverback', { attack: 1, health: 200, keywords: ['RL'] }, 7)], [wall(1)]);
    const uid = r.initial.player[0]!.uid;
    const evolve = r.events.findIndex((e) => e.type === 'ascend');
    const before = r.events.slice(0, evolve).filter((e) => e.type === 'attack' && e.attacker === uid);
    const after = of(r.events.slice(evolve), 'attack');
    expect(before).toHaveLength(1);
    expect(after[0]!.attacker, 'the enemy attacks next').not.toBe(uid);
  });
});

describe('minion Quest in combat: owner rulings', () => {
  it('a Quest minion that dies stops tracking; what it counted before dying is kept', () => {
    // 3 Attack, 1 Health into a 5-Attack wall: one swing (3 damage), then it dies. A second friendly body keeps the
    // fight going so there is a "rest of the fight" for it to miss.
    const r = fight([bm('qf_dmg', { health: 1 }, 0), bm('sandbag', { attack: 4, health: 200 })], [wall(5)]);
    const uid = r.initial.player[0]!.uid;
    expect(of(r.events, 'death').some((e) => e.target === uid)).toBe(true);
    expect(of(r.events, 'minionQuestProgress').filter((e) => e.target === uid).map((e) => e.progress)).toEqual([3]);
    expect(r.playerMinionQuests).toEqual([{ sourceUid: 'u_qf_dmg', progress: 3, died: true }]);
  });

  it('a Risen body does not track: its hits after the return add nothing', () => {
    const r = fight([bm('qf_rise', { health: 1 }, 0)], [wall(5)]);
    const uid = r.initial.player[0]!.uid;
    const reborn = r.events.findIndex((e) => e.type === 'reborn' && e.target === uid);
    expect(reborn, 'the body rose').toBeGreaterThan(-1);
    const hitsAfter = r.events.slice(reborn).filter((e) => e.type === 'dmg' && e.source === uid).length;
    expect(hitsAfter, 'the risen body really did deal damage afterwards').toBeGreaterThan(0);
    expect(r.events.slice(reborn).some((e) => e.type === 'minionQuestProgress')).toBe(false);
    expect(r.playerMinionQuests).toEqual([{ sourceUid: 'u_qf_rise', progress: 3, died: true }]);
  });

  it('a reward that cannot resolve mid-fight only reports: the counter comes home full and nothing evolves', () => {
    const r = fight([bm('qf_dmg_disc', {}, 0)], [wall()]);
    expect(of(r.events, 'minionQuestComplete').map((e) => e.reward)).toEqual(['discover']);
    expect(of(r.events, 'ascend')).toEqual([]);
    expect(r.playerMinionQuests).toEqual([{ sourceUid: 'u_qf_dmg_disc', progress: 6 }]);
  });

  it('a Quest that comes in already full (filled at End of Turn) evolves before the first attack and counts nothing', () => {
    const r = fight([bm('qf_dmg', {}, 6)], [wall()]);
    const ascend = r.events.findIndex((e) => e.type === 'ascend');
    const firstAttack = r.events.findIndex((e) => e.type === 'attack');
    expect(ascend).toBeGreaterThan(-1);
    expect(ascend).toBeLessThan(firstAttack);
    expect(of(r.events, 'minionQuestProgress')).toEqual([]);
  });

  it('both sides track the same way (symmetry): the enemy Quest minion counts, completes and reports', () => {
    const r = fight([wall()], [bm('qf_dmg', {}, 0)]);
    const uid = r.initial.enemy[0]!.uid;
    expect(of(r.events, 'minionQuestComplete')).toMatchObject([{ target: uid, side: 'enemy', reward: 'evolve' }]);
    expect(of(r.events, 'ascend').map((e) => e.target)).toEqual([uid]);
    expect(r.enemyCarry?.minionQuests).toEqual([{ sourceUid: 'u_qf_dmg', progress: 6 }]);
    expect(r.playerMinionQuests).toBeUndefined();
  });

  it('is deterministic: the same seed gives the same log and the same counters', () => {
    const a = fight([bm('qf_nest'), bm('qf_summon', {}, 0), bm('qf_rally', {}, 1)], [wall(4)], 11);
    const b = fight([bm('qf_nest'), bm('qf_summon', {}, 0), bm('qf_rally', {}, 1)], [wall(4)], 11);
    expect(JSON.stringify(a.events)).toBe(JSON.stringify(b.events));
    expect(a.playerMinionQuests).toEqual(b.playerMinionQuests);
  });

  it('the initial snapshot carries the counter for the live combat text', () => {
    const r = fight([bm('qf_dmg', { minionQuestTribe: 'beast' }, 4)], [wall()]);
    expect(r.initial.player[0]).toMatchObject({ minionQuestProgress: 4, minionQuestTribe: 'beast' });
  });
});
