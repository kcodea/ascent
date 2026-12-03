/**
 * HIT CLATTER (R-HIT-CLATTER-01, owner 2026-11-30): how hard a struck card tumbles, how far the aftershock reaches, and
 * how long a big kill rings out before it dies. DEFAULTS is what ships; the dev "Hit Clatter" tuner may override it in
 * a DEV build only. All times are ms at 1x (every reader divides by the live combat speed).
 */
export type HitTier = 'small' | 'medium' | 'large' | 'massive';

export interface HitClatterConfig {
  /** Peak X/Y tilt (deg) at zero and at full strength. */
  tiltMin: number; tiltMax: number;
  /** Peak in-plane spin (deg) at zero and at full strength. */
  spinMin: number; spinMax: number;
  /** Ring-out length (ms) at zero and at full strength. */
  ringMin: number; ringMax: number;
  /** CSS perspective (px): smaller = a deeper tilt. */
  perspective: number;
  /** THE ROCKS. When the thrown card first lands flat (share of the ring-out), the gap to its next landing (share), how
   *  much shorter each gap is than the last (0..1), and how much smaller each rock is than the last (0..1). */
  rockFirst: number; rockGap: number; rockQuicken: number; rockFade: number;
  /** How much further the first throw tips than the rocks after it (x the tilt). */
  throwTilt: number;
  /** How far each rock slides the card along the blow (share of its height, at full strength). */
  skitter: number;
  /** A rock shorter than this (ms) is not played: the piece is at rest. Raise it to cut the fast wiggle at the end. */
  rockMinMs: number;
  /** Peak lift toward the viewer (scale) on each bounce, at full strength. */
  bounce: number;
  /** How much of the counter-blow an ATTACKER's own card reacts to (0 = no reaction at all, 1 = by the full damage it took). */
  counterShare: number;
  /** Strength of a hit a Ward absorbed. */
  blockedStrength: number;
  /** Large: the share of the hit's strength its two neighbours feel. */
  adjacentShare: number;
  /** Massive: the share the nearest card feels, how far it reaches (card widths), and its travel time (ms per width). */
  waveShare: number; waveReach: number; waveDelayMs: number;
  /** A killing blow's ring-out before the death plays (ms): at 150, at 500 and at 5,000 damage. */
  waitLarge: number; waitMassive: number; waitMax: number;
  /** Hit-effect size at 5,000 damage. */
  powerMax: number;
  /** Dust multiplier per tier (small is 1). */
  dustMedium: number; dustLarge: number; dustMassive: number;
  /** The massive hit's thud (gain) and board shake (1 on, 0 off). */
  thudGain: number; shakeOn: number;
  /** The knock-back along the blow, as a share of the card's height, at zero and at full strength; and how fast it comes home (ms). */
  knockMin: number; knockMax: number; knockMs: number;
  /** How far the card squashes flat at the instant of the hit (scale), at full strength. */
  squash: number;
  /** Large and massive: how far the struck row is kicked along the blow (stage px at full strength) and for how long (ms). */
  kickPx: number; kickMs: number;
  /** The white flash on a struck card (opacity at full strength; medium and up). */
  flashAlpha: number;
  /** The slap of the card landing flat again: loudness, and the most slaps one hit makes. */
  clackGain: number; clackMax: number;
  /** The knock layered under a medium or large hit (gain). */
  knockGain: number;
  /** The ground slam under a massive hit (size; 0 = off). */
  slamScale: number;
  /** How much harder big hits move than small ones: the motion follows strength to this power (1 = even). */
  curve: number;
  /** The dust puff as a hard-hit card slams back down (size; 0 = off). */
  puffScale: number;
  /** The smear along the blow at the instant of the hit (extra length at full strength). */
  smear: number;
  /** Size of the spark burst by hit size (the biggest is `powerMax`). */
  powerSmall: number; powerMedium: number; powerLarge: number; powerMassive: number;
  /** A massive hit's shake, thud and ground slam play at most once per this many ms (0 = every time). */
  massiveRestMs: number;
  /** The crash and rumble layered under large and massive hits (gain). */
  crashGain: number;
  /** R-HIT-OOMPH-01 (2026-12-02). A killing blow under 150 holds this long (ms, 1x) before its death plays: at 1 and at
   *  50 damage (it reaches `waitLarge` at 150). */
  lethalSmall: number; lethalMedium: number;
  /** The energy ring on a small and a medium hit (size, x the large ring; 0 = off, as before). */
  ringSmall: number; ringMedium: number;
  /** The white flash on the struck card at contact: opacity on the smallest and the biggest hit, and its length (ms). */
  hitFlashMin: number; hitFlashMax: number; hitFlashMs: number;
  /** THE SHAKE: trauma a hit adds (small, 50, 150, 500), a kill adds on top, and a massive slam adds. */
  traumaSmall: number; traumaMedium: number; traumaLarge: number; traumaMassive: number; traumaKill: number; traumaSlam: number;
  /** The shake at full trauma (px and deg; it grows with trauma squared), how fast trauma drains (per second at 1x) and
   *  how fast it jitters (Hz). */
  shakeMaxPx: number; shakeMaxDeg: number; shakeDecay: number; shakeFreq: number;
  /** The smack by hit size: loudness and pitch on the smallest and on a 500+ hit. */
  smackGainMin: number; smackGainMax: number; smackRateMin: number; smackRateMax: number;
  /** The low layer under a large or massive smack (the smack again, pitched down): loudness at 500+ and its pitch. */
  smackLowGain: number; smackLowRate: number;
}

/* Owner-tuned 2026-11-30 (first hands-on pass in the Clatter Lab). */
const DEFAULTS: HitClatterConfig = {
  tiltMin: 7, tiltMax: 20.5, spinMin: 5, spinMax: 19, ringMin: 330, ringMax: 860, perspective: 2000,
  rockFirst: 0.43, rockGap: 0.28, rockQuicken: 0.4, rockFade: 0.42, throwTilt: 1.5, skitter: 0.22, rockMinMs: 16, bounce: 0.22, blockedStrength: 0.15, counterShare: 0,
  adjacentShare: 0.67, waveShare: 0.52, waveReach: 4, waveDelayMs: 50,
  waitLarge: 130, waitMassive: 190, waitMax: 320,
  powerMax: 1.5, dustMedium: 1.25, dustLarge: 1.6, dustMassive: 2.6, thudGain: 0.35, shakeOn: 1,
  knockMin: 0.07, knockMax: 0.55, knockMs: 130, squash: 0.06, kickPx: 38, kickMs: 280,
  flashAlpha: 0.4, clackGain: 0.55, clackMax: 4, knockGain: 0.4, slamScale: 1.6, curve: 1.35, puffScale: 1.05,
  smear: 0.14, powerSmall: 0.3, powerMedium: 0.6, powerLarge: 0.85, powerMassive: 1.2, massiveRestMs: 900, crashGain: 0.4,
  // R-HIT-OOMPH-01 (2026-12-02): new dials only. Every value above is the owner's.
  // Gentle pass (owner 2026-12-02): cleaner, not bigger. Shake trauma about 60% of the first pass, a calmer, smaller,
  // slower shake; a fainter flash; no ring on a small hit; a softer big smack.
  lethalSmall: 25, lethalMedium: 45, ringSmall: 0, ringMedium: 0.5,
  hitFlashMin: 0.12, hitFlashMax: 0.32, hitFlashMs: 50,
  traumaSmall: 0.07, traumaMedium: 0.18, traumaLarge: 0.27, traumaMassive: 0.37, traumaKill: 0.15, traumaSlam: 0.18,
  shakeMaxPx: 8, shakeMaxDeg: 0.35, shakeDecay: 2.2, shakeFreq: 16,
  smackGainMin: 0.9, smackGainMax: 1.15, smackRateMin: 1.04, smackRateMax: 0.92, smackLowGain: 0.35, smackLowRate: 0.62,
};
export { DEFAULTS as HIT_CLATTER_DEFAULTS };

/** [min, max, step] for the tuner's sliders. */
export const HIT_CLATTER_RANGES: Record<keyof HitClatterConfig, [number, number, number]> = {
  tiltMin: [0, 40, 0.5], tiltMax: [0, 85, 0.5], spinMin: [0, 20, 0.5], spinMax: [0, 60, 0.5],
  ringMin: [80, 800, 10], ringMax: [200, 1600, 10], perspective: [200, 2000, 25],
  rockFirst: [0.08, 0.5, 0.01], rockGap: [0.05, 0.5, 0.01], rockQuicken: [0.4, 1, 0.01], rockFade: [0.2, 0.95, 0.01], throwTilt: [0.5, 2.5, 0.05], skitter: [0, 0.3, 0.005], rockMinMs: [16, 200, 2], bounce: [0, 0.8, 0.01], blockedStrength: [0, 1, 0.01], counterShare: [0, 1, 0.01],
  adjacentShare: [0, 1, 0.01], waveShare: [0, 1, 0.01], waveReach: [0, 12, 0.25], waveDelayMs: [0, 200, 5],
  waitLarge: [0, 800, 10], waitMassive: [0, 1000, 10], waitMax: [0, 1500, 10],
  powerMax: [0.9, 3, 0.05], dustMedium: [0.5, 4, 0.05], dustLarge: [0.5, 4, 0.05], dustMassive: [0.5, 4, 0.05],
  thudGain: [0, 1, 0.01], shakeOn: [0, 1, 1],
  knockMin: [0, 0.2, 0.005], knockMax: [0, 1, 0.01], knockMs: [30, 300, 5], squash: [0, 0.4, 0.01],
  kickPx: [0, 80, 1], kickMs: [80, 600, 10], flashAlpha: [0, 1, 0.01], clackGain: [0, 1.5, 0.01], clackMax: [0, 8, 1],
  knockGain: [0, 1.5, 0.01], slamScale: [0, 3, 0.05], curve: [0.5, 3, 0.05], puffScale: [0, 3, 0.05],
  smear: [0, 0.5, 0.01], powerSmall: [0.2, 2, 0.05], powerMedium: [0.2, 2, 0.05], powerLarge: [0.2, 3, 0.05], powerMassive: [0.2, 3, 0.05],
  massiveRestMs: [0, 4000, 50], crashGain: [0, 1.5, 0.01],
  lethalSmall: [0, 400, 5], lethalMedium: [0, 400, 5], ringSmall: [0, 1.5, 0.05], ringMedium: [0, 1.5, 0.05],
  hitFlashMin: [0, 1, 0.01], hitFlashMax: [0, 1, 0.01], hitFlashMs: [16, 200, 2],
  traumaSmall: [0, 1, 0.01], traumaMedium: [0, 1, 0.01], traumaLarge: [0, 1, 0.01], traumaMassive: [0, 1, 0.01], traumaKill: [0, 1, 0.01], traumaSlam: [0, 1, 0.01],
  shakeMaxPx: [0, 40, 0.5], shakeMaxDeg: [0, 5, 0.05], shakeDecay: [0.3, 6, 0.05], shakeFreq: [4, 60, 1],
  smackGainMin: [0, 2, 0.01], smackGainMax: [0, 2, 0.01], smackRateMin: [0.5, 1.5, 0.01], smackRateMax: [0.5, 1.5, 0.01], smackLowGain: [0, 1.5, 0.01], smackLowRate: [0.3, 1, 0.01],
};

const KEY = 'ascent.hitClatter';
/** A saved dial loads in a DEV build only, so a tuning session can never reach a player. */
const DEV = !!(import.meta as { env?: { DEV?: boolean } }).env?.DEV;
let cfg: HitClatterConfig = (() => {
  if (!DEV) return { ...DEFAULTS };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<HitClatterConfig> | null;
    return { ...DEFAULTS, ...(saved && typeof saved === 'object' ? saved : {}) };
  } catch { return { ...DEFAULTS }; }
})();

export function getHitClatterConfig(): HitClatterConfig { return cfg; }
export function setHitClatterValue(key: keyof HitClatterConfig, value: number): void {
  cfg = { ...cfg, [key]: value };
  try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { /* no storage */ }
}
export function resetHitClatterConfig(): void {
  cfg = { ...DEFAULTS };
  try { localStorage.removeItem(KEY); } catch { /* no storage */ }
}

const FULL = 5000;

/** Owner 2026-11-30: small up to 49, medium 50 to 149, large 150 to 499, massive 500 and up. */
export function hitTier(amount: number): HitTier {
  return amount >= 500 ? 'massive' : amount >= 150 ? 'large' : amount >= 50 ? 'medium' : 'small';
}

/** 0..1: climbs smoothly (log) with damage and tops out at 5,000. */
export function hitStrength(amount: number): number {
  return amount <= 0 ? 0 : Math.min(1, Math.log(1 + amount) / Math.log(1 + FULL));
}

/** How long a KILLING blow of `amount` rings out before its death plays. Under 150 it is the short lethal hold
 *  (R-HIT-OOMPH-01): `lethalSmall` at 1, `lethalMedium` at 50, climbing to `waitLarge` at 150. 0 for no damage. */
export function deathWaitMs(amount: number): number {
  if (!(amount > 0)) return 0;
  const along = (lo: number, hi: number, a: number, b: number): number =>
    Math.round(a + (b - a) * Math.min(1, Math.max(0, Math.log(amount / lo) / Math.log(hi / lo))));
  if (amount < 50) return along(1, 50, cfg.lethalSmall, cfg.lethalMedium);
  if (amount < 150) return along(50, 150, cfg.lethalMedium, cfg.waitLarge);
  return amount < 500 ? along(150, 500, cfg.waitLarge, cfg.waitMassive) : along(500, FULL, cfg.waitMassive, cfg.waitMax);
}

/** The hit effects' size: a step per hit size (small, then 50, 150, 500, and `powerMax` at 5,000), smooth in between, so
 *  a tap and a massive blow never throw the same burst. */
export function hitPowerFor(amount: number): number {
  const stops: [number, number][] = [[1, cfg.powerSmall], [50, cfg.powerMedium], [150, cfg.powerLarge], [500, cfg.powerMassive], [FULL, cfg.powerMax]];
  if (amount <= 1) return cfg.powerSmall;
  for (let i = 1; i < stops.length; i++) {
    const [a0, p0] = stops[i - 1]!;
    const [a1, p1] = stops[i]!;
    if (amount <= a1) return p0 + (p1 - p0) * (Math.log(amount / a0) / Math.log(a1 / a0));
  }
  return cfg.powerMax;
}

export function dustScale(tier: HitTier): number {
  return tier === 'massive' ? cfg.dustMassive : tier === 'large' ? cfg.dustLarge : tier === 'medium' ? cfg.dustMedium : 1;
}
