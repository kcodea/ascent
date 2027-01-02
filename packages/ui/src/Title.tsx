import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { rankedLockReason } from './latestVersion';
import { LEARN_ANCIENTS, LEARN_ASCENT } from '@game/sim';
import { sfx } from './sfx';
import { anyPageOpen, prepareRankedDeal, useGame } from './store';
import { abandonWarningOf } from './rank/ratedRun';
import { DUOS_CONFIRM_TEXT, DUOS_CONFIRM_TITLE, RANKED_CONFIRM_EXIT_MS, RANKED_CONFIRM_NO, RANKED_CONFIRM_TEXT, RANKED_CONFIRM_TITLE, RANKED_CONFIRM_YES } from './rank/rankedEntry';
import { warmRankedGate } from './rankedGate/RankedGate';
import { cancelRankedGate, rankedGateInFlight, requestRankedGate } from './rankedGate/rankedGateController';
import { revealForPending } from './locationReveal/startPractice';
import { getCourseProgress, skipCourse } from './tutorial/tutorialProfile';
import { AncientsPrompt, shouldShowAncientsPrompt } from './tutorial/AncientsPrompt';
import { ancientsLiveForPrompt } from './tutorial/ancientsLive';
import { schedulePrefetchSocial } from './socialPrefetch';
import { enterDuosParty, resumeVersusMatch } from './versus/versusStore';
import { defaultPartyName } from './versus/playParty';
import { versusEnabled } from './versus/versusFlag';
import { crumb, crumbTrail } from './crashLog';
import { UpdatedPanel } from './UpdatedPanel';
import { PhPageGuard } from './partyHome/shell/PhPageGuard';
import { isPhone } from './deviceClass';
import { whenEntered } from './entered';

/** THE PARTY HOME (owner 2026-11-02; partyHome/PartyHome.tsx) and its two prompts, loaded lazily. */
const PartyHome = lazy(() => import('./partyHome/PartyHome'));
const PhTutorialPrompt = lazy(() => import('./partyHome/PhPrompts').then((m) => ({ default: m.PhTutorialPrompt })));
const PhRankedPrompt = lazy(() => import('./partyHome/PhPrompts').then((m) => ({ default: m.PhRankedPrompt })));

/**
 * The title screen: the game's front door, shown at boot and after a run ends. What it draws is the PARTY HOME
 * (partyHome/PartyHome.tsx: the modes, the Duos party and the Versus rooms in one screen, under the shell's top nav).
 * This component keeps what sits around it: the shell's page attributes, the tutorial and Ancients nudges, and the
 * ranked confirmation. A single store flag (`showTitle`) drives it, no router.
 */
export function Title() {
  const showTitle = useGame((s) => s.showTitle);
  const titleView = useGame((s) => s.titleView);
  const startLobby = useGame((s) => s.startLobby);
  const startTutorial = useGame((s) => s.startTutorial);
  const playerName = useGame((s) => s.playerName);
  const practiceOpen = useGame((s) => s.practiceSetupOpen);
  // The app shell's attribute (partyHome/shell/shell.css): the menus (the title and the pages over it, before a run) wear
  // the top nav. A run drops it, so the game keeps its own corners and docks.
  const gameMenuOpen = useGame((s) => s.gameMenuOpen);
  const shellOn = (showTitle || practiceOpen) && !gameMenuOpen;
  // A page opened from the in-game menu wears the shell too, only while it is open, so a game in play never pays for it.
  const anyPage = useGame(anyPageOpen);
  const pageOverGame = gameMenuOpen && anyPage;
  const shellAttr = shellOn || pageOverGame;
  // Before the first paint: the shell's first frame must already be the shell's.
  useLayoutEffect(() => {
    const html = document.documentElement;
    html.toggleAttribute('data-ph-shell', shellAttr);
    html.toggleAttribute('data-ph-ingame', pageOverGame);
    // COMPACT (phones, short windows): the shell's icon-only nav, one scrolling tab row and the friends drawer.
    // THE SHELL's SCALE (one rule on every device): the menus' own layout height, measured off the title screen (it fills
    // the same box the menu pages do: the stage on a scaled desktop, the window on a phone's plain fit), so the unit never
    // depends on how a device happens to scale. Measured on mount and on a resize, never per frame.
    const ts = document.querySelector<HTMLElement>('.titlescreen');
    const measure = (): void => {
      // In a game there is no title: the stage's layout height, capped by what the window really shows in that layout (a window
      // that ignores the viewport meta lays out at its own size while the stage still reads the design height).
      const stage = document.getElementById('stage');
      const k = stage && stage.offsetHeight > 0 ? stage.getBoundingClientRect().height / stage.offsetHeight : 1;
      const h = ts?.offsetHeight || (stage?.offsetHeight ? Math.min(stage.offsetHeight, window.innerHeight / (k || 1)) : window.innerHeight);
      html.style.setProperty('--ph-h', `${h}px`);
      html.toggleAttribute('data-ph-compact', shellAttr && (isPhone() || h < 700));
      // THE PHONE's MENU runs down the left edge (PhSideNav.tsx, R-PHONE-SIDENAV-01). Never on a page opened in a game: that has no menu.
      html.toggleAttribute('data-ph-side', shellAttr && !pageOverGame && isPhone());
      html.toggleAttribute('data-ph-laptop', shellAttr && window.innerHeight <= 900);
    };
    measure();
    // A page opened over a phone's zoomed game: the stage takes the menus' scale just after this, so measure once more.
    const again = pageOverGame ? requestAnimationFrame(measure) : 0;
    const ro = typeof ResizeObserver === 'function' && ts ? new ResizeObserver(measure) : null;
    ro?.observe(ts!);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(again); ro?.disconnect(); window.removeEventListener('resize', measure);
      html.removeAttribute('data-ph-shell'); html.removeAttribute('data-ph-ingame'); html.removeAttribute('data-ph-compact'); html.removeAttribute('data-ph-side'); html.removeAttribute('data-ph-laptop'); html.style.removeProperty('--ph-h');
    };
  }, [shellAttr, pageOverGame]);
  const account = useGame((s) => s.account);
  const savedRun = useGame((s) => s.savedRun);
  // Ready marker: the desktop smoke (apps/desktop/main.cjs runSmoke) waits on this. No preloading hangs off it.
  useEffect(() => { (window as unknown as { __ascentReady?: boolean }).__ascentReady = true; }, []);
  // VERSUS: a player who left a RUNNING match (reload, crash, new tab) is taken straight back into it.
  // Behind the desktop launcher this waits for Enter Ascent (entered.ts): the match is resumed only once the player is in.
  useEffect(() => whenEntered(() => { if (versusEnabled()) void resumeVersusMatch(true); }), []);

  // A new player pressing START is offered the tutorial first. Local: a transient nudge, and both of its buttons retire it.
  const [tutorialPrompt, setTutorialPrompt] = useState(false);
  // THE RANKED CONFIRMATION (owner 2026-10-11, R-RANK-06): the Play card never opens hero select directly. It asks
  // first, because from "Yes" on, leaving the match (even from hero select) settles as an 8th.
  // It opens OVER the mode picker (owner 2026-10-12: "take place on the play menu screen ... have the background
  // blurred and darkened ... this window expands out with a little bit of a bounce"): `open` plays the entrance,
  // `closing` is the short reverse "No, go back." plays before the card unmounts.
  const [rankedConfirm, setRankedConfirm] = useState<'open' | 'closing' | null>(null);
  // Which ranked door the confirmation answers: the solo lobby (Play) or the Ranked Duos play area (owner 2026-10-26).
  const [confirmKind, setConfirmKind] = useState<'solo' | 'duos'>('solo');
  // START's own continuation: what "Yes" does instead of the default (a Duos party's leader starts its game).
  const confirmThen = useRef<(() => void) | null>(null);
  const rankedCloseTimer = useRef<number | null>(null);
  useEffect(() => () => { if (rankedCloseTimer.current != null) window.clearTimeout(rankedCloseTimer.current); }, []);
  // COVERED (perf 2026-10-09): a full-screen menu page (Career, Leaderboard, Hall, Recent Games, Collection) sits on
  // top of the title, which stays mounted under it so Back is instant. Once the page's 0.2 s fade-in is done the
  // title is skipped by the browser (`.titlescreen.covered`: no style, paint or animation work under an opaque page);
  // closing the page un-skips it at once.
  const pageOpen = useGame(anyPageOpen); // the Settings page included (R-ESC-SIDEBAR-01)
  const [covered, setCovered] = useState(false);
  useEffect(() => {
    if (!pageOpen) { setCovered(false); return undefined; }
    const t = window.setTimeout(() => setCovered(true), 300);
    return () => window.clearTimeout(t);
  }, [pageOpen]);

  // SOCIAL PREFETCH (perf 2026-10-09): while the title is up, warm the Social pages' reads on idle time so Social
  // opens on cached rows (socialPrefetch.ts; fresh answers are not re-read, so coming back here is cheap).
  useEffect(() => (showTitle && !pageOpen ? schedulePrefetchSocial() : undefined), [showTitle, pageOpen]);
  // The crash log's steps (R-TOUCH-PLAY-MEMORY-01): the title, and each title view (the mode home is `modes`).
  // Each view leaves a short trail (painted, +1 / +2.5 / +4 s: crumbTrail), so a crash between heartbeats still names
  // how far the screen got (R-TOUCH-GPU-MEMORY-01).
  useEffect(() => (showTitle ? crumbTrail(titleView === 'menu' ? 'title' : `title view ${titleView}`) : undefined), [showTitle, titleView]);

  // THE ANCIENTS PROMPT (owner ask 2026-11-16): once the release switch is on, the first arrival on the main menu
  // offers the short Ancients tutorial. Decided once per arrival, never over another dialog (AncientsPrompt.tsx).
  const [ancientsPrompt, setAncientsPrompt] = useState(false);
  const avatarPickerOpen = useGame((s) => s.avatarPickerOpen);
  const promptUserId = account.anonymous ? null : account.userId;
  useEffect(() => {
    if (ancientsPrompt) return;
    const learn = getCourseProgress(LEARN_ASCENT.id)?.status;
    if (shouldShowAncientsPrompt({
      live: ancientsLiveForPrompt(),
      userId: promptUserId,
      onMainMenu: showTitle && titleView === 'menu' && !pageOpen && !gameMenuOpen,
      newPlayer: !learn || learn === 'not_started',
      otherDialog: tutorialPrompt || !!rankedConfirm || rankedGateInFlight() !== null || avatarPickerOpen || practiceOpen,
      hasSavedRun: !!savedRun,
    })) setAncientsPrompt(true);
  }, [ancientsPrompt, promptUserId, showTitle, titleView, pageOpen, gameMenuOpen, tutorialPrompt, rankedConfirm, avatarPickerOpen, practiceOpen, savedRun]);

  // `startPractice` closes the title flag before the hero picker opens; the title stays mounted under it.
  if (!showTitle && !practiceOpen) return null;

  // A player who has never finished (or skipped) the guided course is "new" — hitting Play offers the tutorial
  // once before the real game, rather than dropping them in cold.
  const learnStatus = getCourseProgress(LEARN_ASCENT.id)?.status;
  const isNewPlayer = !learnStatus || learnStatus === 'not_started';
  const openRankedConfirm = (kind: 'solo' | 'duos' = 'solo', then: (() => void) | null = null): void => {
    if (rankedCloseTimer.current != null) { window.clearTimeout(rankedCloseTimer.current); rankedCloseTimer.current = null; }
    confirmThen.current = then;
    setConfirmKind(kind);
    setRankedConfirm('open');
    warmRankedGate(); // the gate "Yes" plays: its art, cues and FX layer are ready before the answer
    // OPPONENTS FIRST (R-RANKED-OPPONENTS-FIRST-01): the table is dealt in idle time while the card is read, so "Yes"
    // only commits it (the build stays off the gate's animation).
    if (kind === 'solo') prepareRankedDeal();
  };
  // "Yes, let's go." (owner 2026-10-12): the window leaves, the ranked gate slams shut over the mode picker, and
  // `startLobby` (the entry + hero select) runs BEHIND the shut doors, so they open on hero select. With no gate
  // (reduced motion, a test) `requestRankedGate` runs it at once.
  // It acts on the PRESS (pointer down), not the release (owner 2026-10-12: "is it possible to have it play any
  // sooner?"): a click only fires when the mouse button comes back up, which is where most of the wait was. The
  // button keeps `onClick` too for the keyboard; the `open` guard makes the second of the two a no-op.
  const confirmRanked = (): void => {
    if (rankedConfirm !== 'open') return;
    crumb('ranked yes pressed');
    // The in-game End Turn sound (owner 2026-10-13: "add the 'end turn' sound effect we use in game when clicking
    // the end turn and start combat crystal ... that can be the sound that emits when clicking the 'yes continue'
    // button"): `sfx.combatStart`, the cue `faceOmen` plays when the End Turn crystal is pressed. It replaces the
    // plain menu click here. (The cinematic hit that played here on 2026-10-12 moved to the crystal's shatter.)
    sfx.combatStart();
    closeRankedConfirm();
    const then = confirmThen.current;
    confirmThen.current = null;
    if (then) { then(); return; }
    // RANKED DUOS: "Yes" puts me in my party room (owner 2026-10-26); the gate plays when the party starts its game.
    if (confirmKind === 'duos') { void enterDuosParty(defaultPartyName(playerName)); return; }
    // OPPONENTS FIRST (R-RANKED-OPPONENTS-FIRST-01): the table is picked behind the shut doors, before the offer. The
    // crystal's press waits for it (instant when the pool is loaded); a wait the player cancels opens the doors quietly
    // back onto the menu.
    let dealt: Promise<boolean> = Promise.resolve(true);
    void requestRankedGate(() => {
      dealt = startLobby();
      void dealt.then((ok) => { if (!ok) cancelRankedGate(); });
    }, 'entry', { onPress: () => dealt, reveal: revealForPending });
  };
  // "No, go back." (or a press on the dimmed picker around the card): play the exit, then unmount.
  const closeRankedConfirm = (): void => {
    if (rankedConfirm !== 'open') return;
    setRankedConfirm('closing');
    rankedCloseTimer.current = window.setTimeout(() => { rankedCloseTimer.current = null; setRankedConfirm(null); }, RANKED_CONFIRM_EXIT_MS);
  };
  // Saying yes with an unfinished RATED game in the save slot also gives that game up once a hero is picked (the
  // new run replaces the one slot, R-RANK-05), so the confirmation names that cost too. Null otherwise.
  const savedGameWarning = abandonWarningOf(savedRun);

  const partyStart = (kind: 'solo' | 'duos', then?: () => void): void => {
    crumb('party home start pressed');
    if (rankedLockReason()) return; // R-RANKED-LATEST-01: START is already disabled; this is the second lock
    if (kind === 'solo' && isNewPlayer) { setTutorialPrompt(true); return; }
    openRankedConfirm(kind, then ?? null);
  };
  return (
    // `covered && pageOpen`, not `covered` alone (2026-10-16, owner: "when going from career -> play there's a weird
    // flash"): the effect that clears `covered` runs AFTER the frame in which the page closed, so for one frame the page
    // was gone and the title (and the mode picker inside it) was still skipped by `content-visibility: hidden`, a blank
    // frame. Deriving it in render un-skips the title in the same commit that removes the page.
    <div className={`titlescreen${covered && pageOpen ? ' covered' : ''}${shellOn ? ' ph-clear' : ''}${shellOn && pageOpen ? ' ph-paged' : ''}`}>
      {/* DESKTOP AUTO-UPDATE: the "Updated to vX" panel (renders nothing in the browser build). */}
      <UpdatedPanel />
      <PhPageGuard><PartyHome onRankedStart={partyStart} /></PhPageGuard>

      {/* TUTORIAL NUDGE — a new player who hits Play is offered the guided course first (owner 2026-08-17:
          the nudge lives here, not on an auto-popup). Either choice retires it: "Start Playing" records a
          skip so it never asks again. */}
      {ancientsPrompt && !tutorialPrompt && !rankedConfirm && (
        <AncientsPrompt userId={promptUserId}
          onTry={() => { setAncientsPrompt(false); startTutorial(LEARN_ANCIENTS); }}
          onLater={() => setAncientsPrompt(false)} />
      )}
      {tutorialPrompt && (
        <Suspense fallback={null}>
          <PhTutorialPrompt onClose={() => setTutorialPrompt(false)}
            onTutorial={() => { sfx.pulse(); setTutorialPrompt(false); startTutorial(LEARN_ASCENT); }}
            onSkip={() => { sfx.pulse(); skipCourse(LEARN_ASCENT.id, LEARN_ASCENT.version); setTutorialPrompt(false); openRankedConfirm(); }} />
        </Suspense>
      )}
      {/* THE RANKED CONFIRMATION (owner 2026-10-11, R-RANK-06) — the Play card's gate, in the owner's words. "Yes"
          commits the ranked entry and opens hero select (`startLobby`); "No" returns to the mode picker under it.
          It sits OVER the mode picker (owner 2026-10-12), which stays on screen behind a veil that darkens and
          blurs it while the card expands out with a small bounce. Motion is `transform` + `opacity` only: the
          veil's blur is static and only its opacity fades (styles.css, "THE RANKED CONFIRMATION"). */}
      {rankedConfirm && (
        <Suspense fallback={null}>
          <PhRankedPrompt closing={rankedConfirm === 'closing'}
            title={confirmKind === 'duos' ? DUOS_CONFIRM_TITLE : RANKED_CONFIRM_TITLE}
            text={confirmKind === 'duos' ? DUOS_CONFIRM_TEXT : RANKED_CONFIRM_TEXT}
            warning={confirmKind === 'solo' && savedGameWarning ? `Picking a hero also gives up your saved game. ${savedGameWarning}` : null}
            yes={RANKED_CONFIRM_YES} no={RANKED_CONFIRM_NO} onYes={confirmRanked} onNo={() => { sfx.pulse(); closeRankedConfirm(); }} />
        </Suspense>
      )}
    </div>
  );
}
