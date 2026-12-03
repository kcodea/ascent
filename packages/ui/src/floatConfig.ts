/**
 * Tunable parameters for the combat DAMAGE/heal NUMBER floats — the `.float` pills that pop up over a unit's
 * stat corner the instant a hit lands (rendered in Unit.tsx + the death overlay in Recruit.tsx). Their look is
 * CSS-driven (the `.float` rule + the `floatup` keyframe in styles.css), so unlike the JS-read tuners this one
 * pushes its values into CSS custom properties on :root via `applyFloatConfig()`. Every var has a CSS fallback
 * equal to the shipped value, so with no override the look is unchanged.
 *
 * Dial the size / pop punch / rise / entry by eye via the DEV Float tuner (`FloatTuner.tsx`) — changes apply
 * LIVE to the next float. "Copy" grabs the JSON; to SHIP a new look, paste the values back as the CSS
 * fallbacks in styles.css (`.float`, `.float.dmg`, `@keyframes floatup`) so production (which doesn't run the
 * dev tuner) picks them up. "Reset" clears to defaults.
 */

import { hitWeight, punchDivisor } from './hitClatter/hitWeight';

export interface FloatConfig {
  /** Base float font size (px) — poison/shield/reborn numbers (the damage pill has its own size below). */
  size: number;
  /** Damage-number pill font size (px) — the big −N over the struck unit. */
  dmgSize: number;
  /** Total pop+rise+fade duration (ms). */
  durMs: number;
  /** Pop overshoot — the scale the number punches to at the top of the pop (1 = no overshoot). */
  pop: number;
  /** Length of JUST the pop/bounce (ms) — the spring-in scale, on its own timeline so it is independent of the
   *  total `durMs`. Should stay ≤ `durMs` (a pop longer than the float's life gets cut off). */
  popMs: number;
  /** Rise distance (px) the number drifts UP before it fades. 0 = STUCK to the card (the default — it holds
   *  on the struck minion and fades in place); higher = it floats up and off. */
  rise: number;
  /** Entry scale — how small the number starts before it pops in (smaller = snappier punch). */
  inScale: number;
  /** Entry offset (px) — how far BELOW its rest spot the number starts. */
  inY: number;
  /** Which burst art sits behind the number — `'1'` (rounded, the original) or `'2'` (spikier). Mapped to a
   *  `url()` in `applyFloatConfig`; the two PNGs live in `apps/web/public/fx/`. */
  splashImg: string;
  /** Damage-splash backdrop size, in EM of the number — the golden burst behind the −N (see `.float.dmg::before`). */
  splashEm: number;
  /** Damage-number offset (px) from the struck card's centre. Nudges the number — and its backplate, which is a
   *  `::before` child and rides along. */
  numX: number;
  numY: number;
  /** Damage-splash backplate offset (px) RELATIVE to the number — nudges just the burst behind the digits. */
  splashX: number;
  splashY: number;
  /** Damage-number outline width (px) — a thin stroke round the digits for legibility over the burst. */
  numStroke: number;
  /** Damage-number outline colour (hex). */
  numStrokeColor: string;
  /** Randomly rotate each damage splash (0 = off, 1 = on) — a per-float deterministic angle so hits vary. */
  rotRandom: number;
  /** Max ± rotation (deg) applied to the splash when `rotRandom` is on. */
  rotRange: number;
  /** THE NUMBER GROWS WITH THE HIT (R-HIT-OOMPH-01): on a hit of 500 and up the damage number is this big (px), pops
   *  this far and this fast (ms). A small hit keeps `dmgSize` / `pop` / `popMs`; in between follows the shared hit weight. */
  dmgSizeMassive: number;
  popMassive: number;
  popMsMassive: number;
}

// Owner-locked 2026-08-27 (dev Damage Float tuner): a 1.7× pop over a 400ms bounce, 0.3× entry, 0.9s on screen,
// the SPIKY burst (art 2) at 2.84× nudged 2px left, a thin 1.5px black number outline, and random per-hit
// splash rotation up to ±45°. Mirrored into the styles.css fallbacks (`.float`, `.float.dmg`, the `floatup*` /
// `dmgpop` keyframes).
const DEFAULTS: FloatConfig = {
  size: 42,
  dmgSize: 48,
  durMs: 900,
  pop: 1.7,
  popMs: 400,
  rise: 0, // 0 = the number sticks to the card (holds + fades in place) instead of drifting off
  inScale: 0.3,
  inY: 0,
  splashImg: '2',
  splashEm: 2.84,
  numX: 0,
  numY: 0,
  splashX: -2,
  splashY: 0,
  numStroke: 1.5,
  numStrokeColor: '#000000',
  rotRandom: 1,
  rotRange: 45,
  // R-HIT-OOMPH-01 (2026-12-02): new dials; a small hit's number is exactly the owner-locked look above.
  // Gentle pass (owner 2026-12-02: "the dmg numbers get too large"): at most +25% (48 -> 60 px), a pop only a little
  // above the shipped 1.7.
  dmgSizeMassive: 60,
  popMassive: 1.8,
  popMsMassive: 340,
};

/** Slider bounds for the DEV tuner — [min, max, step] per NUMERIC key (`numStrokeColor` is a colour and
 *  `splashImg` is a picker, so neither has a range). */
export const FLOAT_RANGES: Record<Exclude<keyof FloatConfig, 'numStrokeColor' | 'splashImg'>, [number, number, number]> = {
  size: [16, 64, 1],
  dmgSize: [20, 80, 1],
  durMs: [400, 3000, 50],
  pop: [1, 2, 0.02],
  popMs: [80, 1200, 10],
  rise: [0, 120, 2],
  inScale: [0.1, 1, 0.02],
  inY: [0, 40, 1],
  splashEm: [1, 6, 0.02],
  numX: [-60, 60, 1],
  numY: [-60, 60, 1],
  splashX: [-60, 60, 1],
  splashY: [-60, 60, 1],
  numStroke: [0, 4, 0.25],
  rotRandom: [0, 1, 1],
  rotRange: [0, 45, 1],
  dmgSizeMassive: [20, 140, 1],
  popMassive: [1, 2.5, 0.02],
  popMsMassive: [80, 1200, 10],
};

/** A public asset path as an ABSOLUTE `url()` for use inside a CSS custom property.
 *
 *  Two traps stack here. A bare `/fx/…` literal 404s under itch.io's CDN sub-path, so the path must carry
 *  `import.meta.env.BASE_URL` (see `publicAssetPaths.test.ts`). But in a production build that base is `./`,
 *  and Chromium resolves a RELATIVE url() inside a custom property against the stylesheet that reads the
 *  variable — `assets/index-*.css` — not the page. So the burst was requested from `assets/fx/…`, which does
 *  not exist, and every damage number in the itch + desktop builds lost its backdrop (owner report
 *  2026-09-02). Dev never showed it: its base is `/`, already absolute. Resolving against `document.baseURI`
 *  here makes the value absolute in every environment (dev `/`, itch sub-path, the desktop `app://` scheme). */
export function publicAssetUrl(relPath: string, baseURI?: string): string {
  // `document` is absent in the node test environment that imports this module for its pure helpers.
  const base = baseURI ?? (typeof document !== 'undefined' ? document.baseURI : 'http://localhost/');
  return new URL(`${import.meta.env.BASE_URL}${relPath}`, base).href;
}
export function publicAssetCssUrl(relPath: string, baseURI?: string): string {
  return `url('${publicAssetUrl(relPath, baseURI)}')`;
}
/** The same, for a url that already carries `BASE_URL` (e.g. a card plate look's `plate` path). R-ASSET-CSSVAR-01. */
export function absoluteCssUrl(url: string, baseURI?: string): string {
  const base = baseURI ?? (typeof document !== 'undefined' ? document.baseURI : 'http://localhost/');
  return `url('${new URL(url, base).href}')`;
}

/** The two burst PNGs the picker chooses between (served from `apps/web/public/fx/`). */
const SPLASH_IMG_SRC: Record<string, string> = {
  '1': publicAssetUrl('fx/damage-splash.png'),
  '2': publicAssetUrl('fx/damage-splash-2.png'),
};
const SPLASH_IMG_URL: Record<string, string> = Object.fromEntries(Object.entries(SPLASH_IMG_SRC).map(([k, v]) => [k, `url('${v}')`]));

/** Per attack-milestone-tier burst art (owner ask 2026-09-22): a real melee hit swaps the gold burst for a
 *  colour-authored PNG at the top three tiers — pink at tier 4 (≥500), purple at tier 5 (≥2000), blue at tier 6
 *  (≥5000). Tiers 1–3 and any untagged hit (spell / AoE) keep the base gold burst the picker chose. This is
 *  authored ART, not a runtime recolour, so there is nothing to tune — the tier just selects the file. */
const TIER_SPLASH_SRC: Record<number, string> = {
  4: publicAssetUrl('fx/burst-pink.png'),
  5: publicAssetUrl('fx/burst-purple.png'),
  6: publicAssetUrl('fx/burst-blue.png'),
};

/** The burst art the damage float renders as an `<img decoding="sync">` (2026-09-03). It used to be a CSS
 *  `::before` background, which has no sync-decode guarantee: the compositor defers any image over ~512 KB
 *  decoded on first sight and can evict it between fights, so the first burst of a session (or after a long
 *  gap) painted a frame after its number. An image element with `decoding="sync"` is the platform's one
 *  guarantee that the burst is drawn on the same frame as the number — every time. */
export function splashImgSrc(atkTier?: number): string {
  if (atkTier !== undefined && TIER_SPLASH_SRC[atkTier]) return TIER_SPLASH_SRC[atkTier]!;
  return SPLASH_IMG_SRC[cfg.splashImg] ?? SPLASH_IMG_SRC['1']!;
}
/** The shipped values, exported so the tuner can mark which controls you have moved away from them. */
export { DEFAULTS as FLOAT_DEFAULTS };

const KEY = 'ascent.float';
let cfg: FloatConfig = (() => {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { ...DEFAULTS, ...(saved && typeof saved === 'object' ? (saved as Partial<FloatConfig>) : {}) };
  } catch {
    return { ...DEFAULTS };
  }
})();

/** The `.deathfloat .float` (killing-blow number) CSS animation length — mirrors `floatstickc`'s shipped
 *  0.9s, kept here so it can be speed-scaled alongside the main float. */
const DEATH_FLOAT_DUR_MS = 900;

/** Live combat speed, so the float ANIMATIONS shrink with it. The React cleanup timers divide by combatSpeed
 *  (`floatMs`/`deathFloatMs` in useCombatReplay) but the CSS durations were FIXED, and `floatup` holds
 *  opacity 1 until 80% — so above ~1.07× the number was removed from the DOM while still fully bright
 *  (at 1.6×: cleanup 937ms vs a 1400ms animation still at opacity 1). It popped out instead of fading. */
let speed = 1;

/** Set the BASE combat speed and re-push the vars on :root. Call whenever the `combatSpeed` setting changes, and
 *  when a fight starts or ends. NOT per frame: see `setLiveCombatSpeed`. */
export function applyFloatSpeed(combatSpeed: number): void {
  speed = combatSpeed > 0 ? combatSpeed : 1;
  live = speed;
  applyFloatConfig();
}

/* ── The LIVE speed (perf 2026-10-11) ──────────────────────────────────────────────────────────────────────
   The auto-ramp eases the speed every frame for up to ~20 s of a long fight. It used to write `--combat-speed`
   and every float var onto <html> each frame, and any write to a root custom property restyles the WHOLE
   document (~1,000 elements, ~19 ms a frame: a long fight sat at 30-40 fps). The ramp now only records the live
   speed here, and the few things that animate at that speed stamp it on THEMSELVES when they start: each float
   anchor and death float (useCombatReplay spawns), a `.unit` entering a death / rebirth animation (Unit.tsx) and
   the Rebirth DOM nodes (fx/rebirthPillar.ts). :root keeps the base values. A ramp-off fight stamps exactly the
   root values, so nothing changes there; a ramped one starts each animation at the same speed it did before. */
let live = 1;

/** Record the live (auto-ramped) combat speed. Touches no DOM, so it is safe to call every frame. */
export function setLiveCombatSpeed(combatSpeed: number): void {
  live = combatSpeed > 0 ? combatSpeed : 1;
}

/** The live combat speed (the ramp's value while it runs, else the base). */
export function liveCombatSpeed(): number {
  return live;
}

/**
 * Does a combat unit's animation class (`anim`, e.g. `dying dr`, `reborn rebirthing`, `tagin tagi-2`) run on
 * `--combat-speed`? Those units get the live speed stamped on them as the animation starts (Unit.tsx).
 *
 * A FUNCTION WITH A TEST, because the inline regex this replaces was silently dead from 2026-10-11 to 2026-11-10: its
 * two word boundaries had been written into Unit.tsx as literal BACKSPACE characters (0x08), which no class string
 * contains, so it never matched and no unit was ever stamped. (Hence a word set here, with no escape to lose.) Deaths, Rises and Rebirths ran at the BASE speed while
 * the auto-ramp and the Skip raced ahead of them (found while making the Duos fly-in speed-true).
 */
const SPEED_TIMED_ANIMS: ReadonlySet<string> = new Set(['dying', 'reborn', 'rebirthing', 'tagin', 'summoned', 'ghostleave']);
export function isSpeedTimedAnim(anim: string | null | undefined): boolean {
  return !!anim && anim.split(' ').some((c) => SPEED_TIMED_ANIMS.has(c));
}

/** The speed-scaled custom properties for an element that STARTS an animation now, at speed `spd` (default: the
 *  live speed): the same values `applyFloatConfig` would have pushed to :root at that speed. */
export function speedVars(spd: number = live): Record<string, string> {
  const s = spd > 0 ? spd : 1;
  const { floatDur, deathFloatDur } = floatDurations(s);
  return {
    '--combat-speed': String(s),
    '--float-dur': `${floatDur}ms`,
    '--death-float-dur': `${deathFloatDur}ms`,
    '--dmg-pop-dur': `${Math.round(cfg.popMs / s)}ms`,
  };
}

/** A damage number's digits are this wide (em): Outfit 900's tabular digits measure 0.667 em in the built game, plus a hair for the outline. Then the pill's 6 px side padding. */
export const DMG_DIGIT_EM = 0.68;
const DMG_PAD_PX = 12;
/** The widest the number may be drawn: at rest within 90% of `room` (stage px between its centre and its nearest
 *  neighbour's), and at the top of its pop (`pop`) within 96%, so two neighbours' halves never meet. */
export function fitDmgFont(room: number, chars: number, pop: number): number {
  const n = Math.max(1, chars);
  const rest = (room * 0.9 - DMG_PAD_PX) / (DMG_DIGIT_EM * n);
  const peak = (room * 0.96 / Math.max(1, pop) - DMG_PAD_PX) / (DMG_DIGIT_EM * n);
  return Math.max(18, Math.min(rest, peak));
}
/** How wide a damage number of `chars` digits is drawn at `fontPx` (scale 1). */
export function dmgTextWidth(fontPx: number, chars: number): number {
  return DMG_DIGIT_EM * fontPx * Math.max(1, chars) + DMG_PAD_PX;
}

/**
 * A DAMAGE number's own size and pop (R-HIT-OOMPH-01), stamped on its anchor at spawn with `speedVars`: the size, the
 * overshoot and the pop length slide from the small look to the massive one by the shared hit weight. The pop divides
 * by the punch divisor, not the speed, so a fast fight's numbers still punch (never past the float's own life).
 */
export function dmgFloatVars(amount: number, spd: number = live, racing?: boolean, crowd?: { room: number; chars: number }): Record<string, string> {
  const s = spd > 0 ? spd : 1;
  const w = hitWeight(amount);
  const pop = cfg.pop + (cfg.popMassive - cfg.pop) * w;
  let size = cfg.dmgSize + (cfg.dmgSizeMassive - cfg.dmgSize) * w;
  // NEVER OVERLAP (owner 2026-12-02: a Cleave's three 1100s read "11C1100100"): a number that shares its beat and its row
  // with another is fitted to the room between them, at the top of its pop too.
  if (crowd) size = Math.min(size, fitDmgFont(crowd.room, crowd.chars, pop));
  const popMs = cfg.popMs + (cfg.popMsMassive - cfg.popMs) * w;
  return {
    '--float-dmg-size': `${Math.round(size)}px`,
    '--float-pop': `${+pop.toFixed(3)}`,
    '--dmg-pop-dur': `${Math.round(Math.min(popMs / punchDivisor(s, racing), floatDurations(s).floatDur))}ms`,
  };
}

/** The speed-scaled CSS animation lengths (ms). Pure, so the "fade finishes before the cleanup timer removes
 *  the node" invariant is testable without a DOM — that invariant is exactly what broke above ~1.07×. */
export function floatDurations(combatSpeed: number): { floatDur: number; deathFloatDur: number } {
  const sp = combatSpeed > 0 ? combatSpeed : 1;
  return { floatDur: Math.round(cfg.durMs / sp), deathFloatDur: Math.round(DEATH_FLOAT_DUR_MS / sp) };
}

/** Push the config into the CSS custom properties on :root that `.float` + the `floatup` keyframe read.
 *  Values map 1:1 to the CSS fallbacks, so applying the defaults at 1× is a no-op visually. Durations are
 *  divided by the live combat speed so the fade always completes before the cleanup timer removes the node. */
/** Only touch :root when a value actually changed: re-setting an unchanged custom property still invalidates the
 *  root, i.e. the whole document (perf 2026-10-11). */
const rootWritten = new Map<string, string>();
const rootStyle = {
  setProperty(name: string, value: string): void {
    if (rootWritten.get(name) === value && document.documentElement.style.getPropertyValue(name) === value) return;
    rootWritten.set(name, value);
    document.documentElement.style.setProperty(name, value);
  },
};

export function applyFloatConfig(): void {
  if (typeof document === 'undefined') return;
  const s = rootStyle;
  s.setProperty('--float-size', `${cfg.size}px`);
  s.setProperty('--float-dmg-size', `${cfg.dmgSize}px`);
  const { floatDur, deathFloatDur } = floatDurations(speed);
  s.setProperty('--float-dur', `${floatDur}ms`);
  s.setProperty('--death-float-dur', `${deathFloatDur}ms`);
  s.setProperty('--float-pop', `${cfg.pop}`);
  // Pop/bounce length — its own timeline (see `dmgpop` in styles.css), divided by combat speed like the other
  // durations so the bounce stays proportional and finishes inside the (also-divided) float window.
  s.setProperty('--dmg-pop-dur', `${Math.round(cfg.popMs / speed)}ms`);
  // Damage-only rise (its own var, so non-damage floats keep drifting up via base `floatup`'s --float-rise).
  s.setProperty('--float-dmg-rise', `${-cfg.rise}px`); // stored positive (drift up); CSS translateY is negative
  s.setProperty('--float-in-scale', `${cfg.inScale}`);
  s.setProperty('--float-in-y', `${cfg.inY}px`);
  // Damage-splash backdrop + number stroke (the `rotRandom`/`rotRange` knobs are read by the float render in
  // Recruit.tsx, not pushed as vars — the angle is per-float, not global).
  s.setProperty('--dmg-splash-img', SPLASH_IMG_URL[cfg.splashImg] ?? SPLASH_IMG_URL['1']);
  s.setProperty('--dmg-splash-size', `${cfg.splashEm}em`);
  s.setProperty('--dmg-num-stroke', `${cfg.numStroke}px`);
  s.setProperty('--dmg-num-stroke-color', cfg.numStrokeColor);
  // Position nudges: the number offset moves the digits (backplate rides along); the splash offset moves the
  // burst relative to the number.
  s.setProperty('--dmg-num-x', `${cfg.numX}px`);
  s.setProperty('--dmg-num-y', `${cfg.numY}px`);
  s.setProperty('--dmg-splash-x', `${cfg.splashX}px`);
  s.setProperty('--dmg-splash-y', `${cfg.splashY}px`);
  // The per-milestone-tier burst is a whole authored PNG (see TIER_SPLASH_SRC / splashImgSrc), swapped in on the
  // <img> src by tier at render time — no CSS recolour vars to push here.
}

export function getFloatConfig(): FloatConfig {
  return cfg;
}
export function setFloatValue(key: keyof FloatConfig, value: number | string): void {
  cfg = { ...cfg, [key]: value };
  try {
    localStorage.setItem(KEY, JSON.stringify(cfg));
  } catch {
    /* ignore */
  }
  applyFloatConfig();
}
export function resetFloatConfig(): void {
  cfg = { ...DEFAULTS };
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
  applyFloatConfig();
}

// Apply any saved override once at module load, so a dialed-in look persists across reloads (the module is
// pulled in by the dev-only tuner chain). With no saved config this just re-sets the CSS fallbacks — a no-op.
applyFloatConfig();
