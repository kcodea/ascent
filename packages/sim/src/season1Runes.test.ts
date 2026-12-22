import { describe, expect, it } from 'vitest';
import { CARD_INDEX, EPIC_RUNES, RUNES, RUNE_INDEX, poolFor, runeOfferedIn } from '@game/content';
import type { Tribe } from '@game/core';
import { createRun, type RunState } from './state';
import { reduce, runeFitTags, runeforgePool } from './reducer';

/**
 * SEASON 1 (set 6, dev only): the Undead runes (owner 2026-12-21: "Turn on the undead runes for season 1 that aren't
 * spirit related"). R-S6-UNDEAD-RUNES-01.
 */
const SPIRIT = ['rune_menagerie_set3', 'rune_pallbearer', 'rune_haunted_hand'];
const undead = [...RUNES, ...EPIC_RUNES].filter((r) => r.tribes?.includes('undead') && r.sets?.includes('set3') && r.id !== 'rune_pillaging'); // Pillaging was already on
const SIX: Tribe[] = ['beast', 'demon', 'dragon', 'dwarf', 'kobold', 'undead'];
const win = { events: [], result: 'win' as const, playerDamage: 0, playerDeathrattles: 0, enemyDeaths: 0, initial: { player: [], enemy: [] } };

const forge = (seed: number, epic: boolean, tribes: Tribe[]): RunState => {
  const board = [0, 1, 2].map((i) => ({ uid: `b${i}`, cardId: 'knit', tribe: 'undead' as const, attack: 1, health: 1, keywords: [], golden: false }));
  const s: RunState = { ...createRun(seed, 'warden'), setId: 'set6', tribes, rift: 'runic', wave: epic ? 8 : 5, phase: 'combat', hand: [], board, lastCombat: win };
  return reduce(s, { type: 'resolveCombat' });
};

describe('Season 1 Undead runes', { timeout: 60_000 }, () => {
  it('offers every Underbelly Undead rune except the Spirit ones', () => {
    expect(undead.length).toBe(32);
    for (const r of undead) expect(runeOfferedIn(r, 'set6'), r.id).toBe(!SPIRIT.includes(r.id));
  });

  it('leaves the live set alone', () => {
    for (const r of undead) expect(runeOfferedIn(r, 'set5'), r.id).toBe(false);
  });

  it('is never offered when Undead sits out', () => {
    const s = { ...createRun(1, 'warden'), setId: 'set6' as const, tribes: SIX.filter((t) => t !== 'undead') };
    const ids = [...runeforgePool(s), ...runeforgePool({ ...s, runeforgeEpic: true })];
    const own = undead.filter((r) => r.tribes!.every((t) => t === 'undead')).map((r) => r.id);
    expect(ids.filter((id) => own.includes(id))).toEqual([]);
  });

  it('an Undead board sees a spread of Undead runes at both forges, not one rune every time', () => {
    for (const epic of [false, true]) {
      const seen = new Map<string, number>();
      let n = 0;
      for (let seed = 1; seed <= 120; seed++) {
        const s = forge(seed, epic, SIX.slice(1));
        if (!s.runeforgeOffer) continue;
        n++;
        const own = s.runeforgeOffer.filter((id) => runeFitTags(RUNE_INDEX[id]!).includes('undead'));
        expect(own.length, `seed ${seed}`).toBeGreaterThan(0);
        for (const id of own) seen.set(id, (seen.get(id) ?? 0) + 1);
      }
      expect(n).toBeGreaterThan(100);
      expect(seen.size, epic ? 'epic' : 'basic').toBeGreaterThan(10);
      expect(Math.max(...seen.values()) / n).toBeLessThan(0.3);
    }
  });

  it('every card these runes name exists in the season (or is a token)', () => {
    const ids = new Set(poolFor('set6').all.map((c) => c.id));
    for (const r of undead.filter((x) => !SPIRIT.includes(x.id))) {
      const named = [...JSON.stringify([r.reward, r.previewCards ?? []]).matchAll(/"([a-z0-9_]+)"/g)].map((m) => m[1]!).filter((id) => CARD_INDEX[id]);
      for (const id of named) expect(ids.has(id) || ids.has(`s6_${id}`) || !!CARD_INDEX[id]!.token, `${r.id} -> ${id}`).toBe(true);
    }
  });
});
