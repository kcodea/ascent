import type { CardDef } from '@game/core';
import { SET5_BEASTS } from './beasts';
import { SET5_DEMONS } from './demons';
import { SET5_DRAGONS } from './dragons';
import { SET5_DWARVES, SET5_DWARF_FORMS } from './dwarves';
import { SET5_KOBOLDS } from './kobolds';
import { SET5_NEUTRALS } from './neutral';
import { SET5_SPELLS } from './spells';

/**
 * SET 5, "CASCADES" (owner 2026-11-29). Registered in `sets.ts` DISABLED: Set 2 stays the live set.
 *
 * These are the cards built NEW for this roster, in the order they were built, one batch per line. Cascades' full
 * pool is Set 2's (less fifteen leavers) plus fifteen joiners from other sets plus these; that composition is in
 * `sets.ts`. Card ids keep the prefixes they were authored with (`b2_`, `dw_`, `k_`, `n2_`, `sp_`).
 *
 * New cards go in the sibling files and are APPENDED: pool order and size seed the Shop.
 */
export const SET5_NEW_CARDS: readonly CardDef[] = [
  ...SET5_DWARVES, ...SET5_DWARF_FORMS, ...SET5_KOBOLDS, // Dwarves + Kobolds batch
  ...SET5_BEASTS, // Beasts
  ...SET5_DEMONS, ...SET5_DRAGONS, // Demons + Dragons batch
  ...SET5_NEUTRALS, ...SET5_SPELLS, // Neutrals + spells batch
];
export { SET5_BEASTS, SET5_DEMONS, SET5_DRAGONS, SET5_DWARVES, SET5_DWARF_FORMS, SET5_KOBOLDS, SET5_NEUTRALS, SET5_SPELLS };
