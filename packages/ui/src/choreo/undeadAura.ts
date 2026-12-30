/**
 * WHICH BUFFS ARE THE UNDEAD AURA RISING (R-UNDEAD-SOUL-EDGE-01). "Give your Undead Aura +X" buffs every Undead in play
 * and raises the Aura for the ones that come later. Those buffs show the Soul Edge, not the ribbon. A buff that only
 * happens to land on an Undead (a spell, "give your minions") keeps its ribbon.
 *
 * Combat logs no Aura event for most rises, so a rise is known by what gave it: the effect of the minion it comes from,
 * the rune's name, or the spell that was cast. A NEW SOURCE OF THE UNDEAD AURA IS ADDED HERE.
 */
import { CARD_INDEX } from '@game/content';

/** Minion effects that raise the Undead Aura (Deathswarmer, Karthus, Forsaken Weaver, The Ending, Season 1's Gulaag and Rallying Wraith). */
const RISER_EFFECTS: ReadonlySet<string> = new Set(['battlecryBuffUndeadAttack', 'onKillBuffUndeadAttack', 'spellCastBuffUndeadAttack', 'overflowGrowUndeadAura', 'deathrattleBuffUndeadAttack', 'rallyBuffUndeadAttack']);
/** Runes that raise it in combat, by the name the fight logs. */
const RISER_LABELS: ReadonlySet<string> = new Set(['Wake', 'Dead Weight', 'Haunted Hand', 'Soul Toll', 'Soul Furnace']);
/** Rune of the Grim Toast gives your Dwarves the Undead Aura: its buffs only ever land on Dwarves that are no Undead. */
const TOAST_LABEL = 'Grim Toast';
/** Spells that raise it (Watcher's, Wick Mortis's and Haunted's Lantern of Souls). */
const RISER_SPELLS: ReadonlySet<string> = new Set(['lanternofsouls']);

export function isUndeadCard(cardId: string | undefined): boolean {
  const d = cardId ? CARD_INDEX[cardId] : undefined;
  return !!d && (d.tribe === 'undead' || d.tribe2 === 'undead' || d.universalTribe === true);
}
export function raisesUndeadAura(cardId: string | undefined): boolean {
  const d = cardId ? CARD_INDEX[cardId] : undefined;
  return !!d && d.effects.some((e) => RISER_EFFECTS.has(e.do));
}

/**
 * Combat: is this buff the Undead Aura rising on an Undead? `source` is the buffer's uid or a label, `label` the
 * label when the origin was moved onto a body.
 */
export function isSoulBuff(c: { source: string; target: string; spellId?: string; label?: string }, cardOf: ReadonlyMap<string, string>): boolean {
  if (c.spellId === undefined && (c.label ?? c.source) === TOAST_LABEL) return true;
  if (!isUndeadCard(cardOf.get(c.target))) return false;
  if (c.spellId !== undefined) return RISER_SPELLS.has(c.spellId);
  if (c.label !== undefined) return RISER_LABELS.has(c.label);
  const src = cardOf.get(c.source);
  return src !== undefined ? raisesUndeadAura(src) : RISER_LABELS.has(c.source);
}

type AuraRise = { tribe: string; attack: number; health: number; targets: readonly string[] };
/**
 * The Shop: the action raised the Undead Aura (`auraFx`), and this captured buff is that rise landing on an Undead: the
 * same amount, on a card the Aura reaches.
 */
export function soulsInShop(
  auraFx: readonly AuraRise[] | undefined,
  ev: { targetUid: string; attack: number; health: number; damage?: number; fromHeroPower?: true; ancient?: string },
): boolean {
  if (ev.damage || ev.fromHeroPower || ev.ancient) return false;
  const rise = auraFx?.find((a) => a.tribe === 'undead');
  return !!rise && ev.attack === rise.attack && ev.health === rise.health && rise.targets.includes(ev.targetUid);
}
