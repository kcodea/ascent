import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { alongTiers, hitStopRealMs, hitWeight, punchDivisor, swingHitStopMs, TIER_STOPS } from './hitWeight';
import { hitTier } from './hitClatterConfig';
import { getLungeConfig, LUNGE_DEFAULTS } from '../lungeConfig';
import { getCleaveFxConfig } from '../cleaveFxConfig';
import { playLunge } from '../choreo/channels/lunge';
import { dmgFloatVars, dmgTextWidth, fitDmgFont, getFloatConfig } from '../floatConfig';
import { spawnFloats } from '../choreo/channels/float';
import { compileMoments } from '../choreo/compile';
import type { CombatEvent } from '@game/core';
import { shakeOffset, stackTrauma, traumaAt, hitTrauma, killTrauma } from './traumaShake';
import { getHitClatterConfig } from './hitClatterConfig';
import { hitFlashAlpha } from './hitFlash';

/** R-HIT-OOMPH-01: one tier curve sizes the whole hit; the freeze keeps the lunge and the beat clock in step. */
afterEach(() => vi.restoreAllMocks());

describe('the shared hit weight', () => {
  it('uses the Hit Clatter thresholds: each tier\'s value lands exactly on its threshold', () => {
    expect([...TIER_STOPS]).toEqual([1, 50, 150, 500]);
    const v = [10, 20, 30, 40] as const;
    expect([0, 1, 50, 150, 500, 5000].map((a) => alongTiers(a, v))).toEqual([10, 10, 20, 30, 40, 40]);
    // and agrees with the tier names
    expect([49, 50, 149, 150, 499, 500].map(hitTier)).toEqual(['small', 'medium', 'medium', 'large', 'large', 'massive']);
  });
  it('climbs smoothly (log) between thresholds, never jumping at one', () => {
    const v = [0, 1, 2, 3] as const;
    for (let a = 2; a < 600; a++) expect(alongTiers(a, v)).toBeGreaterThanOrEqual(alongTiers(a - 1, v));
    expect(alongTiers(49.99, v)).toBeCloseTo(alongTiers(50, v), 3);
    expect(alongTiers(Math.sqrt(50 * 150), v)).toBeCloseTo(1.5, 6); // log midpoint
  });
  it('hitWeight is 0 for no damage, 1/3 at 50, 2/3 at 150, 1 from 500', () => {
    expect([0, -5, 1, 50, 150, 500, 9000].map(hitWeight)).toEqual([0, 0, 0, 1 / 3, 2 / 3, 1, 1]);
  });
});

describe('speed keeps the punch', () => {
  it('divides by max(1, speed x share) at speed, by the full speed under a Skip', () => {
    const share = getLungeConfig().punchShare;
    expect(punchDivisor(1)).toBe(1);
    expect(punchDivisor(1.5)).toBe(1);
    expect(punchDivisor(3)).toBeCloseTo(3 * share, 9);
    expect(punchDivisor(3, true)).toBe(3);
    expect(punchDivisor(20)).toBe(20); // above the slider's top: a Skip racing
    for (const s of [0.5, 1, 2, 3, 5]) expect(punchDivisor(s)).toBeLessThanOrEqual(Math.max(1, s));
  });
  it('the number pop keeps most of its length at 3x and never outlives the float', () => {
    const at1 = parseInt(dmgFloatVars(600, 1)['--dmg-pop-dur']!, 10);
    const at3 = parseInt(dmgFloatVars(600, 3)['--dmg-pop-dur']!, 10);
    expect(at1).toBe(getFloatConfig().popMsMassive);
    expect(at3).toBe(Math.round(at1 / punchDivisor(3)));
    expect(at3).toBeGreaterThan(at1 / 3);
    expect(at3).toBeLessThanOrEqual(Math.round(getFloatConfig().durMs / 3));
  });
  it('the number grows with the hit: a small hit keeps the owner-locked look', () => {
    const f = getFloatConfig();
    expect(dmgFloatVars(1, 1)).toEqual({ '--float-dmg-size': `${f.dmgSize}px`, '--float-pop': `${f.pop}`, '--dmg-pop-dur': `${f.popMs}ms` });
    expect(dmgFloatVars(900, 1)['--float-dmg-size']).toBe(`${f.dmgSizeMassive}px`);
    expect(parseInt(dmgFloatVars(200, 1)['--float-dmg-size']!, 10)).toBeGreaterThan(f.dmgSize);
  });
});

describe('damage numbers never overlap (owner 2026-12-02: a Cleave read "11C1100100")', () => {
  it('stays within about +25% of the shipped 48 px', () => {
    const f = getFloatConfig();
    expect(f.dmgSizeMassive).toBeLessThanOrEqual(f.dmgSize * 1.26);
    expect(f.popMassive).toBeLessThanOrEqual(1.8);
  });
  it('a Cleave three 1100s on neighbouring slots fit side by side, at rest and at the top of the pop', () => {
    const PITCH = 150, W = 130;
    const xOf: Record<string, number> = { e1: 600, e2: 600 + PITCH, e3: 600 + 2 * PITCH, p1: 750 };
    const rect = (uid: string) => ({ cx: xOf[uid]!, cy: uid[0] === 'e' ? 300 : 600, w: W, h: 160 });
    const ev: CombatEvent[] = [
      { type: 'attack', attacker: 'p1', defender: 'e2', swing: 0 },
      { type: 'dmg', target: 'e1', amount: 1100, remainingHp: 5, source: 'p1' },
      { type: 'dmg', target: 'e2', amount: 1100, remainingHp: -5, source: 'p1' },
      { type: 'dmg', target: 'e3', amount: 1100, remainingHp: 5, source: 'p1' },
      { type: 'death', target: 'e2', side: 'enemy' },
    ];
    const impact = compileMoments(ev)[1]!;
    const { floats, deathFloats } = spawnFloats(impact, ev, rect, 'p1');
    const nums = [...floats, ...deathFloats].filter((f) => f.kind === 'dmg');
    expect(nums).toHaveLength(3);
    const drawn = nums.map((f) => {
      expect(f.room).toBe(PITCH);
      const v = dmgFloatVars(f.amount!, 1, false, { room: f.room!, chars: f.text.length });
      const font = parseFloat(v['--float-dmg-size']!);
      const pop = parseFloat(v['--float-pop']!);
      return { x: f.x, rest: dmgTextWidth(font, f.text.length), peak: dmgTextWidth(font, f.text.length) * pop };
    }).sort((a, b) => a.x - b.x);
    for (let i = 1; i < drawn.length; i++) {
      const gap = drawn[i]!.x - drawn[i - 1]!.x;
      expect(drawn[i]!.rest / 2 + drawn[i - 1]!.rest / 2).toBeLessThan(gap);
      expect(drawn[i]!.peak / 2 + drawn[i - 1]!.peak / 2).toBeLessThan(gap);
    }
  });
  it('a lone number is never shrunk; the fit only ever makes a number smaller', () => {
    expect(dmgFloatVars(1100, 1)['--float-dmg-size']).toBe(`${getFloatConfig().dmgSizeMassive}px`);
    for (const room of [60, 120, 200, 400]) for (const n of [1, 2, 3, 4, 5]) {
      const crowded = parseFloat(dmgFloatVars(1100, 1, false, { room, chars: n })['--float-dmg-size']!);
      expect(crowded).toBeLessThanOrEqual(getFloatConfig().dmgSizeMassive);
    }
    expect(fitDmgFont(150, 2, 1.7)).toBeGreaterThan(getFloatConfig().dmgSize); // two digits fit at full size
  });
});

describe('the hit-stop', () => {
  it('scales from light to massive, and a Cleave keeps its own freeze when longer', () => {
    const c = LUNGE_DEFAULTS;
    expect([0, 1, 50, 150, 500, 4000].map((a) => swingHitStopMs(a))).toEqual([c.hitStopSmall, c.hitStopSmall, c.hitStopMedium, c.hitStopLarge, c.hitStopMassive, c.hitStopMassive]);
    expect(swingHitStopMs(10, true)).toBe(Math.max(c.hitStopSmall, getCleaveFxConfig().hitStopMs));
    expect(swingHitStopMs(4000, true)).toBe(Math.max(c.hitStopMassive, getCleaveFxConfig().hitStopMs));
  });

  const fakeEl = (): Element => ({
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 80, height: 100 }),
    classList: { contains: () => false },
    querySelector: () => null,
  }) as unknown as Element;
  /** Real seconds from the contact advance to the impact, measured on the built timeline (GSAP time / timeScale). */
  const contactToImpact = (speed: number, hitStopMs: number, punchDiv?: number): number => {
    let contactT = -1; let impactT = -1;
    const tl = playLunge({
      attacker: fakeEl(), dx: 0, dy: -300, speed, strike: { x: 0, y: -206 }, strikeDur: 0.16, leadTilt: 7, attackerRebound: 5,
      onContact: () => { contactT = 0; }, onImpact: () => { impactT = 0; },
      hitStopMs, ...(punchDiv !== undefined ? { punchDiv } : {}), squash: 0.05, squashMs: 40,
    });
    tl.pause();
    // Step the playhead (callbacks fire as it crosses them) and note where each one fired.
    let t = 0;
    let at = 0;
    const end = tl.duration();
    const seen = { c: false, i: false };
    const mark = (): void => { if (!seen.c && contactT >= 0) { seen.c = true; contactT = at; } if (!seen.i && impactT >= 0) { seen.i = true; impactT = at; } };
    while (t < end) { t = Math.min(end, t + 0.0002); at = t; tl.time(t); mark(); }
    tl.kill();
    return ((impactT - contactT) / speed) * 1000;
  };
  it('LOCKSTEP: the lunge freezes exactly as long as the replay holds the beat, at 1x, 3x and under a Skip', () => {
    for (const [speed, racing] of [[1, false], [3, false], [20, true]] as const) {
      for (const dmg of [10, 80, 300, 2000]) {
        const stop1x = swingHitStopMs(dmg);
        const pd = punchDivisor(speed, racing);
        const real = hitStopRealMs(stop1x, speed, racing);
        // the impact fires the freeze's length after the contact advance (the beat clock's anchor)
        expect(Math.abs(contactToImpact(speed, stop1x, pd) - real)).toBeLessThan(0.25 / speed + 0.01);
      }
    }
  });
  it('without a punch divisor the freeze scales with the timeline, as the Cleave did before', () => {
    expect(Math.abs(contactToImpact(2, 85) - 85 / 2)).toBeLessThan(0.2);
  });
  it('the replay feeds the same figure to the lunge, the beat hold, the clatter and the deaths', () => {
    const src = readFileSync(new URL('../useCombatReplay.ts', import.meta.url), 'utf8');
    expect(src).toContain('swingStopRef.current = { attacker: atkUid, defender: cur.primary.defender, realMs: swingStop1x / swingPunch };');
    expect(src).toContain('hitStopMs: swingStop1x,');
    expect(src).toContain('punchDiv: swingPunch,');
    expect(src).toContain('(impactStopRealMs(beatIdx - 1) ?? 0) * (combatSpeedRef.current > 0 ? combatSpeedRef.current : 1)');
  });
});

describe('the trauma shake', () => {
  it('drains linearly and stacks to a cap of 1', () => {
    expect(traumaAt(0.8, 2, 0)).toBe(0.8);
    expect(traumaAt(0.8, 2, 200)).toBeCloseTo(0.4, 9);
    expect(traumaAt(0.8, 2, 1000)).toBe(0);
    expect(stackTrauma(0.4, 0.3)).toBeCloseTo(0.7, 9);
    expect(stackTrauma(0.9, 0.6)).toBe(1);
    expect(stackTrauma(-1, 0.2)).toBe(0.2);
  });
  it('moves by max x trauma squared x noise, within the max, and comes to rest', () => {
    const c = getHitClatterConfig();
    let peak = 0;
    for (let ms = 0; ms < 600; ms += 4) {
      const o = shakeOffset(1, c.shakeDecay, ms, 7);
      expect(Math.abs(o.x)).toBeLessThanOrEqual(c.shakeMaxPx + 1e-9);
      expect(Math.abs(o.deg)).toBeLessThanOrEqual(c.shakeMaxDeg + 1e-9);
      peak = Math.max(peak, Math.abs(o.x), Math.abs(o.y));
    }
    expect(peak).toBeGreaterThan(c.shakeMaxPx * 0.3);
    // trauma 0.5 can never move more than a quarter of the max
    for (let ms = 0; ms < 300; ms += 4) expect(Math.abs(shakeOffset(0.5, c.shakeDecay, ms, 3).x)).toBeLessThanOrEqual(c.shakeMaxPx * 0.25 + 1e-9);
    const end = shakeOffset(1, c.shakeDecay, (1 / c.shakeDecay) * 1000 + 1, 7);
    expect([end.x, end.y, end.deg].map(Math.abs)).toEqual([0, 0, 0]);
  });
  it('a hit adds trauma by its size, a blocked hit none; a kill adds more for a bigger blow', () => {
    const c = getHitClatterConfig();
    expect([0, 1, 50, 150, 500].map(hitTrauma)).toEqual([0, c.traumaSmall, c.traumaMedium, c.traumaLarge, c.traumaMassive]);
    expect(killTrauma(900)).toBeCloseTo(c.traumaKill, 9);
    expect(killTrauma(1)).toBeCloseTo(c.traumaKill / 2, 9);
  });
  it('the contact flash grows with the hit, and a Ward-blocked hit has none', () => {
    const c = getHitClatterConfig();
    expect([0, 1, 500].map(hitFlashAlpha)).toEqual([0, c.hitFlashMin, c.hitFlashMax]);
  });
  it('is transform-only on the cards, never a row', () => {
    const src = readFileSync(new URL('./traumaShake.ts', import.meta.url), 'utf8');
    expect(src).toContain("'[data-zone=\"tavern\"] .unit .card, [data-zone=\"warband\"] .unit .card'");
    expect(src).not.toMatch(/\.row\b['"]/);
    expect(src).toContain("composite: 'add'");
  });
});
