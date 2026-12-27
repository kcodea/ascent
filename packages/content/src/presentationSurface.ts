/**
 * BEAT SYSTEM — the live presentation SURFACE: every automatic-effect key the current content produces,
 * enumerated from the real card/rune/quest data. The single enumerator shared by the coverage tripwire
 * (`presentationPolicies.test.ts`) and the audit report (`npm run beats:audit`), so the two can never
 * disagree about what exists. MUST bucket exactly like the registry generator did (see policies.ts header) —
 * a bucketing change here without regenerating the registry reads as mass ghosts/missing.
 */
import type { QuestDef, RuneDef } from '@game/core';
import { ALL_CARDS } from './index';
import { EPIC_RUNES, RUNES } from './runes';
import { QUEST_DEFS } from './quests';

export interface SurfaceEntry {
  key: string;
  /** Content ids that produce this key (cards for factory keys; the rune/quest itself otherwise). */
  users: string[];
}

const walkKinds = (r: unknown): string[] => {
  const rw = r as { kind: string; rewards?: unknown[] };
  return rw.kind === 'multi' ? (rw.rewards ?? []).flatMap(walkKinds) : [rw.kind];
};

const runeKey = (r: RuneDef): string => {
  const kinds = walkKinds(r.reward);
  // CHOREOGRAPHER PR 1: `runeCoffers` / `runeShopkeep` fire at End of Turn (their card text says so, and
  // `applyEndOfTurn` is where they emit) but bucketed as `:recruit`, so the key gameplay emits didn't match
  // the key the registry classified. Phase must be TRUTHFUL — an emitter cannot stamp a phase-lie just to
  // find a registry row.
  if (kinds.includes('recurringEndOfTurn') || kinds.some((k) => /lapidary|crucibleChoir|eldersVoice|runeCoffers|runeShopkeep|lastingCadence|combatProwess|runeFiveBanners/i.test(k)) || (r.reward.kind === 'runeStrangeCaravan' && r.reward.endOfTurn)) return `rune:${r.id}:endOfTurn`;
  if (kinds.includes('combatFlag')) return `rune:${r.id}:combat`;
  if (kinds.every((k) => k === 'grant' || k === 'gildRandom' || k === 'gold' || k === 'discover')) return `rune:${r.id}:onAcquire`;
  return `rune:${r.id}:recruit`;
};

const questKey = (q: QuestDef): string => {
  const kinds = walkKinds(q.reward);
  if (kinds.includes('recurringEndOfTurn')) return `quest:${q.id}:endOfTurn`;
  if (kinds.includes('combatFlag')) return `quest:${q.id}:combat`;
  return `quest:${q.id}:onComplete`;
};

/**
 * CHOREOGRAPHER PR 1 — effect-name → owning registry key, for the RECURRING End-of-Turn effects.
 *
 * A recurring effect is stored on the run as a bare effect name ('runeLapidary', 'triggerLeftmostShout'),
 * so the End-of-Turn emitter knows WHAT fires but not WHO owns it — and it was guessing `kind: 'rune'` for
 * all of them, which mis-groups the quests. Derived from the same content walk that builds the surface, so
 * it can never drift from the registry keys (hand-written, it would rot the first time a rune moved).
 */
let recurringOwners: Map<string, { key: string; kind: 'rune' | 'quest'; id: string }> | null = null;

export function recurringEotOwner(effect: string): { key: string; kind: 'rune' | 'quest'; id: string } | undefined {
  if (!recurringOwners) {
    recurringOwners = new Map();
    const scan = (reward: unknown, kind: 'rune' | 'quest', id: string, key: string): void => {
      const rw = reward as { kind: string; effect?: string; rewards?: unknown[] };
      if (rw.kind === 'multi') { for (const r of rw.rewards ?? []) scan(r, kind, id, key); return; }
      if (rw.kind === 'recurringEndOfTurn' && rw.effect) recurringOwners!.set(rw.effect, { key, kind, id });
    };
    for (const r of [...RUNES, ...EPIC_RUNES]) scan(r.reward, 'rune', r.id, runeKey(r));
    for (const q of QUEST_DEFS) scan(q.reward, 'quest', q.id, questKey(q));
    // The flag-armed rune recurrences are stored as booleans (save compatibility) rather than as
    // `recurringEndOfTurn` rewards, so the walk above cannot see them — named here, and asserted against
    // the registry by the identity test. Five Banners joined on its 2026-09-23 End-of-Turn rework.
    for (const [effect, id] of [['runeLapidary', 'rune_lapidary'], ['runeCrucibleChoir', 'rune_crucible_choir'], ['runeFiveBanners', 'rune_five_banners'], ['runeEldersVoice', 'rune_elders_voice'], ['runeStrangeCaravan', 's6_rune_strange_caravan']] as const) {
      recurringOwners.set(effect, { key: `rune:${id}:endOfTurn`, kind: 'rune', id });
    }
  }
  return recurringOwners.get(effect);
}

/**
 * CHOREOGRAPHER PR 17 — a combat FLAG to the registry key of the rune/quest that owns it.
 *
 * When a rune/quest fires in combat it emits a `questTrigger`/`questComplete` carrying its `combatFlag` value
 * (e.g. `runeAttackingGems`) — a stable, gameplay-stamped identifier. That flag IS the identity; this resolves
 * it to the registry key the surface files that rune/quest under, so the combat adapter can stamp a real
 * `policyKey` instead of leaving the moment identity-less.
 *
 * Derived from the same content walk that builds the surface (exactly like `recurringEotOwner`), so the
 * resolved key can never drift from the classified one. Resolving here rather than in the simulator is
 * deliberate: the flag→key map needs content, and `@game/core` (where combat runs) cannot import content.
 */
let combatFlagOwners: Map<string, { key: string; kind: 'rune' | 'quest'; id: string }> | null = null;

export function combatFlagOwner(flag: string): { key: string; kind: 'rune' | 'quest'; id: string } | undefined {
  if (!combatFlagOwners) {
    combatFlagOwners = new Map();
    const scan = (reward: unknown, kind: 'rune' | 'quest', id: string, key: string): void => {
      const rw = reward as { kind: string; flag?: string; rewards?: unknown[] };
      if (rw.kind === 'multi') { for (const r of rw.rewards ?? []) scan(r, kind, id, key); return; }
      // A Season 1 rune fork (`s6_<base id>`) never takes a flag from its base: the base stays the flag's owner.
      if (rw.kind === 'combatFlag' && rw.flag && !(id.startsWith('s6_') && combatFlagOwners!.has(rw.flag))) combatFlagOwners!.set(rw.flag, { key, kind, id });
    };
    for (const r of [...RUNES, ...EPIC_RUNES]) scan(r.reward, 'rune', r.id, runeKey(r));
    for (const q of QUEST_DEFS) scan(q.reward, 'quest', q.id, questKey(q));
  }
  return combatFlagOwners.get(flag);
}

/**
 * CHOREOGRAPHER PR 15 — a rune/quest id to the registry key the SURFACE files it under.
 *
 * The emitter knows which rune or quest is paying out, but not which bucket the surface chose for it — and
 * guessing (`rune:<id>:onAcquire`) would produce an orphan identity for anything bucketed differently. Reusing
 * the same `runeKey`/`questKey` the surface uses is the only way the emitted key and the classified key can be
 * guaranteed to agree.
 */
export function surfaceKeyForRune(id: string): string | undefined {
  const rune = [...RUNES, ...EPIC_RUNES].find((r) => r.id === id);
  return rune ? runeKey(rune) : undefined;
}
export function surfaceKeyForQuest(id: string): string | undefined {
  const quest = QUEST_DEFS.find((q) => q.id === id);
  return quest ? questKey(quest) : undefined;
}

/**
 * CHOREOGRAPHER PR 7 — the DERIVED/SYSTEM manifest (blueprint §15.2).
 *
 * Not every automatic effect is a row in card/rune/quest data. Some are moments the ENGINE derives: a spell
 * banked last shop that pays out at Start of Combat, keyword grants held for the next fight, summons queued
 * for the coming combat. They have no `EffectDef` to enumerate, so the content walk cannot see them — and
 * because the surface is what the coverage tripwire checks, "cannot see them" meant they could never be
 * classified, never be emitted, and never show up as missing. That is precisely how Fleeting Vigor ended up
 * with no beat while the audit stayed green.
 *
 * Listing them explicitly makes them first-class: classified in the registry, emitted by gameplay, and
 * visible in the Beat Lab as real sources rather than as an unexplained EMPTY row.
 */
export const SYSTEM_SURFACE: SurfaceEntry[] = [
  { key: 'system:startOfCombat:fleetingVigor', users: ['fleeting-vigor'] },
  { key: 'system:startOfCombat:pendingKeywords', users: ['field-maneuvers', 'last-stand', 'executioners-edge'] },
  { key: 'system:startOfCombat:pendingImps', users: ['open-the-gates'] },
  // THE START OF COMBAT CAST BEAT (owner ask 2026-10-07): every next-combat spell, for whichever side banked it,
  // announces itself as the fight opens (core `bankedOpeners.ts`, the combat `bankedCast` event, stamped with this
  // key) and its effect lands behind it.
  { key: 'system:startOfCombat:bankedCast', users: ['fleetingvigor', 'fieldmaneuvers', 'laststand', 'executionersedge', 'openthegates', 'markedtarget', 'rallyoffensive', 'weaken', 'decoysigil', 'summoningbulwark', 'sp_solidground', 'sp_containmentrune', 'sp_stoleninitiative', 'bloodlust', 'sp_partingcry', 'sp_closedcasket', 'preemptive'] },
  // An End-of-Turn Discover that auto-resolves (Moira re-firing Black Belt Brian) grants its pick on this beat,
  // so it coalesces into the hand during End-of-Turn playback instead of at the combat hand-off.
  { key: 'system:eotDiscover:grant', users: ['blackbelt'] },
  // A WELDED rally (Better Bot's Mech Attack / Perfect Core's spell conjure) paying out inside a shop rally
  // (Rune of Lasting Cadence at End of Turn) — folded into the rallying minion's own beat.
  { key: 'system:shopRally:weld', users: ['better_bot', 'perfect_core'] },
  // A minion DESTROYED in the shop — the death, its Echo and any Rise, as one ritual on one beat. Not a card
  // factory: several cards reach the same shared destroy path (`destroyMinionInShop`), and the beat belongs to
  // the body that dies, not to the card that killed it.
  { key: 'system:destroy:shopDeath', users: ['graverobber', 'funeralonloan'] },
  // …and a RISING body's return, as its own beat AFTER the death/Echo beat (owner 2026-09-10: it read as rising
  // before its Echo when both shared one beat). Reached through the same destroy path.
  { key: 'system:destroy:shopRise', users: ['graverobber', 'funeralonloan', 'deathfibrillator'] },
  // One Echo repeat a SYLUS adds, as its own nested beat sourced on him (R-SYLUS-ECHO-AGAIN-01): opened inside whichever
  // beat fired the Echo, so it is the engine's moment, not a printed effect.
  { key: 'system:echoAgain:repeat', users: ['sylus'] },
  // Funeral on Loan's borrowed body ARRIVING and taking its slot — a beat of its own, so the board is seen
  // to hold it before the death beat takes it away again.
  { key: 'system:destroy:shopArrival', users: ['funeralonloan'] },
  // Set 3 batch 2 rune GRAFTS (`grantedEffects`) — no printed card carries these factories, so the scan above
  // cannot see them; the rune that grafts them is the user.
  { key: 'factory:onRiseSelfSummonToken:onRise', users: ['rune_endless_march'] },
  { key: 'factory:deathrattleEquipmentFreeNextTurn:onDeath', users: ['rune_last_tool'] },
  // Set 3 rune batch 3 (2026-09-25) grafts: Rune of Echoing Kobolds' Echo and Rune of Aggressive Golems' Rally.
  { key: 'factory:deathrattleGetRubies:onDeath', users: ['rune_echoing_kobolds'] },
  { key: 'factory:rallyGiveAttackToRight:onAttack', users: ['rune_aggressive_golems'] },
  // Ancients × the Auctioneer (War, 2026-09-26): the Rally a Pulse grafts, "Rally: trigger this minion's Shout".
  { key: 'factory:rallyTriggerOwnShout:onAttack', users: ['ancient_war_myra'] },
  // Ancients × Tradesman (War, 2026-10-02): the Rally every friendly minion carries, "Rally: gain 1 Gold next turn".
  { key: 'factory:rallyGoldNextTurn:onAttack', users: ['ancient_war_hermithank'] },
  // EQUIPMENT (owner handoff 2026-08-28): the grant as a body enters play / re-equips, and one beat per
  // Equipment TRIGGER (repeats included, each carrying its index).
  // One Shout repeat a DRAKKO adds, as its own nested beat sourced on him (R-DRAKKO-BEAT-01).
  { key: 'system:shoutAgain:repeat', users: ['drummer'] },
  { key: 'system:equipment:equip', users: ['e3_frank'] },
  { key: 'system:equipment:trigger', users: ['e3_frank'] },
  // Rune of Amplification's End-of-Turn beat (R-EOT-AMPLIFY-01, 2026-10-03): the rune itself is bucketed under
  // `recruit` by `runeKey`, but its End-of-Turn Amplify opens its OWN beat under this key — list it so the
  // emitted identity is a live surface key (classified, and not a registry ghost).
  { key: 'rune:rune_amplification:endOfTurn', users: ['rune_amplification'] },
  // Set 2 rune batch, Basic tribal (2026-11-13): Imp Legion's Echo graft on every friendly Imp.
  { key: 'factory:deathrattleDamageLowestEnemy:onDeath', users: ['rune_imp_legion'] },
  // NEXUS's Core (2026-12-26): what its Shards and Awakenings graft onto it (`sim/nexusCore.ts`), and Death's Echo.
  { key: 'factory:rallyBuffAdjacent:onAttack', users: ['shard_battle'] },
  { key: 'factory:scGiveStatsToAdjacent:startOfCombat', users: ['shard_giant'] },
  { key: 'factory:coreResonant:passive', users: ['nexuscore'] },
  { key: 'factory:coreGrave:passive', users: ['nexuscore'] },
  { key: 'factory:coreFollowsAttacks:passive', users: ['nexuscore'] },
  { key: 'factory:deathrattleGiveSelfAdjacent:onDeath', users: ['nexuscore'] },
];

/** Every presentation key the live content produces, with its producers. Deterministic order (sorted). */
export function presentationSurface(): SurfaceEntry[] {
  const map = new Map<string, Set<string>>();
  const add = (key: string, user: string): void => {
    (map.get(key) ?? map.set(key, new Set()).get(key)!).add(user);
  };
  for (const c of ALL_CARDS) {
    for (const e of [...c.effects, ...(c.chooseOne?.flatMap((o) => o.effects) ?? [])]) {
      add(`factory:${e.do}:${e.on}`, c.id);
    }
  }
  for (const r of [...RUNES, ...EPIC_RUNES]) add(runeKey(r), r.id);
  for (const q of QUEST_DEFS) add(questKey(q), q.id);
  for (const e of SYSTEM_SURFACE) for (const u of e.users) add(e.key, u);
  return [...map.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([key, users]) => ({ key, users: [...users].sort() }));
}
