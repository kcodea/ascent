/**
 * CINDARA'S ANCIENTS (owner 2026-12-05, R-ANC-CINDARA-01). Hoard = "Avenge (4): summon a 1/1 Whelp that attacks immediately.
 * Improve your Whelps +2/+2." Each pairing, proved on what it DOES (the proc counts live in `ancientProcCases.g6.testkit`).
 */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import type { CombatEvent } from '@game/core';
import { reduce } from './reducer';
import { body, fight, foes, pickedRun } from './ancientProcs.testkit';
import { ancientPowerText } from './ancients';
import { getHero, isArchivedHero, playableHeroes } from './heroes';

const plain = (c: (typeof CARD_INDEX)[string]) => !!c && !c.spell && !c.ruby && !c.token && c.effects.length === 0 && c.keywords.length === 0 && !c.universalTribe;
const NEUTRALS = Object.values(CARD_INDEX).filter((c) => plain(c) && c.tribe === 'neutral' && !c.tribe2 && !c.henchman).map((c) => c.id);
const DRAGON = Object.values(CARD_INDEX).find((c) => plain(c) && c.tribe === 'dragon' && !c.tribe2)!.id;
const N = (i: number): string => NEUTRALS[i % NEUTRALS.length]!;
const ones = (n: number) => Array.from({ length: n }, (_, i) => body(`b${i}`, N(i), { attack: 1, health: 1 }));
const killer = (wave: number) => foes(wave, 50, 500, 1);
/** The fight, then settle: the Hoard level banks at settle (`playerHoardGain`). */
const settle = (s: Parameters<typeof fight>[0], foe?: Parameters<typeof fight>[1]) => { const r = fight(s, foe); return { ...r, s: reduce(r.s, { type: 'resolveCombat' }) }; };
const hoardBuffs = (r: ReturnType<typeof fight>, cardId: string) => {
  const uid = r.s.lastCombat?.initial.player.find((m) => m.cardId === cardId)?.uid;
  return r.events.filter((e) => e.type === 'buff' && (e as { target: string; source: string }).target === uid && (e as { source: string }).source === 'Hoard');
};
const whelpSummons = (events: readonly CombatEvent[]) =>
  events.filter((e): e is Extract<CombatEvent, { type: 'summon' }> => e.type === 'summon' && e.side === 'player' && e.minion.cardId === 'cindarawhelp');

describe('Cindara is back (owner 2026-12-05)', () => {
  it('is playable again, with all six Ancients written', () => {
    expect(isArchivedHero(getHero('cindara'))).toBe(false);
    expect(playableHeroes().map((h) => h.id)).toContain('cindara');
    expect(getHero('cindara').power.kind).toBe('hoard');
  });
});

describe("Cindara's Ancients (R-ANC-CINDARA-01)", () => {
  it('without an Ancient: one Hoard fire summons a 1/1 Whelp and banks +2/+2', () => {
    const s = pickedRun('cindara', 'death', { board: ones(4) });
    const plainRun = { ...s, ancients: undefined };
    const r = settle(plainRun, killer(s.wave));
    expect(whelpSummons(r.events).map((e) => [e.minion.attack, e.minion.health])).toEqual([[1, 1]]);
    expect(r.s.hoardWhelpBuff).toEqual({ attack: 2, health: 2 });
  });

  it('Death: the first Whelp to die returns at the current Hoard size, full Health, and attacks', () => {
    const s = pickedRun('cindara', 'death', { board: ones(4), hoardWhelpBuff: { attack: 4, health: 4 } });
    const r = fight(s, killer(s.wave));
    // The Hoard Whelp lands 5/5, then the level rises to 7/7: the risen one returns at 7/7.
    expect(whelpSummons(r.events).map((e) => [e.minion.attack, e.minion.health])).toEqual([[5, 5], [7, 7]]);
    const risen = whelpSummons(r.events)[1]!.minion.uid;
    expect(r.events.some((e) => e.type === 'attack' && (e as { attacker?: string }).attacker === risen), 'it attacks').toBe(true);
  });

  it('Fortune: every Whelp summoned in combat banks 1 Gold next turn; one played from hand in the Shop does too', () => {
    const s = pickedRun('cindara', 'fortune', { board: ones(4) });
    const r = fight(s, killer(s.wave));
    expect(whelpSummons(r.events)).toHaveLength(1);
    expect(r.s.lastCombat?.playerBonusGold ?? 0).toBe(1);
    const shop = pickedRun('cindara', 'fortune', { board: [], hand: [body('h1', 'cindarawhelp')] });
    const before = shop.bonusEmbersNextTurn ?? 0;
    expect(reduce(shop, { type: 'play', uid: 'h1' }).bonusEmbersNextTurn).toBe(before + 1);
  });

  it('War: Hoard buffs every friendly Dragon for the fight, not only the Whelps', () => {
    const s = pickedRun('cindara', 'war', { board: [...ones(4), body('d', DRAGON, { attack: 1, health: 400 })] });
    const r = fight(s, foes(s.wave, 1, 500, 1));
    expect(hoardBuffs(r, DRAGON).length, 'the Dragon was buffed by Hoard').toBeGreaterThan(0);
    // Without War the same Dragon is never Hoard-buffed.
    const plainRun = { ...s, ancients: undefined };
    const r0 = fight(plainRun, foes(s.wave, 1, 500, 1));
    expect(hoardBuffs(r0, DRAGON)).toHaveLength(0);
  });

  it('Genesis: the first Hoard fire puts a Whelp in hand at the new size; a Whelp on the board keeps Hoard\'s growth', () => {
    const s = pickedRun('cindara', 'genesis', { board: [...ones(4), body('w', 'cindarawhelp', { attack: 1, health: 400 })], hand: [] });
    const r = fight(s, foes(s.wave, 1, 600, 1));
    const settled = reduce(r.s, { type: 'resolveCombat' });
    const inHand = settled.hand.filter((c) => c.cardId === 'cindarawhelp');
    expect(inHand).toHaveLength(1);
    // One fire: the level is 2/2, so the Whelp is the 1/1 base + 2/2.
    expect([inHand[0]!.attack, inHand[0]!.health]).toEqual([3, 3]);
    const boardWhelp = settled.board.find((c) => c.uid === 'w')!;
    expect([boardWhelp.attack, boardWhelp.health], 'the board Whelp kept the +2/+2').toEqual([3, 402]);
  });

  it('Time: Hoard fires at Start of Combat, before anything dies', () => {
    const s = pickedRun('cindara', 'time', { board: [body('a', N(0), { attack: 1, health: 50 })] });
    const r = settle(s);
    const firstDeath = r.events.findIndex((e) => e.type === 'death');
    const firstWhelp = r.events.findIndex((e) => e.type === 'summon' && (e as { minion: { cardId: string } }).minion.cardId === 'cindarawhelp');
    expect(firstWhelp).toBeGreaterThanOrEqual(0);
    expect(firstDeath === -1 || firstWhelp < firstDeath).toBe(true);
    expect(r.s.hoardWhelpBuff).toEqual({ attack: 2, health: 2 });
  });

  it('Bonds: Hoard improves by +4/+4, and every Whelp still matches', () => {
    const s = pickedRun('cindara', 'bonds', { board: ones(8) });
    const r = settle(s, killer(s.wave));
    const sizes = whelpSummons(r.events).map((e) => [e.minion.attack, e.minion.health]);
    expect(sizes[0]).toEqual([1, 1]);
    expect(r.s.hoardWhelpBuff!.attack % 4).toBe(0);
    expect(r.s.hoardWhelpBuff!.attack).toBe(4 * sizes.length);
  });

  it('the power text prints the live Whelp size and the Bonds step', () => {
    const s = pickedRun('cindara', 'bonds', { hoardWhelpBuff: { attack: 8, health: 8 } });
    const t = ancientPowerText(s, 'BASE') ?? '';
    expect(t).toContain('9/9');
    expect(t).toContain('+4/+4');
  });
});
