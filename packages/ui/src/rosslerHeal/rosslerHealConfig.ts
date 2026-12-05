/**
 * ROSSLER — HANDSOME's restoration (owner 2026-12-03): every timing and size of the heal, in one table, read LIVE by
 * `rosslerHealFx.ts` at every fire (a tuner change applies to the very next heal). Dev-persisted under
 * `ascent.rosslerHeal`; production always uses DEFAULTS, so the baked look only moves when copied values are pasted in.
 *
 * The beat, ms at 1x (combat divides by the fight speed):
 *   0                the power gathers itself: a warm glow swells on his power button, a star glint turns on it
 *   departAt         a comet of gold light leaves the button for each healed ally, left to right, `staggerMs` apart
 *   + travelMs       it lands: one hot flash on the card (a few frames), a warm glow under the card that holds, a ring
 *                    at its feet, sparks off the Health badge as the number rolls back up, motes rising off its edges,
 *                    and a star WINKS at the card's top corner (the "ting" of a winning smile)
 *   + restoreMs      everything is gone: no particle outlives the beat
 */
export interface RosslerHealConfig {
  /** The power gathering itself before the release (ms), and the glow's peak (×) and opacity. */
  chargeMs: number;
  chargeScale: number;
  chargeGlow: number;
  /** When the first comet leaves (ms), the gap between allies (ms), how long each flies (ms), and how far it bows (px). */
  departAt: number;
  staggerMs: number;
  travelMs: number;
  bowPx: number;
  /** The comet's head size (×) and its trail: sparks sampled back along its own path, and how far back (ms). */
  headSize: number;
  trailCount: number;
  trailMs: number;
  /** The landing: the hot flash on the card (opacity, ms), the warm glow under the card (opacity, × the card), and how
   *  long the landing's picture lives (ms). */
  flash: number;
  flashMs: number;
  glow: number;
  glowSize: number;
  restoreMs: number;
  /** The ring at the card's feet (opacity, × the card width). */
  ring: number;
  ringSize: number;
  /** The wink: its delay after the landing (ms), size (× the card width) and opacity. */
  winkAt: number;
  winkSize: number;
  wink: number;
  /** Motes rising off the card's edges (count, rise px) and sparks off the Health badge (count). */
  motes: number;
  moteRisePx: number;
  badgeSparks: number;
  /** The sounds (1 on, 0 off). */
  sound: number;
}

const DEFAULTS: RosslerHealConfig = {
  chargeMs: 180, chargeScale: 1.9, chargeGlow: 1,
  departAt: 170, staggerMs: 90, travelMs: 280, bowPx: 80,
  headSize: 0.8, trailCount: 14, trailMs: 150,
  flash: 0.6, flashMs: 130, glow: 0.9, glowSize: 1.8, restoreMs: 760,
  ring: 0.85, ringSize: 1.35,
  winkAt: 100, winkSize: 1.05, wink: 1,
  motes: 14, moteRisePx: 110, badgeSparks: 8,
  sound: 1,
};
export const ROSSLER_HEAL_DEFAULTS: Readonly<RosslerHealConfig> = DEFAULTS;

type NumKey = keyof RosslerHealConfig;
/** [min, max, step] per dial (the tuner's sliders). */
export const ROSSLER_HEAL_RANGES: Record<NumKey, [number, number, number]> = {
  chargeMs: [0, 500, 10], chargeScale: [0.5, 2.5, 0.05], chargeGlow: [0, 1, 0.05],
  departAt: [0, 500, 10], staggerMs: [0, 300, 10], travelMs: [80, 700, 10], bowPx: [0, 240, 5],
  headSize: [0.2, 1.6, 0.02], trailCount: [0, 16, 1], trailMs: [0, 300, 10],
  flash: [0, 1, 0.05], flashMs: [40, 400, 10], glow: [0, 1, 0.05], glowSize: [0.5, 3, 0.05], restoreMs: [300, 1400, 10],
  ring: [0, 1, 0.05], ringSize: [0.5, 3, 0.05],
  winkAt: [0, 500, 10], winkSize: [0.2, 1.5, 0.02], wink: [0, 1, 0.05],
  motes: [0, 24, 1], moteRisePx: [0, 220, 5], badgeSparks: [0, 16, 1],
  sound: [0, 1, 1],
};

const KEY = 'ascent.rosslerHeal';
function load(): RosslerHealConfig {
  if (!import.meta.env.DEV || typeof localStorage === 'undefined') return { ...DEFAULTS };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    const out: RosslerHealConfig = { ...DEFAULTS };
    for (const k of Object.keys(ROSSLER_HEAL_RANGES) as NumKey[]) if (typeof saved[k] === 'number') out[k] = saved[k] as number;
    return out;
  } catch {
    return { ...DEFAULTS };
  }
}
let cfg: RosslerHealConfig = load();
function save(): void {
  if (!import.meta.env.DEV) return;
  try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { /* storage blocked: this session only */ }
}
export function getRosslerHealConfig(): RosslerHealConfig { return cfg; }
export function setRosslerHealValue(key: NumKey, value: number): void { cfg = { ...cfg, [key]: value }; save(); }
export function resetRosslerHealConfig(): void {
  cfg = { ...DEFAULTS };
  if (!import.meta.env.DEV) return;
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

/** When ally `k` (0 = the left-most healed) is restored, 1x ms after the beat starts. */
export function rosslerHealLandAt(k: number, c: RosslerHealConfig = cfg): number {
  return c.departAt + k * c.staggerMs + c.travelMs;
}
/** How long (1x ms) one fire's picture lives for `n` healed allies: nothing outlives this. */
export function rosslerHealLengthMs(n: number, c: RosslerHealConfig = cfg): number {
  return rosslerHealLandAt(Math.max(0, n - 1), c) + c.restoreMs;
}
