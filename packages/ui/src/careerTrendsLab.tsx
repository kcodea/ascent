/**
 * TRENDS LAB (DEV only): `?trendslab=1` opens the party home's Career page on its Trends tab with a SAMPLE career, so the
 * Trends layout can be built and reviewed without a signed-in account or a backend. `?trendslab=empty` shows a brand new
 * account and `?trendslab=few` one with two games. Dropped from a production build (Game.tsx guards the import with
 * `import.meta.env.DEV`). The sample is seeded, so a screenshot is the same every time.
 */
import { lazy, Suspense, useMemo, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { HEROES } from '@game/sim';
import type { Tribe } from '@game/core';
import { stageHost } from './stage';
import { TrendsDashboard } from './careerTrendsDash';
import type { CareerRun, TrendWindow } from './careerData';
import { currentScope, pickSeason, scopeOptions, scopeRuns, windowFor, type CareerScope } from './careerScope';
import { POINTS_PER_DIVISION } from './rank/types';
import { heroThumb } from './art';
import { heroPortrait } from './skins/skins';

const PhCareer = lazy(() => import('./partyHome/pages/career/PhCareer').then((m) => ({ default: m.PhCareer })));

const DAY = 86_400_000;
/** The MMR a placement earns in the sample (a rough lobby ladder). */
const PLACE_DELTA = [0, 62, 41, 24, 9, -11, -26, -41, -57];
const TRIBES: Tribe[] = ['demon', 'beast', 'dragon', 'undead', 'mech', 'kobold', 'dwarf'] as Tribe[];

/** A seeded sample career, oldest first: `n` lobby runs over `days` days ending an hour before `nowMs`. Pure. */
export function sampleCareer(n: number, days: number, nowMs: number, seed = 7): CareerRun[] {
  let s = seed >>> 0;
  const rnd = (): number => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const heroes = HEROES.slice(0, 12).map((h) => h.id);
  const favourites = heroes.slice(0, 4);
  let mmr = 2150;
  const out: CareerRun[] = [];
  for (let i = 0; i < n; i++) {
    // Games bunch into evenings: a steady spread with a little jitter, the newest an hour ago.
    const atMs = nowMs - DAY / 24 - (n - 1 - i) * ((days * DAY) / Math.max(1, n)) - rnd() * DAY * 0.2;
    const skill = 0.32 + (i / n) * 0.18; // gets better over the season
    const r = rnd();
    const placement = r < skill * 0.55 ? 1 : r < skill ? 2 + Math.floor(rnd() * 2) : r < 0.78 ? 4 + Math.floor(rnd() * 2) : 6 + Math.floor(rnd() * 3);
    const delta = PLACE_DELTA[placement]! + Math.round((rnd() - 0.5) * 8);
    mmr = Math.max(0, mmr + delta);
    const heroId = rnd() < 0.65 ? favourites[Math.floor(rnd() * favourites.length)]! : heroes[Math.floor(rnd() * heroes.length)]!;
    out.push({
      id: 1000 + i, heroId, at: new Date(atMs).toISOString(), atMs, wave: 10 + Math.floor(rnd() * 6), wins: 0, losses: 0, draws: 0,
      placement, goldSpent: 120 + Math.floor(rnd() * 80), apt: 2.2 + rnd() * 1.6, ratingDelta: delta, ratingAfter: mmr, seed: i,
      dominantTribe: TRIBES[Math.floor(rnd() * TRIBES.length)]!, mode: 'ladder', board: null, detailed: false, runes: [], replayRowId: null,
      durationMs: 14 * 60_000 + Math.floor(rnd() * 10 * 60_000), lobbyStrength: null, rank: Math.floor(mmr / POINTS_PER_DIVISION),
    } as CareerRun);
  }
  return out;
}

function Lab({ variant }: { variant: string }) {
  const nowMs = useMemo(() => Date.now(), []);
  // The sample's games run through three seasons' places, so the Season and Location picks can be tried here (R-SEASON-06).
  const [scope, setScope] = useState<CareerScope>(currentScope);
  const every = useMemo(() => (variant === 'empty' ? [] : variant === 'few' ? sampleCareer(2, 2, nowMs, 3) : sampleCareer(140, 60, nowMs)).map((r, i, a) => ({ ...r, setId: i < a.length * 0.2 ? 'set2' as const : i < a.length * 0.4 ? 'set5' as const : (['set7', 'set8', 'set9'] as const)[i % 3]! })), [variant, nowMs]);
  const runs = useMemo(() => scopeRuns(every, scope), [every, scope]);
  const choices = scopeOptions(every, scope);
  const [window_, setWindow] = useState<TrendWindow>(30);
  const live = runs.length ? runs[runs.length - 1]!.ratingAfter : null;
  const placed = runs.filter((r) => r.placement !== null);
  const top4 = placed.length ? Math.round((placed.filter((r) => r.placement! <= 4).length / placed.length) * 100) : null;
  const avg = placed.length ? Math.round((placed.reduce((a, r) => a + r.placement!, 0) / placed.length) * 10) / 10 : null;
  const mmr = live ?? 0;
  return (
    <Suspense fallback={null}>
      <PhCareer
        ready own name="SampleLynx" loading={false} back={{ label: 'Close lab', onClick: closeTrendsLab }} title={null} addFriend={null}
        pageState={null} profileArt={undefined} favoriteHero="None yet" level={null} onCreateAccount={null}
        stats={{ games: runs.length, firsts: placed.filter((r) => r.placement === 1).length, top4Pct: top4, losses: placed.filter((r) => r.placement! > 4).length, avgPlacement: avg, tribe: runs.length ? 'Demon' : null }}
        rank={runs.length ? { divisionIndex: Math.floor(mmr / POINTS_PER_DIVISION), points: mmr % POINTS_PER_DIVISION } : null}
        mmr={mmr} rankPending={false} userId={null} tab="trends" onTab={() => {}} achievementsOn={false} tabSub=""
        scope={choices ? { ...scope, ...choices, onSeason: (v) => { setScope(pickSeason(every, scope, v)); setWindow(windowFor(v)); }, onPlace: (v) => setScope({ ...scope, place: v }) } : null}
        history={{ filter: null, state: null, view: null }}
        heroes={{ list: [], sort: 'games' as never, onSort: () => {}, onPick: () => {}, art: () => undefined, state: null }}
        trends={{ window: window_, onWindow: setWindow, body: <TrendsDashboard runs={runs} window_={window_} nowMs={nowMs} live={live} own art={(id) => heroThumb(heroPortrait(id, null))} onOpenRun={() => {}} /> }}
        practice={{ state: null, view: null }} achievements={null}
      />
    </Suspense>
  );
}

let host: HTMLDivElement | null = null;
let root: Root | null = null;

export function openTrendsLab(variant: string): void {
  if (host || typeof document === 'undefined') return;
  host = document.createElement('div');
  host.className = 'trendslab';
  host.style.cssText = 'position:fixed;inset:0;z-index:460;overflow:hidden;background:radial-gradient(120% 90% at 50% 0%, #1d2c52 0%, #0d162d 55%, #070c19 100%);';
  // The DEV perf panel would sit over the page in every screenshot: hidden while the lab is open.
  const hide = document.createElement('style');
  hide.textContent = '.perfhud{display:none !important}';
  host.appendChild(hide);
  stageHost().appendChild(host);
  const mount = document.createElement('div');
  mount.style.cssText = 'display:contents';
  host.appendChild(mount);
  root = createRoot(mount);
  root.render(<Lab variant={variant} />);
}

export function closeTrendsLab(): void {
  root?.unmount();
  host?.remove();
  host = null; root = null;
}
