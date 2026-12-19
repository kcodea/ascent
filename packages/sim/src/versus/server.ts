/**
 * VERSUS — the server bundle's entry (`npm run versus:bundle` → `supabase/functions/versus-resolve/engine.generated.js`).
 *
 * Everything the authoritative resolver needs and nothing else: the one-fight resolver, the shape check, the
 * canonical digest the parity proof compares, and the identity stamps a client must match (protocol + content
 * revision). Imports only core + content + pure siblings, so the Deno bundle never drags in the reducer, the
 * shop or any UI code.
 */
import { contentRevision, SETS, type SetId } from '@game/content';
import { canonicalDigest, canonicalJson, digestOf } from './canonical';
import { emptyVersusSide, preparedSideError, resolveVersusFight, versusChair, versusCombatSeed, versusSideOrEmpty, type VersusFightInput, type VersusFightResult } from './combat';
import { VERSUS_COMBAT_VIEW_CAP_SECONDS, VERSUS_GATE_SECONDS, VERSUS_HERO_SELECT_SECONDS, VERSUS_INTRO_CAP_SECONDS, VERSUS_LIMITS, VERSUS_MISSED_ROUNDS_FORFEIT, VERSUS_PAUSE_GRACE_SECONDS, VERSUS_PROTOCOL, VERSUS_REVEAL_SECONDS, VERSUS_SPECTATOR_CAP, versusTurnSeconds } from './constants';
import { handleVersusFinalize, versusFightDigest, versusFightPayload, type VersusFinalizeStore } from './finalize';
import { reportedVitals, versusArmorFloorMax, versusFreshSide, versusStartingVitals } from './vitals';
import { resolveVersusGroupRound, versusGroupPairings, type VersusGroupRoundInput, type VersusGroupRoundResult } from './group';
import { groupFightsPayload, groupRoundDigest, handleVersusGroupFinalize, type VersusGroupFinalizeStore } from './groupFinalize';
import { normalizeVersusOptions, versusModeIsDuos, versusOptionsError } from './options';
import { resolveVersusDuosRound, type VersusDuosRoundInput, type VersusDuosRoundResult } from './duos';
import { duosFightPayload, duosRoundDigest, handleVersusDuosFinalize, type VersusDuosFinalizeStore } from './duosFinalize';
import { handleRankedDuosSeat, type RankedDuosSeatStore } from './rankedDuosSeat';
import { handleRankedDuosFinalize, type RankedDuosFinalizeStore } from './rankedDuosFinalize';
import { uniqueAutoHeroIndex, versusDisjointHeroOffers, versusRerollCandidatesFree } from './heroOffers';
import { tiedKnockoutPlacement } from '../lobby/placement';

export { tiedKnockoutPlacement };

export { canonicalDigest, canonicalJson, digestOf, emptyVersusSide, preparedSideError, versusSideOrEmpty, resolveVersusFight, versusChair, versusCombatSeed, VERSUS_LIMITS, VERSUS_PROTOCOL };
export { handleVersusFinalize };
// HEALTH AND ARMOR (owner 2026-10-26, R-VERSUS-HEALTH-01): the store drops a stale side's pool report with this.
export { versusFreshSide };
// VERSUS ON CLOUDFLARE (spike 2026-10-28, workers/versus): the Room Durable Object raises a stored pool's Armor on a
// fresh report the way `versus__raise_reported_armor` does in SQL, so it needs the same three reads. Export-only: the
// Edge Function's behaviour is unchanged.
export { reportedVitals, versusArmorFloorMax, versusStartingVitals };
export { VERSUS_COMBAT_VIEW_CAP_SECONDS, VERSUS_GATE_SECONDS, VERSUS_HERO_SELECT_SECONDS, VERSUS_INTRO_CAP_SECONDS, VERSUS_MISSED_ROUNDS_FORFEIT, VERSUS_PAUSE_GRACE_SECONDS, VERSUS_REVEAL_SECONDS, VERSUS_SPECTATOR_CAP };
/** THE LOCATION REVEAL (R-LOCATION-03): how long Hero Select is open on the server, the reveal's own seconds included when
 *  the match's set is a location. */
export function versusHeroSelectMs(setId: string): number {
  return (VERSUS_HERO_SELECT_SECONDS + (SETS[setId as SetId]?.location ? VERSUS_REVEAL_SECONDS : 0)) * 1000;
}
// MORE TIME IN VERSUS (owner 2026-10-30): the per-mode shop clock the Worker's deadlines read.
export { versusTurnSeconds };
export type { VersusFightInput, VersusFightResult, VersusFinalizeStore };
// VERSUS GROUP (owner 2026-10-24): the 3-4 player round's resolver, its finalize handler and the room options check.
export { handleVersusGroupFinalize, resolveVersusGroupRound, versusGroupPairings, normalizeVersusOptions, versusModeIsDuos, versusOptionsError };
export type { VersusGroupFinalizeStore, VersusGroupRoundInput, VersusGroupRoundResult };
// VERSUS DUOS (owner 2026-10-25): the 2v2 tag-team round's resolver and its finalize handler.
export { handleVersusDuosFinalize, resolveVersusDuosRound };
export type { VersusDuosFinalizeStore, VersusDuosRoundInput, VersusDuosRoundResult };
// RANKED DUOS (owner 2026-10-26): the table seating (`seat_ranked_duos`).
export { handleRankedDuosSeat, handleRankedDuosFinalize };
// UNIQUE HEROES PER LOBBY (R-VERSUS-UNIQUE-HEROES-01): the room deals disjoint offers and keeps picks unique.
export { uniqueAutoHeroIndex, versusDisjointHeroOffers, versusRerollCandidatesFree };
export type { RankedDuosSeatStore, RankedDuosFinalizeStore };
// THE NAME FILTER (R-NAME-FILTER-01): the room refuses a blocked room name and reports a flagged one.
export { isBlockedName, nameVerdict, NAME_BLOCKED } from '../nameFilter';

/** The content identity this engine was built from (FNV over every card, rune and quest definition). */
export function engineContentRevision(): string {
  return contentRevision();
}

/**
 * The parity view of one resolution: the canonical text of everything a client lands (both perspectives, the
 * chair, the outcome, the damage and the pools) and its digest. Node and the deployed bundle must agree byte for byte.
 */
export function parityRecord(out: VersusFightResult): { digest: string; canonical: string } {
  const canonical = canonicalJson(versusFightPayload(out));
  const digest = digestOf(canonical);
  if (digest !== versusFightDigest(out)) throw new Error('duel digest drift');
  return { digest, canonical };
}

/** The parity view of one GROUP round: the canonical text of every fight (both perspectives) and its digest. */
export function parityGroupRecord(out: VersusGroupRoundResult): { digest: string; canonical: string } {
  const canonical = canonicalJson({ round: out.round, fights: groupFightsPayload(out), ...(out.vitals ? { vitals: out.vitals } : {}) });
  const digest = digestOf(canonical);
  if (digest !== groupRoundDigest(out)) throw new Error('group digest drift');
  return { digest, canonical };
}

/** The parity view of one DUOS round: the canonical text of its one fight (both team perspectives) and its digest. */
export function parityDuosRecord(out: VersusDuosRoundResult): { digest: string; canonical: string } {
  const canonical = canonicalJson({ round: out.round, fight: duosFightPayload(out), ...(out.vitals ? { vitals: out.vitals } : {}) });
  const digest = digestOf(canonical);
  if (digest !== duosRoundDigest(out)) throw new Error('duos digest drift');
  return { digest, canonical };
}
