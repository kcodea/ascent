/**
 * AN AVENGE GOING OFF (R-FX-AVENGE-FIST-01, owner 2026-12-27: "Option M for the Avenge medallion looks perfect."): who plays, on which
 * death, and what it looks like when.
 */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { combatSide, makeRng, simulate, type CombatEvent, type Minion, type MinionSnapshot } from '@game/core';
import { bindingFor } from '../choreo/bindings';
import { replayOrder } from '../choreo/replayOrder';
import { STOCK_TRIGGER_DEFS } from '../choreo/stockTriggerFx';
import { atHome } from '../cardCarry';
import { FireBuf } from '../felFire/fireMesh';
import type { Node } from '../tribeBuff/tribeKit';
import { Pen } from '../tribeBuff/tribeMesh';
import { cardPose, drawAvenge, fistPose, POSE_MS } from './avengeDraw';
import { avengeIsFist } from './avengeFx';
import { avengesIn, planAvenges } from './avengePlan';
import { AVENGE } from './avengeTiming';
import { clearTallyHolds, holdTally, onTallyHold, tallyHeld } from './tallyHold';

const needOf = (id: string): number => Math.max(1, Number((CARD_INDEX[id]!.effects.find((e) => e.on === 'avenge')!.params as { count?: number } | undefined)?.count ?? 2));
const avengers = Object.values(CARD_INDEX).filter((d) => !d.spell && d.effects.some((e) => e.on === 'avenge')).map((d) => d.id);
const plain = Object.values(CARD_INDEX).find((d) => !d.spell && d.effects.length === 0 && d.keywords.length === 0)!.id;
const body = (uid: string, cardId: string, attack: number, health: number, keywords: string[] = []): Minion =>
  ({ uid, cardId, attack, health, keywords, golden: false, tribe: CARD_INDEX[cardId]!.tribe }) as unknown as Minion;
const snap = (uid: string, cardId: string): MinionSnapshot => ({ uid, cardId, name: uid, attack: 1, health: 1 }) as unknown as MinionSnapshot;
const died = (target: string, side: 'player' | 'enemy' = 'player'): CombatEvent => ({ type: 'death', target, side }) as unknown as CombatEvent;
const swing = { type: 'attack', source: 'e0', target: 'x' } as unknown as CombatEvent;
const two = avengers.find((id) => needOf(id) === 2)!, three = avengers.find((id) => needOf(id) === 3)!;

describe('who plays, and on which death', () => {
  it.each(avengers)('%s goes off on every death that fills its tally, on either side', (id) => {
    for (const mine of [true, false]) {
      const team = [body('a', id, 1, 400), ...Array.from({ length: 5 }, (_, i) => body(`f${i}`, plain, 1, 1, ['T']))];
      const them = Array.from({ length: 4 }, (_, i) => body(`e${i}`, plain, 3, 60));
      const r = simulate(mine ? team : them, mine ? them : team, makeRng(3), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 6 }));
      const side = mine ? 'player' : 'enemy', events = replayOrder(r.events), me = r.initial[side].find((m) => m.cardId === id)!.uid;
      const fills: number[] = [];
      let n = 0, up = true;
      events.forEach((e, i) => { if (e.type !== 'death' || e.side !== side) return; n += 1; if (e.target === me) up = false; if (up && n % needOf(id) === 0) fills.push(i); });
      expect(fills.length).toBeGreaterThan(0);
      expect(planAvenges(events, r.initial).filter((p) => p.uid === me && p.fallen !== null).map((p) => p.at)).toEqual(fills);
    }
  });
  it('counts from its own rebirth, from its summon, and not once it is gone', () => {
    const plan = planAvenges([died('b'), { type: 'reborn', target: 'a' } as unknown as CombatEvent, died('c'), died('d'), { type: 'summon', side: 'player', index: 0, minion: snap('late', two) } as unknown as CombatEvent, died('a'), died('f')],
      { player: [snap('a', two), snap('b', plain), snap('c', plain), snap('d', plain), snap('f', plain)], enemy: [] });
    expect(plan).toEqual([{ at: 3, uid: 'a', fallen: 'd' }, { at: 6, uid: 'late', fallen: 'f' }]);
  });
  it('two avengers of one death both play, and two deaths at once make one play with both friends in it', () => {
    const initial = { player: [snap('a', two), snap('b', two), ...['p', 'q', 'r', 's'].map((u) => snap(u, plain))], enemy: [snap('z', two)] };
    const plan = planAvenges([died('p'), died('q'), died('r'), died('s')], initial);
    expect([...avengesIn(plan, { start: 0, end: 2 })]).toEqual([['a', ['q']], ['b', ['q']]]);
    expect([...avengesIn(plan, { start: 0, end: 4 })]).toEqual([['a', ['q', 's']], ['b', ['q', 's']]]);
  });
  it('one that is set off with no death starts at its own fist, once for all it does; a repeat on the same death is the same play', () => {
    const pays = (source: string): CombatEvent => ({ type: 'buff', target: 'p', source, attack: 1, health: 1, avenge: true, srcCard: three }) as unknown as CombatEvent;
    const initial = { player: [snap('a', three), ...['p', 'q', 'r'].map((u) => snap(u, plain))], enemy: [] };
    expect(planAvenges([swing, pays('a'), pays('a')], initial)).toEqual([{ at: 1, uid: 'a', fallen: null }]);
    expect(planAvenges([swing, died('p'), died('q'), died('r'), pays('a'), pays('a')], initial)).toEqual([{ at: 3, uid: 'a', fallen: 'r' }]);
  });
});

describe('it is every Avenge minion\'s effect, and only theirs', () => {
  it('replaces the shared medallion effect for Avenge alone', () => {
    expect(STOCK_TRIGGER_DEFS).not.toHaveProperty('avenge');
    expect(STOCK_TRIGGER_DEFS.rally).toBe('medallion');
    for (const id of avengers) expect(avengeIsFist(id), id).toBe(bindingFor(id, 'avenge') === null);
  });
});

describe('what it looks like', () => {
  const pens = (): { under: Pen; over: Pen } => { const p = { under: new Pen(), over: new Pen() }; p.under.buf = new FireBuf(3000); p.over.buf = new FireBuf(4000); return p; };
  const card: Node = { x: 600, y: 400, k: 1, i: 0, hit: 0, d: 1, gap: 0, set: 0, off: atHome() };
  const gem = { x: 0, y: 108.5, size: 75 };
  const count = (t: number, fallen: { x: number; y: number }[], look = { quiet: false, lite: false, al: 1 }): { under: number; over: number } => {
    const p = pens(); p.under.buf.reset(); p.over.buf.reset();
    drawAvenge(p.under, p.over, t, card, fallen, gem, look);
    return { under: p.under.buf.n, over: p.over.buf.n };
  };
  it('the fist is silver, then gold and large, then lands, then is silver again', () => {
    expect(fistPose(150)).toMatchObject({ s: 1, gold: 0 });
    expect(fistPose(AVENGE.high)).toMatchObject({ gold: 1 });
    expect(fistPose(AVENGE.high).s).toBeGreaterThan(1.7);
    expect(fistPose(AVENGE.slam).flash).toBeGreaterThan(0.6);
    expect(fistPose(AVENGE.slam + 30).s).toBeLessThan(1);
    expect(fistPose(AVENGE.end).gold).toBeLessThan(0.01);
    expect(fistPose(AVENGE.end).s).toBeCloseTo(1, 2);
  });
  it('the friend\'s light runs only when there is a friend, and the frame lights only once the fist has landed', () => {
    expect(count(200, [{ x: 100, y: 400 }]).over).toBeGreaterThan(count(200, []).over);
    expect(count(AVENGE.slam - 20, []).under).toBe(0);
    expect(count(500, []).under).toBeGreaterThan(0);
  });
  it('the card is jolted by the landing, never before it, and is back in place at the end', () => {
    expect(cardPose(AVENGE.slam - 1)).toEqual({ s: 1, y: 0 });
    expect(Math.abs(cardPose(AVENGE.slam + 1).y)).toBeGreaterThan(3);
    const last = cardPose(AVENGE.slam + POSE_MS - 1);
    expect(Math.abs(last.y)).toBeLessThan(0.05);
    expect(last.s).toBeCloseTo(1, 2);
  });
  it('reduced motion: no threads, no sparks, no growth, no jolt of the fist', () => {
    const quiet = { quiet: true, lite: false, al: 1 };
    expect(count(200, [{ x: 100, y: 400 }], quiet)).toEqual(count(200, [], quiet));
    expect(fistPose(AVENGE.high, true)).toMatchObject({ s: 1, dy: -0 });
  });
});

describe('the tally waits for it', () => {
  it('stays full until the frame has flared, then empties; a reset lets it go at once', () => {
    let told = 0;
    const off = onTallyHold('m1', () => { told += 1; });
    holdTally('m1', 670, 1000);
    expect(told).toBe(1);
    expect(tallyHeld('m1', 1100)).toBe(570);
    expect(tallyHeld('m1', 1700)).toBeNull();
    expect(tallyHeld(undefined)).toBeNull();
    expect(AVENGE.empty).toBeGreaterThan(AVENGE.flare);
    clearTallyHolds();
    expect(told).toBe(2);
    off();
    holdTally('m1', 670, 1000);
    expect(told).toBe(2);
    clearTallyHolds();
  });
});
