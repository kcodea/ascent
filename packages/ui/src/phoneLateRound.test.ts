/**
 * R-PHONE-LATE-ROUND-01 (owner 2026-12-18: "we are still getting major slowdowns by the end of a match (if we need to cut
 * effects, or limit how many effects can occur at once or in a period of time, lets do that)"), plus the pop-up and Runeforge
 * sizes of the same note.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { admit, livePlayCount, registerLivePlay, resetFxBudget } from './fx/fxBudget';
import { FXBUDGET_DEFAULTS, FXBUDGET_PHONE_DEFAULTS, START_WINDOW_MS } from './fx/fxBudgetConfig';

const css = readFileSync(join(__dirname, 'touchUi.css'), 'utf8');
const rules = css.split('\n').filter((l) => l.startsWith('html[data-touch-ui][data-phone-gpu] '));
const still = (part: string): boolean => rules.some((l) => l.includes(part) && (/animation: none/.test(l) || /display: none/.test(l)));
const load = { particles: 10, filters: 0 };
let clock = 0;
let n = 0;
const readers = { liveParticles: () => 0, activeFilters: () => 0, now: () => clock };

describe('a late board stands still on a phone', () => {
  it.each(['.reborn-wisps', '.reborn-dome', '.fl-ring', '.fl-ring-wrap', '.ex-breathe', '.ex-smoke', '.ex-arc', '.ex-blob', '.ex-glint', '.ex-shard ', '.ex-shardbody', '.ex-shardtail', '.wardglass'])(
    'the keyword look %s runs no endless animation there', (part) => expect(still(part)).toBe(true));
});

describe('effects are counted on a phone', () => {
  beforeEach(() => { resetFxBudget(); clock = 1000; });
  const fire = (cfg = FXBUDGET_PHONE_DEFAULTS, droppable = true): ReturnType<typeof admit> => {
    const a = admit(`e${++n}`, load, { droppable }, cfg, readers);
    if (!a.skip) { const off = registerLivePlay({ id: 'x', load, protected: false, retire: () => off() }); }
    return a;
  };

  it('only so many start in one blink, and the next blink starts fresh', () => {
    const out = Array.from({ length: 30 }, () => fire());
    expect(out.filter((a) => !a.skip)).toHaveLength(FXBUDGET_PHONE_DEFAULTS.maxStarts!);
    expect(out.filter((a) => a.skip).every((a) => a.crowded)).toBe(true); // the caller still plays the sound
    clock += START_WINDOW_MS;
    expect(fire().skip).toBeFalsy();
  });

  it('an effect something waits on is never dropped', () => {
    for (let i = 0; i < 30; i++) expect(fire(FXBUDGET_PHONE_DEFAULTS, false).skip).toBeFalsy();
  });

  it('never more than the ceiling on screen at once', () => {
    for (let i = 0; i < 60; i++) { clock += 60; fire(); expect(livePlayCount()).toBeLessThanOrEqual(FXBUDGET_PHONE_DEFAULTS.maxPlays!); }
  });

  it('a PC has neither limit', () => {
    expect(FXBUDGET_DEFAULTS.maxPlays).toBeUndefined();
    expect(FXBUDGET_DEFAULTS.maxStarts).toBeUndefined();
    for (let i = 0; i < 60; i++) expect(fire(FXBUDGET_DEFAULTS).skip).toBeFalsy();
    expect(livePlayCount()).toBe(60);
  });
});

describe('sizes on a phone', () => {
  it('the achievement pop-up starts inside the safe edge (R-PHONE-TOAST-SAFE-01)', () => {
    expect(css).toMatch(/\[data-phone-zoom\] \.achtoast \{ left: calc\(var\(--safe-l, 0px\) \+ \d+px\)/);
  });
  it('the Runeforge cards use the width, and Re-roll is thumb-sized (R-PHONE-FORGE-SIZE-01)', () => {
    expect(Number(/\.forge-cards \{ --rfl-card-scale: ([\d.]+)/.exec(css)?.[1])).toBeGreaterThanOrEqual(1.9);
    expect(Number(/\.forge-reroll \{ zoom: ([\d.]+)/.exec(css)?.[1])).toBeGreaterThanOrEqual(1.6);
  });
});
