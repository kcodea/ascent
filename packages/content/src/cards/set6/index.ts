import type { CardDef } from '@game/core';
import { forkBaseId } from './fork';
import { SEASON1_DWARVES_FORKS, SEASON1_DWARVES_NEW } from './dwarves';
import { SEASON1_DRAGONS_FORKS, SEASON1_DRAGONS_NEW } from './dragons';
import { SEASON1_DEMONS_FORKS, SEASON1_DEMONS_NEW } from './demons';
import { SEASON1_KOBOLDS_FORKS, SEASON1_KOBOLDS_NEW } from './kobolds';
import { SEASON1_NEUTRAL_FORKS, SEASON1_NEUTRAL_NEW } from './neutral';
import { SEASON1_BEASTS_FORKS, SEASON1_BEASTS_NEW } from './beasts';
import { SEASON1_UNDEAD_FORKS, SEASON1_UNDEAD_NEW } from './undead';
import { SEASON1_SPELLS_FORKS, SEASON1_SPELLS_NEW } from './spells';

/**
 * SET 6, "SEASON 1" (owner 2026-12-21). Dev-only: registered in `sets.ts` DISABLED, playable in a developer build's Practice.
 * The season is six tribes (Beasts, Demons, Dragons, Dwarves, Kobolds, Undead) and the owner's planner board (Location
 * Builder, board `season1`) is the spec. A run draws five of the six tribes, the way each of the season's three locations
 * will seat five.
 *
 * The pool is Cascades' (`inherits: 'set5'`), less what the season drops and less every card it forks, plus the cards it
 * brings in from other sets, plus the forks and the new cards below. Each tribe has its own file, filled one tribe at a time.
 * APPEND only: pool order seeds the Shop.
 */
export const SEASON1_FORKS: readonly CardDef[] = [
  ...SEASON1_DWARVES_FORKS,
  ...SEASON1_DRAGONS_FORKS,
  ...SEASON1_DEMONS_FORKS,
  ...SEASON1_KOBOLDS_FORKS,
  ...SEASON1_NEUTRAL_FORKS,
  ...SEASON1_BEASTS_FORKS,
  ...SEASON1_UNDEAD_FORKS,
  ...SEASON1_SPELLS_FORKS,
];
export const SEASON1_NEW_CARDS: readonly CardDef[] = [
  ...SEASON1_DWARVES_NEW,
  ...SEASON1_DRAGONS_NEW,
  ...SEASON1_DEMONS_NEW,
  ...SEASON1_KOBOLDS_NEW,
  ...SEASON1_NEUTRAL_NEW,
  ...SEASON1_BEASTS_NEW,
  ...SEASON1_UNDEAD_NEW,
  ...SEASON1_SPELLS_NEW,
];

/** base id → fork id, for every fork above. */
export const SEASON1_FORK_OF: Readonly<Record<string, string>> = Object.fromEntries(SEASON1_FORKS.map((c) => [forkBaseId(c.id), c.id]));
export { fork, forkBaseId, SEASON1_FORK_PREFIX } from './fork';
