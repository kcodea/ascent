/**
 * THE FIGHT BENCH (R-PHONE-FIGHT-BENCH-01, owner 2026-12-22: "we need it to be 60 though").
 *
 * `?fightbench=1` plays ONE fixed heavy 7v7 fight several times on the device itself, each time with one thing switched
 * off, and shows them side by side. A PC slowed down is not an iPhone: which switch brings the phone back to 60 is what
 * says where the time goes. Each run is its own page load (two of the switches are read at load), so nothing one run
 * leaves behind helps or hurts the next. The first setup runs again at the end: if the two differ, the phone got hot or
 * the numbers are noise.
 *
 * `busy` is the main thread's own work per frame (script, styles, layout, paint). Late frames with a small `busy` mean
 * the graphics side is what is behind.
 *
 * It plays in a God Mode Practice game, which is never saved, and puts back the settings it touches. Loaded only with
 * the flag (Game.tsx).
 */
import { CARD_INDEX } from '@game/content';
import { combatSide, makeRng, simulate, type Keyword, type Minion } from '@game/core';
import { useGame } from './store';
import { PHONE_DIAG_KEY, type PhoneDiagFlag } from './phoneDiag';

export const FIGHT_BENCH_KEY = 'ascent.fightbench.v1';
const FIGHT_MS = 22_000;
const SETTLE_MS = 2500;
/** Settings the bench writes on the way, put back at the end. */
const TOUCHED = [PHONE_DIAG_KEY, 'ascent.practiceconfig', 'ascent.godmode.round', 'ascent.practicetimer'];

export interface FightVariant { id: string; label: string; diag?: PhoneDiagFlag; css?: string }
export const FIGHT_VARIANTS: readonly FightVariant[] = [
  { id: 'full', label: 'As it is' },
  { id: 'nofx', label: 'No effects', diag: 'nofx' },
  { id: 'res1', label: 'Softer effects', diag: 'res1' },
  { id: 'noblend', label: 'No blending', css: '*,*::before,*::after{mix-blend-mode:normal!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}' },
  { id: 'nofilter', label: 'No glows', css: '*,*::before,*::after{filter:none!important;box-shadow:none!important;text-shadow:none!important}' },
  { id: 'full2', label: 'As it is, again' },
];

export interface FightNumbers { fps: number; low: number; late: number; over50: number; worst: number; busy: number; frames: number }
export interface FightBenchState { i: number; results: Record<string, FightNumbers>; saved: Record<string, string | null> }

/** Pure: the numbers of one fight. `dts` are frame times and `busy` the main thread's work in each, ms. */
export function fightNumbers(dts: readonly number[], busy: readonly number[]): FightNumbers {
  const total = dts.reduce((a, b) => a + b, 0);
  let low = Infinity;
  // The worst two seconds: a dip the average hides.
  for (let a = 0, b = 0, ms = 0; b < dts.length; b++) {
    ms += dts[b]!;
    while (ms - dts[a]! >= 2000) ms -= dts[a++]!;
    if (ms >= 2000) low = Math.min(low, ((b - a + 1) / ms) * 1000);
  }
  const fps = total > 0 ? (dts.length / total) * 1000 : 0;
  const count = (over: number): number => dts.filter((d) => d > over).length;
  return {
    fps: Math.round(fps), low: Math.round(Number.isFinite(low) ? low : fps),
    late: dts.length ? Math.round((count(25) / dts.length) * 1000) / 10 : 0, over50: count(50),
    worst: Math.round(Math.max(0, ...dts)), frames: dts.length,
    busy: busy.length ? Math.round((busy.reduce((a, b) => a + b, 0) / busy.length) * 10) / 10 : 0,
  };
}

export function fightBenchSummary(results: Readonly<Record<string, FightNumbers>>, build: string): string {
  return [
    `ASCENT fight bench ${build}`,
    ...FIGHT_VARIANTS.flatMap((v) => {
      const r = results[v.id];
      return r ? [`${v.label}: ${r.fps} fps, lowest ${r.low}, late ${r.late}%, over 50 ms ${r.over50}, worst ${r.worst} ms, busy ${r.busy} ms`] : [`${v.label}: did not run`];
    }),
  ].join('\n');
}

const sleep = (ms: number): Promise<void> => new Promise((r) => { window.setTimeout(r, ms); });
async function waitFor(cond: () => boolean, ms: number): Promise<boolean> {
  const t0 = performance.now();
  while (!cond()) { if (performance.now() - t0 > ms) return false; await sleep(200); }
  return true;
}

/** The same two full boards and the same seed every time: minions of tier 4 and up whose effects act in a fight. */
export function benchFight(): ReturnType<typeof simulate> {
  const ids = Object.values(CARD_INDEX)
    .filter((d) => d.tier >= 4 && !d.spell && !d.token && typeof d.attack === 'number' && /eath|ttack|allyDied|start|ally/.test(JSON.stringify(d.effects ?? [])))
    .map((d) => d.id).sort();
  const board = (side: string, from: number): Minion[] => Array.from({ length: 7 }, (_, i) => {
    const d = CARD_INDEX[ids[(i * 7 + from) % ids.length]!]!;
    const extra: Keyword[] = i % 3 === 0 ? ['DS'] : i % 3 === 1 ? ['R'] : [];
    return { uid: `${side}${i}`, cardId: d.id, attack: 14, health: 46, keywords: [...(d.keywords ?? []), ...extra], golden: i % 2 === 0, tribe: d.tribe } as Minion;
  });
  return simulate(board('p', 0), board('e', 3), makeRng(7), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 6 }));
}

function read(): FightBenchState | null {
  try { return JSON.parse(sessionStorage.getItem(FIGHT_BENCH_KEY) ?? 'null') as FightBenchState | null; } catch { return null; }
}

/** Record frames until the fight's return gem lights, or for `FIGHT_MS`. */
async function record(): Promise<FightNumbers> {
  const dts: number[] = [];
  const busy: number[] = [];
  let last = 0;
  let on = true;
  let asked = 0;
  // A message posted from a frame callback lands once that frame's script, styles, layout and paint are done.
  const ch = new MessageChannel();
  ch.port1.onmessage = () => { busy.push(performance.now() - asked); };
  const tick = (t: number): void => {
    if (!on) return;
    if (last) dts.push(t - last);
    last = t;
    asked = t;
    ch.port2.postMessage(0);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  await waitFor(() => !!document.querySelector('.etbwrap.ready'), FIGHT_MS);
  on = false;
  ch.port1.close();
  return fightNumbers(dts, busy);
}

/** One page load = one fight. Resolves with the summary after the last one; before that the page reloads itself. */
export async function runFightBench(onStep: (s: string) => void): Promise<string> {
  const st: FightBenchState = read() ?? { i: 0, results: {}, saved: Object.fromEntries(TOUCHED.map((k) => [k, localStorage.getItem(k)])) };
  const restore = (): void => {
    for (const k of TOUCHED) { const v = st.saved[k]; if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); }
  };
  const goTo = (i: number): void => {
    st.i = i;
    const diag = FIGHT_VARIANTS[i]?.diag;
    if (diag) localStorage.setItem(PHONE_DIAG_KEY, JSON.stringify({ [diag]: 1 })); else localStorage.removeItem(PHONE_DIAG_KEY);
    sessionStorage.setItem(FIGHT_BENCH_KEY, JSON.stringify(st));
    window.location.reload();
  };
  if (st.i === 0 && localStorage.getItem(PHONE_DIAG_KEY)) { goTo(0); return new Promise(() => { /* reloading */ }); } // the first run must have no switch on
  const v = FIGHT_VARIANTS[st.i]!;
  onStep(`${st.i + 1} of ${FIGHT_VARIANTS.length}, ${v.label.toLowerCase()}`);
  try {
    await waitFor(() => !document.getElementById('bootsplash') && !!document.querySelector('.phsn-tab, .ph-start'), 120_000);
    await sleep(2000);
    const g = useGame.getState;
    g().setPracticeDraft({ godMode: true });
    useGame.setState({ showTitle: false });
    g().confirmPracticeSetup();
    if (!(await waitFor(() => (g().heroChoices?.length ?? 0) > 0, 15_000))) throw new Error('no hero select');
    await sleep(1500);
    const heroes = g().heroChoices ?? [];
    g().pickHero(heroes.includes('warden') ? 'warden' : heroes[0]!);
    await sleep(8000);
    if (v.css) document.head.appendChild(Object.assign(document.createElement('style'), { textContent: v.css }));
    useGame.setState({ run: { ...g().run, wave: 12, phase: 'combat', lastCombat: benchFight() } });
    await sleep(SETTLE_MS);
    st.results[v.id] = await record();
  } catch (e) { console.error('[fightbench]', e); }
  if (st.i + 1 < FIGHT_VARIANTS.length) { goTo(st.i + 1); return new Promise(() => { /* reloading */ }); }
  sessionStorage.removeItem(FIGHT_BENCH_KEY);
  restore();
  return fightBenchSummary(st.results, `${__APP_VERSION__}+${__BUILD_SHA__}`);
}
