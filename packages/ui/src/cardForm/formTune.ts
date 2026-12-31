/**
 * THE CARD EFFECTS PANEL'S VALUES (DEV, `CardFormTuner.tsx`): each moment's build as one flat list of numbers, in the words and units of Mike's
 * "Card in, card out" page, so what is tuned here and what is tuned there read the same. Kept in this browser. Players never load it.
 */
import { type Build, BUILDS, type Moment, type Part, tuneBuild } from './formConfig';

export type Flat = Record<string, number>;
export const MOMENTS: readonly [Moment, string][] = [
  ['drop', 'Drop a minion'], ['hand', 'Arrives in hand'], ['reward', 'Triple Reward'], ['cast', 'Spell, no target'], ['aimed', 'Spell, aimed'], ['whisper', 'Unused Whispers'], ['turn', 'Start of Turn arrival'], ['pass', 'Duos pass, out then in'],
];
/** `[Part's key, the page's key of its own, label, lowest, highest, unit]`. */
type Dial = readonly [keyof Part, string, number, number, '%' | 'ms' | '°'];
const amt = (label = 'Strength', top = 250): Dial => ['amt', label, 0, top, '%'], size = (label = 'Size'): Dial => ['size', label, 40, 250, '%'], reach = (top = 220): Dial => ['reach', 'Reach', 20, top, '%'];
const spd: Dial = ['spd', 'Speed', 30, 300, '%'], at: Dial = ['at', 'Start', -150, 300, 'ms'], over: Dial[] = [['end', 'End', 0, 2000, 'ms'], ['fade', 'Fade out', 0, 800, 'ms']];
export type PartKey = 'light' | 'glow' | 'line' | 'pulse' | 'sparks' | 'dust' | 'motes' | 'smoke' | 'settle';
export const PARTS: readonly { key: PartKey; name: string; what: string; dials: readonly Dial[] }[] = [
  { key: 'light', name: 'Light', what: 'The card turns to pure light.', dials: [amt('Strength', 115), spd, at, ...over] },
  { key: 'glow', name: 'Glow', what: 'A soft halo around the card.', dials: [amt('Strength', 200), spd, at, size('Width'), ...over] },
  { key: 'line', name: 'Outline', what: 'The whole edge lights up at once.', dials: [amt('Strength', 200), spd, at, ...over] },
  { key: 'pulse', name: 'Edge pulse', what: 'The edge pushes outward once.', dials: [amt('Strength', 200), spd, at, size('Thickness'), reach(125), ...over] },
  { key: 'sparks', name: 'Sparks', what: 'Specks fly off the burning edge.', dials: [amt('Amount', 300), spd, at, size(), reach(), ...over] },
  { key: 'dust', name: 'Dust', what: 'Dust gathers on the edge, or leaves it.', dials: [amt('Amount', 300), spd, at, size(), reach(), ...over] },
  { key: 'motes', name: 'Slow motes', what: 'A few specks hang around after.', dials: [amt('Amount', 300), spd, at, size(), reach(), ...over] },
  { key: 'smoke', name: 'Smoke', what: 'Smoke rolls off the edge.', dials: [amt('Strength', 200), spd, at, reach(), ['wind', 'Wind', 0, 300, '%'], ['dir', 'Wind direction', -180, 180, '°'], ['swirl', 'Swirl', 0, 300, '%'], ['wild', 'Randomness', 0, 300, '%'], ...over] },
  { key: 'settle', name: 'Settle', what: 'The card swells as it goes, or lands with a little bounce as it arrives.', dials: [amt('Strength', 250), spd, at] },
];
const whole = (v: number): number => Math.round(v * 1000) / 1000, HUNDRED = new Set<keyof Part>(['amt', 'spd', 'size', 'reach', 'wind', 'swirl', 'wild']);
const REST: Required<Part> = { amt: 1, spd: 1, at: 0, size: 1, reach: 1, end: 0, fade: 0, wind: 0, dir: 20, swirl: 0, wild: 0 };

export function flatten(b: Build): Flat {
  const f: Flat = { way: b.way === 'out' ? 1 : 0, art: b.art, artMs: b.artMs, speed: whole(b.speed * 100), edge: whole(b.edge * 100), body: whole((b.body ?? 1) * 100) };
  for (const { key, dials } of PARTS) {
    const p: Part | undefined = b[key];
    f[key] = p && p.amt !== 0 ? 1 : 0;
    // An end nobody set is 0: it ends by itself. One that was set fades for 150 ms unless told otherwise.
    for (const [k] of dials) { const v = p?.[k] ?? (k === 'fade' && p?.end !== undefined ? 150 : REST[k]); f[`${key}.${k}`] = whole(HUNDRED.has(k) ? v * 100 : v); }
  }
  return f;
}
export function unflatten(f: Flat, was: Build): Build {
  const out = { way: f.way ? 'out' : 'in', edge: f.edge! / 100, detail: was.detail, art: f.art!, artMs: f.artMs!, speed: f.speed! / 100, body: f.body! / 100 } as Build;
  for (const { key, dials } of PARTS) {
    if (!f[key]) { if (key === 'light' || key === 'glow' || key === 'settle') out[key] = { amt: 0 }; continue; }
    const p: Part = {};
    for (const [k] of dials) { const v = f[`${key}.${k}`]!; if ((k === 'end' && !v) || (k === 'fade' && !v && !f[`${key}.end`])) continue; p[k] = HUNDRED.has(k) ? v / 100 : v; }
    out[key] = p;
  }
  return out;
}

// ── what is kept ────────────────────────────────────────────────────────────
const KEY = 'ascent.cardform.v1', DEV = !!import.meta.env?.DEV;
export const shipped = Object.fromEntries(MOMENTS.map(([m]) => [m, flatten(BUILDS[m])])) as Record<Moment, Flat>;
const live = Object.fromEntries(MOMENTS.map(([m]) => [m, { ...shipped[m] }])) as Record<Moment, Flat>;
const same = (m: Moment): boolean => Object.keys(shipped[m]).every((k) => shipped[m][k] === live[m][k]);
/** Into the game, and into this browser: only what differs from what ships, so a new release is seen where nothing was moved. */
function put(m: Moment): void {
  tuneBuild(m, same(m) ? null : unflatten(live[m], BUILDS[m]));
  if (!DEV || typeof localStorage === 'undefined') return;
  const kept: Partial<Record<Moment, Flat>> = {};
  for (const [q] of MOMENTS) { const d = Object.entries(live[q]).filter(([k, v]) => shipped[q][k] !== v); if (d.length) kept[q] = Object.fromEntries(d); }
  try { localStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* not kept */ }
}
if (DEV && typeof localStorage !== 'undefined') {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Record<Moment, Flat>>;
    for (const [m] of MOMENTS) { for (const [k, v] of Object.entries(kept[m] ?? {})) if (k in shipped[m] && Number.isFinite(v)) live[m][k] = v; if (!same(m)) tuneBuild(m, unflatten(live[m], BUILDS[m])); }
  } catch { /* what ships */ }
}
export const flatOf = (m: Moment): Readonly<Flat> => live[m];
export function setFlat(m: Moment, k: string, v: number): void { if (k in live[m] && Number.isFinite(v)) { live[m][k] = v; put(m); } }
export function resetFlat(m: Moment): void { live[m] = { ...shipped[m] }; put(m); }
export function copyFlat(from: Moment, to: Moment): void { live[to] = { ...live[from] }; put(to); }

/** Every moment in the words of the page's "Copy my builds": what he pastes back. */
export function listBuilds(): string {
  return ['Card builds', ...MOMENTS.map(([m, name]) => {
    const f = live[m], said = (label: string, bits: string[]): string => (bits.length ? `${label} (${bits.join(', ')})` : label);
    const parts = PARTS.filter((p) => f[p.key]).map((p) => said(p.name.toLowerCase(), p.dials.filter(([k]) => (k === 'fade' ? f[`${p.key}.end`]! > 0 || f[`${p.key}.fade`]! > 0 : f[`${p.key}.${k}`] !== (HUNDRED.has(k) ? REST[k] * 100 : REST[k]))).map(([k, label, , , unit]) => `${label.toLowerCase()} ${f[`${p.key}.${k}`]}${unit === 'ms' ? ' ms' : unit}`)));
    return `${name}: ${said(f.way ? 'Center outward' : 'Edges inward', [`edge light ${f.edge}%`, `detail ${Math.round(BUILDS[m].detail * 100)}%`, ...(f.body === 100 ? [] : [`effect size ${f.body}%`])])}, ${parts.join(', ')}. Overall speed ${f.speed}%, art starts ${f.art} ms, art fade ${f.artMs} ms.`;
  })].join('\n');
}
