import type { EffectDef, EffectFactoryId, GrantedEchoSummon } from '../types';

/**
 * WHAT IS AN ECHO — the one definition every phase reads (R-ECHO-WATCHER-01, owner report 2026-11-20: "an
 * echohorn just triggered a brood matron - that shouldnt happen since it is not an echo").
 *
 * An Echo is an `onDeath` effect that fires when ITS OWN body dies. The `onDeath` bus also carries FRIEND-DEATH
 * WATCHERS — effects that react to SOMEONE ELSE dying (they read the dead body from the payload and no-op on their
 * own death). Those ride the same trigger only because the bus is shared; they are not Echoes and their cards print
 * no "Echo:". Every "has an Echo" / "trigger its Echo" / "copy its Echo" / "strip its Echo" consumer goes through
 * `isEchoEffect`, so a watcher can never be picked, fired, counted, copied or stripped as an Echo.
 *
 * The wide reading stays: an Echo is ANY own-death `onDeath` effect, not only `deathrattle*` ids (owner report
 * 2026-07-31: Moss Colossus, Runesnout, Anvilshade, Brunni, Spencer, Antsy … are Echoes). A NEW friend-death
 * watcher factory must be added here; the shop's friendly-death broadcast reads this same set.
 */
export const DEATH_WATCHER_FACTORIES: ReadonlySet<EffectFactoryId> = new Set<EffectFactoryId>([
  'impInheritOnDeath', // Ashen Heir: a friendly Imp died → pass its stats on
  'onFriendDeathGainEcho', // Echo Mimic: another friendly died → gain ITS Echo
  'onAnyDeathGainSelf', // Huntsman: any minion died, either side → it gains stats
]);

/** Is this effect an Echo (an own-death `onDeath` effect), as opposed to a friend-death watcher? */
export function isEchoEffect(e: Pick<EffectDef, 'on' | 'do'>): boolean {
  return e.on === 'onDeath' && !DEATH_WATCHER_FACTORIES.has(e.do);
}

/** Does this effect list carry at least one Echo? */
export function hasEchoEffect(effects: readonly Pick<EffectDef, 'on' | 'do'>[] | undefined): boolean {
  return !!effects && effects.some(isEchoEffect);
}

/**
 * A GRANTED SUMMON ECHO, as the card text names it (owner report 2026-12-01, R-TEXT-GRANTED-ECHO-01: "this sea urchin has
 * the echo summon a baby t rex from beetle - it needs this shown"). One grafted / copied `deathrattleSummon` Echo, resolved
 * the way `ARENA_EFFECTS.deathrattleSummon` resolves it on this carrier: `count` tokens (x2 on a Gilded carrier unless the
 * graft is `fixed`), Gilded when the graft says `'always'` (a Gilded Runic Beetle) or the carrier is Gilded and the graft
 * gilds with it, each with the graft's `keyword`. Display-only (the combat snapshot's `grantedEchoSummons`). The shape
 * (`GrantedEchoSummon`) lives in types.ts beside `MinionSnapshot`.
 */

/** The granted summon Echo `e` makes on a carrier that is (`carrierGolden`) Gilded, or null when `e` is not one (any
 *  other effect, a Seed stack, which prints its own note, or a summon with no token). Mirrors `deathrattleSummon`. */
export function grantedEchoSummonOf(e: Pick<EffectDef, 'on' | 'do' | 'params'>, carrierGolden: boolean): GrantedEchoSummon | null {
  if (e.on !== 'onDeath' || e.do !== 'deathrattleSummon') return null;
  const p: Record<string, unknown> = e.params ?? {};
  if (p.seed === true || typeof p.tokenId !== 'string' || !p.tokenId) return null;
  const count = (typeof p.count === 'number' ? p.count : 1) * (p.fixed ? 1 : carrierGolden ? 2 : 1);
  const gilded = p.goldenTokens === 'always' || (!!p.goldenTokens && carrierGolden);
  const keyword = typeof p.keyword === 'string' && p.keyword ? p.keyword : undefined;
  return { tokenId: p.tokenId, count, ...(gilded ? { gilded: true as const } : {}), ...(keyword ? { keyword } : {}) };
}
