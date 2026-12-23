/** The evolved forms the owner changed on the season planner (2026-12-23): Vault Lord, Kong's text, Pit Lord's Health. */
import { describe, expect, it } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent, type Keyword } from '@game/core';
import { CARD_INDEX } from '@game/content';

const bm = (cardId: string, attack: number, health: number, keywords: Keyword[] = [], golden = false): BoardMinion => ({ cardId, attack, health, keywords, golden });
const LORD: Keyword[] = ['T', 'DS', 'RW'];
const fight = (p: BoardMinion[], e: BoardMinion[]) => simulate(p, e, makeRng(3), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 6 }));
const buffs = (events: CombatEvent[], uid: string) => events.flatMap((e) => (e.type === 'buff' && e.target === uid ? [[e.attack, e.health]] : []));
const swingsAt = (events: CombatEvent[], uid: string) => events.filter((e) => e.type === 'attack' && e.defender === uid && !e.decoyFrom).length;

describe('evolved forms match the season planner', () => {
  it('prints the planner text and stats', () => {
    expect(CARD_INDEX.dw_vaultlord).toMatchObject({ tier: 5, attack: 4, health: 8, keywords: LORD, text: "**Taunt. Resilient Ward.** When this is attacked, give the enemy's **Attack** to adjacent minions." });
    expect(CARD_INDEX.b2_kong!.text).toBe('**Flurry. Cleave. Rally:** give your **Beasts +8/+8**.');
    expect(CARD_INDEX.dm_pitlord!.health).toBe(7);
  });

  it.each([[false, 7], [true, 14]])('Vault Lord (Gilded %s): each swing at it gives both neighbours +%i Attack, before the hit', (golden, gain) => {
    const r = fight([bm('nanobot', 0, 900), bm('nanobot', 0, 900), bm('dw_vaultlord', 0, 900, LORD, golden), bm('nanobot', 0, 900)], [bm('nanobot', 7, 40)]);
    const [far, left, lord, right] = r.initial.player.map((m) => m.uid);
    const n = swingsAt(r.events, lord!);
    expect(n).toBeGreaterThan(1);
    for (const uid of [left!, right!]) expect(buffs(r.events, uid)).toEqual(Array(n).fill([gain, 0]));
    expect(buffs(r.events, far!)).toEqual([]);
    expect(buffs(r.events, lord!)).toEqual([]);
    const swing = r.events.findIndex((e) => e.type === 'attack' && e.defender === lord);
    const buff = r.events.findIndex((e) => e.type === 'buff' && e.target === left);
    const hit = r.events.findIndex((e, i) => i > swing && e.type === 'wardDowngrade');
    expect(swing).toBeLessThan(buff);
    expect(buff).toBeLessThan(hit);
  });

  it('works the same for the enemy side, and with one neighbour or none', () => {
    const r = fight([bm('nanobot', 5, 40)], [bm('dw_vaultlord', 0, 900, LORD), bm('nanobot', 0, 900)]);
    const [lord, mate] = r.initial.enemy.map((m) => m.uid);
    expect(buffs(r.events, mate!)).toEqual(Array(swingsAt(r.events, lord!)).fill([5, 0]));
    const solo = fight([bm('dw_vaultlord', 0, 900, LORD)], [bm('nanobot', 5, 40)]);
    expect(solo.events.some((e) => e.type === 'buff')).toBe(false);
  });

  it('a Cleave that only splashes it is not an attack on it', () => {
    const r = fight([bm('dw_vaultlord', 0, 900, ['DS', 'RW']), bm('nanobot', 0, 900, ['T'])], [bm('nanobot', 5, 40, ['C'])]);
    expect(swingsAt(r.events, r.initial.player[0]!.uid)).toBe(0);
    expect(r.events.some((e) => e.type === 'buff')).toBe(false);
  });
});
