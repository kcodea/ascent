import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** R-FX-SPELL-LOOKS-01: which effect a cast from hand plays, and what becomes of the copy of its card. */
const played: { id: string }[] = [];
const spends: unknown[] = [];
vi.mock('../fx/playDef', async (real) => ({
  ...(await real<typeof import('../fx/playDef')>()),
  canPlayDefs: () => true,
  playDef: (id: string) => { played.push({ id }); return () => undefined; },
}));
vi.mock('./moveFx', async (real) => ({
  ...(await real<typeof import('./moveFx')>()),
  playSpent: (s: unknown) => { spends.push(s); return () => undefined; },
}));
const { runRecruitMomentCues } = await import('../choreo/recruitCues');
const { spellCastMoment } = await import('../choreo/recruitMoments');

const ctx = { cardIdOf: () => null, measure: () => null }, at = { x: 700, y: 400 };
const spent = { x: 700, y: 440, still: { k: 1, el: {} as HTMLElement } };
const cast = (more: object = {}, casts = 1, id = 'emberpouch'): void => { runRecruitMomentCues({ ...spellCastMoment(id, at, [], casts), ...more }, ctx); };

describe('a spell cast from hand', () => {
  beforeEach(() => { vi.stubGlobal('window', { innerWidth: 1920, innerHeight: 1080 }); played.length = 0; spends.length = 0; vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  it('with no target: its card burns away, and nothing else plays over it (R-FX-COALESCE-01)', () => {
    cast({ spent });
    expect(spends).toEqual([spent]);
    expect(played).toEqual([]);
  });
  it('a repeat has no card left, so it plays the light alone', () => {
    cast({ spent }, 3);
    vi.runAllTimers();
    expect(spends).toEqual([spent]);
    expect(played.map((p) => p.id)).toEqual(['spell-light', 'spell-light']);
  });
  it('a watched cast has no copy, and still plays', () => {
    cast();
    expect(played.map((p) => p.id)).toEqual(['spell-light']);
    expect(spends.length).toBe(0);
  });
  it('aimed at a minion, it keeps the sparks', () => {
    cast({ aim: 'm1' });
    expect(played.map((p) => p.id)).toEqual(['spell-sparks']);
  });
  it('a spell with an effect of its own keeps that', () => {
    cast({}, 1, 'growth');
    expect(played.map((p) => p.id)).toEqual(['growth-effect']);
  });
});
