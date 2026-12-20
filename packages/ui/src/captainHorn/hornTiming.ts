/** Warhorn Captain's Sound the Horn (R-CAPTAIN-HORN-01): what the beat clocks need to know, with nothing drawn behind it. */
/** The one card this belongs to. */
export const CAPTAIN_ID = 'dw_ironlung';
/** ms at 1x from a Shout going off. `blow`: the light leaves the horn. `hit`: the nearest Dwarf could be struck, plus `perPx` for
 *  every px of distance. `card`: the Captain lies flat again. `end`: the last light is gone. `gap`: from one Shout to the
 *  next, so the next horn leaves as the light of the one before lands (owner 2026-12-20: effects pair up, they do not queue).
 *  `read`: how long a beat waits for a Shout: the farthest Dwarf is struck, and his own settling plays on over what follows. */
export const HORN = { blow: 200, hit: 350, perPx: 0.06, card: 620, end: 850, gap: 400, gapMin: 300, read: 450 } as const;

/** When a Dwarf `dist` away (a card is 190 wide) is struck. */
export const hornHitAt = (dist: number): number => HORN.hit + HORN.perPx * Math.abs(dist);

/** From one Shout to the next when `n` go off in a row: a long run hurries. */
export const hornGap = (n: number): number => (n <= 4 ? HORN.gap : Math.max(HORN.gapMin, (HORN.gap * 3) / (n - 1)));
/** When the last of `n` Shouts starts. */
export const hornLastAt = (n: number): number => Math.max(0, n - 1) * hornGap(n);
/** How long a beat that is nothing but `n` of these Shouts stays up (0 for none): every Dwarf struck. */
export const hornReadMs = (n: number): number => (n > 0 ? hornLastAt(n) + HORN.read : 0);
