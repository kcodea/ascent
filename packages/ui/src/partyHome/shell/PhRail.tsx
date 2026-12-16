/**
 * THE COMMAND RAIL (owner 2026-12-04, Concept C: "the bottom left buttons feel weird when it opens on the right ... improve
 * that + our side panel in menus to be more AAA"; R-PH-RAIL-01). Desktop menus only; a phone keeps its own bar and drawers.
 *
 * A slim rail on the RIGHT edge under the top nav, on the home and every shell page: gold medallion buttons stacked top-down
 * with their words. MODE (only where the home's mode panel is on screen), FRIENDS (online count), CHAT (unread count), ALERTS
 * (friend requests + open invites), and SETTINGS pinned at the foot (it opens the existing Settings page). The panel a button
 * opens sits directly to the rail's left, so it always opens on the side of its button.
 *
 *  - On the HOME the drawer is docked: the home's side panel IS the drawer (PartyHome.tsx), open by default on the mode's
 *    options. FRIENDS / CHAT / ALERTS swap what it shows; pressing the lit button again or Escape goes back to the mode.
 *    The panel never closes there, so the stage never reflows.
 *  - On a PAGE the drawer overlays it, over a light dim. The lit button again, Escape, a press outside, or a page switch
 *    closes it. One drawer at a time: switching buttons swaps the content in the same drawer, no close / open bounce.
 *
 * MOTION: one-shot transform + opacity only (rail.css): the drawer slides out from the rail (240 ms, ease-out) and back in
 * on close (180 ms); a swap fades the new content in place (200 ms). Nothing loops, nothing reads layout.
 */
import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { Icon } from '../../Icon';
import { MenuMedal } from '../../menuIcons';
import { sfx } from '../../sfx';
import { useGame } from '../../store';
import { useFriendMenu } from '../../friends/FriendMenu';
import { AlertsDrawer, ChatDrawer, FriendsDrawer, useRailCounts } from './PhSocial';
import { closeRail, pressRail, railShown, usePhShell, type RailId } from './shellStore';
import { usePhLayer } from './usePhLayer';
import './rail.css';

/** How long the overlay drawer's exit slide runs before it unmounts (rail.css `.phr-out`). */
export const RAIL_CLOSE_MS = 180;

/** A drawer's content by rail id (the mode's options are the home's own, PartyHome.tsx). */
export function RailBody({ id, onClose, closeLabel, head }: { id: Exclude<RailId, 'mode'>; onClose?: () => void; closeLabel?: string; head?: boolean }): JSX.Element {
  if (id === 'chat') return <ChatDrawer onClose={onClose} closeLabel={closeLabel} head={head} />;
  if (id === 'alerts') return <AlertsDrawer onClose={onClose} closeLabel={closeLabel} head={head} />;
  return <FriendsDrawer onClose={onClose} closeLabel={closeLabel} head={head} />;
}

const count = (n: number): string => (n > 99 ? '99+' : String(n));

export function PhRail(): JSX.Element {
  const rail = usePhShell((s) => s.rail);
  const homeDock = usePhShell((s) => s.homeDock);
  const shown = usePhShell(railShown);
  const settingsOpen = useGame((s) => s.settingsOpen);
  const counts = useRailCounts();
  const overlay = !homeDock && rail !== null && rail !== 'mode';
  // `html[data-ph-rail]` while the rail is up: the pages and the home make room for it (rail.css).
  useLayoutEffect(() => { document.documentElement.setAttribute('data-ph-rail', ''); return () => document.documentElement.removeAttribute('data-ph-rail'); }, []);

  // Escape: the overlay closes; docked on the home, a swapped drawer goes back to the mode. The friend menu goes first.
  useEffect(() => {
    if (rail === null) return undefined;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape' || useFriendMenu.getState().friend) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      closeRail();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [rail]);
  usePhLayer(rail !== null, closeRail);

  // The overlay stays drawn for its exit slide, then unmounts. The id it last showed is kept, so the slide-out shows it.
  const [up, setUp] = useState<Exclude<RailId, 'mode'> | null>(overlay ? (rail as Exclude<RailId, 'mode'>) : null);
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    if (overlay) { setUp(rail as Exclude<RailId, 'mode'>); setClosing(false); return undefined; }
    if (!up) return undefined;
    setClosing(true);
    const t = window.setTimeout(() => { setUp(null); setClosing(false); }, RAIL_CLOSE_MS);
    return () => window.clearTimeout(t);
  }, [overlay, rail]);

  const btn = (id: RailId | 'settings', label: string, icon: ReactNode, badge?: ReactNode, aria?: string): JSX.Element => {
    const on = id === 'settings' ? settingsOpen : shown === id;
    return (
      <button key={id} type="button" className={`phr-btn b-${id}${on ? ' on' : ''}`} aria-pressed={on} aria-label={aria ?? label}
        onClick={() => {
          sfx.pulse();
          if (id === 'settings') {
            closeRail();
            const st = useGame.getState();
            if (st.settingsOpen) { st.closeSettings(); return; }
            if (st.showBook) st.closeBook();
            st.openSettings();
            return;
          }
          pressRail(id);
        }}>
        <span className="phr-medal">{icon}{badge}</span>
        <span className="phr-lbl">{label}</span>
      </button>
    );
  };
  const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
  return (
    <>
      {up && (
        <>
          <div className={`phr-dim${closing ? ' phr-out' : ''}`} aria-hidden="true" onPointerDown={() => closeRail()} />
          <aside className={`phr-drawer${closing ? ' phr-out' : ''}`} aria-label="Side panel">
            <div key={up} className="phr-swap"><RailBody id={up} onClose={closeRail} /></div>
          </aside>
        </>
      )}
      <nav className="phr-rail" aria-label="Side panels">
        {homeDock?.mode && btn('mode', 'Mode', <MenuMedal name="play" className="menumedal phr-icon" />, undefined, 'Mode options')}
        {btn('friends', 'Friends', <MenuMedal name="friends" className={`menumedal phr-icon${counts.online > 0 ? ' f-online' : ''}`} />,
          counts.online > 0 ? <b className="phr-badge b-online" aria-hidden="true">{count(counts.online)}</b> : undefined,
          counts.online > 0 ? `Friends, ${counts.online} online` : 'Friends')}
        {btn('chat', 'Chat', <span className="phr-glyph"><Icon name="chat" /></span>,
          counts.unread > 0 ? <b className="phr-badge b-unread" aria-hidden="true">{count(counts.unread)}</b> : undefined,
          counts.unread > 0 ? `Chat, ${plural(counts.unread, 'unread message', 'unread messages')}` : 'Chat')}
        {btn('alerts', 'Alerts', <span className="phr-glyph"><Icon name="bell" /></span>,
          counts.alerts > 0 ? <b className="phr-badge b-alert" aria-hidden="true">{count(counts.alerts)}</b> : undefined,
          counts.alerts > 0 ? `Alerts, ${plural(counts.alerts, 'waiting', 'waiting')}` : 'Alerts')}
        <span className="phr-spacer" aria-hidden="true" />
        {btn('settings', 'Settings', <span className="phr-glyph"><MenuMedal name="settings" className="menumedal phr-icon in-coin" /></span>)}
      </nav>
    </>
  );
}
