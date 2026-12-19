// @vitest-environment jsdom
/**
 * THE POST-GAME ACCOUNT XP PANEL (2026-09-27), rendered under jsdom: the breakdown per mode, the level-up
 * moment, the Alpha Tester reveal, the anonymous "Save your progress" prompt (and its absence for a signed-in
 * player), the pending / sync-later states, the feature flag hiding everything, the rank screen's turn
 * (`active`), reduced motion, and the ceremony playing once. No native tooltips, no em dashes.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import type { ProgressionResult } from '@game/progression';
import { mount, type Mounted } from '../renderedText.mount';
import { AetherPostgame, ProgressionPostgame } from './ProgressionPostgame';
import { aetherLines, aetherText, placeOrdinal } from './progressionFormat';
import { resetProgressionForTests, useProgression, wasProgressionPresented, type CurrentRunProgression } from './progressionStore';
import { useGame } from '../store';

// Importing the store pulls pixi in; jsdom has no 2D context (and logs "not implemented" without this).
HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext'];

let ui: Mounted | null = null;
afterEach(() => { ui?.unmount(); ui = null; vi.useRealTimers(); });
beforeEach(() => {
  resetProgressionForTests();
  useGame.setState({ account: { userId: 'u-1', email: null, anonymous: true, discriminator: null }, accountPanelOpen: false });
});

const result = (over: Partial<ProgressionResult> = {}): ProgressionResult => ({
  runId: 'run-1', mode: 'ranked', rulesVersion: 1, placement: 1, comeback: true,
  xp: { base: 100, topFour: 40, firstPlace: 60, comeback: 25, total: 225 },
  before: { lifetimeXp: 100, level: 1 }, after: { lifetimeXp: 325, level: 2 }, unlockedTitles: ['alpha_tester'], cratesAwarded: 0, crateIds: [], revisionAfter: 1,
  settledAt: new Date().toISOString(), achievements: [], achievementXp: 0, aether: null, aetherBalance: null, packsAwarded: 0, packIds: [], ...over,
});
function setCurrent(over: Partial<CurrentRunProgression> = {}, capability: 'on' | 'off' | 'unknown' = 'on'): void {
  useProgression.setState({
    capability,
    current: { localKey: '42', mode: 'ranked', runId: 'run-1', state: 'confirmed', result: result(), deduped: false, error: null, ...over },
  });
}
const render = (props: Partial<Parameters<typeof ProgressionPostgame>[0]> = {}): Mounted =>
  (ui = mount(<ProgressionPostgame localKey="42" active reducedMotion {...props} />));
const text = (sel: string): string => (ui!.container.querySelector(sel)?.textContent ?? '').replace(/\s+/g, ' ').trim();
const all = (sel: string): string[] => [...ui!.container.querySelectorAll(sel)].map((n) => (n.textContent ?? '').replace(/\s+/g, ' ').trim());

describe('a settled ranked result', () => {
  it('prints the breakdown (complete / Top 4 / first / comeback) and the total', () => {
    setCurrent();
    render();
    expect(text('.acctxp-total')).toBe('+225 XP');
    expect(all('.acctxp-line')).toEqual(['Game complete+100 XP', 'Top 4+40 XP', 'First place+60 XP', 'Comeback+25 XP']);
  });
  it('the level-up moment and the Alpha Tester reveal on reaching Level 2', () => {
    setCurrent();
    render();
    expect(text('.acctxp-levelup')).toBe('Level up! Level 2');
    expect(text('.acctxp-waiting span:last-child')).toBe('New rewards are waiting in your Collection.');
    expect(text('.acctxp-level')).toBe('Lv2');
    expect(text('.acctxp-num')).toBe('75 / 250');
  });
  it('a plain placement leaves out the zero rows; no crossing, no level-up, no reveal', () => {
    setCurrent({ result: result({ placement: 6, comeback: false, xp: { base: 100, topFour: 0, firstPlace: 0, comeback: 0, total: 100 }, before: { lifetimeXp: 0, level: 1 }, after: { lifetimeXp: 100, level: 1 }, unlockedTitles: [] }) });
    render();
    expect(all('.acctxp-line')).toEqual(['Game complete+100 XP']);
    expect(ui!.container.querySelector('.acctxp-levelup')).toBeNull();
    expect(ui!.container.querySelector('.acctxp-waiting')).toBeNull();
    expect(ui!.container.querySelector('.acctxp-save')).toBeNull();
  });
  it('several levels at once: ONE summary, never a ceremony per level', () => {
    setCurrent({ result: result({ before: { lifetimeXp: 0, level: 1 }, after: { lifetimeXp: 1000, level: 5 }, xp: { base: 1000, topFour: 0, firstPlace: 0, comeback: 0, total: 1000 } }) });
    render();
    expect(all('.acctxp-levelup')).toEqual(['Level up! Level 5 (+4 levels)']);
  });
});

describe('practice and tutorial', () => {
  it('practice shows its scaled numbers; no placement reads "Practice complete" at a flat 60', () => {
    setCurrent({ mode: 'practice', runId: 'practice:9', result: result({ mode: 'practice', runId: 'practice:9', xp: { base: 60, topFour: 24, firstPlace: 36, comeback: 15, total: 135 }, before: { lifetimeXp: 0, level: 1 }, after: { lifetimeXp: 135, level: 1 }, unlockedTitles: [] }) });
    render();
    expect(all('.acctxp-line')).toEqual(['Practice game complete+60 XP', 'Top 4+24 XP', 'First place+36 XP', 'Comeback+15 XP']);
    ui!.unmount();
    setCurrent({ mode: 'practice', runId: 'practice:10', result: result({ mode: 'practice', runId: 'practice:10', placement: null, comeback: false, xp: { base: 60, topFour: 0, firstPlace: 0, comeback: 0, total: 60 }, before: { lifetimeXp: 0, level: 1 }, after: { lifetimeXp: 60, level: 1 }, unlockedTitles: [] }) });
    render();
    expect(all('.acctxp-line')).toEqual(['Practice complete+60 XP']);
  });
  it('tutorial: 250 and straight to Level 2; a much later duplicate says it was already earned', () => {
    setCurrent({ mode: 'tutorial', runId: 'learn-ascent:v1', result: result({ mode: 'tutorial', runId: 'learn-ascent:v1', placement: null, comeback: false, xp: { base: 250, topFour: 0, firstPlace: 0, comeback: 0, total: 250 }, before: { lifetimeXp: 0, level: 1 }, after: { lifetimeXp: 250, level: 2 } }) });
    render();
    expect(all('.acctxp-line')).toEqual(['Tutorial complete+250 XP']);
    expect(text('.acctxp-waiting span:last-child')).toBe('New rewards are waiting in your Collection.');
    ui!.unmount();
    setCurrent({ mode: 'tutorial', runId: 'learn-ascent:v1', deduped: true, result: result({ mode: 'tutorial', runId: 'learn-ascent:v1', settledAt: '2026-01-01T00:00:00Z' }) });
    render();
    expect(text('.acctxp-status')).toBe('Tutorial XP already earned.');
  });
});

describe('the anonymous save prompt', () => {
  it('an anonymous player reaching Level 2 gets the gentle prompt, and its button opens the account panel', () => {
    setCurrent();
    render();
    expect(text('.acctxp-save-head')).toBe('Save your progress');
    expect(text('.acctxp-save-body')).not.toMatch(/[—–]/);
    const btn = ui!.container.querySelector<HTMLButtonElement>('.acctxp-save-btn')!;
    expect(btn.textContent).toBe('Create account');
    act(() => btn.click());
    expect(useGame.getState().accountPanelOpen).toBe(true);
  });
  it('a signed-in player never sees it', () => {
    useGame.setState({ account: { userId: 'u-1', email: 'kev@example.com', anonymous: false, discriminator: null } });
    setCurrent();
    render();
    expect(ui!.container.querySelector('.acctxp-save')).toBeNull();
    expect(text('.acctxp-waiting span:last-child')).toBe('New rewards are waiting in your Collection.');
  });
  it('an anonymous player who did not reach Level 2 in this game is not nagged', () => {
    setCurrent({ result: result({ before: { lifetimeXp: 300, level: 2 }, after: { lifetimeXp: 400, level: 2 }, unlockedTitles: [] }) });
    render();
    expect(ui!.container.querySelector('.acctxp-save')).toBeNull();
  });
});

describe('states and the feature flag', () => {
  it('pending, then "Progress pending. It will sync automatically." on a failure', () => {
    setCurrent({ state: 'pending', result: null });
    render();
    expect(text('.acctxp-status')).toBe('Adding Account XP');
    ui!.unmount();
    setCurrent({ state: 'retryable', result: null, error: 'timeout' });
    render();
    expect(text('.acctxp-status')).toBe('Progress pending. It will sync automatically.');
  });
  it('nothing at all while the feature is off or unknown, for a run with no XP, a rejected run, another run, or while the rank screen plays', () => {
    for (const cap of ['off', 'unknown'] as const) { setCurrent({}, cap); render(); expect(ui!.container.innerHTML, cap).toBe(''); ui!.unmount(); }
    setCurrent({ state: 'none', result: null }); render(); expect(ui!.container.innerHTML).toBe(''); ui!.unmount();
    setCurrent({ state: 'rejected', result: null }); render(); expect(ui!.container.innerHTML).toBe(''); ui!.unmount();
    setCurrent({ localKey: '999' }); render(); expect(ui!.container.innerHTML).toBe(''); ui!.unmount();
    setCurrent(); render({ active: false }); expect(ui!.container.innerHTML).toBe('');
  });
  it('no native title tooltips anywhere in the panel', () => {
    setCurrent();
    render();
    expect(ui!.container.querySelector('[title]')).toBeNull();
  });
});

describe('motion', () => {
  it('animated: the bar starts on the OLD level, sweeps, levels up, then settles; plays once', () => {
    vi.useFakeTimers();
    setCurrent();
    render({ reducedMotion: false });
    expect(text('.acctxp-level')).toBe('Lv1');
    expect(text('.acctxp-num')).toBe('100 / 250');
    expect(ui!.container.querySelector('.acctxp-waiting')).toBeNull();
    act(() => { vi.advanceTimersByTime(350); });
    const fill = ui!.container.querySelector<HTMLElement>('.acctxp-fill')!;
    expect(fill.style.transform).toBe('scaleX(1)');
    act(() => { vi.advanceTimersByTime(900); });
    expect(text('.acctxp-levelup')).toBe('Level up! Level 2');
    expect(text('.acctxp-level')).toBe('Lv2');
    act(() => { vi.advanceTimersByTime(1200); });
    expect(text('.acctxp-waiting span:last-child')).toBe('New rewards are waiting in your Collection.');
    expect(fill.style.transform).toBe('scaleX(0.3)');
    expect(wasProgressionPresented('ranked', 'run-1')).toBe(true);
    // A remount (Rewatch, a reload, a duplicate answer) settles at once: no replayed ceremony.
    ui!.unmount();
    render({ reducedMotion: false });
    expect(text('.acctxp-waiting span:last-child')).toBe('New rewards are waiting in your Collection.');
    expect(ui!.container.querySelector('.acctxp.animated')).toBeNull();
  });
  it('reduced motion: the final state at once, no transition', () => {
    setCurrent();
    render({ reducedMotion: true });
    expect(ui!.container.querySelector('.acctxp.animated')).toBeNull();
    expect(ui!.container.querySelector<HTMLElement>('.acctxp-fill')!.style.transition).toBe('none');
    expect(text('.acctxp-level')).toBe('Lv2');
  });
});

describe('achievements, titles and crates wait in the Collection (owner 2026-09-28: "the end game screen here is full of stuff")', () => {
  it('no achievement rows, no title box, no crate row: one line points to the Collection; the headline still counts achievement XP', () => {
    useProgression.setState({ cratesCapability: 'on' });
    setCurrent({ result: result({ achievements: ['career.games.1', 'ranked.first_win'], achievementXp: 125, after: { lifetimeXp: 450, level: 2 }, crateIds: ['c-2'], cratesAwarded: 1 }) });
    render();
    expect(text('.acctxp-total')).toBe('+350 XP');
    expect(ui!.container.querySelector('.acctxp-ach')).toBeNull();
    expect(ui!.container.querySelector('.acctxp-titlereveal')).toBeNull();
    expect(ui!.container.querySelector('.acctxp-crates')).toBeNull();
    expect(text('.acctxp-waiting span:last-child')).toBe('New rewards are waiting in your Collection.');
    expect(text('.acctxp-levelup')).toBe('Level up! Level 2'); // the level-up moment stays
  });
  it('a game that earned nothing new: no pointer line', () => {
    setCurrent({ result: result({ unlockedTitles: [], before: { lifetimeXp: 300, level: 2 }, after: { lifetimeXp: 400, level: 2 } }) });
    render();
    expect(ui!.container.querySelector('.acctxp-waiting')).toBeNull();
  });
  it('the line waits for the bar to settle when animated', () => {
    vi.useFakeTimers();
    setCurrent({ result: result({ achievements: ['career.games.1'], achievementXp: 25 }) });
    render({ reducedMotion: false });
    expect(ui!.container.querySelector('.acctxp-waiting')).toBeNull();
    act(() => { vi.advanceTimersByTime(5000); });
    expect(ui!.container.querySelector('.acctxp-waiting')).not.toBeNull();
  });
});

describe('Aether earned (Aether + Crate Shop, Task 8)', () => {
  const aetherOf = (a: { base: number; placement: number; total: number } | null, over: Partial<ProgressionResult> = {}): Partial<CurrentRunProgression> =>
    ({ result: result({ aether: a, ...over }) });
  it('shows Aether earned: the headline, Played, and the placement bonus', () => {
    setCurrent(aetherOf({ base: 50, placement: 140, total: 190 }));
    render();
    expect(text('.acctxp-aether')).toContain('+190 Aether');
    expect(all('.acctxp-aether .acctxp-line')).toEqual(['Played+50', '1st place+140']);
    expect(ui!.container.querySelector('[aria-label="Aether earned"]')).not.toBeNull();
  });
  it('no Aether block when off', () => {
    setCurrent(aetherOf(null));
    render();
    expect(ui!.container.querySelector('[aria-label="Aether earned"]')).toBeNull();
    expect(ui!.container.querySelector('.acctxp-aether')).toBeNull();
  });
  it('a zero total (Practice / Tutorial with Aether on) renders nothing', () => {
    setCurrent(aetherOf({ base: 0, placement: 0, total: 0 }, { mode: 'practice', placement: null }), 'on');
    render();
    expect(ui!.container.querySelector('.acctxp-aether')).toBeNull();
  });
  it('a placement with a zero bonus (8th) shows only Played', () => {
    setCurrent(aetherOf({ base: 50, placement: 0, total: 50 }, { placement: 8 }));
    render();
    expect(text('.acctxp-aether')).toContain('+50 Aether');
    expect(all('.acctxp-aether .acctxp-line')).toEqual(['Played+50']);
  });
  it('Versus labels the bonus "Win", not "1st place"', () => {
    setCurrent(aetherOf({ base: 25, placement: 45, total: 70 }, { mode: 'versus', placement: 1 }));
    render();
    expect(all('.acctxp-aether .acctxp-line')).toEqual(['Played+25', 'Win+45']);
  });
  // Owner 2026-12-01: "lets make spectating a game award the spectator with 100 aether. 100 aether bonus if the player
  // comes in first" (R-PROG-SPECTATE-AETHER-01). A watch result has no placement of its own.
  it('a watched ranked game reads "Watched to the end", and "Player finished 1st" when the bonus paid', () => {
    setCurrent(aetherOf({ base: 100, placement: 100, total: 200 }, { mode: 'spectate', runId: 'watch:lobby:run-1', placement: null }));
    render();
    expect(text('.acctxp-aether')).toContain('+200 Aether');
    expect(all('.acctxp-aether .acctxp-line')).toEqual(['Watched to the end+100', 'Player finished 1st+100']);
  });
  it('a watched ranked game the player did not win shows only the watch line', () => {
    setCurrent(aetherOf({ base: 100, placement: 0, total: 100 }, { mode: 'spectate', runId: 'watch:lobby:run-1', placement: null }));
    render();
    expect(all('.acctxp-aether .acctxp-line')).toEqual(['Watched to the end+100']);
  });
  it('no native title tooltips, no em dashes', () => {
    setCurrent(aetherOf({ base: 50, placement: 80, total: 130 }, { placement: 2 }));
    render();
    expect(ui!.container.querySelector('.acctxp-aether [title]')).toBeNull();
    expect(text('.acctxp-aether')).not.toMatch(/[—–]/);
    expect(all('.acctxp-aether .acctxp-line')[1]).toBe('2nd place+80');
  });
});

describe('Aether format helpers', () => {
  it('aetherText and placeOrdinal', () => {
    expect(aetherText(190)).toBe('+190 Aether');
    expect([1, 2, 3, 4, 5, 6, 7, 8].map(placeOrdinal)).toEqual(['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th']);
  });
  it('aetherLines: the flat part always, the result part only when it paid', () => {
    expect(aetherLines({ mode: 'ranked', placement: 3 }, { base: 250, placement: 225 }).map((l) => l.label)).toEqual(['Played', '3rd place']);
    expect(aetherLines({ mode: 'ranked', placement: 8 }, { base: 250, placement: 0 }).map((l) => l.label)).toEqual(['Played']);
    expect(aetherLines({ mode: 'versus', placement: 1 }, { base: 125, placement: 225 }).map((l) => l.label)).toEqual(['Played', 'Win']);
    expect(aetherLines({ mode: 'spectate', placement: null }, { base: 100, placement: 100 })).toEqual([
      { key: 'base', label: 'Watched to the end', aether: 100 }, { key: 'result', label: 'Player finished 1st', aether: 100 },
    ]);
    expect(aetherLines({ mode: 'spectate', placement: null }, { base: 100, placement: 0 }).map((l) => l.label)).toEqual(['Watched to the end']);
  });
});

// Owner 2026-12-07: "make the aether gain its own beat in the placement reveal. lets shift to three columns" (R-POSTGAME-02).
describe('the Aether plate (the post-game screen\'s third column)', () => {
  const paid = (over: Partial<ProgressionResult> = {}): Partial<CurrentRunProgression> =>
    ({ result: result({ aether: { base: 250, placement: 700, total: 950 }, aetherBalance: 12950, ...over }) });
  const plate = (props: Partial<Parameters<typeof AetherPostgame>[0]> = {}): Mounted => (ui = mount(<AetherPostgame localKey="42" active reducedMotion {...props} />));

  it('the XP panel leaves the Aether out when the screen gives it its own plate, and says when its own sequence is over', () => {
    setCurrent(paid());
    const onDone = vi.fn();
    render({ aether: 'separate', onDone });
    expect(ui!.container.querySelector('.acctxp-aether')).toBeNull();
    expect(ui!.container.querySelector('[aria-label="Aether earned"]')).toBeNull();
    expect(all('.acctxp-line')).toEqual(['Game complete+100 XP', 'Top 4+40 XP', 'First place+60 XP', 'Comeback+25 XP']);
    expect(onDone).toHaveBeenCalledTimes(1);
  });
  it('shows the total, each line and the new balance', () => {
    setCurrent(paid());
    plate();
    expect(ui!.container.querySelector('section.acctxp-ae[aria-label="Aether earned"]')).not.toBeNull();
    expect(text('.acctxp-eyebrow')).toBe('Aether');
    expect(text('.acctxp-ae-total')).toBe('+950');
    expect(ui!.container.querySelector('.acctxp-ae-total')!.getAttribute('aria-label')).toBe('+950 Aether');
    expect(all('.acctxp-ae .acctxp-line')).toEqual(['Played+250', '1st place+700']);
    expect(text('.acctxp-ae-balance')).toBe('Balance12,950');
    expect(ui!.container.querySelector('.acctxp-ae [title]')).toBeNull();
    expect(text('.acctxp-ae')).not.toMatch(/[\u2014\u2013]/);
  });
  it('waits its turn, and shows nothing for a game that paid no Aether or has not settled', () => {
    setCurrent(paid());
    plate({ active: false });
    expect(ui!.container.querySelector('.acctxp-ae')).toBeNull();
    ui!.unmount();
    setCurrent({ result: result({ aether: { base: 0, placement: 0, total: 0 }, mode: 'practice', placement: null }) });
    plate();
    expect(ui!.container.querySelector('.acctxp-ae')).toBeNull();
    ui!.unmount();
    setCurrent({ state: 'pending', result: null });
    plate();
    expect(ui!.container.querySelector('.acctxp-ae')).toBeNull();
  });
  it('an older server with no balance in its answer: the plate has no balance row', () => {
    setCurrent(paid({ aetherBalance: null }));
    plate();
    expect(ui!.container.querySelector('.acctxp-ae-balance')).toBeNull();
    expect(text('.acctxp-ae-total')).toBe('+950');
  });
  it('plays once: lines, then the total, then the balance; a return shows it settled', () => {
    vi.useFakeTimers();
    setCurrent(paid());
    plate({ reducedMotion: false });
    const cls = (): string => ui!.container.querySelector('.acctxp-ae')!.className;
    expect(cls()).toContain('animated');
    expect(cls()).toContain('ae-lines');
    act(() => { vi.advanceTimersByTime(450); });
    expect(cls()).toContain('ae-total');
    act(() => { vi.advanceTimersByTime(500); });
    expect(cls()).toContain('ae-done');
    ui!.unmount();
    plate({ reducedMotion: false });
    expect(cls()).not.toContain('animated');
    expect(cls()).toContain('ae-done');
  });
});
