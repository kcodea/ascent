/**
 * SEASON 1 NEUTRALS (set 6, owner planner board 2026-12-21). Paragon, Fatecarver, Grand Architect and Uron are forks
 * (`s6_<base>`); the season adds Subject 1 and Shelly Shields. One block per card, through the real reducer / `simulate`
 * in every phase the card works in, plus the pool: `poolFor('set6')` holds the forks and the new cards, never their bases.
 */
import { describe, expect, it } from 'vitest';
import { combatSide, extraTriggerFires, makeRng, simulate, type BoardMinion, type CardDef, type CombatEvent } from '@game/core';
import { BLOODPOT, CARD_INDEX, TITAN_HAMMER, poolFor } from '@game/content';
import { createRun, reduce, type Action, type BoardCard, type RunState } from './index';
import { addBuff, castSpell, endOfTurnRepeats, gildMinion, restoreVaultkeeper, stampVaultkeeper } from './recruit';
import { equipmentChargesOf, equipmentCostOf, equipmentOwnCapacity } from './equipment';

const SET = 'set6';
const card = (id: string, uid: string, over: Partial<BoardCard> = {}): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false, ...over } as BoardCard;
};
const run = (board: BoardCard[], hand: BoardCard[] = [], over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(11, 'warden', 'ascent', undefined, SET), phase: 'recruit', embers: 60, tier: 6, discover: undefined, discoverQueue: undefined, board, hand, ...over } as RunState);
const act = (s: RunState, a: Action): RunState => reduce(s, a);
const at = (s: RunState, uid: string): BoardCard => [...s.board, ...s.hand].find((c) => c.uid === uid)!;
const play = (s: RunState, uid: string, targetUid?: string): RunState => act(s, { type: 'play', uid, toIndex: s.board.length, ...(targetUid ? { targetUid } : {}) } as Action);
const cast = (s: RunState, spellId: string, targetUid?: string): RunState => play({ ...s, hand: [...s.hand, card(spellId, 'sp')] }, 'sp', targetUid);
/** Distinct plain minions (no effects, no keywords, one type), so three never make a triple. */
const PLAIN = Object.values(CARD_INDEX)
  .filter((c) => !c.spell && !c.universalTribe && !c.tribe2 && c.tribe !== 'neutral' && c.tier <= 3 && c.effects.length === 0 && !c.ruby && !c.quest && !c.keywords.length && !c.token)
  .map((c) => c.id);
const plain = (uid: string, n: number, over: Partial<BoardCard> = {}): BoardCard => card(PLAIN[n]!, uid, over);
const stats = (c: BoardCard): [number, number] => [c.attack, c.health];
const totalFrom = (c: BoardCard, source: string): [number, number] =>
  (c.buffs ?? []).filter((b) => b.source === source).reduce<[number, number]>((t, b) => [t[0] + b.attack, t[1] + b.health], [0, 0]);

const FORKS: Record<string, { tier: number; attack: number; health: number; name: string }> = {
  n2_paragon: { tier: 5, attack: 6, health: 6, name: 'Paragon' },
  n2_fatecarver: { tier: 6, attack: 8, health: 9, name: 'Fatecarver' },
  n2_grandarchitect: { tier: 7, attack: 10, health: 10, name: 'Grand Architect' },
  uron: { tier: 7, attack: 7, health: 7, name: 'Uron' },
};
const NEW: Record<string, { tier: number; attack: number; health: number; name: string; keywords: string[]; all: boolean }> = {
  s6_n_subject1: { tier: 7, attack: 1, health: 10, name: 'Subject 1', keywords: ['CH'], all: true },
  s6_n_shellyshields: { tier: 6, attack: 12, health: 2, name: 'Shelly Shields', keywords: ['T'], all: false },
};

describe('Season 1 Neutrals: the pool', () => {
  it('poolFor(set6) holds every fork and new card, and none of the forked bases', () => {
    const ids = new Set(poolFor(SET).all.map((c) => c.id));
    const buyable = new Set(poolFor(SET).buyable.map((c) => c.id));
    for (const b of Object.keys(FORKS)) {
      expect(ids.has(`s6_${b}`), `fork of ${b}`).toBe(true);
      expect(ids.has(b), `base ${b} excluded`).toBe(false);
    }
    for (const id of Object.keys(NEW)) expect(buyable.has(id), `${id} is drawable`).toBe(true);
    expect(ids.has('n2_gilligan'), 'Gilligan is removed').toBe(false);
  });
  it('the bases are untouched', () => {
    expect(CARD_INDEX['n2_paragon']!.effects[0]!.params).toMatchObject({ attack: 3, health: 3, improve: 3 });
    expect(CARD_INDEX['n2_fatecarver']!.effects[0]!.params).toEqual({ attack: 7, health: 7 });
    expect(CARD_INDEX['n2_grandarchitect']!.effects[0]!.params).toEqual({ uses: 1, less: 1 });
    expect(CARD_INDEX['uron']!.triggerMultiplier!.families).toEqual(['rally', 'endOfTurn', 'startOfCombat']);
  });
  it('the season numbers, and no em dash, "--", Oath or climb in any text; All types never restated', () => {
    for (const [b, w] of Object.entries(FORKS)) {
      const d = CARD_INDEX[`s6_${b}`]!;
      expect([d.name, d.tier, d.attack, d.health, d.tribe], b).toEqual([w.name, w.tier, w.attack, w.health, 'neutral']);
    }
    for (const [id, w] of Object.entries(NEW)) {
      const d = CARD_INDEX[id]!;
      expect([d.name, d.tier, d.attack, d.health, d.tribe, d.keywords, !!d.universalTribe], id).toEqual([w.name, w.tier, w.attack, w.health, 'neutral', w.keywords, w.all]);
    }
    for (const id of [...Object.keys(FORKS).map((b) => `s6_${b}`), ...Object.keys(NEW)]) {
      const d = CARD_INDEX[id]!;
      for (const t of [d.text, d.goldenText ?? '']) {
        expect(/—|--|Oath|climb/.test(t), `${id}: ${t}`).toBe(false);
        expect(/all (types|tribes)|every (type|tribe)/i.test(t), `${id} restates All types: ${t}`).toBe(false);
      }
    }
  });
});

// ── Combat helpers ───────────────────────────────────────────────────────────────────────────────────────────────────
const bm = (id: string, over: Partial<BoardMinion> = {}): BoardMinion =>
  ({ cardId: id, attack: CARD_INDEX[id]!.attack, health: CARD_INDEX[id]!.health, keywords: [...CARD_INDEX[id]!.keywords], ...over } as unknown as BoardMinion);
const fight = (mine: BoardMinion[], foes: BoardMinion[], seed = 3, cards: Record<string, CardDef> = CARD_INDEX) =>
  simulate(mine, foes, makeRng(seed), cards, combatSide({ tier: 6 }), combatSide({ tier: 6 }));
type Buff = Extract<CombatEvent, { type: 'buff' }>;
type Dmg = Extract<CombatEvent, { type: 'dmg' }>;
const buffsOn = (evs: readonly CombatEvent[], uid: string): Buff[] => evs.filter((e): e is Buff => e.type === 'buff' && e.target === uid);
const buffsBy = (evs: readonly CombatEvent[], uid: string): Buff[] => evs.filter((e): e is Buff => e.type === 'buff' && e.source === uid);

// ── Paragon ──────────────────────────────────────────────────────────────────────────────────────────────────────────
describe('Paragon (fork): every Rally, a minion of each type +2/+2 permanently, and it improves by +2/+2', () => {
  const RALLY = Object.values(CARD_INDEX).find((c) => !c.spell && !c.token && c.keywords.includes('RL') && !c.universalTribe && c.effects.length === 1 && c.tribe !== 'neutral')!.id;
  it('the first Rally gives +2/+2, the next +4/+4, permanently', () => {
    const out = fight([bm('s6_n2_paragon', { sourceUid: 'p', health: 900 }), bm(RALLY, { sourceUid: 'r', health: 900 })], [bm('sandbag', { attack: 0, health: 900 })]);
    const p = out.initial.player[0]!.uid;
    const grants = buffsBy(out.events, p).map((e) => [e.attack, e.health]);
    expect(grants[0]).toEqual([2, 2]);
    expect(grants.some(([a, h]) => a === 4 && h === 4), 'improved by +2/+2').toBe(true);
    expect((out.playerPermaBuffs ?? []).length, 'permanent: it carries back').toBeGreaterThan(0);
  });
  it('Gilded: +4/+4 first', () => {
    const out = fight([bm('s6_n2_paragon', { golden: true, health: 900 }), bm(RALLY, { health: 900 })], [bm('sandbag', { attack: 0, health: 900 })]);
    const p = out.initial.player[0]!.uid;
    expect(buffsBy(out.events, p).map((e) => [e.attack, e.health])[0]).toEqual([4, 4]);
  });
});

// ── Fatecarver ───────────────────────────────────────────────────────────────────────────────────────────────────────
describe('Fatecarver (fork): a Shop spell gives a minion of each type +4/+4, improved by Spell Power', () => {
  it('no spell power: +4/+4', () => {
    const s = run([card('s6_n2_fatecarver', 'fc'), plain('b', 0)]);
    castSpell(s, CARD_INDEX['growth']!, at(s, 'b'));
    expect(totalFrom(at(s, 'b'), 'Fatecarver')).toEqual([4, 4]);
  });
  it('spell power +3/+2 is added per stat: +7/+6', () => {
    const s = run([card('s6_n2_fatecarver', 'fc'), plain('b', 0)], [], { spellBonus: { attack: 3, health: 2 } } as Partial<RunState>);
    castSpell(s, CARD_INDEX['growth']!, at(s, 'b'));
    expect(totalFrom(at(s, 'b'), 'Fatecarver')).toEqual([7, 6]);
  });
  it('Gilded doubles the total: (4 + 1) x 2', () => {
    const s = run([card('s6_n2_fatecarver', 'fc', { golden: true }), plain('b', 0)], [], { spellBonus: { attack: 1, health: 1 } } as Partial<RunState>);
    castSpell(s, CARD_INDEX['growth']!, at(s, 'b'));
    expect(totalFrom(at(s, 'b'), 'Fatecarver')).toEqual([10, 10]);
  });
});

// ── Grand Architect ──────────────────────────────────────────────────────────────────────────────────────────────────
describe('Grand Architect (fork): Equipment gains an additional charge, and is free', () => {
  const smiths = (extra: BoardCard[] = []): RunState => {
    let s = run([plain('x', 0), ...extra], [card('e3_frank', 'f'), card('e3_sculptor', 't')]);
    s = play(s, 'f');
    s = play(s, 't');
    return act(s, { type: 'selectEquipment', equipmentId: BLOODPOT.id } as Action);
  };
  it('two charges each, and 0 Gold (Titan Hammer prints 3)', () => {
    const s = smiths([card('s6_n2_grandarchitect', 'ga')]);
    expect([equipmentChargesOf(s, BLOODPOT.id), equipmentChargesOf(s, TITAN_HAMMER.id)]).toEqual([2, 2]);
    expect([equipmentCostOf(s, BLOODPOT), equipmentCostOf(s, TITAN_HAMMER)]).toEqual([0, 0]);
    const gold = s.embers;
    let used = s;
    for (let i = 0; i < 2; i++) used = act(used, { type: 'activateEquipment', targetUid: 'x' } as Action);
    expect(gold - used.embers, 'both uses free').toBe(0);
    expect(equipmentChargesOf(used, BLOODPOT.id)).toBe(0);
  });
  it('Gilded: 2 additional charges; in hand it does nothing', () => {
    expect(equipmentOwnCapacity(smiths([card('s6_n2_grandarchitect', 'ga', { golden: true })]))).toBe(3);
    const s = smiths();
    const h = { ...s, hand: [...s.hand, card('s6_n2_grandarchitect', 'ga')] };
    expect(equipmentOwnCapacity(h)).toBe(1);
    expect(equipmentCostOf(h, TITAN_HAMMER)).toBe(3);
  });
});

// ── Uron ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
describe('Uron (fork): Rallies and Start of Combats trigger an additional time; End of Turns no longer', () => {
  const get = (id: string) => CARD_INDEX[id];
  it('the multiplier families', () => {
    const u = [{ cardId: 's6_uron' }];
    expect(extraTriggerFires('rally', u, get)).toBe(1);
    expect(extraTriggerFires('startOfCombat', u, get)).toBe(1);
    expect(extraTriggerFires('endOfTurn', u, get)).toBe(0);
    expect(extraTriggerFires('rally', [{ cardId: 's6_uron', golden: true }], get)).toBe(2);
  });
  it('End of Turn repeats: the base Uron adds one, the fork none', () => {
    expect(endOfTurnRepeats(run([card('uron', 'u')]))).toBe(endOfTurnRepeats(run([])) + 1);
    expect(endOfTurnRepeats(run([card('s6_uron', 'u')]))).toBe(endOfTurnRepeats(run([])));
  });
  it('combat: a Start of Combat fires twice beside the fork', () => {
    const out = fight([bm('runmaw', { health: 900 }), bm('s6_uron', { health: 900 }), bm('sandbag', { attack: 0, health: 900 })], [bm('sandbag', { attack: 0, health: 900 })]);
    const [rm, , wall] = out.initial.player.map((m) => m.uid);
    expect(buffsBy(out.events, rm!).filter((e) => e.target === wall).length).toBe(2);
  });
});

// ── Shelly Shields ───────────────────────────────────────────────────────────────────────────────────────────────────
describe('Shelly Shields: Taunt; the first hit it takes each combat goes to a random enemy', () => {
  const thrown = (out: ReturnType<typeof fight>): Dmg[] => {
    const uid = out.initial.player[0]!.uid;
    return out.events.filter((e): e is Dmg => e.type === 'dmg' && e.source === uid);
  };
  it('takes 5: one enemy takes 5, once per combat', () => {
    const out = fight([bm('s6_n_shellyshields', { attack: 0, health: 40 })], [bm('sandbag', { attack: 5, health: 40 }), bm('sandbag', { attack: 0, health: 40, keywords: [] })]);
    const hits = thrown(out);
    expect(hits.map((h) => h.amount)).toEqual([5]);
    const me = out.initial.player[0]!.uid;
    expect(out.events.filter((e) => e.type === 'dmg' && e.target === me).length, 'hit more than once').toBeGreaterThan(1);
  });
  it('Gilded: two distinct enemies', () => {
    const out = fight([bm('s6_n_shellyshields', { attack: 0, health: 40, golden: true })], [bm('sandbag', { attack: 5, health: 40 }), bm('sandbag', { attack: 0, health: 40, keywords: [] }), bm('sandbag', { attack: 0, health: 40, keywords: [] })]);
    const hits = thrown(out);
    expect(hits.map((h) => h.amount)).toEqual([5, 5]);
    expect(new Set(hits.map((h) => h.target)).size).toBe(2);
  });
  it('Taunt: enemies must hit it first', () => {
    expect(CARD_INDEX['s6_n_shellyshields']!.keywords).toContain('T');
  });
});

// ── Subject 1 ────────────────────────────────────────────────────────────────────────────────────────────────────────
describe('Subject 1 (Shop): only gains stats when adjacent minions do', () => {
  const S = 's6_n_subject1';
  it('a buff aimed at it does nothing; one on a neighbour is gained in full; a far minion is ignored', () => {
    let s = run([plain('a', 0), card(S, 's'), plain('b', 1), plain('far', 2)]);
    s = cast(s, 'spiritfire', 's');
    expect(stats(at(s, 's')), 'aimed at it: nothing').toEqual([1, 10]);
    const before = stats(at(s, 'a'));
    s = cast(s, 'spiritfire', 'a');
    const gain = [at(s, 'a').attack - before[0], at(s, 'a').health - before[1]];
    expect(gain[0]).toBeGreaterThan(0);
    expect(stats(at(s, 's'))).toEqual([1 + gain[0]!, 10 + gain[1]!]);
    s = cast(s, 'spiritfire', 'far');
    expect(stats(at(s, 's')), 'not adjacent').toEqual([1 + gain[0]!, 10 + gain[1]!]);
  });
  it('Growth on everyone: it gains once per neighbour, never its own share', () => {
    const s = cast(run([plain('a', 0), card(S, 's'), plain('b', 1), plain('c', 2)]), 'growth');
    expect(stats(at(s, 's'))).toEqual([3, 12]);
  });
  it('Gilded: double', () => {
    const s = cast(run([plain('a', 0), card(S, 's', { golden: true, attack: 2, health: 20 }), plain('b', 1)]), 'growth');
    expect(stats(at(s, 's'))).toEqual([2 + 4, 20 + 4]);
  });
  it('two Subject 1s feed each other once per instance: each takes both outer gains, once each', () => {
    const s = cast(run([plain('a', 0), card(S, 's1'), card(S, 's2'), plain('c', 1)]), 'growth');
    expect(stats(at(s, 's1')), "a's +1/+1, then c's passed on by s2").toEqual([3, 12]);
    expect(stats(at(s, 's2'))).toEqual([3, 12]);
  });
  /** Direct `addBuff` against a stamped run: three Subject 1s on a board would make a triple on any reducer action. */
  const gainOn = (board: BoardCard[], uid: string, a: number, h: number, over: Partial<RunState> = {}): RunState => {
    const s = run(board, [], over);
    const prev = stampVaultkeeper(s);
    try { addBuff(at(s, uid), 'Test', a, h); } finally { restoreVaultkeeper(prev); }
    return s;
  };
  it('a chain of three: one gain passes down it once each, and stops', () => {
    const s = gainOn([plain('a', 0), card(S, 's1'), card(S, 's2'), card(S, 's3'), plain('z', 1)], 'a', 2, 3);
    for (const u of ['s1', 's2', 's3']) {
      expect(stats(at(s, u)), u).toEqual([3, 13]);
      expect((at(s, u).buffs ?? []).find((b) => b.source === 'Subject 1')!.count, `${u} fed once`).toBe(1);
    }
    expect(stats(at(s, 'z')), 'a plain minion past the chain gains nothing').toEqual([CARD_INDEX[PLAIN[1]!]!.attack, CARD_INDEX[PLAIN[1]!]!.health]);
  });
  it('the chain from both ends: the middle one takes each instance once (no bounce back)', () => {
    let s = gainOn([plain('a', 0), card(S, 's1'), card(S, 's2'), card(S, 's3'), plain('z', 1)], 'a', 1, 0);
    const prev = stampVaultkeeper(s);
    try { addBuff(at(s, 'z'), 'Test', 1, 0); } finally { restoreVaultkeeper(prev); }
    for (const u of ['s1', 's2', 's3']) expect(stats(at(s, u)), u).toEqual([3, 10]);
    s = gainOn([card(S, 's1'), card(S, 's2')], 's1', 5, 5);
    expect([stats(at(s, 's1')), stats(at(s, 's2'))], 'a gain aimed at one starts nothing').toEqual([[1, 10], [1, 10]]);
  });
  it('a Gilded link doubles its own share only; the next one takes the original', () => {
    const s = gainOn([plain('a', 0), card(S, 's1', { golden: true, attack: 2, health: 20 }), card(S, 's2')], 'a', 1, 1);
    expect(stats(at(s, 's1'))).toEqual([4, 22]);
    expect(stats(at(s, 's2'))).toEqual([2, 11]);
  });
  it('in hand it gains nothing (no neighbours)', () => {
    const s = cast(run([plain('a', 0)], [card(S, 'h')]), 'growth');
    expect(stats(at(s, 'h'))).toEqual([1, 10]);
  });
  it('a Gild still doubles its base', () => {
    const s = run([card(S, 's')]);
    const prev = stampVaultkeeper(s);
    try { gildMinion(at(s, 's'), s); } finally { restoreVaultkeeper(prev); }
    expect(at(s, 's').golden).toBe(true);
    expect(stats(at(s, 's'))).toEqual([2, 20]);
  });
  it('the fight carry-back: its own kept gain is gated, a neighbour kept gain is mirrored for good', () => {
    const s = run([plain('a', 0), card(S, 's')]);
    const prev = stampVaultkeeper(s);
    try {
      addBuff(at(s, 's'), 'Engraved', 5, 5);
      expect(stats(at(s, 's'))).toEqual([1, 10]);
      addBuff(at(s, 'a'), 'Flowing Monk', 2, 3);
      expect(stats(at(s, 's'))).toEqual([3, 13]);
      expect(totalFrom(at(s, 's'), 'Subject 1')).toEqual([2, 3]);
    } finally { restoreVaultkeeper(prev); }
  });
  it('ENGRAVED: while the fight settles, its own kept rows come home, and a neighbour carry-back does not pay it twice', () => {
    const settling = (rows: { sourceUid: string; attack: number; health: number; engraved: boolean; label?: string }[]): Partial<RunState> =>
      ({ phase: 'combat', combatSettled: false, lastCombat: { playerPermaBuffs: rows } } as unknown as Partial<RunState>);
    const s = run([plain('a', 0), card(S, 'e'), card(S, 'n')], [], settling([{ sourceUid: 'e', attack: 4, health: 4, engraved: true, label: 'Subject 1' }]));
    const prev = stampVaultkeeper(s);
    try {
      addBuff(at(s, 'e'), 'Subject 1', 4, 4); // the Engraved one's own carry-back
      expect(stats(at(s, 'e'))).toEqual([5, 14]);
      addBuff(at(s, 'n'), 'Flowing Monk', 9, 9); // a non-Engraved one's own carry-back stays gated
      expect(stats(at(s, 'n'))).toEqual([1, 10]);
      addBuff(at(s, 'a'), 'Flowing Monk', 2, 2); // a neighbour's kept gain: e kept it in the fight, n still takes it
      expect(stats(at(s, 'e')), 'not paid again').toEqual([5, 14]);
      expect(stats(at(s, 'n')), 'passed on through e').toEqual([3, 12]);
    } finally { restoreVaultkeeper(prev); }
  });
});

describe('Subject 1 (combat): only gains stats when adjacent minions do', () => {
  it('Speed Demon gives everyone 50%: Subject 1 gets nothing directly, and its other neighbour\'s share', () => {
    const out = fight([bm('runmaw', { health: 900 }), bm('s6_n_subject1', { health: 900 }), bm('stray', { health: 900 })], [bm('sandbag', { attack: 0, health: 900 })]);
    const [rm, subj, stray] = out.initial.player.map((m) => m.uid);
    expect(buffsBy(out.events, rm!).filter((e) => e.target === subj).length, 'no direct gain').toBe(0);
    const strayGain = buffsBy(out.events, rm!).find((e) => e.target === stray)!;
    const mirror = buffsOn(out.events, subj!);
    expect(mirror).toHaveLength(1);
    expect([mirror[0]!.attack, mirror[0]!.health, mirror[0]!.source]).toEqual([strayGain.attack, strayGain.health, subj]);
  });
  it('Target Dummy gains +1 Attack when hit: Subject 1 beside it gains +1 Attack each time (Gilded +2)', () => {
    for (const golden of [false, true]) {
      const out = fight([bm('sandbag', { attack: 0, health: 900 }), bm('s6_n_subject1', { attack: 0, health: 900, golden })], [bm('sandbag', { attack: 2, health: 900 })], 7);
      const [dummy, subj] = out.initial.player.map((m) => m.uid);
      const dummyGains = buffsOn(out.events, dummy!).length;
      const mirror = buffsOn(out.events, subj!);
      expect(dummyGains).toBeGreaterThan(0);
      expect(mirror.length).toBe(dummyGains);
      expect(mirror.every((e) => e.attack === (golden ? 2 : 1) && e.health === 0)).toBe(true);
    }
  });
  it('an enemy Subject 1 works the same (symmetry)', () => {
    const out = fight([bm('sandbag', { attack: 0, health: 900 })], [bm('runmaw', { health: 900 }), bm('s6_n_subject1', { health: 900 }), bm('stray', { health: 900 })]);
    const [rm, subj] = out.initial.enemy.map((m) => m.uid);
    expect(buffsBy(out.events, rm!).filter((e) => e.target === subj).length).toBe(0);
    expect(buffsOn(out.events, subj!)).toHaveLength(1);
  });
  it('two and three Subject 1s: each Target Dummy gain reaches every one of them exactly once, and the fight ends', () => {
    for (const n of [2, 3]) {
      const subs = Array.from({ length: n }, () => bm('s6_n_subject1', { attack: 0, health: 900 }));
      const out = fight([bm('sandbag', { attack: 0, health: 900 }), ...subs], [bm('sandbag', { attack: 2, health: 900 })], 7);
      const [dummy, ...ids] = out.initial.player.map((m) => m.uid);
      const gains = buffsOn(out.events, dummy!).length;
      expect(gains).toBeGreaterThan(0);
      for (const id of ids) {
        const got = buffsOn(out.events, id!);
        expect(got.length, `${n} Subjects: ${id}`).toBe(gains);
        expect(got.every((e) => e.attack === 1 && e.health === 0)).toBe(true);
      }
    }
  });
  it('the Speed Demon share passes from the first Subject 1 to the second (once)', () => {
    const out = fight([bm('runmaw', { health: 900 }), bm('stray', { health: 900 }), bm('s6_n_subject1', { health: 900 }), bm('s6_n_subject1', { health: 900 })], [bm('sandbag', { attack: 0, health: 900 })]);
    const [, , s1, s2] = out.initial.player.map((m) => m.uid);
    expect(buffsOn(out.events, s1!)).toHaveLength(1);
    expect(buffsOn(out.events, s2!)).toHaveLength(1);
  });
  it('ENGRAVED: it keeps its copied combat stats (they carry home); not Engraved, nothing carries', () => {
    const board = (kw: string[]) => [bm('runmaw', { sourceUid: 'r', health: 900 }), bm('s6_n_subject1', { sourceUid: 's', health: 900, keywords: ['CH', ...kw] as BoardMinion['keywords'] }), bm('stray', { sourceUid: 'x', health: 900 })];
    const kept = (kw: string[]) => (fight(board(kw), [bm('sandbag', { attack: 0, health: 900 })]).playerPermaBuffs ?? []).filter((p) => p.sourceUid === 's');
    const eng = kept(['EG']);
    expect(eng.reduce((t, p) => [t[0]! + p.attack, t[1]! + p.health], [0, 0]), "the stray's 50% share of Speed Demon (10/900)").toEqual([5, 450]);
    expect(eng.every((p) => p.engraved)).toBe(true);
    expect(kept([]), 'not Engraved: nothing').toEqual([]);
  });
});
