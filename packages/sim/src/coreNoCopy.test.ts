/**
 * R-CORE-NOCOPY-01 (Casey 2027-01-02): "Shardweaver's core shouldn't be copyable from spells or hero powers. The minion should not be able to be
 * duplicated". Every case runs twice, with the Core and with a plain minion in its place, so a case that copies nothing at all cannot pass.
 */
import { describe, expect, it } from 'vitest';
import { canCopy, MEGAMIMIC_ID, makeRng, megamimicBoard, spellRefusesTarget, type BoardMinion, type CombatEvent, type CoreState } from '@game/core';
import { CARD_INDEX, CORE_AWAKENINGS } from '@game/content';
import { ANCIENT_IDS, createRun, enableAncients, reduce, type AncientId, type BoardCard, type BoardSnapshot, type RunState } from './index';
import { applyEndOfTurn, grantMinionToHandOrBoard, makeContext, conjureToHand } from './recruit';

const CORE = 'nexuscore', PLAIN = 'sandbag';
const card = (uid: string, cardId: string, extra: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...extra };
};
/** The subject: the Core (or its plain stand-in), the biggest body on the board. */
const subject = (id: string, extra: Partial<BoardCard> = {}, awake: string[] = []): BoardCard =>
  card('x', id, { attack: 20, health: 60, ...(id === CORE ? { core: { pulse: 1, shards: {}, given: {}, bought: 0, awake } as CoreState } : {}), ...extra });
const base = (hero: string, board: BoardCard[], over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(7, hero), phase: 'recruit', embers: 60, hand: [], shop: [], spell: null, board, ...(board.some((c) => c.cardId === CORE) ? { nexus: { wave: 1, offered: 1 } } : {}), ...over } as RunState);
const withAncient = (s0: RunState, id: AncientId): RunState => {
  let s = enableAncients(s0);
  s = { ...s, ancients: { ...s.ancients!, points: s.ancients!.cost, offer: [id, ...ANCIENT_IDS.filter((a) => a !== id).slice(0, 2)] } };
  return reduce(s, { type: 'pickAncient', id });
};
const count = (s: RunState, id: string): number => [...s.board, ...s.hand, ...s.shop].filter((c) => c.cardId === id).length;
const foe = (wave: number, minions: BoardSnapshot['minions']): BoardSnapshot => ({ v: 1, wave, heroId: 'indy', resolve: 30, tier: 7, triples: 0, tribes: [], threat: 'glass', power: 400, minions, seed: 1, origin: 'self' });
const fight = (s: RunState, minions: BoardSnapshot['minions'] = [{ cardId: PLAIN, attack: 0, health: 400, keywords: [] }]): RunState =>
  reduce({ ...s, servedBoards: { [s.wave]: foe(s.wave, minions) } }, { type: 'faceOmen' });
const events = (s: RunState): CombatEvent[] => s.lastCombat!.events as CombatEvent[];
const summoned = (s: RunState, id: string): number => events(s).filter((e) => e.type === 'summon' && e.side === 'player' && e.minion.cardId === id).length;
const handed = (s: RunState, id: string): number => events(s).filter((e) => e.type === 'toHand' && e.side === 'player' && e.cardId === id).length;

describe('the Shop: spells and hero powers', () => {
  it.each(['sp_mirrorimage', 'copycat'])('%s refuses the Core and stays in hand', (spell) => {
    const go = (id: string): RunState => reduce(base('indy', [subject(id)], { hand: [card('m', spell)] }), { type: 'play', uid: 'm', targetUid: 'x' });
    expect(count(go(PLAIN), PLAIN)).toBe(2);
    const s = go(CORE);
    expect(count(s, CORE)).toBe(1);
    expect(s.hand.map((c) => c.uid)).toEqual(['m']);
    expect(spellRefusesTarget(CARD_INDEX[spell]!, subject(CORE))).toBe(true);
  });
  it.each(['', ...CORE_AWAKENINGS.map((a) => a.id)])('Copy Machine does nothing on the Core and is not spent (awakened: "%s")', (awake) => {
    const go = (id: string): RunState => reduce(base('xerox', [subject(id, {}, awake ? [awake] : [])]), { type: 'heroPower', uid: 'x' });
    expect(go(PLAIN).board).toHaveLength(2);
    const s = go(CORE);
    expect(s.board).toHaveLength(1);
    expect(s.heroPowerSpent).toBeFalsy();
  });
  it('Memory leaves an opponent\'s Core out of the Shop', () => {
    const fought = reduce(fight(base('membrance', [card('a', PLAIN, { health: 400 })]), [{ cardId: CORE, attack: 0, health: 9, keywords: [] }, { cardId: PLAIN, attack: 0, health: 9, keywords: [] }]), { type: 'resolveCombat' });
    const s = reduce({ ...fought, phase: 'recruit', embers: 20, heroReady: true } as RunState, { type: 'heroPower' });
    expect(count({ ...s, board: [], hand: [] }, PLAIN)).toBe(1);
    expect(count(s, CORE)).toBe(0);
  });
  it('a random or highest pick passes over the Core: Xerox\'s Ancient of Time', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const s = withAncient(base('xerox', [subject(CORE), card('b', PLAIN)], { seed, rngCursor: seed * 977 }), 'time');
      const next = reduce(fight(s), { type: 'resolveCombat' });
      expect([count({ ...next, shop: [] }, CORE), count({ ...next, shop: [] }, PLAIN)]).toEqual([1, 2]);
    }
  });
  it('no path in the Shop places a second one', () => {
    const s = base('nexus', [subject(CORE)]);
    conjureToHand(s, [CARD_INDEX[CORE]!], 1);
    grantMinionToHandOrBoard(s, CARD_INDEX[CORE]!, false);
    makeContext(s).summon(CARD_INDEX[CORE]!, 'x');
    expect(count(s, CORE)).toBe(1);
  });
  it('the minion to the left (Bellringer Voss) is not copied when it is the Core', () => {
    const voss = Object.values(CARD_INDEX).find((c) => c?.effects.some((e) => e.do === 'endOfTurnCopyNeighbour'))!.id;
    const go = (id: string): RunState => { const s = base('indy', [subject(id), card('v', voss, { eotTick: 1 })]); applyEndOfTurn(s); return s; };
    expect(count(go(PLAIN), PLAIN)).toBe(2);
    expect(count(go(CORE), CORE)).toBe(1);
  });
});

describe('the fight', () => {
  it('Mirror March does not copy a left-most Core', () => {
    const go = (id: string): number => summoned(fight(base('indy', [subject(id)], { questFlags: { runeMirrorMarch: true } as never })), id);
    expect(go(PLAIN)).toBe(1);
    expect(go(CORE)).toBe(0);
  });
  it('Xerox\'s Ancient of War copies the next highest minion instead', () => {
    const s = fight(withAncient(base('xerox', [subject(CORE), card('b', PLAIN, { health: 30 })]), 'war'));
    expect([summoned(s, CORE), summoned(s, PLAIN)]).toEqual([0, 1]);
  });
  it('Reclaim brings the one Core back once, also with the Ancient of Time', () => {
    const go = (id: string): number => summoned(fight(withAncient(base('soren', [subject(id, { resummon: true })]), 'time')), id);
    expect(go(PLAIN)).toBe(2);
    expect(go(CORE)).toBe(1);
  });
  it('a Core with Rise still comes back', () => {
    const s = fight(base('nexus', [subject(CORE, { health: 1, keywords: ['R', 'T'] })]), [{ cardId: PLAIN, attack: 5, health: 400, keywords: [] }]);
    expect(events(s).some((e) => e.type === 'reborn')).toBe(true);
  });
  it('killing an opponent\'s Core never hands you one: Flash, and Rune of the Trophy', () => {
    const foes = (id: string): BoardSnapshot['minions'] => [{ cardId: id, attack: 0, health: 1, keywords: ['T'] }, { cardId: 'hm_test_squire', attack: 0, health: 1, keywords: [] }];
    const flash = (id: string): RunState => fight(base('flash', [card('a', PLAIN, { attack: 50, health: 400 })], { flashPick: 'first' } as never), foes(id));
    const trophy = (id: string): RunState => fight(base('indy', [card('a', PLAIN, { attack: 50, health: 400 })], { questFlags: { runeTrophy: true } as never }), foes(id));
    for (const go of [flash, trophy]) {
      expect(handed(go(PLAIN), PLAIN)).toBe(1);
      expect([handed(go(CORE), CORE), handed(go(CORE), 'hm_test_squire')]).toEqual([0, 1]); // the next one you kill
    }
  });
  it('Wick and Megamimic never become the Core', () => {
    const b = (cardId: string, health = 5): BoardMinion => ({ cardId, attack: 1, health });
    const wick = (id: string): string => fight(base('indy', [subject(id), card('w', 's6_n_wick')])).lastCombat!.initial.player[1]!.cardId;
    expect([wick(PLAIN), wick(CORE)]).toEqual([PLAIN, 's6_n_wick']);
    expect(megamimicBoard([b(MEGAMIMIC_ID)], [b(CORE, 99), b(PLAIN)], makeRng(1), CARD_INDEX)[0]!.cardId).toBe(PLAIN);
  });
  it('canCopy names the Core alone', () => expect(Object.keys(CARD_INDEX).filter((id) => !canCopy(id))).toEqual([CORE]));
});
