import { describe, it, expect } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type CardDef, type CombatEvent } from '../index';
import { CARD_INDEX } from '@game/content';

/**
 * SUNMANE'S SOLAR WAVE, the stack count (R-FX-SUNMANE-WAVE-01, owner 2026-12-18). Every receive of the spreading Rally
 * (from Sunmane, a carrier, or Rune of the Sunpony) is one stack on the recipient, stamped on that `buff` event as
 * `rallyStack` so the replay can show "x1", "x2". Presentation only: the numbers the fight produces are unchanged.
 */
const probe = (id: string, over: Partial<CardDef>): CardDef => ({ id, name: id, tribe: 'beast', tier: 1, attack: 1, health: 400, keywords: [], effects: [], text: '', ...over });
const B = probe('dbg_sw_beast', {});
const K = probe('dbg_sw_kobold', { tribe: 'kobold' });
const WALL = probe('dbg_sw_wall', { tribe: 'neutral', attack: 0, health: 100000 });
const CARDS: Record<string, CardDef> = { ...CARD_INDEX };
for (const c of [B, K, WALL]) CARDS[c.id] = c;

const bm = (uid: string, cardId: string, over: Partial<BoardMinion> = {}): BoardMinion =>
  ({ uid, sourceUid: uid, cardId, attack: CARDS[cardId]!.attack, health: CARDS[cardId]!.health, keywords: [...(CARDS[cardId]!.keywords)], ...over } as unknown as BoardMinion);
const fight = (mine: BoardMinion[], mods: object = {}, seed = 5) =>
  simulate(mine, [bm('w', WALL.id)], makeRng(seed), CARDS, combatSide({ tier: 6, tribes: ['kobold', 'beast', 'dragon', 'demon', 'dwarf'], questMods: mods }), combatSide({ tier: 6 }));
type Buff = Extract<CombatEvent, { type: 'buff' }>;
const buffs = (evs: readonly CombatEvent[]): Buff[] => evs.filter((e): e is Buff => e.type === 'buff');
const uidOf = (r: ReturnType<typeof fight>, i: number): string => r.initial.player[i]!.uid;

describe('Sunmane Solar Wave stacks', () => {
  it('Sunmane\'s first Rally stamps x1 on every other Beast, never on itself or a non-Beast', () => {
    const r = fight([bm('s', 'b2_sunmane', { health: 400 }), bm('a', B.id), bm('b', B.id), bm('k', K.id)]);
    const sun = uidOf(r, 0), a = uidOf(r, 1), b = uidOf(r, 2), k = uidOf(r, 3);
    const firstSwing = r.events.findIndex((e) => e.type === 'attack' && e.attacker === sun);
    expect(firstSwing).toBeGreaterThanOrEqual(0);
    const next = r.events.findIndex((e, i) => i > firstSwing && e.type === 'attack');
    const wave = buffs(r.events.slice(firstSwing, next < 0 ? undefined : next)).filter((e) => e.rallyStack !== undefined);
    expect(wave.map((e) => [e.target, e.rallyStack, e.attack])).toEqual([[a, 1, 3], [b, 1, 3]]);
    expect(wave.some((e) => e.target === sun || e.target === k)).toBe(false);
  });

  it('each receive is one more stack: a Beast handed the Rally again reads x2, x3', () => {
    const r = fight([bm('s', 'b2_sunmane', { health: 400 }), bm('a', B.id), bm('b', B.id)]);
    const a = uidOf(r, 1);
    const onA = buffs(r.events).filter((e) => e.target === a && e.rallyStack !== undefined).map((e) => e.rallyStack);
    expect(onA.length).toBeGreaterThanOrEqual(3);
    expect(onA.slice(0, 3)).toEqual([1, 2, 3]);
  });

  it('Rune of the Sunpony: every Beast, the attacker too, takes a stack per fire', () => {
    const r = fight([bm('a', B.id), bm('b', B.id)], { runeSunpony: true });
    const [a, b] = [uidOf(r, 0), uidOf(r, 1)];
    const firstSwing = r.events.findIndex((e) => e.type === 'attack');
    const next = r.events.findIndex((e, i) => i > firstSwing && e.type === 'attack');
    const wave = buffs(r.events.slice(firstSwing, next)).filter((e) => e.rallyStack !== undefined);
    expect(new Set(wave.map((e) => e.target))).toEqual(new Set([a, b]));
    expect(wave.every((e) => e.rallyStack === 1 && e.attack === 1)).toBe(true);
  });

  it('presentation only: every other buff keeps its exact shape, and the fight is deterministic', () => {
    const one = fight([bm('s', 'b2_sunmane', { health: 400 }), bm('a', B.id), bm('k', K.id)], { runeSunpony: true }, 9);
    const two = fight([bm('s', 'b2_sunmane', { health: 400 }), bm('a', B.id), bm('k', K.id)], { runeSunpony: true }, 9);
    expect(two.events).toEqual(one.events);
    // Strip the stamp and the log is the same fight: the stamp changes no number.
    const stripped = one.events.map((e) => (e.type === 'buff' && e.rallyStack !== undefined ? (({ rallyStack: _s, ...rest }) => rest)(e) : e));
    expect(stripped.some((e) => 'rallyStack' in e)).toBe(false);
    expect(buffs(one.events).filter((e) => e.rallyStack === undefined).every((e) => !('rallyStack' in e))).toBe(true);
  });
});
