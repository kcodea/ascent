/**
 * THE PHONE'S IN-GAME MENU (owner 2026-12-16: "change this to a hamburger menu that when you click has all the various options
 * in it like friends settings guides etc. take what you did from the main menu 'more' menu as inspiration. Put it in the
 * bottom right"). One button in the bottom right corner opens a sheet with Friends, Guides, the Compendium and Options
 * (the in-game sheet, whose own tile is Settings, so this one is not called that: owner 2026-12-16).
 *
 * The four corner buttons it stands for stay mounted and own what they do; on a phone they are hidden (phoneGameMenu.css,
 * while `data-phone-menu` is up) and a tile presses its button. Desktop and tablets never mount this.
 * Static paint; the sheet's entrance is one-shot transform / opacity.
 */
import { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import compendiumArt from './compendium-book.png';
import { totalUnread, useDm } from './friends/dm/dmStore';
import { useFriends } from './friends/friendsStore';
import { MenuMedal } from './menuIcons';
import { sfx } from './sfx';
import { stageHost } from './stage';
import './phoneGameMenu.css';

const press = (sel: string): void => document.querySelector<HTMLElement>(sel)?.click();

/** Three gold sliders: this menu's own sign, so it is not the Settings medallion the next sheet wears. */
function OptionsIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <defs><linearGradient id="pgm-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffe9a3" /><stop offset="0.5" stopColor="#eab53f" /><stop offset="1" stopColor="#a86a17" /></linearGradient></defs>
      {[[11, 32], [24, 16], [37, 28]].map(([y, x]) => (
        <g key={y} stroke="#5d380c" strokeWidth="1.2">
          <rect x="4" y={y! - 2.6} width="40" height="5.2" rx="2.6" fill="url(#pgm-gold)" />
          <circle cx={x} cy={y} r="6.2" fill="url(#pgm-gold)" /><circle cx={x} cy={y} r="2.4" fill="#7a4c12" stroke="none" />
        </g>
      ))}
    </svg>
  );
}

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
            {tile('Options', <OptionsIcon />, onSettings)}
          </div>
        </div>
      )}
    </>,
    stageHost(),
  );
}
