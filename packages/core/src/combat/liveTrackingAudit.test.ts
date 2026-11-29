import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * THE LIVE-TRACKING TRIPWIRE (owner ask 2026-08-07: "is there a way to make sure EVERYTHING has real-time
 * combat tracking?").
 *
 * The structural answer: anything the UI shows in real time must ride the EVENT LOG — carry-backs land at
 * settle, so a `CombatResult.player*` field with no in-fight event is, by construction, something the player
 * watches jump after the fight instead of move during it.
 *
 * This test enumerates every `player*` carry-back declared on CombatResult and demands each one is either
 * (a) LIVE — named in the registry below with the event/narration that carries it mid-fight — or
 * (b) EXEMPT — named with a reason why real-time display is genuinely meaningless for it.
 *
 * Adding a carry-back without classifying it here fails CI. That converts "remember to add a tracker" from
 * discipline into machinery, the same move as the snapshot-fidelity diff and the rune-count tripwire.
 */

/** Carry-backs with a LIVE in-fight signal, and what carries them. */
const LIVE: Record<string, string> = {
  playerSpellsCast: "the 'spellcast' event → combatSpellCastPreview (Yirin's Attunement ticks live)",
  playerSpellEscalationGain: "the '<spell> improves +A/+H' sc narration → combatEscalationPreview → the …Live text accessors (liveSpellTextInCombat.test.ts)",
  playerSpellPower: "the '+A/+H Spell Power' sc narration → spellPower flourish + hand-spell pop, and combatBuffDelta's fold → combatSpellPowerPreview → the …Live text accessors, so the printed NUMBER moves too (2026-09-22: 'flourish only' was the whole of it before, and the card's value sat at its pre-combat figure for the fight)",
  playerHandGrants: "the 'toHand' event — the card flies to hand on the trigger beat",
  playerHandBuffs: "the 'handBuff' event — the hand card grows on the trigger beat (R-HAND-02; useCombatReplay.handBuffsShownThrough)",
  playerRubyMints: "the 'toHand'-style mint beat in the replay (each Ruby flies to hand on its trigger)",
  playerPermaBuffs: "the 'buff' events themselves — the stats move on the body as they land",
  playerPermaKeywords: "the keyword's own grant beat ('keyword' / 'shieldUp' / the pill on the body) — it shows on the body as it lands (R-ENGRAVE-03)",
  playerImpBuffGain: "the 'tribeAura' event — the board wash + Buffs-panel row tick",
  playerHoardGain: "Cindara's Hoard — each +2/+2 is a visible buff on the living Whelps as it lands, so the growth is watched in real time rather than reported at settle",
  playerUndeadAuraGain: "the 'tribeAura' event (Lantern channel)",
  playerUndeadBuyAtkGain: "the 'tribeAura' event (Undead Attack aura)",
  playerTavernBuyGain: "the '+N/+N Shop' sc narration (gainTavernBuy telegraphs per proc)",
  playerTavernBuyGainSources: 'the same narration — this is only the per-source SPLIT of playerTavernBuyGain (provenance ledger, R-PROV-01); the Reinvestment badge additionally ticks live off the summon delta',
  playerQuestTally: 'quest deltas replay live via setCombatQuestDelta',
  playerDamage: "the 'dmg'/'death' events — the health bar IS the tracker",
  playerDeathrattles: "the death/summon beats — each Echo resolving is its own display; Grim-style tallies tick via improve events",
  playerDeaths: "the 'death' events — every death is watched as it happens",
  playerRallies: "the 'Rally' sc narrations + attack beats — each rally plays out visibly",
  playerImpsSummoned: "the 'summon' events — every Imp arrives on screen",
  playerSummonBonus: "the 'improve' events — accrual counters tick on the badge mid-fight (2026-08-05 rune batch)",
  playerSpellProgress: "the 'spellcast' event + logSpellProgress — the live countdown ticks per cast",
  playerHpGrantBonus: "the 'improve' events (the Health twin of summonBonus)",
  playerAscendCount: "the 'improve' events — Ascend's counter ticks per proc",
  playerMinionQuests: "the 'minionQuestProgress' events (the absolute counter per tick) and 'minionQuestComplete': useCombatReplay folds them onto the unit, so the Quest minion's printed counter moves as it counts",
  playerBeastScaleProgress: "the 'improve' events — the scaler ticks on its badge",
  playerWildHuntGrown: "the 'buff' events — the growth lands on the body as it happens",
  playerBoardBuffGain: "the 'buff' events — visible stat changes on the board",
  playerCardBuffs: "the 'buff'/'tribeAura' beats — per-card-type gains bloom as they land",
  playerFodderBuffGain: "the 'tribeAura' event (Fodder channel)",
  playerMagneticBuffGain: "the 'tribeAura' event (Magnetic channel)",
  playerRubyBonusGain: "the '+A/+H Ruby Power' sc narration (same channel as playerRubyGain)",
  playerRubyGrants: "the mint beats — each granted Ruby flies to hand on its trigger",
  playerRubyGrantIds: "the mint beats — each random Ruby flies to hand (as its drawn type) on its trigger",
  playerSlaughterCopy: "the 'toHand' event on the kill beat — the copy flies to hand as you slaughter (Trophy); the plain copy is still conjured for real at settle",
  playerBeastBuyAtkGain: "the 'tribeAura' event (The Old Hunt's live aura pump)",
  playerBeastBuyHpGain: "the 'tribeAura' event (Pack Mentality's Health twin)",
  playerDamageMeters: "the 'dmg' events stamped with Han Gover as `source` — useCombatReplay sums them onto the seeded meter, so the N/40 step counter ticks per landed hit; the Ale itself flies to hand via 'toHand'",
  // Balance 9/23 (2026-09-23) — the cross-phase Shout tally's two carry-backs:
  playerShoutFires: "the 'shout' event — fireShout logs one per FIRE (Drakko repeats included, shoutFired.test.ts), and a parting cry is its own cast `sc` beat, so every counted Shout is watched as it happens, like playerRallies",
  playerShoutCarry: "R-REALTIME-03: every grant logs its own 'sc' line on the Shout's beat ('Your next spell: +1 cast', '+2/+1 Shop'), and the Crypt Broker card flies to hand as a live 'toHand'; settle only folds the run fields in once",
  playerShoutMeters: "the trip's payout rides the 'toHand' event on the Shout beat that trips it (the card flies to hand mid-fight); each advance is itself a visible Shout beat. The rune badge's N/3 NUMBER still catches up at settle (no threshold-rune combat key yet, flagged in the 2026-09-23 rune reworks A devlog)",
};

/** Carry-backs where a real-time display is genuinely meaningless or already impossible to observe. */
const EXEMPT: Record<string, string> = {
  playerDamageUncapped: 'not a carry-back at all: the run loop stamps the blow before the round cap AFTER the fight, for the post-fight damage formation to show (2026-09-28)',
  playerFirstKill: "Flash's claim is paid at settle — the kill itself already animates as an ordinary death, and there is nothing extra to show live for 'this was the first one'",
  playerLastKill: "ditto — 'the last one' is only knowable once the fight is over, so it cannot have a live surface",
  playerDiscoverCasts: 'the Discover MODAL cannot open mid-fight — queueing at settle is the whole design',
  playerNextShopBuff: 'its subject (the next shop) does not exist until the fight ends',
  playerStarformGain: 'its subject (the Starform, a Shop token) does not exist mid-fight: the sanctioned Starform deferral, it lands when the Shop opens (Set 3 design pass, 2026-09-27)',
  playerRightmostSlotBuff: 'its subject (the next shop right-most slot) does not exist until the fight ends (Right Hand Hank)',
  playerBeastialSwarmLevel: 'a run-persisted rune LEVEL (Beastial Swarm), not a board buff — no combat surface',
  playerPackcraftLevel: 'a run-persisted rune LEVEL (Packcraft) — the grant itself lands on each summon as its entry stats; the level is what the NEXT summon gets, shown on the rune badge',
  playerBonusGold: 'ditto — next-shop Gold has no live surface mid-fight',
  playerWardBreaks: "the Warden Ancients' Ward-break log (Fortune's next-turn Gold, as its text says; Genesis' running count) is stored at settle; each break already animates live as its own Ward-break beat",
  playerWardWindow: "Warden x Genesis' running break window, stored for the next fight; the copy it earns is granted LIVE mid-fight (a toHand at the 3rd break, R-REALTIME-01)",
  playerRises: "Risen x Fortune's Rise count, paid as next-turn Gold (as its text says); each Rise already animates live as its own reborn beat",
  playerSummonsMade: "Risen x Time's summon count, paid at the next Start of Turn (as its text says); each summon already animates live as its own summon beat",
  playerAncientPummelDealt: "Albus x War's lifetime hero-Pummel tally, stored for the next fight; the Strange Revisions it earns are granted LIVE mid-fight (a toHand on the crossing hit), and the power text folds in the replay's friendly damage so far (R-REALTIME-01)",
  playerAncientSpellImproved: "Hunch x Death's banked spell-improvement total for the power text; the spell power itself ticks live through the '+A/+H Spell Power' narration at the death that completed the Avenge, and the power text folds the replay's friendly deaths (R-REALTIME-01)",
  playerAncientClearanceStacks: "Frantic Frank x War's Clearance stacks, spent only in the Shop; each stack is gained LIVE mid-fight (a questTrigger per stack) and the power text folds the replay's stacks so far in (R-REALTIME-01)",
  playerAncientMaxGoldFires: "Nadja x Death's max-Gold Avenge fires, paid as max Gold at settle (a Shop resource with no combat surface); each fire already floats live as its own maxGold event at the death that paid it, and the power text folds the replay's friendly deaths (R-REALTIME-01)",
  playerAncientGildKept: "Cindy x War's list of Engraved bodies whose fight-only gild is kept, read only at settle to keep the Gilded flag; the gild itself already animates live as its own Start-of-Combat ascend beat",
  playerAncientGraves: "Underdweller x War's record of how each minion died (Attack, Health, keywords), read only by a later Soulkeeper pick in the Shop; each death already animates live as its own death beat",
  playerAncientAttackGoldTick: "Gorun x Fortune's running attack count, stored for the next fight; each Gold it earns pulses LIVE mid-fight (a questTrigger on the 5th attack) and the power text folds the replay's attacks so far in (R-REALTIME-01)",
  playerFreeRolls: 'ditto — rerolls are a shop-phase affordance',
  playerMaxGoldGain: 'max-Gold has no combat surface; the maxGold event exists for the replay log only',
  playerFodderGrants: 'queued into the next tavern — no combat surface',
  playerFodderSchedule: 'queued across future shops — no combat surface',
  playerHandSummoned: 'the summon itself IS the live display; the field only records removal for settle',
  playerBeastExtraGain: 'Elderhorn modes read live in-fight already; the field is the settle stack',
  playerAttacksFirst: 'a coin-flip RESULT for the next fight — nothing to track during this one',
  playerRallyDouble: "next-combat mod already spent by the time it could display — the doubled rally IS the display",
  playerSurvivorCardIds: 'bookkeeping for the end screen — the survivors are literally on screen',
  playerQuestEvents: 'the quest DELTAS are the live channel (playerQuestTally); this is the settle record',
  playerDeferredBattlecries: 'only SHOP_ONLY_SHOUTS (R-REALTIME-03): their target is the Shop row / Starform / Orbit, which does not exist mid-fight; each still logs its line on the beat',
  playerGuaranteedAttachments: 'a next-shop pity guarantee — no combat surface',
  playerNextTurnSpellCopies: 'next-turn hand grants — no combat surface',
};

describe('every CombatResult carry-back is classified: live-tracked or exempt', () => {
  const typesSrc = fs.readFileSync(path.join(__dirname, '..', 'types.ts'), 'utf-8');
  // Every `playerX?:` field declared on CombatResult. The interface is large; scanning declarations keeps
  // this in sync with reality rather than a hand-kept list of fields.
  const declared = [...typesSrc.matchAll(/^\s{2}(player[A-Za-z0-9]+)\??:/gm)].map((m) => m[1]!);

  it('the scan sees the interface (sanity)', () => {
    expect(declared.length).toBeGreaterThan(10);
    expect(declared).toContain('playerSpellsCast');
  });

  it('no carry-back is unclassified', () => {
    const unclassified = [...new Set(declared)].filter((f) => !(f in LIVE) && !(f in EXEMPT));
    expect(unclassified, [
      'New CombatResult carry-back(s) with NO live-tracking classification:',
      ...unclassified.map((f) => `  - ${f}`),
      'Either wire an in-fight event/narration + preview (see fxSpellsCastPreview for the pattern) and add it',
      'to LIVE, or add it to EXEMPT with the reason real-time display is meaningless for it.',
    ].join('\n')).toEqual([]);
  });

  it('nothing is classified twice, and nothing classified is imaginary', () => {
    const both = Object.keys(LIVE).filter((f) => f in EXEMPT);
    expect(both).toEqual([]);
    const ghosts = [...Object.keys(LIVE), ...Object.keys(EXEMPT)].filter((f) => !declared.includes(f));
    expect(ghosts, 'classified fields that no longer exist on CombatResult').toEqual([]);
  });
});
