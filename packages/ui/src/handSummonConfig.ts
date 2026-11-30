/**
 * The SUMMONED-FROM-HAND look (R-HANDSUMMON-FX-01, R-HANDSUMMON-BEAT-01): every timing and size of the effect.
 *
 * History: owner asks 2026-10-23 ("put the hand summon options in a tuner for me", then "use the lift and land
 * animation, but smooth it out"), then 2026-11-30: "the summon from hand animation also needs to be fixed up and
 * cleaned up. it should have its own beat in combat and be very clean when it triggers", and after the first rebuild:
 * "it is rushed and kinda janky". So: the hand card's fire pose holds while a card-shaped light peels off it, travels
 * on one eased path and lands as the token with a pop (`handSummonScene.ts`). The owner's 2026-10-23 forming curve
 * (`formFrom` 0.9, `overshoot` 1.05) gave way to the landing pop the critic asked for; the stagger is unchanged.
 *
 * Read LIVE by `handSummonFx.ts` at every launch, so a tuner change applies to the very next summon (no reload).
 * Dev-persisted under `ascent.handSummon`; production always uses DEFAULTS, so the baked look only moves when the
 * owner's copied values are pasted in here.
 */
export interface HandSummonConfig {
  /** The hand card's FIRE POSE: how long it takes to rise (ms), then to settle back (ms). */
  ackMs: number;
  ackBackMs: number;
  /** How far it rises toward the board (px at 1080p) and how much it swells (×). The foe's face-down card swells more
   *  (`foeScale`), so the source reads at its size. */
  ackLiftPx: number;
  ackScale: number;
  foeScale: number;
  /** The rim flash round the hand card at the top of the pose (opacity, 0 hides). */
  rimFlash: number;
  /** When the card-shaped light peels off the hand card's edge (ms after the beat starts), and how long it travels to
   *  the slot (ms). The minion lands the moment it arrives. */
  departAt: number;
  travelMs: number;
  /** How far the path bows sideways (share of the distance). */
  arc: number;
  /** The travelling light's size (× the shape it morphs between: the hand card, then the token). */
  carrierSize: number;
  /** How long the neighbours take to make room (ms). The slide ENDS as the light arrives. */
  slideMs: number;
  /** The landing pop: its length (ms), the scale it lands at, the dip it settles through (×), and how far it drops (px). */
  settleMs: number;
  popScale: number;
  popDip: number;
  dropPx: number;
  /** The landing: the token-sized bloom and the ground ring (opacity, 0 hides), sparks and dust puffs (counts; always 0
   *  on phones). */
  landGlow: number;
  landWave: number;
  landSparks: number;
  landDust: number;
  /** The summon sound on the landing (1 on, 0 off). */
  sound: number;
  /** Between several minions summoned on one frame (ms). In combat each hand summon is its own beat, so this only
   *  shows in the Shop. */
  staggerMs: number;
}

const DEFAULTS: HandSummonConfig = {
  // Owner 2026-11-30 on the first rebuild: "it is rushed and kinda janky". So the beat has room (about 1 s): the pose
  // holds before anything leaves, the card travels at a pace the eye follows, and the landing settles.
  ackMs: 170,
  ackBackMs: 380,
  ackLiftPx: 16,
  ackScale: 1.06,
  foeScale: 1.3,
  rimFlash: 1,
  departAt: 270,
  travelMs: 430,
  arc: 0,
  carrierSize: 1,
  slideMs: 300,
  settleMs: 300,
  popScale: 1.12,
  popDip: 0.97,
  dropPx: 3,
  landGlow: 1,
  landWave: 0.85,
  landSparks: 8,
  landDust: 6,
  sound: 1,
  staggerMs: 90,
};
export { DEFAULTS as HAND_SUMMON_DEFAULTS };

/** The most sparks / dust puffs a scene is built with (the tuner's ceiling: a scene never grows after it is built). */
export const HAND_SUMMON_MAX_SPARKS = 12;
export const HAND_SUMMON_MAX_DUST = 10;

type NumKey = keyof HandSummonConfig;
export const HAND_SUMMON_RANGES: Record<NumKey, [number, number, number]> = {
  ackMs: [40, 400, 10],
  ackBackMs: [80, 800, 10],
  ackLiftPx: [0, 40, 1],
  ackScale: [1, 1.2, 0.005],
  foeScale: [1, 1.6, 0.02],
  rimFlash: [0, 1, 0.05],
  departAt: [0, 500, 10],
  travelMs: [120, 900, 10],
  arc: [-0.4, 0.4, 0.02],
  carrierSize: [0.5, 1.5, 0.05],
  slideMs: [40, 300, 10],
  settleMs: [120, 600, 10],
  popScale: [1, 1.3, 0.01],
  popDip: [0.85, 1, 0.01],
  dropPx: [0, 12, 1],
  landGlow: [0, 1, 0.05],
  landWave: [0, 1, 0.05],
  landSparks: [0, HAND_SUMMON_MAX_SPARKS, 1],
  landDust: [0, HAND_SUMMON_MAX_DUST, 1],
  sound: [0, 1, 1],
  staggerMs: [0, 400, 10],
};

const KEY = 'ascent.handSummon';

function load(): HandSummonConfig {
  if (!import.meta.env.DEV || typeof localStorage === 'undefined') return { ...DEFAULTS };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    const out: HandSummonConfig = { ...DEFAULTS };
    for (const k of Object.keys(HAND_SUMMON_RANGES) as NumKey[]) if (typeof saved[k] === 'number') out[k] = saved[k] as number;
    return out;
  } catch {
    return { ...DEFAULTS };
  }
}
let cfg: HandSummonConfig = load();

function save(): void {
  if (!import.meta.env.DEV) return;
  try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { /* storage blocked: this session only */ }
}

export function getHandSummonConfig(): HandSummonConfig { return cfg; }
export function setHandSummonValue(key: NumKey, value: number): void { cfg = { ...cfg, [key]: value }; save(); }
export function resetHandSummonConfig(): void {
  cfg = { ...DEFAULTS };
  if (!import.meta.env.DEV) return;
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

// ── the timeline (pure; the effect, the combat clock and the tests all read these) ──────────────────────────────

/** When the light arrives and the minion starts to form (1x ms after the beat starts). */
export function handSummonLandAt(c: HandSummonConfig = cfg): number {
  return c.departAt + c.travelMs;
}
/** How long (1x ms) one hand summon runs, from the hand card's pose to a settled minion. */
export function handSummonDurationMs(c: HandSummonConfig = cfg): number {
  return Math.max(Math.max(c.ackMs, c.departAt + 60) + c.ackBackMs, handSummonLandAt(c) + c.settleMs);
}
/** How long the landing's ring, sparks and dust outlive the landing (1x ms). The picture is gone by `landAt` + this. */
export const HAND_SUMMON_LAND_TAIL_MS = 420;

/**
 * THE COMBAT BEAT (R-HANDSUMMON-BEAT-01). A hold is the wait BEFORE the next beat shows (`choreo/clock.ts`), so:
 *  - `HAND_SUMMON_LEAD_MS` is the least a hand summon waits after the beat before it (the death, the Echo's summons,
 *    the Rise return), so that beat reads first;
 *  - `handSummonBeatMs()` is how long the hand-summon beat itself holds the screen: exactly the effect, from the
 *    hand card's pose to the minion at rest. No padding: the ring and dust that outlive it play under the next
 *    swing's wind-up, and nothing resolves over them.
 */
// Long enough for the Rise return before it to finish its re-entry (`.unit.reborn`, 0.4 s): at 300 the new beat cut it
// short and the risen minion snapped about 10 px into place (round 4 capture, frame 12).
export const HAND_SUMMON_LEAD_MS = 460;
export function handSummonBeatMs(c: HandSummonConfig = cfg): number {
  return handSummonDurationMs(c);
}
