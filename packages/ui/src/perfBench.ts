import gsap from 'gsap';
import { useGame } from './store';
import { useProgression } from './progression/progressionStore';
import { pixiFx } from './pixiFx';
import { ensureDefsReady, playDef } from './fx/playDef';
import { livePlaysSnapshot } from './fx/fxBudget';
import { combatSide, makeRng, simulate } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { FAN_PARTICLE_BUDGETS } from './fx/fanBudget';
import { useSpectatorEnd } from './live/spectatorEnd';
import { RAPID_FX, STAT_ROLL } from './fx/rapidConfig';
import { shopFxDropped, shopFxPending } from './fx/shopFxQueue';
import { shopActionPressure } from './fx/actionPressure';

/**
 * PROD-BUILD BENCH HANDLES (perf report 2026-09-30). `docs/performance.md`'s rule is that a slowness number only
 * counts against the PRODUCTION build, but every FX/store console handle is DEV-only, so a prod bundle could not
 * be driven into a measured scene. Built with `VITE_PERF_BENCH=1` (`npm run build:web` with the variable set),
 * this puts `window.__bench` on the page: the store, the FX overlay and `playDef`. Player builds never set the
 * variable, and the static check lets Rollup drop the whole block (the same shape as `VITE_CRATE_PREVIEW`).
 */
export function installPerfBench(): void {
  if (import.meta.env.VITE_PERF_BENCH !== '1' || typeof window === 'undefined') return;
  (window as unknown as Record<string, unknown>).__bench = {
    store: useGame,
    // GSAP itself (perf:gauntlet --anim-census, 2026-10-27): lists the tweens alive during a scene, since GSAP's ticker
    // writes (and reads) styles every frame with no app code on the stack, which a trace cannot attribute.
    gsap,
    // The gate's particle layer (perf:gauntlet round probe, 2026-10-27): is it busy / visible in a quiet shop?
    gateFx: () => import('./rankedGate/gateFx').then((m) => m.gateFx),
    // The progression store (UI refinement 2026-10-16): a bench capture can show the signed-in menus (Collection plaque).
    progression: useProgression,
    // The spectator's end notice (phone menus pass 2026-10-24): a bench capture can show it without watching a game.
    spectatorEnd: useSpectatorEnd,
    pixiFx,
    playDef,
    ready: ensureDefsReady,
    livePlays: livePlaysSnapshot,
    // A hand-built fight for a combat measurement (Gasket's 7v7, 2026-10-11): `simulate` a chosen pair of boards and
    // drop the result into a throwaway run's `lastCombat`, so a prod bundle can replay exactly the scene under test.
    combat: { simulate, makeRng, combatSide, cards: CARD_INDEX },
    // The per-def fan budgets (`fx/fanBudget.ts`), writable on a bench build only, so one bundle can A/B a budget.
    fanBudgets: FAN_PARTICLE_BUDGETS as Record<string, number>,
    // The rapid-input presentation's dials and the stat roll's step (`fx/rapidConfig.ts`), writable on a bench build
    // only, so `npm run perf:apm -- --rapid '{...}'` can measure one bundle with and without each part.
    rapidFx: RAPID_FX as Record<string, number | boolean>,
    statRoll: STAT_ROLL,
    shopFx: { pending: shopFxPending, dropped: shopFxDropped, pressure: shopActionPressure },
    // VERSUS end-to-end (2026-10-24, Versus Group phase 3): the session store and its actions, the spectate store, and the
    // sim (its public entrypoint), so a bench build can be driven through a whole live match by CDP. Loaded on demand.
    versus: () => import('./versus/versusStore'),
    // VERSUS DUOS (2026-10-25): the pass lob, the teammate view and the hand-off state, for a bench capture / CDP drive.
    duos: () => Promise.all([import('./versus/passLob'), import('./versus/teammateView'), import('./versus/duosCombat')]).then(([lob, view, combat]) => ({ ...lob, ...view, ...combat })),
    spectate: () => import('./versus/spectate'),
    // LIVE LOBBY WATCH (the game session's two-tab check, R-SESSION-CF-01): watch a live lobby / Practice game by id.
    live: () => import('./live/liveWatch'),
    // THE THEATER (2026-12-03, R-SPECTATE-THEATER-01): a fake moving directory and the rail around any game on screen,
    // so the watch screen's frame time can be measured with the rail open and closed on a prod bundle.
    liveRoom: () => Promise.all([import('./live/liveRoomStore'), import('./live/liveRoomDev'), import('./live/spectatorPrefs')])
      .then(([store, dev, prefs]) => ({ ...store, ...dev, ...prefs })),
    // The Versus test bots (2026-10-25, the Duos swap measurement): a bench build seats its own bots, as the dev tuner does.
    bots: () => import('./versus/versusBot'),
    sim: () => import('@game/sim'),
    // THE LOBBY REVEAL (2026-10-31): start it over a hand-set run (a Versus 1v1 screen offline) for a frame capture.
    lobbyReveal: () => Promise.all([import('./lobbyReveal/beginLobbyReveal'), import('./lobbyReveal/lobbyRevealStore')]).then(([b, s]) => ({ ...b, ...s })),
    // THE LOCATION REVEAL (2026-11-29, the Cascades): start Practice through its gate, so a bench build can be driven into a location's reveal.
    locationReveal: () => import('./locationReveal/startPractice'),
    db: () => import('./remoteBoards').then((m) => m.supabaseClient()),
    // THE DUOS BEATS (2026-11-10): the sound cues and the announcer, so a headless drive can count which cue fired at
    // which moment (nobody hears a headless run: the calls are the evidence).
    sfx: () => import('./sfx').then((m) => m.sfx),
    // HERO ATTACKS (2026-12-06, the seven-attack PR): play one style between the shop portraits, exactly as its tuner
    // does, so a frame capture measures the attack on a prod bundle. Resolves when the attack ends (or false: no runner /
    // no portraits). Bench builds only, like everything here.
    heroAttack: (style: string, side: 'player' | 'opp', damage = 40, parts = 7) =>
      Promise.all([import('./heroBlast/HeroAttackPreview'), import('./heroAttack/attackDemo')]).then(([p, d]) => {
        const run = p.heroAttackPreviewRunner(style);
        if (!run) return false;
        return new Promise<boolean>((resolve) => {
          void d.playAttackDemo(side, run, { board: d.boardOfDamage(damage, parts), speed: 1, sound: false, safety: true }, () => resolve(true))
            .then((h) => { if (!h) resolve(false); });
        });
      }),
    announcer: () => import('./announcer'),
  };
}
