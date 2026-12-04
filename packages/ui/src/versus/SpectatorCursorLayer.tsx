/**
 * THE WATCHED HAND, OVER EVERYTHING (owner report 2026-11-02: "bug with spectating - mouse goes under equipment it looks
 * like"; R-SPECTATE-CURSOR-LAYER-01). ONE mount of `SpectatorCursor` for every spectate path, at the app root beside the
 * replay viewer's layers (Game.tsx), never inside `.app`.
 *
 * Why: `.app` is a stacking context in the shop (`z-index: 1`), and the hero cluster (`.statusbar`: the portrait, the
 * hero power, the Equipment slot) is its SIBLING at z40 (z100 on some screens). A Versus spectator's cursor used to be
 * mounted by `SpectatorBar`, which lives inside Recruit's `.app`, so its own z540 only counted inside `.app` and the whole
 * layer painted under the Equipment slot and the hero power. At the root its z540 is measured against the HUD itself:
 * above the hero cluster, the rail, the hand and the teammate portrait, under the replay transport and the drag ghost
 * (DOM order there) and under the full-screen pages. Pointer events never land on it, so it never blocks a control.
 *
 * HIDDEN UNDER AN OVERLAY (owner report 2026-12-04: "spectating lets the player's cursor/drag be over your settings";
 * R-SPECTATE-CURSOR-OVERLAY-01): z540 is above Settings, the in-game menu, the Compendium and the other full-screen
 * panels, so the watched hand (and a card it carries) painted over them. While any of them is open the hand is not drawn;
 * it comes back, already at the watched player's current spot, when the overlay closes.
 *
 * Who sees it (the same three paths as before, one place):
 *  - a Versus spectator on the watch screen (a member with no seat, not a Duos player viewing their teammate);
 *  - a Live Games watcher (`LiveWatchBar`'s screen);
 *  - a replay with a recorded spectator stream.
 */
import { SpectatorCursor } from './SpectatorCursor';
import { useSpectate } from './spectate';
import { mySeat, useVersus } from './versusStore';
import { useLiveWatch } from '../live/liveWatch';
import { anyPageOpen, isPreRun, useGame } from '../store';

/** Whether the watched hand is drawn (pure, tested). */
export function spectatorCursorOn(s: {
  replayStream: boolean; watching: boolean; teammate: boolean; versusScreen: boolean; versusSpectator: boolean; liveGame: boolean; preRun: boolean;
  /** A page, menu or panel covers the game (Settings, the in-game menu, the Compendium, ...). */
  overlay?: boolean;
}): boolean {
  if (s.overlay) return false;
  if (s.replayStream) return true;
  if (!s.watching || s.teammate) return false;
  // A Versus watch screen draws the hand while its shop / fight is up (where `SpectatorBar` used to mount it).
  if (s.versusScreen) return s.versusSpectator && !s.preRun;
  return s.liveGame;
}

/** Anything that covers the game screen: every page, the in-game menu, the Compendium, the account / bug / balance panels. */
export const overlayOpen = (s: ReturnType<typeof useGame.getState>): boolean =>
  anyPageOpen(s) || s.gameMenuOpen || s.showBook || s.accountPanelOpen || s.bugReportOpen || s.showBalance;

export function SpectatorCursorLayer(): JSX.Element | null {
  const replayStream = useGame((s) => s.replaySession?.hasStream === true);
  const versusScreen = useGame((s) => s.run.mode === 'versus');
  const preRun = useGame(isPreRun);
  const watching = useSpectate((s) => s.active);
  const teammate = useSpectate((s) => s.teammate === true);
  const versusSpectator = useVersus((s) => !!s.match && !mySeat(s.match));
  const liveGame = useLiveWatch((s) => !!s.game);
  const overlay = useGame(overlayOpen);
  return spectatorCursorOn({ replayStream, watching, teammate, versusScreen, versusSpectator, liveGame, preRun, overlay }) ? <SpectatorCursor /> : null;
}
