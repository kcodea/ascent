import { isCardOrFork } from '@game/core';
/** Grim's Skull Breaks (R-GRIM-SKULL-01): what the beat clocks need to know, with nothing drawn behind it. All ms at 1x. */
/** The one card this belongs to. */
export const GRIM_ID = 'grim';
/** Grim or his Season 1 fork (`s6_grim`): every skull check asks this, never `=== GRIM_ID` (R-S6-FORK-BASE-01). */
export const isGrim = (cardId: string | null | undefined): boolean => isCardOrFork(cardId, GRIM_ID);
/** Time 0 is the moment the game's own purple Echo skull bursts. `shatter`: the mask breaks. `hit`: every Beast is struck and its
 *  number goes up. `end`: the last light is gone. `gap`: from one Echo of his to the next (the number has been read). */
export const SKULL = { shatter: 380, hit: 520, end: 1100, gap: 840 } as const;
/** The game's own Echo skull, from its first frame to its burst (`pixiFx.deathrattle`: pop 320 + hold 130). */
export const ECHO_BURST_MS = 450;
/** A Sylus stirs this long after his Echo goes off, so the purple skull he calls back pops up as the first mask breaks, never over it. */
export const SKULL_AGAIN_MS = ECHO_BURST_MS + 300;
/** How long a beat that is one Echo of his needs after the purple skull burst: the number has landed and been read. With no Beast to
 *  give to, the mask still rises and breaks and its pieces fly. */
export const SKULL_READ_MS = SKULL.hit + 200;
export const SKULL_EMPTY_MS = SKULL.shatter + 260;
