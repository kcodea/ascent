/**
 * WHAT A RUBY GAVE (R-RUBY-FX-01). A Ruby's gem is its whole effect, so stats that came from one are never a minion "buffing itself".
 * Every way a Ruby lands in the Shop writes its stats on the card's own 'Ruby' line, whoever cast it.
 */
type Buffed = { buffs?: readonly { source: string; attack: number; health: number }[] };
export interface Stats { a: number; h: number; /** How much of them came from Rubies, Attack and Health together. */ r: number }

export const rubyStats = (c: Buffed): number => (c.buffs ?? []).reduce((n, b) => (b.source === 'Ruby' ? n + b.attack + b.health : n), 0);
/** All of what a card gained between the two came from Rubies. A minion that gained something of its own on top (Rosey) is not. */
export const onlyRubies = (p: Stats, c: Stats): boolean => c.r > p.r && c.a + c.h - p.a - p.h <= c.r - p.r;
