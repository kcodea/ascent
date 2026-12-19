import { describe, it, expect } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type CardDef, type CombatEvent } from '../index';
import { CARD_INDEX } from '@game/content';

/**
 * SUNMANE'S SOLAR WAVE, the mark (R-FX-SUNMANE-WAVE-01, owner 2026-12-18). Every buff the spreading Rally gives (from
 * Sunmane, a carrier, or Rune of the Sunpony) carries `rallySpread: true` on its `buff` event, so the replay can draw it
 * as the Solar Wave. Presentation only: the numbers the fight produces are unchanged, and no state is kept for it.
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

describe('Sunmane Solar Wave mark', () => {
  it('Sunmane\'s Rally marks its buff on every other Beast, never on itself or a non-Beast', () => {
    const r = fight([bm('s', 'b2_sunmane', { health: 400 }), bm('a', B.id), bm('b', B.id), bm('k', K.id)]);
    const sun = uidOf(r, 0), a = uidOf(r, 1), b = uidOf(r, 2), k = uidOf(r, 3);
    const firstSwing = r.events.findIndex((e) => e.type === 'attack' && e.attacker === sun);
    expect(firstSwing).toBeGreaterThanOrEqual(0);
    const next = r.events.findIndex((e, i) => i > firstSwing && e.type === 'attack');
    const wave = buffs(r.events.slice(firstSwing, next < 0 ? undefined : next)).filter((e) => e.rallySpread);
    expect(wave.map((e) => [e.target, e.attack])).toEqual([[a, 3], [b, 3]]);
    expect(wave.some((e) => e.target === sun || e.target === k)).toBe(false);
  });

  it('Rune of the Sunpony: every Beast, the attacker too, gets a marked buff per fire', () => {
    const r = fight([bm('a', B.id), bm('b', B.id)], { runeSunpony: true });
    const [a, b] = [uidOf(r, 0), uidOf(r, 1)];
    const firstSwing = r.events.findIndex((e) => e.type === 'attack');
    const next = r.events.findIndex((e, i) => i > firstSwing && e.type === 'attack');
    const wave = buffs(r.events.slice(firstSwing, next)).filter((e) => e.rallySpread);
    expect(new Set(wave.map((e) => e.target))).toEqual(new Set([a, b]));
    expect(wave.every((e) => e.attack === 1)).toBe(true);
  });

  it('presentation only: every other buff keeps its exact shape, and the fight is deterministic', () => {
    const one = fight([bm('s', 'b2_sunmane', { health: 400 }), bm('a', B.id), bm('k', K.id)], { runeSunpony: true }, 9);
    const two = fight([bm('s', 'b2_sunmane', { health: 400 }), bm('a', B.id), bm('k', K.id)], { runeSunpony: true }, 9);
    expect(two.events).toEqual(one.events);
    expect(buffs(one.events).some((e) => e.rallySpread)).toBe(true);
    expect(buffs(one.events).filter((e) => !e.rallySpread).every((e) => !('rallySpread' in e))).toBe(true);
  });
});
