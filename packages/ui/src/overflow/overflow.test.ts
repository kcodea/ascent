import { describe, expect, it } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent } from '@game/core';
import { CARD_INDEX } from '@game/content';
import type { BuffFxEvent } from '@game/sim';
import { overflowOf } from '../choreo/overflowBodies';
import { replayOrder } from '../choreo/replayOrder';
import { bindingFor } from '../choreo/bindings';
import { compileMoments, type Moment } from '../choreo/compile';
import { buildBeats } from '../combatBeats';
import { FireBuf, K } from '../felFire/fireMesh';
import { WRAITH_PICTURES } from './overflowFx';
import { payersOf, payKind, REACHES_OTHERS, runeGiver, type Payer } from './overflowKind';
import { graveMix } from './overflowMix';
import { payoutHoldMs, payoutLast, payoutsOf, PITCH, stepsAt, wraithGivers } from './overflowPlan';
import { OVERFLOW, slamOf, slamsFor, waveAt } from './overflowTiming';
import { type Gift, giftsOutMs, settle } from './payoff';
import { arcOver, drawPicks, onArc, pickEnd, type PickScene } from './pickDraw';
import { giftLandMs, isWraithGift, ownGains, shopPayout, wraithLandMs, wraithReadMs } from './shopWraiths';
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
  return { log: r.events, ord: replayOrder(r.events), ids };
}
const SQ: Payer = { uid: 'sq', kind: 'all' }, BOB: Payer = { uid: 'bob', kind: 'pick' }, MONK: Payer = { uid: 'monk', kind: 'pick' }, ME: Payer = { uid: 'me', kind: 'self' };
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
    expect([p.side, p.bodies.map((b) => b.cardId), p.payers.map((x) => x.kind)]).toEqual(['player', ['cryptwolf', 'cryptwolf'], ['all']]);
    expect(p.buffs.map((b) => ord[b.i])).toEqual(his);
    expect(p.buffs.every((b) => b.gain === 7)).toBe(true);
    expect([...wraithGivers({ start: 0, end: ord.length }, ord, ids)]).toEqual(p.payers.map((x) => x.uid));
    // The foe's side is the same thing seen from the other row.
    const foe = fight(['u3_squatimus', ...SACKS], [wall(20, 25)], true), q = payoutsOf(foe.ord, foe.ids);
    expect(q.map((x) => [x.side, x.bodies.length])).toEqual([['enemy', 2]]);
  });

  it('two of him answer the same bodies together, and Sylus makes the whole thing happen again after it', () => {
    const twins = fight(['u3_squatimus', 'u3_squatimus', ...SACKS.slice(1)]), t = payoutsOf(twins.ord, twins.ids);
    expect(t.map((p) => [p.bodies.length, p.payers.length])).toEqual([[2, 2]]);
    const again = fight(['sylus', 'u3_squatimus', ...SACKS.slice(1)]), a = payoutsOf(again.ord, again.ids);
    expect(a.map((p) => p.bodies.length)).toEqual([2, 3]); // the second time nothing is free
    const stir = again.ord.findIndex((e) => e.type === 'echoAgain');
    expect(a[0]!.buffs.every((b) => b.i < stir) && a[1]!.buffs.every((b) => b.i > stir)).toBe(true);
  });

  it('other Overflow minions, and a fight logged before the marker, keep what they had', () => {
    const hulk = fight(['thunderingabomination', ...SACKS]);
    expect(hulk.ord.some((e) => overflowOf(e) !== undefined)).toBe(true); // the opening is there for the next card…
    expect(payoutsOf(hulk.ord, hulk.ids)).toEqual([]); // …and nothing plays it yet
    const { log, ids } = fight(['u3_squatimus', ...SACKS]);
    const old = log.filter((e) => e.type !== 'overflow').map((e) => ({ ...e }) as CombatEvent), ord = replayOrder(old);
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
    expect(isWraithGift({ sourceUid: 'x', targetUid: 'y', sourceCardId: 'thunderingabomination', overflow: { n: 1, cardId: 'cryptwolf' } } as BuffFxEvent)).toBe(false);
    const p = shopPayout(gifts);
    expect([p.bodies.length, p.payers, p.gifts.filter((g) => g.to === 'sq').length, p.gifts.length]).toEqual([2, [{ uid: 'sq', kind: 'all' }], 2, 6]);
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
    const OPEN = ['fx/ancient-tendril-death-launch', 'fx/ancient-tendril-genesis-hit'], one = graveMix(settle(1, [SQ], [])), two = graveMix(settle(2, [SQ], []));
    expect(one.map((c) => c[1])).toEqual([...OPEN, 'fx/ancient-slam', 'undeadaurabuff']);
    expect(two.map((c) => c[1])).toEqual([...OPEN, 'fx/ancient-slam', 'undeadaurabuff', 'fx/ancient-slam', 'undeadaurabuff']);
    expect([one[2]![0], one[3]![0], two[4]![0], two[5]![0]]).toEqual([334, 300, 438, 408]);
    // A card that picks has no slam: only the hum as its buff lands. One that buffs only itself hums on the hit.
    expect(graveMix(settle(1, [BOB], [])).map((c) => [c[1], c[0]]).slice(2)).toEqual([['undeadaurabuff', 380]]);
    expect(graveMix(settle(1, [ME], [])).map((c) => [c[1], c[0]]).slice(2)).toEqual([['undeadaurabuff', 240]]);
    for (const c of [...two, ...graveMix(settle(3, [SQ, BOB, MONK], []))]) { expect(c[1]).not.toMatch(/whoosh|breath|wind/); expect(c[2]).toBeLessThan(0.3); }
  });

  it('his own stock sparkle stands down for it, in the Shop too', () => { expect(bindingFor('u3_squatimus', 'minionSelfBuffed')).toBeNull(); });
});

describe('a rune whose Overflow buffs the whole board pays like Squatimus (R-RUNE-OVERFLOW-FX-01)', () => {
  const crypt = (flip: boolean, mine = SACKS.concat('sandbag')): { ord: CombatEvent[]; ids: Map<string, string> } => {
    const a = [bm('wolvesden'), ...mine.map((id) => bm(id, { health: 60 }))], foes = [wall(20, 25)];
    const me = combatSide({ tier: 6, questMods: { runeOverflow: 2 } }), foe = combatSide({ tier: 6 });
    const r = flip ? simulate(foes, a, makeRng(7), CARD_INDEX, foe, me) : simulate(a, foes, makeRng(7), CARD_INDEX, me, foe);
    return { ord: replayOrder(r.events), ids: new Map([...r.initial.player, ...r.initial.enemy].map((m) => [m.uid, m.cardId])) };
  };

  it('a fight, on both sides: one payout an Echo from the rune, holding every buff it gave, in one beat', () => {
    for (const flip of [false, true]) {
      const { ord, ids } = crypt(flip), [p, ...more] = payoutsOf(ord, ids), his = ord.flatMap((e, i) => (e.type === 'buff' && e.source === 'Overflow' ? [i] : []));
      expect(more).toEqual([]);
      expect([p!.side, p!.bodies.length, p!.payers]).toEqual([flip ? 'enemy' : 'player', 2, [{ uid: runeGiver('runeOverflow'), kind: 'all' }]]);
      expect(p!.buffs.map((b) => b.i)).toEqual(his);
      expect(his.length).toBeGreaterThanOrEqual(12);
      const beats = compileMoments(ord);
      expect(beats.filter((m) => his.some((i) => i >= m.start && i < m.end))).toHaveLength(1);
      expect(beats.some((m) => m.primary.type === 'questTrigger')).toBe(false); // its fire rides along…
      expect(ord.filter((e) => e.type === 'questTrigger' && e.flag === 'runeOverflow')).toHaveLength(2); // …and still lights the badge
      expect(buildBeats(ord).map((b) => [b.start, b.end])).toEqual(beats.map((b) => [b.start, b.end]));
      expect(payoutLast(p!)).toBeGreaterThan(OVERFLOW.slam);
    }
  });

  it('beside a Squatimus they share the one opening and the two ripples; a rune that raises the Undead Aura does not pay', () => {
    const { ord, ids } = crypt(false, ['u3_squatimus', ...SACKS]), pays = payoutsOf(ord, ids);
    expect(pays.map((p) => p.payers.map((x) => x.kind))).toEqual([['all', 'all']]);
    const s = settle(2, pays[0]!.payers, []);
    expect(s.slams.reduce((n, x) => n + x.crests, 0)).toBe(2);
    const a = [bm('wolvesden'), ...SACKS.concat('sandbag').map((id) => bm(id, { health: 60 }))];
    const r = simulate(a, [wall(20, 25)], makeRng(7), CARD_INDEX, combatSide({ tier: 6, questMods: { runeDeadWeight: true } }), combatSide({ tier: 6 }));
    expect(r.events.some((e) => e.type === 'overflow')).toBe(true);
    expect(payoutsOf(replayOrder(r.events), new Map())).toEqual([]);
  });

  it('the Shop reads it out of records that name no minion, and its number waits for the wave', () => {
    const gift = (n: number, targetUid: string): BuffFxEvent => ({ targetUid, attack: 2, health: 2, sourceCardId: '', sourceTribe: 'neutral', kind: 'spell', overflow: { n, cardId: 'cryptwolf', rune: 'rune_crowded_crypt', from: 'a' } }) as BuffFxEvent;
    const gifts = [gift(1, 'a'), gift(1, 'b'), gift(2, 'a')], p = shopPayout(gifts);
    expect(gifts.every(isWraithGift)).toBe(true);
    expect([p.bodies.length, p.payers, p.gifts.length]).toEqual([2, [{ uid: runeGiver('rune_crowded_crypt'), kind: 'all' }], 3]);
    expect(giftLandMs(gifts[0]!, 1)).toBeCloseTo(OVERFLOW.slam + PITCH / OVERFLOW.wave);
    expect(ownGains(gifts).size).toBe(0);
    expect(giftsOutMs([{ uid: runeGiver('rune_crowded_crypt'), cardId: '', n: 1, to: 'a' }])).toBeGreaterThan(1000); // End of Turn holds its beat
  });

  it('its waves start past the row, roll along the whole of it one way, and nothing rings there but its own badge', () => {
    const row = [0, 1, 2].map((i) => 300 + i * PITCH);
    for (const [x, first] of [[300 - PITCH, 0], [300 + 3 * PITCH, 2]] as const) {
      const slams = slamsFor(1, 1), p: Payoff = { row: [...row, x], badge: true, y: 700, givers: [3], slams };
      expect(payoffEnd(p)).toBeGreaterThan(waveAt(slams[0]!, 3 * PITCH));
      const b = new FireBuf(20000);
      drawPayoff(b, OVERFLOW.slam + 60, p);
      const xs = Array.from({ length: b.n }, (_, i) => b.v[i * 20]!).filter((v) => v > 0);
      expect(xs.length).toBeGreaterThan(0);
      expect(Math.min(...xs.map((v) => Math.abs(v - row[first]!)))).toBeLessThan(PITCH);
    }
  });
});

describe('Bicycle Bob, Flowing Monk, and a card that only buffs itself (R-OVERFLOW-PICKS-01)', () => {
  const FRIENDS = ['a', 'b', 'c', 'd'];
  /** Every ring each minion shows for one Echo: its own aura, each wave and each ribbon. */
  const ringsOf = (bodies: number, payers: Payer[], gifts: Gift[]): Map<string, number> => {
    const s = settle(bodies, payers, gifts), out = new Map<string, number>(), add = (uid: string, n: number): void => { out.set(uid, (out.get(uid) ?? 0) + n); };
    for (const o of s.own) add(o.uid, o.rings);
    for (const p of s.picks) add(p.to, p.rings);
    s.slams.forEach((sl, i) => { for (const uid of [...FRIENDS, ...payers.map((p) => p.uid)]) add(uid, uid === s.squats[sl.giver] ? sl.crests : s.waveRings(i, uid)); });
    return out;
  };

  it('never more than two rings a minion for one Echo, whoever pays and whoever is picked, and every gift lands', () => {
    const teams: Payer[][] = [[BOB], [MONK], [ME], [SQ, BOB], [MONK, SQ, BOB], [BOB, MONK], [BOB, { uid: 'bob2', kind: 'pick' }], [SQ, { uid: 'sq2', kind: 'all' }, MONK], [ME, BOB, SQ]];
    let seed = 7;
    const rnd = (n: number): number => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    for (const team of teams) for (let bodies = 1; bodies <= 6; bodies++) for (let go = 0; go < 12; go++) {
      const names = [...FRIENDS, ...team.map((p) => p.uid)], gifts: Gift[] = [];
      for (let body = 0; body < bodies; body++) for (const p of team) {
        const pool = names.filter((n) => n !== p.uid), to = p.kind === 'all' ? names : p.kind === 'self' ? [p.uid] : [pool[rnd(pool.length)]!, ...(p.uid === 'monk' ? [pool[rnd(pool.length)]!] : [])];
        for (const t of to) gifts.push({ body, giver: p.uid, to: t });
      }
      const said = `${team.map((p) => p.uid).join('+')}, ${bodies} with no room`, s = settle(bodies, team, gifts);
      for (const [uid, n] of ringsOf(bodies, team, gifts)) { expect(n, `${said}: ${uid}`).toBeLessThanOrEqual(2); expect(n, `${said}: ${uid}`).toBeGreaterThanOrEqual(1); }
      for (const g of gifts) if (team.find((p) => p.uid === g.giver)!.kind === 'pick') expect(s.picks.some((k) => k.giver === g.giver && k.to === g.to && k.hit === s.at(g.body, g.giver, 0)), said).toBe(true);
    }
  });

  it('a picked minion\'s number goes up as the ribbon lands, 185 after the payoff; itself only, on the hit', () => {
    const s = settle(3, [BOB], [{ body: 0, giver: 'bob', to: 'a' }, { body: 1, giver: 'bob', to: 'a' }, { body: 2, giver: 'bob', to: 'b' }]);
    expect([0, 1, 2].map((b) => s.at(b, 'bob', 400))).toEqual([805, 895, 895]);
    expect(s.picks.map((p) => [p.to, p.hit, p.rings])).toEqual([['a', 805, 1], ['a', 895, 1], ['b', 895, 2]]);
    const me = settle(3, [ME], []);
    expect([0, 1, 2].map((b) => me.at(b, 'me', 0))).toEqual([620, 710, 710]);
    expect(me.own.map((o) => [o.lead, o.rings])).toEqual([[true, 1], [false, 1]]); // the magic winds in once an Echo
  });

  it('several of them share one opening and pay in the game\'s order, 80 apart, a picked minion giving up the second wave\'s ring', () => {
    const s = settle(2, [MONK, SQ, BOB], [{ body: 0, giver: 'monk', to: 'a' }]);
    expect(s.own.filter((o) => o.lead).map((o) => o.at)).toEqual([620, 780]);
    expect(s.slams.map((x) => x.at)).toEqual([700, 790]);
    expect([s.waveRings(0, 'a'), s.waveRings(1, 'a'), s.waveRings(1, 'b'), s.waveRings(0, 'bob')]).toEqual([1, 0, 1, 0]);
    const seven = settle(2, Array.from({ length: 7 }, (_, i): Payer => ({ uid: `p${i}`, kind: 'pick' })), []);
    expect(Math.max(...seven.own.filter((o) => o.lead).map((o) => o.at))).toBeLessThanOrEqual(620 + 240); // never a queue
  });

  it('a fight: Bob picks one Undead for each body, the Monk two minions, never themselves; the foe\'s side and Sylus alike', () => {
    const mates = ['soulsman', 'soulsman', 'sandbag', 'sandbag', 'sandbag'];
    for (const [id, n] of [['u3_bicyclebob', 1], ['monk', 2]] as const) for (const flip of [false, true]) {
      const { ord, ids } = fight([id, ...mates], [wall(20, 25)], flip), [p, ...more] = payoutsOf(ord, ids);
      expect(more).toEqual([]);
      expect([p!.side, p!.bodies.length, p!.payers.map((x) => x.kind), p!.buffs.length]).toEqual([flip ? 'enemy' : 'player', 2, ['pick'], 2 * n]);
      expect(p!.buffs.every((b) => b.target !== b.giver)).toBe(true);
      expect(payoutLast(p!)).toBe(895);
    }
    const again = fight(['sylus', 'u3_bicyclebob', 'soulsman', ...SACKS.slice(2)]);
    expect(payoutsOf(again.ord, again.ids).map((p) => p.bodies.length)).toEqual([2, 3]);
    const none = fight(['u3_bicyclebob', ...SACKS]), pays = payoutsOf(none.ord, none.ids);
    // The wolf that did fit is the only other Undead; with nobody to pick there is nothing to show.
    expect(new Set(pays.flatMap((p) => p.buffs.map((b) => none.ids.get(b.target))))).toEqual(new Set(['cryptwolf']));
    const all = fight(['monk', 'u3_squatimus', 'u3_bicyclebob', ...SACKS.slice(2)]), a = payoutsOf(all.ord, all.ids);
    expect(a.map((p) => p.payers.map((x) => x.kind).sort())).toEqual([['all', 'pick', 'pick']]);
    expect(a[0]!.buffs.map((b) => b.i)).toEqual(all.ord.flatMap((e, i) => (e.type === 'buff' && ['monk', 'u3_squatimus', 'u3_bicyclebob'].includes(all.ids.get(e.source)!) && overflowOf(e) ? [i] : [])));
  });

  it('one Overflow is one beat: the Monk\'s own count rides along with his gifts instead of cutting them apart', () => {
    const { ord } = fight(['monk', 'soulsman', 'soulsman', ...SACKS.slice(2)]), beats = compileMoments(ord);
    const paid = beats.filter((m) => ord.slice(m.start, m.end).some((e) => e.type === 'buff' && overflowOf(e)));
    expect(paid.length).toBe(1);
    expect(ord.slice(paid[0]!.start, paid[0]!.end).filter((e) => e.type === 'improve').length).toBe(2); // both counts are in it
    expect(beats.some((m) => m.kind === 'improve')).toBe(false);
    expect(buildBeats(ord).map((b) => [b.start, b.end])).toEqual(beats.map((b) => [b.start, b.end]));
  });

  it('"itself only" is chosen by what the Overflow did, never for a card that reaches others', () => {
    // A made-up card: no live one does this yet.
    CARD_INDEX.test_selfish = { ...CARD_INDEX.sandbag!, id: 'test_selfish', effects: [{ on: 'summonOverflow', do: 'buffSelf' }] } as unknown as (typeof CARD_INDEX)[string];
    try {
      expect(payKind('test_selfish', true)).toBe('self');
      expect(payKind('test_selfish', false)).toBeNull(); // it gave something to somebody else too
      expect(payersOf([{ giver: 'x', cardId: 'test_selfish', to: 'x' }])).toEqual([{ uid: 'x', kind: 'self' }]);
      const rec = { sourceUid: 'x', targetUid: 'x', attack: 4, health: 4, sourceCardId: 'test_selfish', kind: 'minion', overflow: { n: 1, cardId: 'cryptwolf', own: { attack: 4, health: 4 } } } as BuffFxEvent;
      expect([isWraithGift(rec), giftLandMs(rec, 0), ownGains([rec]).size]).toEqual([true, 620, 0]); // its one record names it already
      expect(shopPayout([rec]).gifts).toEqual([{ body: 0, giver: 'x', to: 'x' }]);
    } finally { delete CARD_INDEX.test_selfish; }
    // The last minion standing keeps its own effect, Cratering Hulk the look it has, and so does anything that is no Overflow card.
    expect([payKind('u3_squatimus', true), payKind('u3_bicyclebob', true), payKind('monk', true)]).toEqual(['all', 'pick', 'pick']);
    expect([payKind('thunderingabomination', true), payKind('u3_ending', true), payKind('sandbag', true), payKind(undefined, true)]).toEqual([null, null, null, null]);
    // Every live Overflow card says which it is: a new effect that reaches others belongs in REACHES_OTHERS.
    for (const d of Object.values(CARD_INDEX)) for (const e of d.effects) if (e.on === 'summonOverflow') expect(REACHES_OTHERS.has(e.do), `${d.id}: ${e.do}`).toBe(true);
  });

  it('the Shop and End of Turn know when the last of it lands', () => {
    const gift = (cardId: string, targetUid: string, n: number): BuffFxEvent => ({ sourceUid: cardId, targetUid, attack: 1, health: 1, sourceCardId: cardId, sourceTribe: 'undead', kind: 'minion', overflow: { n, cardId: 'cryptwolf' } }) as BuffFxEvent;
    expect(giftLandMs(gift('u3_bicyclebob', 'a', 1), 5)).toBe(805);
    expect(wraithReadMs([gift('u3_bicyclebob', 'a', 1)], 0, () => 5)).toBeGreaterThan(805 - 230);
    const o = (cardId: string, to: string, n = 1): { uid: string; cardId: string; n: number; to: string } => ({ uid: cardId, cardId, n, to });
    expect(giftsOutMs([])).toBe(0);
    expect(giftsOutMs([o('thunderingabomination', 'a')])).toBe(0);
    expect(giftsOutMs([o('monk', 'a'), o('monk', 'b', 2)])).toBe(895);
    expect(giftsOutMs([o('u3_squatimus', 'a')])).toBeGreaterThan(1000);
  });

  it('a ribbon arcs over the open table, never back through the row, on either side; nothing is dark and it all fits', () => {
    for (const inw of [-1, 1]) for (const [x0, x1] of [[300, 300 + PITCH], [300, 300 + 6 * PITCH], [900, 300]] as const) {
      const a = arcOver(x0, x1, 700, inw, 1), start = { ...onArc(a, 0) }, end = { ...onArc(a, 1) };
      expect([start.x, start.y, end.x, end.y].map(Math.round)).toEqual([x0, 700, x1, 700]);
      expect(Math.abs(onArc(a, 0.5).y - 700)).toBeGreaterThan(130);
      for (let u = 0; u <= 1; u += 0.05) expect((onArc(a, u).y - 700) * inw).toBeGreaterThan(-1);
    }
    const x = (i: number): number => 300 + i * PITCH, uids = ['monk', 'a', 'sq', 'b', 'c', 'd', 'bob'], team = [MONK, SQ, BOB];
    let most = 0;
    for (const bodies of [1, 2, 6]) {
      const gifts: Gift[] = Array.from({ length: bodies }, (_, b) => [{ body: b, giver: 'bob', to: uids[1 + (b % 5)]! }, { body: b, giver: 'monk', to: uids[1 + ((b + 1) % 5)]! }, { body: b, giver: 'monk', to: uids[1 + ((b + 3) % 5)]! }]).flat();
      const s = settle(bodies, team, gifts), at = (u: string): number => x(uids.indexOf(u));
      const scene: PickScene = { y: 700, shared: s.shared, own: s.own.map((o) => ({ ...o, x: at(o.uid) })), picks: s.picks.map((p) => ({ ...p, x: at(p.to), arc: arcOver(at(p.giver), at(p.to), 700, -1, 1) })) };
      const waves: Payoff = { row: uids.map(at), y: 700, givers: [2], slams: s.slams, rings: (i, j) => s.waveRings(i, uids[j]!) };
      const o = buildOpening({ bodies, from: 300, left: x(0), right: x(6), y: 700, inw: -1, hang: 160, into: team.map((p) => at(p.uid)) });
      for (let t = 0; t < Math.max(pickEnd(scene), payoffEnd(waves)); t += 15) {
        const b = new FireBuf(20000);
        drawOpening(b, t, o); drawPayoff(b, t, waves); drawPicks(b, t, scene);
        most = Math.max(most, b.n);
        for (let i = 0; i < b.n; i++) { const k = b.v[i * 20 + 4]! | 0; expect(k === K.DARK || k === K.SMOKE || k === K.HOLE).toBe(false); }
      }
    }
    expect(most).toBeLessThan(WRAITH_PICTURES * 0.95);
  });
});
