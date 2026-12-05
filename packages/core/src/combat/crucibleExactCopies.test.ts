/**
 * Rune of the Crucible summons EXACT copies (owner 2026-12-03, R-RUNE-CRUCIBLE-EXACT-01). Lemon's report: "gem carver
 * with this didnt summon the thing with its rubies as stats when it came back". The bank used to keep only Attack,
 * Health, keywords and gilding, so the returned Gem Carver had lost its Ruby ledger and its Echo made a bare 1/1
 * Golem; a copied Echo, a tally or any other per-instance field vanished the same way. Owner: "It should summon exact
 * copies of the minions destroyed." The bank now takes The Reclaimer's `exactCopyBody` capture.
 */
import { describe, it, expect } from 'vitest';
import { combatSide, simulate, makeRng, type BoardMinion, type CombatEvent } from '../index';
import { CARD_INDEX } from '@game/content';

const ALL_TRIBES = ['beast', 'dragon', 'undead', 'mech', 'demon', 'kobold'];
const omen: BoardMinion[] = [{ cardId: 'omen', attack: 40, health: 4000 }];
const sim = (p: BoardMinion[]) =>
  simulate(p, omen, makeRng(2), CARD_INDEX,
    combatSide({ tier: 6, tribes: ALL_TRIBES, questMods: { runeCrucible: 3 } }), combatSide({ tier: 1 }));

type Summon = Extract<CombatEvent, { type: 'summon' }>;
const summons = (events: CombatEvent[], cardId?: string): Summon[] =>
  events.filter((ev): ev is Summon => ev.type === 'summon' && ev.side === 'player' && (!cardId || ev.minion.cardId === cardId));
/** The copies the Crucible brought back: the player summons right after its wipe-return trigger. */
const crucibleCopies = (events: CombatEvent[]): Summon[] => {
  const triggers = events.flatMap((ev, i) => (ev.type === 'questTrigger' && ev.flag === 'runeCrucible' && ev.side === 'player' ? [i] : []));
  expect(triggers.length, 'the sacrifice and the return both pulse the rune').toBe(2);
  return summons(events.slice(triggers[1]!)).filter((s) => s.minion.cardId !== 'gemheart-shard' && s.minion.cardId !== 'impscrap').slice(0, 3);
};

describe('Rune of the Crucible: summon exact copies of the destroyed minions', () => {
  it('a Gem Carver with Rubies, a buffed minion and a gilded minion come back exactly as they were destroyed', () => {
    const carver: BoardMinion = {
      cardId: 'k_gemheart', attack: 5 + 6, health: 3 + 4, keywords: [],
      buffs: [{ source: 'Ruby', attack: 6, health: 4, count: 2 }],
    };
    const buffed: BoardMinion = { cardId: 'drummer', attack: 13, health: 17, keywords: ['T'], buffs: [{ source: 'Growth', attack: 10, health: 12, count: 1 }] };
    const gilded: BoardMinion = { cardId: 'drummer', attack: 6, health: 10, keywords: [], golden: true };
    const last: BoardMinion = { cardId: 'drummer', attack: 1, health: 1, keywords: [] };
    const r = sim([carver, buffed, gilded, last]);
    const copies = crucibleCopies(r.events);
    expect(copies.map((c) => c.minion.cardId)).toEqual(['k_gemheart', 'drummer', 'drummer']); // destroyed order kept
    const [c0, c1, c2] = copies.map((c) => c.minion);
    expect([c0!.attack, c0!.health]).toEqual([11, 7]);
    expect([c1!.attack, c1!.health, c1!.keywords]).toEqual([13, 17, ['T']]);
    expect([c2!.attack, c2!.health, c2!.golden]).toEqual([6, 10, true]);
    // THE BUG: the Carver copy's Echo summons a Golem carrying its Rubies (1/1 + 6/4), like the original's did.
    const golems = summons(r.events, 'gemheart-shard').map((s) => [s.minion.attack, s.minion.health]);
    expect(golems, 'one Golem from the sacrifice, one from the copy dying').toEqual([[7, 5], [7, 5]]);
  });

  it('a minion carrying a copied Echo keeps it: the copy fires that Echo again when it dies', () => {
    const echoer: BoardMinion = {
      cardId: 'drummer', attack: 3, health: 5, keywords: [],
      copiedEcho: [{ on: 'onDeath', do: 'deathrattleSummon', params: { tokenId: 'impscrap', count: 1 } }],
    };
    const filler: BoardMinion = { cardId: 'drummer', attack: 3, health: 5, keywords: [] };
    const r = sim([echoer, filler, filler, filler]);
    expect(crucibleCopies(r.events).map((c) => c.minion.cardId)).toEqual(['drummer', 'drummer', 'drummer']);
    // Once when the original is destroyed at Start of Combat, once when its exact copy dies.
    expect(summons(r.events, 'impscrap')).toHaveLength(2);
  });

  it('is deterministic: the same seed replays the same log', () => {
    const board: BoardMinion[] = [
      { cardId: 'k_gemheart', attack: 9, health: 6, keywords: [], buffs: [{ source: 'Ruby', attack: 4, health: 3, count: 1 }] },
      { cardId: 'drummer', attack: 4, health: 4, keywords: [], golden: true },
      { cardId: 'drummer', attack: 2, health: 2, keywords: [] },
      { cardId: 'drummer', attack: 2, health: 2, keywords: [] },
    ];
    expect(JSON.stringify(sim(board).events)).toBe(JSON.stringify(sim(board).events));
  });
});
