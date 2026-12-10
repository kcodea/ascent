/**
 * CASCADES, Dwarf + Kobold Basic runes (owner roster 2026-11-29): the printed numbers, in one place, read by
 * both phases and by the rune badges. Engines: `sim/cascadesDwarvesKobolds.ts` (Shop) and `simulate.ts` (Sharpened).
 */
export const CASCADES_DK_RUNES = {
  /** Sharpened: "When a Dwarf gains Attack, it also gains +2 Health." */
  sharpenedHealth: 2,
  /** Sharpened Mugs (Set 2 Epic, owner 2026-12-10): "When a Dwarf gains Attack, give it +3 Health." */
  sharpenedMugsHealth: 3,
  /** Pawn Ticket: "Your Dwarves Sell for 1 more Gold." */
  pawnTicketGold: 1,
  /** Sleight of Hand: "Every 3rd Ruby you cast from your hand returns to your hand." */
  sleightOfHandEvery: 3,
  /** Loose Change: "Every 4th Ruby you cast from your hand gives you 1 Gold." */
  looseChangeEvery: 4,
  looseChangeGold: 1,
} as const;
