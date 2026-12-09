/**
 * The shop Refresh COOLDOWN (R-REFRESH-COOLDOWN-01, owner 2026-12-09): the Refresh button rolls at most once every
 * `REFRESH_COOLDOWN_MS`. Without it a held Enter or a fast clicker spends a whole turn's Gold in well under a second.
 *
 * 600 ms is about one full Refresh deal (shopDeal.ts: 626 ms for one card), so a roll is roughly "seen" before the
 * next one can replace it. The number is a rule of its own, not derived from the deal: retuning the deal in the Shop
 * Deal tuner does not move it.
 *
 * A press inside the cooldown does nothing at all: no roll, no Gold spent, no press effect. It is not queued.
 * Presentation only: the reducer's `roll` action is untouched, so replays, bots and the Versus server are unaffected.
 */
export const REFRESH_COOLDOWN_MS = 600;

/** True when a Refresh pressed at `nowMs` may roll, given the last accepted press (`-Infinity` before the first). */
export const refreshReady = (lastMs: number, nowMs: number): boolean => nowMs - lastMs >= REFRESH_COOLDOWN_MS;
