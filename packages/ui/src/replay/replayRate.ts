/**
 * THE REPLAY SPEED, WHERE THE FIGHT AND ITS EFFECTS READ IT (owner 2026-12-17: "can we add .25x speed to replays?";
 * R-REPLAY-SPEED-01).
 *
 * The replay clock always honoured the speed menu, but a fight ran at the viewer's own combat speed and its effects at
 * normal speed, so a slowed replay slowed only the Shop. Both now follow the menu. A tiny module of its own so the FX
 * runtime never imports the replay player.
 */

/** The speeds the menu offers. */
export const REPLAY_SPEEDS = [0.25, 0.5, 1, 1.5, 2, 3, 5] as const;
export const MIN_REPLAY_SPEED = 0.25;
export const MAX_REPLAY_SPEED = 5;

export const clampReplaySpeed = (v: number): number => Math.max(MIN_REPLAY_SPEED, Math.min(MAX_REPLAY_SPEED, v));

/** A replayed fight's speed: the viewer's own combat speed times the menu, never past the game's 5x cap. */
export function replayFightSpeed(own: number, rate: number): number {
  return rate === 1 ? own : Math.min(5, own * rate);
}

let slow = 1;
/** The rate effects play at: the replay's speed while it is below 1, else 1 (a fast replay keeps effects as authored). */
export const fxSlowRate = (): number => slow;
export function setFxSlowRate(replaySpeed: number): void {
  slow = Number.isFinite(replaySpeed) && replaySpeed > 0 ? Math.min(1, replaySpeed) : 1;
}

let hushed = false;
/** True while a replay's handle is dragged: every moment it passes would otherwise play its own sound (R-REPLAY-SCRUB-01). */
export const scrubHushed = (): boolean => hushed;
export const setScrubHush = (on: boolean): void => { hushed = on; };
