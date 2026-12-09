/**
 * Tunable feel for the shop REFRESH "deal": old offers fade out fast, the new ones spring out right to left,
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
  /** One card's whole spring-out + land + clatter (ms). It lands at LAND_AT (70%) of this, where the thud plays. */
  dropMs: number;
  /** How high a card lifts at the top of its spring-out (px). */
  dropPx: number;
  /** The card's size as it starts springing out (x). */
  startScale: number;
  /** The card's size at the top of the spring, before it lands (x). */
  peakScale: number;
  /** The landing clatter: how far the card rattles (degrees); 0 = no clatter. */
  rattleDeg: number;
  /** Clatter in depth: the card swings side to side, turning about its vertical axis (degrees); 0 = none. */
  rattleYDeg: number;
  /** Clatter in depth: the card tips its top toward / away from you, about its horizontal axis (degrees); 0 = none. */
  rattleXDeg: number;
  /** How long the flat-spin clatter takes to die out (ms); higher = a slower wiggle. */
  rattleMs: number;
  /** How long the side-swing clatter takes to die out (ms). */
  rattleYMs: number;
  /** How long the front-tip clatter takes to die out (ms). */
  rattleXMs: number;
  /** How far toward the row's centre each card starts (0 = grows in place, 1 = every card springs out of the centre). */
  fanOut: number;
  /** Deal order: false = rightmost card first (owner default), true = leftmost first (the reference clip). */
  leftToRight: boolean;
  /** How far the card dips past its slot on landing (px). */
  overshootPx: number;
  /** Landing thud loudness (x, on top of the mixing desk's `shopdeal` level). 0 = silent. */
  thudVolume: number;
  /** Thud pitch jitter per card (semitones, +/-). */
  pitchSemis: number;
  /** Thud volume jitter per card (0-1 fraction, +/-). */
  volJitter: number;
  /** Landing dust under each dealt card as it lands (x the `landing-dust` def's amount). 1.5 = what a minion landing on
   *  the warband gets; 0 = none. */
  landDust: number;
  /** The dust's size under the shop SPELL, as a fraction of a minion's (x). The dust has a minion-shaped hole so it
   *  stays under the card; the spell frame is smaller, so at 1 the hole shows around it. */
  landDustSpellSize: number;
  /** Pressing Refresh mid-deal: `finish` snaps the running deal to its end first; `playOut` lets it run. */
  interrupt: 'finish' | 'playOut';
}

export const SD_DEFAULTS: ShopDealConfig = {
  enabled: true,
  fadeOutMs: 40,
  staggerMs: 36,
  dropMs: 365,
  dropPx: 14,
  startScale: 0.03,
  peakScale: 1.2,
  rattleDeg: 1.6,
  rattleYDeg: 10,
  rattleXDeg: 6.5,
  rattleMs: 220,
  rattleYMs: 370,
  rattleXMs: 270,
  fanOut: 0.6,
  leftToRight: false,
  overshootPx: 1,
  thudVolume: 2,
  pitchSemis: 1,
  volJitter: 0.12,
  landDust: 1.5,
  landDustSpellSize: 0.8,
  interrupt: 'finish',
};

/** Slider bounds for the DEV tuner: [min, max, step] per NUMERIC key. */
export const SD_RANGES: Record<Exclude<keyof ShopDealConfig, 'enabled' | 'interrupt' | 'leftToRight'>, [number, number, number]> = {
  fadeOutMs: [0, 400, 5],
  staggerMs: [0, 200, 1],
  dropMs: [60, 600, 5],
  dropPx: [0, 80, 1],
  startScale: [0, 1, 0.01],
  peakScale: [1, 1.6, 0.01],
  rattleDeg: [0, 10, 0.1],
  rattleYDeg: [0, 40, 0.5],
  rattleXDeg: [0, 40, 0.5],
  rattleMs: [60, 1500, 10],
  rattleYMs: [60, 1500, 10],
  rattleXMs: [60, 1500, 10],
  fanOut: [0, 1, 0.01],
  overshootPx: [0, 20, 1],
  thudVolume: [0, 6, 0.05],
  pitchSemis: [0, 4, 1],
  volJitter: [0, 0.5, 0.01],
  landDust: [0, 3, 0.1],
  landDustSpellSize: [0.4, 1.2, 0.01],
};

/** One-line definitions, shown as a hover tooltip on each control's name in the DEV tuner. */
export const SD_DESC: Record<keyof ShopDealConfig, string> = {
  enabled: 'Master switch for the deal animation. Off = the shop swaps instantly.',
  fadeOutMs: 'How long the old offers take to fade out (ms).',
  staggerMs: 'Gap between each new card starting its drop (ms). The rightmost card goes first.',
  dropMs: 'How long one card takes to spring out, land and clatter (ms). It lands at 70%, where the thud plays.',
  dropPx: 'How high a card lifts at the top of its spring-out (px).',
  startScale: 'How small a card is as it starts springing out (x).',
  peakScale: 'How big a card gets at the top of its spring, before it lands (x).',
  rattleDeg: 'The landing clatter: how far the card rattles (degrees). 0 = no clatter.',
  rattleYDeg: 'Clatter in depth: how far the card swings side to side, turning on its vertical axis (degrees). 0 = none.',
  rattleXDeg: 'Clatter in depth: how far the card tips its top toward you and back, on its horizontal axis (degrees). 0 = none.',
  rattleMs: 'Flat-spin clatter speed: how long its wiggle takes to die out (ms). Higher = slower.',
  rattleYMs: 'Side-swing clatter speed: how long its wiggle takes to die out (ms). Higher = slower.',
  rattleXMs: 'Front-tip clatter speed: how long its wiggle takes to die out (ms). Higher = slower.',
  fanOut: 'Where cards spring out from: 1 = all from the centre of the shop row, 0 = each grows in its own slot.',
  leftToRight: 'Deal order. Off = the rightmost card first; on = the leftmost first.',
  overshootPx: 'How far a card dips past its slot as it lands (px).',
  thudVolume: 'Landing thud loudness (x). 1 = as shipped, 0 = silent; the mixing desk shopdeal slider still sets the base level.',
  pitchSemis: 'Thud pitch randomness per card (semitones, plus or minus).',
  volJitter: 'Thud volume randomness per card (fraction, plus or minus).',
  landDust: 'Dust puffing out from under each card as it lands (x). 1.5 = the same as a minion landing on the warband, 0 = none.',
  landDustSpellSize: 'Dust size under the shop spell (x a minion). Lower it until the card-shaped gap in the dust hides under the spell frame.',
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
  root.setProperty('--sd-start-s', String(cfg.startScale));
  root.setProperty('--sd-peak-s', String(cfg.peakScale));
  root.setProperty('--sd-rattle-deg', `${cfg.rattleDeg}deg`);
  root.setProperty('--sd-rattle-y', `${cfg.rattleYDeg}deg`);
  root.setProperty('--sd-rattle-x', `${cfg.rattleXDeg}deg`);
  root.setProperty('--sd-rattle-ms', `${cfg.rattleMs}ms`);
  root.setProperty('--sd-rattle-y-ms', `${cfg.rattleYMs}ms`);
  root.setProperty('--sd-rattle-x-ms', `${cfg.rattleXMs}ms`);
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
