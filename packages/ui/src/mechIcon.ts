/**
 * The minion medallion glyph. Detects the mechanics the card ITSELF has (via the shared MECHANICS registry),
 * and returns the FIRST one mentioned in the card's text — or null for a blank badge. Never the tribe.
 * CardView has no `effects`, so the def is looked up in CARD_INDEX; keywords come from the live view.
 */
import type { EffectDef, Keyword } from '@game/core';
import { isEchoEffect } from '@game/core'; // R-TEXT-GRANTED-ECHO-01
import { CARD_INDEX } from '@game/content';
import type { CardView } from './Card';
import { MECHANICS, type Mechanic, type MechInput } from './mechanics';

/** Index of the mechanic's first term in the text (bold markers stripped), or -1 if absent. Ordering only. */
export function firstMentionIndex(text: string, m: Mechanic): number {
  if (!m.termRe) return -1;
  const match = m.termRe.exec(text.replace(/\*\*/g, ''));
  return match ? match.index : -1;
}

/**
 * Mechanics that are signified on the card some OTHER way and must NOT also claim the medallion gem — a glyph for
 * them there is redundant (owner asks 2026-09-22 / 2026-09-23): Taunt is a forged shield frame + a silver Pixi
 * aura, Ward (Divine Shield) is the CSS dome, and Flurry has its own attack animation (so a card with Flurry +
 * another mechanic, e.g. Blazer's Flurry + Rally, shows the OTHER one). This only affects the CARD medallion —
 * the compendium/glossary iterates `MECHANICS` directly, so all three still list there with their glyphs.
 */
const MEDALLION_EXCLUDED: ReadonlySet<string> = new Set(['taunt', 'ward', 'flurry']);

/**
 * OUTRANKS: the badge that wins whenever both are on one body, whatever their text order (owner 2026-10-15, "eye should
 * win > echo", R-MEDAL-EYE-01). The winner runs in the better of its own place and the loser's in the precedence below
 * (text mention, keyword position, global order) and the loser leaves the race: a third badge that beat BOTH still wins,
 * and one the loser beat now loses to the winner. Printed and granted mechanics alike: a Watcher given an Echo keeps its eye.
 * Echo over Rise (owner 2026-12-31, "harry should have the echo medallion over rise", R-MEDAL-ECHO-RISE-01): Rise already
 * shows as the aura around the body. Listed first, so a body with all three passes Rise's place on to the eye.
 * A standing combat keyword never hides what the unit DOES (owner picks 2026-12-31, R-MEDAL-KEYWORD-LAST-01): Start of
 * Combat over Rise (Quote), Rally over Cleave (Kong), Spend and Watcher over Critical Strike (Mountainbond; Axeman,
 * Captain Flamus).
 */
const MEDALLION_OUTRANKS: ReadonlyArray<readonly [winner: string, loser: string]> = [
  ['echo', 'rise'], ['startCombat', 'rise'], ['rally', 'cleave'], ['spend', 'crit'], ['watcher', 'crit'], ['watcher', 'echo'],
];

/**
 * The medallion of a card: its PRINTED mechanics plus any the instance was GRANTED (`view.grantedTriggers`: a Seed's
 * Echo, a copied Echo, a Shop / rune graft; owner 2026-10-15, R-MEDAL-GRANTED-01), resolved under ONE precedence (text
 * order, then keyword order, then the global order), so a printed badge that outranks a grant keeps the gem and a body
 * with no badge of its own wears the granted one. A granted self-attack or self-kill graft (`onAttack` / `onKill`) is a
 * RALLY / SLAUGHTER on this body, never a watch on an ally, so it reads as that keyword.
 */
export function resolveMech(view: CardView): Mechanic | null {
  const def = CARD_INDEX[view.cardId];
  // A GIVEN Execute takes the gem (owner 2026-11-12, R-MEDAL-EXECUTE-GIVEN-01): a body that was handed Execute (the
  // keyword is on the instance, not printed on its card) wears the red dagger over whatever badge it had, the eye
  // included, for as long as it keeps the keyword. A PRINTED Execute still races under the ordinary precedence.
  if (view.keywords.includes('V') && !def?.keywords.includes('V')) {
    const execute = MECHANICS.find((m) => m.id === 'execute');
    if (execute) return execute;
  }
  const granted = view.grantedTriggers;
  let keywords = view.keywords;
  let effects: EffectDef[] = def?.effects ?? [];
  if (granted?.length) {
    effects = [...effects, ...(granted as EffectDef[])];
    const add: Keyword[] = [];
    for (const g of granted) {
      if (g.on === 'onAttack' && !keywords.includes('RL') && !add.includes('RL')) add.push('RL');
      if (g.on === 'onKill' && !keywords.includes('SL') && !add.includes('SL')) add.push('SL');
    }
    if (add.length) keywords = [...keywords, ...add];
  }
  const input: MechInput = {
    keywords,
    effects,
    chooseOne: def?.chooseOne,
    quest: def?.quest,
    text: view.text ?? '',
  };
  let owned = MECHANICS.filter((m) => !MEDALLION_EXCLUDED.has(m.id) && m.detect(input));
  if (owned.length === 0) return null;
  if (owned.length === 1) return owned[0]!;
  // A GRAFTED Echo takes the gem (owner 2026-12-01, R-TEXT-GRANTED-ECHO-01: "its mechanic icon should be echo here"): a
  // Sea Urchin a Runic Beetle gave "Echo: summon a T-Rex Baby" wears the Echo skull over its printed Shout, for as long
  // as it carries the graft. Grafts only (a Shop / rune / Beetle graft, a copied Echo): a Seed stack and every other
  // granted trigger keep the ordinary precedence (R-MEDAL-GRANTED-01), and a Watcher still keeps its eye (R-MEDAL-EYE-01).
  if (granted?.some((g) => g.graft && isEchoEffect(g)) && !owned.some((m) => m.id === 'watcher')) {
    const echo = owned.find((m) => m.id === 'echo');
    if (echo) return echo;
  }
  const kwPos = (m: Mechanic): number => (m.kw ? input.keywords.indexOf(m.kw) : -1);
  // Who each racer runs AS: itself, unless it outranks a loser also on this body; then it runs in the better of its own
  // place and the loser's, and the loser leaves the race.
  const runsAs = new Map<Mechanic, Mechanic>();
  for (const [w, l] of MEDALLION_OUTRANKS) {
    const winnerM = owned.find((m) => m.id === w), loserM = owned.find((m) => m.id === l);
    if (!winnerM || !loserM) continue;
    const winnerSlot = runsAs.get(winnerM) ?? winnerM, loserSlot = runsAs.get(loserM) ?? loserM;
    runsAs.set(winnerM, cmp(loserSlot, winnerSlot) < 0 ? loserSlot : winnerSlot);
    owned = owned.filter((m) => m !== loserM);
  }
  if (owned.length === 1) return owned[0]!;
  const as = (m: Mechanic): Mechanic => runsAs.get(m) ?? m;
  return owned.slice().sort((a, b) => cmp(as(a), as(b)))[0]!;

  function cmp(a: Mechanic, b: Mechanic): number {
    const pa = firstMentionIndex(input.text, a), pb = firstMentionIndex(input.text, b);
    if (pa !== -1 && pb !== -1) return pa - pb;        // both in text → text order
    if (pa !== -1) return -1;                          // only a in text → a wins
    if (pb !== -1) return 1;                            // only b in text → b wins
    const ka = kwPos(a), kb = kwPos(b);                 // neither in text: keyword order…
    if (ka !== -1 && kb !== -1) return ka - kb;
    if (ka !== -1) return -1;
    if (kb !== -1) return 1;
    return a.order - b.order;                           // …then global order
  }
}
