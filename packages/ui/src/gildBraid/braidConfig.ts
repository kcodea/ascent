/**
 * THREE BECOME ONE, how fast (R-FX-TRIPLE-BRAID-01). Mike locked 190% on 2026-12-30 and, once he tried it in the game the same day:
 * "raise to 205%". The DEV "Triple" panel (`TripleTuner.tsx`) moves it.
 */
export interface BraidConfig {
  /** How fast all of it plays, % of the page's own pace. */
  speed: number;
  /** Between one copy turning to light and the next, as the page's slider counts it (it plays at `speed`, and 100 there is 80). */
  gap: number;
  /** A second set finished by the same action waits this long, real ms. */
  next: number;
}
export const BRAID_SPEED: Readonly<BraidConfig> = { speed: 205, gap: 180, next: 390 };
export const BRAID_RANGES: Record<keyof BraidConfig, [number, number, number]> = { speed: [100, 500, 5], gap: [0, 400, 10], next: [0, 1200, 10] };

/* The live values. Only a DEV build reads or keeps a tuned one: players always get BRAID_SPEED. */
const KEY = 'ascent.triple.v1', DEV = !!import.meta.env?.DEV;
const cfg: BraidConfig = { ...BRAID_SPEED };
const fit = (k: keyof BraidConfig, v: number): number => Math.min(BRAID_RANGES[k][1], Math.max(BRAID_RANGES[k][0], v));
if (DEV && typeof localStorage !== 'undefined') {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<BraidConfig>;
    for (const k of Object.keys(BRAID_SPEED) as (keyof BraidConfig)[]) if (Number.isFinite(kept[k])) cfg[k] = fit(k, kept[k]!);
  } catch { /* what ships */ }
}
const keep = (): void => { if (DEV && typeof localStorage !== 'undefined') try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { /* not kept */ } };
export const braidConfig = (): Readonly<BraidConfig> => cfg;
export function setBraidValue(k: keyof BraidConfig, v: number): void { cfg[k] = fit(k, v); keep(); }
export function resetBraidConfig(): void { Object.assign(cfg, BRAID_SPEED); keep(); }
