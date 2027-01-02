/**
 * VERSUS ROOM OPTIONS as words (owner 2026-10-24, R-VERSUS-OPTIONS-01): the mode, the modifier and the one-line summary the
 * room, the room list and the "options changed" notice show. The host picks them in the party home's mode options.
 */
import { RIFTS, normalizeVersusOptions, type VersusModifierId, type VersusMode, type VersusRoomOptions } from '@game/sim';

/** The mode as players read it. */
export const versusModeLabel = (mode: VersusMode): string =>
  (mode === 'group' ? '3-4 players' : mode === 'duos' ? '2v2' : mode === 'ranked_duos' ? 'Ranked Duos' : '1v1');

/** A modifier's name (its rift's). */
export const versusModifierName = (id: VersusModifierId): string => RIFTS[id]?.name ?? id;

/** One line for the room heading / browser card: "1v1", "3-4 players · Summit". */
export function versusOptionsSummary(raw: VersusRoomOptions | null | undefined): string {
  const o = normalizeVersusOptions(raw);
  return [versusModeLabel(o.mode), ...o.modifiers.map(versusModifierName)].join(' · ');
}
