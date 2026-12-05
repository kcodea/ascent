import type { ReactNode } from 'react';

const ICONS: Record<string, ReactNode> = {
  // Still used by BLEED (a genuine poison-flavoured mechanic). EXECUTE moved off it to `execute` below.
  poison: <path fill="currentColor" d="M12 2s6 7 6 11a6 6 0 11-12 0c0-4 6-11 6-11z" />,
  // EXECUTE — a tapered crescent cut, echoing the Pixi strike's blade (fine tail, swelling to a heavy edge).
  // Deliberately not a sword: `sword`/`slaughter` are taken by Rally/Slaughter, and a duplicate silhouette
  // costs the at-a-glance read that keyword medallions exist for.
  execute: (
    <>
      <path fill="currentColor" d="M3.4 2.6c8 2.4 14.6 8.9 17.4 19-1.3-1.1-2.8-2-4.5-2.7C13.6 11.8 9.2 6.4 3.4 2.6z" />
      <path fill="currentColor" opacity="0.55" d="M2.6 8.4c5 2.4 9 6.4 11.4 12-1.6-.5-3.2-.8-4.8-.9-1.6-4.2-3.8-7.9-6.6-11.1z" />
    </>
  ),
  taunt: <path fill="currentColor" d="M12 2l8 3v6c0 5-3.5 8.5-8 11-4.5-2.5-8-6-8-11V5l8-3z" />,
  shield: <path fill="none" stroke="currentColor" strokeWidth="2.5" d="M12 3l7 2.5v6c0 4.5-3 7.5-7 9.5-4-2-7-5-7-9.5v-6L12 3z" />,
  cleave: <path fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" d="M4 6l16 12M20 6L4 18" />,
  sc: <path fill="currentColor" d="M13 2L4 14h6l-1 8 9-12h-6l1-8z" />,
  windfury: <path fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" d="M4 6l6 6-6 6M12 6l6 6-6 6" />,
  reborn: (
    <>
      <path fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" d="M18.4 8.5A7 7 0 1 0 19 12" />
      <path fill="currentColor" d="M19.9 4.1l1 5.3-5-1.6z" />
    </>
  ),
  magnetic: (
    <>
      <path fill="none" stroke="currentColor" strokeWidth="3" d="M6 4.5v6a6 6 0 0 0 12 0v-6" />
      <path fill="currentColor" d="M4.5 4h3.4v3.5H4.5zM16.1 4h3.4v3.5h-3.4z" />
    </>
  ),
  consume: <path fill="currentColor" d="M12 12l8.5-4.8A9.2 9.2 0 1 0 20.5 16.8z" />,
  // Fodder — a little imp head with two curved horns and hollow eyes (the token your minions devour).
  fodder: (
    <>
      <path fill="currentColor" d="M6.6 3.2c1 1.3 1.6 2.8 1.9 4.6l-3.1-1.7C5.2 5 5.6 4 6.6 3.2z" />
      <path fill="currentColor" d="M17.4 3.2c-1 1.3-1.6 2.8-1.9 4.6l3.1-1.7C18.8 5 18.4 4 17.4 3.2z" />
      <path fillRule="evenodd" fill="currentColor" d="M12 6.4c-3.4 0-6 2.5-6 5.7 0 2 1.1 3.8 2.8 4.9l.4 2.9 1.8-1.5c.3.1.7.1 1 .1s.7 0 1-.1l1.8 1.5.4-2.9c1.7-1.1 2.8-2.9 2.8-4.9 0-3.2-2.6-5.7-6-5.7zm-2.5 4.7c.8 0 1.4.7 1.4 1.5s-.6 1.5-1.4 1.5-1.4-.7-1.4-1.5.6-1.5 1.4-1.5zm5 0c.8 0 1.4.7 1.4 1.5s-.6 1.5-1.4 1.5-1.4-.7-1.4-1.5.6-1.5 1.4-1.5z" />
    </>
  ),
  // Slaughter — a diagonal broadsword (blade to the upper-right, round pommel lower-left). Fires on each kill.
  // Drawn upright then rotated 45° so the crossguard stays perpendicular to the blade.
  slaughter: (
    <g transform="rotate(45 12 12)">
      <path fill="currentColor" d="M12 0.4l3.3 4.9V13.4H8.7V5.3z" />
      <rect x="6.2" y="12.9" width="11.6" height="2.5" rx="1.2" fill="currentColor" />
      <rect x="10.6" y="15.2" width="2.8" height="4.2" rx="0.4" fill="currentColor" />
      <circle cx="12" cy="20.1" r="2" fill="currentColor" />
    </g>
  ),
  // Immune — a shield with a bold cross (can't take damage).
  immune: (
    <>
      <path fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinejoin="round" d="M12 3l7 2.5v6c0 4.5-3 7.5-7 9.5-4-2-7-5-7-9.5v-6L12 3z" />
      <path fill="currentColor" d="M10.9 7.2h2.2v2.9H16v2.2h-2.9v3h-2.2v-3H8v-2.2h2.9z" />
    </>
  ),
  // Choose One — an arrow that forks into two directions (pick one of two effects).
  choose1: (
    <path fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"
      d="M12 21v-6.2M12 14.8l-4.8-4.8M12 14.8l4.8-4.8M7.2 10l3.4.3M7.2 10l.3 3.4M16.8 10l-3.4.3M16.8 10l-.3 3.4" />
  ),
  // Echo — skull & crossbones (Deathrattle: fires when this minion dies).
  echo: (
    <>
      <path fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" d="M6.2 22.3L17.8 14.5M6.2 14.5l11.6 7.8" />
      <path fillRule="evenodd" fill="currentColor" d="M12 2.8c-3.2 0-5.7 2.4-5.7 5.4 0 1.9.9 3.5 2.4 4.5v1.5c0 .6.5 1.1 1.1 1.1h4.4c.6 0 1.1-.5 1.1-1.1v-1.5c1.5-1 2.4-2.6 2.4-4.5 0-3-2.5-5.4-5.7-5.4zm-2.5 4.7c.8 0 1.4.7 1.4 1.5s-.6 1.5-1.4 1.5-1.4-.7-1.4-1.5.6-1.5 1.4-1.5zm5 0c.8 0 1.4.7 1.4 1.5s-.6 1.5-1.4 1.5-1.4-.7-1.4-1.5.6-1.5 1.4-1.5z" />
    </>
  ),
  // Start of Combat — a clenched fist (fires the moment battle begins).
  fist: (
    <>
      <rect x="6.4" y="10.6" width="11.2" height="8.6" rx="2.5" fill="currentColor" />
      <rect x="7.1" y="8" width="2.3" height="4.4" rx="1.15" fill="currentColor" />
      <rect x="9.7" y="7.3" width="2.3" height="5.1" rx="1.15" fill="currentColor" />
      <rect x="12.3" y="7.5" width="2.3" height="4.9" rx="1.15" fill="currentColor" />
      <rect x="14.9" y="8.1" width="2.2" height="4.3" rx="1.1" fill="currentColor" />
      <path fill="currentColor" d="M6.5 12.4c-1.4-.2-2.4.3-2.4 1.5s1 1.7 2.4 1.6z" />
    </>
  ),
  // Rise — a tombstone (left) with a hand reaching up out of the ground (returns once on death).
  // Rise — a zombie hand clawing up out of a mound of dirt (returns once on death).
  rise: (
    <>
      {/* fingers, spread + reaching */}
      <path fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" d="M8.7 12.3L7.4 6.6M11 12L10.6 4.9M13.2 12.2L14.4 6.4M13.8 12.7L16.6 9.6" />
      {/* palm + forearm */}
      <path fill="currentColor" d="M8.5 12.2c-.3 3.1.2 5.6 1.4 7.1h4.2c1.2-1.5 1.7-4 1.4-7.1-.3-2-1.8-3.1-3.5-3.1s-3.2 1.1-3.5 3.1z" />
      {/* dirt mound */}
      <path fill="currentColor" d="M3.6 21.4c-.1-1.6 1.3-2.5 2.6-2 .5-1.5 2.4-1.8 3.5-.8.6-1.3 2.9-1.3 3.6-.1 1-1 3-.8 3.6.8 1.3-.4 2.7.5 2.7 2 0 .3-.2.5-.5.5H4.1c-.3 0-.5-.2-.5-.4z" />
    </>
  ),
  // Rebirth — a distinct keyword from Rise (owner 2026-09-16); reuses the Rise artwork as a defensive SVG
  // fallback (PNGs cover the real medallion; this is only for anywhere an Icon renders before art loads).
  rebirth: (
    <>
      {/* fingers, spread + reaching */}
      <path fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" d="M8.7 12.3L7.4 6.6M11 12L10.6 4.9M13.2 12.2L14.4 6.4M13.8 12.7L16.6 9.6" />
      {/* palm + forearm */}
      <path fill="currentColor" d="M8.5 12.2c-.3 3.1.2 5.6 1.4 7.1h4.2c1.2-1.5 1.7-4 1.4-7.1-.3-2-1.8-3.1-3.5-3.1s-3.2 1.1-3.5 3.1z" />
      {/* dirt mound */}
      <path fill="currentColor" d="M3.6 21.4c-.1-1.6 1.3-2.5 2.6-2 .5-1.5 2.4-1.8 3.5-.8.6-1.3 2.9-1.3 3.6-.1 1-1 3-.8 3.6.8 1.3-.4 2.7.5 2.7 2 0 .3-.2.5-.5.5H4.1c-.3 0-.5-.2-.5-.4z" />
    </>
  ),
  // Spend — a simple coin with a raised mark, reads as "Gold spent" at badge size. Defensive fallback only.
  spend: (
    <>
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" strokeWidth="2.4" />
      <path fill="currentColor" d="M11 7h2v2h2v2h-2v2h2v2h-2v1h-2v-1H9v-2h2v-2H9V9h2z" />
    </>
  ),
  battlecry: (
    <>
      <path fill="currentColor" d="M4 9.5v5h3l6 3.5v-12L7 9.5H4z" />
      <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M16.5 8.5l2.5-1.5M17.5 12H21M16.5 15.5l2.5 1.5" />
    </>
  ),
  ember: <path fill="currentColor" d="M12 2s5 6 5 11a5 5 0 11-10 0c0-2 1-4 2-5 0 2 1 3 2 3 1-3-1-6 1-9z" />,
  // Gold coin (the currency was renamed Mana → Gold; the icon key stays `mana`). A gold disc with a
  // stamped rim + sparkle and a top-left shine — reads as a coin at badge size.
  mana: (
    <>
      <circle cx="12" cy="12" r="9" fill="currentColor" />
      <circle cx="12" cy="12" r="6.3" fill="none" stroke="rgba(0,0,0,0.22)" strokeWidth="1.3" />
      <path fill="rgba(0,0,0,0.22)" d="M12 7.5C12.3 10.3 13.7 11.7 16.5 12 13.7 12.3 12.3 13.7 12 16.5 11.7 13.7 10.3 12.3 7.5 12 10.3 11.7 11.7 10.3 12 7.5Z" />
      <path fill="rgba(255,255,255,0.45)" d="M7.7 8.2A6.6 6.6 0 0 1 11 5.7c-2.1.3-3.9 1.6-4.6 3.4-.2.5.3 1 .8.7.2-.1.4-.3.5-.6z" />
    </>
  ),
  heart: <path fill="currentColor" d="M12 21C5 16 3 11 3 8a4.5 4.5 0 019-1 4.5 4.5 0 019 1c0 3-2 8-9 13z" />,
  // The HEALTH PILL heart (health pill redesign 2026-10-02): the same silhouette as `heart`, plus a darker right
  // facet and a glossy highlight. The two extra layers carry classes so each pill look can show or hide them
  // (healthPills.css): the gem look wants both, the flatter looks drop one or both.
  heartPill: (
    <>
      <path fill="currentColor" d="M12 21C5 16 3 11 3 8a4.5 4.5 0 019-1 4.5 4.5 0 019 1c0 3-2 8-9 13z" />
      <path className="hpi-facet" fill="#000" opacity="0.22" d="M12 10.6L21 8c0 3-2 8-9 13z" />
      <ellipse className="hpi-gloss" fill="#fff" opacity="0.6" cx="7.3" cy="7.1" rx="2.3" ry="1.25" transform="rotate(-38 7.3 7.1)" />
    </>
  ),
  // TURN TIMER clock for the Gem plate HUD look: a gold rim with a top-left highlight, a dark face, four cream
  // ticks and cream hands at ten past ten. Each layer carries a class so healthPills.css can recolour it (the
  // low-time tint); the fills here are only the defaults.
  timerClock: (
    <>
      <circle className="tck-rim" cx="12" cy="12" r="11" fill="#e3b04f" />
      <circle className="tck-edge" cx="12" cy="12" r="10.6" fill="none" stroke="#6e4f1c" strokeWidth="0.8" />
      <path className="tck-hi" d="M3.3 9A9.8 9.8 0 0 1 9 2.7" fill="none" stroke="#fff1c4" strokeWidth="1.1" strokeLinecap="round" opacity="0.8" />
      <circle className="tck-face" cx="12" cy="12" r="8.4" fill="#1d1430" />
      <path className="tck-tick" d="M12 4.6v1.5M19.4 12h-1.5M12 19.4v-1.5M4.6 12h1.5" stroke="#f3e6c8" strokeWidth="1.3" strokeLinecap="round" />
      <path className="tck-hand" d="M12 12V7.3M12 12l3.6 2.3" fill="none" stroke="#fff1d6" strokeWidth="1.7" strokeLinecap="round" />
      <circle className="tck-pin" cx="12" cy="12" r="1.15" fill="#e3b04f" />
    </>
  ),
  // ARMOR on the health pills: a solid shield with a shaded right half, so it reads as a plate at small sizes.
  armor: (
    <>
      <path fill="currentColor" d="M12 2.5l8 3v5.8c0 5-3.4 8.6-8 10.9-4.6-2.3-8-5.9-8-10.9V5.5l8-3z" />
      <path fill="#000" opacity="0.2" d="M12 2.5l8 3v5.8c0 5-3.4 8.6-8 10.9z" />
    </>
  ),
  anvil: <path fill="currentColor" d="M5 7h9c0 2 1 3 3 3v3l3 1-1 3H7l-1-3 2-1V9H5V7zm1 11h10v2H6v-2z" />,
  // Engraved — a rune mark (angular strokes), replacing the anvil for the Engraved keyword.
  engrave: (
    <g fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v18M12 3l-4 4M12 3l4 4M12 12l-4 4M12 12l4 4" />
    </g>
  ),
  // Stealth — a hood/cowl silhouette (freed off the eye, which is now Watcher).
  stealth: (
    <path fill="currentColor" d="M12 3c-4 0-7 3.4-7 8v9h3v-4c0-2.4 1.8-4 4-4s4 1.6 4 4v4h3v-9c0-4.6-3-8-7-8zm0 4a3 3 0 013 3c0 1-3 2-3 2s-3-1-3-2a3 3 0 013-3z" />
  ),
  refresh: <path fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" d="M20 11a8 8 0 10-1 5M20 4v5h-5" />,
  freeze: <path fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" d="M12 2v20M4 7l16 10M20 7L4 17" />,
  up: <path fill="currentColor" d="M12 3l9 10h-6v8H9v-8H3z" />,
  // A down chevron (the Career match card's expand control; rotated 180deg when open).
  chevron: <path fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" d="M6 9.5l6 6 6-6" />,
  // A scoreboard: three ranked bars (Match details).
  board: <path fill="currentColor" d="M4 5h3v3H4V5zm5 0.5h11v2H9v-2zM4 10.5h3v3H4v-3zm5 0.5h8v2H9v-2zM4 16h3v3H4v-3zm5 0.5h5v2H9v-2z" />,
  house: <path fill="currentColor" d="M12 3.2L2.8 11H5.2V20.5H10V15H14V20.5H18.8V11H21.2Z" />,
  sword: <path fill="currentColor" d="M14 3h7v7l-3.5-1L9 17l1 3-3 1-1-3 8-8.5L14 6z" />,
  paw: (
    <>
      <ellipse cx="12" cy="16.2" rx="4.3" ry="3.4" fill="currentColor" />
      <circle cx="6.4" cy="11" r="2" fill="currentColor" />
      <circle cx="17.6" cy="11" r="2" fill="currentColor" />
      <circle cx="9.4" cy="7.4" r="1.9" fill="currentColor" />
      <circle cx="14.6" cy="7.4" r="1.9" fill="currentColor" />
    </>
  ),
  flame: <path fill="currentColor" d="M12 2s5 6 5 11a5 5 0 11-10 0c0-2 1-4 2-5 0 2 1 3 2 3 1-3-1-6 1-9z" />,
  gear: <path fill="currentColor" d="M12 9.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5zM10.8 2h2.4l.4 2.3 1.6.7 2-1.2 1.7 1.7-1.2 2 .7 1.6 2.3.4v2.4l-2.3.4-.7 1.6 1.2 2-1.7 1.7-2-1.2-1.6.7-.4 2.3h-2.4l-.4-2.3-1.6-.7-2 1.2-1.7-1.7 1.2-2-.7-1.6L2 13.2v-2.4l2.3-.4.7-1.6-1.2-2L5.5 5l2 1.2 1.6-.7z" />,
  skull: <path fill="currentColor" d="M12 3a7 7 0 017 7c0 2.2-1 4.1-2.6 5.3v2.2a1.5 1.5 0 01-1.5 1.5h-1v-2h-2v2H9.1a1.5 1.5 0 01-1.5-1.5v-2.2A7 7 0 015 10a7 7 0 017-7zm-3 7.5a1.6 1.6 0 100 3.2 1.6 1.6 0 000-3.2zm6 0a1.6 1.6 0 100 3.2 1.6 1.6 0 000-3.2z" />,
  // OVERFLOW — a brimming vessel: a cup outline with a wave cresting past its rim (a summon that finds no room).
  overflow: (
    <>
      <path fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" d="M5 9v7a4 4 0 004 4h6a4 4 0 004-4V9" />
      <path fill="currentColor" d="M3.5 9c1.4-1.6 2.8-2.4 4.25-2.4S10.6 7.4 12 9c1.4-1.6 2.8-2.4 4.25-2.4S19.1 7.4 20.5 9v3.2c-1.4-1.6-2.8-2.4-4.25-2.4S13.4 10.6 12 12.2c-1.4-1.6-2.8-2.4-4.25-2.4S4.9 10.6 3.5 12.2V9z" />
      <path fill="currentColor" d="M9.2 4.6l1.7-2.2 1.1 2.7-1.7.2z" opacity="0.7" />
    </>
  ),
  eye: <path fill="currentColor" d="M2 12c3-4.5 7-6.5 10-6.5S19 7.5 22 12c-3 4.5-7 6.5-10 6.5S5 16.5 2 12zm10 3a3 3 0 100-6 3 3 0 000 6z" />,
  star: <path fill="currentColor" d="M12 2l2.3 7.2H22l-6.1 4.5 2.3 7.3-6.2-4.5-6.2 4.5 2.3-7.3L2 9.2h7.7z" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2.4" />
      <path fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" d="M12 7v5l3.5 2" />
    </>
  ),
  crown: (
    <>
      <path fill="currentColor" d="M4 9l3.4 3.3L12 6l4.6 6.3L20 9l-1.4 8.4H5.4L4 9z" />
      <rect x="5.3" y="18.4" width="13.4" height="2.3" rx="0.7" fill="currentColor" />
    </>
  ),
  sound: (
    <>
      <path fill="currentColor" d="M3 9v6h4l5 4V5L7 9H3z" />
      <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M15.5 9a4 4 0 010 6M18 6.5a8 8 0 010 11" />
    </>
  ),
  mute: (
    <>
      <path fill="currentColor" d="M3 9v6h4l5 4V5L7 9H3z" />
      <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M16 9.5l5 5M21 9.5l-5 5" />
    </>
  ),
  // Objective — a bullseye/target (concentric rings + centre dot).
  target: (
    <>
      <circle cx="12" cy="12" r="8.4" fill="none" stroke="currentColor" strokeWidth="2.2" />
      <circle cx="12" cy="12" r="3.3" fill="currentColor" />
    </>
  ),
  // Reward — a wrapped gift box (lid + vertical ribbon + two bow loops).
  gift: (
    <>
      <rect x="4.6" y="10.6" width="14.8" height="9.4" rx="1.3" fill="currentColor" />
      <rect x="3.3" y="7.3" width="17.4" height="4" rx="1.2" fill="currentColor" />
      <rect x="10.8" y="7.3" width="2.4" height="12.7" fill="rgba(0,0,0,0.3)" />
      <circle cx="8.7" cy="5.5" r="2.2" fill="none" stroke="currentColor" strokeWidth="2" />
      <circle cx="15.3" cy="5.5" r="2.2" fill="none" stroke="currentColor" strokeWidth="2" />
    </>
  ),
  // Guides — an open book (two facing pages and a spine), the lobby rail's Guides tab (2026-10-09).
  book: (
    <>
      <path fill="currentColor" d="M11 6.2C9 4.8 6.2 4.2 2.8 4.4v13.8c3.3-.2 6 .4 8.2 1.8z" />
      <path fill="currentColor" d="M13 6.2c2-1.4 4.8-2 8.2-1.8v13.8c-3.3-.2-6 .4-8.2 1.8z" />
    </>
  ),
  // Locked — a padlock (shackle + body), for a Gauntlet stage whose predecessor is uncleared.
  // WARN: a triangle with a bang, for "Couldn't reach the server" and other error states (it borrowed the muted
  // speaker before, 2026-10-16 audit).
  warn: <path fill="currentColor" fillRule="evenodd" d="M12 2.5L1.5 21h21L12 2.5zM11 9.5h2v6h-2zm0 7.5h2v2h-2z" />,
  // FRIENDS (2026-10-26): two figures, the nearer one in front (the Friends plaque and page).
  friends: (
    <>
      <circle cx="15.5" cy="7.5" r="3" fill="currentColor" opacity="0.65" />
      <path fill="currentColor" opacity="0.65" d="M10.5 18.5c.4-3.6 2.4-5.5 5-5.5s4.6 1.9 5 5.5z" />
      <circle cx="9" cy="8.5" r="3.4" fill="currentColor" />
      <path fill="currentColor" d="M3 20.5c.4-4.2 2.8-6.4 6-6.4s5.6 2.2 6 6.4z" />
    </>
  ),
  lock: (
    <>
      <path fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" d="M7.5 10.5V8a4.5 4.5 0 019 0v2.5" />
      <rect x="4.8" y="10.4" width="14.4" height="10.4" rx="2" fill="currentColor" />
    </>
  ),
  // PIN (2026-10-29): a push pin, the chat window's "keep it open while I play" toggle (R-DM-CHAT-02).
  pin: <path fill="currentColor" d="M9 3h6l-1 2v5l3 3v2h-4.2v6L12 22l-.8-1v-6H7v-2l3-3V5z" />,
  // The Command Rail's glyphs (R-PH-RAIL-01): a chat bubble, a bell, copy, plus, a search glass, a door to join by.
  chat: <path fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" />,
  bell: <path fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" />,
  copy: (
    <>
      <rect x="9" y="9" width="12" height="12" rx="2" fill="none" stroke="currentColor" strokeWidth="2.2" />
      <path fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" d="M5 15V5a2 2 0 0 1 2-2h10" />
    </>
  ),
  plus: <path fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" d="M12 5v14M5 12h14" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" strokeWidth="2.4" />
      <path fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" d="M20 20l-3.5-3.5" />
    </>
  ),
};

export function Icon({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {ICONS[name] ?? null}
    </svg>
  );
}
