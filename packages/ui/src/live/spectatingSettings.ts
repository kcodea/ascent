/**
 * THE "SPECTATING" SETTINGS (R-SPECTATE-PREFS-01): one list of rows, drawn by both Settings panels (the shell's
 * PhSettings Social tab and the in-game SettingsPanel), so the two never drift. Saved on this device (spectatorPrefs.ts).
 * Short labels; a note only where the label cannot say it (R-SPECTATE-COPY-01).
 */
import { sfx } from '../sfx';
import type { LiveEventKind } from './liveRoom';
import { setSpectatorPrefs, useSpectatorPrefs } from './spectatorPrefs';

export interface SpectatingRow { id: string; label: string; note?: string; on: boolean; onToggle: () => void; disabled?: boolean }

const EVENT_ROWS: readonly { kind: LiveEventKind; label: string; note?: string }[] = [
  { kind: 'final2', label: 'Final 2' },
  { kind: 'knockout', label: 'Knockouts' },
  { kind: 'triple', label: 'Triples' },
  { kind: 'fight', label: 'Fights', note: 'These come often.' },
];

/** The rows, live. */
export function useSpectatingRows(): SpectatingRow[] {
  const p = useSpectatorPrefs();
  const flip = (patch: Parameters<typeof setSpectatorPrefs>[0]): void => { setSpectatorPrefs(patch); sfx.pulse(); };
  return [
    { id: 'popups', label: 'Pop-ups from other games', on: p.popups, onToggle: () => flip({ popups: !p.popups }) },
    ...EVENT_ROWS.map((r) => ({ id: `ev-${r.kind}`, label: r.label, note: r.note, on: p.events[r.kind], disabled: !p.popups, onToggle: () => flip({ events: { [r.kind]: !p.events[r.kind] } }) })),
    { id: 'jump', label: 'Jump to Final 2s', on: p.jumpFinal2, onToggle: () => flip({ jumpFinal2: !p.jumpFinal2 }) },
    { id: 'follow', label: 'Auto-follow the hottest game', note: 'Also moves on when a game ends.', on: p.autoFollow, onToggle: () => flip({ autoFollow: !p.autoFollow }) },
  ];
}
