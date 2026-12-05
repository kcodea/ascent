/**
 * THE "SPECTATING" SETTINGS (R-SPECTATE-PREFS-01): one list of groups, drawn by both Settings panels (the shell's
 * PhSettings Social tab and the in-game SettingsPanel), so the two never drift. Saved on this device (spectatorPrefs.ts).
 * Short labels; a note only where the label cannot say it (R-SPECTATE-COPY-01).
 *
 *   AUTO-DIRECTOR (R-SPECTATE-DIRECTOR-01): Auto-follow, then what it focuses on. The two phase rows are one choice
 *                 (turning one on turns the other off). Every focus off = the hottest game.
 *   POP-UPS (R-SPECTATE-POPUPS-02): one switch per moment, all off to start, and Jump to Final 2s.
 */
import { sfx } from '../sfx';
import type { DirectorFocus, LiveEventKind } from './liveRoom';
import { setSpectatorPrefs, useSpectatorPrefs } from './spectatorPrefs';

export interface SpectatingRow { id: string; label: string; note?: string; on: boolean; onToggle: () => void; disabled?: boolean }
export interface SpectatingGroup { id: 'director' | 'popups'; title: string; rows: SpectatingRow[] }

const EVENT_ROWS: readonly { kind: LiveEventKind; label: string; note?: string }[] = [
  { kind: 'final2', label: 'Final 2' },
  { kind: 'knockout', label: 'Knockouts' },
  { kind: 'triple', label: 'Triples' },
  { kind: 'fight', label: 'Fights', note: 'These come often.' },
  { kind: 'rune', label: 'Rune picks' },
  { kind: 'ancient', label: 'Ancient picks' },
  { kind: 'tier', label: 'Tier 6 and 7' },
  { kind: 'streak', label: 'Win streaks', note: 'At 3, 5 and 7 wins in a row.' },
  { kind: 'friend', label: 'A friend starts a game' },
];

type Focus = Exclude<keyof DirectorFocus, 'phase'>;
const FOCUS_ROWS: readonly { key: Focus; label: string; note?: string }[] = [
  { key: 'final2', label: 'Final 2s' },
  { key: 'rank', label: 'Highest rank' },
  { key: 'watched', label: 'Most watched' },
  { key: 'action', label: 'Most action', note: 'Buys, sells, plays and refreshes per minute.' },
  { key: 'gold', label: 'Most Gold spent' },
  { key: 'power', label: 'Strongest board' },
  { key: 'close', label: 'Close games', note: 'Low Health.' },
];

/** The rows a panel draws: the director's focuses only while Auto-follow is on (the switch alone otherwise). Pure. */
export const shownSpectatingRows = (g: SpectatingGroup): SpectatingRow[] =>
  g.id === 'director' && !g.rows.find((r) => r.id === 'follow')?.on ? g.rows.filter((r) => r.id === 'follow') : g.rows;

/** The groups, live. */
export function useSpectatingGroups(): SpectatingGroup[] {
  const p = useSpectatorPrefs();
  const flip = (patch: Parameters<typeof setSpectatorPrefs>[0]): void => { setSpectatorPrefs(patch); sfx.pulse(); };
  const d = p.director;
  return [
    {
      id: 'director', title: 'Auto-director', rows: [
        { id: 'follow', label: 'Auto-follow', note: 'With no picks below, it follows the hottest game.', on: p.autoFollow, onToggle: () => flip({ autoFollow: !p.autoFollow }) },
        { id: 'dir-fight', label: 'Games in a fight', on: d.phase === 'fight', onToggle: () => flip({ director: { phase: d.phase === 'fight' ? 'any' : 'fight' } }) },
        { id: 'dir-shop', label: 'Games in the shop', on: d.phase === 'shop', onToggle: () => flip({ director: { phase: d.phase === 'shop' ? 'any' : 'shop' } }) },
        ...FOCUS_ROWS.map((r) => ({ id: `dir-${r.key}`, label: r.label, note: r.note, on: d[r.key], onToggle: () => flip({ director: { [r.key]: !d[r.key] } }) })),
      ],
    },
    {
      id: 'popups', title: 'Pop-ups from other games', rows: [
        ...EVENT_ROWS.map((r) => ({ id: `ev-${r.kind}`, label: r.label, note: r.note, on: p.events[r.kind], onToggle: () => flip({ events: { [r.kind]: !p.events[r.kind] } }) })),
        { id: 'jump', label: 'Jump to Final 2s', note: 'Switch to a game when it reaches its Final 2.', on: p.jumpFinal2, onToggle: () => flip({ jumpFinal2: !p.jumpFinal2 }) },
      ],
    },
  ];
}
