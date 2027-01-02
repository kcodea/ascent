import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useGame } from '../store';
import { ceremonyTiming } from './heroCeremonyTiming';
import { registerLaunchController, type HeroLaunchRequest } from './heroLaunchController';
import { goodLuckIntro, shouldPlayGoodLuckIntro } from '../goodLuck/goodLuckIntroStore';
import { beginLobbyRevealFor } from '../lobbyReveal/beginLobbyReveal';
import { lobbyPoolGate } from '../opponentPool/lobbyPoolGate';
import { poolNeededFor } from '../opponentPool/poolGate';
import { ensureSnapshotFallbackPool, ensureTrialPool } from '../remoteBoards';
import { pendingSetId } from '../locationReveal/pendingLocation';
import { PoolWaitPanel } from '../opponentPool/PoolWaitPanel';
import { launchVersusHero, useVersusAwaitingPick } from '../versus/versusStore';
import { PHONE_GPU } from '../phoneDiag';
import { usePartyHome } from '../partyHome/partyHomeFlag';
import { crumbLight, crumbTrail } from '../crashLog';
import { claimRipple, OPEN_S, PUSH, releaseRipple } from '../locationReveal/heroRipple';
import { boardArrives, LaunchCharge } from './launchCharge';
import { stageHost } from '../stage';
import { quietFrames } from './launchQuiet';
import { REVEAL_FLIGHT_WHOOSH, REVEAL_LOCK_SHIMMER } from '../lobbyReveal/lobbyRevealConfig';
import { playTailedClip } from '../sfx';
import { lobbyReveal } from '../lobbyReveal/lobbyRevealStore';
import { gameArtHold, gameArtReady, whenGameArtReady } from '../gameArt';
import { GameArtPanel } from '../GameArtCover';

/**
 * HERO SELECT CEREMONY — the launch curtain (hero-select-ceremony-blueprint.md §7).
 *
 * Mounted in Game, ABOVE HeroSelect, precisely because `pickHero()` clears `heroChoices` and unmounts the
 * whole picker (ceremony included) in the same state update that builds the run. The curtain is the only
 * ceremony piece that must outlive that unmount, so it owns the ordering:
 *
 *   cover (launchCoverMs) → pickHero() under full opacity → two rAF ticks so the freshly mounted Recruit
 *   screen completes its first layout → reveal (launchRevealMs) → unmount the div.
 *
 * Run construction (lobby warming + save write) is synchronous and heavy — doing it only once the cover is
 * opaque means it can never stutter a visible animation (§18).
 */

/** Fade helper: WAAPI when available, else snap to the final state (§19 — jsdom/legacy lacks el.animate;
 *  the launch must complete regardless). The final opacity is set inline up front so a cancelled or
 *  missing animation still leaves the element in the correct end state. */
function fade(el: HTMLElement | null, from: number, to: number, ms: number): Promise<void> {
  if (!el) return Promise.resolve();
  el.style.opacity = String(to);
  if (typeof el.animate !== 'function') return Promise.resolve();
  const anim = el.animate([{ opacity: from }, { opacity: to }], { duration: ms, easing: 'ease', fill: 'forwards' });
  // Swallow the AbortError a cancel() raises — cleanup must never surface as an unhandled rejection.
  // PHONE (R-TOUCH-RUN-MEMORY-01): drop the finished, filling animation. The inline opacity already holds the end
  // state, and a filling opacity animation keeps the full-screen curtain its own composited layer. Desktop unchanged.
  return anim.finished.then(() => { if (PHONE_GPU) anim.cancel(); }, () => undefined);
}

/** PHONE (R-TOUCH-RUN-MEMORY-01): mark the launch curtain fully opaque, so the hero select under it stops painting
 *  (touchUi.css `[data-launch-covered]`). Cleared before every reveal. A no-op on desktop. */
export function setLaunchCovered(on: boolean, phone: boolean = PHONE_GPU): void {
  if (!phone || typeof document === 'undefined') return;
  if (on) document.documentElement.setAttribute('data-launch-covered', '');
  else document.documentElement.removeAttribute('data-launch-covered');
}

/** Two animation frames = "Recruit has painted at least once" (§7 step 7). setTimeout fallback for
 *  environments without rAF. */
function twoFrames(): Promise<void> {
  if (typeof requestAnimationFrame !== 'function') {
    return new Promise((r) => setTimeout(r, 0));
  }
  return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
}

export function HeroLaunchCurtain() {
  const [req, setReq] = useState<HeroLaunchRequest | null>(null);
  const elRef = useRef<HTMLDivElement | null>(null);
  const resolveRef = useRef<(() => void) | null>(null);
  const [versusWait, setVersusWait] = useState(false);
  const [artWait, setArtWait] = useState(false);
  const awaitingFoe = useVersusAwaitingPick();
  // The party home look (DEV switch, off by default): the cover is the shell's navy, not the board's dark brown.
  const ph = usePartyHome();

  // Register with the module seam for our whole lifetime. The ceremony reaches us only through
  // requestLaunch() — no prop drilling across the Game tree.
  useEffect(() => {
    registerLaunchController((r) => new Promise<void>((resolve) => {
      resolveRef.current = resolve;
      setReq(r); // mounts the div; the effect below runs the sequence once it exists
    }));
    return () => registerLaunchController(null);
  }, []);

  useEffect(() => {
    if (!req) return;
    let dead = false; // Game itself unmounted mid-launch (dev hot reload) — stop touching the DOM
    const t = ceremonyTiming();
    // THE FRAME OPENS (R-LOCATION-06): the same picture holds the screen, pushing in on the hero from the press; the run is
    // built under it; then the hero's ring opens onto the board. Nothing here waits before it moves.
    const place = req.place && req.scene && !req.place.dead ? req.place : null;
    if (place) claimRipple(place); // hero select unmounts under it
    const uncover = async (el: HTMLElement | null): Promise<void> => {
      if (place && !place.dead) await place.fadeOff(t.launchRevealMs);
      else await fade(el, 1, 0, t.launchRevealMs);
    };
    let charge: LaunchCharge | null = req.charge ?? null;
    const finish = () => {
      charge?.destroy();
      if (place) releaseRipple(place);
      lobbyReveal.release();
      gameArtHold.release();
      setArtWait(false);
      resolveRef.current?.();
      resolveRef.current = null;
      setVersusWait(false);
      setReq(null); // unmount the div — no idle fullscreen layer left behind (§18)
    };
    void (async () => {
      const el = elRef.current;
      // Crash-log trail (phones; R-TOUCH-CRASH-REPORT-02): light steps, the curtain is animating.
      crumbLight('launch cover');
      if (place && req.scene && el) {
        playTailedClip(REVEAL_LOCK_SHIMMER.clip, 'ceremony', { gain: 0.2, rate: 0.9 });
        place.show(el, req.scene, { x: 0, y: 0 });
        el.style.opacity = '1';
        if (useGame.getState().pendingMode !== 'versus') place.still();
        const held = place.hold();
        charge ??= new LaunchCharge(stageHost(), req.scene, place.loc);
        charge.start({ ...PUSH, origin: place.heart() });
        await held;
      } else {
        await fade(el, 0, 1, t.launchCoverMs);
      }
      if (dead) return;
      setLaunchCovered(true);
      crumbLight('launch covered');
      // OPPONENT POOL GATE (fix 2026-09-28): a lobby that seats recorded player runs waits here, under full
      // cover, until the opponent pool has loaded. Instant when it already has (the usual case: it loads at
      // startup). Otherwise the panel shows "Finding opponents...", and an unreachable pool becomes an explicit
      // Retry / Play anyway / Back to menu choice instead of a silent all-bot table.
      const pre = useGame.getState();
      // OPPONENTS FIRST (R-RANKED-OPPONENTS-FIRST-01): a ranked table picked at Play with no recorded seat (the pool
      // was unreachable and the player chose Play anyway) needs no pool now, so it is not asked again.
      const table = pre.pendingMode === 'lobby' && pre.rankedEntry?.seed === pre.pendingSeed ? pre.rankedEntry?.table : undefined;
      const tableNeedsPool = !table || table.seats.some((x) => x.kind === 'snapshot');
      if (poolNeededFor(pre.pendingMode, pre.practiceDraft) && tableNeedsPool) {
        // A Practice game draws the rank picked on its setup screen (R-PRACTICE-RANK-01), which may not be the rank
        // the pool was loaded for: wait for that rank's sample too (God Mode keeps the pool on hand, as before).
        const outcome = await lobbyPoolGate.run({ matchBand: pre.pendingMode === 'practice' && pre.practiceDraft.godMode !== true });
        if (dead) return;
        if (outcome === 'cancel') {
          useGame.getState().openTitle();
          await twoFrames();
          if (dead) return;
          setLaunchCovered(false);
          charge?.release();
          await uncover(el);
          if (!dead) finish();
          return;
        }
        // AN UNRANKED TRIAL (R-UNRANKED-05): its own pool lane too. Usually already here (fetched when the hero picker
        // opened); one short attempt otherwise, and the table falls back to the Ranked pool on hand (R-UNRANKED-02).
        if (pre.pendingMode === 'lobby' && pre.pendingTrial) {
          await ensureTrialPool(pre.pendingTrial);
          if (dead) return;
        }
        // SNAPSHOT FALLBACK (R-LOBBY-FALLBACK-01): a set that fills from another set's recorded games (Cascades) needs
        // those on hand before the table is picked. A no-op for every other set; one short attempt otherwise.
        // The same for a Season 1 place, which borrows the newest games that fit it (R-SEASON-04).
        await ensureSnapshotFallbackPool(pendingSetId(pre));
        if (dead) return;
      }
      // VERSUS (owner 2026-10-14: the game start of a lobby game, 1:1): the run is the match's, built once both
      // heroes are locked; the cover holds until it is on screen, then the Good Luck intro plays as below.
      const versusStart = useGame.getState().pendingMode === 'versus';
      gameArtHold.hold(); // the board does not mount until this game's pictures are here and the reveal has begun (below)
      if (versusStart) {
        setVersusWait(true);
        await launchVersusHero(req.heroId);
        if (dead) return;
        setVersusWait(false);
      }
      // Fully covered: NOW build the run. This is the synchronous heavy step (createRun/createLobbyRun +
      // warmLobbyDrivers + writeSave) and it also unmounts HeroSelect behind us.
      try {
        if (!versusStart) useGame.getState().pickHero(req.heroId);
        crumbLight('run built');
        // NO POP-IN (R-PERF-GAME-ART-HOLD-01): the table is known now, so are all eight players' skins. Usually they are
        // all here and nothing waits; otherwise the cover stays until they are.
        if (!useGame.getState().showTitle && !gameArtReady(useGame.getState().run)) {
          setArtWait(true);
          await whenGameArtReady(useGame.getState().run);
          if (dead) return;
          setArtWait(false);
        }
        // THE "GOOD LUCK" INTRO (owner ask 2026-09-24): a real lobby / Practice start comes up on a DIMMED
        // board with the words over it, and the shop clock holds until they fade. Begun here, while the cover
        // is still opaque, so the overlay is already dimming the board by the time the reveal below lifts.
        const st = useGame.getState();
        const started = !versusStart || st.run.mode === 'versus'; // a Versus match that ended at Hero Select starts nothing
        const replaying = st.replaySession != null;
        // THE LOBBY REVEAL (owner 2026-10-31): every hero of the game shown, then flown to the rail, BEFORE the Good
        // Luck words and the clock. Begun first, so the intro's first render already waits behind it.
        if (started && place) lobbyReveal.hold(); // its line-up waits for the ring to open (its dim stands from the start, R-START-FLASH-01)
        if (started) beginLobbyRevealFor(st.run, { replaying });
        if (started && shouldPlayGoodLuckIntro(st.run, { replaying })) goodLuckIntro.begin();
      } catch (err) {
        // §19 "run construction throws": don't strand the player on a black screen. We log and reveal —
        // heroChoices is untouched on a throw, so the picker is still there underneath. (The blueprint's
        // Retry/Return panel is a later phase.)
        console.error('[heroLaunch] run construction failed', err);
      }
      gameArtHold.release();
      await twoFrames();
      if (dead) return;
      crumbLight('launch reveal');
      setLaunchCovered(false);
      if (place && !place.dead && !useGame.getState().showTitle) {
        await quietFrames();
        if (dead) return;
        playTailedClip(REVEAL_FLIGHT_WHOOSH.clip, 'ceremony', { gain: 0.6, tail: { fadeOutMs: 200, reverbMix: 0, reverbSec: 0.5 } });
        if (charge) boardArrives(charge.heart(), OPEN_S * 1000);
        charge?.release();
        await place.open(() => {
          if (el) el.style.pointerEvents = 'none'; // the motes drift on over a board that is already the player's
          lobbyReveal.release();
        });
      } else {
        await uncover(el);
      }
      if (dead) return;
      finish();
      // Not cancelled with this effect (finish() unmounts it at once): a few store-only timers, phones only.
      crumbTrail('first shop', undefined, true);
    })();
    return () => { dead = true; setLaunchCovered(false); lobbyPoolGate.cancel(); charge?.destroy(); if (place) releaseRipple(place); lobbyReveal.release(); gameArtHold.release(); };
  }, [req]);

  if (!req) return null;
  // The accent feeds the center glow via a CSS var; the glow itself is a static radial-gradient whose
  // opacity rides the div's fade — no paint-property animation (repo perf contract).
  return (
    <>
      <div
        ref={elRef}
        className={`hsc-curtain${req.place && req.scene ? ' rip' : ph ? ' ph' : ''}`}
        style={{ '--hsc-accent': req.accent } as CSSProperties}
        aria-hidden="true"
      />
      <PoolWaitPanel gate={lobbyPoolGate} />
      {artWait && <GameArtPanel />}
      {versusWait && awaitingFoe && (
        <div className="pool-wait" role="status" aria-live="polite">
          <div className="vspanel pool-wait-delay">
            <div className="vspanel-title">Waiting for your opponent</div>
            <div className="vspanel-body">Both heroes are revealed once both players have chosen.</div>
          </div>
        </div>
      )}
    </>
  );
}
