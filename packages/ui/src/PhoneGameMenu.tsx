/**
 * THE PHONE'S IN-GAME MENU (owner 2026-12-16: "change this to a hamburger menu that when you click has all the various options
 * in it like friends settings guides etc. take what you did from the main menu 'more' menu as inspiration. Put it in the
 * bottom right"). One button in the bottom right corner opens a sheet with Friends, Guides, the Compendium and Settings.
 *
 * The four corner buttons it stands for stay mounted and own what they do; on a phone they are hidden (phoneGameMenu.css,
 * while `data-phone-menu` is up) and a tile presses its button. Desktop and tablets never mount this.
 * Static paint; the sheet's entrance is one-shot transform / opacity.
 */
import { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import compendiumArt from './compendium-book.png';
import settingsArt from './settings-medallion.png';
import { totalUnread, useDm } from './friends/dm/dmStore';
import { useFriends } from './friends/friendsStore';
import { MenuMedal } from './menuIcons';
import { sfx } from './sfx';
import { stageHost } from './stage';
import './phoneGameMenu.css';

const press = (sel: string): void => document.querySelector<HTMLElement>(sel)?.click();

export function PhoneGameMenu({ onCompendium, onSettings }: { onCompendium: () => void; onSettings: () => void }): JSX.Element {
  const [open, setOpen] = useState(false);
  const waiting = useDm((s) => totalUnread(s.unread)) + useFriends((s) => s.inbox?.incoming ?? 0);
  useLayoutEffect(() => {
    document.documentElement.setAttribute('data-phone-menu', '');
    return () => document.documentElement.removeAttribute('data-phone-menu');
  }, []);
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') { e.stopImmediatePropagation(); setOpen(false); } };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open]);
  const go = (run: () => void) => (): void => { setOpen(false); run(); };
  const count = waiting > 0 ? <b className="pgm-count" aria-hidden="true">{waiting > 99 ? '99+' : waiting}</b> : null;
  // The Tutorial has no guides, and a fight puts them away: no tile then.
  const guides = open && document.querySelector('.guidesbtn') !== null && document.querySelector('.app.staged') === null;
  const tile = (label: string, icon: JSX.Element, run: () => void, mark: JSX.Element | null = null): JSX.Element => (
    <button type="button" role="menuitem" className="pgm-tile" onClick={go(run)}><span className="pgm-ic">{icon}{mark}</span><span>{label}</span></button>
  );
  return createPortal(
    <>
      <button type="button" className="pgm-btn" aria-haspopup="menu" aria-expanded={open} aria-label={waiting > 0 ? `Menu, ${waiting} waiting in Friends` : 'Menu'}
        onClick={() => { sfx.pulse(); setOpen(true); }}><i className="pgm-bars" aria-hidden="true" />{count}</button>
      {open && (
        <div className="pgm">
          <button type="button" className="pgm-catch" aria-label="Close" onClick={() => { sfx.pulse(); setOpen(false); }} />
          <div className="pgm-sheet" role="menu" aria-label="Menu">
            {tile('Friends', <MenuMedal name="friends" />, () => press('.fdock-btn'), count)}
            {guides && tile('Guides', <MenuMedal name="guides" />, () => press('.guidesbtn'))}
            {tile('Compendium', <img decoding="sync" src={compendiumArt} alt="" draggable={false} />, onCompendium)}
            {tile('Settings', <img decoding="sync" src={settingsArt} alt="" draggable={false} />, onSettings)}
          </div>
        </div>
      )}
    </>,
    stageHost(),
  );
}
