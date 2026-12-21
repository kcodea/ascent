import { describe, expect, it } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent } from '@game/core';
import { CARD_INDEX } from '@game/content';
import type { BuffFxEvent } from '@game/sim';
import { overflowOf } from '../choreo/overflowBodies';
import { replayOrder } from '../choreo/replayOrder';
import { bindingFor } from '../choreo/bindings';
import type { Moment } from '../choreo/compile';
import { FireBuf, K } from '../felFire/fireMesh';
import { WRAITH_PICTURES } from './overflowFx';
import { GRAVE_AGAIN, GRAVE_MAGIC } from './overflowMix';
import { payoutHoldMs, payoutLast, payoutsOf, PITCH, stepsAt, wraithGivers } from './overflowPlan';
import { OVERFLOW, slamOf, slamsFor, waveAt } from './overflowTiming';
import { isWraithGift, ownGains, shopPayout, wraithLandMs, wraithReadMs } from './shopWraiths';
import { drawPayoff, payoffEnd, type Payoff } from './squatDraw';
import { buildOpening, drawOpening, ghostPose } from './wraithDraw';

const bm = (cardId: string, over: Partial<BoardMinion> = {}): BoardMinion => {
  const d = CARD_INDEX[cardId]!;
  return { cardId, attack: d.attack, health: d.health, keywords: [...d.keywords], ...over } as unknown as BoardMinion;
};
const wall = (attack: number, health: number): BoardMinion => ({ cardId: 'sandbag', attack, health, keywords: [] }) as unknown as BoardMinion;
/** Wolves Den dies and calls three wolves: with a full board one fits and two do not. */
function fight(mine: string[], foes = [wall(20, 25)], flip = false): { log: CombatEvent[]; ord: CombatEvent[]; ids: Map<string, string> } {
  const a = [bm('wolvesden'), ...mine.map((id) => bm(id, { health: 60 }))];
  const r = flip ? simulate(foes, a, makeRng(7), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 6 })) : simulate(a, foes, makeRng(7), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 6 }));
  const ids = new Map([...r.initial.player, ...r.initial.enemy].map((m) => [m.uid, m.cardId]));
  for (const e of r.events) if (e.type === 'summon') ids.set(e.minion.uid, e.minion.cardId);
  return { log: r.events, ord: replayOrder(r.events, ids), ids };
}
const SACKS = ['sandbag', 'sandbag', 'sandbag', 'sandbag', 'sandbag'];

describe('Squatimus pays an Overflow with waves of light (R-SQUATIMUS-WRAITHS-01)', () => {
  it('never more than two ripples a minion for one Echo, however many had no room and however many Squatimuses pay', () => {
    for (let bodies = 1; bodies <= 6; bodies++) for (let givers = 1; givers <= 4; givers++) {
      const slams = slamsFor(bodies, givers);
      expect(slams.length).toBeLessThanOrEqual(2);
      expect(slams.reduce((n, s) => n + s.crests, 0), `${bodies} with no room, ${givers} paying`).toBe(2);
      // …and no stat is lost: every payout belongs to one of those slams.
      for (let b = 0; b < bodies; b++) for (let g = 0; g < givers; g++) expect(slams[slamOf(b, g, bodies, givers)]).toBeDefined();
    }
    expect(slamsFor(1, 1).map((s) => [s.at, s.crests])).toEqual([[620, 2]]);
    expect(slamsFor(5, 1).map((s) => [s.at, s.crests])).toEqual([[620, 1], [710, 1]]);
    expect(slamsFor(0, 1)).toEqual([]);
  });

  it('a number goes up when the wave reaches that minion: never before his slam, later the further it stands', () => {
    const [slam] = slamsFor(1, 1);
    const at = [0, 1, 2, 3].map((n) => waveAt(slam!, n * PITCH));
    expect(at[0]).toBe(OVERFLOW.slam);
    for (let i = 1; i < 4; i++) expect(at[i]! - at[i - 1]!).toBeCloseTo(PITCH / OVERFLOW.wave);
    expect(waveAt(slam!, -PITCH)).toBe(at[1]);
    expect(wraithLandMs(-2)).toBeCloseTo(at[2]!);
    expect(OVERFLOW.gone).toBeLessThan(OVERFLOW.slam); // the bodies are long gone by then
  });

  it('a fight: one payout for each Echo, with the bodies that had no room and every gift he gave', () => {
    const { log, ord, ids } = fight(['u3_squatimus', ...SACKS]);
    expect(log.filter((e) => e.type === 'overflow')).toHaveLength(2);
    expect(ord.some((e) => e.type === 'overflow')).toBe(false); // never a beat of its own
    const pays = payoutsOf(ord, ids);
    expect(pays).toHaveLength(1);
    const p = pays[0]!, his = ord.filter((e) => e.type === 'buff' && ids.get(e.source) === 'u3_squatimus');
    expect([p.side, p.bodies.map((b) => b.cardId), p.givers.length]).toEqual(['player', ['cryptwolf', 'cryptwolf'], 1]);
    expect(p.buffs.map((b) => ord[b.i])).toEqual(his);
    expect(p.buffs.every((b) => b.gain === 7)).toBe(true);
    expect([...wraithGivers({ start: 0, end: ord.length }, ord, ids)]).toEqual(p.givers);
    // The foe's side is the same thing seen from the other row.
    const foe = fight(['u3_squatimus', ...SACKS], [wall(20, 25)], true), q = payoutsOf(foe.ord, foe.ids);
    expect(q.map((x) => [x.side, x.bodies.length])).toEqual([['enemy', 2]]);
  });

  it('two of him answer the same bodies together, and Sylus makes the whole thing happen again after it', () => {
    const twins = fight(['u3_squatimus', 'u3_squatimus', ...SACKS.slice(1)]), t = payoutsOf(twins.ord, twins.ids);
    expect(t.map((p) => [p.bodies.length, p.givers.length])).toEqual([[2, 2]]);
    const again = fight(['sylus', 'u3_squatimus', ...SACKS.slice(1)]), a = payoutsOf(again.ord, again.ids);
    expect(a.map((p) => p.bodies.length)).toEqual([2, 3]); // the second time nothing is free
    const stir = again.ord.findIndex((e) => e.type === 'echoAgain');
    expect(a[0]!.buffs.every((b) => b.i < stir) && a[1]!.buffs.every((b) => b.i > stir)).toBe(true);
  });

  it('other Overflow minions, and a fight logged before the marker, keep what they had', () => {
    const bob = fight(['u3_bicyclebob', ...SACKS]);
    expect(bob.ord.some((e) => overflowOf(e) !== undefined)).toBe(true); // the opening is there for the next card…
    expect(payoutsOf(bob.ord, bob.ids)).toEqual([]); // …and nothing plays it yet
    const { log, ids } = fight(['u3_squatimus', ...SACKS]);
    const old = log.filter((e) => e.type !== 'overflow').map((e) => ({ ...e }) as CombatEvent), ord = replayOrder(old, ids);
    expect(payoutsOf(ord, ids)).toEqual([]);
    expect(ord.filter((e) => e.type === 'buff')).toHaveLength(old.filter((e) => e.type === 'buff').length);
  });

  it('the next thing waits for the last number, and a swing or Sylus may wind up under it', () => {
    const { ord, ids } = fight(['u3_squatimus', ...SACKS]), last = payoutLast(payoutsOf(ord, ids)[0]!);
    const next = (type: string): Moment => ({ primary: { type } }) as unknown as Moment;
    expect(last).toBeGreaterThan(OVERFLOW.slam + OVERFLOW.step);
    expect(last).toBeLessThan(1500);
    expect([payoutHoldMs(last, next('buff')), payoutHoldMs(last, next('attack')), payoutHoldMs(last, next('echoAgain'))]).toEqual([last + 200, last - 240, last - 230]);
    expect(stepsAt([{ gain: 7, atMs: 700 }, { gain: 7, atMs: 620 }, { gain: 7, atMs: 700.4 }])).toEqual([{ gain: 7, atMs: 620 }, { gain: 14, atMs: 700 }]);
  });

  it('the Shop reads the same payout out of its records, his own share included', () => {
    const gift = (n: number, targetUid: string, over: Partial<BuffFxEvent> = {}): BuffFxEvent => ({
      sourceUid: 'sq', targetUid, attack: 3, health: 4, sourceCardId: 'u3_squatimus', sourceTribe: 'undead', kind: 'minion',
      overflow: { n, cardId: 'cryptwolf', own: { attack: 3, health: 4 }, from: 'wd' }, ...over } as BuffFxEvent);
    const gifts = [gift(1, 'a'), gift(1, 'b'), gift(2, 'a'), gift(2, 'b')];
    expect(gifts.every(isWraithGift)).toBe(true);
    expect(isWraithGift({ sourceUid: 'x', sourceCardId: 'u3_bicyclebob', overflow: { n: 1, cardId: 'cryptwolf' } } as BuffFxEvent)).toBe(false);
    const p = shopPayout(gifts);
    expect([p.bodies.length, p.givers, p.gifts.filter((g) => g.uid === 'sq').length, p.gifts.length]).toEqual([2, ['sq'], 2, 6]);
    expect(ownGains(gifts).get('sq')).toEqual({ attack: 6, health: 8 });
    // Sylus waits for the first of it to be read.
    expect(wraithReadMs([], 0, () => 0)).toBe(0);
    expect(wraithReadMs(gifts, 0, () => 3)).toBeGreaterThan(OVERFLOW.slam + 450);
  });

  it('nothing of it darkens the board, and the most it can draw fits its buffer', () => {
    const row = [0, 1, 2, 3, 4, 5, 6].map((i) => 300 + i * PITCH);
    let most = 0;
    for (const bodies of [1, 2, 6]) for (const givers of [[3], [0], [6], [2, 5]]) {
      const slams = slamsFor(bodies, givers.length), p: Payoff = { row, y: 700, givers, slams };
      const o = buildOpening({ bodies, from: row[0]!, left: row[0]!, right: row[6]!, y: 700, inw: -1, hang: 200, into: givers.map((g) => row[g]!) });
      for (let t = 0; t < payoffEnd(p); t += 20) {
        const b = new FireBuf(20000);
        drawOpening(b, t, o); drawPayoff(b, t, p);
        most = Math.max(most, b.n);
        for (let i = 0; i < b.n; i += 7) { const k = (b as unknown as { v: Float32Array }).v[i * 20 + 4]! | 0; expect(k === K.DARK || k === K.SMOKE || k === K.HOLE).toBe(false); }
      }
    }
    expect(most).toBeGreaterThan(500);
    expect(most).toBeLessThan(WRAITH_PICTURES * 0.9);
  });

  it('the bodies leap over the row, never into it, and are gone before he slams', () => {
    const o = buildOpening({ bodies: 5, from: 300, left: 300, right: 300 + 6 * PITCH, y: 700, inw: -1, hang: 200, into: [900] });
    const pose = { x: 0, y: 0, s: 1, lift: 0, al: 0, er: 0, flash: 0 };
    for (const c of o.bodies) {
      expect(ghostPose(120, c, o, pose)).toBe(true);
      expect(pose.y).toBeLessThan(700 - 60);
      expect(ghostPose(OVERFLOW.gone + 40, c, o, pose)).toBe(false);
    }
  });

  it('the sound: Grave magic, one cue as they come apart and one at the slam, with the slam\'s own two', () => {
    expect(GRAVE_MAGIC.map((c) => c[1])).toEqual(['fx/ancient-tendril-death-launch', 'fx/ancient-tendril-genesis-hit', 'fx/ancient-slam', 'undeadaurabuff']);
    expect(GRAVE_AGAIN.map((c) => c[1])).toEqual(['fx/ancient-slam', 'undeadaurabuff']);
    for (const c of [...GRAVE_MAGIC, ...GRAVE_AGAIN]) { expect(c[1]).not.toMatch(/whoosh|breath|wind/); expect(c[2]).toBeLessThan(0.3); }
  });

  it('his own stock sparkle stands down for it, in the Shop too', () => { expect(bindingFor('u3_squatimus', 'minionSelfBuffed')).toBeNull(); });
});
