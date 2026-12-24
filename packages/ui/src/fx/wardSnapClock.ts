/**
 * WARD APPLIED AND WARD BROKEN: the timing (R-FX-WARD-SNAP-01), ms at 1x. The owner's pick of the concept page, "Twin Shot, one
 * big move": "that ward animation looks great". Shared by the launch code, the sounds, the beat clock and the drawing, so they can never drift.
 */
export type WardSnapMode = 'gain' | 'rim' | 'break' | 'shots';

// ── a Ward arriving ─────────────────────────────────────────────────────────────────────────────────────────────────
/** The light reaches the chest, and the shield starts to grow out of it with its ring already on the edge. */
export const WARD_HIT_MS = 88;
/** Shield and ring are at their biggest, too big for the minion... */
export const WARD_GROWN_MS = WARD_HIT_MS + 290;
/** ...they hang for a blink... */
export const WARD_DROP_MS = WARD_GROWN_MS + 62;
/** ...and slam down into place under a white flash. The card's own Ward takes over on this frame, hidden by the flash. */
export const WARD_SEAT_MS = WARD_DROP_MS + 55;
/** The flash eases out over this long: it never drops in one frame. */
export const WARD_GLARE_MS = 318;
/** One soft wave of light rolls off it under the cards for this long. */
export const WARD_AURA_MS = 500;
export const WARD_GAIN_END_MS = WARD_SEAT_MS + WARD_AURA_MS + 5;

// ── a Ward a minion gives itself (R-FX-WARD-OWN-01, the concept page's "Round the Rim") ──────────────────────────────
/** Two small lights leave the foot of the card and meet at its top, the glass filling in behind them. */
export const WARD_RIM_MEET_MS = 290;
/** The glass has settled into the card's own Ward, which takes over on this frame. */
export const WARD_RIM_SEAT_MS = WARD_RIM_MEET_MS + 50;
/** One faint glint from the moment they meet. */
export const WARD_RIM_GLINT_MS = 220;
export const WARD_RIM_END_MS = WARD_RIM_MEET_MS + WARD_RIM_GLINT_MS;

/** When the card's own Ward takes over from an arrival. */
export const wardSeatMs = (mode: WardSnapMode): number => (mode === 'rim' ? WARD_RIM_SEAT_MS : WARD_SEAT_MS);

// ── the two shots that carry a given Ward ───────────────────────────────────────────────────────────────────────────
/** Light gathers in the giver, then the shots leave... */
export const WARD_GATHER_MS = 200;
/** ...and meet in the receiver's chest. */
export const WARD_TRAVEL_MS = 360;
export const WARD_MEET_MS = WARD_GATHER_MS + WARD_TRAVEL_MS;
/** When the arrival starts: its light falls for the shots' last stretch, so the two meet on one frame. */
export const WARD_SHOTS_ARRIVE_MS = WARD_MEET_MS - WARD_HIT_MS;
/** The magic they shed drifts and dies where it was dropped, the last of it this long after they leave. */
export const WARD_SHOTS_END_MS = WARD_GATHER_MS + 1020;
/** Several minions warded at once start one after another by this much. */
export const WARD_STAGGER_MS = 85;

// ── a Ward breaking ─────────────────────────────────────────────────────────────────────────────────────────────────
/** The shell holds, white hot where the blow landed, before it bursts. */
export const WARD_BREAK_HOLD_MS = 45;
export const WARD_BREAK_END_MS = WARD_BREAK_HOLD_MS + 520;

/** A Ward gained on one beat and broken on the next is given this long to form first (R-FX-WARD-GAIN-THEN-BREAK-01). */
export const WARD_FORM_READ_MS = WARD_SEAT_MS + 60;

export const wardSnapEndMs = (mode: WardSnapMode): number => (mode === 'gain' ? WARD_GAIN_END_MS : mode === 'rim' ? WARD_RIM_END_MS : mode === 'break' ? WARD_BREAK_END_MS : WARD_SHOTS_END_MS);
