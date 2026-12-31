import { CARD_INDEX } from '@game/content';
import { CASCADES_DK_RUNES, SPECIAL_RUBY_IDS, makeRng, type CardDef, type Tribe } from '@game/core';
import { RUBY_ID, addBuff, fireOnRubyPlayed, gainGold, isTribe, mintRandomRubies, mintRubies } from './recruit';
import { runeStacksOf } from './runeDup';
import { handCap, procRuneId, recordBounceFx, type BoardCard, type RunState } from './state';

/**
 * ── CASCADES, DWARVES + KOBOLDS (owner roster 2026-11-29): the Shop halves ─────────────────────────────────
 *
 * One home for the Shop-side bodies of this batch, so each chokepoint in `recruit.ts` / `reducer.ts` is a single call.
 * The combat halves are `battlecryRollRubies` / `rubyPlayedRegainWard` in core's factories and Sharpened in `simulate.ts`.
 *
 *  - Gem Gambler      `rollRubiesShop`: the Gamble spell's die, then that many Rubies.
 *  - Loupe (Lapidary) `rubiesBecomeSpecial`: plain Rubies in hand become Special Rubies.
 *  - Hot Hands, Sleight of Hand, Loose Change: `handRubyCastCascades`, ONE call where a Ruby CARD is cast from hand. All
 *    three count Ruby cards (one per card played; a Ruby that casts twice is still one Ruby), never the Rubies a minion,
 *    a rune or a spell casts.
 *  - Pawn Ticket      `pawnTicketGold`: read by the one sell-value helper.
 *  - Sharpened        its Shop half is beside the Vaultkeeper pulse in `addBuff` (recruit.ts), the per-gain chokepoint.
 */

const num = (v: unknown, fallback = 0): number => (typeof v === 'number' ? v : fallback);

/** GEM GAMBLER, Shop: "Shout: roll a die. Get that many Rubies." The die is the Gamble spell's: one d6 on the run
 *  cursor and the same `gambleRoll` stamp, so the screen tumbles the same die and holds the prize back until it lands
 *  (`gambleWonUids`). Gilded: one die, twice the Rubies. A full hand takes what fits, like every Ruby mint. */
export function rollRubiesShop(state: RunState, self: BoardCard | undefined): void {
  const rng = makeRng(state.rngCursor);
  const roll = 1 + rng.int(6);
  state.rngCursor = rng.state();
  const before = new Set(state.hand.map((c) => c.uid));
  mintRubies(state, roll * (self?.golden ? 2 : 1));
  const won = state.hand.filter((c) => !before.has(c.uid)).map((c) => c.uid);
  state.gambleRoll = { tier: roll, seq: (state.gambleRoll?.seq ?? 0) + 1 };
  state.gambleWonUid = won[0];
  state.gambleWonUids = won.length > 0 ? won : undefined;
}

/** LOUPE (Lapidary's Equipment): every PLAIN Ruby in hand becomes a Special Ruby, each drawn separately on the run
 *  cursor (the "Get a Special Ruby" odds). The card keeps its uid and the strength it had: only the difference between
 *  the two printed base lines moves (a Warding Ruby prints +1 Health). A change of kind, not a new card: nothing that
 *  hears "get a Ruby" fires. Then `bonus` more Special Rubies (the Gilded form), through the normal mint. */
export function rubiesBecomeSpecial(state: RunState, params: Record<string, unknown>): void {
  const plain = CARD_INDEX[RUBY_ID];
  if (plain) {
    for (const c of state.hand) {
      if (c.cardId !== RUBY_ID) continue;
      const rng = makeRng(state.rngCursor);
      const id = SPECIAL_RUBY_IDS[rng.int(SPECIAL_RUBY_IDS.length)]!;
      state.rngCursor = rng.state();
      const to = CARD_INDEX[id];
      if (!to) continue;
      c.cardId = id;
      c.tribe = to.tribe;
      c.attack += to.attack - plain.attack;
      c.health += to.health - plain.health;
      c.keywords = [...to.keywords];
    }
  }
  const bonus = num(params.bonus);
  if (bonus > 0) mintRandomRubies(state, bonus);
}

/** PAWN TICKET: the extra Gold this body sells for (0 without the rune or for a non-Dwarf), per copy held. */
export function pawnTicketGold(card: BoardCard, state?: Partial<Pick<RunState, 'questFlags' | 'runeStacks'>>): number {
  if (!state?.questFlags?.runePawnTicket || !isTribe(card, 'dwarf')) return 0;
  return CASCADES_DK_RUNES.pawnTicketGold * runeStacksOf(state, 'rune_pawn_ticket');
}

/** Hot Hands's marker effect on a board card, if it carries one. */
const hotHandsOf = (card: BoardCard): { every: number; tribe: Tribe } | undefined => {
  const eff = CARD_INDEX[card.cardId]?.effects.find((e) => e.do === 'handRubyCastAllTribe');
  if (!eff) return undefined;
  const tribe = typeof eff.params?.tribe === 'string' ? (eff.params.tribe as Tribe) : 'kobold';
  return { every: Math.max(1, num(eff.params?.every, 4)), tribe };
};

/**
 * A Ruby CARD was just cast from hand (the reducer's play-Ruby branch, after its own landings and tallies; `ruby` is
 * already out of the hand). `casts` is every cast that card made, in order, each the board minion it landed on (undefined for a
 * Shop minion): Resonance, a Comet charge, Ripple, Danny, and the minion it "also casts" on (Bonds, Redirection, Distillation).
 *
 *  1. HOT HANDS, per copy on the board, each on its own meter (`rubyCastTick`, so a fresh copy starts at 0). The meter
 *     counts CASTS, not cards (owner 2026-12-31, R-HOT-HANDS-01), so one Ruby can finish it more than once. Every 4th
 *     cast is cast on all your board Kobolds: one landing each (Gilded: 2), less the one that 4th cast's own minion already
 *     took. Every landing is a real Ruby cast (stats, its Ward rider, the target's own on-Ruby watchers), but not a cast
 *     from hand, so it never counts here.
 *  2. LOOSE CHANGE: every 4th gives 1 Gold per copy held.
 *  3. SLEIGHT OF HAND: every 3rd returns to hand. The card itself comes back (same uid, so it is not a new card and
 *     nothing that hears "get a Ruby" fires); each further copy held adds one fresh copy of it.
 */
export function handRubyCastCascades(state: RunState, ruby: BoardCard, def: CardDef, casts: readonly (BoardCard | undefined)[]): void {
  for (const hot of [...state.board]) {
    const hh = hotHandsOf(hot);
    if (!hh || !state.board.includes(hot)) continue;
    const before = hot.rubyCastTick ?? 0;
    hot.rubyCastTick = before + casts.length;
    for (let i = 0; i < casts.length; i++) {
      if ((before + i + 1) % hh.every !== 0) continue;
      const own = casts[i];
      for (const target of state.board.filter((c) => isTribe(c, hh.tribe))) {
        const landings = (hot.golden ? 2 : 1) - (target === own ? 1 : 0);
        for (let n = 0; n < landings && state.board.includes(target); n++) {
          addBuff(target, 'Ruby', ruby.attack, ruby.health);
          recordBounceFx(state, 'ruby', own && own !== target ? own.uid : hot.uid, target.uid);
          fireOnRubyPlayed(state, target, ruby.attack, ruby.health, def.rubyGrantKeyword);
        }
      }
    }
  }
  if (state.questFlags?.runeLooseChange) {
    const tick = (state.runeLooseChangeTick ?? 0) + 1;
    if (tick >= CASCADES_DK_RUNES.looseChangeEvery) {
      state.runeLooseChangeTick = 0;
      procRuneId(state, 'rune_loose_change');
      gainGold(state, CASCADES_DK_RUNES.looseChangeGold * runeStacksOf(state, 'rune_loose_change'));
    } else state.runeLooseChangeTick = tick;
  }
  if (state.questFlags?.runeSleightOfHand) {
    const tick = (state.runeSleightOfHandTick ?? 0) + 1;
    if (tick >= CASCADES_DK_RUNES.sleightOfHandEvery) {
      state.runeSleightOfHandTick = 0;
      procRuneId(state, 'rune_sleight_of_hand');
      if (state.hand.length < handCap(state)) state.hand.push(ruby);
      const extra = runeStacksOf(state, 'rune_sleight_of_hand') - 1;
      if (extra > 0) mintRubies(state, extra, ruby.cardId, { attack: ruby.attack, health: ruby.health });
    } else state.runeSleightOfHandTick = tick;
  }
}
