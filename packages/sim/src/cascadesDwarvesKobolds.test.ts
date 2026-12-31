/**
 * CASCADES, DWARVES + KOBOLDS (owner roster 2026-11-29): five Dwarves, six Kobolds, their three Equipment and
 * four Basic runes. One block per card, through the real reducer wherever an action exists, in every phase the card
 * works in. The Quest engine itself is covered by `minionQuest.test.ts`; these prove the real cards are wired to it.
 */
import { describe, expect, it } from 'vitest';
import { FACTORIES, SPECIAL_RUBY_IDS, makeRng, type CombatEvent, type Minion } from '@game/core';
import { CARD_INDEX, CardDefSchema, EQUIPMENT_INDEX, RUNES, SETS, equipmentOf, validateRunes } from '@game/content';
import { createRun, reduce, sellValueOf, type Action, type BoardCard, type BoardSnapshot, type RunState } from './index';
import { equipmentChargesOf, equipmentCostOf, equipmentState } from './equipment';
import { addBuff, restoreVaultkeeper, stampVaultkeeper } from './recruit';
import { handRubyCastCascades } from './cascadesDwarvesKobolds';

const SET = 'set5';
const fresh = (): RunState => createRun(11, 'warden', 'ascent', undefined, SET);
const card = (id: string, uid: string, over: Partial<BoardCard> = {}): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false, ...over } as BoardCard;
};
/** A Quest minion already standing on the board, counting, at `progress`. */
const armed = (id: string, uid: string, progress = 0, over: Partial<BoardCard> = {}): BoardCard =>
  card(id, uid, { minionQuestOwner: uid, minionQuestProgress: progress, ...over });
const run = (board: BoardCard[], hand: BoardCard[] = [], over: Partial<RunState> = {}): RunState =>
  ({ ...fresh(), phase: 'recruit', embers: 60, discover: undefined, discoverQueue: undefined, board, hand, ...over } as RunState);
const at = (s: RunState, uid: string): BoardCard => [...s.board, ...s.hand].find((c) => c.uid === uid)!;
const act = (s: RunState, a: Action): RunState => reduce(s, a);
const play = (s: RunState, uid: string, targetUid?: string): RunState =>
  act(s, { type: 'play', uid, toIndex: s.board.length, ...(targetUid ? { targetUid } : {}) });
const sell = (s: RunState, uid: string): RunState => act(s, { type: 'sell', uid });
/** Any successful action reaches the boundary that pays a full Quest: sell a filler. */
const poke = (s: RunState): RunState => sell({ ...s, board: [...s.board, card('sandbag', 'poke')] }, 'poke');
const full = (id: string, golden = false, over: Partial<BoardCard> = {}): RunState =>
  run([armed(id, 'q', CARD_INDEX[id]!.quest!.goal.count, { golden, ...over })]);
const discovers = (s: RunState): number => (s.discover ? 1 : 0) + (s.discoverQueue?.length ?? 0);
const foe = (s: RunState, attack: number, health: number): BoardSnapshot => ({
  v: 1, wave: s.wave, heroId: 'indy', resolve: 30, tier: 1, triples: 0, tribes: [], threat: 'glass', power: 1,
  minions: [{ cardId: 'sandbag', attack, health, keywords: ['T'] }], seed: 1, origin: 'self',
} as BoardSnapshot);
const faceOmen = (s: RunState, attack = 0, health = 400): RunState => act({ ...s, servedBoards: { [s.wave]: foe(s, attack, health) } }, { type: 'faceOmen' });
const ruby = (uid: string, over: Partial<BoardCard> = {}): BoardCard => card('ruby', uid, over);
const withFlag = (s: RunState, flag: string, copies = 1, runeId?: string): RunState => ({
  ...s,
  questFlags: { ...(s.questFlags ?? {}), [flag]: true },
  ...(runeId && copies > 1 ? { runeStacks: { ...(s.runeStacks ?? {}), [runeId]: copies } } : {}),
} as RunState);
const isDwarf = (id: string): boolean => [CARD_INDEX[id]!.tribe, CARD_INDEX[id]!.tribe2].includes('dwarf') || !!CARD_INDEX[id]!.universalTribe;
const isKobold = (id: string): boolean => [CARD_INDEX[id]!.tribe, CARD_INDEX[id]!.tribe2].includes('kobold') || !!CARD_INDEX[id]!.universalTribe;

const NEW_MINIONS = ['dw_piggy', 'dw_goldminer', 'dw_recruiter', 'dw_youngthane', 'dw_vaultguard', 'k_rookieminer', 'k_gemgambler', 'k_jewelsmith', 'k_lapidary', 'k_littlebatty', 'k_hothands'];
const FORMS = ['dw_warthane', 'dw_vaultlord', 'k_gembastion']; // Bastion is Little Batty's reward form since 2026-12-11
const NEW_RUNES = ['rune_sharpened', 'rune_pawn_ticket', 'rune_sleight_of_hand', 'rune_loose_change'];

describe('Cascades, Dwarves + Kobolds: the data', () => {
  it('every new minion is valid card data, sold by Cascades, with a plain and a Gilded text', () => {
    const own = new Set(SETS.set5.own.map((c) => c.id));
    for (const id of [...NEW_MINIONS, ...FORMS]) {
      const def = CARD_INDEX[id]!;
      expect(def, id).toBeDefined();
      expect(() => CardDefSchema.parse(def), id).not.toThrow();
      expect(own.has(id), `${id} is in Cascades' manifest`).toBe(true);
      expect(def.text.length, id).toBeGreaterThan(0);
      expect(def.goldenText, id).toBeTruthy();
      for (const t of [def.text, def.goldenText!]) expect(/—|--|\bOath\b|\bclimb\b/i.test(t), `${id}: ${t}`).toBe(false);
    }
    for (const id of NEW_MINIONS) expect(CARD_INDEX[id]!.token, `${id} is drawable`).toBeFalsy();
    for (const id of FORMS) expect(CARD_INDEX[id]!.token, `${id} is reached only by its Quest`).toBe(true);
  });
  it('the planned Tier and stats', () => {
    const line = (id: string): [number, number, number] => [CARD_INDEX[id]!.tier, CARD_INDEX[id]!.attack, CARD_INDEX[id]!.health];
    expect(line('dw_piggy')).toEqual([1, 1, 3]);
    expect(line('dw_goldminer')).toEqual([3, 3, 4]);
    expect(line('dw_recruiter')).toEqual([4, 4, 6]); // 4/4 until 2026-12-23 (owner planner)
    expect(line('dw_youngthane')).toEqual([4, 5, 5]); // 5/4 until 2026-12-23 (owner planner)
    expect(line('dw_vaultguard')).toEqual([5, 4, 8]);
    expect(line('k_rookieminer')).toEqual([1, 1, 3]);
    expect(line('k_gemgambler')).toEqual([2, 2, 1]); // 2/3 until 2026-12-23 (owner planner)
    expect(line('k_jewelsmith')).toEqual([3, 3, 4]);
    expect(line('k_lapidary')).toEqual([4, 4, 5]);
    expect(line('k_littlebatty')).toEqual([5, 4, 9]);
    expect(line('k_gembastion')).toEqual([5, 4, 9]);
    expect(line('k_hothands')).toEqual([5, 5, 6]);
  });
  it('Jeweler and the existing Jewel are two cards: different ids, different names', () => {
    expect(CARD_INDEX.k3_jeweler!.name).toBe('Jewel');
    expect(CARD_INDEX.k_jewelsmith!.name).toBe('Jeweler');
    expect(Object.values(CARD_INDEX).filter((c) => c?.name === 'Jeweler').map((c) => c!.id)).toEqual(['k_jewelsmith']);
  });
  it('the four runes are Basic, Cascades only, gated to their tribe, and pass the rune validator', () => {
    expect(() => validateRunes()).not.toThrow();
    const by = (id: string) => RUNES.find((r) => r.id === id)!;
    for (const id of NEW_RUNES) {
      expect(by(id), `${id} is in the Basic pool`).toBeDefined();
      expect(by(id).sets).toEqual(['set5']);
      expect(by(id).epic).toBeFalsy();
    }
    expect(by('rune_sharpened').tribes).toEqual(['dwarf']);
    expect(by('rune_pawn_ticket').tribes).toEqual(['dwarf']);
    expect(by('rune_sleight_of_hand').tribes).toEqual(['kobold']);
    expect(by('rune_loose_change').tribes).toEqual(['kobold']);
  });
  it('each Equip minion names a registered Equipment that costs 2 and has a Gilded form', () => {
    for (const [id, eq] of [['dw_recruiter', 'enlistment'], ['k_jewelsmith', 'chisel'], ['k_lapidary', 'loupe']] as const) {
      expect(equipmentOf(CARD_INDEX[id]!)?.id, id).toBe(eq);
      expect(EQUIPMENT_INDEX[eq]!.baseCost, eq).toBe(2);
      expect(EQUIPMENT_INDEX[eq]!.goldenText, eq).toBeTruthy();
    }
  });
});

describe('Piggy: Sell 6 minions, +1 max Gold (owner balance 2026-12-11, was +2)', () => {
  it('counts minions sold while it stands on the board, never Gold spent', () => {
    const before = run([armed('dw_piggy', 'q')]);
    const rolled = act(before, { type: 'roll' });
    expect((rolled.goldSpent ?? 0) - (before.goldSpent ?? 0)).toBeGreaterThan(0);
    expect(at(rolled, 'q').minionQuestProgress ?? 0, 'Gold spent is not counted').toBe(0);
    const s = poke(before);
    expect(at(s, 'q').minionQuestProgress).toBe(1);
    expect(s.maxGoldBonus ?? 0).toBe(0);
  });
  it('pays once at 6: +1 max Gold, Gilded +2', () => {
    expect(CARD_INDEX['dw_piggy']!.quest!.goal).toEqual({ kind: 'sell', count: 6 });
    const s = poke(run([armed('dw_piggy', 'q', 5)]));
    expect(s.maxGoldBonus ?? 0).toBe(1);
    expect(at(s, 'q').minionQuestDone).toBe(true);
    expect(poke(s).maxGoldBonus, 'never twice').toBe(1);
    expect(poke(run([armed('dw_piggy', 'q', 5, { golden: true })])).maxGoldBonus ?? 0).toBe(2);
    expect(poke(run([armed('dw_piggy', 'q', 4)])).maxGoldBonus ?? 0, 'not at 5').toBe(0);
  });
});

describe('Pluck: spend 25 Gold, Discover a Tier 5 Dwarf', () => {
  it('opens one Discover of Tier 5 Dwarves; Gilded opens two', () => {
    const s = poke(full('dw_goldminer'));
    expect(discovers(s)).toBe(1);
    expect(s.discover!.length).toBeGreaterThan(0);
    for (const id of s.discover!) {
      expect(CARD_INDEX[id]!.tier, id).toBe(5);
      expect(isDwarf(id), id).toBe(true);
    }
    expect(discovers(poke(full('dw_goldminer', true)))).toBe(2);
    expect(discovers(poke(run([armed('dw_goldminer', 'q', 24)]))), 'not at 24').toBe(0);
  });
});

describe('Recruiter: Equip Enlistment (2), Discover a Dwarf', () => {
  const equipped = (golden = false): RunState => play(run([], [card('dw_recruiter', 'r', { golden })], { tier: 4 }), 'r');
  it('playing it grants Enlistment at 2 Gold', () => {
    const s = equipped();
    expect(equipmentState(s).available.map((g) => g.equipmentId)).toEqual(['enlistment']);
    expect(equipmentCostOf(s, EQUIPMENT_INDEX.enlistment!)).toBe(2);
  });
  it('a use costs 2 Gold and Discovers a Dwarf of your Shop Tier or lower; Gilded Discovers two', () => {
    const before = equipped();
    const s = act(before, { type: 'activateEquipment' });
    expect(before.embers - s.embers).toBe(2);
    expect(s.hand, 'nothing lands until you pick').toHaveLength(0);
    const offers = s.discover!.map((o) => (typeof o === 'string' ? o : (o as { cardId: string }).cardId));
    expect(offers).toHaveLength(3);
    for (const id of offers) expect([isDwarf(id), CARD_INDEX[id]!.tier <= 4, !!CARD_INDEX[id]!.token], id).toEqual([true, true, false]);
    // Gilded: two Discovers, one after the other. (Its Triple Reward in hand is not part of the Equipment.)
    let g = act(equipped(true), { type: 'activateEquipment' });
    for (let i = 0; i < 2; i++) {
      expect(g.discover, `Discover ${i + 1}`).toBeTruthy();
      g = act(g, { type: 'discover', index: 0 });
    }
    expect(g.discover ?? null).toBeNull();
    expect(g.hand.filter((c) => isDwarf(c.cardId))).toHaveLength(2);
  });
});

describe('War Thane: Flurry. Rally: gain +4/+4 permanently (owner balance 2026-12-15)', () => {
  it('prints Flurry and the Rally, no Ward', () => {
    const d = CARD_INDEX['dw_warthane']!;
    expect(d.keywords).toEqual(['W', 'RL']);
    expect([d.text, d.goldenText]).toEqual(['**Flurry. Rally:** gain **+4/+4** permanently.', '**Flurry. Rally:** gain **+8/+8** permanently.']);
  });
  it('keeps +4/+4 after the fight for each Rally; Gilded keeps +8/+8', () => {
    for (const [golden, per] of [[false, 4], [true, 8]] as const) {
      let s = run([card('dw_warthane', 'w', { attack: 5, health: 4000, golden })]);
      s = act(faceOmen(s), { type: 'settleCombat' });
      const gained = at(s, 'w').attack - 5;
      expect(gained, `golden=${golden}: it attacked, so it kept a gain`).toBeGreaterThan(0);
      expect(gained % per, 'whole Rallies only').toBe(0);
      expect(at(s, 'w').health - 4000, 'Health gains the same').toBe(gained);
    }
  });
});

describe('Young Thane: buff this minion 15 times, evolve into War Thane', () => {
  it('each stat gain on it counts one; the 15th evolves it and it keeps its body', () => {
    let s = run([armed('dw_youngthane', 'q', 13, { attack: 9, health: 12 })]);
    const prev = stampVaultkeeper(s);
    addBuff(at(s, 'q'), 'Test', 1, 1);
    restoreVaultkeeper(prev);
    expect(at(s, 'q').minionQuestProgress).toBe(14);
    s = poke(s);
    expect(at(s, 'q').cardId, 'not at 14').toBe('dw_youngthane');
    const prev2 = stampVaultkeeper(s);
    addBuff(at(s, 'q'), 'Test', 0, 2);
    restoreVaultkeeper(prev2);
    s = poke(s);
    expect(at(s, 'q')).toMatchObject({ cardId: 'dw_warthane', attack: 10, health: 15 });
    expect(at(s, 'q').keywords).toEqual(expect.arrayContaining(['W', 'RL']));
  });
  it('a buff in a fight counts, and it evolves mid-fight and comes home as War Thane', () => {
    // Lieutenant Thane's Rally gives its Attack to the only other friendly minion: one stat gain on Young Thane.
    let s = run([card('dw_thane', 'lt'), armed('dw_youngthane', 'q', 14)]);
    s = faceOmen(s);
    const evs = s.lastCombat!.events as CombatEvent[];
    expect(evs.some((e) => e.type === 'ascend' && e.into === 'dw_warthane'), 'evolved on the combat body').toBe(true);
    s = act(s, { type: 'settleCombat' });
    expect(at(s, 'q').cardId).toBe('dw_warthane');
    expect(at(s, 'q').keywords).toEqual(expect.arrayContaining(['W', 'RL']));
  });
});

describe('Vault Guard: spend 40 Gold, evolve into Vault Lord', () => {
  it('has Taunt, and evolves at 40 Gold spent into a Vault Lord with Taunt and Resilient Ward', () => {
    expect(CARD_INDEX.dw_vaultguard!.keywords).toEqual(['T']);
    expect(poke(run([armed('dw_vaultguard', 'q', 39)])).board[0]!.cardId, 'not at 39').toBe('dw_vaultguard');
    const s = poke(full('dw_vaultguard', false, { attack: 6, health: 11 }));
    expect(at(s, 'q')).toMatchObject({ cardId: 'dw_vaultlord', attack: 6, health: 11 });
    expect(at(s, 'q').keywords).toEqual(expect.arrayContaining(['T', 'DS', 'RW']));
  });
});

describe('Rookie: get 6 Rubies (owner balance 2026-12-15; was 10), Discover a Tier 3 Kobold', () => {
  it('the Quest is 6 Rubies, and the card prints it on both variants', () => {
    const d = CARD_INDEX['k_rookieminer']!;
    expect(d.quest!.goal).toMatchObject({ kind: 'rubies', count: 6 });
    expect([d.text, d.goldenText].every((t) => t!.includes('get **6 Rubies**'))).toBe(true);
  });
  it('counts each Ruby that lands in hand (a Prospector played beside it)', () => {
    const s = play(run([armed('k_rookieminer', 'q')], [card('k_chipwick', 'p')]), 'p');
    expect(at(s, 'q').minionQuestProgress).toBe(1);
  });
  it('opens one Discover of Tier 3 Kobolds; Gilded opens two', () => {
    const s = poke(full('k_rookieminer'));
    expect(discovers(s)).toBe(1);
    expect(s.discover!.length).toBeGreaterThan(0);
    for (const id of s.discover!) {
      expect(CARD_INDEX[id]!.tier, id).toBe(3);
      expect(isKobold(id), id).toBe(true);
    }
    expect(discovers(poke(full('k_rookieminer', true)))).toBe(2);
  });
});

describe('Gem Gambler: Shout, roll a die, get that many Rubies', () => {
  const rolled = (cursor: number, golden = false): RunState =>
    play(run([], [card('k_gemgambler', 'g', { golden })], { rngCursor: cursor }), 'g');
  it('gets exactly the rolled number of Rubies and stamps the Gamble die for the screen', () => {
    const before = run([], [card('k_gemgambler', 'g')]);
    const s = play(before, 'g');
    const roll = s.gambleRoll!.tier;
    expect(roll).toBeGreaterThanOrEqual(1);
    expect(roll).toBeLessThanOrEqual(6);
    expect(s.gambleRoll!.seq).toBe((before.gambleRoll?.seq ?? 0) + 1);
    const rubies = s.hand.filter((c) => c.cardId === 'ruby');
    expect(rubies).toHaveLength(roll);
    expect(s.gambleWonUids, 'the prize is held back until the die lands').toEqual(rubies.map((c) => c.uid));
  });
  it('is a real seeded die: the same seed rolls the same, and it does not always roll one face', () => {
    expect(rolled(77).gambleRoll!.tier).toBe(rolled(77).gambleRoll!.tier);
    const faces = new Set<number>();
    for (let c = 1; c <= 40; c++) faces.add(rolled(c * 7919).gambleRoll!.tier);
    expect(faces.size).toBeGreaterThanOrEqual(4);
    for (const f of faces) expect(f >= 1 && f <= 6).toBe(true);
  });
  it('Gilded: one die, twice the Rubies', () => {
    const s = rolled(77, true);
    expect(s.gambleRoll!.tier).toBe(rolled(77).gambleRoll!.tier);
    expect(s.hand.filter((c) => c.cardId === 'ruby')).toHaveLength(2 * s.gambleRoll!.tier);
  });
  it('a Shout re-fired in a fight rolls on the combat rng and grants through the combat Ruby channel', () => {
    const minted: number[] = [];
    const ctx = { rng: makeRng(5), mintRubies: (n: number) => { minted.push(n); } };
    const expected = 1 + makeRng(5).int(6);
    const self = { uid: 'g', side: 'player', golden: false } as unknown as Minion;
    FACTORIES.battlecryRollRubies!(ctx as never, self, { sides: 6 }, { minion: self, side: 'player' } as never);
    FACTORIES.battlecryRollRubies!({ ...ctx, rng: makeRng(5) } as never, { ...self, golden: true } as Minion, { sides: 6 }, { minion: self, side: 'player' } as never);
    expect(minted).toEqual([expected, expected * 2]);
  });
});

describe('Jeweler: Equip Chisel (2), get 4 Rubies', () => {
  const equipped = (golden = false): RunState => play(run([], [card('k_jewelsmith', 'j', { golden })]), 'j');
  it('a use costs 2 Gold and mints 4 plain Rubies; Gilded 8', () => {
    const before = equipped();
    expect(equipmentState(before).available.map((g) => g.equipmentId)).toEqual(['chisel']);
    const s = act(before, { type: 'activateEquipment' });
    expect(before.embers - s.embers).toBe(2);
    expect(s.hand.map((c) => c.cardId)).toEqual(['ruby', 'ruby', 'ruby', 'ruby']);
    const g = act(equipped(true), { type: 'activateEquipment' });
    expect(g.hand.filter((c) => c.cardId === 'ruby')).toHaveLength(8);
  });
});

describe('Lapidary: Equip Loupe (2), the Rubies in your hand become Special Rubies', () => {
  const equipped = (golden: boolean, hand: BoardCard[]): RunState => {
    const s = play(run([], [card('k_lapidary', 'l', { golden }), ...hand]), 'l');
    expect(equipmentState(s).available.map((g) => g.equipmentId)).toEqual(['loupe']);
    return s;
  };
  const hand = (): BoardCard[] => [ruby('r1'), ruby('r2', { attack: 3, health: 4 }), card('warding-ruby', 'w'), card('dw_piggy', 'm')];
  it('every plain Ruby becomes a Special Ruby and keeps its uid and strength; nothing else changes', () => {
    const before = equipped(false, hand());
    const s = act(before, { type: 'activateEquipment' });
    expect(before.embers - s.embers).toBe(2);
    expect(s.hand.map((c) => c.uid)).toEqual(['r1', 'r2', 'w', 'm']);
    for (const uid of ['r1', 'r2']) expect(SPECIAL_RUBY_IDS, uid).toContain(at(s, uid).cardId);
    const grown = at(s, 'r2');
    const to = CARD_INDEX[grown.cardId]!;
    expect([grown.attack, grown.health]).toEqual([3 + to.attack - 1, 4 + to.health - 1]);
    expect(at(s, 'w')).toMatchObject({ cardId: 'warding-ruby' });
    expect(at(s, 'm')).toMatchObject({ cardId: 'dw_piggy' });
    expect(s.hand.some((c) => c.cardId === 'ruby')).toBe(false);
  });
  it('Gilded costs 1, not 2, on the card, in the price and at the till (owner 2026-12-17)', () => {
    const before = equipped(true, hand());
    expect(equipmentCostOf(before, EQUIPMENT_INDEX.loupe!)).toBe(1);
    expect(before.embers - act(before, { type: 'activateEquipment' }).embers).toBe(1);
    expect(equipmentCostOf(equipped(false, hand()), EQUIPMENT_INDEX.loupe!)).toBe(2);
    expect(CARD_INDEX.k_lapidary!.goldenText).toContain('Equip Loupe (1)');
    expect(CARD_INDEX.k_lapidary!.text).toContain('Equip Loupe (2)');
    const one = { ...before, embers: 1 };
    expect(act(one, { type: 'activateEquipment' }).embers, '1 Gold is enough').toBe(0);
  });
  it('a Gilded Lapidary played after a plain one brings the cost down to 1; a cut still applies on top', () => {
    const s = play(play(run([], [card('k_lapidary', 'l'), card('k_lapidary', 'g', { golden: true })]), 'l'), 'g');
    expect(equipmentCostOf(s, EQUIPMENT_INDEX.loupe!)).toBe(1);
    expect(equipmentCostOf({ ...s, equipment: { ...equipmentState(s), temporaryCostReduction: 3 } }, EQUIPMENT_INDEX.loupe!)).toBe(0);
  });
  it('Gilded has 2 charges each turn, a plain one has 1 (owner 2026-12-17)', () => {
    let s = { ...equipped(true, hand()), embers: 5 };
    expect(equipmentChargesOf(s, 'loupe')).toBe(2);
    s = act(act(s, { type: 'activateEquipment' }), { type: 'activateEquipment' });
    expect([s.embers, equipmentChargesOf(s, 'loupe')], 'two uses, 1 Gold each').toEqual([3, 0]);
    expect(act(s, { type: 'activateEquipment' }).embers, 'a third use is refused').toBe(3);
    expect(equipmentChargesOf(equipped(false, hand()), 'loupe')).toBe(1);
  });
  it('a Gilded Lapidary played after a plain one: 2 charges, plus 1 for the extra copy', () => {
    const s = play(play(run([], [card('k_lapidary', 'l'), card('k_lapidary', 'g', { golden: true })]), 'l'), 'g');
    expect(equipmentChargesOf(s, 'loupe')).toBe(3);
  });
  it('Gilded: the same, then one more Special Ruby', () => {
    const s = act(equipped(true, hand()), { type: 'activateEquipment' });
    const got = s.hand.filter((c) => c.cardId !== 'discoverspell'); // a Gilded minion's Triple Reward is not the Loupe's
    expect(got).toHaveLength(5);
    expect(SPECIAL_RUBY_IDS).toContain(got[4]!.cardId);
    expect(got.slice(0, 2).every((c) => SPECIAL_RUBY_IDS.includes(c.cardId))).toBe(true);
    expect(s.hand.some((c) => c.cardId === 'ruby')).toBe(false);
  });
  it('is not "getting" a Ruby: a Rookie on the board counts nothing for the change', () => {
    const before = play(run([armed('k_rookieminer', 'q')], [card('k_lapidary', 'l'), ruby('r1'), ruby('r2')]), 'l');
    const s = act(before, { type: 'activateEquipment' });
    expect(at(s, 'q').minionQuestProgress ?? 0).toBe(0);
  });
});

describe('Bastion (was Gem Bastion): Taunt, and a Ruby cast on it gives it Ward (owner 2026-12-11)', () => {
  it('is printed with Taunt only', () => {
    expect(CARD_INDEX.k_gembastion!.keywords).toEqual(['T']);
  });
  it('Shop: a Bastion that lost its Ward gets it back from a Ruby cast on it, once', () => {
    let s = run([card('k_gembastion', 'b', { keywords: ['T'] })], [ruby('r1'), ruby('r2')]);
    s = play(s, 'r1', 'b');
    expect(at(s, 'b').keywords).toEqual(['T', 'DS']);
    s = play(s, 'r2', 'b');
    expect(at(s, 'b').keywords, 'a second Ruby adds no second Ward').toEqual(['T', 'DS']);
  });
  it('Shop: another Kobold with no Ward gets none from a plain Ruby (the effect is the Bastion\'s)', () => {
    const s = play(run([card('k_chipwick', 'p')], [ruby('r1')]), 'r1', 'p');
    expect(at(s, 'p').keywords).not.toContain('DS');
  });
  /** A fight where the Bastion is hit first (losing Ward), then attacks. `caster` casts a Ruby on an attacking Kobold. */
  const wardEvents = (caster: string | undefined): { broke: number; back: number } => {
    const board = [card('k_gembastion', 'b', { health: 200 }), ...(caster ? [card(caster, 'c', { attack: 1, health: 200 })] : [])];
    const s = faceOmen(run(board), 1, 60);
    const evs = s.lastCombat!.events as CombatEvent[];
    const uid = s.lastCombat!.initial.player[0]!.uid;
    const broke = evs.findIndex((e) => e.type === 'shield' && e.target === uid);
    const back = evs.findIndex((e, i) => i > broke && e.type === 'shieldUp' && e.target === uid);
    return { broke, back };
  };
  it('combat: its Ward breaks, a Ruby is cast on it (Blazer, Rally: a Ruby on every minion), and the Ward comes back', () => {
    const { broke, back } = wardEvents('k_blazer');
    expect(broke, 'the enemy broke its Ward').toBeGreaterThanOrEqual(0);
    expect(back, 'the Ruby cast on it gave the Ward back').toBeGreaterThan(broke);
  });
  it('combat: with no Ruby cast on it, it never has a Ward', () => {
    const { broke, back } = wardEvents(undefined);
    expect(broke).toBe(-1);
    expect(back).toBe(-1);
  });
});

describe('Hot Hands: every 4th Ruby you cast from your hand is cast on all your Kobolds', () => {
  const board = (golden = false): BoardCard[] => [
    card('k_hothands', 'h', { golden }), card('k_chipwick', 'k1'), card('k_beggy', 'k2'), card('sandbag', 'n'),
  ];
  const rubies = (n: number): BoardCard[] => Array.from({ length: n }, (_, i) => ruby(`r${i + 1}`));
  const castAll = (s: RunState, n: number, target: string): RunState => {
    for (let i = 1; i <= n; i++) s = play(s, `r${i}`, target);
    return s;
  };
  const rubyOn = (s: RunState, uid: string): number => at(s, uid).buffs?.find((b) => b.source === 'Ruby')?.attack ?? 0;
  it('counts Ruby cards toward the 4th on the card itself; three Rubies land only where they were aimed', () => {
    const s = castAll(run(board(), rubies(3)), 3, 'n');
    expect(at(s, 'h').rubyCastTick).toBe(3);
    expect([rubyOn(s, 'n'), rubyOn(s, 'h'), rubyOn(s, 'k1'), rubyOn(s, 'k2')]).toEqual([3, 0, 0, 0]);
  });
  it('the 4th, aimed at a non-Kobold, also lands once on every board Kobold (itself included)', () => {
    const s = castAll(run(board(), rubies(4)), 4, 'n');
    expect([rubyOn(s, 'n'), rubyOn(s, 'h'), rubyOn(s, 'k1'), rubyOn(s, 'k2')]).toEqual([4, 1, 1, 1]);
    expect(at(s, 'k1').rubiesOnThisTurn, 'a real Ruby cast: the target heard it').toBe(1);
  });
  it('the 4th, aimed at a Kobold, gives that Kobold the Ruby once, not twice', () => {
    const s = castAll(run(board(), rubies(4)), 4, 'k1');
    expect([rubyOn(s, 'k1'), rubyOn(s, 'h'), rubyOn(s, 'k2'), rubyOn(s, 'n')]).toEqual([4, 1, 1, 0]);
  });
  it('keeps counting: the 8th fires again, the 5th to 7th do not', () => {
    const seven = castAll(run(board(), rubies(7)), 7, 'n');
    expect(rubyOn(seven, 'k2')).toBe(1);
    const eight = castAll(run(board(), rubies(8)), 8, 'n');
    expect(rubyOn(eight, 'k2')).toBe(2);
  });
  it('Gilded: the 4th lands twice on every Kobold', () => {
    const s = castAll(run(board(true), rubies(4)), 4, 'n');
    expect([rubyOn(s, 'h'), rubyOn(s, 'k1'), rubyOn(s, 'k2')]).toEqual([2, 2, 2]);
    const onKobold = castAll(run(board(true), rubies(4)), 4, 'k1');
    expect(rubyOn(onKobold, 'k1'), 'three aimed + two from the 4th').toBe(5);
  });
  // R-HOT-HANDS-01 (owner 2026-12-31): every cast counts. Resonance's 2 casts each repeat on Danny, so 4 (owner's pick).
  describe('counts casts, not cards', () => {
    const withResonance = (b: BoardCard[], n: number): RunState => ({ ...run(b, rubies(n)), rubyExtraCasts: 1 });
    it('Rubies that cast twice from hand count 2 each: the 2nd card is the 4th cast, one landing per Kobold', () => {
      const one = castAll(withResonance(board(), 2), 1, 'n');
      expect(at(one, 'h').rubyCastTick).toBe(2);
      const two = castAll(withResonance(board(), 2), 2, 'n');
      expect([at(two, 'h').rubyCastTick, rubyOn(two, 'n'), rubyOn(two, 'k1'), rubyOn(two, 'k2')]).toEqual([4, 4, 1, 1]);
    });
    it('twice from hand, aimed at Danny: 4 casts, 4 Rubies on him, 4 counted, so one Ruby finishes the count', () => {
      const s = castAll(withResonance([...board(), card('s6_k_danny', 'd')], 2), 1, 'd');
      expect([rubyOn(s, 'd'), at(s, 'h').rubyCastTick, s.rubyCasts, rubyOn(s, 'k1')]).toEqual([4, 4, 4, 1]);
      const two = castAll(withResonance([...board(), card('s6_k_danny', 'd')], 2), 2, 'd');
      expect([rubyOn(two, 'd'), at(two, 'h').rubyCastTick, rubyOn(two, 'k1')]).toEqual([8, 8, 2]);
    });
    it('one Ruby that makes enough casts finishes the count more than once', () => {
      const s = castAll({ ...withResonance(board(), 1), rubyExtraCasts: 7 }, 1, 'n');
      expect([at(s, 'h').rubyCastTick, rubyOn(s, 'k1')]).toEqual([8, 2]);
      const g = castAll({ ...withResonance(board(true), 1), rubyExtraCasts: 7 }, 1, 'k1');
      expect([rubyOn(g, 'k1'), rubyOn(g, 'k2')], 'Gilded: 2 per finish, less the cast its target already took').toEqual([10, 4]);
    });
    it('a Ruby cast on a Shop minion counts its casts too', () => {
      const s0 = withResonance(board(), 1);
      const offer = s0.shop.find((o) => !CARD_INDEX[o.cardId]?.spell && !CARD_INDEX[o.cardId]?.ruby)!;
      expect(at(play(s0, 'r1', offer.uid), 'h').rubyCastTick).toBe(2);
    });
  });
  // R-RUBY-ALSO-CASTS-01
  it('a Ruby that also casts on another minion counts those casts: Redirection and Distillation', () => {
    const r = play({ ...run(board(), rubies(1)), rubyExtraCasts: 1, runeRedirection: true }, 'r1', 'h');
    expect([rubyOn(r, 'n'), at(r, 'h').rubyCastTick]).toEqual([2, 4]);
    expect([rubyOn(r, 'h'), rubyOn(r, 'k1')]).toEqual([3, 1]);
    const s0 = { ...run(board(), rubies(1)), runeDistillation: true };
    const offer = s0.shop.find((o) => !CARD_INDEX[o.cardId]?.spell && !CARD_INDEX[o.cardId]?.ruby)!;
    const d = play(s0, 'r1', offer.uid);
    expect([rubyOn(d, 'h'), rubyOn(d, 'n'), at(d, 'h').rubyCastTick]).toEqual([1, 1, 3]);
  });
  it('a Hot Hands in hand does not count, and a copy played later starts its own count at 0', () => {
    let s = run([card('k_chipwick', 'k1')], [card('k_hothands', 'h'), ...rubies(5)]);
    s = castAll(s, 3, 'k1');
    expect(at(s, 'h').rubyCastTick ?? 0).toBe(0);
    s = play(s, 'h');
    s = play(s, 'r4', 'k1');
    expect(at(s, 'h').rubyCastTick).toBe(1);
    expect(rubyOn(s, 'h')).toBe(0);
  });
  it('a Warding Ruby on the 4th carries its Ward to the Kobolds it lands on', () => {
    let s = run(board(), [...rubies(3), card('warding-ruby', 'w')]);
    s = play(castAll(s, 3, 'n'), 'w', 'n');
    expect(at(s, 'k1').keywords).toContain('DS');
    expect(at(s, 'n').keywords, 'a non-Kobold never takes the Ward').not.toContain('DS');
  });
});

describe('Sharpened: when a Dwarf gains Attack, it also gains +2 Health', () => {
  const gain = (s: RunState, uid: string, a: number, h: number): void => {
    const prev = stampVaultkeeper(s);
    addBuff(at(s, uid), 'Test', a, h);
    restoreVaultkeeper(prev);
  };
  it('Shop: each Attack gain on a board Dwarf gives +2 Health; a Health gain, a non-Dwarf and a hand Dwarf get nothing', () => {
    const s = withFlag(run([card('dw_orin', 'd'), card('sandbag', 'n')], [card('dw_orin', 'h')]), 'runeSharpened');
    const [d0, n0, h0] = [at(s, 'd').health, at(s, 'n').health, at(s, 'h').health];
    gain(s, 'd', 1, 0);
    expect(at(s, 'd').health).toBe(d0 + 2);
    gain(s, 'd', 3, 1);
    expect(at(s, 'd').health, 'per gain, not per point of Attack').toBe(d0 + 2 + 1 + 2);
    gain(s, 'd', 0, 5);
    expect(at(s, 'd').health, 'Health alone is not an Attack gain').toBe(d0 + 5 + 5);
    gain(s, 'n', 4, 0);
    gain(s, 'h', 4, 0);
    expect([at(s, 'n').health, at(s, 'h').health]).toEqual([n0, h0]);
    expect(at(s, 'd').buffs?.find((b) => b.source === 'Sharpened')).toMatchObject({ attack: 0, health: 4 });
  });
  it('a fight being settled is not a new gain: the carry-back of a combat gain does not Sharpen again', () => {
    const s = withFlag(run([card('dw_orin', 'd')], [], { phase: 'combat', combatSettled: false }), 'runeSharpened');
    const h0 = at(s, 'd').health;
    gain(s, 'd', 3, 0);
    expect(at(s, 'd').health).toBe(h0);
  });
  it('Shop: without the rune nothing happens, and two copies give +4', () => {
    const plain = run([card('dw_orin', 'd')]);
    const h0 = at(plain, 'd').health;
    gain(plain, 'd', 2, 0);
    expect(at(plain, 'd').health).toBe(h0);
    const two = withFlag(run([card('dw_orin', 'd')]), 'runeSharpened', 2, 'rune_sharpened');
    gain(two, 'd', 2, 0);
    expect(at(two, 'd').health).toBe(h0 + 4);
  });
  it('Shop: through the real reducer (Warhorn Captain buffs your other Dwarves), and it cannot loop with Tankerchief or Kneel', () => {
    const board = [card('dw_orin', 'd'), card('dw3_tankerchief', 't'), ...(CARD_INDEX.dw3_kneel ? [card('dw3_kneel', 'k')] : [])];
    const s0 = withFlag(run(board, [card('dw_ironlung', 'w')]), 'runeSharpened');
    const h0 = at(s0, 'd').health;
    const s = play(s0, 'w');
    expect(at(s, 'd').health, 'the Captain gives +2 Health, Sharpened +2 more').toBe(h0 + 2 + 2);
    // A second, identical play resolves the same way: the reaction chain is finite and deterministic.
    expect(play(s0, 'w').board.map((c) => [c.attack, c.health])).toEqual(s.board.map((c) => [c.attack, c.health]));
    for (const c of s.board) expect(c.health, c.cardId).toBeLessThan(200);
  });
  it('combat: an Attack gain on a Dwarf mid-fight also gives +2 Health, and only with the rune', () => {
    // Lieutenant Thane's Rally gives its Attack to the other Dwarf.
    const fight = (rune: boolean): CombatEvent[] => {
      const base = run([card('dw_thane', 'lt'), card('dw_orin', 'd', { health: 50 })]);
      return faceOmen(rune ? withFlag(base, 'runeSharpened') : base).lastCombat!.events as CombatEvent[];
    };
    const sharpened = (evs: CombatEvent[]): CombatEvent[] => evs.filter((e) => e.type === 'buff' && e.source === 'Sharpened');
    const withRune = sharpened(fight(true));
    expect(withRune.length).toBeGreaterThan(0);
    for (const e of withRune) expect(e).toMatchObject({ attack: 0, health: 2 });
    expect(sharpened(fight(false))).toHaveLength(0);
  });
});

describe('Pawn Ticket: your Dwarves Sell for 1 more Gold', () => {
  it('a Dwarf sells for 1 more, a non-Dwarf does not, and the sell value helper shows it', () => {
    const base = run([card('dw_orin', 'd'), card('sandbag', 'n')], [], { embers: 0 });
    const withRune = withFlag(base, 'runePawnTicket');
    expect(sellValueOf(at(withRune, 'd'), withRune) - sellValueOf(at(base, 'd'), base)).toBe(1);
    expect(sellValueOf(at(withRune, 'n'), withRune) - sellValueOf(at(base, 'n'), base)).toBe(0);
    expect(sell(withRune, 'd').embers - sell(base, 'd').embers).toBe(1);
    expect(sell(withRune, 'n').embers - sell(base, 'n').embers).toBe(0);
    const two = withFlag(base, 'runePawnTicket', 2, 'rune_pawn_ticket');
    expect(sell(two, 'd').embers - sell(base, 'd').embers).toBe(2);
  });
});

describe('Sleight of Hand: every 3rd Ruby you cast from your hand returns to your hand', () => {
  const start = (): RunState => withFlag(run([card('sandbag', 'n')], [ruby('r1'), ruby('r2'), ruby('r3', { attack: 2, health: 3 }), ruby('r4')]), 'runeSleightOfHand');
  it('the 1st and 2nd are spent; the 3rd lands and comes back as the same card', () => {
    let s = play(play(start(), 'r1', 'n'), 'r2', 'n');
    expect(s.hand.map((c) => c.uid)).toEqual(['r3', 'r4']);
    expect(s.runeSleightOfHandTick).toBe(2);
    const before = at(s, 'n').attack;
    s = play(s, 'r3', 'n');
    expect(at(s, 'n').attack, 'it still landed').toBe(before + 2);
    expect(s.hand.map((c) => c.uid)).toEqual(['r4', 'r3']);
    expect(at(s, 'r3')).toMatchObject({ cardId: 'ruby', attack: 2, health: 3 });
    expect(s.runeSleightOfHandTick).toBe(0);
    expect(s.runeProcs?.rune_sleight_of_hand).toBe(1);
  });
  it('the returned Ruby is the 1st of the next three', () => {
    let s = start();
    for (const uid of ['r1', 'r2', 'r3']) s = play(s, uid, 'n');
    s = play(s, 'r4', 'n');
    s = play(s, 'r3', 'n');
    expect(s.hand).toHaveLength(0);
    expect(s.runeSleightOfHandTick).toBe(2);
  });
  it('without the rune every Ruby is spent', () => {
    let s = run([card('sandbag', 'n')], [ruby('r1'), ruby('r2'), ruby('r3')]);
    for (const uid of ['r1', 'r2', 'r3']) s = play(s, uid, 'n');
    expect(s.hand).toHaveLength(0);
  });
  it('a Ruby a minion casts is not a Ruby cast from your hand', () => {
    const s = withFlag(run([card('k_chipwick', 'k')], [ruby('r1')]), 'runeSleightOfHand');
    const prev = stampVaultkeeper(s);
    addBuff(at(s, 'k'), 'Ruby', 1, 1);
    restoreVaultkeeper(prev);
    expect(s.runeSleightOfHandTick ?? 0).toBe(0);
  });
});

describe('Loose Change: every 4th Ruby you cast from your hand gives you 1 Gold', () => {
  it('pays 1 Gold on the 4th and the 8th, nothing in between', () => {
    let s = withFlag(run([card('sandbag', 'n')], Array.from({ length: 8 }, (_, i) => ruby(`r${i + 1}`)), { embers: 0 }), 'runeLooseChange');
    const gold: number[] = [];
    for (let i = 1; i <= 8; i++) { s = play(s, `r${i}`, 'n'); gold.push(s.embers); }
    expect(gold).toEqual([0, 0, 0, 1, 1, 1, 1, 2]);
    expect(s.runeProcs?.rune_loose_change).toBe(2);
  });
  it('a Ruby that casts twice is still one Ruby', () => {
    const s = withFlag(run([card('sandbag', 'n')], [ruby('r1')]), 'runeLooseChange');
    handRubyCastCascades(s, s.hand[0]!, CARD_INDEX.ruby!, [at(s, 'n'), at(s, 'n')]);
    expect(s.runeLooseChangeTick).toBe(1);
  });
  it('without the rune there is no Gold', () => {
    let s = run([card('sandbag', 'n')], Array.from({ length: 4 }, (_, i) => ruby(`r${i + 1}`)), { embers: 0 });
    for (let i = 1; i <= 4; i++) s = play(s, `r${i}`, 'n');
    expect(s.embers).toBe(0);
  });
});
