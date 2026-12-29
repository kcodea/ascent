import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** R-FX-SPELL-LOOKS-01: which effect a cast from hand plays, and what becomes of the copy of its card. */
const played: { id: string; opts: { on?: unknown; onDone?: () => void } }[] = [];
let drawn = true;
const spends: { done: () => void; went: boolean }[] = [];
vi.mock('../fx/playDef', async (real) => ({
  ...(await real<typeof import('../fx/playDef')>()),
  canPlayDefs: () => true,
  playDef: (id: string, _at: unknown, opts: { on?: unknown; onDone?: () => void }) => { played.push({ id, opts }); return drawn ? () => undefined : null; },
}));
vi.mock('./moveFx', async (real) => ({
  ...(await real<typeof import('./moveFx')>()),
  playSpent: (_s: unknown, play: (done: () => void) => boolean) => { const s = { done: vi.fn(), went: false }; spends.push(s); s.went = play(s.done); return () => undefined; },
}));
const { runRecruitMomentCues } = await import('../choreo/recruitCues');
const { spellCastMoment } = await import('../choreo/recruitMoments');

const ctx = { cardIdOf: () => null, measure: () => null }, at = { x: 700, y: 400 };
const spent = { x: 700, y: 440, still: { k: 1, el: {} as HTMLElement } };
const cast = (more: object = {}, casts = 1, id = 'emberpouch'): void => { runRecruitMomentCues({ ...spellCastMoment(id, at, [], casts), ...more }, ctx); };

describe('a spell cast from hand', () => {
  beforeEach(() => { vi.stubGlobal('window', { innerWidth: 1920, innerHeight: 1080 }); played.length = 0; spends.length = 0; drawn = true; vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });
  it('with no target: its card turns to light', () => {
    cast({ spent });
    expect(played.map((p) => p.id)).toEqual(['spell-light']);
    expect(played[0]!.opts.on).toBe(spent);
    expect(played[0]!.opts.onDone).toBe(spends[0]!.done); // the copy leaves with the effect
  });
  it('when nothing can be drawn, the copy is told so', () => {
    drawn = false;
    cast({ spent });
    expect(spends[0]!.went).toBe(false);
  });
  it('a repeat has no card left, so it plays the light alone', () => {
    cast({ spent }, 3);
    vi.runAllTimers();
    expect(played.map((p) => [p.id, p.opts.on])).toEqual([['spell-light', spent], ['spell-light', undefined], ['spell-light', undefined]]);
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
