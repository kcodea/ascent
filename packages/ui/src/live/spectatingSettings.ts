/**
 * THE "SPECTATING" SETTINGS (R-SPECTATE-PREFS-01): one list of rows, drawn by both Settings panels (the shell's
 * PhSettings Social tab and the in-game SettingsPanel), so the two never drift. Saved on this device (spectatorPrefs.ts).
 */
import { sfx } from '../sfx';
import type { LiveEventKind } from './liveRoom';
import { setSpectatorPrefs, useSpectatorPrefs } from './spectatorPrefs';

export interface SpectatingRow { id: string; label: string; note: string; on: boolean; onToggle: () => void; disabled?: boolean }

const EVENT_ROWS: readonly { kind: LiveEventKind; label: string; note: string }[] = [
  { kind: 'final2', label: 'Final Two pop-ups', note: 'A game is down to its last two players.' },
  { kind: 'knockout', label: 'Knockout pop-ups', note: 'A player is knocked out of a game.' },
  { kind: 'triple', label: 'Triple pop-ups', note: 'A player makes a triple.' },
  { kind: 'fight', label: 'Big fight pop-ups', note: 'A game starts a fight. These come often.' },
];

/** The rows, live. */
export function useSpectatingRows(): SpectatingRow[] {
  const p = useSpectatorPrefs();
  const flip = (patch: Parameters<typeof setSpectatorPrefs>[0]): void => { setSpectatorPrefs(patch); sfx.pulse(); };
  return [
    { id: 'popups', label: "Show other games' event pop-ups", note: 'While you watch a game, big moments in other live games pop up with a Watch button.', on: p.popups, onToggle: () => flip({ popups: !p.popups }) },
    ...EVENT_ROWS.map((r) => ({ id: `ev-${r.kind}`, label: r.label, note: r.note, on: p.events[r.kind], disabled: !p.popups, onToggle: () => flip({ events: { [r.kind]: !p.events[r.kind] } }) })),
    { id: 'jump', label: 'Jump to Final 2s', note: 'Switch to a game the moment it reaches its final two.', on: p.jumpFinal2, onToggle: () => flip({ jumpFinal2: !p.jumpFinal2 }) },
    { id: 'follow', label: 'Auto-follow the hottest game', note: 'Follow the featured game whenever it changes. A game ending takes you to the next one.', on: p.autoFollow, onToggle: () => flip({ autoFollow: !p.autoFollow }) },
  ];
}
