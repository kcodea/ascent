import { describe, it, expect } from 'vitest';
import { CHARGE_HALVED_KEY, chargeCounterDamage, combatSide, makeRng, simulate, type BoardMinion, type CardDef, type CombatEvent, type Keyword } from '../index';
import { CARD_INDEX } from '@game/content';

/**
 * CHARGE (`CH`, owner 2026-12-19, R-CHARGE-01): "this minion takes 50% damage while attacking." The hit back from the
 * defender during its OWN swing is halved, rounded down. Nothing else is halved.
 *
 * DECOY (`DY`, owner 2026-12-19, R-DECOY-01): "When this minion is summoned, the attacker hits this first. if it kills
 * it, it then attacks its first target, too." The next enemy attack at the Decoy's side is redirected onto it (one
 * attack); if the Decoy dies and the attacker stands, the attacker makes a separate attack at its first target.
 *
 * No live card carries either keyword yet, so these are fixture cards.
 */
const BASE = CARD_INDEX.u3_poochy!;
const def = (id: string, over: Partial<CardDef>): CardDef => ({ ...BASE, id, keywords: [], effects: [], text: '', ...over } as CardDef);
/** A Decoy token (0 Attack, so it never attacks and never hits back). */
const DECOY = def('dy_token', { attack: 0, health: 2, keywords: ['DY'], token: true });
const DECOY_BIG = def('dy_big', { attack: 0, health: 50, keywords: ['DY'], token: true });
const DECOY_TAUNT_NOT = def('dy_second', { attack: 0, health: 2, keywords: ['DY'], token: true });
/** Echo bodies: when they die they summon a Decoy. */
const echoOf = (id: string, token: string, keywords: Keyword[] = ['T']): CardDef =>
  def(id, { attack: 0, health: 1, keywords, effects: [{ on: 'onDeath', do: 'deathrattleSummon', params: { tokenId: token, count: 1 } }] });
const CARDS: Record<string, CardDef> = {
  ...CARD_INDEX,
  dy_token: DECOY, dy_big: DECOY_BIG, dy_second: DECOY_TAUNT_NOT,
  dy_echo: echoOf('dy_echo', 'dy_token'),
  dy_echo_big: echoOf('dy_echo_big', 'dy_big'),
  dy_echo_second: echoOf('dy_echo_second', 'dy_second'),
  dy_echo_two: def('dy_echo_two', { attack: 0, health: 1, keywords: ['T'], effects: [
    { on: 'onDeath', do: 'deathrattleSummon', params: { tokenId: 'dy_token', count: 1 } },
    { on: 'onDeath', do: 'deathrattleSummon', params: { tokenId: 'dy_second', count: 1 } },
  ] }),
};
const bm = (cardId: string, over: Partial<BoardMinion> = {}): BoardMinion => {
  const d = CARDS[cardId]!;
  return { cardId, attack: d.attack, health: d.health, keywords: [...d.keywords], ...over } as unknown as BoardMinion;
};
/** A plain body with the given stats and keywords. */
const body = (attack: number, health: number, keywords: Keyword[] = [], over: Partial<BoardMinion> = {}): BoardMinion =>
  bm('u3_poochy', { attack, health, keywords, ...over });
/** A 0 Attack bystander: one more body than the foe makes the player swing first (it never attacks itself). */
const opener = (): BoardMinion => body(0, 500);
const fight = (mine: BoardMinion[], foes: BoardMinion[], seed = 3) =>
  simulate(mine, foes, makeRng(seed), CARDS, combatSide({ tier: 6 }), combatSide({ tier: 6 }));
type Attack = Extract<CombatEvent, { type: 'attack' }>;
const attacksBy = (evs: CombatEvent[], uid: string): Attack[] => evs.filter((e): e is Attack => e.type === 'attack' && e.attacker === uid);
/** Every event from the first swing by `uid` up to (not including) the next `attack`. */
function firstSwing(evs: CombatEvent[], uid: string): CombatEvent[] {
  const at = evs.findIndex((e) => e.type === 'attack' && e.attacker === uid);
  expect(at, 'it attacked').toBeGreaterThanOrEqual(0);
  const next = evs.findIndex((e, i) => i > at && e.type === 'attack');
  return evs.slice(at, next < 0 ? undefined : next);
}
const dmgOn = (slice: CombatEvent[], uid: string) => slice.filter((e) => e.type === 'dmg' && e.target === uid) as Array<Extract<CombatEvent, { type: 'dmg' }>>;

describe('Charge: takes half damage from the hit back while attacking', () => {
  it('halves the hit back, rounded down (1 deals 0)', () => {
    expect([0, 1, 2, 3, 5, 8].map(chargeCounterDamage)).toEqual([0, 0, 1, 1, 2, 4]);
  });

  it("the owner's example: a 3/1 Charge into a 1 Attack defender takes 0 and lives", () => {
    const r = fight([body(3, 1, ['CH']), opener()], [body(1, 3)]);
    const me = r.initial.player[0]!.uid;
    const s = firstSwing(r.events, me);
    expect((s[0] as Attack).charge).toBe(true);
    expect(dmgOn(s, me)).toHaveLength(0);
    expect(s.some((e) => e.type === 'death' && (e as { target?: string }).target === me)).toBe(false);
    // Without Charge the same swing trades.
    const plain = fight([body(3, 1), opener()], [body(1, 3)]);
    expect(dmgOn(firstSwing(plain.events, plain.initial.player[0]!.uid), plain.initial.player[0]!.uid)).toHaveLength(1);
  });

  it('a 5 Attack hit back deals 2, keyed as the Charge hit; the attacker still deals full damage', () => {
    const r = fight([body(3, 20, ['CH']), opener()], [body(5, 40)]);
    const me = r.initial.player[0]!.uid, foe = r.initial.enemy[0]!.uid;
    const s = firstSwing(r.events, me);
    const back = dmgOn(s, me);
    expect(back.map((e) => e.amount)).toEqual([2]);
    expect((back[0] as { key?: string }).key).toBe(CHARGE_HALVED_KEY);
    expect(dmgOn(s, foe).map((e) => e.amount)).toEqual([3]);
  });

  it('only while attacking: when it is attacked it takes the full hit', () => {
    // The enemy outnumbers, so it swings first, into the Charge minion.
    const r = fight([body(1, 30, ['CH'])], [body(6, 40), body(0, 40), body(0, 40)]);
    const me = r.initial.player[0]!.uid, foe = r.initial.enemy[0]!.uid;
    const s = firstSwing(r.events, foe);
    expect(dmgOn(s, me).map((e) => e.amount)).toEqual([6]);
    expect((dmgOn(s, foe)[0] as { key?: string }).key).toBeUndefined(); // its own hit back on the attacker is not halved
  });

  it('a Ward takes the halved hit; a hit back halved to 0 leaves the Ward up', () => {
    const popped = fight([body(3, 5, ['CH', 'DS']), opener()], [body(4, 40)]);
    const a = popped.initial.player[0]!.uid;
    const s1 = firstSwing(popped.events, a);
    const pop = s1.find((e) => e.type === 'shield' && e.target === a) as { key?: string } | undefined;
    expect(pop?.key).toBe(CHARGE_HALVED_KEY);
    expect(dmgOn(s1, a)).toHaveLength(0);
    const kept = fight([body(3, 5, ['CH', 'DS']), opener()], [body(1, 40)]);
    const b = kept.initial.player[0]!.uid;
    expect(firstSwing(kept.events, b).some((e) => e.type === 'shield' && e.target === b)).toBe(false);
  });

  it('Execute on the defender: a halved hit still destroys; a hit halved to 0 does nothing and keeps the Execute', () => {
    const dies = fight([body(3, 30, ['CH']), opener()], [body(2, 40, ['V'])]);
    const a = dies.initial.player[0]!.uid;
    const s1 = firstSwing(dies.events, a);
    expect(dmgOn(s1, a).map((e) => e.amount)).toEqual([1]);
    expect(s1.some((e) => e.type === 'poison' && e.target === a)).toBe(true);
    const lives = fight([body(3, 30, ['CH']), opener()], [body(1, 40, ['V'])]);
    const b = lives.initial.player[0]!.uid, v = lives.initial.enemy[0]!.uid;
    const s2 = firstSwing(lives.events, b);
    expect(s2.some((e) => e.type === 'poison' && e.target === b)).toBe(false);
    expect(s2.some((e) => e.type === 'venomLost' && e.target === v)).toBe(false);
  });

  it('Immune takes nothing anyway; a Gilded Charge halves the same (no doubling)', () => {
    const imm = fight([body(3, 5, ['CH', 'IMM']), opener()], [body(9, 40)]);
    const a = imm.initial.player[0]!.uid;
    expect(dmgOn(firstSwing(imm.events, a), a)).toHaveLength(0);
    const gold = fight([body(3, 30, ['CH'], { golden: true } as Partial<BoardMinion>), opener()], [body(7, 40)]);
    const g = gold.initial.player[0]!.uid;
    expect(dmgOn(firstSwing(gold.events, g), g).map((e) => e.amount)).toEqual([3]);
  });

  it('Cleave: only the target hits back, halved', () => {
    const r = fight([body(2, 30, ['CH', 'C']), opener()], [body(4, 40), body(6, 40, ['T']), body(8, 40)]);
    const a = r.initial.player[0]!.uid;
    expect(dmgOn(firstSwing(r.events, a), a).map((e) => e.amount)).toEqual([3]);
  });

  it('works the same for the enemy side, and replays identically from the same seed', () => {
    const r = fight([body(4, 40)], [body(3, 20, ['CH']), body(0, 40), body(0, 40)]);
    const foe = r.initial.enemy[0]!.uid;
    const s = firstSwing(r.events, foe);
    expect((s[0] as Attack).charge).toBe(true);
    expect(dmgOn(s, foe).map((e) => e.amount)).toEqual([2]);
    const again = fight([body(4, 40)], [body(3, 20, ['CH']), body(0, 40), body(0, 40)]);
    expect(again.events).toEqual(r.events);
  });
});

/** Both enemy bodies are Taunts, so the first swing picks one at random: take the first seed whose first swing hits
 *  the Echo (seed 1 up), so the Decoy is summoned before the next swing. Deterministic: same seeds, same pick. */
function openOnEcho(mine: BoardMinion[], foes: BoardMinion[], attacking: 'player' | 'enemy') {
  for (let seed = 1; seed <= 64; seed++) {
    const r = attacking === 'player' ? fight(mine, foes, seed) : fight(foes, mine, seed);
    const atk = (attacking === 'player' ? r.initial.player : r.initial.enemy)[0]!.uid;
    const echo = (attacking === 'player' ? r.initial.enemy : r.initial.player)[0]!.uid;
    if (attacksBy(r.events, atk)[0]?.defender === echo) return r;
  }
  throw new Error('no seed opened on the Echo');
}

describe('Decoy: the next attack hits it first; if it dies, the attacker then attacks its first target', () => {
  /** The player outnumbers, so its 3 Attack body swings first into the Taunt Echo, which summons the Decoy. Its next
   *  swing is aimed at the remaining Taunt (`T`), and the Decoy steps in front of it. */
  const setup = (echo: string, mine: BoardMinion[] = [body(3, 100), body(0, 100), body(0, 100)]) =>
    openOnEcho(mine, [bm(echo), body(0, 100, ['T'])], 'player');

  it('redirects the next swing onto the Decoy past a Taunt, then follows up at the first target when it kills it', () => {
    const r = setup('dy_echo');
    const me = r.initial.player[0]!.uid, wall = r.initial.enemy[1]!.uid;
    const swings = attacksBy(r.events, me);
    const decoyUid = (r.events.find((e) => e.type === 'summon' && e.minion.cardId === 'dy_token') as Extract<CombatEvent, { type: 'summon' }>).minion.uid;
    expect(swings[1]).toMatchObject({ defender: decoyUid, decoyFrom: wall });
    expect(swings[1]!.followUp).toBeUndefined();
    expect(swings[2]).toMatchObject({ defender: wall, followUp: true });
    expect(swings[2]!.decoyFrom).toBeUndefined();
    // The follow-up comes after the Decoy's death.
    const deathAt = r.events.findIndex((e) => e.type === 'death' && (e as { target?: string }).target === decoyUid);
    expect(r.events.indexOf(swings[2]!)).toBeGreaterThan(deathAt);
    // Spent: the swing after that is an ordinary one at the Taunt.
    expect(swings[3]).toMatchObject({ defender: wall });
    expect(swings[3]!.decoyFrom).toBeUndefined();
    expect(swings[3]!.followUp).toBeUndefined();
  });

  it('a Decoy that survives the hit ends the attack: no follow-up, and the Decoy is spent', () => {
    const r = setup('dy_echo_big');
    const me = r.initial.player[0]!.uid, wall = r.initial.enemy[1]!.uid;
    const swings = attacksBy(r.events, me);
    expect(swings[1]!.decoyFrom).toBe(wall);
    expect(swings.some((s) => s.followUp)).toBe(false);
    expect(swings[2]).toMatchObject({ defender: wall });
    expect(swings[2]!.decoyFrom).toBeUndefined();
  });

  it('a Decoy on the opening board was not summoned, so it never redirects', () => {
    const r = fight([body(3, 100), body(0, 100), body(0, 100)], [bm('dy_token', { health: 50 }), body(0, 100, ['T'])]);
    expect(r.events.some((e) => e.type === 'attack' && (e.decoyFrom || e.followUp))).toBe(false);
  });

  it('two Decoys: the first summoned steps in first, then the second takes the next attack', () => {
    const r = setup('dy_echo_two');
    const me = r.initial.player[0]!.uid, wall = r.initial.enemy[1]!.uid;
    const summoned = r.events.filter((e): e is Extract<CombatEvent, { type: 'summon' }> => e.type === 'summon').map((e) => e.minion);
    const first = summoned.find((m) => m.cardId === 'dy_token')!.uid, second = summoned.find((m) => m.cardId === 'dy_second')!.uid;
    const redirected = attacksBy(r.events, me).filter((s) => s.decoyFrom);
    expect(redirected.map((s) => s.defender)).toEqual([first, second]);
    expect(redirected.every((s) => s.decoyFrom === wall)).toBe(true);
  });

  it('a Flurry attacker: the follow-up is one attack, and the second swing goes on after it', () => {
    const r = setup('dy_echo', [body(3, 100, ['W']), body(0, 100), body(0, 100)]);
    const me = r.initial.player[0]!.uid;
    const swings = attacksBy(r.events, me);
    const fu = swings.filter((s) => s.followUp);
    expect(fu).toHaveLength(1);
    expect(fu[0]!.swing).toBe(0);
  });

  it('a Cleave attacker: the redirected primary target is the Decoy', () => {
    const r = openOnEcho([body(3, 100, ['C']), body(0, 100), body(0, 100), body(0, 100)], [bm('dy_echo'), body(0, 100, ['T']), body(0, 100)], 'player');
    const me = r.initial.player[0]!.uid;
    const red = attacksBy(r.events, me).find((s) => s.decoyFrom)!;
    const decoyUid = (r.events.find((e) => e.type === 'summon' && e.minion.cardId === 'dy_token') as Extract<CombatEvent, { type: 'summon' }>).minion.uid;
    expect(red.defender).toBe(decoyUid);
  });

  it('works the same for the enemy side, and replays identically from the same seed', () => {
    const r = openOnEcho([body(3, 100), body(0, 100), body(0, 100)], [bm('dy_echo'), body(0, 100, ['T'])], 'enemy');
    const foe = r.initial.enemy[0]!.uid, wall = r.initial.player[1]!.uid;
    const swings = attacksBy(r.events, foe);
    expect(swings[1]!.decoyFrom).toBe(wall);
    expect(swings[2]).toMatchObject({ defender: wall, followUp: true });
    const again = openOnEcho([body(3, 100), body(0, 100), body(0, 100)], [bm('dy_echo'), body(0, 100, ['T'])], 'enemy');
    expect(again.events).toEqual(r.events);
  });
});
