/**
 * THE PHONE's MENU (R-PHONE-SIDENAV-01, owner 2026-12-15, picked from three mock-ups: "Build A"). A phone held sideways is wide but
 * very short, so the menu runs down the left edge and every page keeps the whole height: Play, Shop, Collection, Live and More.
 * More opens a sheet with everything else. Desktop and short desktop windows keep the top bar (PhTopNav.tsx), which owns all the
 * navigation logic; this file only draws it.
 *
 * The edge is `html[data-ph-side]` (Title.tsx, phones only): shell/sideNav.css moves every page over by `--ph-side-w`.
 * Static paint; the sheet's entrance is one-shot transform / opacity.
 */
import { useEffect, type ReactNode } from 'react';
import { usePhLayer } from './usePhLayer';
import './sideNav.css';
import './phoneMenus.css';

export interface SideItem { id: string; label: string; icon: ReactNode; on?: boolean; dot?: boolean; live?: number; aria?: string; run: () => void }

function Mark({ it }: { it: SideItem }): JSX.Element | null {
  if (it.live) return <b className="phsn-live" aria-hidden="true">{it.live > 99 ? '99+' : it.live}</b>;
  return it.dot ? <i className="phsn-dot" aria-hidden="true" /> : null;
}

export function PhSideNav({ items, more, moreOpen, onMore, onCloseMore, wallet, tools }: {
  items: readonly SideItem[]; more: readonly SideItem[]; moreOpen: boolean; onMore: () => void; onCloseMore: () => void;
  /** The top-right pills (Aether, level, Friends), on the screens that show them. */
  wallet: ReactNode;
  /** DEV builds: the developer buttons, at the foot of More. */
  tools?: ReactNode;
}): JSX.Element {
  usePhLayer(moreOpen, onCloseMore);
  // The sheet never outlives the bar that opened it.
  useEffect(() => () => onCloseMore(), []);
  const moreOn = more.some((m) => m.on);
  const live = more.find((m) => m.live)?.live;
  return (
    <>
      <nav className="phsn" aria-label="Pages">
        {items.map((it) => (
          <button key={it.id} type="button" className={`phsn-tab${it.on && !moreOpen ? ' on' : ''}`} aria-current={it.on ? 'page' : undefined} aria-label={it.aria ?? it.label} onClick={it.run}>
            <span className="phsn-ic">{it.icon}<Mark it={it} /></span>
            <span className="phsn-lbl">{it.label}</span>
          </button>
        ))}
        <button type="button" className={`phsn-tab${moreOn || moreOpen ? ' on' : ''}`} aria-expanded={moreOpen} aria-haspopup="menu"
          aria-label={live ? `More pages, ${live} playing now` : 'More pages'} onClick={onMore}>
          <span className="phsn-ic"><i className="phsn-bars" aria-hidden="true" />{live ? <b className="phsn-live" aria-hidden="true">{live > 99 ? '99+' : live}</b> : null}</span>
          <span className="phsn-lbl">More</span>
        </button>
      </nav>
      {wallet && <div className="phsn-wallet">{wallet}</div>}
      {moreOpen && (
        <div className="phsn-more">
          <button type="button" className="phsn-catch" aria-label="Close" onClick={onCloseMore} />
          <div className="phsn-sheet" role="menu" aria-label="More pages">
            <div className="phsn-grid">
              {more.map((it) => (
                <button key={it.id} type="button" role="menuitem" className={`phsn-tile${it.on ? ' on' : ''}`} aria-label={it.aria ?? it.label} onClick={it.run}>
                  <span className="phsn-ic">{it.icon}<Mark it={it} /></span>
                  <span className="phsn-lbl">{it.label}</span>
                </button>
              ))}
            </div>
            {tools}
          </div>
        </div>
      )}
    </>
  );
}
