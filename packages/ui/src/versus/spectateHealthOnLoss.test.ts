// @vitest-environment jsdom
/**
 * R-SPECTATE-HEALTH-LOSS-01 (owner report 2026-12-03: "when spectating, when the player loses, the health doesnt update
 * for a few seconds. please fix that.").
 *
 * The watched player's Health and Armor drop on their own strike's impact (`settleCombat`). The watch screen swallows that
 * dispatch, so its pill only moved when the player's SETTLED frame arrived, which follows the player's clock (their combat
 * speed, their attack style, the idle-time publish), not the replay on the spectator's screen. A spectator whose strike
 * landed first sat on the old Health for seconds. A win never waited (the foe's drop is presented locally).
 *
 * Pinned: on this screen's impact the pill shows the pools the settle will leave, read off the fight result the screen
 * already holds; the player's settled frame then lands on the same numbers (no second jump); a settled frame that arrives
 * BEFORE the impact still waits for it (R-SPECTATE-STRIKE-01); a win leaves the watched player's own pools alone.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CombatResult } from '@game/core';
import { createLobbyRun, playerLossDamage, type RunState } from '@game/sim';

vi.hoisted(() => { HTMLCanvasElement.prototype.getContext = (() => null) as unknown as HTMLCanvasElement['getContext']; });

const sp = await import('./spectate');
const sv = await import('./spectatorView');
const { useGame } = await import('../store');
const { settledVitals } = await import('../heroBlast/heroStrikeDamage');

const GAME = 'g-loss';
const base = createLobbyRun(5151, 'warden');

/** The watched player's run in a fight they lose (or win), before its settle, as their client holds it. */
function inFight(result: 'lose' | 'win'): RunState {
  const fight = { result, playerDamage: 20, enemyDamage: 6, events: [], initial: { player: [], enemy: [] } } as unknown as CombatResult;
  return { ...base, phase: 'combat', combatSettled: false, resolve: 30, armor: 2, lastCombat: fight } as RunState;
}
/** The player's settle, as their reducer leaves the run (the pools only; that is all this screen is asked about). */
const settle = (r: RunState): RunState => ({ ...r, ...settledVitals(r), combatSettled: true });

let pub = sv.newPublisher('p1', 100);
/** A real projected frame off the player's run, over the wire (JSON), as the live publisher sends it. */
function frame(run: RunState, key = false): unknown {
  const msg = sv.nextSpectatorMessage(pub, run, run.wave, key)!;
  const fight = key && run.phase === 'combat' ? run.lastCombat : undefined;
  return JSON.parse(JSON.stringify({ ...msg, m: GAME, ...(fight ? { fight } : {}) }));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => { f(0); return 0; });
  vi.stubGlobal('cancelAnimationFrame', () => undefined);
  sp.installSpectateIo({ latestFrames: vi.fn(async () => []), requestKey: vi.fn(), loadRounds: vi.fn(), lobbyFor: vi.fn(() => undefined) });
  pub = sv.newPublisher('p1', 100);
  sp.liveSync(GAME);
});
afterEach(() => {
  sp.liveSync(null);
  sp.resetSpectate();
  sp.installSpectateIo(null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('R-SPECTATE-HEALTH-LOSS-01: the watched player\'s Health drops on the spectator\'s own blow', () => {
  it('a loss: Health and Armor drop at the impact, before the player\'s settled frame arrives, and that frame lands on the same numbers', () => {
    const fighting = inFight('lose');
    const after = settle(fighting);
    const dmg = playerLossDamage(fighting.lobby!, fighting.lastCombat!);
    expect(dmg).toBeGreaterThan(fighting.armor); // the blow goes through Armor into Health
    expect(after.armor).toBe(0);
    expect(after.resolve).toBe(30 - (dmg - 2));

    sp.receiveSpectate(frame(fighting, true));
    const onScreen = useGame.getState().run;
    expect(onScreen.runId).toBe(`spectate:${GAME}:p1`);
    expect(onScreen.phase).toBe('combat');
    expect(onScreen.resolve).toBe(30);
    expect(onScreen.armor).toBe(2);

    // This screen's replay ends and its strike lands. The player's settle has not reached it yet.
    sp.spectatorStrikeStarted();
    sp.spectatorStrikeLanded();
    const hit = useGame.getState().run;
    expect(hit.resolve).toBe(after.resolve);
    expect(hit.armor).toBe(after.armor);
    expect(hit.lastCombat).toBe(onScreen.lastCombat); // the same fight: the replay on screen never restarts

    // Seconds later the player's own settled frame arrives: the same numbers, nothing jumps.
    vi.advanceTimersByTime(3000);
    sp.receiveSpectate(frame(after));
    const settled = useGame.getState().run;
    expect(settled.combatSettled).toBe(true);
    expect(settled.resolve).toBe(after.resolve);
    expect(settled.armor).toBe(after.armor);
  });

  it('a settled frame that arrives before this screen\'s blow still waits for it (R-SPECTATE-STRIKE-01)', () => {
    const fighting = inFight('lose');
    const after = settle(fighting);
    sp.receiveSpectate(frame(fighting, true));
    sp.receiveSpectate(frame(after));
    expect(useGame.getState().run.resolve).toBe(30);
    expect(useGame.getState().run.armor).toBe(2);
    sp.spectatorStrikeStarted();
    sp.spectatorStrikeLanded();
    expect(useGame.getState().run.resolve).toBe(after.resolve);
    expect(useGame.getState().run.armor).toBe(0);
  });

  it('a win leaves the watched player\'s own Health and Armor as they were', () => {
    sp.receiveSpectate(frame(inFight('win'), true));
    sp.spectatorStrikeStarted();
    sp.spectatorStrikeLanded();
    expect(useGame.getState().run.resolve).toBe(30);
    expect(useGame.getState().run.armor).toBe(2);
  });

  it('settledVitals mirrors the settle: invulnerable Practice takes nothing; Versus lands the resolver\'s pools', () => {
    const lose = inFight('lose');
    expect(settledVitals({ ...lose, mode: 'practice', practiceConfig: undefined })).toEqual({ resolve: 30, armor: 2 });
    const vs = { ...lose, mode: 'versus', lobby: undefined, lastCombat: { ...lose.lastCombat!, versusVitals: { health: 21, armor: 0 } } } as unknown as RunState;
    expect(settledVitals(vs)).toEqual({ resolve: 21, armor: 0 });
  });
});
