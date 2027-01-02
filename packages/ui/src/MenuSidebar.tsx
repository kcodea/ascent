/**
 * THE MENU CHROME every menu page wears (Career, Leaderboard, Recent Games, Live Games, Collection, Patch Notes, Settings).
 * `MenuSidebar` draws the shell's top nav over a page on the menus (partyHome/shell/PhPageChrome.tsx), nothing over a
 * page opened inside a game (its Back returns to the in-game menu), and the bare in-game rail for `GameMenu.tsx`.
 *
 * Every hop goes through the store's `goTo`, which closes ALL page flags before opening the destination: the pages are
 * z-470 siblings that stack in DOM order, so merely opening a flag would leave the current page painted on top.
 *
 * THE HOP FADE: every host wears a page-level `fadein`. A hop unmounts the source host and mounts the destination in
 * one store write, so that fade would show the title through it. `SidebarHost` is the shell every host renders through:
 * when it mounts within `HOP_WINDOW_MS` of the store's `navHopAt` stamp it wears `.hop`, which turns the page fade off.
 */
import { lazy, Suspense, useEffect, useState, type HTMLAttributes, type ReactNode } from 'react';
import { Icon } from './Icon';
import { phoneLayoutOn } from './stage';
import { isPhone } from './deviceClass';
import { MenuMedal } from './menuIcons';
import { cratesVisible, useProgression } from './progression/progressionStore';
import { sfx } from './sfx';
import { navClockNow, useGame, type MenuDest } from './store';
import { getTitleText } from './titleTextConfig';
import { TITLE_LOGO_SRC } from './AscentLogo';
import { NewPill, useHasNewRewards } from './progression/NewRewardsPopup';
import { useLiveCount, useWindowFocused } from './live/liveCount';
import { HALL_VISIBLE } from './hallFlag';
import { InGameNote, LeaveButton, ResumeButton, SidebarShopClock } from './gameMenuParts';
import './friends/friends.css';
import { PhPageGuard, PhPageWait } from './partyHome/shell/PhPageGuard';
/** The shell's top nav. */
const PhPageChrome = lazy(() => import('./partyHome/shell/PhPageChrome'));

/** How long after a `goTo` a mounting host counts as "opened by the sidebar". A hop mounts its destination in
 *  the same event turn (a few ms); a title-plaque open or a row click carries no fresh stamp. */
const HOP_WINDOW_MS = 400;

/** True when the calling component mounted as the destination of a sidebar hop. Frozen at mount: a class that
 *  came and went later would restart the fade it exists to skip. */
export function useMountedFromHop(): boolean {
  const [hop] = useState(() => navClockNow() - useGame.getState().navHopAt < HOP_WINDOW_MS);
  return hop;
}

/** The shell a sidebar host renders as: the given classes plus `.hop` when the sidebar opened it. The ladder
 *  pages pass `lbpage …`. */
let sidebarPages = 0;
export function SidebarHost({ className, children, ...rest }: HTMLAttributes<HTMLDivElement> & { className: string; children: ReactNode }) {
  const hop = useMountedFromHop();
  // THE PHONE LAYOUT (R-PHONE-LAYOUT-01): while a sidebar page is up, `<html data-phone-sbpage>` lets the corner
  // help / Compendium squares sit in the top-right corner instead of over the page's content (touchUi.css, every phone
  // since 2026-10-24). Never written off a phone.
  useEffect(() => {
    if (!phoneLayoutOn() && !isPhone()) return undefined;
    sidebarPages++;
    document.documentElement.setAttribute('data-phone-sbpage', '');
    return () => { if (--sidebarPages <= 0) { sidebarPages = 0; document.documentElement.removeAttribute('data-phone-sbpage'); } };
  }, []);
  const back = (): void => useGame.getState().goTo('menu');
  return (
    <div className={`${className}${hop ? ' hop' : ''}`} {...rest}>
      <PhPageGuard onBack={back} nav={<Suspense fallback={null}><PhPageChrome current={null} /></Suspense>}>{children}<PhPageWait /></PhPageGuard>
    </div>
  );
}

/** The screen the sidebar is rendered on — its plaque is the blue one. */
export type SidebarCurrent = Exclude<MenuDest, 'menu' | 'friends'>;

interface Item { dest: SidebarCurrent; label: string; icon: ReactNode }

/** See the top of this file. `current` is the page it is drawn on, null on the bare in-game rail. */
export function MenuSidebar({ current }: { current: SidebarCurrent | null }) {
  const inGame = useGame((s) => s.gameMenuOpen);
  if (!inGame) return <Suspense fallback={<div className="ph-navwait" aria-hidden="true" />}><PhPageChrome current={current} /></Suspense>;
  // A page opened in a game has no nav and no rail: its Back returns to the in-game menu.
  return current ? null : <InGameRail />;
}

/**
 * THE IN-GAME MENU (owner 2026-10-29, R-ESC-SIDEBAR-01): Escape slides this rail in over the dimmed game (`GameMenu.tsx`).
 * Top to bottom: the ASCENT mark, the gold RESUME, the red LEAVE button (Save & Quit / Concede / ..., `gameMenuParts.tsx`),
 * the Shop clock, the Progress and Community pages, and Settings pinned to the foot.
 */
function InGameRail(): JSX.Element {
  const goTo = useGame((s) => s.goTo);
  const txt = getTitleText();
  // The Collection plaque shows once crates are live (always in DEV, so the screen and its tuner are reachable).
  const collectionOn = useProgression(cratesVisible) || import.meta.env.DEV;
  const newRewards = useHasNewRewards();
  const liveCount = useLiveCount();
  const focused = useWindowFocused();

  const progress: Item[] = [
    { dest: 'career', label: txt.career, icon: <MenuMedal name="career" /> },
    ...(collectionOn ? [{ dest: 'collection' as const, label: 'Collection', icon: <MenuMedal name="collection" /> }] : []),
  ];
  const community: Item[] = [
    { dest: 'rankings', label: txt.leaderboard, icon: <MenuMedal name="leaderboard" /> },
    // The Hall of Champions is hidden for now (owner 2026-10-16, hallFlag.ts): one switch brings the plaque back.
    ...(HALL_VISIBLE ? [{ dest: 'hall' as const, label: txt.champions, icon: <Icon name="crown" /> }] : []),
    { dest: 'recent', label: 'Recent Games', icon: <MenuMedal name="recent" /> },
    { dest: 'live', label: 'Live Games', icon: <MenuMedal name="live" /> },
    // No Friends plaque any more (owner 2026-10-29, R-FRIENDS-DOCK-02): the global Friends dock, bottom left, is it.
    // PATCH NOTES is a page like the others (owner 2026-10-29, R-PATCHNOTES-PAGE-01), on the menus and in a game.
    { dest: 'patchnotes', label: 'Patch Notes', icon: <MenuMedal name="patchnotes" /> },
  ];

  const plaque = (it: Item): JSX.Element => {
    const fresh = it.dest === 'collection' && newRewards;
    // LIVE (owner 2026-10-16): the Live Games plaque breathes while ranked games are being played, with the count.
    const live = it.dest === 'live' && liveCount > 0;
    return (
      <button
        key={it.dest}
        className={`sbbtn${fresh ? ' hasnew' : ''}${live ? ` sb-live${focused ? '' : ' paused'}` : ''}`}
        onClick={() => { sfx.pulse(); goTo(it.dest); }}
      >
        <span className="mbicon">{it.icon}</span>
        <span className="mblabel">{it.label}</span>
        {fresh && <NewPill />}
        {live && <span className="sb-livechip" aria-label={`${liveCount} live ${liveCount === 1 ? 'game' : 'games'}`}>{liveCount} live</span>}
      </button>
    );
  };

  return (
    <aside className="msb msb-ingame" aria-label="Game menu">
      {/* The brand mark closes the menu's open page, back to the bare rail. The tip rides the button; no native title. */}
      <button className="msb-home" onClick={() => { sfx.pulse(); goTo('menu'); }} aria-label="Close this page" data-tip="Close this page">
        <img className="msb-mark" src={TITLE_LOGO_SRC} alt="" draggable={false} decoding="sync" />
        <span className="msb-word">{txt.wordmark}</span>
      </button>
      <nav className="msb-nav" aria-label="Main menu">
        <ResumeButton />
        {/* LEAVE sits right under Resume, in red (owner 2026-10-29, R-ESC-SIDEBAR-01), then the Shop clock. */}
        <LeaveButton />
        <SidebarShopClock />
        <div className="msb-group" role="group" aria-label="Progress">
          <div className="msb-gh" aria-hidden="true">Progress</div>
          {progress.map((it) => plaque(it))}
        </div>
        <div className="msb-group" role="group" aria-label="Community">
          <div className="msb-gh" aria-hidden="true">Community</div>
          {community.map((it) => plaque(it))}
        </div>
      </nav>
      <InGameNote />
      <button className="sbbtn msb-settings" onClick={() => { sfx.pulse(); goTo('settings'); }}>
        <span className="mbicon"><MenuMedal name="settings" /></span>
        <span className="mblabel">{txt.settings}</span>
      </button>
    </aside>
  );
}
