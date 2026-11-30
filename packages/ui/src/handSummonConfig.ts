/**
 * The SUMMONED-FROM-HAND look (R-HANDSUMMON-FX-01, R-HANDSUMMON-BEAT-01): every timing and size of the effect.
 *
 * History: owner asks 2026-10-23 ("put the hand summon options in a tuner for me", then "use the lift and land
 * animation, but smooth it out"), then 2026-11-30: "the summon from hand animation also needs to be fixed up and
 * cleaned up. it should have its own beat in combat and be very clean when it triggers". The 2026-11-30 pass replaced
 * the flying copy of the card with: the hand card acknowledges (a short lift), one tight streak of light travels to the
 * slot, and the minion forms there with a small landing. The values the owner tuned for how the MINION FORMS
 * (`settleMs`, `formFrom`, `overshoot`) and the stagger are unchanged.
 *
 * Read LIVE by `handSummonFx.ts` at every launch, so a tuner change applies to the very next summon (no reload).
 * Dev-persisted under `ascent.handSummon`; production always uses DEFAULTS, so the baked look only moves when the
 * owner's copied values are pasted in here.
 */
export interface HandSummonConfig {
  /** The hand card's acknowledgement: how long it takes to lift (ms), then to settle back (ms). */
  ackMs: number;
  ackBackMs: number;
  /** How far it lifts toward the board (share of its height) and how much it swells (×, the peak). */
  ackLift: number;
  ackScale: number;
  /** When the light leaves the hand card (ms after the beat starts), and how long it travels (ms). The minion starts
   *  to form the moment it arrives. */
  departAt: number;
  travelMs: number;
  /** How far the light's path bows sideways (share of the distance). */
  arc: number;
  /** The light's size (× the board card's width). */
  streakSize: number;
  /** How long the minion takes to form and settle (ms). */
  settleMs: number;
  /** The minion's size as it starts to form (×), and the slight overshoot it eases back from (×). */
  formFrom: number;
  overshoot: number;
  /** The landing: the light behind the card and the ground wave (opacity, 0 hides), sparks and dust puffs (counts;
   *  always 0 on phones). */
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
  ackMs: 110,
  ackBackMs: 260,
  ackLift: 0.085,
  ackScale: 1.045,
  departAt: 70,
  travelMs: 250,
  arc: 0,
  streakSize: 1,
  settleMs: 360,
  formFrom: 0.9,
  overshoot: 1.05,
  landGlow: 0.6,
  landWave: 0.7,
  landSparks: 7,
  landDust: 6,
  sound: 1,
  staggerMs: 90,
};
export { DEFAULTS as HAND_SUMMON_DEFAULTS };

/** The most sparks / dust puffs a scene is built with (the tuner's ceiling: a scene never grows after it is built). */
export const HAND_SUMMON_MAX_SPARKS = 14;
export const HAND_SUMMON_MAX_DUST = 10;

type NumKey = keyof HandSummonConfig;
export const HAND_SUMMON_RANGES: Record<NumKey, [number, number, number]> = {
  ackMs: [40, 300, 10],
  ackBackMs: [80, 600, 10],
  ackLift: [0, 0.3, 0.005],
  ackScale: [1, 1.2, 0.005],
  departAt: [0, 300, 10],
  travelMs: [100, 600, 10],
  arc: [-0.4, 0.4, 0.02],
  streakSize: [0.4, 2, 0.05],
  settleMs: [120, 800, 10],
  formFrom: [0.6, 1, 0.01],
  overshoot: [1, 1.15, 0.01],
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
/** How long (1x ms) one hand summon runs, from the hand card's lift to a settled minion. */
export function handSummonDurationMs(c: HandSummonConfig = cfg): number {
  return Math.max(c.ackMs + c.ackBackMs, handSummonLandAt(c) + c.settleMs);
}
/** How long the landing's light and dust outlive the landing (1x ms). The picture is gone by `landAt` + this. */
export const HAND_SUMMON_LAND_TAIL_MS = 560;

/**
 * THE COMBAT BEAT (R-HANDSUMMON-BEAT-01). A hold is the wait BEFORE the next beat shows (`choreo/clock.ts`), so:
 *  - `HAND_SUMMON_LEAD_MS` is the least a hand summon waits after the beat before it (the death, the Echo's summons,
 *    the Rise return), so that beat reads first;
 *  - `handSummonBeatMs()` is how long the hand-summon beat itself holds the screen: the whole effect plus a short
 *    breath. Nothing else resolves in that window.
 */
export const HAND_SUMMON_LEAD_MS = 300;
export const HAND_SUMMON_BREATH_MS = 60;
export function handSummonBeatMs(c: HandSummonConfig = cfg): number {
  return handSummonDurationMs(c) + HAND_SUMMON_BREATH_MS;
}
