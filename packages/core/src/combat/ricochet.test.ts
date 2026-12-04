import { describe, it, expect } from 'vitest';
import { combatSide, makeRng, simulate, RICOCHET_HIT_KEY, ricochetSplashAmount, type BoardMinion, type CardDef, type CombatEvent, type Keyword } from '../index';
import { CARD_INDEX } from '@game/content';

/**
 * RICOCHET (`RC`, owner 2026-11-30, R-RICOCHET-01): "half of this minion's damage is also dealt to 2 random enemy
 * minions". When this attacks, half the damage it deals its target (Attack x Critical Strike, rounded UP) also hits 2
 * distinct random OTHER living enemy minions, in the swing's clash: never the target, never the hero, no retaliation,
 * shields absorb it, its deaths resolve with the clash's (splash victims, then the target, then the attacker).
 */
/** A plain body (Rising Pup with its keywords replaced): no reactions to blur the hit order. */
const body = (attack: number, health: number, keywords: Keyword[] = []): BoardMinion => bm('u3_poochy', { attack, health, keywords });
/** An Echo body: when it dies it summons a plain 1/1 (a fixture, so the test owns the rule). */
const ECHO: CardDef = { ...CARD_INDEX.u3_poochy!, id: 'rc_echo', keywords: [], effects: [{ on: 'onDeath', do: 'deathrattleSummon', params: { tokenId: 'rc_token', count: 1 } }], text: '' } as CardDef;
const TOKEN: CardDef = { ...CARD_INDEX.u3_poochy!, id: 'rc_token', keywords: [], effects: [], attack: 0, health: 1, text: '', token: true } as CardDef;
const CARDS = { ...CARD_INDEX, rc_echo: ECHO, rc_token: TOKEN };
const bm = (cardId: string, over: Partial<BoardMinion> = {}): BoardMinion => {
  const d = (CARDS as Record<string, CardDef>)[cardId]!;
  return { cardId, attack: d.attack, health: d.health, keywords: [...d.keywords], ...over } as unknown as BoardMinion;
};
const fight = (mine: BoardMinion[], foes: BoardMinion[], seed = 3) =>
  simulate(mine, foes, makeRng(seed), CARDS, combatSide({ tier: 6 }), combatSide({ tier: 6 }));

/** The first swing by `uid`: its target and every hit (dmg / shield) up to the next attack, in order. */
function firstSwing(evs: CombatEvent[], uid: string) {
  const at = evs.findIndex((e) => e.type === 'attack' && e.attacker === uid);
  expect(at, 'the Ricochet body attacked').toBeGreaterThanOrEqual(0);
  const atk = evs[at] as Extract<CombatEvent, { type: 'attack' }>;
  const next = evs.findIndex((e, i) => i > at && e.type === 'attack');
  const slice = evs.slice(at, next < 0 ? undefined : next);
  const rico = slice.filter((e) => (e as { key?: string }).key === RICOCHET_HIT_KEY) as Array<CombatEvent & { target: string }>;
  return { target: atk.defender, slice, rico, ricoTargets: rico.map((e) => e.target) };
}
const walls = (n: number, hp = 400, kw: Keyword[] = []): BoardMinion[] => Array.from({ length: n }, () => body(0, hp, kw));

describe('Ricochet: half its damage to 2 random other enemy minions', () => {
  it('the amount is half the swing damage, rounded UP (1 Attack still splashes 1)', () => {
    expect([1, 2, 7, 8, 9].map(ricochetSplashAmount)).toEqual([1, 1, 4, 4, 5]);
    const r = fight([body(7, 500, ['RC'])], walls(4));
    const me = r.initial.player[0]!.uid;
    const s = firstSwing(r.events, me);
    expect(s.rico.map((e) => (e as { amount?: number }).amount)).toEqual([4, 4]);
    const main = s.slice.find((e) => e.type === 'dmg' && e.target === s.target && (e as { key?: string }).key !== RICOCHET_HIT_KEY) as { amount: number };
    expect(main.amount).toBe(7);
    const one = fight([body(1, 500, ['RC'])], walls(3));
    expect(firstSwing(one.events, one.initial.player[0]!.uid).rico.map((e) => (e as { amount?: number }).amount)).toEqual([1, 1]);
  });

  it('2 DISTINCT targets, never the attack target, never the hero; the same seed picks the same pair', () => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 30; seed++) {
      const r = fight([body(6, 500, ['RC'])], walls(5), seed);
      const me = r.initial.player[0]!.uid;
      const foes = r.initial.enemy.map((m) => m.uid);
      const s = firstSwing(r.events, me);
      expect(s.ricoTargets).toHaveLength(2);
      expect(new Set(s.ricoTargets).size).toBe(2);
      expect(s.ricoTargets).not.toContain(s.target);
      for (const t of s.ricoTargets) expect(foes).toContain(t); // enemy minions only (the hero is no board uid)
      const again = fight([body(6, 500, ['RC'])], walls(5), seed);
      expect(firstSwing(again.events, again.initial.player[0]!.uid).ricoTargets).toEqual(s.ricoTargets);
      seen.add(s.ricoTargets.map((t) => foes.indexOf(t)).sort().join(','));
    }
    expect(seen.size, 'the pair varies with the seed').toBeGreaterThan(3);
  });

  it('one other enemy: it takes the splash alone; no other enemy: nothing splashes', () => {
    const two = fight([body(6, 500, ['RC'])], walls(2));
    const s2 = firstSwing(two.events, two.initial.player[0]!.uid);
    expect(s2.ricoTargets).toHaveLength(1);
    expect(s2.ricoTargets[0]).not.toBe(s2.target);
    const solo = fight([body(6, 500, ['RC'])], walls(1));
    expect(firstSwing(solo.events, solo.initial.player[0]!.uid).rico).toHaveLength(0);
  });

  it('a Ward absorbs the splash (the Ward pop is the hit) and the splashed minions never hit back', () => {
    const r = fight([body(6, 500, ['RC'])], [body(0, 400), body(0, 400, ['DS']), body(0, 400, ['DS'])], 7);
    const me = r.initial.player[0]!.uid;
    const s = firstSwing(r.events, me);
    for (const e of s.rico) {
      if (e.target === s.target) continue;
      expect(e.type, 'a Warded splash target pops its Ward').toBe('shield');
    }
    // Retaliation: only the main target hits the attacker in the swing.
    const onMe = s.slice.filter((e) => e.type === 'dmg' && e.target === me) as Array<{ source?: string }>;
    expect(onMe.every((e) => e.source === s.target)).toBe(true);
    expect(onMe.length).toBeLessThanOrEqual(1);
  });

  it('a splash kill is a real death in the clash: its Echo fires, and it dies BEFORE the target (Cleave order)', () => {
    // The target is the Taunt; the two others are 1-Health Echo bodies the splash kills; the Taunt dies to the hit too.
    const r = fight([body(4, 500, ['RC'])], [bm('rc_echo', { attack: 0, health: 1 }), body(0, 4, ['T']), bm('rc_echo', { attack: 0, health: 1 })]);
    const me = r.initial.player[0]!.uid;
    const s = firstSwing(r.events, me);
    const taunt = r.initial.enemy[1]!.uid;
    expect(s.target).toBe(taunt);
    expect(s.ricoTargets.sort()).toEqual([r.initial.enemy[0]!.uid, r.initial.enemy[2]!.uid].sort());
    const deaths = s.slice.filter((e) => e.type === 'death').map((e) => (e as { target: string }).target);
    expect(deaths).toHaveLength(3);
    expect(deaths[2], 'splash victims die first, then the target').toBe(taunt);
    const summons = s.slice.filter((e) => e.type === 'summon' && e.minion.cardId === 'rc_token');
    expect(summons, 'each splash victim\'s Echo fired').toHaveLength(2);
    // Every splash hit lands before any death of the clash (phase 1 then phase 2).
    const lastHit = s.slice.reduce((at, e, i) => ((e as { key?: string }).key === RICOCHET_HIT_KEY ? i : at), -1);
    const firstDeath = s.slice.findIndex((e) => e.type === 'death');
    expect(lastHit).toBeLessThan(firstDeath);
  });

  it('the splash is one wave beat of its own, after the main hit and the retaliation', () => {
    const r = fight([body(6, 500, ['RC'])], walls(4, 400, []).map((m) => ({ ...m, attack: 1 })));
    const me = r.initial.player[0]!.uid;
    const s = firstSwing(r.events, me);
    const waves = new Set(s.rico.map((e) => e.wave));
    expect(waves.size).toBe(1);
    expect([...waves][0]).toBeTypeOf('number');
    const mainAt = s.slice.findIndex((e) => e.type === 'dmg' && e.target === s.target);
    const retAt = s.slice.findIndex((e) => e.type === 'dmg' && e.target === me);
    const firstRico = s.slice.findIndex((e) => (e as { key?: string }).key === RICOCHET_HIT_KEY);
    expect(firstRico).toBeGreaterThan(mainAt);
    expect(firstRico).toBeGreaterThan(retAt);
    for (const e of s.rico) expect((e as { source?: string }).source, 'source-attributed to the attacker').toBe(me);
  });

  it('both sides alike: an enemy Ricochet body splashes the player board the same way', () => {
    const p = fight([body(6, 500, ['RC'])], walls(4), 11);
    const e = simulate(walls(4), [body(6, 500, ['RC'])], makeRng(11), CARDS, combatSide({ tier: 6 }), combatSide({ tier: 6 }));
    const ps = firstSwing(p.events, p.initial.player[0]!.uid);
    const es = firstSwing(e.events, e.initial.enemy[0]!.uid);
    expect(es.rico).toHaveLength(2);
    expect(es.rico.map((x) => (x as { amount?: number }).amount)).toEqual(ps.rico.map((x) => (x as { amount?: number }).amount));
    for (const t of es.ricoTargets) expect(e.initial.player.map((m) => m.uid)).toContain(t);
  });

  it('with Cleave too: both apply; a minion hit by both dies once and is killed once', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const r = fight([body(10, 500, ['C', 'RC'])], [body(0, 15), body(0, 15), body(0, 15, ['T']), body(0, 15), body(0, 15)], seed);
      const me = r.initial.player[0]!.uid;
      const s = firstSwing(r.events, me);
      expect(s.rico).toHaveLength(2);
      expect(s.ricoTargets).not.toContain(s.target);
      // Cleave neighbours take 10; a neighbour also picked by Ricochet takes 10 + 5 = 15 and dies, once.
      const deaths = s.slice.filter((e) => e.type === 'death').map((e) => (e as { target: string }).target);
      expect(new Set(deaths).size).toBe(deaths.length);
    }
  });

  it('a body without the keyword draws nothing extra: no Ricochet hit anywhere', () => {
    const r = fight([body(6, 500, ['C'])], walls(4));
    expect(r.events.some((e) => (e as { key?: string }).key === RICOCHET_HIT_KEY)).toBe(false);
  });
});

describe('Pit Lord carries Ricochet, not Cleave', () => {
  it('its keywords and both texts', () => {
    const d = CARD_INDEX.dm_pitlord!;
    expect(d.keywords).toContain('RC');
    expect(d.keywords).not.toContain('C');
    expect(d.text).toMatch(/^\*\*Ricochet\.\*\*/);
    expect(d.goldenText).toMatch(/^\*\*Ricochet\.\*\*/);
    expect(`${d.text} ${d.goldenText}`).not.toMatch(/Cleave/);
    // Sparky's Quest reward names the evolved card only; the hover reference shows its text (R-EVOLVE-TEXT-01).
    expect(CARD_INDEX.dm_sparky!.text).toContain('**Reward:** **Evolve** into **Pit Lord**.');
    expect(CARD_INDEX.dm_sparky!.goldenText).toContain('**Reward:** **Evolve** into **Pit Lord**.');
  });
});
