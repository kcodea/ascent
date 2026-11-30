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
  /** The hand card's FIRE POSE: how long it takes to rise (ms; its glow flares at the top), and how long it takes to
   *  drop back once the minion has landed (ms). It HOLDS in between, until the impact. */
  ackMs: number;
  ackBackMs: number;
  /** How far it rises toward the board (px at 1080p) and how much it swells (×). The foe's face-down card swells more
   *  (`foeScale`, then settles to `foeHold`), so the source reads at its small size. */
  ackLiftPx: number;
  ackScale: number;
  foeScale: number;
  foeHold: number;
  /** The glow hugging the hand card at the top of its pose (opacity, 0 hides). */
  rimFlash: number;
  /** When the card-shaped light starts its throw (ms after the beat starts; it peels off `peelMs` before), and how
   *  long the throw takes (ms). The minion lands the moment it arrives. */
  peelMs: number;
  departAt: number;
  travelMs: number;
  /** How far the throw bows sideways (px). */
  arcPx: number;
  /** The travelling light's size (× the card and token shapes it morphs between). */
  carrierSize: number;
  /** How long the neighbours take to make room (ms). The slide ends on the impact frame. */
  slideMs: number;
  /** The landing pop: how long it takes (ms); the size it is cut in at, the peak, the dip (×); how far it drops (px);
   *  and how far the neighbours are nudged away by the impact (px). */
  settleMs: number;
  popFrom: number;
  popScale: number;
  popDip: number;
  dropPx: number;
  nudgePx: number;
  /** The landing: the flash and rays, the ground rings (opacity, 0 hides), sparks and dust puffs (counts; always 0 on
   *  phones). */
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
  // Round 5 (owner: "a 6/10, please clean it up and make it a AAA experience"; a critic's frame-by-frame review): one
  // continuous throw, no hover and no empty ring waiting; a real impact; the beat about 0.9 s with nothing idle.
  ackMs: 130,
  ackBackMs: 140,
  ackLiftPx: 16,
  ackScale: 1.06,
  foeScale: 1.3,
  foeHold: 1.15,
  rimFlash: 1,
  peelMs: 50,
  departAt: 210,
  travelMs: 280,
  arcPx: 24,
  carrierSize: 1,
  slideMs: 180,
  settleMs: 200,
  popFrom: 0.9,
  popScale: 1.12,
  popDip: 0.96,
  dropPx: 3,
  nudgePx: 3,
  landGlow: 1,
  landWave: 1,
  landSparks: 12,
  landDust: 4,
  sound: 1,
  staggerMs: 90,
};
export { DEFAULTS as HAND_SUMMON_DEFAULTS };

/** The most sparks / dust puffs a scene is built with (the tuner's ceiling: a scene never grows after it is built). */
export const HAND_SUMMON_MAX_SPARKS = 12;
export const HAND_SUMMON_MAX_DUST = 6;

type NumKey = keyof HandSummonConfig;
export const HAND_SUMMON_RANGES: Record<NumKey, [number, number, number]> = {
  ackMs: [40, 400, 10],
  ackBackMs: [40, 600, 10],
  ackLiftPx: [0, 40, 1],
  ackScale: [1, 1.2, 0.005],
  foeScale: [1, 1.6, 0.02],
  foeHold: [1, 1.5, 0.01],
  rimFlash: [0, 1, 0.05],
  peelMs: [16, 200, 2],
  departAt: [60, 500, 10],
  travelMs: [120, 900, 10],
  arcPx: [-60, 60, 2],
  carrierSize: [0.5, 1.5, 0.05],
  slideMs: [40, 400, 10],
  settleMs: [80, 600, 10],
  popFrom: [0.6, 1, 0.01],
  popScale: [1, 1.3, 0.01],
  popDip: [0.85, 1, 0.01],
  dropPx: [0, 12, 1],
  nudgePx: [0, 10, 1],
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
  return handSummonLandAt(c) + Math.max(c.settleMs, c.ackBackMs);
}
/** How long the landing's rings, sparks and dust outlive the landing (1x ms). The picture is gone by `landAt` + this. */
export const HAND_SUMMON_LAND_TAIL_MS = 480;

/**
 * THE COMBAT BEAT (R-HANDSUMMON-BEAT-01). A hold is the wait BEFORE the next beat shows (`choreo/clock.ts`), so:
 *  - `HAND_SUMMON_LEAD_MS` is the least a hand summon waits after the beat before it (the death, the Echo's summons,
 *    the Rise return), so that beat reads first;
 *  - `handSummonBeatMs()` is how long the hand-summon beat itself holds the screen: the effect until the minion is at
 *    rest. The rings, sparks and dust that outlive it play on the board under the next swing's wind-up, and nothing
 *    resolves over them.
 */
// Long enough for the Rise return before it to finish its re-entry (`.unit.reborn`, 0.4 s): at 300 the new beat cut it
// short and the risen minion snapped about 10 px into place (round 4 capture, frame 12).
export const HAND_SUMMON_LEAD_MS = 460;
export function handSummonBeatMs(c: HandSummonConfig = cfg): number {
  return handSummonDurationMs(c);
}
