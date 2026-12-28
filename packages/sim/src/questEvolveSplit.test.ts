/**
 * THE QUEST / EVOLVE SPLIT (owner design 2026-12-18/19).
 *
 *  - A QUEST minion resets at the start of the next turn after it completes, and can complete again
 *    (R-MINIONQUEST-RESET-01). What it would have counted between completing and the reset is lost
 *    (R-MINIONQUEST-OVERFLOW-01).
 *  - An EVOLVE minion is not a Quest: "When <goal>, Evolve into X." and nothing that reads Quests sees it
 *    (R-EVOLVE-NOT-QUEST-01; Questie is pinned in cascadesNeutrals.test.ts, and so is Bounty Board, which names Evolves).
 *  - Triple Seeker re-rolls its type every time its Quest resets (R-MINIONQUEST-REROLL-01).
 *
 * Every test drives the real reducer (a sale, a play, a fight, a Start of Turn).
 */
import { describe, expect, it } from 'vitest';
import { isEvolveMinion, isQuestMinion, type CardDef, type Tribe } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { CONFIG, createRun, deserialize, reduce, serialize, type Action, type BoardCard, type BoardSnapshot, type RunState } from './index';

const SET = 'set5';
const TRIBES: Tribe[] = ['kobold', 'dragon', 'beast', 'demon', 'dwarf'];

const QUESTS = ['b2_packmother', 'b2_hibernator', 'dm_smallprint', 'dm_moshmellows', 'dw_piggy', 'dw_goldminer', 'k_rookieminer', 'n2_timecapsule', 'n2_tripleseeker', 'n2_whitebeltwalter', 'n2_gilligan'];
const EVOLVES = ['b2_silverback', 'dm_sparky', 'd2_towncrier', 'd2_flashover', 'dw_youngthane', 'dw_vaultguard', 'k_littlebatty', 'n2_stopwatch'];

const probe = (id: string, over: Partial<CardDef> = {}): CardDef =>
  ({ id, name: id, tribe: 'neutral', tier: 1, attack: 1, health: 30, keywords: [], effects: [], text: '', token: true, ...over } as CardDef);
for (const c of [probe('qs_filler'), ...TRIBES.map((t) => probe(`qs_${t}`, { tribe: t }))]) CARD_INDEX[c.id] = c;

const card = (id: string, uid: string, over: Partial<BoardCard> = {}): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false, ...over } as BoardCard;
};
const armed = (id: string, uid: string, progress = 0, over: Partial<BoardCard> = {}): BoardCard =>
  card(id, uid, { minionQuestOwner: uid, minionQuestProgress: progress, ...over });
const run = (board: BoardCard[] = [], hand: BoardCard[] = [], over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(11, 'warden', 'ascent', CONFIG.defaultLine, SET), tribes: TRIBES, phase: 'recruit', tier: 6, embers: 60, discover: undefined, discoverQueue: undefined, board, hand, ...over } as RunState);
const act = (s: RunState, a: Action): RunState => reduce(s, a);
const at = (s: RunState, uid: string): BoardCard => [...s.board, ...s.hand].find((c) => c.uid === uid)!;
const sell = (s: RunState, uid: string): RunState => act(s, { type: 'sell', uid });
const play = (s: RunState, uid: string): RunState => act(s, { type: 'play', uid, toIndex: s.board.length });
/** Close any open Discover (take the first option) so the next action is legal. */
const settleDiscovers = (s: RunState): RunState => {
  let n = s;
  for (let i = 0; i < 8 && n.discover; i++) n = act(n, { type: 'discover', index: 0 });
  return n;
};
/** A fight your board survives (the foe falls to the first hit), then the next Shop's Start of Turn. */
const nextShop = (s0: RunState): RunState => {
  const s = settleDiscovers(s0);
  const f = { v: 1, wave: s.wave, heroId: 'indy', resolve: 30, tier: 1, triples: 0, tribes: [], threat: 'glass', power: 1, minions: [{ cardId: 'sandbag', attack: 0, health: 1, keywords: [] }], seed: 1, origin: 'self' } as BoardSnapshot;
  const n = act(act({ ...s, servedBoards: { [s.wave]: f } }, { type: 'faceOmen' }), { type: 'resolveCombat' });
  expect(n.phase).toBe('recruit');
  return n;
};
const discovers = (s: RunState): number => (s.discover ? 1 : 0) + (s.discoverQueue?.length ?? 0);

describe('Quest minions and Evolve minions are two things (owner 2026-12-19, R-EVOLVE-NOT-QUEST-01)', () => {
  it('the 11 Quest minions are Quests; the 8 Evolve minions are not', () => {
    for (const id of QUESTS) expect([isQuestMinion(CARD_INDEX[id]), isEvolveMinion(CARD_INDEX[id])], id).toEqual([true, false]);
    for (const id of EVOLVES) expect([isQuestMinion(CARD_INDEX[id]), isEvolveMinion(CARD_INDEX[id])], id).toEqual([false, true]);
    const all = Object.values(CARD_INDEX).filter((c) => !!c.quest && !c.token && !c.id.startsWith('qs_') && !c.id.startsWith('s6_')); // Season 1 has its own list below
    expect(all.filter((c) => isQuestMinion(c)).map((c) => c.id).sort()).toEqual([...QUESTS].sort());
    expect(all.filter((c) => isEvolveMinion(c)).map((c) => c.id).sort()).toEqual([...EVOLVES].sort());
    // Season 1 (Set 6)
    const s6 = Object.values(CARD_INDEX).filter((c) => !!c.quest && !c.token && c.id.startsWith('s6_'));
    expect(s6.filter((c) => isQuestMinion(c)).map((c) => c.id).sort()).toEqual(['s6_dm_moshmellows', 's6_dw_goldminer', 's6_dw_piggy', 's6_eugie', 's6_k_rookieminer', 's6_u_chelseagrin']);
    expect(s6.every((c) => isQuestMinion(c) !== isEvolveMinion(c))).toBe(true);
  });
  it('an Evolve minion prints "When <goal>, Evolve into X." and never the word Quest', () => {
    const expected: Record<string, string> = {
      b2_silverback: 'When you trigger **8 Rallies**, **Evolve** into **Kong**.',
      d2_flashover: 'When you cast **12 Shop spells** in combat, **Evolve** into **Flashover**.',
      d2_towncrier: 'When you trigger **4 Shouts**, **Evolve** into **Earwing**.',
      dm_sparky: 'When you play **10 Demons**, **Evolve** into **Pit Lord**.',
      dw_vaultguard: '**Taunt.** When you spend **40 Gold**, **Evolve** into **Vault Lord**.',
      dw_youngthane: 'When this is buffed **15** times, **Evolve** into **War Thane**.',
      k_littlebatty: 'When you cast **12 Rubies** on this, **Evolve** into **Bastion**.',
      n2_stopwatch: 'When you **Sell 4** minions, **Evolve** into **Stopwatch**.',
    };
    for (const id of EVOLVES) {
      const def = CARD_INDEX[id]!;
      expect(def.text, id).toBe(expected[id]);
      expect(def.goldenText ?? def.text, id).toBe(expected[id]);
      // The printed number is the real goal.
      expect(def.text, id).toContain(`${def.quest!.goal.count}`);
    }
  });
});

describe('A Quest resets at the start of the next turn (owner 2026-12-19, R-MINIONQUEST-RESET-01)', () => {
  it('completed in the Shop: complete for the rest of that turn, then 0 at the next Start of Turn, and it can pay again', () => {
    // Piggy: "Sell 6 minions. Reward: +1 max Gold."
    let s = run([armed('dw_piggy', 'p', 5), card('qs_filler', 'a'), card('qs_filler', 'b')]);
    const gold0 = s.maxGoldBonus ?? 0;
    s = sell(s, 'a');
    expect(at(s, 'p')).toMatchObject({ minionQuestProgress: 6, minionQuestDone: true });
    expect((s.maxGoldBonus ?? 0) - gold0).toBe(1);
    s = nextShop(s);
    expect(at(s, 'p').minionQuestProgress).toBe(0);
    expect(at(s, 'p').minionQuestDone).toBeUndefined();
    // Six more sales complete it a second time.
    s = { ...s, board: [...s.board, ...[1, 2, 3, 4, 5, 6].map((i) => card('qs_filler', `f${i}`))] };
    for (let i = 1; i <= 6; i++) s = sell(s, `f${i}`);
    expect(at(s, 'p').minionQuestDone).toBe(true);
    expect((s.maxGoldBonus ?? 0) - gold0, 'paid twice').toBe(2);
  });
  it('filled in a fight: paid at the next Start of Turn and reset on that same Start of Turn', () => {
    // A fight's count comes home on the board card unpaid (carryBackMinionQuests). Pack Mother at 12 of 12.
    let s = run([armed('b2_packmother', 'pm', 12)]);
    s = nextShop(s);
    expect(discovers(s), 'the Beast Discover opened').toBeGreaterThan(0);
    expect(at(s, 'pm').minionQuestProgress).toBe(0);
    expect(at(s, 'pm').minionQuestDone).toBeUndefined();
  });
  it('Time Capsule repeats: it pays every 2 turns it survives', () => {
    let s = run([armed('n2_timecapsule', 't', 0)]);
    const paid: boolean[] = [];
    for (let i = 0; i < 4; i++) {
      s = nextShop(s);
      paid.push(discovers(s) > 0);
    }
    expect(paid).toEqual([false, true, false, true]);
  });
  it('a Gilded copy that a triple made from a paid copy also resets', () => {
    let s = run([armed('dw_piggy', 'g', 6, { minionQuestDone: true, golden: true })]);
    s = nextShop(s);
    expect(at(s, 'g')).toMatchObject({ minionQuestProgress: 0, golden: true });
    expect(at(s, 'g').minionQuestDone).toBeUndefined();
  });
  it('an in-flight save with a completed Quest loads and resets at its next Start of Turn', () => {
    const s = run([armed('dw_piggy', 'p', 6, { minionQuestDone: true }), armed('dw_goldminer', 'm', 12)]);
    const loaded = deserialize(serialize(s));
    expect(at(loaded, 'p').minionQuestDone).toBe(true);
    const next = nextShop(loaded);
    expect(at(next, 'p').minionQuestProgress).toBe(0);
    expect(at(next, 'm').minionQuestProgress, 'an open Quest keeps its count').toBe(12);
  });
});

describe('Progress after completing is lost (owner 2026-12-19, R-MINIONQUEST-OVERFLOW-01)', () => {
  it('more of the behaviour after completing, the same turn, counts nothing and is not carried into the reset', () => {
    let s = run([armed('dw_piggy', 'p', 5), ...[1, 2, 3, 4].map((i) => card('qs_filler', `f${i}`))]);
    for (let i = 1; i <= 4; i++) s = sell(s, `f${i}`);
    expect(at(s, 'p')).toMatchObject({ minionQuestProgress: 6, minionQuestDone: true });
    s = nextShop(s);
    expect(at(s, 'p').minionQuestProgress, 'the three extra sales are gone').toBe(0);
  });
  it('an overshoot from a fight is dropped at the reset', () => {
    let s = run([armed('b2_packmother', 'pm', 15)]);
    s = nextShop(s);
    expect(at(s, 'pm').minionQuestProgress).toBe(0);
  });
});

describe('Triple Seeker re-rolls its type each time its Quest resets (owner 2026-12-19, R-MINIONQUEST-REROLL-01)', () => {
  const done = (tribe: Tribe, rngCursor: number): RunState =>
    run([armed('n2_tripleseeker', 'ts', 5, { minionQuestDone: true, minionQuestTribe: tribe })], [], { rngCursor });
  it('the reset rolls a type the run has, on the seeded cursor: the same run rolls the same type', () => {
    const a = nextShop(done('beast', 1234));
    const b = nextShop(done('beast', 1234));
    expect(TRIBES).toContain(at(a, 'ts').minionQuestTribe);
    expect(at(a, 'ts').minionQuestTribe).toBe(at(b, 'ts').minionQuestTribe);
    expect(at(a, 'ts')).toMatchObject({ minionQuestProgress: 0 });
  });
  it('it can change, and it can roll the same type again (plain random over the same pool)', () => {
    const after: Tribe[] = [];
    for (let seed = 1; seed <= 60; seed++) after.push(at(nextShop(done('beast', seed * 104729)), 'ts').minionQuestTribe!);
    for (const t of after) expect(TRIBES).toContain(t);
    expect(after.some((t) => t !== 'beast'), 'it re-rolls').toBe(true);
    expect(after.some((t) => t === 'beast'), 'the same type may come up again').toBe(true);
  });
  it('an open Quest is never re-rolled across turns', () => {
    let s = run([armed('n2_tripleseeker', 'ts', 2, { minionQuestTribe: 'dragon' })]);
    s = nextShop(nextShop(s));
    expect(at(s, 'ts')).toMatchObject({ minionQuestTribe: 'dragon', minionQuestProgress: 2 });
  });
  it('after the re-roll only the new type counts', () => {
    let s = nextShop(done('beast', 77));
    const now = at(s, 'ts').minionQuestTribe!;
    const other = TRIBES.find((t) => t !== now)!;
    s = { ...s, hand: [card(`qs_${other}`, 'x'), card(`qs_${now}`, 'y')] };
    s = play(s, 'x');
    expect(at(s, 'ts').minionQuestProgress).toBe(0);
    s = play(s, 'y');
    expect(at(s, 'ts').minionQuestProgress).toBe(1);
  });
});
