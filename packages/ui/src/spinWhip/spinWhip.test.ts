import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent } from '@game/core';
import { holdMs } from '../choreo/clock';
import { replayBeats } from '../choreo/replayOrder';
import { lookOf } from '../tribeBuff/tribeTiming';
import { MOST_BURSTS, MOST_THUMPS, whipMix } from './whipMix';
import { heldFor } from '../fx/statHold';
import { forgetOwed, type Later, owe } from './whipOwed';
import { isWhipRecord, whipFires, whipNet } from './whipShop';
import { isWhipGiver, SPINETAIL_ID, tagWhipBeats, WHIP, WHIP_CLOCK, WHIP_PITCH, WHIP_SELF_BURST, WHIP_SELF_HIT, whipBurstAt, whipHitAt, whipNeedle, whipRelease } from './whipTiming';

/**
 * R-SPINETAIL-WHIP-01 (owner 2026-12-22, the approved "Spin Whip"): each fire of Spinetail's Shout is one whip. Every ally loses its
 * Health as its first needle lands and gets its +1/+1 as its spines burst, each on its own beat, in the Shop and in a fight; a second
 * fire is a second whip; and the fight does not get longer.
 */
const bm = (cardId: string, uid: string, attack: number, health: number, golden = false): BoardMinion =>
  ({ cardId, attack, health, keywords: [], sourceUid: uid, ...(golden ? { golden: true } : {}) } as unknown as BoardMinion);

describe('the whip\'s clock', () => {
  it('his tail passes the left side first, and a needle flies dead straight at the concept\'s speed', () => {
    expect(whipRelease(-1)).toBeLessThan(whipRelease(1));
    for (const gap of [-3 * WHIP_PITCH, -WHIP_PITCH, WHIP_PITCH, 3 * WHIP_PITCH]) for (let i = 0; i < WHIP.n; i++) {
      const n = whipNeedle(gap, i), len = Math.hypot(gap + n.jx - Math.cos(n.a) * 90 * 1.02, n.jy - Math.sin(n.a) * 108 * 1.02);
      expect(n.t0).toBeGreaterThanOrEqual(whipRelease(gap < 0 ? -1 : 1));
      expect((n.t1 - n.t0) * WHIP.speed).toBeCloseTo(len, 6);
      expect(Math.abs(n.jx)).toBeLessThanOrEqual(5); // it lands in the middle of the ally's art
      expect(Math.abs(n.jy)).toBeLessThanOrEqual(WHIP.land / 2 + 4);
    }
  });
  it('an ally is hit by its first needle and bursts a hold after its last; farther allies later; he bursts after he stops', () => {
    for (const d of [-1, 1]) {
      let was = 0;
      for (let k = 1; k <= 6; k++) {
        const hit = whipHitAt(d * k * WHIP_PITCH), burst = whipBurstAt(d * k * WHIP_PITCH);
        expect(hit).toBeGreaterThan(was);
        expect(burst - hit).toBeGreaterThanOrEqual(WHIP.hold);
        expect(burst - hit).toBeLessThan(WHIP.hold + WHIP.n * WHIP.stag + 30);
        was = hit;
      }
    }
    expect(WHIP_SELF_HIT).toBeGreaterThan(WHIP.go);
    expect(WHIP_SELF_BURST).toBe(WHIP.go + WHIP.dur + WHIP.hold);
  });
  it('is the same every time: the same needle for the same place', () => {
    expect(whipNeedle(408, 2)).toEqual(whipNeedle(408, 2));
  });
});

describe('the whip\'s sound', () => {
  it('two arrows per side, a thump and a low thump per landing (six at most), puffs and a pulse per burst (two at most)', () => {
    const hits = [-3, -2, -1, 1, 2, 3, 4].map((k) => whipHitAt(k * WHIP_PITCH)), bursts = [-3, -2, -1, 1, 2, 3, 4].map((k) => whipBurstAt(k * WHIP_PITCH));
    const mix = whipMix([-1, 1], hits, bursts), count = (clip: string): number => mix.filter((c) => c[1] === clip).length;
    expect(count('fx/arrow-fly-a')).toBe(4);
    expect(count('fx/arrow-thump-a')).toBeLessThanOrEqual(MOST_THUMPS);
    expect(count('fx/arrow-thump-a')).toBe(count('fx/sonic-thump'));
    expect(count('triggerpulse')).toBe(MOST_BURSTS);
    expect(count('fx/heal-puff-e')).toBe(MOST_BURSTS);
    expect(count('fx/heal-puff-f')).toBe(MOST_BURSTS);
    for (const [at, , gain, rate] of mix) { expect(at).toBeGreaterThanOrEqual(0); expect(gain).toBeGreaterThan(0); expect(gain).toBeLessThan(0.5); expect(rate).toBeGreaterThan(0.7); }
    expect(whipMix([], [], [])).toEqual([]); // alone: nothing flies, and his own burst is silent in the concept too
  });
});

describe('Spinetail plays his own effect, not the Beasts\' shared one', () => {
  it('for this card only', () => {
    expect(CARD_INDEX[SPINETAIL_ID]?.tribe).toBe('beast');
    expect(isWhipGiver(SPINETAIL_ID)).toBe(true);
    expect(lookOf(SPINETAIL_ID)).toBeNull();
    expect(lookOf('b2_dawnclaw')).toBe('packRun');
    expect(isWhipGiver('b2_dawnclaw')).toBe(false);
  });
});

describe('in the Shop, out of the action\'s records', () => {
  const rec = (targetUid: string, o: Partial<{ damage: number; attack: number; health: number; fxWave: number }>) => ({ kind: 'minion' as const, sourceUid: 's', sourceCardId: SPINETAIL_ID, targetUid, attack: 0, health: 0, ...o });
  const once = [rec('s', { damage: 1, fxWave: 1 }), rec('a', { damage: 1, fxWave: 1 }), rec('b', { damage: 1, fxWave: 1 }), rec('a', { health: 1, fxWave: 2 }), rec('b', { health: 1, fxWave: 2 }), rec('a', { attack: 1, fxWave: 3 }), rec('b', { attack: 1, fxWave: 3 })];
  it('one fire: everyone takes 1 and gets +1/+1, he among them', () => {
    expect(once.every(isWhipRecord)).toBe(true);
    const fires = whipFires('s', SPINETAIL_ID, once);
    expect(fires).toHaveLength(1);
    for (const uid of ['s', 'a', 'b']) expect(fires[0]!.shares.get(uid)).toEqual({ damage: 1, attack: 1, health: 1 });
  });
  it('a Gilded one fires twice: two whips, each with its own hits and its own gains', () => {
    const twice = [...once, ...once.map((e) => ({ ...e, fxWave: (e.fxWave ?? 0) + 3 }))], fires = whipFires('s', SPINETAIL_ID, twice);
    expect(fires).toHaveLength(2);
    for (const f of fires) for (const uid of ['s', 'a', 'b']) expect(f.shares.get(uid)).toEqual({ damage: 1, attack: 1, health: 1 });
  });
  it('alone, he still whips himself: what his card prints', () => {
    const fires = whipFires('s', SPINETAIL_ID, [rec('s', { damage: 1, fxWave: 1 })]);
    expect(fires).toHaveLength(1);
    expect(fires[0]!.shares.get('s')).toEqual({ damage: 1, attack: 1, health: 1 });
  });
  it('what is withheld in the commit is the whole change: the card shows what it showed before the Shout', () => {
    const net = whipNet(once, ['a', 's', 'b'], () => SPINETAIL_ID);
    for (const uid of ['s', 'a', 'b']) expect(net.get(uid)).toEqual({ attack: 1, health: 0 });
  });
  it('another minion\'s record is not his', () => {
    expect(isWhipRecord({ kind: 'minion', sourceUid: 'x', sourceCardId: 'b2_dawnclaw', spellId: undefined })).toBe(false);
  });
});

describe('in a fight', () => {
  // Dawnclaw falls and calls the Shouts beside it: Spinetail's fires in the fight.
  const fight = (golden: boolean): { ev: CombatEvent[]; spine: string; beats: ReturnType<typeof replayBeats> } => {
    const p = [bm('b2_dawnclaw', 'pd', 1, 1), bm(SPINETAIL_ID, 'ps', 3, 40, golden), bm('sandbag', 'pa', 1, 40), bm('sandbag', 'pb', 1, 40)];
    const r = simulate(p, [bm('sandbag', 'e0', 30, 400)], makeRng(7), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 6 }));
    const ev = r.events as CombatEvent[], cards = new Map([...r.initial.player, ...r.initial.enemy].map((u) => [u.uid, u.cardId] as const));
    const spine = r.initial.player.find((u) => u.cardId === SPINETAIL_ID)!.uid;
    return { ev, spine, beats: tagWhipBeats(replayBeats(ev), ev, (uid) => cards.get(uid)) };
  };
  for (const golden of [false, true]) {
    it(`${golden ? 'a Gilded Spinetail: two fires, each' : 'one fire is'} a hits beat and then its two gain beats, each number on its own`, () => {
      const { ev, spine, beats } = fight(golden), mine = beats.filter((b) => b.whip?.giver === spine);
      const kinds = mine.map((b) => b.whip!.beat);
      const fires = kinds.filter((k) => k === 'hits').length;
      expect(fires).toBeGreaterThanOrEqual(golden ? 2 : 1);
      expect(kinds.length).toBe(fires * 3);
      for (let i = 0; i < kinds.length; i += 3) expect(kinds.slice(i, i + 3)).toEqual(['hits', 'gain', 'gain']);
      for (const b of mine) for (let i = b.start; i < b.end; i++) {
        const e = ev[i] as CombatEvent & { source?: string };
        if (e.source !== spine) continue; // what a minion does when it is hurt is its own
        if (b.whip!.beat === 'hits') expect(e.type).toBe('dmg'); // the Health loss is a beat of its own…
        else expect(e.type).toBe('buff'); // …and so is the gain
      }
    });
    it(`${golden ? 'Gilded' : 'plain'}: the fight is not longer than before, at any speed`, () => {
      const { beats } = fight(golden);
      for (const speed of [1, 2, 4]) {
        let stock = 0, now = 0;
        beats.forEach((b, i) => {
          const shown = beats[i - 1], bare = { ...b, whip: undefined }, bareShown = shown && { ...shown, whip: undefined };
          stock += holdMs(bare, bareShown, speed);
          now += holdMs(b, shown, speed);
          if (b.whip || shown?.whip) expect(holdMs(b, shown, speed)).toBeLessThanOrEqual(holdMs(bare, bareShown, speed) + 1e-6);
        });
        expect(now).toBeLessThanOrEqual(stock);
      }
    });
  }
  it('the gain beats come as the needles are in: the first after the hits, the second at once', () => {
    const { beats, spine } = fight(false), i = beats.findIndex((b) => b.whip?.giver === spine && b.whip.beat === 'hits');
    expect(holdMs(beats[i + 1]!, beats[i], 1)).toBe(WHIP_CLOCK.hits);
    expect(holdMs(beats[i + 2]!, beats[i + 1], 1)).toBe(WHIP_CLOCK.gain);
    expect(holdMs(beats[i + 1]!, beats[i], 2)).toBe(WHIP_CLOCK.hits / 2);
    // every burst comes after both gain beats have shown, so each number is there to hand over on its burst
    expect(whipBurstAt(-WHIP_PITCH)).toBeGreaterThan(WHIP_CLOCK.lead + WHIP_CLOCK.hits + WHIP_CLOCK.gain);
    expect(WHIP_SELF_BURST).toBeGreaterThan(WHIP_CLOCK.lead + WHIP_CLOCK.hits + WHIP_CLOCK.gain);
    // …and the hits are shown before the first needle is in, so every Health drop can wait for its own needle
    expect(WHIP_CLOCK.lead).toBeLessThan(WHIP_SELF_HIT);
    expect(WHIP_CLOCK.lead).toBeLessThan(whipHitAt(-120));
  });
});

describe('the numbers a whip holds back (R-REALTIME-STATS-01)', () => {
  // what the badge shows is the committed number less what is held
  const shown = (uid: string, attack: number, health: number): string => { const h = heldFor(uid); return `${attack - (h?.attack ?? 0)}/${health - (h?.health ?? 0)}`; };
  const clock = (): { clock: Later; run: (i: number) => void; n: () => number } => {
    const q: (() => void)[] = [];
    return { clock: { later: (run) => q.push(run) - 1, cancel: () => {} }, run: (i) => q[i]!(), n: () => q.length };
  };
  it('a fight: the hit is committed, then the two halves of the gain; the badge goes 3/6, 3/5 at the needle, 4/6 at the burst', () => {
    const c = clock();
    // the hits are committed (3/5), 85 ms before this minion's needle
    owe('m', { attack: 0, health: -1 }, [{ at: 85, attack: 0, health: 1 }], c.clock);
    expect(shown('m', 3, 5)).toBe('3/6');
    c.run(0); // its needle lands
    expect(shown('m', 3, 5)).toBe('3/5');
    // the Health of the gain is committed (3/6), then the Attack (4/6), a few ms apart: both wait for the burst, as one step
    owe('m', { attack: 0, health: 1 }, [{ at: 220, attack: 0, health: -1 }], c.clock);
    expect(shown('m', 3, 6)).toBe('3/5');
    owe('m', { attack: 1, health: 0 }, [{ at: 205, attack: -1, health: 0 }], c.clock);
    expect(shown('m', 4, 6)).toBe('3/5');
    expect(c.n()).toBe(2); // one timer for the burst, not two
    c.run(1);
    expect(shown('m', 4, 6)).toBe('4/6');
    forgetOwed();
  });
  it('a far minion: the gain is committed before its needle is in, and the drop still waits for the needle', () => {
    const c = clock();
    owe('f', { attack: 0, health: -1 }, [{ at: 250, attack: 0, health: 1 }], c.clock);
    owe('f', { attack: 0, health: 1 }, [{ at: 540, attack: 0, health: -1 }], c.clock);
    owe('f', { attack: 1, health: 0 }, [{ at: 525, attack: -1, health: 0 }], c.clock);
    expect(shown('f', 4, 6)).toBe('3/6'); // nothing of it shows yet
    c.run(0);
    expect(shown('f', 4, 6)).toBe('3/5');
    c.run(1);
    expect(shown('f', 4, 6)).toBe('4/6');
    forgetOwed();
  });
  it('a fight skipped, or rapid Shop input: every number is shown as it is, and a late step changes nothing', () => {
    const c = clock();
    owe('s', { attack: 1, health: 0 }, [{ at: 100, attack: 0, health: 1 }, { at: 400, attack: -1, health: -1 }], c.clock);
    expect(shown('s', 4, 6)).toBe('3/6');
    forgetOwed();
    expect(shown('s', 4, 6)).toBe('4/6');
    c.run(0); c.run(1);
    expect(shown('s', 4, 6)).toBe('4/6');
  });
});
