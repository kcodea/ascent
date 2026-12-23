import { HAUNTED_HAND_CAP, handshakeGrant, type RuneLiveState } from '@game/sim';
import { CARD_INDEX } from '@game/content';
import { SEQUENCING_DISTINCT } from '@game/core';

/** Rune of Sequencing's live readout (owner design 2026-11-14): the spells in the current sequence, by name, and how
 *  many more different ones complete it. Plain words, no dashes (R-TEXT-STYLE). */
export function sequencingReadout(seq: readonly string[]): string {
  if (seq.length === 0) return '(Sequence: none yet.)';
  const names = seq.map((id) => CARD_INDEX[id]?.name ?? id).join(', ');
  return `(Sequence: ${names}. ${Math.max(0, SEQUENCING_DISTINCT - seq.length)} more.)`;
}

/**
 * LIVE RUNE TEXT (owner report 2026-10-16, R-RUNE-LIVE-TEXT-01): "this rune should show the current value in real
 * time." The rune-side twin of `liveCardText`: a rune that improves ITSELF prints the number it will produce RIGHT
 * NOW, in place, on every surface that shows its text (the rack badge in the Shop and in combat, the hero-slot
 * rune, the Runeforge offer, opponents, spectators, match details, Career, Recent Games).
 *
 * The value comes from `@game/sim`'s `RuneLiveState` (run, snapshot, or either advanced by the replay); this only
 * rewrites the printed number. No state for a rune = the printed text unchanged, which is exactly right for an
 * unowned offer or an older record that never captured the value.
 *
 * Plain numbers (no green `{{…}}` marker): rune text renders through `mdBold`, which does not process it — the same
 * reason `withImpStats` passes wrap=false for runes.
 */
const PAIR = /\+\d+\/\+\d+/;
const ATTACK = /\*\*\+\d+ Attack\*\*/;
const TURN_CAP = /\*\*\(\d+ times per turn\)\*\*/;
const BEASTS_N = /\*\*\d+ Beasts\*\*/;
const ECHOES_N = /\*\*\d+\*\* friendly/;

const pair = (text: string, a: number, h: number): string => text.replace(PAIR, `+${a}/+${h}`);

export function liveRuneText(runeId: string, text: string, st: RuneLiveState | null | undefined): string {
  if (!st) return text;
  switch (runeId) {
    // "When a Beast attacks, give it +2 Attack and improve this by 2 permanently."
    case 'rune_wild_hunt':
      return st.wildHunt != null ? text.replace(ATTACK, `**+${st.wildHunt} Attack**`) : text;
    // "When you summon a minion in combat, give it +2/+1 and improve this permanently."
    case 'rune_packcraft':
      return st.packcraft ? pair(text, st.packcraft.attack, st.packcraft.health) : text;
    // "When a friendly Beast dies, give all Friendly and summoned Beasts +2/+2. Avenge (2): Improve this."
    case 'rune_beastial_swarm':
      return st.beastialSwarm != null ? pair(text, st.beastialSwarm, st.beastialSwarm) : text;
    // "Whenever you play a minion, give it +1/+1. Improves by +1/+1 after every 5 minions played."
    case 'rune_seasoned_ledger':
      return st.seasonedLedger ? pair(text, st.seasonedLedger.attack, st.seasonedLedger.health) : text;
    // "Every 10 Gold spent, give your Dwarves +2/+2 and improve this by +2/+2."
    case 'rune_compounding_wages':
      return st.compoundingWages ? pair(text, st.compoundingWages.attack, st.compoundingWages.health) : text;
    // "Minions in the Shop have +2/+2. Improves every 4 refreshes."
    case 'rune_wheel':
      return st.wheel ? pair(text, st.wheel.attack, st.wheel.health) : text;
    // "When you sell a minion, give your minions +1 Attack. Alternates between Attack and Health, improving every
    // 2 sales." The NEXT sale's amount AND stat.
    case 'rune_baller':
      return st.baller ? text.replace(ATTACK, `**+${st.baller.amount} ${st.baller.stat}**`) : text;
    // "Whenever you cast a Whisper on a Dragon, give it +1/+1 and improve this." (Set 3 Dragon runes, 2026-10-21)
    case 'rune_borrowed_flame':
      return st.borrowedFlame != null ? pair(text, st.borrowedFlame, st.borrowedFlame) : text;
    // "When you cast an Ale, Shop minions get +1/+1 permanently." The step stays printed; the running total is appended.
    case 'rune_drunk_shopkeeper':
      return st.drunkShopkeeper ? `${text} (Now +${st.drunkShopkeeper.attack}/+${st.drunkShopkeeper.health}.)` : text;
    // "When you cast 3 different spells, get a copy of the first one." (Set 2 Epic, 2026-11-14): the sequence so far.
    case 'rune_sequencing':
      return st.sequence ? `${text} ${sequencingReadout(st.sequence)}` : text;
    // "When a minion in your hand gains stats, give your Undead Aura +1 Attack. (5 times per turn)" (Set 3 hybrid,
    // 2026-11-23): once a use is spent this turn, the printed cap counts down (the Duos per-turn cap shape).
    case 'rune_haunted_hand':
      return st.hauntedHandLeft != null && st.hauntedHandLeft < HAUNTED_HAND_CAP ? text.replace(TURN_CAP, `**(${st.hauntedHandLeft} left this turn)**`) : text;
    // "The first 3 targeted spells you cast each turn cast twice." (Set 2 Epic, 2026-11-23): the doubles left this turn.
    // "Whenever you summon 5 Beasts in combat, get a random Beast." (owner 2026-12-03): the threshold this rune ACTUALLY
    // uses (a run that armed it before 2026-12-03 holds 6, so it must say 6), and the count toward the next one.
    case 'rune_returning_pack':
      return st.returningPack
        ? `${text.replace(BEASTS_N, `**${st.returningPack.per} Beasts**`)} (${st.returningPack.count}/${st.returningPack.per})`
        : text;
    // "For every 2 friendly Echoes triggered in combat, gain a free refresh next turn.": same shape, its held threshold
    // and the Echoes counted toward the next refresh (owner standard: real-time counters, 2026-12-03).
    case 'rune_grave_refreshment':
      return st.graveRefreshment
        ? `${text.replace(ECHOES_N, `**${st.graveRefreshment.per}** friendly`)} (${st.graveRefreshment.count}/${st.graveRefreshment.per})`
        : text;
    // "When you Gild a minion, give your minions +3/+2 and improve this." (Season 1): what the next Gild gives.
    case 's6_rune_golden_handshake': {
      const g = st.handshake != null ? handshakeGrant(st.handshake) : null;
      return g ? pair(text, g.attack, g.health) : text;
    }
    // "Get a random minion of each type in this game." (Season 1): the game's own tribes, by name.
    case 's6_rune_menagerie_set2': {
      const names = (st.gameTribes ?? []).map((t) => t[0]!.toUpperCase() + t.slice(1));
      return names.length > 1 ? `Get a random **${names.slice(0, -1).join(', ')}, and ${names[names.length - 1]}**.` : text;
    }
    case 'rune_double_tap':
      return st.doubleTapLeft != null ? `${text} (${st.doubleTapLeft} left this turn.)` : text;
    default:
      return text;
  }
}
