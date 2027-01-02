/**
 * HOW CARDS FORM AND BURN AWAY, the builds (R-FX-COALESCE-01). Mike made one for each moment on his "Card in, card out" page and sent the
 * list on 2026-12-30: "very happy with this". That night he tuned them in the game itself and sent this one: "these look decent". Every number is that list's own: a strength, amount, size, reach or speed of 1 is the page's 100%,
 * times are the page's ms, and `speed` is its "Overall speed". What a row leaves out is as the part was designed.
 */
/** One part's tuners. `at`: it starts this much later. `end`: when it is gone. `fade`: how long it dims before that. */
export interface Part { amt?: number; spd?: number; at?: number; size?: number; reach?: number; end?: number; fade?: number; wind?: number; dir?: number; swirl?: number; wild?: number }
export interface Build {
  /** Where the picture comes from as it forms, or goes to as it burns: `out` = the middle first, `in` = the edges first. */
  way: 'out' | 'in';
  edge: number; detail: number;
  /** When the picture starts to come or go, and how long that takes, ms. */
  art: number; artMs: number; speed: number;
  /** The glow, pulse, smoke and specks come off a card this much of the real one's size. 1 when left out. */
  body?: number;
  light: Part; glow: Part; settle: Part; line?: Part; pulse?: Part; sparks?: Part; dust?: Part; motes?: Part; smoke?: Part;
}
const GLOW: Part = { amt: 1.15, at: -150, size: 0.95 }, SETTLE: Part = { amt: 1.3, spd: 1.95, at: 65 };
const LINE: Part = { amt: 0.35, spd: 3, at: 185 }, SPARKS: Part = { amt: 1.55, size: 0.6, reach: 1.35 };
const DUST: Part = { amt: 1.2, size: 0.7, reach: 1.35, fade: 235 }, MOTES: Part = { amt: 1.55, spd: 1.05, size: 0.6, reach: 1.35, fade: 800 };
const SMOKE: Part = { amt: 0.45, reach: 1.15, end: 730 };
const BASE = { way: 'out', edge: 1.25, detail: 1.95, art: 100, artMs: 195, speed: 1, light: { amt: 0.2 }, glow: GLOW, settle: SETTLE } as const;

/** What an unused Whisper is built from. (A spell aimed at a target goes into its arrow instead: `arrowDraw.ts`.) */
const aimed: Build = {
  ...BASE, way: 'in', edge: 2, art: 0, artMs: 150, light: { amt: 0.35, spd: 1.1 }, pulse: { amt: 0.1, size: 2.2 }, sparks: SPARKS, dust: DUST, motes: MOTES, smoke: { ...SMOKE, amt: 0.1 },
};
export const BUILDS = {
  /** A card arrives in a hand. */
  hand: { ...BASE, line: LINE, sparks: { ...SPARKS, amt: 0.15 }, motes: MOTES, smoke: { amt: 0.95, reach: 1.25, wild: 0.05, end: 730 } },
  /** The Triple Reward. */
  reward: { ...BASE, line: LINE, sparks: SPARKS, dust: DUST, motes: MOTES, smoke: SMOKE },
  /** The plate a minion leaves behind as it drops onto the board. It goes almost at once, and smoke is what is left. His own
   *  numbers from the panel, 10:02 AM ET on 12-31. `body`: its light comes off a card shape 20% smaller, as he asked. */
  drop: {
    ...BASE, way: 'in', edge: 1.52, art: 0, artMs: 65, speed: 0.9, body: 0.8, light: { amt: 0.16 }, glow: { ...GLOW, amt: 0.92, at: -35 }, settle: { amt: 0.45, spd: 1.05, at: 35 },
    sparks: { amt: 1.7, size: 0.8 }, dust: { amt: 0.2, size: 0.4, reach: 1.25, fade: 235 }, motes: { ...MOTES, amt: 0.95, reach: 1.65 },
    smoke: { amt: 0.95, spd: 2.3, at: -90, reach: 1.15, wind: 0.05, dir: -55, wild: 0.05, end: 865, fade: 315 },
  },
  /** A spell cast with no target. */
  cast: { ...BASE, art: 0, artMs: 205, light: { amt: 0.4, spd: 1.15 }, line: { ...LINE, amt: 0.05 }, pulse: { amt: 0.1, size: 2.2 }, sparks: SPARKS, dust: DUST, motes: MOTES, smoke: { ...SMOKE, amt: 0.1 } },
  /** A Whisper left unused at End of Turn. */
  whisper: { ...aimed, art: 100, artMs: 195 },
  /** What Start of Turn gives. */
  turn: { ...BASE, line: LINE, sparks: SPARKS, dust: { ...DUST, amt: 0.3 }, motes: { amt: 1.7, spd: 0.9, size: 0.7, reach: 1.35, fade: 525 }, smoke: SMOKE },
  /** A Duos pass, where it leaves and where it lands. */
  pass: { ...BASE, way: 'in', edge: 1.85, pulse: { amt: 0.15 }, sparks: SPARKS, motes: MOTES, smoke: { amt: 0.3, reach: 1.15, wind: 0.05, swirl: 0.1, end: 730 } },
} as const satisfies Record<string, Build>;
export type Moment = keyof typeof BUILDS;

// ── the DEV panel's say ─────────────────────────────────────────────────────
/* `CardFormTuner.tsx` can put another build in a moment's place, and slow them all down to look at. Players always get BUILDS, at full pace. */
const tuned: Partial<Record<Moment, Build>> = {};
let pace = 1;
export const buildOf = (m: Moment): Build => tuned[m] ?? BUILDS[m];
export function tuneBuild(m: Moment, b: Build | null): void { if (b) tuned[m] = b; else delete tuned[m]; }
export const formPace = (): number => pace;
export function setFormPace(v: number): void { pace = Math.min(1, Math.max(0.1, v)); }
