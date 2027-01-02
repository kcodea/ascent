/**
 * WARD APPLIED AND WARD BROKEN: the timing (R-FX-WARD-SNAP-01), ms at 1x. The shots are the concept page "Twin Shot"
 * ("that ward animation looks great"); the arrival and the break are Mike's own builds of the "Ward deploy" and "Ward break" pages. Shared by the launch code, the sounds, the beat clock and the drawing, so they can never drift.
 */
export type WardSnapMode = 'gain' | 'break' | 'shots' | 'melt';

// ── a Ward arriving (Mike's build of 2027-01-01, "Swirl and tiles") ─────────────────────────────────────────────────
/** Shots that carry a Ward meet in the chest this long into its arrival. */
export const WARD_HIT_MS = 88;
/** Light spirals in and the glass fills tile by tile, growing past its size until here... */
export const WARD_GROWN_MS = 300;
/** ...it hangs for a blink... */
export const WARD_DROP_MS = 336;
/** ...and snaps down into place. The card's own Ward takes over on this frame. */
export const WARD_SEAT_MS = 400;
/** The last of its mist, its flash and the card's own settling are out by here. */
export const WARD_GAIN_END_MS = WARD_SEAT_MS + 530;

// ── a minion sold with its Ward on ──────────────────────────────────────────────────────────────────────────────────
/** The glass melts into light... */
export const WARD_MELT_MS = 300;
/** ...and streams still in the air open out again and fade. */
export const WARD_SCATTER_MS = 420;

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

// ── a Ward breaking (Mike's build of 2027-01-01, "Blown to mist") ─────────────────────────────────────────────────────────────────────────────────────────────────
/** The glass swells, white hot where the blow landed, before it bursts... */
export const WARD_BREAK_HOLD_MS = 50;
/** ...melts away over this long... */
export const WARD_MIST_MS = 220;
/** ...and this is the length its mist and motes are timed on. */
export const WARD_BURST_MS = 1000;
/** The last mote is out: they set out over the first 0.7 of the melting, and the longest lives 0.95 of the burst. */
export const WARD_BREAK_END_MS = WARD_BREAK_HOLD_MS + 1110;

/** A Ward gained on one beat and broken on the next is given this long to form first (R-FX-WARD-GAIN-THEN-BREAK-01). */
export const WARD_FORM_READ_MS = WARD_SEAT_MS + 60;

export const wardSnapEndMs = (mode: WardSnapMode): number => (mode === 'gain' ? WARD_GAIN_END_MS : mode === 'melt' ? WARD_MELT_MS : mode === 'break' ? WARD_BREAK_END_MS : WARD_SHOTS_END_MS);
