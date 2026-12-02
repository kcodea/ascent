/**
 * Tunable feel for the shop REFRESH "deal": old offers fade out fast, the new ones drop in right to left,
 * each landing with a soft thud. Modeled on `refreshConfig.ts`: localStorage-persisted in DEV only,
 * production always renders DEFAULTS. Values reflect to `--sd-*` CSS vars (the styles.css fallbacks MUST
 * mirror DEFAULTS).
 */
export interface ShopDealConfig {
  /** Master switch. Off = the shop swaps instantly as before. */
  enabled: boolean;
  /** Outgoing offers' fade-out (ms). */
  fadeOutMs: number;
  /** Delay between successive cards of the deal (ms), rightmost first. */
  staggerMs: number;
  /** One card's drop duration (ms). */
  dropMs: number;
  /** Drop start offset above the slot (px). */
  dropPx: number;
  /** How far the card dips past its slot on landing (px). */
  overshootPx: number;
  /** Thud pitch jitter per card (semitones, +/-). */
  pitchSemis: number;
  /** Thud volume jitter per card (0-1 fraction, +/-). */
  volJitter: number;
  /** Pressing Refresh mid-deal: `finish` snaps the running deal to its end first; `playOut` lets it run. */
  interrupt: 'finish' | 'playOut';
}

export const SD_DEFAULTS: ShopDealConfig = {
  enabled: true,
  fadeOutMs: 90,
  staggerMs: 45,
  dropMs: 220,
  dropPx: 18,
  overshootPx: 3,
  pitchSemis: 1,
  volJitter: 0.12,
  interrupt: 'finish',
};

/** Slider bounds for the DEV tuner: [min, max, step] per NUMERIC key. */
export const SD_RANGES: Record<Exclude<keyof ShopDealConfig, 'enabled' | 'interrupt'>, [number, number, number]> = {
  fadeOutMs: [0, 400, 5],
  staggerMs: [0, 200, 1],
  dropMs: [60, 600, 5],
  dropPx: [0, 80, 1],
  overshootPx: [0, 20, 1],
  pitchSemis: [0, 4, 1],
  volJitter: [0, 0.5, 0.01],
};

/** One-line definitions, shown as a hover tooltip on each control's name in the DEV tuner. */
export const SD_DESC: Record<keyof ShopDealConfig, string> = {
  enabled: 'Master switch for the deal animation. Off = the shop swaps instantly.',
  fadeOutMs: 'How long the old offers take to fade out (ms).',
  staggerMs: 'Gap between each new card starting its drop (ms). The rightmost card goes first.',
  dropMs: 'How long one card takes to drop into its slot (ms).',
  dropPx: 'How far above its slot a card starts (px).',
  overshootPx: 'How far a card dips past its slot as it lands (px).',
  pitchSemis: 'Thud pitch randomness per card (semitones, plus or minus).',
  volJitter: 'Thud volume randomness per card (fraction, plus or minus).',
  interrupt: 'Refresh pressed mid-deal: finish = snap the running deal to its end first; playOut = let it run.',
};

const KEY = 'ascent.shopdeal';
// Dev-only persistence: production always renders the shipped DEFAULTS (Layout Lab convention).
let cfg: ShopDealConfig = (() => {
  if (!import.meta.env.DEV) return { ...SD_DEFAULTS };
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { ...SD_DEFAULTS, ...(saved && typeof saved === 'object' ? (saved as Partial<ShopDealConfig>) : {}) };
  } catch {
    return { ...SD_DEFAULTS };
  }
})();

export function getShopDealConfig(): ShopDealConfig {
  return cfg;
}

/** Reflect the CSS-driven dials onto :root as `--sd-*`. */
export function applyShopDealVars(): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement.style;
  root.setProperty('--sd-fade-ms', `${cfg.fadeOutMs}ms`);
  root.setProperty('--sd-stagger-ms', `${cfg.staggerMs}ms`);
  root.setProperty('--sd-drop-ms', `${cfg.dropMs}ms`);
  root.setProperty('--sd-drop-px', `${cfg.dropPx}px`);
  root.setProperty('--sd-over-px', `${cfg.overshootPx}px`);
}

export function setShopDealValue<K extends keyof ShopDealConfig>(key: K, value: ShopDealConfig[K]): void {
  cfg = { ...cfg, [key]: value };
  applyShopDealVars();
  try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { /* ignore */ }
}

export function resetShopDealConfig(): void {
  cfg = { ...SD_DEFAULTS };
  applyShopDealVars();
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

// Reflect vars at load (dev: persisted values; prod: DEFAULTS, matching the CSS fallbacks either way).
applyShopDealVars();
