import { describe, it, expect } from 'vitest';
import { CARD_INDEX, poolFor } from '@game/content';
import { combatSide, makeRng, simulate, type BoardMinion } from '@game/core';
import { createRun, reduce, type Action, type BoardCard, type RunState } from './index';

/**
 * FORSAKEN MAGE says "a spell", not "a Shop spell" (owner 2026-09-09): a Ruby, a Tower Shield and a Clue all
 * count — each cast grows the Undead Aura by +4 Attack, exactly like a Shop spell does.
 */
const body = (uid: string, cardId: string): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false };
};
const run = (over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(1), setId: 'set3', phase: 'recruit', embers: 20, tier: 6, tribes: ['undead', 'dwarf', 'kobold'],
    pool: Object.fromEntries(poolFor('set3').buyable.map((c) => [c.id, 5])), ...over } as RunState);
const aura = (s: RunState): number => s.undeadBuyAtk ?? 0;

describe('Forsaken Mage counts every spell', () => {
  it('a Ruby played on a minion grows the Undead Aura by +4', () => {
    let s = run({ board: [body('m', 'forsakenweaver'), body('t', 'venom')], hand: [{ ...body('rb', 'ruby'), attack: 1, health: 1 }] });
    const before = aura(s);
    s = reduce(s, { type: 'play', uid: 'rb', targetUid: 't' } as Action);
    expect(aura(s)).toBe(before + 4);
  });

  it('a Tower Shield and a Clue count too', () => {
    let s = run({ board: [body('m', 'forsakenweaver'), body('t', 'venom')], hand: [body('ts', 'tower_shield'), body('c', 'clue')] });
    const before = aura(s);
    s = reduce(s, { type: 'play', uid: 'ts', targetUid: 't' } as Action);
    expect(aura(s)).toBe(before + 4);
    s = reduce(s, { type: 'play', uid: 'c', targetUid: 't' } as Action);
    expect(aura(s)).toBe(before + 8);
  });

  it('other spellCast watchers do NOT hear a Ruby unless they opt in', () => {
    const optedIn = Object.values(CARD_INDEX).filter((c) => c.effects.some((e) => e.on === 'spellCast' && e.params?.includeRubies === true)).map((c) => c.id);
    expect(optedIn).toEqual(['forsakenweaver', 'b2_petah', 'd3_matriarch', 'ce3_zenith', 'ce3_seer', 'fable_gembaron']); // the Gem Baron (Fable): "whenever you cast a spell" is any spell, and never his own Ruby. // + Petah (2026-11-23, the Matriarch definition); Gravestar Seer (archived 2026-10-15, so it sorts last) + Zenith: "a spell" is any spell (owner 2026-09-10; the Zenith reads the same ruling, 2026-09-12); Matriarch (Set 3, 2026-10-15: "every spell incl. Rubies")
  });
});

/** R-RUBY-CAST-COMBAT-01 (Suulomade, 2026-12-23): a Ruby cast in a FIGHT is a spell cast for every watcher that counts Rubies. */
describe('a Ruby cast in a fight is a spell cast', () => {
  const bm = (cardId: string, over: Partial<BoardMinion> = {}): BoardMinion => {
    const d = CARD_INDEX[cardId]!;
    return { cardId, attack: d.attack, health: 200, keywords: [...d.keywords], ...over } as unknown as BoardMinion;
  };
  /** One Boulderdash attack (3 Rubies, 6 Gilded) beside a watcher. */
  const attack = (watcher: string, over: Partial<BoardMinion> = {}, golden = false) => {
    const foe = { cardId: 'sandbag', attack: 0, health: 9000, keywords: ['T'] } as unknown as BoardMinion;
    return simulate([bm('k_boulderdash', { golden }), bm(watcher, over)], [foe], makeRng(3), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 6 }), { playerAttacksFirst: true });
  };
  /** Boulderdash's attacks while the watcher beside it still lives (a dead one hears nothing). */
  const rallies = (r: ReturnType<typeof attack>) => {
    const [dash, watcher] = r.initial.player.map((p) => p.uid);
    const died = r.events.findIndex((e) => e.type === 'death' && e.target === watcher);
    return r.events.slice(0, died < 0 ? undefined : died).filter((e) => e.type === 'attack' && e.attacker === dash).length;
  };

  it('Boulderdash grows the Undead Aura by +4 for each Ruby with Forsaken Mage, and it is kept after the fight', () => {
    const r = attack('forsakenweaver');
    const n = rallies(r);
    expect(n).toBeGreaterThan(0);
    expect(r.playerUndeadBuyAtkGain).toBe(n * 3 * 4);
    expect(attack('forsakenweaver', { golden: true }).playerUndeadBuyAtkGain).toBe(n * 3 * 8);
  });

  it('a fight pays it once per Ruby, and a watcher of Shop spells alone still hears none', () => {
    const g = attack('forsakenweaver', {}, true);
    expect(g.playerUndeadBuyAtkGain).toBe(rallies(g) * 6 * 4);
    expect(attack('sandbag').playerUndeadBuyAtkGain ?? 0).toBe(0);
  });
});
