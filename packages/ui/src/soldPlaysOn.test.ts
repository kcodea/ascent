// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { noteShopAction, onShopAction, resetShopActionPressure, saleLeavesPlaying } from './fx/actionPressure';
import { clearShopFx, shopFxLater } from './fx/shopFxQueue';
import { anchorsForUnits } from './fx/combatAnchors';
import { forgetLandingSpots, giverRect, leftAt, leftSpotOf, noteLandingSpot, noteSoldSpot, SOLD_MS } from './landingSpot';

/** R-FX-SOLD-PLAYS-ON-01: once a minion is sold, everything it set off still plays to its end, from where it stood. */
describe('a sold minion leaves its effects playing', () => {
  beforeEach(() => { vi.useFakeTimers(); resetShopActionPressure(); clearShopFx(); forgetLandingSpots(); document.body.innerHTML = ''; });
  afterEach(() => { vi.useRealTimers(); });

  it('buy, play, sell inside a second keeps the steps the play still had to come; the next action tidies them', () => {
    const ran: string[] = [];
    noteShopAction('buy'); vi.advanceTimersByTime(200);
    noteShopAction('play'); shopFxLater(() => ran.push('second wave'), 400); shopFxLater(() => ran.push('late wave'), 900);
    vi.advanceTimersByTime(200);
    noteShopAction('sell');
    expect(saleLeavesPlaying()).toBe(true);
    vi.advanceTimersByTime(250);
    expect(ran).toEqual(['second wave']);
    noteShopAction('buy');
    vi.advanceTimersByTime(2000);
    expect(ran).toEqual(['second wave']);
  });

  it('a run of quick sales still tidies as before (R-PERF-APM-01)', () => {
    const heard: boolean[] = [], off = onShopAction((r) => heard.push(r));
    for (let i = 0; i < 4; i++) { noteShopAction('sell'); vi.advanceTimersByTime(125); }
    off();
    expect(heard).toEqual([false, false, true, true]);
    expect(saleLeavesPlaying()).toBe(false);
  });

  it('what is still to come leaves from the spot where it landed, and from its slot when it was not just played', () => {
    document.body.innerHTML = '<div class="row" data-zone="warband"><div class="card" data-uid="friend"></div></div>';
    const friend = document.querySelector('.card')!;
    friend.getBoundingClientRect = () => new DOMRect(500, 400, 100, 130);
    noteLandingSpot('a', { x: 300, y: 460, fx: 300, fy: 450 }, 40);
    noteSoldSpot('a', { x: 340, y: 500, w: 100 });
    noteSoldSpot('b', { x: 700, y: 460, w: 100 });
    expect(leftSpotOf('a', null)).toMatchObject({ x: 300, y: 460 });
    const r = giverRect('b', null)!;
    expect(r.left + r.width / 2).toBe(700);
    expect(leftAt(new Map()).get('b')).toMatchObject({ x: 700, w: 100 });
    expect(anchorsForUnits('a', 'friend')?.source).toMatchObject({ x: 300, y: 460 });
    const later = performance.now() + SOLD_MS + 1, clock = vi.spyOn(performance, 'now').mockReturnValue(later);
    expect(giverRect('b', null)).toBeNull();
    expect(anchorsForUnits('a', 'friend')).toBeNull();
    clock.mockRestore();
  });
});
