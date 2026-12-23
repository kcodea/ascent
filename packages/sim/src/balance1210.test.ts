/**
 * OWNER BALANCE 2026-12-10 (The Outskirts): the card changes, the hero armor, the two runes moved to Basic, Griff's Nest
 * in The Outskirts and the seven new runes (Earthquaking, Walk the Plank, Orchestra, Good Boy, Mama Drake, Sharpened
 * Mugs, Symphony).
 */
import { describe, expect, it } from 'vitest';
import type { CardDef, CombatEvent } from '@game/core';
import { ARCHIVED_RUNES, CARD_INDEX, EPIC_RUNES, RUNES, RUNE_INDEX, runeOfferedIn } from '@game/content';
import { CONFIG, HEROES, addBuff, createRun, reduce, type Action, type BoardCard, type BoardSnapshot, type RunState } from './index';
import { restoreVaultkeeper, stampVaultkeeper } from './recruit';

const card = (id: string, uid: string, over: Partial<BoardCard> = {}): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false, ...over } as BoardCard;
};
const run = (board: BoardCard[] = [], hand: BoardCard[] = [], over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(11, 'warden', 'ascent', CONFIG.defaultLine, 'set2'), tribes: ['kobold', 'dragon', 'beast', 'demon', 'dwarf'], phase: 'recruit', tier: 6, embers: 60, discover: undefined, discoverQueue: undefined, board, hand, ...over } as RunState);
const act = (s: RunState, a: Action): RunState => reduce(s, a);
const at = (s: RunState, uid: string): BoardCard => [...s.board, ...s.hand].find((c) => c.uid === uid)!;
const play = (s: RunState, uid: string, toIndex = s.board.length): RunState => act(s, { type: 'play', uid, toIndex });
const withFlag = (s: RunState, flag: string): RunState => ({ ...s, questFlags: { ...(s.questFlags ?? {}), [flag]: true } } as RunState);
const withRune = (id: string, s: RunState): RunState => act({ ...s, runeforgeOffer: [id] } as RunState, { type: 'buyRune', index: 0 });
const foe = (s: RunState): BoardSnapshot => ({
  v: 1, wave: s.wave, heroId: 'indy', resolve: 30, tier: 1, triples: 0, tribes: [], threat: 'glass', power: 1,
  minions: [{ cardId: 'sandbag', attack: 0, health: 400, keywords: ['T'] }], seed: 1, origin: 'self',
} as BoardSnapshot);
const faceOmen = (s: RunState): RunState => act({ ...s, servedBoards: { [s.wave]: foe(s) } }, { type: 'faceOmen' });
const stats = (s: RunState, uid: string): [number, number] => [at(s, uid).attack, at(s, uid).health];
const gain = (s: RunState, uid: string, a: number, h: number): void => {
  const prev = stampVaultkeeper(s);
  addBuff(at(s, uid), 'Test', a, h);
  restoreVaultkeeper(prev);
};
const def = (id: string): CardDef => CARD_INDEX[id]!;
const eff = (id: string, i = 0): Record<string, unknown> => (def(id).effects[i]!.params ?? {}) as Record<string, unknown>;

describe('the card changes, as data', () => {
  it('buffs and stat lines', () => {
    expect(eff('dw_aleus')).toMatchObject({ attack: 4, health: 4 });
    expect(def('dw_aleus').text).toContain('**+4/+4**');
    expect(eff('dm_hungerling')).toMatchObject({ attack: 4, health: 4 });
    expect(def('dm_hungerling').goldenText).toContain('**+8/+8**');
    expect(eff('dw_coinfire')).toMatchObject({ attack: 2, health: 2, every: 6 }); // +3/+1 until 2026-12-23 (owner planner)
    expect([def('dm_knocked').attack, def('dm_knocked').health]).toEqual([2, 2]); // 2/2 again since owner planner 2026-12-23
    expect(eff('dw_kegheart')).toMatchObject({ attack: 6, health: 3 });
    expect(eff('dm_ruinouslord')).toMatchObject({ attack: 2, health: 2 });
    expect(eff('n2_wanderer')).toMatchObject({ per: 3, attack: 2, health: 2 });
    expect(def('b2_stonehorn')).toMatchObject({ tier: 3, attack: 3, health: 4 });
    expect(def('d2_ascendant')).toMatchObject({ name: 'Skybounder', tier: 3, attack: 2, health: 6 });
    expect(RUNE_INDEX['rune_ascension']!.text).toBe('Get a **Skybounder**.');
    expect(def('n2_trooper')).toMatchObject({ attack: 4, health: 4 });
    expect(eff('n2_muster')).toMatchObject({ step: 4 });
    expect(def('n2_muster').text).toContain('**4/4 Trooper**');
  });
  it('Lazarus is an All-types minion with the short text', () => {
    expect(def('lazarus')).toMatchObject({ tribe: 'neutral', universalTribe: true, text: '**Shop spells** cost **1** less.', goldenText: '**Shop spells** cost **2** less.' });
  });
  it('Tauntbreaker: 8/2, Ward, Flurry and the Rally; the Pummel is gone', () => {
    const t = def('tauntbreaker');
    expect([t.attack, t.health, t.keywords]).toEqual([8, 2, ['DS', 'W', 'RL']]);
    expect(t.effects.map((e) => e.do)).toEqual(['onAttackStripKeywords']);
    expect(t.text).toBe('**Rally:** Remove **Taunt** and **Rise** from the target.');
  });
  it('hero armor', () => {
    const armor = (name: string): number => Object.values(HEROES).find((h) => h.name === name)!.armor;
    expect(['Robin', 'Tradesman', 'Darah', 'Foreman Flint', 'Braum', 'Drakko', 'Hunch', 'Nadja'].map(armor)).toEqual([12, 16, 21, 18, 22, 19, 25, 21]);
  });
});

describe('the reworked cards', () => {
  it('Broodfire buffs your OTHER Dragons +2/+2 (owner 2026-12-15; +3/+3 before), never itself', () => {
    const s0 = run([card('d2_scalechanter', 'd')], [card('d2_broodfire', 'b')]);
    const [d0, b0] = [stats(s0, 'd'), stats(s0, 'b')];
    const s = play(s0, 'b');
    expect(stats(s, 'd')).toEqual([d0[0] + 2, d0[1] + 2]);
    expect(stats(s, 'b')).toEqual(b0);
  });
  it('Muckslinger Discovers a Shout minion (Gilded: twice), never itself', () => {
    const s = play(run([], [card('n2_muckslinger', 'm')]), 'm');
    expect(s.discover?.length).toBeGreaterThan(0);
    for (const id of s.discover ?? []) {
      expect(def(id).effects.some((e) => e.on === 'onPlay'), id).toBe(true);
      expect(id).not.toBe('n2_muckslinger');
    }
    expect(s.hand).toHaveLength(0);
    const g = play(run([], [card('n2_muckslinger', 'm', { golden: true })]), 'm');
    expect((g.discover ? 1 : 0) + (g.discoverQueue?.length ?? 0)).toBe(2);
  });
  it('Roarcollector: its Rally gets a Help Wanted carried home from the fight', () => {
    expect(def('d2_roarcollector').effects[0]).toMatchObject({ on: 'onAttack', do: 'rallyGrantNamedCard', params: { cardId: 'helpwanted' } });
    const fought = act(faceOmen(run([card('d2_roarcollector', 'r', { health: 500 })])), { type: 'resolveCombat' });
    const got = fought.hand.filter((c) => c.cardId === 'helpwanted').length;
    expect(got).toBeGreaterThan(0);
  });
  it('Petah: 3 other Beasts +2/+2 per spell, +2/+2 more for every 3 Shop spells cast while it is out', () => {
    const beasts = [card('b2_stonehorn', 'a'), card('b2_griff', 'b'), card('n2_muckslinger', 'c')]; // three different Beasts (no triple)
    const cast = (progress: number): RunState => play(run([card('b2_petah', 'p', { spellProgress: progress }), ...beasts], [card('growth', 'g')]), 'g');
    const plain = play(run([...beasts], [card('growth', 'g')]), 'g'); // what Growth alone gives
    const delta = (s: RunState): [number, number] => [at(s, 'a').attack - at(plain, 'a').attack, at(s, 'a').health - at(plain, 'a').health];
    expect(delta(cast(0))).toEqual([2, 2]);
    expect(delta(cast(2)), 'the 3rd Shop spell still pays the old amount').toEqual([2, 2]);
    expect(delta(cast(3))).toEqual([4, 4]);
    expect(delta(cast(7))).toEqual([6, 6]);
    expect(at(cast(2), 'p').spellProgress, 'the cast is counted').toBe(3);
    expect(stats(cast(0), 'p'), 'never itself').toEqual(stats(play(run([card('b2_petah', 'p')], [card('growth', 'g')]), 'g'), 'p'));
  });
});

describe('rune pools', () => {
  const basic = (id: string): boolean => RUNES.some((r) => r.id === id);
  const epic = (id: string): boolean => EPIC_RUNES.some((r) => r.id === id);
  it('Delayed Duplication and Ascension are Basic; Ascension costs 3', () => {
    for (const id of ['rune_delayed_duplication', 'rune_ascension']) {
      expect([basic(id), epic(id), !!RUNE_INDEX[id]!.epic], id).toEqual([true, false, false]);
    }
    expect([RUNE_INDEX['rune_delayed_duplication']!.cost, RUNE_INDEX['rune_ascension']!.cost]).toEqual([3, 3]);
  });
  it("Griff's Nest is offered in The Outskirts and Cascades", () => {
    const r = RUNE_INDEX['rune_griffs_nest']!;
    expect([runeOfferedIn(r, 'set2'), runeOfferedIn(r, 'set5'), runeOfferedIn(r, 'set3')]).toEqual([true, true, false]);
  });
  it('the seven new runes: pool, cost, tribe gate, and where they are offered', () => {
    const rows: [string, 'basic' | 'epic', number, string[] | undefined][] = [
      ['rune_earthquaking', 'basic', 3, ['dragon']], ['rune_walk_the_plank', 'basic', 3, ['dwarf']],
      ['rune_orchestra', 'basic', 2, undefined], ['rune_good_boy', 'basic', 4, ['beast']],
      ['rune_mama_drake', 'epic', 3, undefined], ['rune_sharpened_mugs', 'epic', 3, ['dwarf']], ['rune_symphony', 'epic', 4, undefined],
    ];
    for (const [id, pool, cost, tribes] of rows) {
      const r = RUNE_INDEX[id]!;
      expect([basic(id), epic(id), !!r.epic], id).toEqual([pool === 'basic', pool === 'epic', pool === 'epic']);
      expect([r.cost, r.tribes], id).toEqual([cost, tribes]);
      expect(ARCHIVED_RUNES.some((x) => x.id === id), id).toBe(false);
      expect([runeOfferedIn(r, 'set2'), runeOfferedIn(r, 'set3')], id).toEqual([true, false]);
      expect(runeOfferedIn(r, 'set5'), `${id} in Cascades`).toBe(id !== 'rune_sharpened_mugs');
    }
  });
});

describe('the new runes', () => {
  it('Earthquaking: get an Earthbreaker, and Earthbreakers trigger twice', () => {
    const got = withRune('rune_earthquaking', run());
    expect(got.hand.map((c) => c.cardId)).toEqual(['d2_scalechanter']);
    expect(got.questFlags?.runeEarthquaking).toBe(true);
    const board = (): BoardCard[] => [card('d2_scalechanter', 'e'), card('d2_broodfire', 'd')];
    const once = play(run(board(), [card('growth', 'g')]), 'g');
    const twice = play(withFlag(run(board(), [card('growth', 'g')]), 'runeEarthquaking'), 'g');
    expect([at(twice, 'd').attack - at(once, 'd').attack, at(twice, 'd').health - at(once, 'd').health]).toEqual([2, 2]);
  });
  it('Walk the Plank: get a Gangplank, and Gangplanks buff 3 different Dwarves', () => {
    expect(withRune('rune_walk_the_plank', run()).hand.map((c) => c.cardId)).toEqual(['dw_gangplank']);
    const board = (): BoardCard[] => [card('dw_gangplank', 'g'), card('dw_orin', 'a'), card('dw_coinfire', 'b'), card('dw_kegheart', 'c'), card('sandbag', 'n')];
    const buffed = (s: RunState): number => ['a', 'b', 'c'].filter((u) => at(s, u).attack > def(at(s, u).cardId).attack).length;
    // Orchestra hands over a Conductor: a card reaching the hand.
    expect(buffed(withRune('rune_orchestra', run(board())))).toBe(1);
    const s = withRune('rune_orchestra', withFlag(run(board()), 'runeWalkThePlank'));
    expect(buffed(s)).toBe(3);
    expect(stats(s, 'g'), 'never itself').toEqual([def('dw_gangplank').attack, def('dw_gangplank').health]);
    expect(stats(s, 'n')).toEqual([def('sandbag').attack, def('sandbag').health]);
  });
  it('Orchestra: a Conductor now, and another every turn', () => {
    const s = withRune('rune_orchestra', run());
    expect(s.hand.map((c) => c.cardId)).toEqual(['n2_conductor']);
    const next = act(faceOmen({ ...s, board: [card('sandbag', 'x', { health: 500 })] }), { type: 'resolveCombat' });
    expect(next.phase).toBe('recruit');
    expect(next.hand.filter((c) => c.cardId === 'n2_conductor')).toHaveLength(2);
  });
  it('Good Boy: get a Kennelmaster, and Kennelmasters give Health equal to their Attack', () => {
    expect(withRune('rune_good_boy', run()).hand.map((c) => c.cardId)).toEqual(['kennel']);
    const go = (flag: boolean, bonus = 0): [number, number] => {
      const base = run([card('kennel', 'k', { summonBonus: bonus })], [card('b2_petah', 'p')]);
      const s = play(flag ? withFlag(base, 'runeGoodBoy') : base, 'p');
      return [at(s, 'p').attack - def('b2_petah').attack, at(s, 'p').health - def('b2_petah').health];
    };
    expect(go(false)).toEqual([1, 0]);
    expect(go(true)).toEqual([1, 1]);
    expect(go(true, 2)).toEqual([3, 3]);
  });
  it('Mama Drake: each Shop spell cast gives every minion on your board +4 Health', () => {
    const board = (): BoardCard[] => [card('dw_orin', 'a'), card('sandbag', 'n')];
    const plain = play(run(board(), [card('growth', 'g')]), 'g');
    const s = play(withRune('rune_mama_drake', run(board(), [card('growth', 'g')])), 'g');
    for (const u of ['a', 'n']) expect([at(s, u).attack - at(plain, u).attack, at(s, u).health - at(plain, u).health], u).toEqual([0, 4]);
    expect(s.runeProcs?.['rune_mama_drake']).toBe(1);
  });
  it('Sharpened Mugs: each Attack gain on a board Dwarf gives it +3 Health, in the Shop and in a fight', () => {
    const s = withFlag(run([card('dw_orin', 'd'), card('sandbag', 'n')], [card('dw_orin', 'h')]), 'runeSharpenedMugs');
    const [d0, n0, h0] = [at(s, 'd').health, at(s, 'n').health, at(s, 'h').health];
    gain(s, 'd', 2, 0);
    expect(at(s, 'd').health).toBe(d0 + 3);
    gain(s, 'd', 0, 5);
    expect(at(s, 'd').health, 'Health alone is not an Attack gain').toBe(d0 + 3 + 5);
    gain(s, 'n', 4, 0);
    gain(s, 'h', 4, 0);
    expect([at(s, 'n').health, at(s, 'h').health]).toEqual([n0, h0]);
    const fight = (rune: boolean): CombatEvent[] => {
      const base = run([card('dw_thane', 'lt'), card('dw_orin', 'd', { health: 50 })]);
      return faceOmen(rune ? withFlag(base, 'runeSharpenedMugs') : base).lastCombat!.events as CombatEvent[];
    };
    const mugs = (evs: CombatEvent[]): CombatEvent[] => evs.filter((e) => e.type === 'buff' && e.source === 'Sharpened Mugs');
    expect(mugs(fight(true)).length).toBeGreaterThan(0);
    for (const e of mugs(fight(true))) expect(e).toMatchObject({ attack: 0, health: 3 });
    expect(mugs(fight(false))).toHaveLength(0);
  });
  it('Symphony: get a Conductor, and a Conductor Shout resolves twice', () => {
    expect(withRune('rune_symphony', run()).hand.map((c) => c.cardId)).toEqual(['n2_conductor']);
    const go = (flag: boolean): [number, number] => {
      const base = run([card('sandbag', 'l'), card('sandbag', 'r')], [card('n2_conductor', 'c')]);
      const s = play(flag ? withFlag(base, 'runeSymphony') : base, 'c', 1);
      expect(stats(s, 'l')).toEqual(stats(s, 'r'));
      return [at(s, 'l').attack - def('sandbag').attack, at(s, 'l').health - def('sandbag').health];
    };
    const [a, h] = go(false);
    expect(a).toBeGreaterThan(0);
    expect(go(true)).toEqual([a * 2, h * 2]);
  });
});
