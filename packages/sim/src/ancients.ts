import { canCopy, isEchoEffect } from '@game/core'; // what counts as an Echo (R-ECHO-WATCHER-01)
/**
 * ANCIENTS (proof of concept, owner rulings 2026-09-25) — a run-defining transformation of the HERO POWER.
 *
 * ── Scope ─────────────────────────────────────────────────────────────────────────────────────────────────────
 * Behind `RunState.ancientsEnabled` (any set; set by `enableAncients`). Nothing here runs unless that flag is on AND the
 * run carries an `ancients` block, so a run without them (and every replay and golden) is untouched: every hook below
 * returns before reading or writing anything when `state.ancients` is absent. The combat mods ride the run's side
 * state, so a snapshot of an Ancients board carries its Ancient into the seat it is served to.
 *
 * ── The loop ──────────────────────────────────────────────────────────────────────────────────────────────────
 *  1. THE METER FILLS (owner ruling 2, re-worded on the first playable: "it should fill the meter not deplete it"):
 *     it starts empty, every Shop refresh ADDS `refresh` (1, paid or free, no distinction), every combat fought ADDS
 *     `combat` (2), and it awakens when it reaches `cost` (16). All three are tuner values stamped on the run at
 *     creation, and `ANCIENT_METER_BY_HERO` is the per-hero override seam.
 *  2. AT FULL the Ancient awakens ONCE: the Shop pauses behind a Discover of 3 of the 6 Ancients, a seeded pick off a
 *     salted stream (never the run cursor, so the rest of the run's RNG is unaffected by when it awakens).
 *  3. THE PICK locks it for the run. Its effect is the PAIRING for the current hero: DATA in `ANCIENT_PAIRINGS`
 *     (Ancient × hero → text + effect primitives). A hero with no written pairing shows "Not written yet" and
 *     does nothing.
 *
 * ── The Duos heroes (R-ANCDUOS-01) ────────────────────────────────────────────────────────────────────────────
 * Priestess, Magician and Cindy only exist in a Duos game, and Ancients are not on in any Duos game players can reach: a Duos
 * run carries `ancients` only through `createVersusRun`'s `ancients` option, which the UI passes on a DEV or bench
 * build alone. Their pairings are written, tested and live-checked behind that seam (see the "DUOS HEROES" block at
 * the foot of this file). Nothing crosses to the teammate outside the pass channel: what a pairing gives the teammate
 * rides ON the passed card (`passBonds`, `passCopies`), so it lands exactly once, with the card, under the pass key.
 *
 * ── Ancient pass 1 (owner picks 2026-11-16, R-ANCPASS1-01..19) ─────────────────────────────────────────────────
 * Some pairings below were re-pointed by the owner's review; where a per-hero list further down still names the old
 * primitive, the data block is the truth. New / extended primitives and where they fire:
 *  · `eotTriggerLeftmostShout` `count` (Auctioneer × Bonds: 2) / `alsoSoc` (Drakko × Time: `ancientEdgeShouts.leftOnly`).
 *  · `avengeBuffTier7` `tiers`  Brackus × Death: Tiers 5 and 6 (`brackusBuffTier7` + `ancientBrackusAvenge.tiers`).
 *  · `socCopyTier7` `toHand`    Brackus × War: the Start-of-Combat copy also sends a plain copy to hand (live).
 *  · `tier7AllTypesRally`      Brackus × Bonds: `ancientSyncPass1` stamps `allTribes`, `RL` and Paragon's self Rally graft.
 *  · `socBuffPerGildedPlayed` `permanent`  Braum × War: `ancientSocBuffAll.permanent` (`permaGain`).
 *  · `socTripleNeutrals`       Braum × Bonds: `QuestCombatMods.ancientTripleNeutrals`, Start of Combat.
 *  · `twoCommissions`          Cassen × Time: a second slot (`AncientsState.cassenSecond`), Commission twice a turn.
 *  · `pummelSwapCharge` `perCombat`  Darah × War: Pummel (200), twice per fight.
 *  · `eotCastSpell`            Darah × Time: the `ancientDarahEotCopy` entry casts Lasso.
 *  · `pickSetlistStats`        Disco Dan × War: +20/+20 at the pick. `pickDiscoverTier7Locked` `nextTurn`: Genesis' lock
 *                              turns into a next-turn lock when Tier 6 is reached (`ancientSyncPass1`).
 *  · `drakkoAllTypes`          Drakko × Death (`ancientSyncPass1`). `shoutBuffsDrakkos` `improveEvery`: Bonds, everywhere.
 *  · `avengeTierMinion` `oncePerTurn`  Emerald Warden × Death (`ewAvengeWave`, `ancientGorrAvenge.limit`).
 *  · `spellsGrantShopSpell` `minTier`  Emissary × Genesis: Tier 3+ (`vgSpellPool`, `ancientSpellCountGrant.ids`).
 *
 * ── Where each primitive fires ────────────────────────────────────────────────────────────────────────────────
 *  · `powerTargetGainsKeywords`   the reducer's `gild` hero-power branch, after the gild (Death: Rebirth + Taunt).
 *  · `powerGivesCopiesInstead`    the same branch, INSTEAD of the gild (Genesis); the branch's `checkTriples`.
 *  · `sellGildedGetsPlainCopy`    `settleMinionSale`, the one chokepoint every sale walks (Fortune).
 *  · `friendlyDeathBuffsGilded`   SHOP: `afterShopDestroy`, the one chokepoint both shop-destroy paths walk;
 *                                 COMBAT: `QuestCombatMods.ancientWar`, an `onDeath` listener in `simulate`, with
 *                                 the gain recorded as `permaGain` so it carries back (War, cross-phase).
 *  · `socGildRightmost`           COMBAT: `QuestCombatMods.ancientTimeGild`, at Start of Combat (Time). The
 *                                 gild lives on the combat body only, so it reverts after the fight. Under Combat
 *                                 Prowess its End-of-Turn replay is a real, permanent Shop gild (`ancientSocShopReplays`).
 *  · `powerTargetsGilded`         the reducer's `gild` branch: an already-Gilded target is legal (Bonds).
 *  · `powerBuffPerGild`           the same branch, after the gild: the target gains +a/+h × the run's gild count
 *                                 (`AncientsState.gilds`, ticked by `noteGilded` in `gildMinion` + the triple).
 *
 *  WARDEN (Aegis, `grantWard`; owner pairings 2026-09-26):
 *  · `aegisDestroyGivesAttackAndWard`  the reducer's `grantWard` branch: the Aegis target is destroyed (a real
 *                                 shop death) and a RANDOM other friendly minion gains its Attack and Ward, preferring
 *                                 one without Ward. REPLACES the power (no +5 Attack to Warded minions). (Death)
 *  · `wardBreakGold`              `ancientAfterCombat` (settle): +gold next turn per FRIENDLY Ward that broke. (Fortune)
 *  · `aegisUpgradesWardToResilient`  the `grantWard` branch: an Aegis on a minion that ALREADY has Ward upgrades it
 *                                 to RESILIENT Ward (every Aegis, a standing rule; owner 2026-09-26). (War)
 *  · `wardBreaksGetCopy`          REAL-TIME (owner 2026-09-26): `QuestCombatMods.ancientWardCopy` carries the running
 *                                 break window into the fight; the moment the `every`th Ward breaks, a plain copy of
 *                                 one of those minions goes to hand mid-fight (a live `toHand`). `ancientAfterCombat`
 *                                 only stores the window the fight hands back. (Genesis)
 *  · `spellsGiveWardAttack`       REAL-TIME, every spell you cast (owner 2026-11-16): SHOP `ancientOnSpellCast` (permanent);
 *                                 COMBAT `QuestCombatMods.ancientSpellWardAttack` in `ctx.castSpell` (a combat buff).
 *                                 Each friendly minion with Ward right then gains +attack Attack. (Time)
 *  · `wardedGainBuffsWarded`      SHOP: `ancientBondsReact` at the reducer's per-action stat diff (+ an End-of-Turn
 *                                 pass so its grants land before the fight); COMBAT: `QuestCombatMods.ancientBonds`
 *                                 in `ctx.buff`. Its own grant never re-triggers it. (Bonds)
 *
 *  AUCTIONEER (`myra`, Pulse, `replayBattlecry`; owner pairings 2026-09-26):
 *  · `pulseRepeatThenDestroy`     the reducer's `replayBattlecry` branch: the Shout fires `1 + extra` times per Pulse,
 *                                 then the target is destroyed (a real shop death via `destroyMinionInShop`). (Death)
 *  · `shopShoutGold`              `fireBattlecryTriggered` (every SHOP Shout fire walks it): one running count
 *                                 (`AncientsState.shoutTick`, carried across turns); every `every`th fire banks +gold
 *                                 next turn, real time. Combat Shouts do not count (the text says Shop phase). (Fortune)
 *  · `pulseGrantsRallyShout`      the `replayBattlecry` branch, after the Shout: the target gains the Rally keyword and a
 *                                 grafted `rallyTriggerOwnShout` (`grantedEffects`, so it rides into combat, snapshots
 *                                 and replays). Once per minion: a second Pulse does not stack it. (War)
 *  · `pulseDiscoverShout`         the `replayBattlecry` branch REPLACED: untargeted, `cost` Gold (the pairing's `power`
 *                                 override), a Discover of a Shout minion at your tier or below. (Genesis)
 *  · `socTriggerEdgeShouts`       COMBAT: `QuestCombatMods.ancientEdgeShouts`, at Start of Combat. The power turns
 *                                 passive (the pairing's `power` override). (Time)
 *  · `shoutBuffsAdjacent`         SHOP: `fireBattlecryTriggered` (per fire, real time); COMBAT:
 *                                 `QuestCombatMods.ancientShoutAdjacent`, a `battlecryTriggered` listener. (Bonds)
 *
 *  LORD OF THE RISEN (`risen`, Undying, `grantReborn`; owner pairings 2026-09-26). Undying marks its target with
 *  `tempReborn`; the combat halves find that body by its run uid (`QuestCombatMods.ancientUndying.uids`, matched
 *  against each combat body's `sourceUid`), so nothing new rides the board card or a snapshot.
 *  · `undyingRegainsRise`         COMBAT: `ancientUndying.regainRise` in `killOrReborn`'s Rise branch: the Undying
 *                                 body regains Rise right after it returns, once per combat (a BLUE Rise). (Death)
 *  · `riseGold`                   COMBAT: `ancientCountRises` counts every friendly Rise (an `onRise` listener, the
 *                                 moment it happens); `ancientAfterCombat` banks +gold next turn per Rise. (Fortune)
 *  · `undyingReturnsDoubleAndAttacks` COMBAT: `ancientUndying.war` in the Rise branch: double Attack on the return,
 *                                 then an interrupting "attacks immediately" strike (R-ORD-05). A RED Rise. (War)
 *  · `summonsSummonExtra`         COMBAT: `ancientSummonExtra` in `placeSummon` (landed or overflowed) and on every
 *                                 Rise / Rebirth return (a copy without the returning keyword). (Genesis)
 *  · `sotBuffPerCombatSummon`     COMBAT counts (`ancientCountSummons`, at the summon-entry chokepoint); the next
 *                                 Start of Turn (`ancientStartOfTurn`) buffs the board per summon, permanently. (Time)
 *  · `riseTriggersAdjacentEcho`   COMBAT: `ancientRiseEcho`, an `onRise` listener (`triggerEcho`); SHOP: `fireOnRise`
 *                                 (`ancientOnShopRise`, the shop Echo ritual). (Bonds)
 *
 *  ALBUS (Empowerment, `empowerment`; owner pairings 2026-09-28). Empowerment = "Choose a Shop minion. Discover a
 *  minion from the tier above it for it to become." The pick REPLACES the Shop offer (`discoverIntoShopUid`), so
 *  "a minion discovered by Empowerment" is that new Shop offer (or the hand card, when the offer was gone by the
 *  time a queued pick resolved). `ancientOnEmpowerPick` is the one hook, called from `takeDiscoverPick`.
 *  · `empowerEchoGainsRise`       the pick, when it has an Echo, gains Rise (on the offer: baked in when bought). (Death)
 *  · `empowerFree`                the new Shop offer costs 0 Gold (`ShopCard.cost`, the set-price channel). (Fortune)
 *  · `pummelGrantsCards`          COMBAT: `QuestCombatMods.ancientPummel`, a HERO-level Pummel read at the keyword's
 *                                 own damage site (`noteDamageDealt`): every friendly landed hit, one lifetime tally
 *                                 (`AncientsState.pummelDealt`), once per combat, paid to hand mid-fight. (War)
 *  · `empowerCopyToHand`          the pick also sends a plain copy to hand; Empowerment costs 3 Gold (`power`). (Genesis)
 *  · `sotDiscoverTierAbove`       Empowerment turns passive (`power`); `ancientStartOfTurn` queues a Discover of a
 *                                 minion from the tier above your Shop tier, on its own Start of Turn beat. (Time)
 *  · `playParityBuff`             SHOP: `playCard` (the one "played from hand" chokepoint): playing an odd-tier minion
 *                                 gives your OTHER odd-tier minions +a/+h, even likewise. Combat has no play. (Bonds)
 *
 *  HUNCH (Rounded Spellbook, `roundedSpellbook`; owner pairings 2026-09-30). Rounded Spellbook = "Get a copy of the
 *  last spell you cast. Costs 2 Gold, reduced by 1 each turn." (once per turn; the price is `roundedSpellbookCostOf`).
 *  "A spell cast" for Genesis and Bonds is EVERY spell cast (a Shop spell, a Gift / Clue, a Ruby; never a reward
 *  token), the owner's "all spells count" rule (2026-09-18 / 09-23): the Shop's every-spell chokepoint is
 *  `noteSpellForCountRunes`, combat's is `ctx.castSpell` (one per cast repetition).
 *  · `avengeImproveSpells`        COMBAT: `QuestCombatMods.ancientAvengeSpells`, an Avenge (4) on the fight's friendly
 *                                 deaths that improves your spells +1/+1 (`grantSpellPower`, the Rune of Appraisal
 *                                 shape), on ONE running count across Shop and combat (`hunchDeaths`, carried in as
 *                                 `tick`; the Shop half is `ancientHunchShopDeath`, owner 2026-11-16). (Death)
 *  · `spellbookMaxGold`           the reducer's `roundedSpellbook` branch: each use also gives +1 max Gold, permanently
 *                                 (`maxGoldBonus`, the Gold Font channel). (Fortune)
 *  · `shopSpellsCastExtraInCombat` COMBAT: `QuestCombatMods.ancientSpellCastExtra`, Runebloom Matriarch's
 *                                 `spellCastRepsFor` channel seeded for the whole fight. (War)
 *  · `spellsRechargeSpellbook`    every `every`th spell cast (a running count since the pick, across turns and phases)
 *                                 recharges Rounded Spellbook and sets its price to 1 Gold (never raising it). Shop:
 *                                 `ancientOnSpellCast`; combat casts count at settle (`ancientAfterCombat`). (Genesis)
 *  · `spellbookCastsTwice`        the `roundedSpellbook` branch stamps each copy `castMult: 2` ("casts twice"). (Time)
 *  · `spellCastBuffsEdges`        SHOP: `ancientOnSpellCast` (every spell, real time); COMBAT:
 *                                 `QuestCombatMods.ancientSpellEdges` in `ctx.castSpell`. (Bonds)
 *  FRANTIC FRANK (Clearance, `clearance`; owner pairings 2026-09-30). Clearance = "Refresh the Shop. Its minions cost 2
 *  Gold this turn." Its 2 Gold rides the refreshed offers' own `cost`; on an Ancients run each stamped offer also
 *  carries `ShopCard.clearance`, and a minion bought from one carries `BoardCard.clearanceBuy` (a "Clearance minion").
 *  · `clearanceDestroyFirstFree`  the reducer's `clearance` branch: the Clearance offers are stamped 0 Gold
 *                                 (`clearanceFree`) until the first is bought (`ancientOnClearanceBuy` re-prices the
 *                                 rest to 2), then the left-most board minion is destroyed (a real shop death). (Death)
 *  · `clearanceSellValue`         `sellValueOf`: a Clearance minion sells for `gold` (every sale path reads it). (Fortune)
 *  · `avengeClearanceStack`       COMBAT: `QuestCombatMods.ancientClearanceStacks`, an Avenge (N) on the avenge bus
 *                                 (Rune of Fury doubles it); each fire is a stack, live (a `questTrigger`), carried back
 *                                 to `AncientsState.clearanceStacks`. SHOP: a spent Clearance fires again on a stack. (War)
 *  · `clearanceTopTribe`          the `clearance` branch's refresh draws only your most common type
 *                                 (`AncientsState.rollTribe`, read by `rollShopRow`); Clearance costs 3 (`power`). (Genesis)
 *  · `firstBuysCost`              Clearance is passive (`power`); `offerBuyPrice` caps the first N minion buys each
 *                                 turn at `price` (`ancientTimePrice`, counted by `ancientNoteMinionBuy`). (Time)
 *  · `clearanceSaleGivesStats`    `settleMinionSale` (`ancientOnSale`): a sold Clearance minion's current stats go to
 *                                 a random friendly board minion, real time. (Bonds)
 *  XEROX (Copy Machine, `copyMachine`; owner pairings 2026-10-02). Copy Machine = "Summon an exact copy of a friendly
 *  minion. Needs a free board slot. Once per game." "A copy" means Copy Machine's EXACT copy everywhere but Time, whose copy is PLAIN (`exactBoardCopy`
 *  in the Shop: current stats, buffs, keywords, gilding, counters; combat: the body's current stats + Ward / Rise, the
 *  Mirror March `copyStats` path), never a pool body.
 *  · `avengeCopyTopAttack`        a hero Avenge (N) on ONE running count of friendly deaths across BOTH phases
 *                                 (`AncientsState.xeroxDeaths`, the Rune of Body Counting meter shape): SHOP deaths tick it
 *                                 at `fireOnFriendDeath` (`ancientXeroxShopDeath`); COMBAT carries it in
 *                                 (`QuestCombatMods.ancientXeroxAvenge`) and settle adds the fight's deaths. Each Nth death
 *                                 summons a copy of your highest-Attack living minion (ties: left-most). Full board: nothing.
 *                                 Rune of Fury fires the combat half again (every hero Avenge's rule). (Death)
 *  · `pairsGoldNextTurn`          a virtual recurring End-of-Turn entry (`ancientXeroxPairs`): +gold next turn per PAIR on
 *                                 the board (two minions of the same card, Gilded or not; floor(n / 2) per card). (Fortune)
 *  · `socCopyTopHealth`           COMBAT: `QuestCombatMods.ancientXeroxSoc`, Start of Combat: summon a copy of your
 *                                 highest-Health living minion (ties: left-most), room permitting. (War)
 *  · `copyMachineExtraCharge`     the pick banks `charges` more Copy Machine uses (`AncientsState.xeroxCharges`); the
 *                                 reducer's `chargeUse` spends one once the once-per-game use is gone. (Genesis)
 *  · `sotCopyToHand`              `ancientStartOfTurn`: a PLAIN copy of a random board minion to hand (seeded), its own Start
 *                                 of Turn beat. Empty board / full hand: nothing. (Time)
 *  · `copyMachineBonds`           Copy Machine binds the copy and its original (`AncientsState.xeroxBond`). A stat GAIN on
 *                                 either is gained by the other, real time: SHOP through `addBuff` (`stampXeroxBond`, the
 *                                 Sable Soulbind hook); COMBAT through `ctx.buff` (`QuestCombatMods.ancientXeroxBond`,
 *                                 matched on `sourceUid`). One hop (guarded). The bond breaks for good when either end is
 *                                 consumed into a triple, sold, destroyed in the Shop, or otherwise leaves the run. (Bonds)
 *  TRADESMAN (`hermithank`, Frugal, PASSIVE; owner pairings 2026-10-02). "A Refresh" = the reducer's `refreshTavern`
 *  with `hold` off (paid, free, a power's), the same refresh the meter counts; never the turn-start roll.
 *  · `avengeFreeRefresh`          a hero Avenge (N) on ONE running count across BOTH phases (`tradesDeaths`, the Xerox
 *                                 Death shape): SHOP at `fireOnFriendDeath` (`ancientTradesShopDeath`); COMBAT through
 *                                 `QuestCombatMods.ancientRefreshAvenge` (`grantFreeRolls`, the free-roll carry-back). (Death)
 *  · `buyNextRefreshFree`         the reducer's minion-buy paths (`ancientTradesBuy`) bank ONE free Refresh into
 *                                 `RunState.freeRolls` per Shop (`tradesBuyBankedThisShop`, reset by every new Shop roll,
 *                                 owner 2026-12-02). The pre-2026-12-02 pending flag (`tradesNextRefreshFree`) is only read
 *                                 for saves that still carry it. (Fortune)
 *  · `minionsRallyGold`           a graft on every friendly minion (`applyRuneGrafts` in the Shop, `ancientRallyGold` for
 *                                 combat summons): "Rally: gain N Gold next turn" (`rallyGoldNextTurn`). (War)
 *  · `refreshesCastSpell`         `ancientAfterRefresh`: every Nth Refresh casts the spell through `castSpell`. (Genesis)
 *  · `eotUpgradeDiscount`         a virtual recurring End-of-Turn entry (`ancientTradesUpgrade`): the FINAL upgrade price −N,
 *                                 Frugal's +1 included, down to 0 (`cutUpgradeCost` + `tradesSurchargeOff`). (Time)
 *  · `refreshUpgradeDiscount`     `ancientAfterRefresh`: every Refresh, the same −N on the final price. (Bonds)
 *  SOREN (Reclaim, `resummon`; owner pairings 2026-10-02). Reclaim = "Choose a friendly minion. At the start of combat,
 *  destroy it and resummon a copy when there is room." (free, once per turn). The Shop half MARKS the minion
 *  (`BoardCard.resummon`); combat's Start-of-Combat loop destroys it as a true death (its Echo fires) and queues an
 *  exact copy that returns the moment its side has room. The combat halves ride `QuestCombatMods.ancientReclaim`.
 *  · `reclaimEchoExtra`           COMBAT: the Echo Reclaim's destroy triggers fires `extra` more times, through
 *                                 `playerEchoExtras` (the shared Echo-multiplier fold), so Echo watchers hear each. (Death)
 *  · `reclaimInShop`              the reducer's `resummon` branch: no mark; the target is destroyed in the Shop phase
 *                                 right away (`destroyMinionInShop`, the shared Shop destroy: its Echo fires, Rise /
 *                                 Rebirth / Open Grave apply as for every other Shop destroy) and the use gains `gold`.
 *                                 No copy returns (owner 2026-11-17). (Fortune)
 *  · `reclaimGainImproves`        COMBAT: each returned copy gains +X/+X, a combat buff (Engraved keeps it); X starts at
 *                                 `amount` and `ancientStartOfTurn` improves it by `amount` (`AncientsState.sorenWarGain`). (War)
 *  · `reclaimCopyLocked`          the `resummon` branch, after the mark: a plain copy of the target to hand, locked for
 *                                 `turns` turns (`lockedUntilWave`, Hourglass Reserve's lock). Hand full: none. (Genesis)
 *  · `reclaimSummonsTwice`        COMBAT: the Reclaimed body is resummoned `copies` times, each waiting for room. (Time)
 *  · `reclaimBondsAdjacent`       COMBAT: when a returned copy lands, its living neighbours gain its Attack, a combat buff. (Bonds)
 *  ROBIN (Spoils, `sellGold`, PASSIVE; owner pairings 2026-10-02). Spoils = "For each minion you sell, gain 1 Gold next
 *  turn." A Spoils count is ONE sale: every sale banks it, the manual sale and the spell sales alike (`settleMinionSale`,
 *  Fodder Treatment, Feed the Alpha), and all three call `ancientOnRobinSale` (via recruit's `bankSpoils`), so the
 *  sale-keyed pairings below hear every sale exactly once. Sales only happen in the Shop.
 *  · `avengeGrantCard`            Gildmaster's Death primitive, reused (owner 2026-11-16): Avenge (3), a Buddy Buddy to
 *                                 hand. One running count across the Shop and combat; mid-fight it is a live `toHand`. (Death)
 *  · `sellsGrantFreeRefresh`      every `every`th sale (one running count since the pick, `robinSales`) banks a free
 *                                 Refresh (`RunState.freeRolls`) right then. (Fortune)
 *  · `saleBuffsLeftmost`          every sale: the left-most board minion (after the sale) gains +a/+h, permanently. (War)
 *  · `sellsGetCopy`               every `every`th sale (`robinWindow`, the sold cardIds since the last payout): a plain copy
 *                                 of a random one of them (seeded), hand first, the board when the hand is full. (Genesis)
 *  · `eotMaxGold`                 a virtual recurring End-of-Turn entry (`ancientRobinMaxGold`): +gold max Gold,
 *                                 permanently (`maxGoldBonus`, the Gold Font / Shop License channel; no cap). (Time)
 *  · `saleDiscountsTribe`         every sale marks the sold minion's type(s) (`robinBonds`); the next minion of a marked
 *                                 type you buy costs at most `price` (`offerBuyPrice`), and the buy spends that mark. (Bonds)
 *  RE-PETE (Second Hand, `secondHand`, PASSIVE; owner pairings 2026-10-02). Second Hand = "At the end of every 3rd turn,
 *  get a plain copy of the left-most card in your hand." It resolves in the reducer's End-of-Turn tail (turns 3, 6, 9,
 *  ...), a conjured plain copy (no pool take), Rune of Wishbone adding copies. Its shape hooks are read there:
 *  `ancientSecondHandEvery` (the cadence), `ancientSecondHandSources` (what it copies), `ancientSecondHandExact` (how it
 *  copies) and `ancientAfterSecondHand` (what the copies gain).
 *  · `combatLastDeathCopy`        COMBAT: `QuestCombatMods.ancientLastDeathCopy`: the avenge bus remembers the side's
 *                                 last friendly death; when the fight ends, a plain copy of it flies to hand
 *                                 (`grantToHand`, a live `toHand`). No death: nothing. (Death)
 *  · `buysDiscoverLocked`         every `every`th card bought (one running count since the pick, spells included,
 *                                 `repeteBuys`): a Discover of those cards (spells offered too, owner 2026-10-02), the
 *                                 pick locked in hand for `turns` turns (`lockedUntilWave`). (Fortune)
 *  · `duplicatePlayBuffsOthers`   SHOP: `ancientOnPlay` (the one played-from-hand chokepoint): playing a minion while you
 *                                 control another minion of the same card gives your OTHER minions +a/+h, permanently.
 *                                 Combat has no play. (War)
 *  · `secondHandExact`            Second Hand makes EXACT copies (`exactBoardCopy`). (Genesis)
 *  · `secondHandEvery`            Second Hand triggers every `turns` turns instead of every 3. (Time)
 *  · `discoverImprovesSpells`     every Discover pick taken (`ancientOnDiscoverAny`, from the reducer's `takeDiscoverPick`,
 *                                 the one pick chokepoint: a Shop, End-of-Turn or after-combat Discover) improves your
 *                                 spells +a/+h (`spellBonus`, the spell-power channel). (Bonds)
 *  GORR (Four Peat, `fourPeat`, PASSIVE; owner pairings 2026-10-02). Four Peat = "When you buy 3 minions in a turn, get a
 *  plain copy of one of them at random." Every pairing below hears buys through `ancientOnBuy` (the reducer's post-buy
 *  block, every buy path once), which keeps the per-turn log of minions bought (`gorrBuys`, the bodied buys of the last
 *  two turns) and the per-turn minion-buy count (`gorrMinionBuys`, the Starform included) while Ancients are on, so buys
 *  made before the pick count. "Get a copy" is a PLAIN copy to hand (hand full: none).
 *  · `avengeCopyLastTurnBuy`      a hero Avenge (N) on ONE running count of friendly deaths across the Shop
 *                                 (`ancientGorrShopDeath` at `fireOnFriendDeath`) and combat (`QuestCombatMods.
 *                                 ancientGorrAvenge`, real time): each fire, a plain copy of a random minion bought LAST
 *                                 turn (wave - 1). None bought: nothing. (Death)
 *  · `firstMinionFree`            the first minion bought each turn is free: `offerBuyPrice`'s `freeBuy` (the Freedom rift /
 *                                 First Pick marker, so the UI coin and the bots read it), only while no minion has been
 *                                 bought this turn. (Fortune)
 *  · `pummelCopyWarband`          COMBAT: `QuestCombatMods.ancientPummelCopy`, a HERO-level Pummel on Albus' tally
 *                                 (lifetime, `pummelDealt`), repeating: every multiple crossed sends a plain copy of a
 *                                 random living friendly minion to hand, mid-fight. (War)
 *  · `firstBuyExtraCopy`          the first minion bought each turn also gives a plain copy to hand. (Genesis)
 *  · `eotCopyThisTurnBuy`         a virtual recurring End-of-Turn entry (`ancientGorrEotCopy`): a plain copy of a random
 *                                 minion bought this turn. None bought: nothing. (Time)
 *  · `buysBuffImproves`           every `every`th card bought (a running count, spells included, `gorrBondsWindow`): the
 *                                 MINIONS among those buys gain +X/+X permanently wherever they are now (hand or board;
 *                                 a spell, the Starform, or a body that left gets nothing); X starts at `amount` and
 *                                 improves by `amount` per payout (`gorrBondsGain`). (Bonds)
 *  BRAUM (hero id `bram`, Investment, `investment`, 1 Gold; owner pairings 2026-10-06). Investment = "Invest 1 Gold.
 *  After investing 4, get a random Gilded minion, then reset." (once per turn; the bank is `RunState.bramInvested`). The
 *  reducer's `investment` branch reads the shape hooks (`ancientInvestmentPassive`, `ancientInvestmentTime`,
 *  `ancientInvestmentDiscovers`). "A random Gilded minion" is Investment's own payout everywhere (`bramGildedPayout`: the
 *  run's buyable minions up to your Shop tier, conjured to hand and gilded; a full hand gets none).
 *  · `deathsGetGildedMinion`      Investment turns passive (`power`). ONE running count of friendly deaths across BOTH
 *                                 phases (`bramDeaths`, the Rune of Body Counting meter shape: "When N friendly minions
 *                                 die" is NOT an Avenge, so Rune of Fury does not repeat it). SHOP: `fireOnFriendDeath`
 *                                 (`ancientBramShopDeath`); COMBAT: `QuestCombatMods.ancientBramDeaths` (carried in, a
 *                                 live random minion `toHand` whose index rides `ShoutCarry.handGilds`, so settle gilds
 *                                 it), and settle adds the fight's deaths. Every Nth death pays, repeating. (Death)
 *  · `tripleRewardGold`           Investment costs 0 (`power`; it still banks one count per use, 4 to pay out). Every
 *                                 Triple Reward you GET (`grantGoldenDiscover`, the one chokepoint every triple / Keshi /
 *                                 fortress reward walks; Corrupted Tome's extras each count) gains `gold` Gold right then
 *                                 (`ancientOnTripleReward`). A reward the hand cap drops pays nothing. (Fortune)
 *  · `socBuffPerGildedPlayed`     COMBAT: `QuestCombatMods.ancientSocBuffAll`, Start of Combat: every friendly minion gains
 *                                 +a/+h x the Gilded minions PLAYED from hand this game (`bramGildedPlays`, ticked at
 *                                 `playCard` via `ancientOnPlay` while Ancients are on, whatever is picked), a combat
 *                                 buff. Plays only happen in the Shop. (War)
 *  · `investmentDiscoverCurrentTier` the payout is a Discover of a Gilded minion of EXACTLY your current Shop tier
 *                                 (`queueDiscover` golden + exactTier) instead of a random one; the bank is unchanged. (Genesis)
 *  · `investmentDiscoverTierCopies` Investment is replaced (`power`: once per game, still 1 Gold): Discover a minion of
 *                                 Tier `tier`. The pick is remembered (`bramTimeCardId`, marked by `bramTimePending` until
 *                                 `ancientOnDiscoverPick`); every Start of Turn after (`ancientStartOfTurn`, its own beat)
 *                                 gets a plain copy of it to hand. Hand full: none that turn. (Time)
 *  · `gildedPlayBuffsAll`         SHOP: `ancientOnPlay`: playing a Gilded minion from hand gives every board minion (the
 *                                 played one included) +a/+h, permanently, in real time. Combat has no play. (Bonds)
 *  AYSE (hero id `cia`, Lucky Seat, `luckySeat`, PASSIVE; owner pairings 2026-10-06). Lucky Seat = "Buy 3 Enchanted cards
 *  for a reward." Each Shop roll may mark an offer Enchanted (`ShopCard.enchanted`, `rollCiaEnchants`); buying one ticks
 *  `ciaEnchantedBought`, and the 3rd pays the queued suit (`ciaBuyEnchanted`, every buy path, the spell slot included).
 *  "Completing" / "triggering" Lucky Seat is that 3rd buy. The buy-keyed pairings hear every Enchanted buy through ONE
 *  hook, `ancientOnEnchantedBuy`, in the reducer's post-buy block (after the bought card has landed), which keeps the
 *  per-turn count (`ayseBuys`) and the cycle's purchases (`ayseWindow`) while Ancients are on, whatever is picked.
 *  · `echoAlwaysEnchanted`        every Shop offer with an **Echo** wears the Enchanted mark: `ancientSyncEchoEnchants` at
 *                                 the reducer's every-action boundary, so every path that puts an offer in the Shop (a
 *                                 refresh, a Discover into the Shop, a Restock, a frozen carry-over) is covered. (Death)
 *  · `enchantedCost`              an Enchanted offer costs at most `price`: minions through `offerBuyPrice`'s caps
 *                                 (`ancientEnchantedPrice`), spells through the extra cut `ancientEnchantedSpellCut` on
 *                                 both spell buy paths (and the coins / bots that read them). Discounts apply on top. (Fortune)
 *  · `enchantedBuyBuffImproves`   each Enchanted MINION bought gains +X/+X permanently (the body as it landed, a triple's
 *                                 golden included); X starts at `amount` and improves by `amount` per trigger (`ayseWarGain`). (War)
 *  · `luckySeatCopyPurchased`     completing Lucky Seat gets a plain copy of a random MINION among that cycle's Enchanted
 *                                 buys (`ayseWindow`; spells / the Starform never), hand first. Once per Lucky Seat
 *                                 trigger (Rune of Wishbone: one more, re-rolled). (Genesis)
 *  · `eotBuffPerEnchantedBuy`     a virtual recurring End-of-Turn entry (`ancientAyseTime`): your minions gain +a/+h per
 *                                 Enchanted card bought this turn (`ayseBuys`), one itemized step per card. (Time)
 *  · `luckySeatBuffsEdges`        each Lucky Seat trigger: your left-most and right-most minions gain +a/+h, permanently
 *                                 (once when they are the same minion; Rune of Wishbone fires it again). (Bonds)
 *  DARAH (Swap, `displace`; owner pairings 2026-10-06). Swap = "Swap a friendly minion with a random minion in the Shop."
 *  (free, once per turn). It resolves in the reducer's `displace` branch through `swapWithTavern` (shared with the
 *  Displacement spell, which NONE of these pairings hear: they are Swap's). Two hooks wrap it: `ancientBeforeSwap` (the
 *  friendly minion is still on the board) and `ancientAfterSwap` (the incoming minion is on the board, the friendly one
 *  is the HELD Shop offer, found by `swapFxBoardUid` / `swapFxShopUid`). A failed swap discards the whole action, so
 *  nothing a hook did survives it.
 *  · `swapEchoFirst`              `ancientBeforeSwap`: a friendly minion with an Echo fires it (the Shop Echo ritual,
 *                                 `fireShopEchoOf`: Echo multipliers and the Echo tally apply) before it leaves. (Death)
 *  · `swapFree`                   `ancientAfterSwap` stamps the held offer `ShopCard.swapFree`; `offerBuyPrice` (the
 *                                 reducer's held re-buy and the UI coin) reads it as the buy-back BASE, the effect's
 *                                 `price` (2 Gold since owner 2026-11-19, was 0), never above the flat buy-back; the
 *                                 rule-based discounts then apply on top (R-SWAP-BUY-01). (Fortune)
 *  · `pummelSwapCharge`           COMBAT: `QuestCombatMods.ancientPummelCharge`, a HERO-level Pummel on Albus' lifetime
 *                                 tally (`pummelDealt`), once per combat: the payout is a `questTrigger` with
 *                                 `ANCIENT_SWAP_CHARGE_FLAG` (live), banked at settle into `AncientsState.darahCharges`.
 *                                 The reducer's `swapChargeUse` spends one once the turn's own Swap is gone. (War)
 *  · `swapCopyIncoming`           `ancientAfterSwap`: a plain copy of the minion Swap brought in, hand first, the board
 *                                 when the hand is full (`grantMinionToHandOrBoard`; the branch's `checkTriples`). (Genesis)
 *  · `eotCopySwapped`             `ancientAfterSwap` records the LAST minion sent to the Shop this turn (`darahSwapped`);
 *                                 a virtual recurring End-of-Turn entry (`ancientDarahEotCopy`) gives a plain copy of it
 *                                 to hand. Hand full, or no Swap this turn: nothing. (Time, retired primitive)
 *  · `eotCastSpell` / `sotCastSpell` End of Turn (the `ancientDarahEotCopy` entry) and Start of Turn
 *                                 (`darahStartOfTurn`, its own beat) cast the spell (Lasso) from the hero power. (Time)
 *  · `swapExchangeStats`          `ancientAfterSwap`: the incoming minion gains the outgoing minion's stats and the
 *                                 outgoing (held) body gains the incoming's, both read before either gain. (Bonds)
 *  NADJA (Goldspring, `gainMaxMana`, 3 Gold, untargeted; owner pairings 2026-10-06). Goldspring = "Gain 1 maximum Gold."
 *  ("max Gold" is `maxGoldBonus` everywhere below: the Gold Font / Shop License channel, above the natural 10, NO cap.)
 *  · `avengeMaxGold`              Goldspring turns passive (`power`). A hero Avenge (N) on ONE running count of friendly
 *                                 deaths across BOTH phases (`nadjaDeaths`, the Gorr / Xerox Death shape): SHOP deaths tick it
 *                                 at `fireOnFriendDeath` (`ancientNadjaShopDeath`, +gold max Gold right then); COMBAT carries
 *                                 it in (`QuestCombatMods.ancientMaxGoldAvenge`, a `maxGold` event per fire, Rune of Fury
 *                                 repeats) and the fires come home as `CombatCarryBacks.ancientMaxGoldFires`, paid at settle
 *                                 (`ancientAfterCombat`). (Death)
 *  · (Fortune)                    no primitive: the pairing's `power` override alone (`cost: 2`, `usesPerTurn: 2`, Fibbsy's
 *                                 per-turn budget, `heroUsesThisTurn`). Each use still gives its own +1 max Gold.
 *  · `socRallyPerGoldSpent`       COMBAT: `QuestCombatMods.ancientSocRally`, Start of Combat: the left-most living minion
 *                                 gains Rally and a grafted `rallyBuff` (+attack x the Gold spent in the Shop turn that just
 *                                 ended, `goldSpentThisTurn`, the Baby Gastrid read; every friendly minion, itself included;
 *                                 `fixed`: a Gilded body gives the same). Combat body only: it is gone after the fight. (War)
 *  · `goldspringGrantsMinion`     the reducer's `gainMaxMana` branch, after the +max Gold: `count` random minions (the run's
 *                                 pool, your Shop tier or lower, your types: Haven Drake's pick) to hand, per Goldspring
 *                                 fire (Rune of Wishbone / Empowerment repeat it with the Gold). (Genesis)
 *  · `eotMaxGold`                 Robin's Time primitive, reused: Goldspring turns passive (`power`) and the virtual
 *                                 recurring End-of-Turn entry (`ancientRobinMaxGold`) gives +gold max Gold. (Time)
 *  · `spendGoldBuffsRandom`       the reducer's `spendGold` (THE Gold-spend chokepoint: buys, Refreshes, upgrades, hero
 *                                 powers, runes): every spend of 1+ Gold (one transaction, never per Gold; Rune of Bulk
 *                                 Order's un-`per` rule) gives `count` random board minions +a/+h, permanently. (Bonds)
 *  BRACKUS (Summit, `summitLock`, PASSIVE; owner pairings 2026-10-06). Summit = "At the start of the game, Discover a Tier
 *  7 minion. It is locked until you spend 70 Gold." The lock is the pick's `lockedUntilGoldSpent` read against the run's
 *  cumulative `goldSpent`, which only the reducer's `spendGold` moves: that is the one Gold-spent chokepoint, and it calls
 *  `ancientOnGoldSpent`. "A Tier 7 minion" is any minion whose card is Tier 7 (Gilded or not, the Summit pick or not).
 *  · `avengeBuffTier7`            a hero Avenge (N) on ONE running count of friendly deaths across the Shop
 *                                 (`ancientBrackusShopDeath` at `fireOnFriendDeath`) and combat (`QuestCombatMods.
 *                                 ancientBrackusAvenge`, real time). Each fire gives EVERY Tier 7 minion +a/+h,
 *                                 permanently: the board, the hand AND the Shop offers (owner: "this works in
 *                                 hand/shop"). In combat the living Tier 7 bodies gain it live (`permaGain` carries it
 *                                 home) and each fire pulses a `questTrigger` that settle counts to pay the hand and the
 *                                 Shop. Rune of Fury fires it again. (Death)
 *  · `goldSpentDiscoverTier7`     every `every` Gold spent (one running count since the pick, `brackusGold`): a Discover
 *                                 of a Tier 7 minion (`exactTier: 7`, honoured with no rift). Repeats. (Fortune)
 *  · `socCopyTier7`               COMBAT: `QuestCombatMods.ancientSummitCopy`, Start of Combat: an exact copy of your
 *                                 left-most living Tier 7 minion (Xerox's `xeroxCopy`), right away when there is room,
 *                                 else queued until a slot opens (flushed beside Reclaim's queue). None: nothing. (War)
 *  · `summitGildTier7`            at the pick: a Summit pick still locked has `addLock` Gold added to its lock, and
 *                                 Gilds the moment it unlocks; an unlocked (or missing) one Gilds after `after` more
 *                                 Gold spent. Once (`brackusGildAt`, checked in `ancientOnGoldSpent`). The target is
 *                                 the Summit pick, else another non-Gilded Tier 7 you hold; holding none, you get a
 *                                 Gilded copy of the Summit pick instead ("grants"). (Genesis)
 *  · `discoverTier7InTurns`       at the pick: `brackusTimeWave = wave + turns`; that Start of Turn
 *                                 (`ancientStartOfTurn`) queues one Tier 7 Discover on its own beat. Once. (Time)
 *  · `playBuffsTier7PerTier`      the reducer's `play` case, right after the cards-played meter (`ancientOnCardPlayed`,
 *                                 once per real play: minions, spells and Rubies): your OTHER Tier 7 minions (board and
 *                                 hand) gain +a/+h per tier of the played card, permanently. Combat has no play. (Bonds)
 *
 *  THE 2026-10-09 BATCH (owner pairings 2026-10-09). Every hero Avenge below (Rayse 4, Cassen 5, Gildmaster 17) is ONE
 *  running count of friendly deaths across the Shop AND combat (owner ruling, the Xerox / Gorr / Nadja / Brackus shape):
 *  SHOP deaths tick it at `fireOnFriendDeath` (`ancientHeroAvengeShopDeath`); COMBAT carries it in and settle adds the
 *  fight's deaths. Rune of Fury fires the combat half again (every hero Avenge's rule).
 *  RAYSE (Empowering Vines, `empoweringVines`, PASSIVE: "Minions summoned in combat gain +2/+3 and Taunt").
 *  · `avengeSummonSprout`         each fire summons a Sprout (`RAYSE_SPROUT_ID`, a neutral token) at the current size, then
 *                                 the size grows +1/+1 (`AncientsState.rayseSproutSize`). SHOP: onto the board as a summon
 *                                 (full board: an overflow); COMBAT: `QuestCombatMods.ancientSproutAvenge`, a real combat
 *                                 summon, so Vines' +2/+3 and Taunt land on it. (Death)
 *  · `summonGainPerGoldSpent`     a summon gains +attack x the Gold spent this turn: SHOP at the `onSummon` chokepoint
 *                                 (`ancientOnShopSummon`, permanent); COMBAT through Robin's `ancientSummonGain` (frozen
 *                                 for the fight: the Shop turn that just ended), a combat buff. (Fortune)
 *  · `firstSummonsAttack`         COMBAT: `QuestCombatMods.ancientSummonsAttack`, the first N summons each fight attack
 *                                 immediately (the R-ORD-05 queue). (War)
 *  · `summonsSummonExtra` + limit COMBAT: Risen's Genesis with a budget (`ancientSummonExtraLimit`): only the first N
 *                                 summons each fight make their extra copy. A Rise / Rebirth return counts. `needsRoom`
 *                                 (owner 2026-11-16, `ancientSummonExtraNeedsRoom`): a summon makes its copy only when
 *                                 its side has a free slot, and one with no room does not spend the budget. (Genesis)
 *  · `eotVinesImproves`           a virtual recurring End-of-Turn entry (the `ancientRayseEotRise` key, kept): Empowering
 *                                 Vines' grant improves +a/+h, permanently (`AncientsState.rayseVinesBonus`, folded
 *                                 into the Hatchery channel by `ancientVinesBonus`). (Time)
 *  · `summonBuffsOthers`          COMBAT: `QuestCombatMods.ancientSummonBuffOthers` at the summon-entry chokepoint: N other
 *                                 random friendly minions gain +a/+h, a combat buff. (Bonds)
 *  CASSEN (Commission, `commission`). The owner's rework (2026-11-16): Shed / House / Bridge / Castle (Zeppelin from
 *  Tier 6), three offered, never the one started last. Commissions resolve in the reducer (`payCommission`), which reads
 *  `commissionDelayOf`, `ancientCommissionReps` and `ancientAfterCommission`.
 *  · `avengeAdvanceCommission`    each fire: the running commission lands 1 turn sooner. SHOP: right then, and a
 *                                 commission that is now due pays at once (the reducer's action boundary,
 *                                 `ancientCommissionDueNow`); COMBAT: `QuestCombatMods.ancientAvengePulse`, counted at
 *                                 settle. No commission running: nothing. (Death)
 *  · `commissionFreeRefreshes`    each payout also banks N free Refreshes (`freeRolls`). (Fortune)
 *  · `commissionBuffsBoard`       each payout: your board minions gain +a/+h, permanently. (War)
 *  · `commissionGrantsTierMinion` each payout: a random minion of your current Shop tier to hand. (Genesis)
 *  · `commissionDelay`            every commission (a running one too, at the pick) is due next turn. (Time)
 *  · `commissionPaysTwice`        the payout runs twice. (Bonds)
 *  DRAKKO (Drumline, `quest`, PASSIVE: "After you buy 5 Shout minions, get Drakko").
 *  · `drakkoRetype`               at the pick: the run's Drakkos (`drummer`) become Undead / Beast through
 *                                 `RunState.cardTribes` (the Rune of Drakko channel). Drakko has no printed type, so these
 *                                 REPLACE it; a Rune of Drakko still adds Dragon / Spirit on top. (Death)
 *  · `shoutMinionsDiscount`       `offerBuyPrice`: a Shout minion costs N Gold less (floor 0). (Fortune)
 *  · `socBuffPerShout`            COMBAT: `QuestCombatMods.ancientSocRandomBuffs`: 1 + the Shouts fired this turn
 *                                 (`shoutFiresThisTurn`, Drakko repeats included) steps, each a random minion. (War)
 *  · `drumlineRepeats`            Drumline completes up to N times, each needing one Shout buy fewer (6, 5, 4):
 *                                 `ancientDrumlineNeed` / `ancientDrumlineComplete`, read by the reducer's quest buy. (Genesis)
 *  · `eotTriggerLeftmostShout`    a virtual recurring End-of-Turn entry (`ancientDrakkoEotShout`): `replayBattlecry` on
 *                                 the left-most Shout minion (Echoing Roar's rule). (Time)
 *  · `shoutBuffsDrakkos`          every Shout FIRE: your Drakkos gain +a/+h, permanently. SHOP: `ancientOnShopShout`;
 *                                 COMBAT: `QuestCombatMods.ancientShoutBuffsCard` (`permaGain`). (Bonds)
 *  FLASH (First or Last, `firstOrLast`, 1 Gold). Combat halves ride `QuestCombatMods.ancientFlash`.
 *  · `flashSecondKill`            with First or Last armed, the 2nd enemy minion killed is also copied, live. (Death)
 *  · (Fortune)                    no primitive: the pairing's `power` override (`cost: 0`).
 *  · `pummelEnemyCopy`            a hero Pummel (N) on Albus' lifetime tally, once per combat: a copy of a random living
 *                                 enemy minion, live. (War)
 *  · `flashCopies`                First or Last's claim grants N copies (times Rune of Wishbone's). (Genesis)
 *  · `socEnemyCopy`               COMBAT, Start of Combat: a copy of a random enemy minion, live. (Time)
 *  · `flashExactCopies`           every Flash copy is EXACT (`ShoutCarry.handExact`: stats, keywords, Gilded). (Bonds)
 *  GILDMASTER (Gildcrafter, `gildcrafter`, 3 Gold, 3 uses per game).
 *  · `avengeGrantCard` + `carry`  "When 17 friendly minions die, get a Goldcrafter" (owner 2026-11-19,
 *                                 R-ANCIENT-CARRYOVER-01: was Avenge (17)). The CARRY-OVER kind, Braum × Death's counter:
 *                                 `gildDeaths` is one running count across the Shop and every fight (never reset), each
 *                                 Nth death a `goldcrafter` to hand. SHOP: right then; COMBAT: Gorr's `ancientGorrAvenge`
 *                                 with `carry` (the tick carried in counts, a live `toHand`), settle adding the fight's
 *                                 deaths. Rune of Fury does not repeat it (not an Avenge). (Death)
 *  · `tripleRewardGold`           Braum's Fortune primitive, reused: every Triple Reward also gains N Gold. (Fortune)
 *  · `pummelPowerUse`             a hero Pummel (N), once per combat (Darah's `ancientPummelCharge`, own flag): +1 to
 *                                 Gildcrafter's whole-game use budget (`powerOverride.maxUses`). (War)
 *  · `tripleRewardTwice`          EVERY Triple Reward triggers twice (`grantGoldenDiscover`, guarded). (Genesis)
 *  · `sotGildRandom`              Gildcrafter turns passive; Start of Turn gilds a random non-Gilded board minion. (Time)
 *  · `gildedPlayBuffsGilded`      playing a Gilded minion: your Gilded minions gain +a/+h, then again once per Gilded
 *                                 minion this game (`AncientsState.gilds`), each its own step. (Bonds)
 *
 *  THE 2026-11-10 BATCH B (owner pairings 2026-11-10): Kindness, Merrin, Emissary, Emerald Warden. Every hero Avenge
 *  below (Merrin 3, Emissary 4, Emerald Warden 6) is the 2026-10-09 shape: ONE running count across the Shop
 *  (`ancientHeroAvengeShopDeath`) and combat, Rune of Fury repeating the combat half. "A random Shop spell" is Pocket
 *  Magic's own pool everywhere (`runSpells`, your Shop tier or lower); "a random minion of your Tier" is Vanguard's
 *  (the run's buyable minions of EXACTLY your Shop tier). The three End-of-Turn pairings share ONE virtual recurring
 *  entry (`ancientBatchBEot`, run by `ancientRunBatchBEot`).
 *  KINDNESS (Great Presence, `greatPresence`, PASSIVE: "Discover a Gift every 4 turns."). It resolves in the reducer's
 *  Start-of-Turn block (turns 4, 8, 12, ...), which reads `ancientGreatPresenceSpec` and `ancientAfterGreatPresence`.
 *  · `greatPresenceGrantsCard`    each Great Presence also sends `count` x `cardId` to hand, on the same Start-of-Turn
 *                                 beat (Death: Grave Invitation; War: Champion's Regalia). Hand full: none.
 *  · `pickGetCard` (count 2)      Quillen's War primitive, reused: at the pick, 2 Royal Allowances. Once. (Fortune)
 *  · `greatPresencePicks`         Great Presence's Discover lets you pick `picks` of the Gifts offered: after a pick the
 *                                 reducer's `discover` case reopens the offer with the rest (`ancientDiscoverPicksAgain`,
 *                                 the Discover tagged `kindnessGenesis`). (Genesis)
 *  · `eotRandomShopSpells`        End of Turn: `count` random Shop spells to hand. Great Presence is unchanged. (Time)
 *  · `giftsCastOnAdjacent`        the reducer's Gift play branch: a Gift cast on a BOARD minion is also cast on one
 *                                 minion next to it (`ancientGiftAdjacent`: a random neighbour, seeded, chosen before
 *                                 the cast), right after each cast on its target. It is the same cast: no second spell
 *                                 is counted. Combat has no Gift cast. (Bonds)
 *  MERRIN (Pocket Magic, `pocketMagic`, 1 Gold, untargeted: "Get a random Shop spell.").
 *  · `avengeRandomShopSpell`      each fire: a random Shop spell to hand. SHOP: right then; COMBAT: Gorr's
 *                                 `ancientGorrAvenge` over the pool's ids (a live `toHand`). (Death)
 *  · (Fortune)                    no primitive: the pairing's `power` override (`cost: 0`, `usesPerTurn: 2`).
 *  · `pocketMagicCastMult`        the reducer's `pocketMagic` branch stamps each spell it made `castMult` (Hunch's
 *                                 Time channel: a from-hand cast multiplier, R-MULT-06). (War)
 *  · `pocketMagicDiscovers`       the `pocketMagic` branch REPLACED: a Discover of a Shop spell. (Genesis)
 *  · `spellsRechargePower`        every `every`th spell cast (a running count since the pick, every phase) recharges
 *                                 the hero power. Shop: `ancientOnSpellCast`; combat casts count at settle. (Time)
 *  · `spellCastBuffsEachType`     every spell cast: one friendly minion of each type gains +a/+h (United Front's
 *                                 selection, `bannerRecipientsOf`). SHOP: `ancientOnSpellCast`, permanent; COMBAT:
 *                                 `QuestCombatMods.ancientSpellBanners` in `ctx.castSpell`, a combat buff. (Bonds)
 *  EMISSARY (`vale`, United Front, `unitedFront`, PASSIVE: "Start of Combat: give a friendly minion of each type +1/+1
 *  for every spell cast this game."). United Front has ONE entry point per phase: combat's `fireUnitedFront` (simulate)
 *  and the Shop's `fireShopUnitedFront` (recruit), which reads `ancientUnitedFrontShape`. A Shop fire is a Shop buff:
 *  permanent. The combat halves ride `QuestCombatMods.ancientFrontShape`.
 *  · `avengeUnitedFront`          each fire is a full United Front. SHOP: `fireShopUnitedFront` right then (permanent);
 *                                 COMBAT: `ancientFrontShape.avenge`, at the live spell count (a combat buff). (Death)
 *  · `firstShopSpellFree`         the first Shop spell bought each turn costs 0: `ancientEnchantedSpellCut` (the cut both
 *                                 spell buy paths, the coins and the bots already read), counted by the run's own
 *                                 `shopSpellBuys` (`shopSpellsBoughtThisTurn`, ticked on every run; Scrollz reads
 *                                 the same count). (Fortune)
 *  · `unitedFrontReps`            United Front fires `times` times, each its own trigger (both phases). (War)
 *  · `spellsGrantShopSpell`       every `every`th spell cast (a running count since the pick): a random Shop spell to
 *                                 hand. SHOP: `ancientOnSpellCast`; COMBAT: `QuestCombatMods.ancientSpellCountGrant`
 *                                 in `ctx.castSpell`, real time. (Genesis)
 *  · `unitedFrontAtEndOfTurn`     no Start of Combat fire (`questCombatMods` leaves `unitedFront` out); the End-of-Turn
 *                                 entry runs `fireShopUnitedFront`, a permanent Shop buff. (Time)
 *  · `unitedFrontHitsAll`         every friendly minion collects instead of one of each type (both phases). (Bonds)
 *  EMERALD WARDEN (Vanguard, `vanguard`, PASSIVE: "When you tier up, get a random minion from the new tier.").
 *  · `avengeTierMinion`           each fire: a random minion of your Tier to hand. SHOP: right then; COMBAT: Gorr's
 *                                 `ancientGorrAvenge` over the tier's ids (a live `toHand`). (Death)
 *  · `tierMinionsCost`            `offerBuyPrice`'s caps (`ancientTierPrice`): a minion of your Shop tier costs at most
 *                                 `price` Gold. (Fortune)
 *  · `vanguardActive`             at Shop tier `tier`+, Vanguard is ALSO a button: untargeted, `cost` Gold, once per
 *                                 turn. The shape is stamped on `powerOverride` by `ancientSyncVanguard` (the pick and
 *                                 the reducer's every-action boundary), so below that tier the power stays passive.
 *                                 The reducer's `vanguard` branch runs `ancientVanguardActivate`: `castSpell` (War:
 *                                 Waking Rift through `castSpell`), `discoverTier7` (Genesis) or `topTribeMinion`
 *                                 (Bonds: Quillen's Time pick). The tier-up grant is unchanged. (War / Genesis / Bonds)
 *  · `eotTierMinion`              End of Turn: a random minion of your Tier to hand. (Time)
 *  FIBBSY AND TIFF (owner 2026-12-29, R-ANCFIBBSY-01..06 / R-ANCTIFF-01..06), un-archived with these pairings:
 *  · `avengeGrantCard` `count`    Fibbsy × Death: a Ruby card is minted (`mintRubies` / combat `grantRubies`), `count` per fire.
 *  · `attacksCastRuby`            COMBAT: Gorun's `ancientAttackGold` meter with `ruby`: every Nth attack casts a permanent Ruby on
 *                                 the attacker (`playRubyOn`). The tally is carried between fights. (War)
 *  · `rubyWealthGets`             the reducer's Ruby Wealth: `special` Special Rubies, then `plain` Rubies. (Genesis)
 *  · `eotRubyEachMinion`          the `ancientBatchBEot` recurring entry: one Ruby cast per board minion. (Time)
 *  · `rubiesCastOnAdjacent`       the reducer's hand Ruby branch (`ancientRubyAdjacent`), board row or Shop row. (Bonds)
 *  · `tamerStartsAt`              `dragonTamerCostOf`'s starting price. (Fortune)
 *  · `socBuffTribePerPlayed`      Braum's `ancientSocBuffAll`, Dragons only, x `dragonsPlayed` (counted from the run's start). (War)
 *  · `tamerExtraCopyLocked`       `ancientAfterDiscoverTaken` on the 'dragonTamer' Discover origin; hand full: none. (Genesis)
 *  · `sotDiscoverTribeOfTier`     its own Start-of-Turn beat; Dragon Tamer is passive (`power`). (Time)
 *  · `tribePlayBuffsOthers`       `ancientOnPlay`. (Bonds)
 *  RUNESMITH, GUARDIAN, HARLAN AND ODELLE (owner 2026-12-29, R-ANCRUNESMITH / R-ANCGUARDIAN / R-ANCHARLAN / R-ANCODELLE -01..06),
 *  "BATCH D" below. "For each rune you own" is `runesOwned` (a doubled rune counts twice), read live.
 *  · `socTriggerLeftmostEcho`     COMBAT: `QuestCombatMods.ancientSocEcho`. Runesmith × Death.
 *  · `eotGoldPerRune`, `eotBannersPerRune`, `eotTakeTopTierOffer`, `eotExhibition`   the `ancientBatchBEot` recurring entry.
 *  · `socBuffPerRune`             Braum's `ancientSocBuffAll`, x runes. (Runesmith × War)
 *  · `thirdRuneDiscoverGilded`    `ancientSyncPass1`, at the action boundary where the rune count reaches it, once a game.
 *  · `sotShopSpellPerRune`, `sotFreeRefreshPerRune`   their own Start-of-Turn beats.
 *  · `playBuffsTypePerRune`       `ancientOnPlay`. (Runesmith × Bonds)
 *  · `avengeGiveWard`             `ancientHeroAvengeShopDeath`; COMBAT: `QuestCombatMods.ancientWardAvenge`. (Guardian × Death)
 *  · `firstBuysCost` `perRune`    Frank × Time's price cap, one buy a turn per rune. (Guardian × Fortune)
 *  · `socBuffLeftmostPerRune`     COMBAT: `QuestCombatMods.ancientSocLeftmost`. (Guardian × War)
 *  · `pickDiscoverTier7EpicLock`  the pick; the card's `lockedUntilEpicRune`, opened by `ancientSyncPass1`. (Guardian × Genesis)
 *  · `avengeBuyoutDiscount`       `ancientHeroAvengeShopDeath`; COMBAT: `ancientAvengePulse`, counted at settle. (Harlan × Death)
 *  · `buyoutStartsAt`             `buyoutCostOf`'s starting price. (Harlan × Fortune)
 *  · `buyoutBuffsPerCard`, `buyoutCopiesTopTier`   `ancientAfterBuyout`; `buyoutTopTribeShop`: `ancientBuyoutRefresh`.
 *  · `exhibition...`              `runExhibition`, the one Exhibition (a play, or Time's End of Turn). (Odelle)
 *
 *  THE 2026-11-10 BATCH A (owner pairings 2026-11-10). Its hero Avenges (Rascal 4, Gambler 4, Flint 4) are the 2026-10-09
 *  shape: ONE running count across the Shop (`batchAShopDeath`, called from `ancientHeroAvengeShopDeath`) and combat.
 *  RASCAL (`baggerben`, All In, `allIn`: "Gain 1 Gold, plus 2 for every turn since you last used this.", 2 uses a game).
 *  · `avengeAllInGold`            All In gains a use (`power.maxUses`). Each fire adds `gold` to All In's NEXT payout
 *                                 (`rascalPot`, read by `allInPayoutOf`, cleared when All In pays). COMBAT: Cassen's
 *                                 `ancientAvengePulse`, counted at settle. (Death)
 *  · `allInGrowth`                All In gains a use and grows `perTurn` MORE per turn (`allInPayoutOf`). (Fortune)
 *  · `allInBuffPerGold`           the reducer's `allIn` branch (`ancientAfterAllIn`): your minions gain +a/+h per Gold
 *                                 paid, permanently. (War)
 *  · `spendTriggersTwice`         `applyGoldSpent` (recruit): every "when you spend Gold" minion fires `reps` times per
 *                                 threshold it crosses (`ancientSpendRepeats`). (Genesis)
 *  · `sotGainGold`                All In turns passive (`power`); `ancientStartOfTurn` gains the Gold on its own beat. (Time)
 *  · `allInTurnDiscount`          `ancientAfterAllIn`: for the rest of that turn, Shop minions cost `minion` less and
 *                                 Shop spells `spell` less (the Gift channels `minionCostOffTurn` / `spellCostOffTurn`,
 *                                 cleared at the turn's flip). Once per turn (`rascalDiscountWave`). (Bonds)
 *  GAMBLER (Dice, `dice`, 1 Gold: "Roll a die: gain that much Gold. This power then locks for that many turns.").
 *  · `avengeReduceDiceLock`       each fire ends the lock `turns` sooner (`heroDiceLockUntil`). SHOP: right then; COMBAT:
 *                                 `ancientAvengePulse`, counted at settle. Not locked: nothing. (Death)
 *  · `diceRollTwo`                the reducer's `dice` branch draws a second die: the Gold is both, the lock the lower. (Fortune)
 *  · `diceBuffPerPip`             `ancientAfterDice`: your minions gain +a/+h per pip, permanently. (War)
 *  · `diceCastsGamble`            `ancientAfterDice` casts the spell (`castSpell`) with the roll handed in
 *                                 (`forcedGambleRoll`, read by `spellGambleTierPull`: no die is drawn). (Genesis)
 *  · `lockedFirstMinionDiscount`  `offerBuyPrice`: while the lock runs, the turn's first minion costs `gold` less. (Time)
 *  · `diceDiscoverTier`           `ancientAfterDice`: a Discover of a minion of exactly the rolled Tier. (Bonds)
 *  PETE (Contrabanana, `contraband`, PASSIVE: "Every 2 Refreshes, your 2 right-most Shop minions are from the tier above
 *  your Shop tier."). A "Contrabanana minion" is that offer (`ShopCard.banana`, stamped by `ancientOnContraband`).
 *  · `avengeFreeRefresh`          Tradesman's Death primitive, reused. (Death)
 *  · `contrabandBuyFreeRefresh`   the reducer's post-buy block (`ancientOnBananaBuy`): a free Refresh. (Fortune)
 *  · `contrabandKeyword`          `ancientOnContraband`: the offer gains a random keyword it lacks (`ShopCard.keywords`). (War)
 *  · `pickGetCard` + `indyEvery`  an Indy at the pick; `ancientIndyEvery` is the Refreshes every Indy needs (the
 *                                 `onShopRefreshAddToShop` meter, the card text and the counter all read it). (Genesis)
 *  · `eotElevateFrozenShop`       a virtual recurring End-of-Turn entry (`ancientPeteElevate`): `elevateShop` on a frozen
 *                                 Shop's minions, never past the top tier. (Time)
 *  · `contrabandTopTribe`         `upgradeRightmostOffer`'s pool, narrowed to your most common type. (Bonds)
 *  FOREMAN FLINT (Company Rate, `companyRate`, PASSIVE: "Dwarves cost 2 Gold."). `batchAOnBuy` keeps the Dwarf tallies
 *  (`flintDwarfBuys` this turn, `flintDwarvesBought` this game) while Ancients are on, whatever is picked.
 *  · `avengeGrantTribeMinion`     each fire: a random Dwarf (your Shop tier or lower) to hand. COMBAT: Gorr's
 *                                 `ancientGorrAvenge` over the Dwarf pool (a live `toHand`). (Death)
 *  · `firstTribeBuyFree`          `offerBuyPrice`'s `freeBuy` (the shared one-freebie marker), for the turn's first Dwarf. (Fortune)
 *  · `socBuffTribePerBought`      COMBAT: Braum's `ancientSocBuffAll`, narrowed to Dwarves (`tribe`). (War)
 *  · `firstRefreshTribe`          the `roll` branch (`ancientFirstRefreshTribe`): the turn's first Refresh draws only
 *                                 Dwarves (`rollTribe`, Frank × Genesis' channel). (Genesis)
 *  · `eotBuffPerTribeBuy`         Ayse's virtual End-of-Turn entry (`ancientAyseTime`), counting Dwarves bought. (Time)
 *  · `tribeBuyBuffsOthers`        `batchAOnBuy`: your OTHER board Dwarves gain +a/+h, permanently. (Bonds)
 *  JUGGLER (Carnival Coin, `baldgecoin`, PASSIVE: "Every 3 minions you buy, get a Carnival Coin.").
 *  · `avengeGrantCard`            Gildmaster's Death primitive, reused, with the Coin. (Death)
 *  · `coinGold`                   `castSpell`'s Gold step: a Carnival Coin gives `gold`. (Fortune)
 *  · `coinCastImproves`           `castSpell` (`ancientOnCoinCast`) banks +a/+h per Coin cast (`jugglerCoinBonus`);
 *                                 `spellBuffAll` adds it to the Coin's buff. Coins are only cast from hand (Shop). (War)
 *  · `coinEvery`                  the reducer's `jugglerBuy` cadence (`ancientCoinNeed`). (Genesis)
 *  · `firstBuysGrantCoin`         `batchAOnBuy`: the turn's first N minion buys each also give a Coin. (Time)
 *  · `topTribeBuyCountsTwice`     `jugglerBuy` (`ancientCoinBuyCount`): a minion of your most common type counts twice. (Bonds)
 *
 *  THE 2026-11-10 BATCH C (owner pairings 2026-11-10). Its hooks live in the file's last section.
 *  UNDERDWELLER (Soulkeeper, `soulkeeper`, 2 Gold: "Discover a minion that died last combat, from either side"). The
 *  reducer's `soulkeeper` branch opens the Discover directly and marks it (`ancientMarkSoulkeeperDiscover`, tag
 *  `'soulkeeper'`); a "Soulkeeper minion" is that Discover's pick.
 *  · `soulkeeperEchoGainsRise`    `ancientOnDiscoverTaken`: a pick with an Echo gains Rise, permanently. (Death)
 *  · (Fortune)                    no primitive: the pairing's `power` override (`cost: 0`).
 *  · `soulkeeperKeepsStats`       COMBAT records every true death, both sides, as the body died
 *                                 (`QuestCombatMods.ancientGraves` -> `CombatResult.playerAncientGraves`, kept on
 *                                 `lastCombat`); `ancientOnDiscoverTaken` gives the pick the first matching grave's
 *                                 Attack, Health and keywords. (War)
 *  · `soulkeeperExtraCopy`        `ancientAfterDiscoverTaken` (after the pick lands): a plain copy of a random option
 *                                 not picked. (Genesis)
 *  · `afterCombatFirstFoeCopy`    COMBAT: `QuestCombatMods.ancientFirstFoeDeathCopy`: the first true enemy death is
 *                                 remembered and comes home as a plain copy when the fight ends (a live `toHand`). (Time)
 *  · `copyOfControlledBuffImproves` the reducer's action boundary (`ancientOnCardsGained`, every action, the settle
 *                                 included): a minion that arrived in hand and shares its card with a board minion
 *                                 gives both +X/+X, then X improves (`AncientsState.underBondsGain`). (Bonds)
 *  MEMBRANCE (Memory, `memory`, 1 Gold: "Refresh the Shop with plain copies of your last opponent's board"). The
 *  reducer's `memory` branch calls `ancientOnMemoryOffers` on the offers it builds; each is a "Memory minion"
 *  (`ShopCard.memory`, Ancients runs only).
 *  · `memoryEchoGainsRise`        `ancientOnMemoryOffers`: an Echo offer carries Rise (baked in when bought). (Death)
 *  · `memoryPrice`                `ancientOnMemoryOffers`: the offer's own `cost` (the Clearance channel). (Fortune)
 *  · `memoryExact`                `ancientOnMemoryOffers`: the offer carries the opponent minion's start-of-combat
 *                                 stats (`addOfferBuff`), keywords and Gilded flag, at `price`. (War)
 *  · `memoryFirstBuyCopy`         `ancientOnBuy` (`from.memory`): the first Memory buy each turn (`memoryBuys`) also
 *                                 gives a plain copy to hand. (Genesis)
 *  · `sotCopyLastFoe`             `ancientStartOfTurn`: a plain copy of a random minion of the last opponent's opening
 *                                 board, its own beat. (Time)
 *  · `buyControlledBuffsGilded`   `ancientOnBuy` (`from.controlled`, read off the board BEFORE the buy): every Gilded
 *                                 board minion gains +a/+h, permanently. (Bonds)
 *  GORUN (Blade Mastery, `bladeMastery`, PASSIVE: "When your minions attack, give them +3 Attack. Improves every 8
 *  attacks"). Blade Mastery lives in `simulate` (the attack block; `bladeGrantOf` is its one grant expression).
 *  · `deathGivesAttack`           COMBAT: `QuestCombatMods.ancientDeathGivesAttack` in `deathWatchers` (every death
 *                                 path, a Rise death included), a combat buff on a random living friend; SHOP:
 *                                 `ancientOnShopDeath`, permanent. (Death)
 *  · `attacksGold`                COMBAT: `QuestCombatMods.ancientAttackGold` beside Blade Mastery's grant: one
 *                                 running count (`gorunAttacks`, carried in and back), every Nth attack banks Gold for
 *                                 the next Shop (`bonusGold`) and pulses `ANCIENT_ATTACK_GOLD_FLAG`. (Fortune)
 *  · `bladeMasteryHealth`         COMBAT: `QuestCombatMods.ancientBladeHealth`, read at Blade Mastery's grant. (War)
 *  · `socWardFlurry`              COMBAT: `QuestCombatMods.ancientSocWardFlurry`, Start of Combat. (Genesis)
 *  · `socBladeMastery`            COMBAT: `QuestCombatMods.ancientSocBlade`, Start of Combat: `bladeGrantOf` on every
 *                                 living friend; no attack counted. (Time)
 *  · `bladeMasteryBonds`          COMBAT: `QuestCombatMods.ancientBladeBonds` at Blade Mastery's grant: the previous
 *                                 attacker's own grant is carried to the next attacker (never a carried one). (Bonds)
 *  MIMIC (Mimicry, `mimic`, PASSIVE: "At the start of every turn, Discover a hero power to wield this turn"). Mimic's
 *  pairings are ALWAYS ON (`ancientPairingHeroId` returns the Mimic itself, whatever it wields). Death / Fortune / War /
 *  Bonds run another hero's power as an extra passive THROUGH THAT POWER'S OWN CODE, so they stack with a wielded copy.
 *  · `autoReclaimLeftmostEcho`    COMBAT: `QuestCombatMods.ancientAutoReclaim` marks the left-most Echo body at the top
 *                                 of Reclaim's own block (`socReclaim`), which then does everything. (Death)
 *  · `spoilsPassive`              recruit's `bankSpoils` (THE sale hook) adds `ancientSpoilsPassive`. (Fortune)
 *  · `unitedFrontPassive`         COMBAT: `QuestCombatMods.ancientUnitedFront` (= `spellsCast`, the run-lifetime count)
 *                                 fires United Front's own block a second time. (War)
 *  · `mimicryManual`              the turn setup skips the automatic offer and hands the slot back to Mimicry; the
 *                                 reducer's `mimic` hero-power branch opens a 4-option offer (`power` override: not
 *                                 passive, untargeted). (Genesis)
 *  · `sotCopyLastCombatDeath`     `ancientStartOfTurn`: a plain copy of a random minion that died last combat
 *                                 (`lastCombatDeaths`, Soulkeeper's pool), its own beat. (Time)
 *  · `fourPeatPassive`            the reducer's `gorrQuestBuy` (Four Peat's own code) also runs for the passive. (Bonds)
 *
 * Serialisable plain data throughout, so saves / snapshots / replays can carry it cheaply later (not in the MVP).
 */
import { inRunTribes, makeRng, type CardDef, type EffectDef, type Keyword, type QuestCombatMods, type RiseTint, type Tribe } from '@game/core';
import { CARD_INDEX, EPIC_RUNES, forkedCardId } from '@game/content';
import { handCap, HERO_FX_ANCHOR, spellPowerBy, mixSeed, type DiscoverAncientTag, type BoardCard, type Commission, type CommissionKind, type RunState, type ShopCard, type SotBeatFx } from './state';
import { pushSotBeat, recordSotBeat } from './sotBeat';
import { STARFORM_ID } from './starform';
import { CONTRABANANA_EVERY, SPELLBOOK_START_COST, SUMMIT_LOCK_GOLD, activePowers, getHero, hasPower, wieldedPowerId, type HeroPower } from './heroes';
import { pocketChargeText } from './pocketCharge'; // Merrin
import { queueTeamEffect } from './duosPass'; // Cindy: what a pairing gives the teammate rides the pass channel
import type { CombatResult } from '@game/core';
import { replayBattlecry, bladeMasteryGrantOf, hoardWhelpStatsOf } from './recruit'; // Combat Prowess replays the Ancients' Start of Combat (R-PROWESS-ANCIENT-SOC-01)
import { castSpell, exactBoardCopy, exactBoardCopyFields, stampXeroxBond, addBuff, addOfferBuff, aegisGrantOf, captureBuffFx, destroyMinionInShop, fireShopEchoOf, grantMinionToHandOrBoard, improveReps, instanceEffects, makeContext, queueDiscover, dominantBoardTribe, fireSummonBuffs, fireSummonOverflow, gainGold, hasDeathrattle } from './recruit';
import { CONFIG, INDY_GILD_RECHARGE_GOLD, hasTier7Access, maxTierFor } from './config';
import { conjureToHand, gildMinion, markGilded } from './recruit'; // Braum's Gilded payout (Investment's own conjure + gild)
import { COMMISSION_DELAY, COMMISSION_TEXT, hasBattlecry, syncRunTribes } from './recruit'; // the 2026-10-09 batch
import { defIsTribe } from './recruit'; // the 2026-10-27 batch
import { captureHeroStir } from './shopStir';
import { allInPayoutOf, isTribe } from './recruit'; // the 2026-11-10 batch A
import { fireOnRubyPlayed, mintRubies, rubyStatBonus } from './recruit'; // Fibbsy
import { buyoutCostOf, exhibitionGrantOf, takeOfferToHand, threeDistinctTypes, uncontrolledTribes } from './recruit'; // Harlan, Odelle
import { KESHI_CROWN_THRESHOLD } from './config';
import { bannerRecipientsOf, fireShopUnitedFront, shopSpellsBoughtThisTurn, unitedFrontMult } from './recruit'; // the 2026-11-10 batch B
import { runSpells } from './spellPool';
import { cardBuff, foldOfferBuffs, offerBuyStats, restoreHeldOffer } from './recruit'; // Rossler × Genesis' exact Shop copy
import { GIFT_IDS } from '@game/content'; // ancient pass 2: Gambler × Time's Gift Discover
import { applyShopRefreshed } from './recruit'; // ancient pass 2: Gorr × Time's End-of-Turn refresh
import { endOfTurnRepeats } from './recruit'; // the End-of-Turn readouts fold Chronos' repeats (R-ANCFIX-08)
import { elevateShop, rollCiaEnchants, rollShop, takeFromPool } from './shop'; // ancient pass 2: Gorr × Time's End-of-Turn refresh; Rossler × Genesis' copy
import { poolOf, randomTierCeiling, setIdOf } from './cardPool';
import { countedGoldSpent, countedGoldSpentThisTurn } from './goldSpent';
import { ancientGrantOriginOf } from './ancientBuffFx'; // R-FX-ANCIENT-ORIGIN-01: the combat half of the per-pairing origin

/** The Neutral minion Indy (Pete × Genesis; the hero Indy is another id) and the Refreshes it prints. */
export const INDY_MINION_ID = 'n3_indy';
const INDY_MINION_EVERY = 5;

export type AncientId = 'death' | 'fortune' | 'war' | 'genesis' | 'time' | 'bonds';
export const ANCIENT_IDS: readonly AncientId[] = ['death', 'fortune', 'war', 'genesis', 'time', 'bonds'];

export interface AncientDef {
  id: AncientId;
  name: string;
  /** THE ANCIENT'S COLOUR TABLE (owner 2026-09-25: Death green/teal, Fortune gold; War crimson, Genesis leaf green and
   *  Time azure are placeholders): its pill, its preview dot, and the flat placeholder emblem. `glyph` is the placeholder
   *  emblem's mark; `color2` is spare. The ✦ Ancients tuner can override each colour live. */
  glyph: string;
  color: string;
  color2: string;
}

export const ANCIENTS: Record<AncientId, AncientDef> = {
  death: { id: 'death', name: 'Ancient of Death', glyph: '☠', color: '#1fa89a', color2: '#2a1f45' },
  fortune: { id: 'fortune', name: 'Ancient of Fortune', glyph: '⚜', color: '#e3aa2b', color2: '#5a3f0c' },
  war: { id: 'war', name: 'Ancient of War', glyph: '⚔', color: '#c9363b', color2: '#4a1410' },
  genesis: { id: 'genesis', name: 'Ancient of Genesis', glyph: '✺', color: '#5aae3c', color2: '#12402a' },
  time: { id: 'time', name: 'Ancient of Time', glyph: '⧗', color: '#2f8fd8', color2: '#10334a' },
  // Purple (owner 2026-09-26: "purple aesthetic"): a warm violet, clear of Time's azure and the teal curtain.
  bonds: { id: 'bonds', name: 'Ancient of Bonds', glyph: '∞', color: '#9b5de5', color2: '#2e1650' },
};

// ── Effect primitives ────────────────────────────────────────────────────────────────────────────────────────
/** The Ancient effect vocabulary. A new pairing is data built from these; a genuinely new behaviour adds ONE
 *  primitive here plus its single hook (the card-effect contract, applied to Ancients). */
export type AncientEffect =
  /** The hero power's TARGET also gains these keywords, permanently. */
  | { do: 'powerTargetGainsKeywords'; keywords: Keyword[] }
  /** The hero power no longer does its own thing: it gives `count` PLAIN copies of the target instead (triples checked). */
  | { do: 'powerGivesCopiesInstead'; count: number }
  /** Selling a GILDED minion (any source) gets a plain copy of it. */
  | { do: 'sellGildedGetsPlainCopy'; count: number }
  /** Whenever a friendly minion dies (Shop AND combat), your gilded minions gain +a/+h, permanently. */
  | { do: 'friendlyDeathBuffsGilded'; attack: number; health: number }
  /** Start of Combat: your right-most minion becomes Gilded for that combat (reverts after). */
  | { do: 'socGildRightmost' }
  /** The hero power may target an already-Gilded minion (it is not gilded again; the rest still applies). */
  | { do: 'powerTargetsGilded' }
  /** The hero power's target gains +a/+h for every minion that became Gilded this run, permanently. */
  | { do: 'powerBuffPerGild'; attack: number; health: number }
  // ── Warden (Aegis) ──
  /** Aegis destroys its target; a random other friendly minion (one without Ward first) gains its Attack (permanent)
   *  and Ward. Replaces the power's own grant. */
  | { do: 'aegisDestroyGivesAttackAndWard' }
  /** Each FRIENDLY Ward that breaks in combat: gain `gold` next turn (stacking). */
  | { do: 'wardBreakGold'; gold: number }
  /** The next `count` Aegis casts after the pick grant Resilient Ward instead of Ward. */
  | { do: 'aegisUpgradesWardToResilient' }
  /** Every `every` friendly Ward breaks in combat (a running count across combats): get a plain copy of one of the
   *  minions whose Ward broke in that window. */
  | { do: 'wardBreaksGetCopy'; every: number }
  /** End of Turn: every friendly minion with Ward gains +a/+h, permanently. */
  /** Every spell you cast (Shop AND combat): your minions with Ward gain +attack Attack. */
  | { do: 'spellsGiveWardAttack'; attack: number }
  /** When a friendly minion with Ward gains stats, another random friendly minion with Ward gains +attack Attack.
   *  That grant never re-triggers it. */
  | { do: 'wardedGainBuffsWarded'; attack: number }
  // ── Auctioneer (Pulse) ──
  /** Pulse fires the target's Shout `extra` more times, then destroys it (a real shop death). */
  | { do: 'pulseRepeatThenDestroy'; extra: number }
  /** Every Shout FIRE in the Shop phase: gain `gold` next turn. Combat Shouts do not count. */
  | { do: 'shopShoutGold'; every: number; gold: number }
  /** The Pulse target also gains "Rally: trigger this minion's Shout" (once per minion). */
  | { do: 'pulseGrantsRallyShout' }
  /** Pulse is replaced: Discover a Shout minion at your tier or below (the cost rides the pairing's `power`). */
  | { do: 'pulseDiscoverShout' }
  /** Start of Combat: trigger your left-most and right-most Shouts (once when they are the same minion). */
  | { do: 'socTriggerEdgeShouts' }
  /** Whenever a friendly Shout triggers (Shop AND combat), the minions next to it gain +a/+h. */
  | { do: 'shoutBuffsAdjacent'; attack: number; health: number }
  // ── Lord of the Risen (Undying) ──
  /** The Undying body regains Rise right after it Rises in combat, once per combat. */
  | { do: 'undyingRegainsRise' }
  /** Every friendly Rise in combat: gain `gold` next turn. */
  | { do: 'riseGold'; gold: number }
  /** The Undying body returns from its Rise with double Attack and attacks immediately. */
  | { do: 'undyingReturnsDoubleAndAttacks' }
  /** Every friendly summon in combat (a Rise and a Rebirth included) summons `extra` more copies. `limit`: only the
   *  first N summons each combat do (Rayse's Genesis); absent = every summon. */
  | { do: 'summonsSummonExtra'; extra: number; limit?: number; needsRoom?: true }
  /** Start of Turn: your minions gain +a/+h for every friendly minion summoned in the last combat. */
  | { do: 'sotBuffPerCombatSummon'; attack: number; health: number }
  /** Whenever a friendly minion Rises (Shop AND combat), trigger the Echo of a minion next to it. */
  | { do: 'riseTriggersAdjacentEcho' }
  // ── Albus (Empowerment) ──
  /** A minion Empowerment discovers gains Rise when it has an Echo. */
  | { do: 'empowerEchoGainsRise' }
  /** A minion Empowerment discovers costs 0 Gold to buy. */
  | { do: 'empowerFree' }
  /** Hero-level Pummel (X): every friendly landed hit fills one tally; each multiple of `every` gets `count` × `cardId`
   *  to hand, once per combat. */
  | { do: 'pummelGrantsCards'; every: number; count: number; cardId: string }
  /** Empowerment also sends a plain copy of the chosen minion to hand (the cost rides the pairing's `power`). */
  | { do: 'empowerCopyToHand' }
  /** Empowerment is passive; Start of Turn: Discover a minion from the tier above your Shop tier. */
  | { do: 'sotDiscoverTierAbove' }
  /** Playing an odd-tier minion from hand gives your other odd-tier minions +a/+h (even likewise). */
  | { do: 'playParityBuff'; attack: number; health: number }
  // ── Hunch (Rounded Spellbook) ──
  /** Avenge (`every`) in combat: improve your spells by +a/+h (spell power, permanent). */
  | { do: 'avengeImproveSpells'; every: number; attack: number; health: number }
  /** Each Rounded Spellbook use also gives +`gold` max Gold, permanently. */
  | { do: 'spellbookMaxGold'; gold: number }
  /** Your Shop Spells cast `extra` more times in combat. */
  | { do: 'shopSpellsCastExtraInCombat'; extra: number }
  /** Every `every` spells cast: Rounded Spellbook recharges and costs `price` Gold (never more than it already did). */
  | { do: 'spellsRechargeSpellbook'; every: number; price: number }
  /** Spells from Rounded Spellbook cast `mult` times. */
  | { do: 'spellbookCastsTwice'; mult: number }
  /** Whenever you cast a spell (Shop AND combat), your left-most and right-most minions gain +a/+h. */
  | { do: 'spellCastBuffsEdges'; attack: number; health: number }
  // ── Frantic Frank (Clearance) ──
  /** Clearance also destroys your left-most minion, and the first minion bought from its Shop is free. */
  | { do: 'clearanceDestroyFirstFree' }
  /** A minion bought from a Clearance Shop sells for `gold`. */
  | { do: 'clearanceSellValue'; gold: number }
  /** Avenge (`every`): gain a Clearance stack. A stack is one more Clearance use (kept until used). */
  | { do: 'avengeClearanceStack'; every: number }
  /** Clearance's refresh draws only minions of your most common type (the cost rides the pairing's `power`). */
  | { do: 'clearanceTopTribe' }
  /** Clearance is passive; the first `count` minions you buy each turn cost `price` Gold. */
  | { do: 'firstBuysCost'; count: number; price: number; /** Guardian × Fortune: `count` buys for each rune you own. */ perRune?: true }
  /** Selling a minion bought from a Clearance Shop gives its current stats to a random friendly minion. */
  | { do: 'clearanceSaleGivesStats' }
  // ── Xerox (Copy Machine) ──
  /** Avenge (`every`), Shop AND combat (one running count): summon a copy of your highest-Attack minion. */
  | { do: 'avengeCopyTopAttack'; every: number }
  /** End of Turn: gain `gold` next turn for every pair of minions (same card) on your board. */
  | { do: 'pairsGoldNextTurn'; gold: number }
  /** Start of Combat: summon a copy of your highest-Health minion. */
  | { do: 'socCopyTopHealth' }
  /** Copy Machine gains `charges` more uses (banked at the pick). */
  | { do: 'copyMachineExtraCharge'; charges: number }
  /** Start of Turn: get a PLAIN copy of a random minion you control. */
  | { do: 'sotCopyToHand' }
  /** Copy Machine's copy and its original are bound: a stat gain on one is gained by the other. A triple breaks it. */
  | { do: 'copyMachineBonds' }
  // ── Tradesman (Frugal) ──
  /** Avenge (`every`), Shop AND combat (one running count): gain a free Refresh. */
  | { do: 'avengeFreeRefresh'; every: number }
  /** Buying a minion from the Shop gains `count` free Refreshes. */
  | { do: 'buyNextRefreshFree' }
  /** Your minions have "Rally: gain `gold` Gold next turn." (a graft on every friendly minion, both phases). */
  | { do: 'minionsRallyGold'; gold: number }
  /** Every `every` Refreshes (free ones included), cast `spellId`. */
  | { do: 'refreshesCastSpell'; every: number; spellId: string }
  /** End of Turn: the Shop upgrade costs `amount` less (floored). */
  | { do: 'eotUpgradeDiscount'; amount: number }
  /** Every Refresh (free ones included): the Shop upgrade costs `amount` less (floored). */
  | { do: 'refreshUpgradeDiscount'; amount: number }
  // ── Soren (Reclaim) ──
  /** The Echo Reclaim's Start-of-Combat destroy triggers fires `extra` more times. */
  | { do: 'reclaimEchoExtra'; extra: number }
  /** Reclaim resolves in the Shop instead (destroy + resummon right away), and each use gains `gold`. */
  | { do: 'reclaimInShop'; gold: number }
  /** Reclaimed copies gain +X/+X on their return (combat); X starts at `amount` and improves by `amount` each Start of Turn. */
  | { do: 'reclaimGainImproves'; amount: number }
  /** Reclaim also gives a plain copy of its target to hand, locked for `turns` turns. */
  | { do: 'reclaimCopyLocked'; turns: number }
  /** Reclaim resummons `copies` copies in all. */
  | { do: 'reclaimSummonsTwice'; copies: number }
  /** When a Reclaimed copy returns, the minions next to it gain its Attack (combat). */
  | { do: 'reclaimBondsAdjacent' }
  // ── Robin (Spoils) ──
  /** Every friendly minion summoned (Shop AND combat) gains +a/+h for every Spoils count (sale) this turn. */
  /** Every `every` minions sold (a running count): bank a free Refresh. */
  | { do: 'sellsGrantFreeRefresh'; every: number }
  /** Every minion sold: your left-most minion gains +a/+h, permanently. */
  | { do: 'saleBuffsLeftmost'; attack: number; health: number }
  /** Every `every` minions sold: get a plain copy of one of them (random, seeded). */
  | { do: 'sellsGetCopy'; every: number }
  /** End of Turn: +`gold` max Gold, permanently. */
  | { do: 'eotMaxGold'; gold: number }
  /** Selling a minion marks its type; the next minion of that type you buy costs `price` Gold. */
  | { do: 'saleDiscountsTribe'; price: number }
  // ── Re-Pete (Second Hand) ──
  /** When a combat ends, get a plain copy of the last friendly minion that died in it. */
  | { do: 'combatLastDeathCopy' }
  /** Every `every` cards bought: Discover one of them, locked in hand for `turns` turns. */
  | { do: 'buysDiscoverLocked'; every: number; turns: number }
  /** Playing a minion while you control another of the same card gives your other minions +a/+h, permanently. */
  | { do: 'duplicatePlayBuffsOthers'; attack: number; health: number }
  /** Second Hand makes exact copies. */
  | { do: 'secondHandExact' }
  /** Second Hand triggers every `turns` turns. */
  | { do: 'secondHandEvery'; turns: number }
  /** Every Discover pick you take improves your spells by +a/+h (spell power). */
  | { do: 'discoverImprovesSpells'; attack: number; health: number }
  // ── Gorr (Four Peat) ──
  /** Avenge (`every`), across the Shop and combat: get a plain copy of a minion you bought last turn. */
  | { do: 'avengeCopyLastTurnBuy'; every: number }
  /** The first minion you buy each turn is free. */
  | { do: 'firstMinionFree' }
  /** Pummel (`every`), repeating: get a plain copy of a minion in your warband. */
  | { do: 'pummelCopyWarband'; every: number; perCombat?: number }
  /** The first minion you buy each turn also gives a plain copy. */
  | { do: 'firstBuyExtraCopy' }
  /** End of Turn: a plain copy of a random minion you bought this turn. */
  | { do: 'eotCopyThisTurnBuy' }
  /** Every `every` cards bought: those minions gain +X/+X; X starts at `amount`, improves by `amount` per payout. */
  | { do: 'buysBuffImproves'; every: number; amount: number }
  // ── Braum (Investment) ──
  /** Investment is passive; every `every` friendly deaths (Shop AND combat, one running count): a random Gilded minion. */
  | { do: 'deathsGetGildedMinion'; every: number }
  /** Every Triple Reward you get also gains `gold` Gold (the cost-0 Investment rides the pairing's `power`). */
  | { do: 'tripleRewardGold'; gold: number }
  /** Start of Combat: your minions gain +a/+h for every Gilded minion you have played this game. */
  | { do: 'socBuffPerGildedPlayed'; attack: number; health: number; /** The grant is kept after the fight. */ permanent?: boolean }
  /** Investment's payout is a Discover of a Gilded minion of your current tier. */
  | { do: 'investmentDiscoverCurrentTier' }
  /** Investment becomes: Discover a Tier `tier` minion (once per game, via `power`); Start of Turn: a plain copy of it. */
  | { do: 'investmentDiscoverTierCopies'; tier: number }
  /** Playing a Gilded minion gives your minions +a/+h, permanently. */
  | { do: 'gildedPlayBuffsAll'; attack: number; health: number }
  /** Start of Combat: your Neutral minions (no type) triple their stats for that combat. Ancient pass 1. */
  | { do: 'socTripleNeutrals' }
  // ── Ayse (Lucky Seat) ──
  /** Every Shop offer with an Echo is Enchanted. */
  | { do: 'echoAlwaysEnchanted' }
  /** Enchanted cards cost at most `price` Gold (other discounts still apply on top). */
  | { do: 'enchantedCost'; price: number }
  /** Buying an Enchanted minion gives it +X/+X; X starts at `amount` and improves by `amount` per trigger. */
  | { do: 'enchantedBuyBuffImproves'; amount: number }
  /** Completing Lucky Seat gets a plain copy of one of the Enchanted minions bought for it. */
  | { do: 'luckySeatCopyPurchased' }
  /** End of Turn: your minions gain +a/+h for every Enchanted card bought this turn. */
  | { do: 'eotBuffPerEnchantedBuy'; attack: number; health: number }
  /** Each Lucky Seat trigger gives your left-most and right-most minions +a/+h. */
  | { do: 'luckySeatBuffsEdges'; attack: number; health: number }
  // ── Darah (Swap) ──
  /** Swapping a friendly minion with an Echo fires its Echo first (the Shop Echo ritual). */
  | { do: 'swapEchoFirst' }
  /** The friendly minion Swap sends to the Shop buys back for a set `price` (owner 2026-11-19: 2 Gold, was 0). */
  | { do: 'swapFree'; price: number }
  /** Hero-level Pummel (`every`), once per combat: bank a charge of Swap (one more use, kept until used). */
  | { do: 'pummelSwapCharge'; every: number; perCombat?: number }
  /** Swap also gives a plain copy of the minion it brings in from the Shop. */
  | { do: 'swapCopyIncoming' }
  /** End of Turn: a plain copy of the last minion Swap sent to the Shop this turn. */
  | { do: 'eotCopySwapped' }
  /** End of Turn: cast `spellId` (the real Shop cast pipeline, from the hero power). Ancient pass 1 (owner 2026-11-16). */
  | { do: 'eotCastSpell'; spellId: string }
  /** Start of Turn: cast `spellId` (the same cast as `eotCastSpell`, its own Start-of-Turn beat). Owner 2026-11-19. */
  | { do: 'sotCastSpell'; spellId: string }
  /** The two minions Swap exchanges gain each other's stats. */
  | { do: 'swapExchangeStats' }
  // ── Nadja (Goldspring) ──
  /** Avenge (`every`), Shop AND combat (one running count): gain `gold` max Gold, permanently. */
  | { do: 'avengeMaxGold'; every: number; gold: number }
  /** Start of Combat: your left-most minion gains "Rally: give your minions +`attack` Attack per Gold spent this turn." */
  | { do: 'socRallyPerGoldSpent'; attack: number }
  /** Goldspring also gives `count` random minions (your Shop tier or lower) to hand. */
  | { do: 'goldspringGrantsMinion'; count: number }
  /** Whenever you spend Gold (each spend, never per Gold), `count` random friendly minions gain +a/+h, permanently. */
  | { do: 'spendGoldBuffsRandom'; count: number; attack: number; health: number }
  // ── Brackus (Summit) ──
  /** Avenge (`every`), across the Shop and combat: every Tier 7 minion (board, hand, Shop) gains +a/+h. */
  | { do: 'avengeBuffTier7'; every: number; attack: number; health: number; /** The tiers it buffs (default [7]). */ tiers?: number[] }
  /** Every `every` Gold spent (a running count): Discover a Tier 7 minion. */
  | { do: 'goldSpentDiscoverTier7'; every: number }
  /** Start of Combat: summon a copy of your left-most Tier 7 minion as soon as there is room. */
  | { do: 'socCopyTier7'; /** Also a plain copy of it to hand (hand room permitting). */ toHand?: boolean }
  /** Summit's lock gains `addLock` Gold and the Tier 7 becomes Gilded when it unlocks (already unlocked: after `after`
   *  more Gold spent). Once. */
  | { do: 'summitGildTier7'; addLock: number; after: number }
  /** `turns` turns after the pick, at Start of Turn: Discover a Tier 7 minion. Once. */
  | { do: 'discoverTier7InTurns'; turns: number }
  /** Whenever you play a card, your other Tier 7 minions gain +a/+h per tier of the played card. */
  | { do: 'playBuffsTier7PerTier'; attack: number; health: number }
  /** Your Tier 7 minions are all types and gain "Rally: give a minion of each type +a/+h permanently." Ancient pass 1. */
  | { do: 'tier7AllTypesRally'; attack: number; health: number }
  // ── Rayse (Empowering Vines) ──
  /** Avenge (`every`), Shop AND combat (one running count): summon a Sprout at its current size, then grow it +1/+1. */
  | { do: 'avengeSummonSprout'; every: number }
  /** Your summons gain +`attack` Attack for every Gold spent this turn (Shop AND combat). */
  | { do: 'summonGainPerGoldSpent'; attack: number }
  /** The first `count` minions you summon each combat attack immediately. */
  | { do: 'firstSummonsAttack'; count: number }
  /** End of Turn: a random friendly minion without Rise gains Rise, permanently. */
  | { do: 'eotVinesImproves'; attack: number; health: number }
  /** When a minion is summoned in combat, `count` other random friendly minions gain +a/+h (combat). */
  | { do: 'summonBuffsOthers'; count: number; attack: number; health: number }
  // ── Cassen (Commission) ──
  /** Avenge (`every`), Shop AND combat (one running count): the running commission lands 1 turn sooner. */
  | { do: 'avengeAdvanceCommission'; every: number }
  /** A commission paying out also banks `count` free Refreshes. */
  | { do: 'commissionFreeRefreshes'; count: number }
  /** A commission paying out gives your minions +a/+h, permanently. */
  | { do: 'commissionBuffsBoard'; attack: number; health: number }
  /** A commission paying out also gets a random minion of your Shop tier. */
  | { do: 'commissionGrantsTierMinion' }
  /** Every commission is due in `turns` turns. */
  | { do: 'commissionDelay'; turns: number }
  /** Two commissions can run at once (a second slot, `AncientsState.cassenSecond`). Ancient pass 1. */
  | { do: 'twoCommissions' }
  /** A commission pays out twice. */
  | { do: 'commissionPaysTwice' }
  // ── Drakko (Drumline) ──
  /** Your Drakkos' types become `tribes` (a run-level override; Drakko has no printed type to keep). */
  | { do: 'drakkoRetype'; tribes: Tribe[] }
  /** Your Drakkos are all types (the `allTribes` instance mark, stamped at every action boundary). Ancient pass 1. */
  | { do: 'drakkoAllTypes' }
  /** Shout minions cost `gold` less (floor 0). */
  | { do: 'shoutMinionsDiscount'; gold: number }
  /** Start of Combat: a random minion gains +a/+h; repeat for every Shout triggered this turn. */
  | { do: 'socBuffPerShout'; attack: number; health: number }
  /** Drumline completes up to `times` times, each needing one Shout buy fewer. */
  | { do: 'drumlineRepeats'; times: number }
  /** End of Turn: trigger your left-most Shout minion. */
  | { do: 'eotTriggerLeftmostShout'; /** How many left-most Shout minions (default 1). */ count?: number; /** Also at Start of Combat. */ alsoSoc?: boolean }
  /** Whenever you trigger a Shout (Shop AND combat), your Drakkos gain +a/+h, permanently. With `improveEvery`, the gain
   *  reaches board, hand and Shop Drakkos and grows by +a/+h every `improveEvery` Shouts (ancient pass 1). */
  | { do: 'shoutBuffsDrakkos'; attack: number; health: number; improveEvery?: number }
  // ── Flash (First or Last) ──
  /** With First or Last armed, the 2nd enemy minion killed is also copied. */
  | { do: 'flashSecondKill' }
  /** Hero-level Pummel (`every`), once per combat: a copy of a random enemy minion. */
  | { do: 'pummelEnemyCopy'; every: number; perCombat?: number }
  /** First or Last's claim grants `count` copies. */
  | { do: 'flashCopies'; count: number }
  /** Start of Combat: a copy of a random enemy minion. */
  | { do: 'socEnemyCopy' }
  /** Flash's copies are exact (stats, keywords, Gilded). */
  | { do: 'flashExactCopies' }
  // ── Gildmaster (Gildcrafter) ──
  /** Avenge (`every`), Shop AND combat: get `cardId`. Per phase (R-AVENGE-PER-COMBAT-01), unless `carry`: then it is
   *  "When N friendly minions die", one running count across the Shop and every fight (R-ANCIENT-CARRYOVER-01). */
  | { do: 'avengeGrantCard'; every: number; cardId: string; carry?: true; /** How many per fire (default 1). A Ruby is minted at the live Ruby strength. */ count?: number }
  /** Hero-level Pummel (`every`), once per combat: +1 use of the hero power's whole-game budget. */
  | { do: 'pummelPowerUse'; every: number }
  /** Every Triple Reward triggers twice. */
  | { do: 'tripleRewardTwice' }
  /** Start of Turn: a random non-Gilded friendly minion becomes Gilded (the power turns passive via `power`). */
  | { do: 'sotGildRandom' }
  /** Playing a Gilded minion gives your Gilded minions +a/+h, repeated once per Gilded minion this game. */
  | { do: 'gildedPlayBuffsGilded'; attack: number; health: number }
  // ── Midas (Midas' Touch) ──
  /** Your Gilded minions carry "Echo: get `cardId`" (one card; a Gilded body does not double it). */
  | { do: 'gildedEchoGetCard'; cardId: string }
  /** Your Gold Pouches give `value` Gold (never lowers a higher value from elsewhere). */
  | { do: 'goldPouchValue'; value: number }
  /** Start of Turn: a random Gilded board minion without Ward gains Ward, permanently. */
  | { do: 'sotWardRandomGilded' }
  /** A Gild's reward also grants a Triple Reward (Midas: the Gold Pouch AND a Triple Reward). */
  | { do: 'gildAlsoTripleReward' }
  /** When a Gilded minion gains stats, your OTHER Gilded minions gain +a/+h. Its own grant never re-triggers it. */
  | { do: 'gildedGainBuffsGilded'; attack: number; health: number }
  // ── Keshi (Keshi's Crown) ──
  /** Avenge (`every`), Shop AND combat (one running count): Keshi's Crown advances by `points`. */
  | { do: 'avengeAdvanceCrown'; every: number; points: number }
  /** Minions of your current Shop tier cost `gold` less (floor 0). */
  | { do: 'tierMinionsDiscount'; gold: number }
  /** A minion Discovered from a Triple Reward gains one random keyword from `keywords` (one it lacks). */
  | { do: 'tripleRewardPickKeyword'; keywords: Keyword[] }
  /** At Shop tier `minTier`+, each option a Crown Triple Reward offers has a `chance` to be a Tier 7 minion. */
  | { do: 'crownTier7'; chance: number; minTier: number }
  /** Start of Turn: get `cardId`. */
  | { do: 'sotGetCard'; cardId: string }
  /** Buying a minion of your current Shop tier banks its tier on Keshi's Crown `times` times. */
  | { do: 'crownTierBuyTimes'; times: number }
  // ── Quillen (Archive) ──
  /** An Echo minion Discovered from Archive is Gilded (so playing it gives a Triple Reward, like every Gilded play). */
  | { do: 'archiveEchoGilded' }
  /** Each Archive use also gives +`gold` max Gold, permanently. */
  | { do: 'archiveMaxGold'; gold: number }
  /** At the pick: get `cardId` (hand first, the board when the hand is full). `count` copies (absent = 1; a spell
   *  goes to hand only). */
  | { do: 'pickGetCard'; cardId: string; count?: number }
  /** Archive pays out after `count` archived minions instead of 3. */
  | { do: 'archiveNeed'; count: number }
  /** Every Archive payout opens `discovers` Discovers (each its own roll over the same types). */
  | { do: 'archiveDiscovers'; discovers: number }
  /** An Archive payout whose types are all different opens `discovers` Discovers. */
  | { do: 'archiveDistinctDiscovers'; discovers: number }
  // ── Disco Dan (Setlist) ──
  /** At the pick: Discover an Echo minion (your tier or lower). It gains Rise and is locked until your next Shop
   *  upgrade (no lock at Tier 6+). */
  | { do: 'pickDiscoverEchoLocked' }
  /** Every copy of a Setlist card costs at most `price` Gold. */
  | { do: 'setlistPrice'; price: number }
  /** At the pick: the Setlist cards you hold gain `keywords`, permanently. */
  | { do: 'pickSetlistKeywords'; keywords: Keyword[] }
  /** At the pick: the Setlist cards you hold gain +a/+h, permanently. Ancient pass 1. */
  | { do: 'pickSetlistStats'; attack: number; health: number }
  /** At the pick: Discover a Tier 7 minion, locked until Shop tier `lockTier`. */
  | { do: 'pickDiscoverTier7Locked'; lockTier: number; /** It unlocks the TURN AFTER you reach `lockTier`. */ nextTurn?: boolean }
  /** Setlist cards Gild at `copies` copies. */
  | { do: 'setlistGildAt'; copies: number }
  // ── Kindness (Great Presence) ──
  /** Each Great Presence also gets `count` x `cardId` (to hand, on its Start-of-Turn beat). */
  | { do: 'greatPresenceGrantsCard'; cardId: string; count: number }
  /** Great Presence's Discover lets you pick `picks` of the Gifts it offers. */
  | { do: 'greatPresencePicks'; picks: number }
  /** End of Turn: get `count` random Shop spells (your Shop tier or lower). */
  | { do: 'eotRandomShopSpells'; count: number }
  /** A Gift cast from hand on a board minion is also cast on one minion next to it. */
  | { do: 'giftsCastOnAdjacent' }
  // ── Merrin (Pocket Magic) ──
  /** Avenge (`every`), Shop AND combat (one running count): get a random Shop spell. */
  | { do: 'avengeRandomShopSpell'; every: number }
  /** Spells Pocket Magic makes cast `mult` times (a from-hand cast multiplier on the card). */
  | { do: 'pocketMagicCastMult'; mult: number }
  /** Pocket Magic is a Discover of a Shop spell instead of a random one. */
  | { do: 'pocketMagicDiscovers' }
  /** Every `every` spells cast (a running count, every phase): the hero power recharges. */
  | { do: 'spellsRechargePower'; every: number }
  /** Whenever you cast a spell (Shop AND combat), one friendly minion of each type gains +a/+h. */
  | { do: 'spellCastBuffsEachType'; attack: number; health: number }
  // ── Emissary (United Front) ──
  /** Avenge (`every`), Shop AND combat (one running count): trigger United Front. */
  | { do: 'avengeUnitedFront'; every: number }
  /** The first Shop spell bought each turn costs 0 Gold. */
  | { do: 'firstShopSpellFree' }
  /** United Front fires `times` times. */
  | { do: 'unitedFrontReps'; times: number }
  /** Every `every` spells cast (a running count, Shop AND combat): get a random Shop spell. */
  | { do: 'spellsGrantShopSpell'; every: number; /** The spell is of this tier or higher. */ minTier?: number }
  /** United Front fires at End of Turn (a permanent Shop buff) instead of at Start of Combat. */
  | { do: 'unitedFrontAtEndOfTurn' }
  /** United Front buffs every friendly minion instead of one of each type. */
  | { do: 'unitedFrontHitsAll' }
  // ── Emerald Warden (Vanguard) ──
  /** Avenge (`every`), Shop AND combat (one running count): get a random minion of your Shop tier. */
  | { do: 'avengeTierMinion'; every: number; /** At most one payout per turn (the Shop and its combat). */ oncePerTurn?: boolean }
  /** Minions of your current Shop tier cost at most `price` Gold. */
  | { do: 'tierMinionsCost'; price: number }
  /** At Shop tier `tier`+, Vanguard can also be pressed (untargeted, `cost` Gold, once per turn) to `act`. */
  | { do: 'vanguardActive'; tier: number; cost: number; act: 'castSpell' | 'discoverTier7' | 'topTribeMinion'; spellId?: string }
  /** End of Turn: get a random minion of your Shop tier. */
  | { do: 'eotTierMinion' }
  // ── Rascal (All In) ──
  /** Avenge (`every`), Shop AND combat (one running count): All In's next payout gains `gold` Gold. */
  | { do: 'avengeAllInGold'; every: number; gold: number }
  /** All In grows by `perTurn` MORE Gold per turn (on top of its own 2). */
  | { do: 'allInGrowth'; perTurn: number }
  /** Using All In gives your minions +a/+h for each Gold it pays, permanently. */
  | { do: 'allInBuffPerGold'; attack: number; health: number }
  /** Your "when you spend Gold" minions trigger `reps` times (owner 2026-11-16: twice). */
  | { do: 'spendTriggersTwice'; reps: number }
  /** Start of Turn: gain `gold` Gold (the power turns passive via `power`). */
  | { do: 'sotGainGold'; gold: number }
  /** The turn you use All In, Shop minions cost `minion` less and Shop spells `spell` less. */
  | { do: 'allInTurnDiscount'; minion: number; spell: number }
  // ── Gambler (Dice) ──
  /** Avenge (`every`), Shop AND combat (one running count): the Dice lock ends `turns` sooner. */
  | { do: 'avengeReduceDiceLock'; every: number; turns: number }
  /** Dice rolls 2 dice: gain both, lock for the lower. */
  | { do: 'diceRollTwo' }
  /** A Dice roll gives your minions +a/+h for each pip, permanently. */
  | { do: 'diceBuffPerPip'; attack: number; health: number }
  /** A Dice roll also casts `spellId` with the same roll. */
  | { do: 'diceCastsGamble'; spellId: string }
  /** While Dice is locked, the first minion bought each turn costs `gold` less (floor 0). */
  | { do: 'lockedFirstMinionDiscount'; gold: number }
  /** A Dice roll also Discovers a minion of exactly the rolled Tier. */
  | { do: 'diceDiscoverTier'; count?: number }
  // ── Pete (Contrabanana) ──
  /** Buying a Contrabanana minion banks `count` free Refreshes. */
  | { do: 'contrabandBuyFreeRefresh'; count: number }
  /** A Contrabanana minion gains one random keyword from `keywords` (one it lacks). */
  | { do: 'contrabandKeyword'; keywords: Keyword[] }
  /** Your Indys (the Neutral minion) pay every `every` Refreshes instead of the printed 5. */
  | { do: 'indyEvery'; every: number }
  /** End of Turn: each minion in a FROZEN Shop becomes a random one a tier higher; the Shop stays frozen. */
  | { do: 'eotElevateFrozenShop' }
  /** Contrabanana minions are drawn from your most common type. */
  | { do: 'contrabandTopTribe' }
  // ── Foreman Flint (Company Rate) ──
  /** Avenge (`every`), Shop AND combat (one running count): get a random `tribe` minion (your Shop tier or lower). */
  | { do: 'avengeGrantTribeMinion'; every: number; tribe: Tribe }
  /** The first `tribe` minion you buy each turn is free. */
  | { do: 'firstTribeBuyFree'; tribe: Tribe }
  /** Start of Combat: your `tribe` minions gain +a/+h for every `tribe` minion bought this game. */
  | { do: 'socBuffTribePerBought'; tribe: Tribe; attack: number; health: number }
  /** Start of Combat: your `tribe` minions gain +attack/+health for each Dragon played this game (Tiff). */
  | { do: 'socBuffTribePerPlayed'; tribe: Tribe; attack: number; health: number }
  /** Your first Refresh each turn draws only `tribe` minions. */
  | { do: 'firstRefreshTribe'; tribe: Tribe }
  /** End of Turn: your minions gain +a/+h for every `tribe` minion bought this turn. */
  | { do: 'eotBuffPerTribeBuy'; tribe: Tribe; attack: number; health: number }
  /** Buying a `tribe` minion gives your other `tribe` minions +a/+h, permanently. */
  | { do: 'tribeBuyBuffsOthers'; tribe: Tribe; attack: number; health: number }
  // ── Juggler (Carnival Coin) ──
  /** Carnival Coins give `gold` Gold. */
  | { do: 'coinGold'; gold: number }
  /** Each Carnival Coin cast improves the buff of later Coins by +a/+h. */
  | { do: 'coinCastImproves'; attack: number; health: number }
  /** Carnival Coin pays every `buys` minions bought instead of every 3. */
  | { do: 'coinEvery'; buys: number }
  /** The first `count` minions bought each turn also give a Carnival Coin. */
  | { do: 'firstBuysGrantCoin'; count: number }
  /** Buying a minion of your most common type counts `times` times for Carnival Coin. */
  | { do: 'topTribeBuyCountsTwice'; times: number }
  // ── Underdweller (Soulkeeper) ──
  /** A minion Soulkeeper discovers gains Rise when it has an Echo. */
  | { do: 'soulkeeperEchoGainsRise' }
  /** A minion Soulkeeper discovers keeps the stats and keywords it died with. */
  | { do: 'soulkeeperKeepsStats' }
  /** Soulkeeper also gives a plain copy of one of the minions you did not pick. */
  | { do: 'soulkeeperExtraCopy' }
  /** After combat: a plain copy of the first enemy minion that died. */
  | { do: 'afterCombatFirstFoeCopy' }
  /** Getting a copy of a minion you control gives both copies +X/+X; X starts at `amount`, improves by `amount` per trigger. */
  | { do: 'copyOfControlledBuffImproves'; amount: number }
  // ── Membrance (Memory) ──
  /** A Memory offer with an Echo gains Rise. */
  | { do: 'memoryEchoGainsRise' }
  /** Memory offers cost `price` Gold. */
  | { do: 'memoryPrice'; price: number }
  /** Memory offers are exact copies of the opponent's minions, and cost `price` Gold. */
  | { do: 'memoryExact'; price: number }
  /** The first Memory minion bought each turn also gives a plain copy. */
  | { do: 'memoryFirstBuyCopy' }
  /** Start of Turn: a plain copy of a random minion from your last opponent's board. */
  | { do: 'sotCopyLastFoe' }
  /** Buying a copy of a minion you control gives your Gilded minions +a/+h. */
  | { do: 'buyControlledBuffsGilded'; attack: number; health: number }
  // ── Gorun (Blade Mastery) ──
  /** When a friendly minion dies (Shop AND combat), a random friendly minion gains its Attack. */
  | { do: 'deathGivesAttack'; perTurn?: number }
  /** Every `every` friendly attacks (a running count): gain `gold` Gold next turn. */
  | { do: 'attacksGold'; every: number; gold: number }
  // ── Fibbsy (Ruby Wealth) ──
  /** Every `every`th friendly attack (one running count, carried between fights) casts a permanent Ruby on the attacker. */
  | { do: 'attacksCastRuby'; every: number }
  /** Ruby Wealth gets `special` Special Rubies and `plain` Rubies instead of its own two. */
  | { do: 'rubyWealthGets'; special: number; plain: number }
  /** End of Turn: cast a Ruby on each of your minions. */
  | { do: 'eotRubyEachMinion' }
  /** A Ruby cast from hand on a minion is also cast on one minion next to it. */
  | { do: 'rubiesCastOnAdjacent' }
  // ── Tiff (Dragon Tamer) ──
  /** Dragon Tamer's price starts (and starts again after each use) at `gold`. */
  | { do: 'tamerStartsAt'; gold: number }
  /** Dragon Tamer also gets a plain copy of an option you did not pick, locked for `turns` turns. */
  | { do: 'tamerExtraCopyLocked'; turns: number }
  /** Start of Turn: Discover a `tribe` minion of your Shop tier. */
  | { do: 'sotDiscoverTribeOfTier'; tribe: Tribe }
  /** When you play a `tribe` minion, your other `tribe` minions gain +attack/+health. */
  | { do: 'tribePlayBuffsOthers'; tribe: Tribe; attack: number; health: number }
  // ── Runesmith (Forgemaster) ──
  /** Start of Combat: trigger your left-most Echo; twice with `twiceAt` runes or more. */
  | { do: 'socTriggerLeftmostEcho'; twiceAt: number }
  /** End of Turn: gain `gold` Gold next turn for each rune you own. */
  | { do: 'eotGoldPerRune'; gold: number }
  /** Start of Combat: your minions gain +attack/+health for each rune you own. */
  | { do: 'socBuffPerRune'; attack: number; health: number }
  /** Once a game, when you own `runes` runes: Discover a Gilded minion. */
  | { do: 'thirdRuneDiscoverGilded'; runes: number }
  /** Start of Turn: a random Shop spell for each rune you own. */
  | { do: 'sotShopSpellPerRune' }
  /** When you play a minion, your other minions that share a type with it gain +attack/+health for each rune you own. */
  | { do: 'playBuffsTypePerRune'; attack: number; health: number }
  // ── Guardian (Runeguard) ──
  /** Avenge (`every`), Shop AND combat: a random friendly minion without Ward gains it. */
  | { do: 'avengeGiveWard'; every: number }
  /** Start of Combat: your left-most minion gains Taunt and +attack/+health for each rune you own. */
  | { do: 'socBuffLeftmostPerRune'; attack: number; health: number }
  /** At the pick: Discover a Tier 7 minion, locked in hand until you own an Epic rune. */
  | { do: 'pickDiscoverTier7EpicLock' }
  /** Start of Turn: gain `count` free Refreshes for each rune you own. */
  | { do: 'sotFreeRefreshPerRune'; count: number }
  /** End of Turn: a minion of each type gains +attack/+health for each rune you own. */
  | { do: 'eotBannersPerRune'; attack: number; health: number }
  // ── Harlan (Buyout) ──
  /** Avenge (`every`), Shop AND combat: Buyout costs `gold` less until its next use. */
  | { do: 'avengeBuyoutDiscount'; every: number; gold: number }
  /** Buyout's price starts (and starts again after each use) at `gold`. */
  | { do: 'buyoutStartsAt'; gold: number }
  /** Buyout gives your minions +attack/+health for each card it takes. */
  | { do: 'buyoutBuffsPerCard'; attack: number; health: number }
  /** Buyout also gets a plain copy of the highest-Tier minion it takes. */
  | { do: 'buyoutCopiesTopTier' }
  /** End of Turn: take the highest-Tier minion in the Shop for free. */
  | { do: 'eotTakeTopTierOffer' }
  /** The Shop after a Buyout draws only your most common type. */
  | { do: 'buyoutTopTribeShop' }
  // ── Odelle (Exhibition) ──
  /** Exhibition triggers the Echo of the minion in the middle. */
  | { do: 'exhibitionMiddleEcho' }
  /** Each Exhibition gives `gold` Gold, up to `perTurn` a turn. */
  | { do: 'exhibitionGold'; gold: number; perTurn: number }
  /** The minion in the middle gains Ward. */
  | { do: 'exhibitionMiddleWard' }
  /** The first Exhibition each turn gets a random minion of a type you do not control. */
  | { do: 'exhibitionFirstNewType' }
  /** End of Turn: Exhibition triggers for each minion between two others of three different types. */
  | { do: 'eotExhibition' }
  /** Exhibition hits all your minions. */
  | { do: 'exhibitionHitsAll' }
  /** Blade Mastery also gives the same Health. */
  | { do: 'bladeMasteryHealth' }
  /** Start of Combat: your `count` left-most minions gain Ward and Flurry for that combat. */
  | { do: 'socWardFlurry'; count: number }
  /** Start of Combat: each of your minions gains Blade Mastery once. */
  | { do: 'socBladeMastery' }
  /** When a minion attacks, your next attacker also gets its Blade Mastery bonus. */
  | { do: 'bladeMasteryBonds' }
  // ── Mimic (Mimicry) ──
  /** Start of Combat: Reclaim (Soren's power) your left-most Echo minion. */
  | { do: 'autoReclaimLeftmostEcho' }
  /** Spoils (Robin's power) as a passive: each minion sold gains `gold` Gold next turn. */
  | { do: 'spoilsPassive'; gold: number }
  /** United Front (Emissary's power) as a passive. */
  | { do: 'unitedFrontPassive' }
  /** Mimicry is pressed (once per turn) instead of opening at Start of Turn, and offers `options` powers. */
  | { do: 'mimicryManual'; options: number }
  /** Start of Turn: a plain copy of a minion that died last combat. */
  | { do: 'sotCopyLastCombatDeath' }
  /** Four Peat (Gorr's power) as a passive. */
  | { do: 'fourPeatPassive' }
  // ── Priestess (Passaria; Duos only) ──
  /** A minion with an Echo you pass gains Rise. */
  | { do: 'passEchoGainsRise' }
  /** Start of Combat: your minions gain +a/+h per card you passed this GAME (owner 2026-11-16; was this turn). */
  | { do: 'socBuffPerPass'; attack: number; health: number }
  /** Passing a Shop spell resets Passaria (usable again this turn). */
  | { do: 'passSpellResetsPassaria' }
  /** Passaria also puts a plain copy of the passed minion in your hand. */
  | { do: 'passariaCopyToHand' }
  /** Every pass you make: your left-most minion and your teammate's left-most minion gain +a/+h. */
  | { do: 'passBuffsLeftmosts'; attack: number; health: number }
  // ── Magician (Magic Hat; Duos only) ──
  /** A Magic Hat copy of a minion with an Echo gains Rise or Taunt at random. */
  | { do: 'hatEchoGainsRiseOrTaunt' }
  /** Each Magic Hat trigger takes `amount` Gold off the Shop upgrade. */
  | { do: 'hatUpgradeDiscount'; amount: number }
  /** Start of Combat (tag-team): a minion both teammates hold copies of: each copy gains the other's stats. */
  | { do: 'socMateCopiesShareStats' }
  /** Magic Hat needs `buys` buys; a minion copy arrives Gilded, a spell copy arrives as `spellCopies`. */
  | { do: 'hatGenesis'; buys: number; spellCopies: number }
  /** Start of Turn: a plain copy of a random card you have passed this game. */
  | { do: 'sotCopyPassedCard' }
  /** Magic Hat has no per-turn cap. */
  | { do: 'hatNoCap' }
  // ── CINDY (Golden Gratitude, Duos only; owner pairings 2026-11-14) ──
  /** Each `every`th friendly death gives the TEAMMATE `cardId`. Per phase (an Avenge), unless `carry`: then it is "When N
   *  friendly minions die", one running count across the Shop and every fight (R-ANCIENT-CARRYOVER-01). */
  | { do: 'avengeTeammateGetsCard'; every: number; cardId: string; carry?: true }
  /** Every `every` Gold spent (a running count since the pick) refreshes the hero power's once-per-game use. */
  | { do: 'goldSpentRefreshesPower'; every: number }
  /** Start of Combat: the left-most minion is Gilded for the fight; an Engraved one stays Gilded. */
  | { do: 'socGildLeftmost' }
  /** Golden Gratitude also Gilds the minion the teammate bought. */
  | { do: 'gratitudeGildsMateBuy' }
  /** Once, at the Start of the Turn after the pick: you and your teammate each get `cardId`. */
  | { do: 'nextTurnTeamCard'; cardId: string }
  /** Golden Gratitude's two copies are Linked: a stat gain on either is gained by the other (`duosLinks.ts`). */
  | { do: 'gratitudeLinksCopies' }
  // ── ANCIENT PASS 2 (owner 2026-11-16) ──
  /** Flash: First or Last's claimed copies arrive Gilded when the side LOSES that combat (gilded as they land). */
  | { do: 'flashGildOnLoss' }
  /** Flash: each claimed First or Last copy also gives its stats to a random living friendly body, permanently. */
  | { do: 'flashClaimGivesStats' }
  /** Frank: a repeating hero Pummel (N) on the lifetime tally; each crossing banks one Clearance stack. */
  | { do: 'pummelClearanceStack'; every: number }
  /** Gambler: a roll of 1 also gets a random Tier 6 spell, a 2 a random Tier 6 minion, a 3 a Discover of a Gift. */
  | { do: 'diceRollGrants' }
  /** Gorr: End of Turn, refresh the Shop with your most common type and freeze it. */
  | { do: 'eotRefreshTopTribeFreeze' }
  /** Hunch: your first `count` targeted spells cast from hand each turn cast twice. */
  | { do: 'firstTargetedSpellsTwice'; count: number }
  /** Juggler: End of Turn, Carnival Coins improve +a/+h per Carnival Coin in hand (War's `jugglerCoinBonus` channel). */
  | { do: 'eotCoinsImprove'; attack: number; health: number }
  /** Keshi: opening (playing) a Triple Reward gives `gold` extra Gold. */
  | { do: 'tripleRewardOpenGold'; gold: number }
  /** Membrance: playing a Gilded minion gives `extra` more Triple Rewards. */
  | { do: 'gildedPlayExtraRewards'; extra: number }
  /** Midas: Start of Combat, a random friendly minion gains Ward for every Gilded minion on Midas's own board. */
  | { do: 'socWardPerGilded' }
  /** Mimic: End of Turn, a friendly minion of each type gains +1/+1 per `every` Shop spells cast this game. */
  | { do: 'eotUnitedFrontPerShopSpells'; every: number }
  /** Nadja: each Goldspring fire also gets `count` random Shop spells, from any Tier. */
  | { do: 'goldspringGrantsSpell'; count: number }
  // ── Rossler (The Light; owner 2026-12-03) ──
  /** COMBAT: when an ENEMY minion dies, a random friendly minion gains its Attack for this combat, `perCombat` times. */
  | { do: 'foeDeathGivesAttack'; perCombat: number }
  /** SHOP: the first `count` minions you buy each turn (2) each also give a random Shop spell of their tier. */
  | { do: 'firstBuyTierSpell'; count: number }
  /** COMBAT: Start of Combat, the left-most minion gains `charges` swings of Immune while attacking. */
  | { do: 'socLeftmostImmune'; charges: number }
  /** SHOP: End of Turn, an exact copy (stats, keywords, Gilded) of the highest-Health minion in the Shop to hand. */
  | { do: 'eotCopyTopHealthShop' }
  /** Your End of Turn effects trigger `extra` more times (added to Chronos, through `endOfTurnRepeats`). */
  | { do: 'eotRepeatsExtra'; extra: number }
  /** COMBAT: Start of Combat, destroy your lowest-Health minion and give its stats to `recipients` friendly minions. */
  | { do: 'socDestroyLowestGiveStats'; recipients: number }
  // CINDARA (owner 2026-12-05): Hoard's Ancients. All six resolve through the combat Hoard body (`QuestCombatMods.ancientHoard`).
  | { do: 'hoardWhelpRises' }
  | { do: 'whelpSummonGold'; gold: number }
  | { do: 'hoardBuffsDragons' }
  | { do: 'hoardFirstGetsWhelp' }
  | { do: 'socTriggerHoard' }
  | { do: 'hoardStep'; amount: number }
  // TOBIN (Tagalong; owner 2026-12-25): each Ancient is a Quest of the hero's own. One counter (`AncientsState.heroQuest`),
  // counted from the pick; `repeat` starts it over after it pays, else it pays once for the run.
  // NEXUS: the rule itself lives in `nexusCore.ts` and in the Core's compiled effects; `ancientCoreIs` answers which one is on.
  | { do: 'core'; kind: 'death' | 'fortune' | 'war' | 'time' | 'bonds' | 'genesis' }
  | { do: 'heroQuest'; goal: HeroQuestGoal; count: number; reward: HeroQuestReward; repeat?: boolean };

/** What a hero Quest counts: cards bought, Shop spells cast, attacks your minions make, minions bought, different minion
 *  types among the minions you play, minions played. */
export type HeroQuestGoal = 'buyCards' | 'castShopSpells' | 'attacks' | 'buyMinions' | 'playTypes' | 'sellMinions' | 'summonMinions';
/** What it pays. The first, second and fifth are standing effects read off `heroQuest.done`; the rest are Discovers. */
export type HeroQuestReward =
  | { kind: 'firstEchoExtra'; extra: number }
  | { kind: 'shopSpellDiscount'; gold: number }
  | { kind: 'discover'; tier: number; count: number; setStats?: { attack: number; health: number } }
  | { kind: 'discoverGildedTopType' }
  | { kind: 'discoverExactBoardCopy' }
  | { kind: 'allTypes' };

export interface AncientPairing {
  /** The Ancient's text for this hero, as shown on the offer and the preview (the owner's words). */
  offerText: string;
  /** The RESOLVED hero-power text (owner ruling 5: "shows the combined power"). `{base}` = the base power's live
   *  text; `{recharge}` = Indy's live recharge Gold; `{gilds}` / `{gildA}` / `{gildH}` = the run's gild count and
   *  the live Bonds total it grants right now; `{aegis}` = Warden's live Aegis grant ("+5 Attack"); `{wardLeft}` =
   *  Ward breaks still needed for Genesis' next copy; `{riseGold}` = Gold the Risen's last combat banked;
   *  `{summons}` / `{timeA}` / `{timeH}` = the Risen's summon count and the Start-of-Turn grant it pays: LIVE during a
   *  fight (the replay's running count, `{timeWhen}` = "This combat"), else the last combat's (`{timeWhen}` = "Last
   *  combat"), R-ANCRISEN-07. Albus: `{timeTier}` = the tier Time's next Discover draws from; `{pummelNow}` /
   *  `{pummelEvery}` = War's live Pummel progress (toward the next payout, the badge rule) and its X. Frank:
   *  `{deathFree}` = " Free buy ready." while a Death free Clearance offer waits; `{stacks}` = War's banked Clearance stacks
   *  (plus those gained so far in the fight on screen); `{genesisTribe}` = the type Genesis would refresh into right now;
   *  `{timeLeft}` = Time's discounted buys left this turn. Xerox: `{xDeathLeft}` = friendly deaths still needed for
   *  Death's next copy (live through a fight); `{pairs}` / `{pairGold}` = the pairs on the board right now and the Gold
   *  they would bank; `{charges}` = Genesis' Copy Machine uses left; `{bond}` = Bonds' live bond state. Soren: `{reclaimGain}` = War's
   *  live +X/+X. Robin: `{refreshLeft}` / `{copyLeft}` = sales still needed for Fortune's next free Refresh / Genesis' next copy;
   *  `{maxGold}` = Time's max Gold so far; `{bondsTypes}` = Bonds' marked types. Braum: `{bDeathLeft}` = friendly deaths
   *  still needed for Death's next payout (live through a fight); `{bTripleGold}` = Gold Fortune's Triple Rewards have
   *  given; `{bGildPlays}` / `{bWarA}` / `{bWarH}` = Gilded minions played and War's Start-of-Combat grant right now;
   *  `{bTier}` = the Shop tier Genesis' Discover draws from; `{bTimeCard}` = the minion Time copies (empty before).
   *  Ayse: `{ayWarGain}` = War's live +X/+X;
   *  `{ayTimeN}` / `{ayTimeA}` / `{ayTimeH}` = Enchanted cards bought this turn and the End-of-Turn grant they give now.
   *  Darah: `{dPummelNow}` / `{dPummelEvery}` =
   *  War's live Pummel progress (live through a fight) and its X; `{dCharges}` = War's banked Swap charges (plus those
   *  gained so far in the fight on screen); `{dSwapped}` = Time's minion swapped away this turn.
   *  Nadja: `{nDeathLeft}` / `{nDeathGold}` =
   *  Death's deaths still needed and the max Gold it has given (both live through a fight); `{nUsesLeft}` = Fortune's
   *  Goldspring uses left this turn; `{nSpent}` / `{nRally}` = War's Gold spent this turn and the Attack its Rally gives.
   *  Brackus: `{smDeathLeft}` = friendly deaths still needed for Death's next Avenge (live through a fight); `{smGoldLeft}` = Gold still to spend for Fortune's next
   *  Discover; `{smWarCopy}` = the Tier 7 War would copy right now; `{smLock}` = the Summit lock as it stands (Genesis adds
   *  40); `{smGenesis}` = Genesis' live Gild state; `{smTimeLeft}` = Time's countdown; `{smBondsTotal}` = what Bonds has
   *  given each Tier 7 so far.
   *  Batch B (2026-11-10): `{mrDeathLeft}` / `{vDeathLeft}` / `{ewDeathLeft}` = friendly deaths still needed for Merrin's /
   *  Emissary's / Emerald Warden's next Avenge (live through a fight); `{mrUsesLeft}` = Pocket Magic uses left this turn;
   *  `{mrTimeLeft}` / `{vGenesisLeft}` = spells still to cast before Merrin's next recharge / Emissary's next Shop spell
   *  (live through a fight); `{vFreeNow}` = whether Emissary's free Shop spell is still open this turn; `{vN}` = United
   *  Front's live +N/+N; `{ewTier}` = your Shop tier; `{ewNow}` = whether Vanguard's button is live (Tier 6) yet;
   *  `{ewTribe}` = the type Bonds would draw right now. */
  powerText: string;
  /** Changes to the hero power's own SHAPE while this pairing is live (Auctioneer: Time makes Pulse passive, Genesis
   *  makes it an untargeted 2 Gold Discover). Stamped on the run at the pick (`AncientsState.powerOverride`) and
   *  folded in by `activePowers`, so the button, the cost coin, the reducer's gates and the bots all read one shape. */
  power?: AncientPowerOverride;
  effects: AncientEffect[];
}

/** The hero-power fields a pairing may override. */
export type AncientPowerOverride = Partial<Pick<HeroPower, 'passive' | 'untargeted' | 'cost' | 'oncePerGame' | 'usesPerTurn' | 'maxUses'>>;

/** Shown for a hero × Ancient with no written pairing. Has no effect. */
export const ANCIENT_NOT_WRITTEN = 'Not written yet.';

/** The pairing registry: hero id → Ancient → pairing. Indy is the MVP hero (owner ruling 5). */
export const ANCIENT_PAIRINGS: Record<string, Partial<Record<AncientId, AncientPairing>>> = {
  // THE STORYTELLER (owner 2026-12-26): "Quests on their own", none of them about Fable. Each pays once.
  tobin: {
    death: {
      offerText: '**Quest:** buy **9** cards. **Reward:** your first **Echo** each turn triggers **2** additional times.',
      powerText: '{base} Buy **9** cards (**{hq}**): your first **Echo** each turn triggers **2** additional times.',
      effects: [{ do: 'heroQuest', goal: 'buyCards', count: 9, reward: { kind: 'firstEchoExtra', extra: 2 } }],
    },
    fortune: {
      offerText: '**Quest:** **Sell** **9** minions. **Reward:** Shop spells cost **1 Gold** less this game.',
      powerText: '{base} **Sell** **9** minions (**{hq}**): Shop spells cost **1 Gold** less this game.',
      effects: [{ do: 'heroQuest', goal: 'sellMinions', count: 9, reward: { kind: 'shopSpellDiscount', gold: 1 } }],
    },
    war: {
      offerText: '**Quest:** attack **13** times with your minions. **Reward:** **Discover** a Tier 7 minion and set its stats to **100/100**.',
      powerText: '{base} Attack **13** times with your minions (**{hq}**): **Discover** a Tier 7 minion and set its stats to **100/100**.',
      effects: [{ do: 'heroQuest', goal: 'attacks', count: 13, reward: { kind: 'discover', tier: 7, count: 1, setStats: { attack: 100, health: 100 } } }],
    },
    genesis: {
      offerText: '**Quest:** summon **13** minions. **Reward:** **Discover** a Gilded minion of your most common type.',
      powerText: '{base} Summon **13** minions (**{hq}**): **Discover** a Gilded minion of your most common type.',
      effects: [{ do: 'heroQuest', goal: 'summonMinions', count: 13, reward: { kind: 'discoverGildedTopType' } }],
    },
    time: {
      offerText: '**Quest:** buy **6** minions. **Reward:** **Discover** an exact copy of a minion you control.',
      powerText: '{base} Buy **6** minions (**{hq}**): **Discover** an exact copy of a minion you control.',
      effects: [{ do: 'heroQuest', goal: 'buyMinions', count: 6, reward: { kind: 'discoverExactBoardCopy' } }],
    },
    bonds: {
      offerText: '**Quest:** play minions of **5** different types. **Reward:** your minions count as every type.',
      powerText: '{base} Play minions of **{hqNeed}** different types (**{hq}**): your minions count as every type.',
      effects: [{ do: 'heroQuest', goal: 'playTypes', count: 5, reward: { kind: 'allTypes' } }],
    },
  },
  // THE SHARD WEAVER (owner 2026-12-27, the questions page).
  nexus: {
    death: {
      offerText: 'The Core gains **Rebirth**.',
      powerText: '{base} The Core gains **Rebirth**.',
      effects: [{ do: 'core', kind: 'death' }],
    },
    fortune: {
      offerText: '**Shards** cost **0 Gold**.',
      powerText: '{base} **Shards** cost **0 Gold**.',
      effects: [{ do: 'core', kind: 'fortune' }],
    },
    war: {
      offerText: 'The Core gains **Ward**. When a minion next to the Core attacks, the Core attacks too.',
      powerText: '{base} The Core gains **Ward**. When a minion next to the Core attacks, the Core attacks too.',
      effects: [{ do: 'core', kind: 'war' }],
    },
    time: {
      offerText: 'Buying a **Shard** triggers the Core\'s **End of Turn**.',
      powerText: '{base} Buying a **Shard** triggers the Core\'s **End of Turn**.',
      effects: [{ do: 'core', kind: 'time' }],
    },
    bonds: {
      offerText: 'The Core\'s **End of Turn** gives all your minions its full Attack and Health.',
      powerText: '{base} The Core\'s **End of Turn** gives all your minions its full Attack and Health.',
      effects: [{ do: 'core', kind: 'bonds' }],
    },
    genesis: {
      offerText: 'When you buy a minion, there is a **50%** chance to add a **Shard** to the Shop.',
      powerText: '{base} When you buy a minion, there is a **50%** chance to add a **Shard** to the Shop.',
      effects: [{ do: 'core', kind: 'genesis' }],
    },
  },
  indy: {
    death: {
      // Rebirth, not Rise (owner 2026-09-25: "change indy's ancient of death to give it rebirth instead of rise. it
      // still gets taunt").
      offerText: 'Masterwork targets gain **Rebirth** and **Taunt**.',
      powerText: 'Make a friendly minion **Gilded**. It also gains **Rebirth** and **Taunt**. Recharges after you spend {recharge} Gold.',
      effects: [{ do: 'powerTargetGainsKeywords', keywords: ['RB', 'T'] }],
    },
    fortune: {
      offerText: '**Selling** a **Gilded** minion gets you a plain copy of it.',
      powerText: '{base} **Selling** a **Gilded** minion gets you a plain copy of it.',
      effects: [{ do: 'sellGildedGetsPlainCopy', count: 1 }],
    },
    war: {
      offerText: '**Gilded** minions gain **+8/+8** when a friendly minion dies, permanently.',
      powerText: '{base} Whenever a friendly minion dies, your **Gilded** minions gain **+8/+8** permanently.',
      effects: [{ do: 'friendlyDeathBuffsGilded', attack: 8, health: 8 }],
    },
    genesis: {
      // Owner 2026-11-16 (Ancient pass 2): "Plain copies" (the copies were always plain; the offer now says so).
      offerText: 'Masterwork gets **2** plain copies of a chosen minion instead.',
      powerText: 'Get **2** plain copies of a friendly minion. Recharges after you spend {recharge} Gold.',
      effects: [{ do: 'powerGivesCopiesInstead', count: 2 }],
    },
    time: {
      offerText: '**Start of Combat:** your right-most minion becomes **Gilded** for that combat.',
      powerText: '{base} **Start of Combat:** your right-most minion becomes **Gilded** for that combat.',
      effects: [{ do: 'socGildRightmost' }],
    },
    bonds: {
      // Owner 2026-09-26: "Ancient of Bonds for Indy -> Masterwork grants +20/+20 for every Gilded minion this game.
      // Can target Gilded minions." The count is `AncientsState.gilds` (see `noteGilded`); gilding a fresh target
      // counts that gild too, so the printed total is what an already-Gilded target would get.
      offerText: 'Masterwork also gives **+20/+20** for every **Gilded** minion this game. It can target **Gilded** minions.',
      powerText: 'Make a friendly minion **Gilded**, or pick a **Gilded** one. It gains **+{gildA}/+{gildH}** (+20/+20 for every **Gilded** minion this game: **{gilds}** so far). Recharges after you spend {recharge} Gold.',
      effects: [{ do: 'powerTargetsGilded' }, { do: 'powerBuffPerGild', attack: 20, health: 20 }],
    },
  },
  // THE WARDEN (owner pairings 2026-09-26, quoted above each entry). Aegis = "Give a friendly minion Ward, then give
  // your minions with Ward +5 Attack."
  warden: {
    death: {
      // "Aegis destroys a friendly minion and gives its Attack and Ward to a friendly minion." The power is REPLACED
      // (judgement call, flagged): the recipient gets the Attack + Ward, and no +5 Attack wave follows. Owner
      // 2026-09-26: the recipient is RANDOM and smart-targeted (a minion without Ward first, else a random Warded one).
      offerText: 'Aegis destroys a friendly minion and gives its Attack and **Ward** to another random friendly minion.',
      powerText: 'Destroy a friendly minion. Give its Attack and **Ward** to another random friendly minion (one without **Ward** first).',
      effects: [{ do: 'aegisDestroyGivesAttackAndWard' }],
    },
    fortune: {
      // "When a Ward breaks in combat, gain 2 gold next turn." Friendly Wards only; one payout per break.
      offerText: 'When one of your **Wards** breaks in combat, gain **2 Gold** next turn.',
      powerText: '{base} When one of your **Wards** breaks in combat, gain **2 Gold** next turn.',
      effects: [{ do: 'wardBreakGold', gold: 2 }],
    },
    war: {
      // Owner 2026-09-26 (replacing "Your next Aegis grants Resilient Ward"): "using aegis on a warded minion grants it
      // resilient ward". A standing rule: every Aegis on a minion that already has Ward upgrades it; the +5 wave stays.
      offerText: 'Aegis on a minion with **Ward** gives it **Resilient Ward** instead. It takes 2 hits to break.',
      powerText: 'Give a friendly minion **Ward**. If it already has **Ward**, it gets **Resilient Ward**. Then give your minions with **Ward** **{aegis}**.',
      effects: [{ do: 'aegisUpgradesWardToResilient' }],
    },
    genesis: {
      // "When 3 Wards break in combat, get a copy of one of the Warded minions." A running count across combats.
      offerText: 'When 3 of your **Wards** break in combat, get a copy of one of those minions.',
      powerText: '{base} When 3 of your **Wards** break in combat, get a copy of one of those minions (**{wardLeft}** more to go).',
      effects: [{ do: 'wardBreaksGetCopy', every: 3 }],
    },
    time: {
      // Owner 2026-11-16 (replacing "End of Turn: give your minions with Ward +5/+5."): "your spells give Ward minions
      // Attack". Judgement call, flagged: +3 Attack per spell, every spell cast (Shop and combat, the all-spells rule).
      offerText: 'When you cast a spell, give your minions with **Ward** **+3 Attack**.',
      powerText: '{base} When you cast a spell, give your minions with **Ward** **+3 Attack**.',
      effects: [{ do: 'spellsGiveWardAttack', attack: 3 }],
    },
    bonds: {
      // "When a Warded minion gains stats, give another Warded minion +5 attack. this doesnt re-trigger itself".
      offerText: 'When a minion with **Ward** gains stats, give another minion with **Ward** **+5 Attack**. This does not trigger itself.',
      powerText: '{base} When a minion with **Ward** gains stats, give another minion with **Ward** **+5 Attack**. This does not trigger itself.',
      effects: [{ do: 'wardedGainBuffsWarded', attack: 5 }],
    },
  },
  // THE AUCTIONEER (hero id `myra`; owner pairings 2026-09-26, quoted above each entry). Pulse = "Trigger a friendly
  // minion's Shout." (free, once per turn).
  myra: {
    death: {
      // "Pulse triggers the chosen minion's Shout an additional time, then destroys it."
      offerText: "Pulse triggers the minion's **Shout** one more time, then destroys it.",
      powerText: "Trigger a friendly minion's **Shout** twice, then destroy it.",
      effects: [{ do: 'pulseRepeatThenDestroy', extra: 1 }],
    },
    fortune: {
      // "Whenever you trigger a Shout during the Shop phase, gain 1 Gold next turn." Owner 2026-11-17: "every 2 Shouts
      // gives 1 Gold next turn" (one running count, carried across turns, with a live countdown).
      offerText: 'Every **2** **Shouts** you trigger in the Shop phase give you **1 Gold** next turn.',
      powerText: '{base} Every **2** **Shouts** you trigger in the Shop phase give you **1 Gold** next turn (**{shoutLeft}** more to go). **{shoutGold} Gold** banked this turn.',
      effects: [{ do: 'shopShoutGold', every: 2, gold: 1 }],
    },
    war: {
      // "The minion you Pulse gains 'Rally: trigger this minion's Shout'". Ancient pass 1 (owner 2026-11-16): "No
      // stacking, but permanent" (the shipped behaviour, now printed).
      offerText: 'The minion you Pulse also gains "**Rally:** trigger this minion\'s **Shout**." It is permanent and does not stack.',
      powerText: '{base} It also gains "**Rally:** trigger this minion\'s **Shout**." It is permanent and does not stack.',
      effects: [{ do: 'pulseGrantsRallyShout' }],
    },
    genesis: {
      // "Pulse becomes: 2g - Discover a Shout minion."
      offerText: 'Pulse becomes: pay **2 Gold** to **Discover** a **Shout** minion.',
      powerText: '**Discover** a **Shout** minion.',
      power: { untargeted: true, cost: 2 },
      effects: [{ do: 'pulseDiscoverShout' }],
    },
    time: {
      // "Pulse becomes passive. Start of Combat: trigger your left-most and right-most Shouts. If you have only one
      // Shout, trigger it once."
      offerText: 'Pulse becomes passive. **Start of Combat:** trigger your left-most and right-most **Shouts**. With only one, trigger it once.',
      powerText: '**Start of Combat:** trigger your left-most and right-most **Shouts**. With only one, trigger it once.',
      power: { passive: true },
      effects: [{ do: 'socTriggerEdgeShouts' }],
    },
    bonds: {
      // "Shout triggers buff adjacent minions +4/+3." Ancient pass 1 (owner 2026-11-16): "End of Turn: trigger your two
      // left-most Shouts." (Drakko × Time's End-of-Turn entry, two minions.)
      offerText: '**End of Turn:** trigger your **2** left-most **Shouts**.',
      powerText: '{base} **End of Turn:** trigger your **2** left-most **Shouts**.',
      effects: [{ do: 'eotTriggerLeftmostShout', count: 2 }],
    },
  },
  // LORD OF THE RISEN (hero id `risen`; owner pairings 2026-09-26, quoted above each entry). Undying = "Give a friendly
  // minion Rise for the next combat."
  risen: {
    death: {
      // "Undying's target gains Rise after rising. (Once per combat.)" Shown as a BLUE Rise.
      offerText: "Undying's target gains **Rise** again after it Rises. Once per combat.",
      powerText: '{base} After it Rises, it gains **Rise** again. Once per combat (**{capLeft}** left this combat).',
      effects: [{ do: 'undyingRegainsRise' }],
    },
    fortune: {
      // "When a minion Rises each combat, gain 1 Gold next turn."
      offerText: 'When one of your minions Rises in combat, gain **1 Gold** next turn.',
      powerText: '{base} When one of your minions Rises in combat, gain **1 Gold** next turn. Last combat: **{riseGold} Gold**.',
      effects: [{ do: 'riseGold', gold: 1 }],
    },
    war: {
      // "The minion chosen by Undying returns with double Attack and attacks immediately." Shown as a RED Rise.
      offerText: 'The minion you pick with Undying Rises with double Attack and attacks immediately.',
      powerText: '{base} When it Rises, it has double Attack and attacks immediately.',
      effects: [{ do: 'undyingReturnsDoubleAndAttacks' }],
    },
    genesis: {
      // "Your summons summon an extra minion in combat." (owner: "adds 1 to any and all summon effects in combat,
      // including rise"; "make sure these count as overflows"; "this also makes echo summons summon an extra body")
      // Owner text trim 2026-09-26: "remove the sentence 'This includes minions that Rise.'" (behaviour unchanged: a
      // Rise still gets its extra copy).
      // Owner 2026-11-16 (Ancient pass 2): "max of 3 per combat" (Rayse Genesis' `limit` budget: the first 3 extras).
      offerText: 'In combat, each minion you summon summons an extra copy. At most **3** extra copies each combat.',
      powerText: '{base} In combat, each minion you summon summons an extra copy. At most **3** extra copies each combat (**{capLeft}** left this combat).',
      effects: [{ do: 'summonsSummonExtra', extra: 1, limit: 3 }],
    },
    time: {
      // "Start of Turn: Give your minions +3/+2 for every minion summoned in combat." (owner: the previous combat only;
      // "summoned counts anything from hand, echo summons, and rising bodies")
      offerText: '**Start of Turn:** give your minions **+3/+2** for each minion you summoned last combat.',
      powerText: '{base} **Start of Turn:** give your minions **+3/+2** for each minion you summoned last combat. {timeWhen}: **{summons}** summoned (**+{timeA}/+{timeH}**).',
      effects: [{ do: 'sotBuffPerCombatSummon', attack: 3, health: 2 }],
    },
    bonds: {
      // "When a minion Rises, trigger an adjacent Echo." (owner: a random one when both neighbours have one; nothing
      // when neither; "this stacks with any other potential effects and triggers")
      offerText: 'When one of your minions Rises, trigger the **Echo** of a minion next to it.',
      powerText: '{base} When one of your minions Rises, trigger the **Echo** of a minion next to it.',
      effects: [{ do: 'riseTriggersAdjacentEcho' }],
    },
  },
  // ALBUS (owner pairings 2026-09-28, quoted above each entry). Empowerment = "Choose a Shop minion. Discover a minion
  // from the tier above it for it to become." (1 Gold, once per turn). The pick replaces the Shop offer.
  albus: {
    death: {
      // "Echo minions discovered from Empowerment gain Rise."
      offerText: 'Minions you **Discover** with Empowerment that have an **Echo** gain **Rise**.',
      powerText: '{base} If it has an **Echo**, it gains **Rise**.',
      effects: [{ do: 'empowerEchoGainsRise' }],
    },
    fortune: {
      // "Minions discovered by Empowerment are free."
      offerText: 'Minions you **Discover** with Empowerment are free.',
      powerText: '{base} It costs **0 Gold**.',
      effects: [{ do: 'empowerFree' }],
    },
    war: {
      // "Pummel (80): Get 2 Strange Revisions. (Once per Combat)" A hero-level Pummel over your minions' damage.
      offerText: '**Pummel (80):** get **2** Strange Revisions. Once per combat. Counts damage dealt by all your minions.',
      powerText: '{base} **Pummel (80):** get **2** Strange Revisions. Once per combat (**{pummelLeft}** left this combat). Counts damage dealt by all your minions (**{pummelNow}/{pummelEvery}**).',
      effects: [{ do: 'pummelGrantsCards', every: 80, count: 2, cardId: 'strangerevision' }],
    },
    genesis: {
      // "Empowerment costs 3g. You also get a copy of the chosen minion sent to your hand."
      offerText: 'Empowerment costs **3 Gold**. You also get a copy of the minion you choose in your hand.',
      powerText: '{base} You also get a copy of it in your hand.',
      power: { cost: 3 },
      effects: [{ do: 'empowerCopyToHand' }],
    },
    time: {
      // "Empowerment becomes Start of Turn: Discover a minion from the tier above you."
      offerText: 'Empowerment becomes passive. **Start of Turn:** **Discover** a minion from the tier above your Shop tier.',
      powerText: '**Start of Turn:** **Discover** a minion from the tier above your Shop tier (**Tier {timeTier}**).',
      power: { passive: true },
      effects: [{ do: 'sotDiscoverTierAbove' }],
    },
    bonds: {
      // "Playing odd tier units grants +3/+3 to friendly odd tier units. Playing even tier units grants +3/+3 to
      // friendly even tier units." The played minion itself is not included (the "other" convention).
      offerText: 'Playing an odd-tier minion gives your other odd-tier minions **+3/+3**. Playing an even-tier minion gives your other even-tier minions **+3/+3**.',
      powerText: '{base} Playing an odd-tier minion gives your other odd-tier minions **+3/+3**. Playing an even-tier minion gives your other even-tier minions **+3/+3**.',
      effects: [{ do: 'playParityBuff', attack: 3, health: 3 }],
    },
  },
  // HUNCH (owner pairings 2026-09-30, quoted above each entry). Rounded Spellbook = "Get a copy of the last spell you
  // cast. Costs 3 Gold, reduced by 1 each turn." (once per turn).
  hunch: {
    death: {
      // "Avenge (4) Improve your spells by +1/+1."
      offerText: '**Avenge (4):** improve your spells by **+1/+1**.',
      powerText: '{base} **Avenge (4):** improve your spells by **+1/+1** (**{avengeNow}/4**). Improved so far: **+{deathA}/+{deathH}**.',
      effects: [{ do: 'avengeImproveSpells', every: 4, attack: 1, health: 1 }],
    },
    fortune: {
      // "Rounded Spellbook also increases max gold by 1."
      offerText: 'Rounded Spellbook also gives you **+1 max Gold**.',
      powerText: '{base} It also gives you **+1 max Gold**. **+{bookGold}** so far.',
      effects: [{ do: 'spellbookMaxGold', gold: 1 }],
    },
    war: {
      // "Shop Spells cast an additional time in combat" (Runebloom Matriarch's rule, from the hero).
      offerText: 'Your **Shop Spells** cast an extra time in combat.',
      powerText: '{base} Your **Shop Spells** cast an extra time in combat.',
      effects: [{ do: 'shopSpellsCastExtraInCombat', extra: 1 }],
    },
    genesis: {
      // "Casting 5 spells resets rounded spellbook at 1g"
      offerText: 'Every **5** spells you cast, Rounded Spellbook recharges and costs **1 Gold**.',
      powerText: '{base} Every **5** spells you cast, it recharges and costs **1 Gold** (**{genesisLeft}** more to go).',
      effects: [{ do: 'spellsRechargeSpellbook', every: 5, price: 1 }],
    },
    time: {
      // "Spells from rounded spellbook cast twice."
      offerText: 'Spells you get from Rounded Spellbook cast **twice**.',
      powerText: '{base} The copy casts **twice**.',
      effects: [{ do: 'spellbookCastsTwice', mult: 2 }],
    },
    bonds: {
      // "Casting spells grants your left and right-most minion +2/+3."
      // Owner 2026-11-16 (Ancient pass 2), replaced: "Your first 3 targeted spells each turn cast twice." (cast from hand: the from-hand gate)
      offerText: 'Your first **3** targeted spells each turn cast **twice**.',
      powerText: '{base} Your first **3** targeted spells each turn cast **twice** (**{hTargetLeft}** left this turn).',
      effects: [{ do: 'firstTargetedSpellsTwice', count: 3 }],
    },
  },
  // FRANTIC FRANK (owner pairings 2026-09-30, quoted above each entry). Clearance = "Refresh the Shop. Its minions cost
  // 2 Gold this turn." (1 Gold, once per turn). "Clearance minions" = minions bought from a Clearance-marked Shop.
  frank: {
    death: {
      // Owner 2026-09-30 (replacing "makes the Shop free this turn"): "make death - destroy leftmost minion and makes the
      // first minion you buy from clearance free".
      offerText: 'Clearance also destroys your left-most minion. The first minion you buy from it is free.',
      powerText: 'Destroy your left-most minion. Refresh the Shop. Its minions cost 2 Gold this turn, and the first one you buy is free.{deathFree}',
      effects: [{ do: 'clearanceDestroyFirstFree' }],
    },
    fortune: {
      // "Clearance minions sell for 2g"
      offerText: 'Minions you buy from Clearance **Sell** for **2 Gold**.',
      powerText: '{base} Minions you buy from it **Sell** for **2 Gold**.',
      effects: [{ do: 'clearanceSellValue', gold: 2 }],
    },
    war: {
      // "Avenge (3): Gain a Clearance stack. * this lets clearance be used more than once per turn, up to however many
      // stacks they have". Stacks are kept until used; a use once the turn's own Clearance is spent takes one.
      // Owner 2026-11-16 (Ancient pass 2): "Pummel instead of Avenge", "pummel (300)". A repeating hero Pummel on the lifetime tally (no cap
      // was named): every 300 damage your minions deal is one stack, live.
      offerText: '**Pummel (300):** gain a Clearance stack. Each stack lets you use Clearance one more time. Counts damage dealt by all your minions.',
      powerText: '{base} **Pummel (300):** gain a Clearance stack. Each stack is one more use (**{stacks}** banked). Counts damage dealt by all your minions (**{fkPummelNow}/{fkPummelEvery}**).',
      effects: [{ do: 'pummelClearanceStack', every: 300 }],
    },
    genesis: {
      // "Clearance costs 3g but refreshes with minions of your most common type."
      offerText: 'Clearance costs **3 Gold**, and it refreshes the Shop with minions of your most common type.',
      powerText: 'Refresh the Shop with minions of your most common type{genesisTribe}. Its minions cost 2 Gold this turn.',
      power: { cost: 3 },
      effects: [{ do: 'clearanceTopTribe' }],
    },
    time: {
      // "Clearance becomes 'The first 3 minions you buy each turn cost 2g.'"
      offerText: 'Clearance becomes passive: the first **3** minions you buy each turn cost **2 Gold**.',
      powerText: 'The first **3** minions you buy each turn cost **2 Gold** (**{timeLeft}** left this turn).',
      power: { passive: true },
      effects: [{ do: 'firstBuysCost', count: 3, price: 2 }],
    },
    bonds: {
      // "Selling Clearance minions grants the minions stats to a random friendly minion."
      offerText: '**Selling** a minion you bought from Clearance gives its stats to a random friendly minion.',
      powerText: '{base} **Selling** a minion you bought from it gives its stats to a random friendly minion.',
      effects: [{ do: 'clearanceSaleGivesStats' }],
    },
  },
  // XEROX (owner pairings 2026-10-02, quoted above each entry). Copy Machine = "Summon an exact copy of a friendly
  // minion. Needs a free board slot. Once per game." Every "copy" below is Copy Machine's exact copy, except Time's,
  // which is a PLAIN copy (owner 2026-12-11).
  xerox: {
    death: {
      // "Avenge (5): Summon a copy of your highest attack minion"
      offerText: '**Avenge (5):** summon a copy of your highest Attack minion.',
      powerText: '{base} **Avenge (5):** summon a copy of your highest Attack minion (**{xDeathLeft}** more to go).',
      effects: [{ do: 'avengeCopyTopAttack', every: 5 }],
    },
    fortune: {
      // "Gain 4g next turn for every pair you have on board" (owner 2026-11-16, Mike's tune: 3 Gold instead of 4)
      offerText: '**End of Turn:** gain **3 Gold** next turn for every pair of minions on your board.',
      powerText: '{base} **End of Turn:** gain **3 Gold** next turn for every pair of minions on your board (**{pairs}** now: **{pairGold} Gold**).',
      effects: [{ do: 'pairsGoldNextTurn', gold: 3 }],
    },
    war: {
      // "Start of Combat: Summon a copy of your highest health minion". Owner 2026-11-16: "start of combat: when you have
      // space, summon a copy of your highest health minion" (a full board waits for the first open slot, R-SPACE-PENDING-01).
      offerText: '**Start of Combat:** summon a copy of your highest Health minion as soon as you have room.',
      powerText: '{base} **Start of Combat:** summon a copy of your highest Health minion as soon as you have room.',
      effects: [{ do: 'socCopyTopHealth' }],
    },
    genesis: {
      // "Gain another charge of Copy Machine". Owner 2026-11-16: "only 1 can be used per turn" (`xeroxUsedWave`).
      offerText: 'Copy Machine gains another use. Only one use each turn.',
      powerText: 'Summon an exact copy of a friendly minion. Needs a free board slot. Uses left: **{charges}**. Only one use each turn.{xUsedNow}',
      effects: [{ do: 'copyMachineExtraCharge', charges: 1 }],
    },
    time: {
      // "Start of Turn: Get a copy of a minion you control." Owner 2026-12-11: "should be get a basic copy, not an exact
      // copy": a PLAIN copy (the printed card, none of its buffs, never Gilded).
      offerText: '**Start of Turn:** get a plain copy of a random minion you control.',
      powerText: '{base} **Start of Turn:** get a plain copy of a random minion you control.',
      effects: [{ do: 'sotCopyToHand' }],
    },
    bonds: {
      // "The copy and the original are bound. Stats one gains, the other gains too. * if this triples, the effect breaks"
      offerText: 'The copy and the original are bound: when one gains stats, the other gains them too. A triple breaks the bond.',
      powerText: '{base} The copy and the original are bound: when one gains stats, the other gains them too. A triple breaks the bond.{bond}',
      effects: [{ do: 'copyMachineBonds' }],
    },
  },
  // TRADESMAN (hero id `hermithank`; owner pairings 2026-10-02, quoted above each entry). Frugal is PASSIVE: "Shop
  // minions cost 2 Gold. Shop upgrades cost 1 more, and rerolls cost 2 Gold." So every pairing adds to it. "A
  // Refresh" is every Shop refresh the Ancients meter counts (paid, free, a power's), never the turn-start roll.
  hermithank: {
    death: {
      // "Avenge (3): Gain a free Refresh"
      offerText: '**Avenge (3):** gain a free Refresh.',
      powerText: '{base} **Avenge (3):** gain a free Refresh (**{tDeathLeft}** more to go). Free Refreshes banked: **{freeRolls}**.',
      effects: [{ do: 'avengeFreeRefresh', every: 3 }],
    },
    fortune: {
      // Owner 2026-12-02: "it should just add a tick of a free refresh ... it's a max of 1 free refresh per shop with a
      // minion purchase". The first minion bought from each Shop banks one free Refresh (the same `freeRolls` count the
      // Refresh button shows). Was (2026-10-02): "your next refresh costs 0", a separate flag the counter never showed.
      offerText: 'The first minion you buy from each Shop gives you a free Refresh.',
      powerText: '{base} The first minion you buy from each Shop gives you a free Refresh. Free Refreshes: **{freeRolls}**. This Shop: **{tShopBuy}**.',
      effects: [{ do: 'buyNextRefreshFree' }],
    },
    war: {
      // "Your minions gain Rally: Gain 1g next turn"
      offerText: 'Your minions gain "**Rally:** gain **1 Gold** next turn."',
      powerText: '{base} Your minions have "**Rally:** gain **1 Gold** next turn." **{rallyGold} Gold** banked for next turn.',
      effects: [{ do: 'minionsRallyGold', gold: 1 }],
    },
    genesis: {
      // "Every 2 Refreshes, cast Lasso."
      offerText: 'Every **2** Refreshes, cast **Lasso**.',
      powerText: '{base} Every **2** Refreshes, cast **Lasso** (**{lassoLeft}** more to go).',
      effects: [{ do: 'refreshesCastSpell', every: 2, spellId: 'lasso' }],
    },
    time: {
      // "End of Turn: Reduce the cost of upgrading the Shop by 3."
      offerText: '**End of Turn:** reduce the cost of upgrading the Shop by **3**.',
      powerText: '{base} **End of Turn:** reduce the cost of upgrading the Shop by **3**.{upgradeNow}',
      effects: [{ do: 'eotUpgradeDiscount', amount: 3 }],
    },
    bonds: {
      // "Refreshing the shop reduces the cost of upgrading the Shop by 1."
      offerText: 'Refreshing the Shop reduces the cost of upgrading the Shop by **1**.',
      powerText: '{base} Refreshing the Shop reduces the cost of upgrading the Shop by **1**.{upgradeNow}',
      effects: [{ do: 'refreshUpgradeDiscount', amount: 1 }],
    },
  },
  // SOREN (owner pairings 2026-10-02, quoted above each entry). Reclaim = "Choose a friendly minion. At the start of
  // combat, destroy it and resummon a copy when there is room." (free, once per turn).
  soren: {
    death: {
      // "Echoes triggered by Reclaim trigger an additional time."
      offerText: 'The **Echo** Reclaim triggers fires an extra time.',
      powerText: '{base} Its **Echo** triggers an extra time.',
      effects: [{ do: 'reclaimEchoExtra', extra: 1 }],
    },
    fortune: {
      // Owner 2026-11-17 (replacing "Reclaim works in Shop phase instead. Gain 5g when it is used."): "Target a
      // friendly minion to destroy it and gain 4 Gold." Owner 2026-11-18: 1 Gold, not 4. No copy comes back.
      offerText: 'Reclaim becomes: target a friendly minion to destroy it and gain **1 Gold**.',
      powerText: 'Target a friendly minion to destroy it and gain **1 Gold**.',
      effects: [{ do: 'reclaimInShop', gold: 1 }],
    },
    war: {
      // "Reclaimed minions gain +10/+10 on re-summon. Start of Turn: Improve this." Owner 2026-10-02: "fight only, but
      // engraving etc would carry it back".
      offerText: 'Reclaimed minions gain **+10/+10** when they return. **Start of Turn:** improve this by **+10/+10**.',
      powerText: '{base} The copy gains **+{reclaimGain}/+{reclaimGain}** for that combat. **Start of Turn:** improve this by **+10/+10**.',
      effects: [{ do: 'reclaimGainImproves', amount: 10 }],
    },
    genesis: {
      // "Reclaim grants a plain copy of the minion you target, but it is locked for 3 turns."
      offerText: 'Reclaim also gets you a plain copy of the minion you choose. It is locked for **3** turns.',
      powerText: '{base} You also get a plain copy of it in your hand, locked for **3** turns.',
      effects: [{ do: 'reclaimCopyLocked', turns: 3 }],
    },
    time: {
      // "Reclaim summons twice."
      offerText: 'Reclaim resummons **2** copies.',
      powerText: 'Choose a friendly minion. At the start of combat, destroy it and resummon **2** copies when there is room.',
      effects: [{ do: 'reclaimSummonsTwice', copies: 2 }],
    },
    bonds: {
      // "When the reclaimed minion summons, grant its attack to adjacent minions." Owner 2026-10-02: "That fight only".
      offerText: 'When a Reclaimed minion returns, the minions next to it gain its Attack.',
      powerText: '{base} When it returns, the minions next to it gain its Attack for that combat.',
      effects: [{ do: 'reclaimBondsAdjacent' }],
    },
  },
  // ROBIN (owner pairings 2026-10-02, quoted above each entry). Spoils (passive) = "For each minion you sell, gain 1 Gold
  // next turn." A Spoils count is one sale.
  robin: {
    death: {
      // Owner 2026-11-16 (replacing "Minions you summon gain +3/+2 for every minion you sold this turn."): "Avenge (3): get a
      // Buddy Buddy" (Gildmaster's Avenge primitive: one running count across the Shop and combat).
      offerText: '**Avenge (3):** get a **Buddy Buddy**.',
      powerText: '{base} **Avenge (3):** get a **Buddy Buddy** (**{gmDeathLeft}** more to go).',
      effects: [{ do: 'avengeGrantCard', every: 3, cardId: 'buddy' }],
    },
    fortune: {
      // "Every 2 minions sold also grants a free refresh."
      offerText: 'Every **2** minions you **Sell** also give you a free Refresh.',
      powerText: '{base} Every **2** minions you **Sell** also give you a free Refresh (**{refreshLeft}** more to go).',
      effects: [{ do: 'sellsGrantFreeRefresh', every: 2 }],
    },
    war: {
      // "Give your left-most minion +2/+3 every time you sell a minion."
      offerText: 'Whenever you **Sell** a minion, give your left-most minion **+2/+3**.',
      powerText: '{base} Whenever you **Sell** a minion, give your left-most minion **+2/+3**.',
      effects: [{ do: 'saleBuffsLeftmost', attack: 2, health: 3 }],
    },
    genesis: {
      // "When you sell 7 minions, get a copy of one of them."
      offerText: 'Every **7** minions you **Sell**, get a plain copy of one of them.',
      powerText: '{base} Every **7** minions you **Sell**, get a plain copy of one of them (**{copyLeft}** more to go).',
      effects: [{ do: 'sellsGetCopy', every: 7 }],
    },
    time: {
      // "End of Turn: Increase your max gold by 1"
      offerText: '**End of Turn:** gain **+1 max Gold**.',
      powerText: '{base} **End of Turn:** gain **+1 max Gold**. **+{maxGold}** so far.',
      effects: [{ do: 'eotMaxGold', gold: 1 }],
    },
    bonds: {
      // "Selling a minion makes the next of its tribe cost 2g."
      offerText: '**Selling** a minion makes the next minion of its type you buy cost **2 Gold**.',
      powerText: '{base} **Selling** a minion makes the next minion of its type you buy cost **2 Gold**.{bondsTypes}',
      effects: [{ do: 'saleDiscountsTribe', price: 2 }],
    },
  },
  // RE-PETE (owner pairings 2026-10-02, quoted above each entry). Second Hand (passive) = "At the end of every 3rd turn,
  // get a plain copy of the left-most card in your hand." Its copies are PLAIN by default (which is what Genesis changes).
  repete: {
    death: {
      // "Get a copy of the last minion that died in combat" (owner 2026-10-02: "Yours only")
      offerText: '**After combat:** get a plain copy of the last friendly minion that died in it.',
      powerText: '{base} **After combat:** get a plain copy of the last friendly minion that died in it.',
      effects: [{ do: 'combatLastDeathCopy' }],
    },
    fortune: {
      // "When you buy 6 cards, discover one of them. It's locked in your hand for 1 turn." (owner 2026-10-02: "Offer spells too")
      offerText: 'Every **6** cards you buy, Discover one of them. It is locked in your hand for **1** turn.',
      powerText: '{base} Every **6** cards you buy, Discover one of them. It is locked in your hand for **1** turn (**{rBuysLeft}** more to go).',
      effects: [{ do: 'buysDiscoverLocked', every: 6, turns: 1 }],
    },
    war: {
      // Owner 2026-11-16 (replacing "Minions Second Hand copies gain +10/+10, improving each trigger"): "playing a duplicate
      // card gives your other minions +4/+4". A duplicate = a minion played while you control another of the same card
      // (judgement call: board only, the "minions you control" rule; a Gilded and a plain copy are the same card).
      offerText: 'When you play a minion you already control a copy of, give your other minions **+4/+4**.',
      powerText: '{base} When you play a minion you already control a copy of, give your other minions **+4/+4**.',
      effects: [{ do: 'duplicatePlayBuffsOthers', attack: 4, health: 4 }],
    },
    genesis: {
      // "Copied minions are now exact copies"
      offerText: 'Second Hand makes **exact** copies.',
      powerText: 'At the end of every 3rd turn, get an **exact** copy of the left-most card in your hand.',
      effects: [{ do: 'secondHandExact' }],
    },
    time: {
      // "second hand triggers every 2 turns instead"
      offerText: 'Second Hand triggers every **2** turns instead.',
      powerText: 'At the end of every **2nd** turn, get a plain copy of the left-most card in your hand. Next: {shNext}.',
      effects: [{ do: 'secondHandEvery', turns: 2 }],
    },
    bonds: {
      // Owner 2026-11-16 (replacing "Second Hand copies your left-most and right-most minions instead"): "When you Discover
      // a card, your spell power improves by +1/+1." Second Hand is its native self.
      offerText: 'When you **Discover** a card, improve your spells by **+1/+1**.',
      powerText: '{base} When you **Discover** a card, improve your spells by **+1/+1**. Improved so far: **+{rBondsA}/+{rBondsH}**.',
      effects: [{ do: 'discoverImprovesSpells', attack: 1, health: 1 }],
    },
  },
  // GORR (owner pairings 2026-10-02, quoted above each entry). Four Peat (passive) = "When you buy 3 minions in a turn,
  // get a plain copy of one of them at random."
  gorr: {
    death: {
      // "Avenge (6): Get a copy of a minion you bought last turn."
      offerText: '**Avenge (6):** get a plain copy of a minion you bought last turn.',
      powerText: '{base} **Avenge (6):** get a plain copy of a minion you bought last turn (**{gDeathLeft}** more to go).',
      effects: [{ do: 'avengeCopyLastTurnBuy', every: 6 }],
    },
    fortune: {
      // "The first minion you buy each turn is free."
      offerText: 'The first minion you buy each turn is **free**.',
      powerText: '{base} The first minion you buy each turn is **free**.{gFreeNow}',
      effects: [{ do: 'firstMinionFree' }],
    },
    war: {
      // "pummel (200): get a copy of a minion in your warband."
      // Owner 2026-11-16 (Ancient pass 2): "add a cap", "once per turn" (Pummel counts combat damage, one fight a turn: one payout a fight).
      offerText: '**Pummel (200):** get a plain copy of a random friendly minion. Once per turn. Counts damage dealt by all your minions.',
      powerText: '{base} **Pummel (200):** get a plain copy of a random friendly minion. Once per turn (**{pummelLeft}** left this turn). Counts damage dealt by all your minions (**{gPummelNow}/{gPummelEvery}**).',
      effects: [{ do: 'pummelCopyWarband', every: 200, perCombat: 1 }],
    },
    genesis: {
      // "get a second copy of the first minion you buy each turn"
      offerText: 'The first minion you buy each turn also gives you a plain copy of it.',
      powerText: '{base} The first minion you buy each turn also gives you a plain copy of it.{gFirstNow}',
      effects: [{ do: 'firstBuyExtraCopy' }],
    },
    time: {
      // "End of Turn: Get a random copy of a minion you bought this turn."
      // Owner 2026-11-16 (Ancient pass 2), replaced: "End of Turn, refresh the Shop with your most common type and freeze it".
      offerText: '**End of Turn:** refresh the Shop with minions of your most common type and freeze it.',
      powerText: '{base} **End of Turn:** refresh the Shop with minions of your most common type{gTimeTribe} and freeze it.',
      effects: [{ do: 'eotRefreshTopTribeFreeze' }],
    },
    bonds: {
      // "When you buy 3 cards, give them +2/+2 and improve this." Owner 2026-12-29: "+5/+5 from +2/+2, improves by 5/5".
      offerText: 'Every **3** cards you buy, give those minions **+5/+5** and improve this by **+5/+5**.',
      powerText: '{base} Every **3** cards you buy, give those minions **+{gBondsGain}/+{gBondsGain}** and improve this by **+5/+5** (**{gBondsLeft}** more to go).',
      effects: [{ do: 'buysBuffImproves', every: 3, amount: 5 }],
    },
  },
  // BRAUM (hero id `bram`; owner pairings 2026-10-06, quoted above each entry). Investment (1 Gold, once per turn) =
  // "Invest 1 Gold. After investing 4, get a random Gilded minion, then reset."
  bram: {
    death: {
      // "Investment becomes: When 16 friendly minions die, get a random Gilded minion." Passive; repeats every 16.
      offerText: 'Investment becomes: when **16** friendly minions die, get a random **Gilded** minion.',
      powerText: 'When **16** friendly minions die, get a random **Gilded** minion (**{bDeathLeft}** more to go).',
      power: { passive: true },
      effects: [{ do: 'deathsGetGildedMinion', every: 16 }],
    },
    fortune: {
      // "Investment is free. Triple rewards also grant 3 gold."
      offerText: 'Investment is **free**. Triple Rewards also give you **3 Gold**.',
      powerText: 'Invest for free. After investing **4** times, get a random **Gilded** minion, then reset. Triple Rewards also give you **3 Gold** (**{bTripleGold} Gold** so far).',
      power: { cost: 0 },
      effects: [{ do: 'tripleRewardGold', gold: 3 }],
    },
    war: {
      // "Start of Combat: Give your minions +8/+8 for every Gilded minion you've played this game."
      // Ancient pass 1 (owner 2026-11-16, Mike's suggestion): the buff is permanent.
      offerText: '**Start of Combat:** give your minions **+8/+8** permanently for every **Gilded** minion you have played this game.',
      powerText: '{base} **Start of Combat:** give your minions **+8/+8** permanently for every **Gilded** minion you have played this game (**{bGildPlays}** played: **+{bWarA}/+{bWarH}**).',
      effects: [{ do: 'socBuffPerGildedPlayed', attack: 8, health: 8, permanent: true }],
    },
    genesis: {
      // "Discover the minion from Investment. It is always of your current tier."
      offerText: 'Investment lets you **Discover** its **Gilded** minion instead, always from your Shop tier.',
      powerText: 'Invest **1 Gold**. After investing **4**, **Discover** a **Gilded** minion from your Shop tier (Tier **{bTier}**), then reset.',
      effects: [{ do: 'investmentDiscoverCurrentTier' }],
    },
    time: {
      // "Investment becomes: Discover a Tier 5 minion. Start of Turn: Get another copy." Read as: a once-per-game 1 Gold
      // Discover, then a plain copy of the pick every Start of Turn for the rest of the run (flagged for the owner).
      offerText: 'Investment becomes: **Discover** a **Tier 5** minion. **Start of Turn:** get another copy of it.',
      powerText: '**Discover** a **Tier 5** minion. Once per game. **Start of Turn:** get a plain copy of it.{bTimeCard}',
      power: { oncePerGame: true },
      effects: [{ do: 'investmentDiscoverTierCopies', tier: 5 }],
    },
    bonds: {
      // "When you play a Gilded minion, give your minions +8/+8."
      // Ancient pass 1 (owner 2026-11-16, Mike's idea A): "Start of Combat, triple your Neutral minions' stats."
      offerText: '**Start of Combat:** triple the stats of your Neutral minions.',
      powerText: '{base} **Start of Combat:** triple the stats of your Neutral minions for that combat.',
      effects: [{ do: 'socTripleNeutrals' }],
    },
  },
  // AYSE (hero id `cia`; owner pairings 2026-10-06, quoted above each entry). Lucky Seat (passive) = "Buy 3 Enchanted
  // cards for a reward." Completing / triggering Lucky Seat = the 3rd Enchanted buy, which pays the queued suit.
  cia: {
    death: {
      // "Echo cards are always enchanted."
      offerText: '**Echo** cards in your Shop are always **Enchanted**.',
      powerText: '{base} **Echo** cards in your Shop are always **Enchanted**.',
      effects: [{ do: 'echoAlwaysEnchanted' }],
    },
    fortune: {
      // "Enchanted cards cost 2g"
      offerText: '**Enchanted** cards cost **2 Gold**.',
      powerText: '{base} **Enchanted** cards cost **2 Gold**.',
      effects: [{ do: 'enchantedCost', price: 2 }],
    },
    war: {
      // "When you buy an Enchanted minion, give it +3/+3 and improve this."
      offerText: 'When you buy an **Enchanted** minion, give it **+3/+3** and improve this by **+3/+3**.',
      powerText: '{base} When you buy an **Enchanted** minion, give it **+{ayWarGain}/+{ayWarGain}** and improve this by **+3/+3**.',
      effects: [{ do: 'enchantedBuyBuffImproves', amount: 3 }],
    },
    genesis: {
      // "When you complete Lucky Seat, get a copy of one of the minions purchased."
      offerText: 'When you complete Lucky Seat, get a plain copy of one of the **Enchanted** minions you bought for it.',
      powerText: '{base} When you complete it, get a plain copy of one of the **Enchanted** minions you bought for it.',
      effects: [{ do: 'luckySeatCopyPurchased' }],
    },
    time: {
      // "End of Turn: Give your minions +3/+3 for every Enchanted card purchased this turn."
      offerText: '**End of Turn:** give your minions **+3/+3** for each **Enchanted** card you bought this turn.',
      powerText: '{base} **End of Turn:** give your minions **+3/+3** for each **Enchanted** card you bought this turn (**{ayTimeN}** bought: **+{ayTimeA}/+{ayTimeH}**).',
      effects: [{ do: 'eotBuffPerEnchantedBuy', attack: 3, health: 3 }],
    },
    bonds: {
      // "Triggering Lucky Seat grants your left and right-most minions +5/+6."
      // Back since 2026-12-29 (owner, "Bring back the earlier version"): "needs only 2" became Lucky Seat itself.
      offerText: 'When you complete Lucky Seat, give your left-most and right-most minions **+5/+6**.',
      powerText: '{base} When you complete it, give your left-most and right-most minions **+5/+6**.',
      effects: [{ do: 'luckySeatBuffsEdges', attack: 5, health: 6 }],
    },
  },
  // DARAH (owner pairings 2026-10-06, quoted above each entry). Swap = "Swap a friendly minion with a random minion in the
  // Shop." (free, once per turn). "The minion you swap" is the friendly one Swap sends to the Shop; "the minion swapped
  // with" is the Shop minion it brings in.
  darah: {
    death: {
      // "Swapping an Echo minion triggers its effect first."
      offerText: 'Swapping a minion with an **Echo** triggers its **Echo** first.',
      powerText: '{base} If it has an **Echo**, its **Echo** triggers first.',
      effects: [{ do: 'swapEchoFirst' }],
    },
    fortune: {
      // "Swapped minions are free." Owner 2026-11-19: "costs 2g instead of 0g". Owner 2026-12-06: "change darah's ancient of
      // fortune back to the swapped minion is free instead of 2g".
      offerText: 'Minions you Swap into the Shop are free to buy back.',
      powerText: '{base} The minion you send to the Shop costs **0 Gold** to buy back.',
      effects: [{ do: 'swapFree', price: 0 }],
    },
    war: {
      // "Pummel (140): Get a charge of Swap. (Once per combat.)" Ancient pass 1 (owner 2026-11-16, Mike's suggestion):
      // Pummel (200), and it can pay TWICE per combat instead of once.
      offerText: '**Pummel (200):** get a charge of Swap. Twice per combat. Counts damage dealt by all your minions. Each charge is one more Swap, kept until used.',
      powerText: '{base} **Pummel (200):** get a charge of Swap. Twice per combat (**{pummelLeft}** left this combat). Counts damage dealt by all your minions (**{dPummelNow}/{dPummelEvery}**). Each charge is one more Swap (**{dCharges}** banked).',
      effects: [{ do: 'pummelSwapCharge', every: 200, perCombat: 2 }],
    },
    genesis: {
      // "Swap grants a copy of the minion swapped with."
      offerText: 'Swap also gets you a plain copy of the minion it brings in from the Shop.',
      powerText: '{base} You also get a plain copy of the minion it brings in.',
      effects: [{ do: 'swapCopyIncoming' }],
    },
    time: {
      // "End of Turn: Get a copy of the minion you swapped." Ancient pass 1 (owner 2026-11-16): "Gain the Lasso card
      // effect." Read as End of Turn: cast Lasso (steal a random minion from the Shop). Owner 2026-11-19: also at Start
      // of Turn.
      offerText: '**Start of Turn** and **End of Turn:** cast **Lasso**.',
      powerText: '{base} **Start of Turn** and **End of Turn:** cast **Lasso**.',
      effects: [{ do: 'sotCastSpell', spellId: 'lasso' }, { do: 'eotCastSpell', spellId: 'lasso' }],
    },
    bonds: {
      // "Swapped minions gain each others stats."
      offerText: "The two minions Swap trades gain each other's stats.",
      powerText: "{base} The two minions gain each other's stats.",
      effects: [{ do: 'swapExchangeStats' }],
    },
  },
  // NADJA (owner pairings 2026-10-06, quoted above each entry). Goldspring = "Gain 1 maximum Gold." (3 Gold, once per turn).
  nadja: {
    death: {
      // "Goldspring becomes: Avenge (6): Gain 1 max gold."
      offerText: 'Goldspring becomes passive. **Avenge (6):** gain **+1 max Gold**.',
      powerText: '**Avenge (6):** gain **+1 max Gold** (**{nDeathLeft}** more to go). **+{nDeathGold}** so far.',
      power: { passive: true },
      effects: [{ do: 'avengeMaxGold', every: 6, gold: 1 }],
    },
    fortune: {
      // "Goldspring can be used twice per turn and costs 2 gold."
      offerText: 'Goldspring costs **2 Gold** and can be used **twice** each turn.',
      powerText: '{base} Use it **twice** each turn (**{nUsesLeft}** left this turn).',
      power: { cost: 2, usesPerTurn: 2 },
      effects: [],
    },
    war: {
      // "Start of Combat: Your left-most minion gains Rally: give your minions +3 attack per gold spent this turn."
      // Owner 2026-11-16 (Ancient pass 2): +2 Attack per Gold instead of +3.
      offerText: '**Start of Combat:** your left-most minion gains "**Rally:** give your minions **+2 Attack** for each Gold spent this turn."',
      powerText: '{base} **Start of Combat:** your left-most minion gains "**Rally:** give your minions **+2 Attack** for each Gold spent this turn." (**{nSpent}** spent: **+{nRally}** Attack.)',
      effects: [{ do: 'socRallyPerGoldSpent', attack: 2 }],
    },
    genesis: {
      // "Goldspring also grants a random minion."
      // Owner 2026-11-16 (Ancient pass 2), replaced: "Goldspring also gives a random Shop spell from any Tier."
      offerText: 'Goldspring also gets you a random Shop spell of any tier.',
      powerText: '{base} Also get a random Shop spell of any tier.',
      effects: [{ do: 'goldspringGrantsSpell', count: 1 }],
    },
    time: {
      // "Goldspring becomes: End of Turn: Gain +1 max gold."
      offerText: 'Goldspring becomes passive. **End of Turn:** gain **+1 max Gold**.',
      powerText: '**End of Turn:** gain **+1 max Gold**. **+{maxGold}** so far.',
      power: { passive: true },
      effects: [{ do: 'eotMaxGold', gold: 1 }],
    },
    bonds: {
      // "Give 2 random minions +2/+4 whenever you spend gold."
      offerText: 'Whenever you spend Gold, give **2** random friendly minions **+2/+4**.',
      powerText: '{base} Whenever you spend Gold, give **2** random friendly minions **+2/+4**.',
      effects: [{ do: 'spendGoldBuffsRandom', count: 2, attack: 2, health: 4 }],
    },
  },
  // BRACKUS (owner pairings 2026-10-06, quoted above each entry). Summit (passive) = "At the start of the game, Discover a
  // Tier 7 minion. It is locked until you spend 70 Gold."
  brackus: {
    death: {
      // "Avenge (3) Give all Tier 7 minions +6/+6." (owner: "this works in hand/shop")
      // Ancient pass 1 (owner 2026-11-16): "Tiers 5 and 6 instead of Tier 7".
      offerText: '**Avenge (3):** give all Tier 5 and Tier 6 minions **+6/+6**, in your warband, your hand and the Shop.',
      powerText: '{base} **Avenge (3):** give all Tier 5 and Tier 6 minions **+6/+6**, in your warband, your hand and the Shop (**{smDeathLeft}** more to go).',
      effects: [{ do: 'avengeBuffTier7', every: 3, attack: 6, health: 6, tiers: [5, 6] }],
    },
    fortune: {
      // "When you spend 50g, Discover a Tier 7 minion."
      offerText: 'Every **50 Gold** spent, **Discover** a **Tier 7** minion.',
      powerText: '{base} Every **50 Gold** spent, **Discover** a **Tier 7** minion (**{smGoldLeft}** Gold to go).',
      effects: [{ do: 'goldSpentDiscoverTier7', every: 50 }],
    },
    war: {
      // "Start of Combat: When you have space, summon a copy of your Tier 7 minion."
      // Ancient pass 1 (owner 2026-11-16): "summon a copy, and get one too if you have room".
      offerText: '**Start of Combat:** summon a copy of your left-most Tier 7 minion as soon as you have room. Also get a plain copy of it if your hand has room.',
      powerText: '{base} **Start of Combat:** summon a copy of your left-most Tier 7 minion as soon as you have room. Also get a plain copy of it if your hand has room.{smWarCopy}',
      effects: [{ do: 'socCopyTier7', toHand: true }],
    },
    genesis: {
      // "Add 40 gold to Summit. When it triggers, it grants or makes your Tier 7 Gilded." (owner: "if it has triggered
      // already, after 30 more gold, the Tier 7 becomes Gilded.")
      offerText: 'Summit needs **40** more Gold. When it unlocks, your Tier 7 becomes **Gilded**. Already unlocked: it becomes **Gilded** after you spend **30** more Gold.',
      powerText: 'At the start of the game, **Discover** a **Tier 7** minion. It is locked until you spend **{smLock} Gold**. {smGenesis}',
      effects: [{ do: 'summitGildTier7', addLock: 40, after: 30 }],
    },
    time: {
      // "Discover a Tier 7 minion in 3 turns."
      // Ancient pass 1 (owner 2026-11-16): 2 turns instead of 3.
      offerText: '**Discover** a **Tier 7** minion in **2** turns.',
      powerText: '{base} **Discover** a **Tier 7** minion in **2** turns ({smTimeLeft}).',
      effects: [{ do: 'discoverTier7InTurns', turns: 2 }],
    },
    bonds: {
      // "Your Tier 7 cards gain +1/+1 per card tier when a card is played."
      // Ancient pass 1 (owner 2026-11-16): "Your Tier 7 becomes all types and gains 'Rally: give a minion of each type
      // +10/+10 permanently.'" Every Tier 7 minion you have (warband and hand).
      offerText: 'Your Tier 7 minions are all types and gain "**Rally:** give a minion of each type **+10/+10** permanently."',
      powerText: '{base} Your Tier 7 minions are all types and have "**Rally:** give a minion of each type **+10/+10** permanently."',
      effects: [{ do: 'tier7AllTypesRally', attack: 10, health: 10 }],
    },
  },
  // RAYSE (owner pairings 2026-10-09, quoted above each entry). Empowering Vines (passive) = "Minions summoned in combat
  // gain +2/+3 and Taunt."
  rayse: {
    death: {
      // "Avenge (4): Summon a 1/1 Sprout and improve this." (owner: a NEW 1/1 neutral token; each fire makes future
      // Sprouts +1/+1 bigger; Sprouts summoned in combat take Vines too; one running count across Shop and combat)
      offerText: '**Avenge (4):** summon a **1/1** Sprout and improve this by **+1/+1**.',
      powerText: '{base} **Avenge (4):** summon a **{rSprout}/{rSprout}** Sprout and improve this by **+1/+1** (**{rDeathLeft}** more to go).',
      effects: [{ do: 'avengeSummonSprout', every: 4 }],
    },
    fortune: {
      // "Your summons gain +1 attack for every gold spent this turn." (cross-phase by default: Shop and combat summons)
      offerText: 'Minions you summon gain **+1 Attack** for each Gold spent this turn.',
      powerText: '{base} Minions you summon gain **+1 Attack** for each Gold spent this turn (**{rSpent}** spent: **+{rGain}** Attack).',
      effects: [{ do: 'summonGainPerGoldSpent', attack: 1 }],
    },
    war: {
      // "Your first 3 summoned minions attack immediately." (owner: per combat, the attacks-immediately interrupt)
      offerText: 'In combat, the first **3** minions you summon attack immediately.',
      powerText: '{base} In combat, the first **3** minions you summon attack immediately (**{capLeft}** left this combat).',
      effects: [{ do: 'firstSummonsAttack', count: 3 }],
    },
    genesis: {
      // "The first 2 minions you summon in combat summon twice." Owner 2026-11-16: "only when you have room" (a summon with
      // no free slot for its copy makes none, and does not use up one of the 2).
      offerText: 'The first **2** minions you summon in combat summon twice, when you have room.',
      powerText: '{base} The first **2** minions you summon each combat summon twice, when you have room (**{capLeft}** left this combat).',
      effects: [{ do: 'summonsSummonExtra', extra: 1, limit: 2, needsRoom: true }],
    },
    time: {
      // Owner 2026-11-16 (replacing "End of Turn: give a random friendly minion without Rise Rise."): "End of Turn, your
      // Empowering Vines buff improves by +2/+2". Permanent, every End of Turn.
      offerText: '**End of Turn:** your Empowering Vines buff improves by **+2/+2**.',
      powerText: 'Minions summoned in combat gain **+{rVinesA}/+{rVinesH}** and **Taunt**. **End of Turn:** this improves by **+2/+2**.',
      effects: [{ do: 'eotVinesImproves', attack: 2, health: 2 }],
    },
    bonds: {
      // "When a minion is summoned in combat, give 2 friendly minions +3/+3."
      offerText: 'When a minion is summoned in combat, give **2** other random friendly minions **+3/+3**.',
      powerText: '{base} When a minion is summoned in combat, give **2** other random friendly minions **+3/+3** for that combat.',
      effects: [{ do: 'summonBuffsOthers', count: 2, attack: 3, health: 3 }],
    },
  },
  // CASSEN (owner pairings 2026-10-09, quoted above each entry). Commission = "Choose a commission. It pays out in a few
  // turns." (Shed / House / Bridge / Castle, Zeppelin from Tier 6, since the owner's 2026-11-16 rework).
  cassen: {
    death: {
      // "Avenge (7): advance your commission 1 turn." (no commission running: nothing)
      // Owner 2026-11-19: Avenge (5), still per combat (R-ANCIENT-CARRYOVER-02).
      offerText: '**Avenge (5):** your commission pays out **1** turn sooner.',
      powerText: '{base} **Avenge (5):** your commission pays out **1** turn sooner (**{cDeathLeft}** more to go).',
      effects: [{ do: 'avengeAdvanceCommission', every: 5 }],
    },
    fortune: {
      // "Commission also grants 5 free refreshes." (on payout)
      offerText: 'Commissions also give you **5** free Refreshes.',
      powerText: '{base} When it pays out, also get **5** free Refreshes.',
      effects: [{ do: 'commissionFreeRefreshes', count: 5 }],
    },
    war: {
      // "Your minions gain +8/+8 when a commission triggers." (board minions, permanent)
      offerText: 'When a commission pays out, your minions gain **+8/+8**.',
      powerText: '{base} When it pays out, your minions gain **+8/+8**.',
      effects: [{ do: 'commissionBuffsBoard', attack: 8, health: 8 }],
    },
    genesis: {
      // "Commission also grants a minion of your tier." (a random minion of your current Shop tier, to hand)
      offerText: 'Commissions also give you a random minion of your Shop tier.',
      powerText: '{base} When it pays out, also get a random minion of your Shop tier (Tier **{cTier}**).',
      effects: [{ do: 'commissionGrantsTierMinion' }],
    },
    time: {
      // "Commissions all trigger next turn." Ancient pass 1 (owner 2026-11-16): "Choose two commissions to be live at
      // once." A second slot; Commission can be used twice a turn so both can start together.
      offerText: 'You can have **2** commissions working at once.',
      powerText: '{base} You can have **2** working at once.',
      power: { usesPerTurn: 2 },
      effects: [{ do: 'twoCommissions' }],
    },
    bonds: {
      // "Commission pays out twice."
      offerText: 'Commissions pay out **twice**.',
      // The Commission text already folds the double payout into its numbers (the live-value rule), so this says so.
      powerText: '{base} It pays out **twice** (the numbers above count both).',
      effects: [{ do: 'commissionPaysTwice' }],
    },
  },
  // DRAKKO (owner pairings 2026-10-09, quoted above each entry). Drumline (passive) = "After you buy 5 Shout minions, get
  // Drakko." Drakko (the `drummer` card) makes your Shouts trigger twice.
  drakko: {
    death: {
      // "Your Drakkos become Undead/Beast." Ancient pass 1 (owner 2026-11-16): all types instead.
      offerText: 'Your Drakkos become all types.',
      powerText: '{base} Your Drakkos are all types.',
      effects: [{ do: 'drakkoAllTypes' }],
    },
    fortune: {
      // "Shout minions cost 1 Gold less." (floor 0)
      offerText: '**Shout** minions cost **1 Gold** less.',
      powerText: '{base} **Shout** minions cost **1 Gold** less.',
      effects: [{ do: 'shoutMinionsDiscount', gold: 1 }],
    },
    war: {
      // "Start of Combat: Give a minion +1/+1. Repeat for every Shout triggered this turn."
      offerText: '**Start of Combat:** give a random friendly minion **+1/+1**. Repeat for every **Shout** you triggered this turn.',
      powerText: '{base} **Start of Combat:** give a random friendly minion **+1/+1**. Repeat for every **Shout** you triggered this turn (**{dkShouts}** this turn: **{dkReps}** {dkTimes}).',
      effects: [{ do: 'socBuffPerShout', attack: 1, health: 1 }],
    },
    genesis: {
      // "Drumline can be completed 3 times and costs 1 Shout less per reset." (5, then 4, then 3 Shout buys)
      offerText: 'Drumline can be completed **3** times. Each time, it needs **1** fewer **Shout** minion.',
      powerText: 'After you buy **{dkNeed}** **Shout** minions, get **Drakko**. Completions left: **{dkLeft}**.',
      effects: [{ do: 'drumlineRepeats', times: 3 }],
    },
    time: {
      // "End of turn: trigger your left-most Shout minion."
      // Ancient pass 1 (owner 2026-11-16, Mike's suggestion): also at Start of Combat.
      offerText: '**End of Turn** and **Start of Combat:** trigger your left-most **Shout** minion.',
      powerText: '{base} **End of Turn** and **Start of Combat:** trigger your left-most **Shout** minion.',
      effects: [{ do: 'eotTriggerLeftmostShout', alsoSoc: true }],
    },
    bonds: {
      // "Your Drakkos gain +2/+2 when you trigger a Shout." Ancient pass 1 (owner 2026-11-16): "they should buff drakkos
      // in hand/shop as well, and add an 'improve this every 3 shouts triggered.' start the buff at +1/+1 and it improves
      // +1/+1."
      offerText: 'Whenever you trigger a **Shout**, your Drakkos gain **+1/+1**, in your warband, your hand and the Shop. Improve this by **+1/+1** every **3** **Shouts**.',
      powerText: '{base} Whenever you trigger a **Shout**, your Drakkos gain **+{dkBondsX}/+{dkBondsX}**, in your warband, your hand and the Shop. Improves by **+1/+1** every **3** **Shouts** (**{dkBondsLeft}** more to go).',
      effects: [{ do: 'shoutBuffsDrakkos', attack: 1, health: 1, improveEvery: 3 }],
    },
  },
  // FLASH (owner pairings 2026-10-09, quoted above each entry). First or Last (1 Gold) = "Claim a copy of the first or
  // last minion you kill next combat."
  flash: {
    death: {
      // "Also get a copy of the 2nd minion that dies." (owner: the 2nd ENEMY minion you kill in combat)
      offerText: 'First or Last also gets you a copy of the **2nd** minion you kill.',
      powerText: '{base} Also get a copy of the **2nd** minion you kill.',
      effects: [{ do: 'flashSecondKill' }],
    },
    fortune: {
      // "First or Last costs 0 Gold." Owner 2026-11-16 (Ancient pass 2), replaced: "The minion you get from First or Last is Gilded if you
      // lose the combat." (the claim's copies only; a loss, never a draw; gilded as they land at settle)
      offerText: 'The minion you get from First or Last is **Gilded** if you lose the combat.',
      powerText: '{base} If you lose that combat, the minion you get is **Gilded**.',
      effects: [{ do: 'flashGildOnLoss' }],
    },
    war: {
      // "Pummel (400): get a copy of a random enemy minion (once per combat)." (the hero Pummel tally)
      // Owner 2026-11-16 (Ancient pass 2): "twice per combat".
      offerText: '**Pummel (400):** get a copy of a random enemy minion. Twice per combat. Counts damage dealt by all your minions.',
      powerText: '{base} **Pummel (400):** get a copy of a random enemy minion. Twice per combat (**{fPummelLeft}** left this combat). Counts damage dealt by all your minions (**{fPummelNow}/{fPummelEvery}**).',
      effects: [{ do: 'pummelEnemyCopy', every: 400, perCombat: 2 }],
    },
    genesis: {
      // "First or Last grants 2 copies."
      offerText: 'First or Last gets you **2** copies.',
      powerText: 'Claim **2** copies of the **first** or **last** minion you kill next combat.',
      effects: [{ do: 'flashCopies', count: 2 }],
    },
    time: {
      // Owner completed the line: "Start of Combat: get a copy of a random enemy minion."
      // Owner 2026-11-16 (Ancient pass 2), replaced: "minions granted from first or last grant its stats to a random friendly minion" (a living
      // friendly body the moment the copy is granted, permanently: the claim is a run payoff, like the copy).
      offerText: 'The minion you get from First or Last also gives its stats to a random friendly minion, permanently.',
      powerText: '{base} The minion you get also gives its stats to a random friendly minion, permanently.',
      effects: [{ do: 'flashClaimGivesStats' }],
    },
    bonds: {
      // "The minion you get is an exact copy." (copies to hand keep stats, keywords and Gilded)
      offerText: 'The minions you copy are **exact** copies: they keep their stats, keywords and **Gilded**.',
      powerText: '{base} It is an **exact** copy: it keeps its stats, keywords and **Gilded**.',
      effects: [{ do: 'flashExactCopies' }],
    },
  },
  // GILDMASTER (owner pairings 2026-10-09, quoted above each entry). Gildcrafter (3 Gold, 3 uses per game) = "When you
  // have 2 copies of a minion, this grants a third." A Goldcrafter is the `goldcrafter` spell token.
  gildmaster: {
    death: {
      // "Avenge (14): Get a Goldcrafter." Owner 2026-11-16 (Ancient pass 2): "avenge 17". Owner 2026-11-19
      // (R-ANCIENT-CARRYOVER-01): "change both to the 'When x minions die' text so they carry over" (Braum × Death's kind).
      offerText: 'When **17** friendly minions die, get a **Goldcrafter**.',
      powerText: '{base} When **17** friendly minions die, get a **Goldcrafter** (**{gmDeathLeft}** more to go).',
      effects: [{ do: 'avengeGrantCard', every: 17, cardId: 'goldcrafter', carry: true }],
    },
    fortune: {
      // "Triple Rewards also grant 5 Gold."
      offerText: 'Triple Rewards also give you **5 Gold**.',
      powerText: '{base} Triple Rewards also give you **5 Gold** (**{bTripleGold} Gold** so far).',
      effects: [{ do: 'tripleRewardGold', gold: 5 }],
    },
    war: {
      // "Pummel (1000): Gain a charge of Gildmaster." (+1 to the use budget)
      offerText: '**Pummel (1000):** Gildcrafter gains a use. Once per combat. Counts damage dealt by all your minions.',
      powerText: '{base} **Pummel (1000):** it gains a use. Once per combat (**{pummelLeft}** left this combat). Counts damage dealt by all your minions (**{gmPummelNow}/{gmPummelEvery}**). Uses left: **{gmUses}**.',
      effects: [{ do: 'pummelPowerUse', every: 1000 }],
    },
    genesis: {
      // "Triple Rewards trigger twice." (owner: EVERY Triple Reward)
      offerText: 'Triple Rewards trigger **twice**.',
      powerText: '{base} Triple Rewards trigger **twice**.',
      effects: [{ do: 'tripleRewardTwice' }],
    },
    time: {
      // "Gildcrafter becomes: Start of Turn: Make a random friendly minion Gilded." (passive; a random non-Gilded one)
      offerText: 'Gildcrafter becomes passive. **Start of Turn:** make a random friendly minion **Gilded**.',
      powerText: '**Start of Turn:** make a random friendly minion **Gilded**.',
      power: { passive: true },
      effects: [{ do: 'sotGildRandom' }],
    },
    bonds: {
      // "Playing a triple grants your Gilded minions +5/+5. Repeat for every Gilded minion this game."
      offerText: 'Playing a **Gilded** minion gives your **Gilded** minions **+5/+5**. Repeat for every **Gilded** minion this game.',
      powerText: '{base} Playing a **Gilded** minion gives your **Gilded** minions **+5/+5**. Repeat for every **Gilded** minion this game (**{gmGilds}** so far: **{gmReps}** {gmTimes}).',
      effects: [{ do: 'gildedPlayBuffsGilded', attack: 5, health: 5 }],
    },
  },
  // MIDAS (owner pairings 2026-10-27, quoted above each entry). Midas' Touch (passive) = "You need only 2 copies to Gild.
  // Gilding grants a Gold Pouch instead of a Triple Reward." A Gold Pouch is the `emberpouch` spell.
  midas: {
    death: {
      // "Gilded minions gain Echo: Get a Gold Pouch" (a graft on every Gilded minion, board and hand, Shop and combat;
      // one Pouch per death: a hero-granted Echo, so the Gilded body does not double it, the rune-graft rule)
      offerText: 'Your **Gilded** minions gain "**Echo:** get a **Gold Pouch**."',
      powerText: '{base} Your **Gilded** minions have "**Echo:** get a **Gold Pouch**."',
      effects: [{ do: 'gildedEchoGetCard', cardId: 'emberpouch' }],
    },
    fortune: {
      // "Gold Pouches grant 3g" (every Gold Pouch, whatever made it; Rune of Pillaging's 2 never lowers it)
      offerText: 'Your **Gold Pouches** give **3 Gold**.',
      powerText: '{base} Your **Gold Pouches** give **{mPouch} Gold**.',
      effects: [{ do: 'goldPouchValue', value: 3 }],
    },
    war: {
      // "Start of Turn: Give a random Gilded minion Ward" (a board minion without Ward first; all Warded: nothing)
      // Owner 2026-11-16 (Ancient pass 2), replaced: "Start of Combat, give 2 random minions Ward for each Gilded enemy minion" (distinct living
      // friendly bodies without Ward; for that combat).
      // Owner 2026-11-18, replaced again: it counts Midas's OWN Gilded board minions now (one Ward each, distinct random
      // friendly bodies without Ward; the board only, never the hand).
      offerText: '**Start of Combat:** give a friendly minion **Ward** for every **Gilded** minion you control.',
      powerText: '{base} **Start of Combat:** give a friendly minion **Ward** for every **Gilded** minion you control.',
      effects: [{ do: 'socWardPerGilded' }],
    },
    genesis: {
      // "Gilding a minion grants a Triple Reward." (the Gild's reward moment: the Gold Pouch AND a Triple Reward)
      offerText: 'Gilding a minion also grants a **Triple Reward**.',
      powerText: 'You need only **2** copies to Gild. Gilding grants a **Gold Pouch** and a **Triple Reward**.',
      effects: [{ do: 'gildAlsoTripleReward' }],
    },
    time: {
      // "Start of Turn: Make a random friendly minion Gilded" (Gildmaster's Time primitive: a random non-Gilded one)
      offerText: '**Start of Turn:** make a random friendly minion **Gilded**.',
      powerText: '{base} **Start of Turn:** make a random friendly minion **Gilded**.',
      effects: [{ do: 'sotGildRandom' }],
    },
    bonds: {
      // "When a Gilded minion gains stats, your other Gilded minions gain +2/+2." (its own grant never re-triggers it)
      offerText: 'When a **Gilded** minion gains stats, your other **Gilded** minions gain **+2/+2**. This does not trigger itself.',
      powerText: '{base} When a **Gilded** minion gains stats, your other **Gilded** minions gain **+2/+2**. This does not trigger itself.',
      effects: [{ do: 'gildedGainBuffsGilded', attack: 2, health: 2 }],
    },
  },
  // KESHI (owner pairings 2026-10-27, quoted above each entry). Keshi's Crown (passive) = "Get a Triple Reward every 25
  // shop tiers worth of cards you purchase." (`keshiTierPoints`, paid at `KESHI_CROWN_THRESHOLD`).
  keshi: {
    death: {
      // "Avenge (4): Advance Keshi's Crown by 4" (one running count across Shop and combat, the 2026-10-09 hero Avenge)
      offerText: '**Avenge (4):** advance Keshi’s Crown by **4**.',
      powerText: '{base} **Avenge (4):** advance it by **4** (**{kDeathLeft}** more to go).',
      effects: [{ do: 'avengeAdvanceCrown', every: 4, points: 4 }],
    },
    fortune: {
      // "Minions of your Tier cost 1 less." (your current Shop tier; floor 0)
      // Owner 2026-11-16 (Ancient pass 2), replaced: "opening a Triple Reward gives 3 extra Gold" (playing the Triple Reward card, whatever gave it).
      offerText: 'Opening a **Triple Reward** gives you **3** extra Gold.',
      powerText: '{base} Opening a **Triple Reward** gives you **3** extra Gold (**{kOpenGold} Gold** so far).',
      effects: [{ do: 'tripleRewardOpenGold', gold: 3 }],
    },
    war: {
      // "Minions discovered from Triple Rewards gain a random effect. (pool: Taunt, Ward, Rise, Flurry, Critical Strike,
      // Execute, Stealth, Engraved)" (one it does not already have).
      // Owner 2026-11-16 (scope + text fix): "minions discovered from Keshi's Crown's rewards have a random keyword", and
      // it shows in the Discover. ONLY the Crown's own Triple Rewards (`crownReward`), never a triple's; the keyword is
      // rolled as the offer opens (`rollCrownPickKeywords`), printed on each option, and is exactly what the pick gets.
      offerText: 'Minions discovered from Keshi’s Crown’s rewards have a random keyword: **Taunt**, **Ward**, **Rise**, **Flurry**, **Critical Strike**, **Execute**, **Stealth** or **Engraved**.',
      powerText: '{base} Minions discovered from Keshi’s Crown’s rewards have a random keyword: **Taunt**, **Ward**, **Rise**, **Flurry**, **Critical Strike**, **Execute**, **Stealth** or **Engraved**.',
      effects: [{ do: 'tripleRewardPickKeyword', keywords: ['T', 'DS', 'R', 'W', 'CR', 'V', 'ST', 'EG'] }],
    },
    genesis: {
      // "Keshi's Crown may grant T7 units randomly. (At Tier 6) (25% chance per slot that a T7 shows up)"
      offerText: 'At Tier **6**, each option a Keshi’s Crown **Triple Reward** offers has a **25%** chance to be a **Tier 7** minion.',
      powerText: '{base} At Tier **6**, each option its **Triple Reward** offers has a **25%** chance to be a **Tier 7** minion.{kT7Now}',
      effects: [{ do: 'crownTier7', chance: 0.25, minTier: 6 }],
    },
    time: {
      // "Start of Turn: Get a Beyond the Summit."
      offerText: '**Start of Turn:** get a **Beyond the Summit**.',
      powerText: '{base} **Start of Turn:** get a **Beyond the Summit**.',
      effects: [{ do: 'sotGetCard', cardId: 'beyondsummit' }],
    },
    bonds: {
      // "Buying a minion of your shop tier counts twice." (toward Keshi's Crown: its tier is banked twice)
      offerText: 'Buying a minion of your Shop tier counts **twice** for Keshi’s Crown.',
      powerText: '{base} Buying a minion of your Shop tier (Tier **{kTier}**) counts **twice**.',
      effects: [{ do: 'crownTierBuyTimes', times: 2 }],
    },
  },
  // QUILLEN (owner pairings 2026-10-27, quoted above each entry). Archive = "Archive a friendly or shop minion. When full,
  // discover a minion of those types." (once per turn; full = 3 archived).
  quillen: {
    death: {
      // Owner 2026-11-16 (replacing "Echo minions discovered from Archive gain Rise."): "Echo minions you Discover from
      // Archive are Gilded", "and they give Triple Rewards": a Gilded minion played from hand gives its Triple Reward,
      // the standing rule, so the Gild is the whole change.
      offerText: '**Echo** minions you **Discover** from Archive are **Gilded**. Playing one gives a **Triple Reward**.',
      powerText: '{base} **Echo** minions you **Discover** from it are **Gilded**. Playing one gives a **Triple Reward**.',
      effects: [{ do: 'archiveEchoGilded' }],
    },
    fortune: {
      // "Archive grants +1 Max gold as well." (each Archive use, permanently: the Gold Font / Shop License channel)
      offerText: 'Each Archive also gives **+1** max Gold.',
      powerText: '{base} Each Archive also gives **+1** max Gold (**+{qGold}** so far).',
      effects: [{ do: 'archiveMaxGold', gold: 1 }],
    },
    war: {
      // "Get a Paragon." (once, the moment it awakens)
      offerText: 'Get a **Paragon**.',
      powerText: '{base} You got a **Paragon** when this awakened.',
      effects: [{ do: 'pickGetCard', cardId: 'n2_paragon' }],
    },
    genesis: {
      // "Archive only requires 2 minions."
      offerText: 'Archive needs only **2** minions.',
      powerText: 'Archive a friendly or shop minion. When **2** are archived, discover a minion of those types.',
      effects: [{ do: 'archiveNeed', count: 2 }],
    },
    time: {
      // Owner 2026-11-16 (replacing "Archive becomes passive. Start of Turn: get a random minion of your most common
      // type."): "When Archive is full, Discover two minions of those types." Two Discovers per payout, each its own
      // roll over the archived types (Bonds' two-Discover shape, without its all-different condition).
      offerText: 'When Archive is full, **Discover** twice from those types.',
      powerText: 'Archive a friendly or shop minion. When full, **Discover** a minion of those types **twice**.',
      effects: [{ do: 'archiveDiscovers', discovers: 2 }],
    },
    bonds: {
      // "Archiving 3 different tribes grants 2 discovers."
      offerText: 'When Archive fills with **3** different types, you get **2** Discovers.',
      powerText: '{base} When the **3** are all different types, **Discover** twice.',
      effects: [{ do: 'archiveDistinctDiscovers', discovers: 2 }],
    },
  },
  // DISCO DAN (owner pairings 2026-10-27, quoted above each entry). Setlist (passive) = "On turn 1, Discover Tier 6, Tier 4,
  // and Tier 2 minions. Each unlocks when you reach its Shop tier." "Setlist cards" = those three picks (by card,
  // `AncientsState.discoSetlist`, recorded as each is taken).
  discodan: {
    death: {
      // "Discover an Echo card. It gains Rise and unlocks when you upgrade your shop. (Immediately unlocked if you are
      // shop tier 6.)" (once, the moment it awakens; your tier or lower)
      offerText: '**Discover** an **Echo** minion. It gains **Rise** and unlocks when you upgrade your Shop (right away at Tier **6**).',
      powerText: '{base} You **Discovered** an **Echo** minion with **Rise** when this awakened.',
      effects: [{ do: 'pickDiscoverEchoLocked' }],
    },
    fortune: {
      // "All copies of your setlist cards cost 1 gold."
      offerText: 'Every copy of your Setlist cards costs **1 Gold**.',
      powerText: '{base} Every copy of your Setlist cards costs **1 Gold**{dSetlist}.',
      effects: [{ do: 'setlistPrice', price: 1 }],
    },
    war: {
      // "Give your Setlist cards Ward and Flurry". Ancient pass 1 (owner 2026-11-16): "Setlist cards gain +20/+20" (once,
      // the moment it awakens: the Setlist cards you hold, the shape the keywords had).
      offerText: 'Your Setlist cards gain **+20/+20**.',
      powerText: '{base} Your Setlist cards gained **+20/+20** when this awakened.',
      effects: [{ do: 'pickSetlistStats', attack: 20, health: 20 }],
    },
    genesis: {
      // "Discover a T7 that unlocks at shop tier 6." (once, the moment it awakens)
      // Ancient pass 1 (owner 2026-11-16): it unlocks the turn AFTER you reach Tier 6.
      offerText: '**Discover** a **Tier 7** minion. It unlocks the turn after you reach Shop Tier **6**.',
      powerText: '{base} You **Discovered** a **Tier 7** minion that unlocks the turn after you reach Shop Tier **6**.',
      effects: [{ do: 'pickDiscoverTier7Locked', lockTier: 6, nextTurn: true }],
    },
    time: {
      // "End of Turn: Reduce the cost of upgrading your Shop by 3." (Tradesman's Time primitive)
      offerText: '**End of Turn:** reduce the cost of upgrading your Shop by **3**.',
      powerText: '{base} **End of Turn:** reduce the cost of upgrading your Shop by **3**.{upgradeNow}',
      effects: [{ do: 'eotUpgradeDiscount', amount: 3 }],
    },
    bonds: {
      // "Setlist cards only require 2 copies to be Gilded."
      offerText: 'Your Setlist cards need only **2** copies to Gild.',
      powerText: '{base} Your Setlist cards need only **2** copies to Gild{dSetlist}.',
      effects: [{ do: 'setlistGildAt', copies: 2 }],
    },
  },
  // KINDNESS (owner pairings 2026-11-10, quoted above each entry). Great Presence (passive) = "Discover a Gift every 4
  // turns." (turns 4, 8, 12, ...). The Gifts named are the `gifts.ts` cards.
  kindness: {
    death: {
      // "Great Presence also gets you a Grave Invitation." (each time it fires, to hand, on the same Start-of-Turn beat)
      offerText: 'Great Presence also gets you a **Grave Invitation**.',
      powerText: '{base} It also gets you a **Grave Invitation**.',
      effects: [{ do: 'greatPresenceGrantsCard', cardId: 'gift_grave_invitation', count: 1 }],
    },
    fortune: {
      // "Get 2 Royal Allowances." (judgement call, flagged: ONCE, the moment it awakens, the reading Quillen × War's
      // "Get a Paragon." took. To pay it on every Great Presence instead, swap in `greatPresenceGrantsCard` with count 2.)
      offerText: 'Get **2** **Royal Allowances**.',
      powerText: '{base} You got **2** **Royal Allowances** when this awakened.',
      effects: [{ do: 'pickGetCard', cardId: 'gift_allowance', count: 2 }],
    },
    war: {
      // "Great Presence also gets you a Champion's Regalia." (each time it fires)
      offerText: "Great Presence also gets you a **Champion's Regalia**.",
      powerText: "{base} It also gets you a **Champion's Regalia**.",
      effects: [{ do: 'greatPresenceGrantsCard', cardId: 'gift_regalia', count: 1 }],
    },
    genesis: {
      // "Great Presence lets you pick 2 Gifts." (two of the Gifts that one Discover offers: after the first pick the
      // offer comes back with the rest)
      offerText: 'Great Presence lets you pick **2** Gifts.',
      powerText: '{base} You pick **2** of the Gifts it offers.',
      effects: [{ do: 'greatPresencePicks', picks: 2 }],
    },
    time: {
      // "End of Turn: Get 2 random shop spells." (in addition to Great Presence; your Shop tier or lower)
      offerText: '**End of Turn:** get **2** random Shop spells.',
      powerText: '{base} **End of Turn:** get **2** random Shop spells.',
      effects: [{ do: 'eotRandomShopSpells', count: 2 }],
    },
    bonds: {
      // "Gifts you cast on a minion also cast on an adjacent minion." (one neighbour, random when it has two)
      offerText: '**Gifts** you cast on a minion also cast on a minion next to it.',
      powerText: '{base} **Gifts** you cast on a minion also cast on a minion next to it.',
      effects: [{ do: 'giftsCastOnAdjacent' }],
    },
  },
  // MERRIN (owner pairings 2026-11-10, quoted above each entry). Pocket Magic (1 Gold, untargeted, once per turn) = "Get a
  // random Shop spell." (your Shop tier or lower).
  merrin: {
    death: {
      // "Avenge (3): get a random Shop spell." (one running count across Shop and combat, the 2026-10-09 hero Avenge)
      offerText: '**Avenge (3):** get a random Shop spell.',
      powerText: '{base} **Avenge (3):** get a random Shop spell (**{mrDeathLeft}** more to go).',
      effects: [{ do: 'avengeRandomShopSpell', every: 3 }],
    },
    fortune: {
      // "Pocket Magic is free and can be used twice each turn." (Nadja × Fortune's shape: the `power` override alone)
      offerText: 'Pocket Magic is free and can be used **twice** each turn.',
      powerText: '{base} Pocket Magic is free. Use it **twice** each turn (**{mrUsesLeft}** left this turn).',
      power: { cost: 0, usesPerTurn: 2 },
      effects: [],
    },
    war: {
      // "Spells you get from Pocket Magic cast again an additional time." (the spell casts twice: `castMult`, a
      // from-hand cast multiplier like Hunch × Time's, so it stacks with the others)
      offerText: 'Spells you get from Pocket Magic cast **twice**.',
      powerText: '{base} Its spells cast **twice**.',
      effects: [{ do: 'pocketMagicCastMult', mult: 2 }],
    },
    genesis: {
      // "Pocket Magic Discovers the spell instead."
      offerText: 'Pocket Magic **Discovers** the spell instead.',
      powerText: '**Discover** a Shop spell. {mrCharge}',
      effects: [{ do: 'pocketMagicDiscovers' }],
    },
    time: {
      // "Pocket Magic recharges after every 3 spells you cast." (on top of its recharge each turn; every spell counts)
      offerText: 'Pocket Magic recharges after every **3** spells you cast.',
      powerText: '{base} Pocket Magic recharges after every **3** spells you cast (**{mrTimeLeft}** more to go).',
      effects: [{ do: 'spellsRechargePower', every: 3 }],
    },
    bonds: {
      // "Casting a spell gives a minion of each type +3/+4." (Shop: permanent; combat: for that combat)
      offerText: 'Whenever you cast a spell, give a friendly minion of each type **+3/+4**.',
      powerText: '{base} Whenever you cast a spell, give a friendly minion of each type **+3/+4**.',
      effects: [{ do: 'spellCastBuffsEachType', attack: 3, health: 4 }],
    },
  },
  // EMISSARY (hero id `vale`; owner pairings 2026-11-10, quoted above each entry). United Front (passive) = "Start of
  // Combat: give a friendly minion of each type +1/+1 for every Shop spell cast this game."
  vale: {
    death: {
      // "Avenge (4): Trigger United Front." (Shop: permanent, like any Shop buff; combat: for that combat)
      offerText: '**Avenge (4):** trigger United Front.',
      powerText: '{base} **Avenge (4):** trigger it again (**{vDeathLeft}** more to go).',
      effects: [{ do: 'avengeUnitedFront', every: 4 }],
    },
    fortune: {
      // "Your first Shop Spell each turn is free." (the first Shop spell you BUY each turn costs 0 Gold)
      offerText: 'Your first Shop spell each turn is free.',
      powerText: '{base} Your first Shop spell each turn is free.{vFreeNow}',
      effects: [{ do: 'firstShopSpellFree' }],
    },
    war: {
      // "United Front triggers twice." (two triggers, each its own beat)
      offerText: 'United Front triggers **twice**.',
      powerText: '{base} It triggers **twice**.',
      effects: [{ do: 'unitedFrontReps', times: 2 }],
    },
    genesis: {
      // "Every 5 spells you cast, get a random Shop spell." (a running count since the pick, Shop and combat)
      // Ancient pass 1 (owner 2026-11-16, Mike's suggestion): the spell is Tier 3 or higher.
      offerText: 'Every **5** spells you cast, get a random Shop spell of Tier **3** or higher.',
      powerText: '{base} Every **5** spells you cast, get a random Shop spell of Tier **3** or higher (**{vGenesisLeft}** more to go).',
      effects: [{ do: 'spellsGrantShopSpell', every: 5, minTier: 3 }],
    },
    time: {
      // "United Front triggers at End of Turn instead." (a Shop buff now, so it is PERMANENT; no Start of Combat fire)
      offerText: 'United Front triggers at **End of Turn** instead. Its stats are permanent.',
      powerText: '**End of Turn:** give a friendly minion of each type **+{vN}/+{vN}** permanently (1 per Shop spell cast this game).',
      effects: [{ do: 'unitedFrontAtEndOfTurn' }],
    },
    bonds: {
      // "United Front hits all your minions."
      offerText: 'United Front hits all your minions.',
      powerText: '**Start of Combat:** give your minions **+{vN}/+{vN}** (1 per Shop spell cast this game).',
      effects: [{ do: 'unitedFrontHitsAll' }],
    },
  },
  // EMERALD WARDEN (owner pairings 2026-11-10, quoted above each entry). Vanguard (passive) = "When you tier up, get a
  // random minion from the new tier." Waking Rift is the `sparkplug` spell ("Give your minions +5/+5 twice").
  emeraldwarden: {
    death: {
      // "Avenge (6): get a random minion of your Tier." (one running count across Shop and combat)
      // Ancient pass 1 (owner 2026-11-16, Mike's suggestion): once per turn.
      offerText: '**Avenge (6):** get a random minion of your Tier. Once per turn.',
      powerText: '{base} **Avenge (6):** get a random minion of your Tier. Once per turn (**{ewDeathLeft}** more to go).{ewDeathUsed}',
      effects: [{ do: 'avengeTierMinion', every: 6, oncePerTurn: true }],
    },
    fortune: {
      // "Minions of your tier cost 2g." (your current Shop tier; never raises a lower price)
      offerText: 'Minions of your Shop tier cost **2 Gold**.',
      powerText: '{base} Minions of your Shop tier (Tier **{ewTier}**) cost **2 Gold**.',
      effects: [{ do: 'tierMinionsCost', price: 2 }],
    },
    war: {
      // "At tier 6, Vanguard can be activated for 1g to cast Waking Rift." (a button from Shop tier 6, once per turn)
      offerText: 'At Tier **6**, you can use Vanguard for **1 Gold** to cast **Waking Rift**. Once each turn.',
      powerText: '{base} At Tier **6**, use it for **1 Gold** to cast **Waking Rift**. Once each turn.{ewNow}',
      effects: [{ do: 'vanguardActive', tier: 6, cost: 1, act: 'castSpell', spellId: 'sparkplug' }],
    },
    genesis: {
      // "At tier 6, Vanguard can be activated for 4g to discover a Tier 7 minion." (a button from Shop tier 6, once per turn)
      // Ancient pass 1 (owner 2026-11-16): 5 Gold instead of 4.
      offerText: 'At Tier **6**, you can use Vanguard for **5 Gold** to **Discover** a **Tier 7** minion. Once each turn.',
      powerText: '{base} At Tier **6**, use it for **5 Gold** to **Discover** a **Tier 7** minion. Once each turn.{ewNow}',
      effects: [{ do: 'vanguardActive', tier: 6, cost: 5, act: 'discoverTier7' }],
    },
    time: {
      // "Vanguard gains End of Turn: Get a random minion of your tier."
      offerText: 'Vanguard gains "**End of Turn:** get a random minion of your Shop tier."',
      powerText: '{base} **End of Turn:** get a random minion of your Shop tier (Tier **{ewTier}**).',
      effects: [{ do: 'eotTierMinion' }],
    },
    bonds: {
      // "At tier 6, Vanguard can be activated for 1g to get a minion of your most common type." (a random one, your Shop
      // tier or lower: Quillen × Time's pick; a button from Shop tier 6, once per turn)
      offerText: 'At Tier **6**, you can use Vanguard for **1 Gold** to get a random minion of your most common type. Once each turn.',
      powerText: '{base} At Tier **6**, use it for **1 Gold** to get a random minion of your most common type{ewTribe}. Once each turn.{ewNow}',
      effects: [{ do: 'vanguardActive', tier: 6, cost: 1, act: 'topTribeMinion' }],
    },
  },
  // RASCAL (hero id `baggerben`; owner pairings 2026-11-10, quoted above each entry). All In (free, once per turn, 2 uses a
  // game) = "Gain 1 Gold, plus 2 for every turn since you last used this."
  baggerben: {
    death: {
      // "All In gains a use. Avenge (4): add 1 gold to All In." (the Gold joins All In's next payout, then it is spent)
      offerText: 'All In gains a use. **Avenge (4):** add **1 Gold** to All In.',
      powerText: '{base} **Avenge (4):** add **1 Gold** to it (**{raDeathLeft}** more to go). It pays **{raPay} Gold** now. Uses left: **{raUses}**.',
      power: { maxUses: 3 },
      effects: [{ do: 'avengeAllInGold', every: 4, gold: 1 }],
    },
    fortune: {
      // "All In gains a use and climbs by 2 per turn." (2 MORE per turn: 4 in all; "climb" is never player text)
      offerText: 'All In gains a use. It grows by **2** more Gold each turn.',
      powerText: 'Gain **1 Gold**, plus **4** for every turn since you last used this. It pays **{raPay} Gold** now. Uses left: **{raUses}**.',
      power: { maxUses: 3 },
      effects: [{ do: 'allInGrowth', perTurn: 2 }],
    },
    war: {
      // "When you use All In, give your minions +2/+1 for each Gold it pays."
      offerText: 'When you use All In, give your minions **+2/+1** for each Gold it pays.',
      powerText: '{base} Also give your minions **+2/+1** for each Gold it pays (**+{raWarA}/+{raWarH}** now).',
      effects: [{ do: 'allInBuffPerGold', attack: 2, health: 1 }],
    },
    genesis: {
      // Owner 2026-11-16 (replacing "All In also Discovers a minion of your Tier for every 5 Gold it pays."): "your Spend
      // minions trigger twice". A Spend minion = one whose effect fires when you spend Gold (`on: 'goldSpent'`).
      offerText: 'Your minions that trigger when you spend Gold trigger **twice**.',
      powerText: '{base} Your minions that trigger when you spend Gold trigger **twice**.',
      effects: [{ do: 'spendTriggersTwice', reps: 2 }],
    },
    time: {
      // "All In becomes passive. Start of Turn: gain 4 Gold."
      offerText: 'All In becomes passive. **Start of Turn:** gain **4 Gold**.',
      powerText: '**Start of Turn:** gain **4 Gold**.',
      power: { passive: true },
      effects: [{ do: 'sotGainGold', gold: 4 }],
    },
    bonds: {
      // Owner 2026-11-16 (replacing "when you spend Gold, give your left and right-most minions +2/+1"): "The turn you
      // play All In, minions cost 2 less and spells cost 1 less." From the use on, for the rest of that turn.
      offerText: 'The turn you use All In, minions cost **2 Gold** less and spells cost **1 Gold** less.',
      powerText: '{base} The turn you use it, minions cost **2 Gold** less and spells cost **1 Gold** less.{raBondsNow}',
      effects: [{ do: 'allInTurnDiscount', minion: 2, spell: 1 }],
    },
  },
  // GAMBLER (owner pairings 2026-11-10, quoted above each entry). Dice (1 Gold) = "Roll a die: gain that much Gold. This
  // power then locks for that many turns."
  gambler: {
    death: {
      // "Avenge (4): reduce the Dice lock by 1 turn."
      offerText: '**Avenge (4):** reduce the Dice lock by **1** turn.',
      powerText: '{base} **Avenge (4):** reduce the lock by **1** turn (**{gaDeathLeft}** more to go).{gaLock}',
      effects: [{ do: 'avengeReduceDiceLock', every: 4, turns: 1 }],
    },
    fortune: {
      // "Roll 2 dice. Gain both, and lock for the lower one."
      // Owner 2026-11-16 (Ancient pass 2): "it locks for the average of the 2 die" (rounded up: a 3 and a 4 lock for 4).
      offerText: 'Roll **2** dice. Gain both, and lock for their average, rounded up.',
      powerText: 'Roll **2** dice: gain that much Gold. This power then locks for as many turns as their average, rounded up.{gaRolled}',
      effects: [{ do: 'diceRollTwo' }],
    },
    war: {
      // "When you roll, give your minions +3/+3 for each pip."
      offerText: 'When you roll, give your minions **+3/+3** for each pip.',
      powerText: '{base} When you roll, give your minions **+3/+3** for each pip.{gaWarNow}',
      effects: [{ do: 'diceBuffPerPip', attack: 3, health: 3 }],
    },
    genesis: {
      // "Dice also casts Gamble, using the same roll."
      offerText: 'Dice also casts **Gamble**, using the same roll.',
      powerText: '{base} It also casts **Gamble**, using the same roll.',
      effects: [{ do: 'diceCastsGamble', spellId: 'sp_gamble' }],
    },
    time: {
      // "While Dice is locked, your first minion each turn costs 1 Gold less."
      // Owner 2026-11-16 (Ancient pass 2), replaced: "Roll 1: random Tier 6 spell. Roll 2: random Tier 6 minion. Roll 3: Discover a Gift."
      // "4-6 just give gold" (every roll still gives its Gold; 1 to 3 also give the card).
      offerText: 'When you roll a **1**, also get a random Tier 6 spell. A **2**: a random Tier 6 minion. A **3**: **Discover** a **Gift**.',
      powerText: '{base} Roll a **1**: also get a random Tier 6 spell. A **2**: a random Tier 6 minion. A **3**: **Discover** a **Gift**.',
      effects: [{ do: 'diceRollGrants' }],
    },
    bonds: {
      // "When you roll, Discover a minion of that Tier."
      // Owner 2026-11-16 (Ancient pass 2): "When you roll, Discover 2 minions of that Tier." (two Discovers, one after the other)
      offerText: 'When you roll, **Discover** **2** minions of that tier.',
      powerText: '{base} When you roll, **Discover** **2** minions of that tier.',
      effects: [{ do: 'diceDiscoverTier', count: 2 }],
    },
  },
  // PETE (owner pairings 2026-11-10, quoted above each entry). Contrabanana (passive) = "Every third refresh, the right-most
  // Shop minion is from the tier above your Shop tier." A "Contrabanana minion" is that upgraded offer (`ShopCard.banana`).
  pete: {
    death: {
      // "Avenge (3): gain a free Refresh." (Tradesman's Death primitive: one running count across Shop and combat)
      offerText: '**Avenge (3):** gain a free Refresh.',
      powerText: '{base} **Avenge (3):** gain a free Refresh (**{tDeathLeft}** more to go). Free Refreshes banked: **{freeRolls}**.',
      effects: [{ do: 'avengeFreeRefresh', every: 3 }],
    },
    fortune: {
      // "Buying a Contrabanana minion gives a free Refresh."
      offerText: 'Buying a Contrabanana minion gives a free Refresh.',
      powerText: '{base} Buying one of those minions gives a free Refresh. Free Refreshes banked: **{freeRolls}**.',
      effects: [{ do: 'contrabandBuyFreeRefresh', count: 1 }],
    },
    war: {
      // "Contrabanana minions gain a random keyword." (the owner's random-keyword pool, Keshi × War's: one it lacks)
      // Owner 2026-12-29: "remove stealth from that list for now".
      offerText: 'Contrabanana minions gain a random keyword: **Taunt**, **Ward**, **Rise**, **Flurry**, **Critical Strike**, **Execute** or **Engraved**.',
      powerText: '{base} Each gains a random keyword: **Taunt**, **Ward**, **Rise**, **Flurry**, **Critical Strike**, **Execute** or **Engraved**.',
      effects: [{ do: 'contrabandKeyword', keywords: ['T', 'DS', 'R', 'W', 'CR', 'V', 'EG'] }],
    },
    genesis: {
      // Owner 2026-12-29 (replacing "Contrabanana upgrades your 2 right-most Shop minions.", now the power itself): "get an
      // Indy, your Indy's only require 4 refreshes." The Neutral minion, printed 5; every copy, Gilded or not.
      offerText: 'Get an **Indy**. Your Indys need only **4** Refreshes.',
      powerText: '{base} You got an **Indy** when this awakened. Your Indys need only **4** Refreshes.',
      effects: [{ do: 'pickGetCard', cardId: INDY_MINION_ID }, { do: 'indyEvery', every: 4 }],
    },
    time: {
      // Owner 2026-12-29 (replacing "The two right-most Shop minions are from above your Shop Tier."): "end of turn: upgrade
      // frozen units in the shop by 1 shop tier. (remains frozen)". Elevation Ritual's body on a FROZEN Shop's minions;
      // one already at the top tier stays as it is (judgement call: the player froze it).
      offerText: '**End of Turn:** upgrade each minion in a frozen Shop to a random minion **1** tier higher. The Shop stays frozen.',
      powerText: '{base} **End of Turn:** upgrade each minion in a frozen Shop to a random minion **1** tier higher. The Shop stays frozen.',
      effects: [{ do: 'eotElevateFrozenShop' }],
    },
    bonds: {
      // "Contrabanana minions are of your most common type."
      offerText: 'Contrabanana minions are of your most common type.',
      powerText: '{base} They are of your most common type{peTribe}.',
      effects: [{ do: 'contrabandTopTribe' }],
    },
  },
  // FOREMAN FLINT (owner pairings 2026-11-10, quoted above each entry). Company Rate (passive) = "Dwarves cost 2 Gold."
  // "A Dwarf" is any minion that counts as one (`defIsTribe`: a dual type and an All-types minion included).
  flint: {
    death: {
      // "Avenge (4): get a random Dwarf." (your Shop tier or lower, to hand)
      offerText: '**Avenge (4):** get a random Dwarf.',
      powerText: '{base} **Avenge (4):** get a random Dwarf (**{flDeathLeft}** more to go).',
      effects: [{ do: 'avengeGrantTribeMinion', every: 4, tribe: 'dwarf' }],
    },
    fortune: {
      // "Your first Dwarf each turn is free."
      offerText: 'Your first Dwarf each turn is **free**.',
      powerText: '{base} Your first Dwarf each turn is **free**.{flFreeNow}',
      effects: [{ do: 'firstTribeBuyFree', tribe: 'dwarf' }],
    },
    war: {
      // "Start of Combat: give your Dwarves +1/+1 for each Dwarf bought this game."
      offerText: '**Start of Combat:** give your Dwarves **+1/+1** for each Dwarf bought this game.',
      powerText: '{base} **Start of Combat:** give your Dwarves **+{flWarA}/+{flWarH}** (+1/+1 for each Dwarf bought this game: **{flBought}** so far).',
      effects: [{ do: 'socBuffTribePerBought', tribe: 'dwarf', attack: 1, health: 1 }],
    },
    genesis: {
      // "Your first Refresh each turn is filled with Dwarves. if this triggers mid-turn, the next refresh would trigger
      // this." (picked mid-turn, the next Refresh that turn is the Dwarf one)
      offerText: 'Your first Refresh each turn is filled with Dwarves.',
      powerText: '{base} Your first Refresh each turn is filled with Dwarves.{flGenNow}',
      effects: [{ do: 'firstRefreshTribe', tribe: 'dwarf' }],
    },
    time: {
      // "End of Turn: give your minions +3/+3 for each Dwarf you bought this turn."
      offerText: '**End of Turn:** give your minions **+3/+3** for each Dwarf you bought this turn.',
      powerText: '{base} **End of Turn:** give your minions **+3/+3** for each Dwarf you bought this turn (**{flTimeN}** bought: **+{flTimeA}/+{flTimeH}**).',
      effects: [{ do: 'eotBuffPerTribeBuy', tribe: 'dwarf', attack: 3, health: 3 }],
    },
    bonds: {
      // "When you buy a Dwarf, give your other Dwarves +2/+2."
      offerText: 'When you buy a Dwarf, give your other Dwarves **+2/+2**.',
      powerText: '{base} When you buy a Dwarf, give your other Dwarves **+2/+2**.',
      effects: [{ do: 'tribeBuyBuffsOthers', tribe: 'dwarf', attack: 2, health: 2 }],
    },
  },
  // FIBBSY (owner 2026-12-29, the owner's marks on the "Archived hero Ancients" page, R-ANCFIBBSY-01..06). Ruby Wealth (1 Gold,
  // untargeted, twice per turn) = "Get 2 Rubies. Usable twice per turn."
  fibbsy: {
    death: {
      offerText: '**Avenge (3):** get **2 Rubies**.',
      powerText: '{base} **Avenge (3):** get **2 Rubies** (**{gmDeathLeft}** more to go).',
      effects: [{ do: 'avengeGrantCard', every: 3, cardId: 'ruby', count: 2 }],
    },
    fortune: {
      offerText: 'Ruby Wealth costs **0 Gold**.',
      powerText: '{base} It costs **0 Gold**.',
      power: { cost: 0 },
      effects: [],
    },
    war: {
      // One running count carried between fights (Gorun × Fortune's meter). The Ruby is permanent, as printed.
      offerText: 'Every **3** attacks by your minions, cast a **Ruby** on the attacker. It is permanent.',
      powerText: '{base} Every **3** attacks by your minions, cast a **Ruby** on the attacker. It is permanent (**{goLeft}** more to go).',
      effects: [{ do: 'attacksCastRuby', every: 3 }],
    },
    genesis: {
      // The owner's note: "have it grant 1 special ruby and 1 regular ruby".
      offerText: 'Ruby Wealth gets you **1 Special Ruby** and **1 Ruby** instead of 2 Rubies.',
      powerText: 'Get **1 Special Ruby** and **1 Ruby**. Usable **twice** per turn.',
      effects: [{ do: 'rubyWealthGets', special: 1, plain: 1 }],
    },
    time: {
      offerText: '**End of Turn:** cast a **Ruby** on each of your minions.',
      powerText: '{base} **End of Turn:** cast a **Ruby** on each of your minions.',
      effects: [{ do: 'eotRubyEachMinion' }],
    },
    bonds: {
      // Kindness × Bonds' shape ("Gifts you cast on a minion also cast on a minion next to it"): Rubies YOU cast, from hand.
      offerText: '**Rubies** you cast on a minion also cast on a minion next to it.',
      powerText: '{base} **Rubies** you cast on a minion also cast on a minion next to it.',
      effects: [{ do: 'rubiesCastOnAdjacent' }],
    },
  },
  // TIFF (owner 2026-12-29, the owner's marks on the "Archived hero Ancients" page, R-ANCTIFF-01..06). Dragon Tamer (untargeted, once
  // per turn) = "Discover a Dragon. Costs 5 Gold, reduced by 1 when you buy a Dragon or a spell." "A Dragon" is any minion
  // that counts as one (`defIsTribe`: a dual type and an All-types minion included).
  tiff: {
    death: {
      offerText: '**Avenge (4):** get a random Dragon.',
      powerText: '{base} **Avenge (4):** get a random Dragon (**{flDeathLeft}** more to go).',
      effects: [{ do: 'avengeGrantTribeMinion', every: 4, tribe: 'dragon' }],
    },
    fortune: {
      offerText: 'Dragon Tamer starts at **2 Gold** instead of 5.',
      powerText: '**Discover** a Dragon. Costs **2 Gold**, reduced by 1 when you buy a Dragon or a spell.',
      effects: [{ do: 'tamerStartsAt', gold: 2 }],
    },
    war: {
      // The owner's note: "start of combat: give your dragons +3/+3 for each dragon you've played this game"
      offerText: '**Start of Combat:** give your Dragons **+3/+3** for each Dragon you have played this game.',
      powerText: '{base} **Start of Combat:** give your Dragons **+{tfWarA}/+{tfWarH}** (+3/+3 for each Dragon you have played this game: **{tfPlayed}** so far).',
      effects: [{ do: 'socBuffTribePerPlayed', tribe: 'dragon', attack: 3, health: 3 }],
    },
    genesis: {
      // The owner's note: "but it is locked for 1 turn."
      offerText: 'Dragon Tamer also gets you a plain copy of a Dragon you did not pick. It is locked for **1** turn.',
      powerText: '{base} You also get a plain copy of a Dragon you did not pick. It is locked for **1** turn.',
      effects: [{ do: 'tamerExtraCopyLocked', turns: 1 }],
    },
    time: {
      // The owner's note: "from your tier" (exactly your Shop tier).
      offerText: 'Dragon Tamer becomes passive. **Start of Turn:** **Discover** a Dragon from your Shop tier.',
      powerText: '**Start of Turn:** **Discover** a Dragon from your Shop tier (**Tier {tfTier}**).',
      power: { passive: true },
      effects: [{ do: 'sotDiscoverTribeOfTier', tribe: 'dragon' }],
    },
    bonds: {
      offerText: 'When you play a Dragon, give your other Dragons **+2/+2**.',
      powerText: '{base} When you play a Dragon, give your other Dragons **+2/+2**.',
      effects: [{ do: 'tribePlayBuffsOthers', tribe: 'dragon', attack: 2, health: 2 }],
    },
  },
  // RUNESMITH (owner 2026-12-29, the "Archived hero Ancients" page, R-ANCRUNESMITH-01..06). Forgemaster (passive) = "On turn 5,
  // visit the Runeforge." No pairing grants a Runeforge visit (the owner's law, R-ANCRUNESMITH-07): they pay by the runes owned.
  runesmith: {
    death: {
      // The owner's note on an Echo per rune: "way very very strong". So once, and twice at 3 runes.
      offerText: '**Start of Combat:** trigger your left-most **Echo**. With **3** runes, trigger it **twice**.',
      powerText: '{base} **Start of Combat:** trigger your left-most **Echo**. With **3** runes, trigger it **twice** (you own **{runes}**).',
      effects: [{ do: 'socTriggerLeftmostEcho', twiceAt: 3 }],
    },
    fortune: {
      offerText: '**End of Turn:** gain **1 Gold** next turn for each rune you own.',
      powerText: '{base} **End of Turn:** gain **{rnGold} Gold** next turn (1 for each rune you own: **{runes}**).',
      effects: [{ do: 'eotGoldPerRune', gold: 1 }],
    },
    war: {
      offerText: '**Start of Combat:** give your minions **+4/+4** for each rune you own.',
      powerText: '{base} **Start of Combat:** give your minions **+{rnWarA}/+{rnWarH}** (+4/+4 for each rune you own: **{runes}**).',
      effects: [{ do: 'socBuffPerRune', attack: 4, health: 4 }],
    },
    genesis: {
      // The owner's note: "discover a gilded minion when you equip your third rune".
      offerText: 'When you get your **third** rune, **Discover** a **Gilded** minion.',
      powerText: '{base} When you get your **third** rune, **Discover** a **Gilded** minion ({rnGen}).',
      effects: [{ do: 'thirdRuneDiscoverGilded', runes: 3 }],
    },
    time: {
      offerText: '**Start of Turn:** get a random Shop spell for each rune you own.',
      powerText: '{base} **Start of Turn:** get a random Shop spell for each rune you own (**{runes}**).',
      effects: [{ do: 'sotShopSpellPerRune' }],
    },
    bonds: {
      offerText: 'When you play a minion, give your other minions of its type **+1/+1** for each rune you own.',
      powerText: '{base} When you play a minion, give your other minions of its type **+{rnBondsA}/+{rnBondsH}** (+1/+1 for each rune you own: **{runes}**).',
      effects: [{ do: 'playBuffsTypePerRune', attack: 1, health: 1 }],
    },
  },
  // GUARDIAN (owner 2026-12-29, the "Archived hero Ancients" page, R-ANCGUARDIAN-01..06). Runeguard (passive) = "On turn 8, visit
  // the Epic Runeforge."
  runeguard: {
    death: {
      offerText: '**Avenge (3):** give a random friendly minion **Ward**.',
      powerText: '{base} **Avenge (3):** give a random friendly minion **Ward** (**{bdDeathLeft}** more to go).',
      effects: [{ do: 'avengeGiveWard', every: 3 }],
    },
    fortune: {
      offerText: 'Each turn, buy **1** minion for **1 Gold** for each rune you own.',
      powerText: '{base} Each turn, buy **1** minion for **1 Gold** for each rune you own (**{timeLeft}** of **{runes}** left this turn).',
      effects: [{ do: 'firstBuysCost', count: 1, price: 1, perRune: true }],
    },
    war: {
      offerText: '**Start of Combat:** give your left-most minion **Taunt** and **+10/+10** for each rune you own.',
      powerText: '{base} **Start of Combat:** give your left-most minion **Taunt** and **+{gdWarA}/+{gdWarH}** (+10/+10 for each rune you own: **{runes}**).',
      effects: [{ do: 'socBuffLeftmostPerRune', attack: 10, health: 10 }],
    },
    genesis: {
      offerText: '**Discover** a **Tier 7** minion. It unlocks when you buy an **Epic** rune.',
      powerText: '{base} **Discover** a **Tier 7** minion. It unlocks when you buy an **Epic** rune ({gdLock}).',
      effects: [{ do: 'pickDiscoverTier7EpicLock' }],
    },
    time: {
      offerText: '**Start of Turn:** gain **2** free Refreshes for each rune you own.',
      powerText: '{base} **Start of Turn:** gain **{gdRolls}** free Refreshes (2 for each rune you own: **{runes}**).',
      effects: [{ do: 'sotFreeRefreshPerRune', count: 2 }],
    },
    bonds: {
      offerText: '**End of Turn:** give a minion of each type **+3/+3** for each rune you own.',
      powerText: '{base} **End of Turn:** give a minion of each type **+{gdBondsA}/+{gdBondsH}** (+3/+3 for each rune you own: **{runes}**).',
      effects: [{ do: 'eotBannersPerRune', attack: 3, health: 3 }],
    },
  },
  // HARLAN (owner 2026-12-29, the "Archived hero Ancients" page, R-ANCHARLAN-01..06). Buyout (untargeted, once per turn) = "Take
  // every card in the Shop, then refresh it. Costs 11 Gold, reduced by 1 each turn."
  harlan: {
    death: {
      offerText: '**Avenge (5):** Buyout costs **1 Gold** less.',
      powerText: '{base} **Avenge (5):** Buyout costs **1 Gold** less (**{bdDeathLeft}** more to go, costs **{haCost}** Gold now).',
      effects: [{ do: 'avengeBuyoutDiscount', every: 5, gold: 1 }],
    },
    fortune: {
      offerText: 'Buyout starts at **8 Gold** instead of **11**.',
      powerText: 'Take every card in the Shop, then refresh it. Costs **8 Gold**, reduced by 1 each turn.',
      effects: [{ do: 'buyoutStartsAt', gold: 8 }],
    },
    war: {
      offerText: 'When you use Buyout, give your minions **+2/+2** for each card you take.',
      powerText: '{base} When you use Buyout, give your minions **+2/+2** for each card you take{haWar}.',
      effects: [{ do: 'buyoutBuffsPerCard', attack: 2, health: 2 }],
    },
    genesis: {
      offerText: 'Buyout also gets you a plain copy of the **highest tier** minion it takes.',
      powerText: '{base} You also get a plain copy of the **highest tier** minion it takes.',
      effects: [{ do: 'buyoutCopiesTopTier' }],
    },
    time: {
      // The owner's note: "make it take the highest tier minion in the shop for free".
      offerText: '**End of Turn:** take the **highest tier** minion in the Shop for free.',
      powerText: '{base} **End of Turn:** take the **highest tier** minion in the Shop for free.',
      effects: [{ do: 'eotTakeTopTierOffer' }],
    },
    bonds: {
      offerText: 'After a Buyout, the new Shop is filled with your **most common type**.',
      powerText: '{base} The new Shop is filled with your **most common type**{haTribe}.',
      effects: [{ do: 'buyoutTopTribeShop' }],
    },
  },
  // ODELLE (owner 2026-12-29, the "Archived hero Ancients" page, R-ANCODELLE-01..06). Exhibition (passive) = "Play a minion between
  // two others of three different types: all three gain +1/+1. Improves +1/+1 every 4 cards played."
  odelle: {
    death: {
      offerText: 'If the minion you play in the middle has an **Echo**, trigger it.',
      powerText: '{base} If the minion you play in the middle has an **Echo**, trigger it.',
      effects: [{ do: 'exhibitionMiddleEcho' }],
    },
    fortune: {
      offerText: 'Each Exhibition also gives you **1 Gold**. Up to **3** each turn.',
      powerText: '{base} Each Exhibition also gives you **1 Gold**. Up to **3** each turn (**{odGoldLeft}** left this turn).',
      effects: [{ do: 'exhibitionGold', gold: 1, perTurn: 3 }],
    },
    war: {
      offerText: 'The minion you play in the middle also gains **Ward**.',
      powerText: '{base} The minion you play in the middle also gains **Ward**.',
      effects: [{ do: 'exhibitionMiddleWard' }],
    },
    genesis: {
      offerText: 'Your first Exhibition each turn also gets you a random minion of a type you **do not control**.',
      powerText: '{base} Your first Exhibition each turn also gets you a random minion of a type you **do not control**.{odGenNow}',
      effects: [{ do: 'exhibitionFirstNewType' }],
    },
    time: {
      offerText: '**End of Turn:** trigger Exhibition for each minion that sits between two others of three different types.',
      powerText: '{base} **End of Turn:** trigger Exhibition for each minion that sits between two others of three different types (**{odSpots}** right now).',
      effects: [{ do: 'eotExhibition' }],
    },
    bonds: {
      offerText: 'Exhibition hits **all** your minions.',
      powerText: '{base} It hits **all** your minions.',
      effects: [{ do: 'exhibitionHitsAll' }],
    },
  },
  // JUGGLER (owner pairings 2026-11-10, quoted above each entry). Carnival Coin (passive) = "Every 3 minions you buy, get a
  // Carnival Coin." The Coin (`carnivalcoin`) = "Gain 1 Gold. Give your minions +1/+1."
  juggler: {
    death: {
      // "Avenge (4): get a Carnival Coin." (Gildmaster's Death primitive: one running count across Shop and combat)
      offerText: '**Avenge (4):** get a **Carnival Coin**.',
      powerText: '{base} **Avenge (4):** get a **Carnival Coin** (**{gmDeathLeft}** more to go).',
      effects: [{ do: 'avengeGrantCard', every: 4, cardId: 'carnivalcoin' }],
    },
    fortune: {
      // "Carnival Coins give 3 Gold." Owner 2026-11-16 (Ancient pass 2): 2 Gold instead of 3.
      offerText: '**Carnival Coins** give **2 Gold**.',
      powerText: '{base} **Carnival Coins** give **2 Gold**.',
      effects: [{ do: 'coinGold', gold: 2 }],
    },
    war: {
      // "Each Coin you cast improves future Coin buffs by +1/+1."
      offerText: 'Each **Carnival Coin** you cast improves future Coin buffs by **+1/+1**.',
      powerText: '{base} Each **Carnival Coin** you cast improves future Coin buffs by **+1/+1** (**+{juBonusA}/+{juBonusH}** so far).',
      effects: [{ do: 'coinCastImproves', attack: 1, health: 1 }],
    },
    genesis: {
      // "Get a Carnival Coin every 2 minions you buy."
      offerText: 'Get a **Carnival Coin** every **2** minions you buy.',
      powerText: 'Every **2** minions you buy, get a **Carnival Coin** (**{juLeft}** more to go).',
      effects: [{ do: 'coinEvery', buys: 2 }],
    },
    time: {
      // "The first 2 minions you buy each turn also grant a Carnival Coin."
      // Owner 2026-11-16 (Ancient pass 2), replaced: "End of Turn: your Carnival Coins improve +1/+1 for each coin in your hand." (War's
      // improvement channel: every later Coin's buff grows)
      offerText: '**End of Turn:** your **Carnival Coins** improve by **+1/+1** for each Carnival Coin in your hand.',
      powerText: '{base} **End of Turn:** your **Carnival Coins** improve by **+1/+1** for each Carnival Coin in your hand (**{juCoins}** in hand). Improved so far: **+{juBonusA}/+{juBonusH}**.',
      effects: [{ do: 'eotCoinsImprove', attack: 1, health: 1 }],
    },
    bonds: {
      // "Buying a minion of your most common type counts twice for Carnival Coin."
      offerText: 'Buying a minion of your most common type counts **twice** for Carnival Coin.',
      powerText: '{base} Buying a minion of your most common type{juTribe} counts **twice**.',
      effects: [{ do: 'topTribeBuyCountsTwice', times: 2 }],
    },
  },
  // UNDERDWELLER (owner pairings 2026-11-10, quoted above each entry). Soulkeeper (2 Gold, once per turn) = "Discover a
  // minion that died last combat, from either side." A "Soulkeeper minion" is the minion that Discover hands over.
  underdweller: {
    death: {
      // "Soulkeeper minions with an Echo gain Rise."
      offerText: 'Soulkeeper minions with an **Echo** gain **Rise**.',
      powerText: '{base} If it has an **Echo**, it gains **Rise**.',
      effects: [{ do: 'soulkeeperEchoGainsRise' }],
    },
    fortune: {
      // "Soulkeeper costs 0 Gold." No primitive: the pairing's `power` override alone.
      offerText: 'Soulkeeper costs **0 Gold**.',
      powerText: '{base} It costs **0 Gold**.',
      power: { cost: 0 },
      effects: [],
    },
    war: {
      // "Soulkeeper minions keep the stats and keywords they died with."
      offerText: 'Soulkeeper minions keep the stats and keywords they died with.',
      powerText: '{base} It keeps the stats and keywords it died with.',
      effects: [{ do: 'soulkeeperKeepsStats' }],
    },
    genesis: {
      // "Soulkeeper also gets a plain copy of a minion you didn't pick."
      offerText: 'Soulkeeper also gets you a plain copy of a minion you did not pick.',
      powerText: '{base} You also get a plain copy of a minion you did not pick.',
      effects: [{ do: 'soulkeeperExtraCopy' }],
    },
    time: {
      // "After combat: get a plain copy of the first enemy minion that died."
      offerText: '**After combat:** get a plain copy of the first enemy minion that died.',
      powerText: '{base} **After combat:** get a plain copy of the first enemy minion that died.',
      effects: [{ do: 'afterCombatFirstFoeCopy' }],
    },
    bonds: {
      // "When you get a copy of a minion you control, give both copies +2/+2 and improve this." The step is the printed
      // amount (the "improve this" convention: Soren × War, Gorr × Bonds). Owner 2026-12-29: "+8/+8, improves by 8/8".
      offerText: 'When you get a copy of a minion you control, give both copies **+8/+8** and improve this by **+8/+8**.',
      powerText: '{base} When you get a copy of a minion you control, give both copies **+{uBonds}/+{uBonds}** and improve this by **+8/+8**.',
      effects: [{ do: 'copyOfControlledBuffImproves', amount: 8 }],
    },
  },
  // MEMBRANCE (owner pairings 2026-11-10, quoted above each entry). Memory (1 Gold, once per turn) = "Refresh the Shop
  // with plain copies of your last opponent's board." A "Memory minion" is one of those offers (`ShopCard.memory`).
  membrance: {
    death: {
      // "Memory minions with an Echo gain Rise."
      offerText: 'Memory minions with an **Echo** gain **Rise**.',
      powerText: '{base} Those with an **Echo** gain **Rise**.',
      effects: [{ do: 'memoryEchoGainsRise' }],
    },
    fortune: {
      // "Memory minions cost 2 Gold."
      offerText: 'Memory minions cost **2 Gold**.',
      powerText: '{base} They cost **2 Gold**.',
      effects: [{ do: 'memoryPrice', price: 2 }],
    },
    war: {
      // "Memory minions are exact copies, but cost 6 gold." Owner 2026-12-29: "ancient of war to 4 cost instead of 6 cost".
      offerText: 'Memory minions are **exact** copies, but cost **4 Gold**.',
      powerText: "Refresh the Shop with **exact** copies of your last opponent's board. They cost **4 Gold**.",
      effects: [{ do: 'memoryExact', price: 4 }],
    },
    genesis: {
      // "The first minion you buy from Memory each turn comes with a plain copy."
      offerText: 'The first minion you buy from Memory each turn comes with a plain copy.',
      powerText: '{base} The first minion you buy from it each turn comes with a plain copy.{mbFirst}',
      effects: [{ do: 'memoryFirstBuyCopy' }],
    },
    time: {
      // "Start of Turn: get a plain copy of a random minion from your last opponent's board."
      offerText: "**Start of Turn:** get a plain copy of a random minion from your last opponent's board.",
      powerText: "{base} **Start of Turn:** get a plain copy of a random minion from your last opponent's board.",
      effects: [{ do: 'sotCopyLastFoe' }],
    },
    bonds: {
      // "When you buy a copy of a minion that you control, give your Gilded minions +5/+5."
      // Owner 2026-11-16 (Ancient pass 2), replaced: "Playing a Gilded minion gives you 2 Triple Rewards." (2 in all: the usual one + 1 more)
      offerText: 'Playing a **Gilded** minion gives you **2** Triple Rewards.',
      powerText: '{base} Playing a **Gilded** minion gives you **2** Triple Rewards.',
      effects: [{ do: 'gildedPlayExtraRewards', extra: 1 }],
    },
  },
  // GORUN (owner pairings 2026-11-10, quoted above each entry). Blade Mastery (passive) = "When your minions attack, give
  // them +3 Attack. Improves every 8 attacks." `{base}` already prints its live grant and countdown.
  gorun: {
    death: {
      // "When a friendly minion dies, give its Attack to a random friendly minion."
      // Owner 2026-11-16 (Ancient pass 2): "twice per turn. (this should work in shop if a minion is destroyed in recruit phase, and counts
      // towards the 2 turn max.)" One budget per turn across the Shop, End of Turn and the fight.
      offerText: 'When a friendly minion dies, give its Attack to a random friendly minion. Twice per turn.',
      powerText: '{base} When a friendly minion dies, give its Attack to a random friendly minion. Twice per turn (**{goDeathLeft}** left this turn).',
      effects: [{ do: 'deathGivesAttack', perTurn: 2 }],
    },
    fortune: {
      // "Every 5 attacks, gain 1 Gold next turn." Owner 2026-11-17: every 4 attacks.
      offerText: 'Every **4** attacks, gain **1 Gold** next turn.',
      powerText: '{base} Every **4** attacks, gain **1 Gold** next turn (**{goLeft}** more to go).',
      effects: [{ do: 'attacksGold', every: 4, gold: 1 }],
    },
    war: {
      // "Blade Mastery also gives the same Health." (The owner's Alt, "Your first attacker each combat keeps its Blade
      // Mastery bonus permanently", is NOT built.)
      offerText: 'Blade Mastery also gives the same Health.',
      powerText: '{base} It also gives the same **Health**.',
      effects: [{ do: 'bladeMasteryHealth' }],
    },
    genesis: {
      // "Start of Combat: Your two left-most minions gains Ward and Flurry."
      offerText: '**Start of Combat:** your two left-most minions gain **Ward** and **Flurry**.',
      powerText: '{base} **Start of Combat:** your two left-most minions gain **Ward** and **Flurry** for that combat.',
      effects: [{ do: 'socWardFlurry', count: 2 }],
    },
    time: {
      // "Start of Combat: each of your minions gains Blade Mastery once."
      offerText: '**Start of Combat:** each of your minions gains Blade Mastery once.',
      powerText: '{base} **Start of Combat:** each of your minions gains Blade Mastery once.',
      effects: [{ do: 'socBladeMastery' }],
    },
    bonds: {
      // "When a minion attacks, your next attacker also gets its bonus."
      offerText: 'When a minion attacks, your next attacker also gets its Blade Mastery bonus.',
      powerText: '{base} Your next attacker also gets the bonus the last attacker got.',
      effects: [{ do: 'bladeMasteryBonds' }],
    },
  },
  // MIMIC (owner pairings 2026-11-10, quoted above each entry). Mimicry (passive) = "At the start of every turn, Discover
  // a hero power to wield this turn." Mimic's pairings are ALWAYS ON, whatever power it wields that turn (see
  // `ancientPairingHeroId`): Death / Fortune / War / Bonds are Soren's, Robin's, Emissary's and Gorr's powers running as
  // extra passives through those powers' own code. `{base}` = the wielded power's live text.
  mimic: {
    death: {
      // "Start of Combat: Destroy your left-most echo minion, and re-summon it when you have space." (owner: "this is
      // exactly soren's hero power, but picks the left-most echo automatically")
      offerText: '**Start of Combat:** destroy your left-most **Echo** minion and resummon it when there is room.',
      powerText: '{base} **Start of Combat:** destroy your left-most **Echo** minion and resummon it when there is room.',
      effects: [{ do: 'autoReclaimLeftmostEcho' }],
    },
    fortune: {
      // "For each minion you sell, gain 1 Gold next turn." (owner: "this is robin's hero power")
      offerText: 'For each minion you **Sell**, gain **1 Gold** next turn.',
      powerText: '{base} For each minion you **Sell**, gain **1 Gold** next turn (**{mSpoilGold} Gold** so far).',
      effects: [{ do: 'spoilsPassive', gold: 1 }],
    },
    war: {
      // "Start of Combat: Give a minion of each type +1/+1 for each spell cast this game." (owner: "this is emissary's
      // hero power, and needs to adjust retroactively so it's +x/+y based on spells cast this GAME so far already")
      // Owner 2026-11-16 (Ancient pass 2), changed: "+1/+1 for every 2 Shop spells, at End of Turn" (Shop spells cast this game, counted from
      // the run's start; a Shop buff, so permanent).
      offerText: '**End of Turn:** give a friendly minion of each type **+1/+1** for every **2** Shop spells you cast this game.',
      powerText: '{base} **End of Turn:** give a friendly minion of each type **+{mShopX}/+{mShopX}** (+1/+1 for every **2** Shop spells you cast this game: **{mShopSpells}** so far).',
      effects: [{ do: 'eotUnitedFrontPerShopSpells', every: 2 }],
    },
    genesis: {
      // "Mimic has 4 options and no longer happens automatically. Can be activated once per turn."
      offerText: 'Mimicry offers **4** powers. It no longer opens by itself. Use it once per turn.',
      powerText: '{mimicBase}',
      power: { passive: false, untargeted: true },
      effects: [{ do: 'mimicryManual', options: 4 }],
    },
    time: {
      // "Start of Turn: Get a plain copy of a minion that died last combat."
      offerText: '**Start of Turn:** get a plain copy of a minion that died last combat.',
      powerText: '{base} **Start of Turn:** get a plain copy of a minion that died last combat.',
      effects: [{ do: 'sotCopyLastCombatDeath' }],
    },
    bonds: {
      // "When you buy 3 minions in a turn, get a plain copy of one of them at random." (owner: "gorr hero power")
      offerText: 'When you buy **3** minions in a turn, get a plain copy of one of them at random.',
      powerText: '{base} When you buy **3** minions in a turn, get a plain copy of one of them at random (**{mBuys}/3**).',
      effects: [{ do: 'fourPeatPassive' }],
    },
  },
  // PRIESTESS (Duos only; owner pairings 2026-11-10, quoted above each entry). Passaria (2 Gold, targeted, once per
  // turn) = "Pass a non-Gilded minion in the Shop or on your board." "A pass" / "a card passed" below is every pass YOU
  // make: Passaria, the ordinary hand pass, a pass spell (Handout), a sold minion a rune passes. Never a team effect, a
  // Magic Hat copy, or your teammate's passes.
  priestess: {
    death: {
      // "Passing a minion with an Echo grants it Rise."
      offerText: 'Passing a minion with an **Echo** gives it **Rise**.',
      powerText: '{base} A minion with an **Echo** gains **Rise** when you **Pass** it.',
      effects: [{ do: 'passEchoGainsRise' }],
    },
    fortune: {
      // "Passaria costs 0 Gold." (the `power` override alone)
      offerText: 'Passaria costs **0** Gold.',
      powerText: '{base} It costs **0** Gold.',
      power: { cost: 0 },
      effects: [],
    },
    war: {
      // "Start of Combat: Give your minions +2/+2 for each card passed this turn." (cards passed BY YOU, owner ruling)
      // Owner 2026-11-16: count the cards passed this GAME, not this turn.
      offerText: '**Start of Combat:** Give your minions **+2/+2** for each card you passed this game.',
      powerText: '{base} **Start of Combat:** Give your minions **+2/+2** for each card you passed this game (**{prPassed}** passed: **+{prWarA}/+{prWarH}**).',
      effects: [{ do: 'socBuffPerPass', attack: 2, health: 2 }],
    },
    genesis: {
      // "Passaria also gets you a plain copy of the minion you Pass but costs 4g."
      offerText: 'Passaria also gets you a plain copy of the minion you **Pass**. It costs **4** Gold.',
      powerText: '{base} You also get a plain copy of it. It costs **4** Gold.',
      power: { cost: 4 },
      effects: [{ do: 'passariaCopyToHand' }],
    },
    time: {
      // Owner 2026-11-16 (replacing "Passaria can be used twice each turn."): "Passaria costs 0 and resets when you pass a
      // Shop spell." The cost is the `power` override; every Shop spell you pass (any pass) makes it usable again.
      offerText: 'Passaria costs **0** Gold. Passing a Shop spell resets it.',
      powerText: '{base} It costs **0** Gold. Passing a Shop spell resets it.{prReady}',
      power: { cost: 0 },
      effects: [{ do: 'passSpellResetsPassaria' }],
    },
    bonds: {
      // "When you Pass, give your left-most minion and your teammate's left-most minion +4/+4." (owner 2026-11-16, Mike's
      // tune: +10/+10 instead of +4/+4)
      offerText: "When you **Pass**, give your left-most minion and your teammate's left-most minion **+10/+10**.",
      powerText: "{base} When you **Pass**, give your left-most minion and your teammate's left-most minion **+10/+10**.",
      effects: [{ do: 'passBuffsLeftmosts', attack: 10, health: 10 }],
    },
  },
  // MAGICIAN (Duos only; owner pairings 2026-11-10, quoted above each entry). Magic Hat (passive) = "After you buy 3
  // cards, your teammate gets a copy of a random one. Twice per turn." (three buys: owner 2026-11-12) `{base}` is the hat's
  // own live text, which already prints the pairing's SHAPE (Genesis' 8 buys, Bonds' no limit: `magicHatView`).
  magician: {
    death: {
      // "Echo minions passed from Magic Hat gain Rise or Taunt at random."
      offerText: 'A Magic Hat copy of a minion with an **Echo** gains **Rise** or **Taunt** at random.',
      powerText: '{base} A copy of a minion with an **Echo** gains **Rise** or **Taunt** at random.',
      effects: [{ do: 'hatEchoGainsRiseOrTaunt' }],
    },
    fortune: {
      // "Triggering Magic Hat reduces your Shop upgrade cost by 4."
      offerText: 'Each time Magic Hat sends a copy, your Shop upgrade costs **4** Gold less.',
      powerText: '{base} Each copy sent makes your Shop upgrade cost **4** Gold less.{upgradeNow}',
      effects: [{ do: 'hatUpgradeDiscount', amount: 4 }],
    },
    war: {
      // "Start of Combat: A minion that both you and your teammate control copies of gain each others stats."
      offerText: "**Start of Combat:** When you and your teammate both have a copy of a minion, each copy gains the other's stats.",
      powerText: "{base} **Start of Combat:** When you and your teammate both have a copy of a minion, each copy gains the other's stats.",
      effects: [{ do: 'socMateCopiesShareStats' }],
    },
    genesis: {
      // "Magic Hat triggers after 8 buys, but Gilds the minion passed, or grants 3 copies of a spell passed."
      offerText: 'Magic Hat needs **8** buys. A minion copy arrives **Gilded**. A spell arrives as **3** copies.',
      powerText: '{base} A minion copy arrives **Gilded**. A spell arrives as **3** copies.',
      effects: [{ do: 'hatGenesis', buys: 8, spellCopies: 3 }],
    },
    time: {
      // "Start of Turn: Get a random copy of a card you've passed this game." (Magic Hat copies and your own passes)
      offerText: '**Start of Turn:** Get a plain copy of a random card you have passed this game.',
      powerText: '{base} **Start of Turn:** Get a plain copy of a random card you have passed this game (**{mgPassed}** passed).',
      effects: [{ do: 'sotCopyPassedCard' }],
    },
    bonds: {
      // "Magic Hat has no maximum triggers per turn."
      offerText: 'Magic Hat has no limit each turn.',
      powerText: '{base}',
      effects: [{ do: 'hatNoCap' }],
    },
  },
  // CINDY (Duos only; owner pairings 2026-11-14, quoted above each entry). Golden Gratitude (0 Gold, once per game) =
  // "The next minion your teammate buys gives you a Gilded copy of it." "Gildcrafter" in the owner's words is the
  // Goldcrafter spell. `{base}` is the power's own live text (ready / waiting / spent: `gratitudeView`).
  cindy: {
    death: {
      // "Avenge (15): give your teammate a Goldcrafter." Repeats; every friendly death in every phase counts (combat
      // deaths and Shop destroys), never a consume.
      // Owner 2026-11-19 (R-ANCIENT-CARRYOVER-01): "When 15 friendly minions die", the carry-over kind (Braum × Death's).
      offerText: 'When **15** friendly minions die, give your teammate a **Goldcrafter**.',
      powerText: '{base} When **15** friendly minions die, give your teammate a **Goldcrafter** (**{cdLeft}** more to go).',
      effects: [{ do: 'avengeTeammateGetsCard', every: 15, cardId: 'goldcrafter', carry: true }],
    },
    fortune: {
      // "Spending 40 Gold refreshes your hero power." Repeats; the refresh gives the once-per-game use back.
      offerText: 'Every **40 Gold** spent, refresh your hero power.',
      powerText: '{base} Every **40 Gold** spent, refresh it (**{cfGold}/40**).{cfBanked}',
      effects: [{ do: 'goldSpentRefreshesPower', every: 40 }],
    },
    war: {
      // "Start of Combat: your left-most minion is Gilded." Fight only, "unless engraved, then it keeps the gilded status".
      offerText: '**Start of Combat:** your left-most minion is **Gilded**.',
      powerText: '{base} **Start of Combat:** your left-most minion is **Gilded**{cwLeft}. If it is **Engraved**, it stays **Gilded**.',
      effects: [{ do: 'socGildLeftmost' }],
    },
    genesis: {
      // "Your teammate's copy is Gilded, too."
      offerText: "Your teammate's copy is **Gilded**, too.",
      powerText: "{base} Your teammate's minion is **Gilded**, too.",
      effects: [{ do: 'gratitudeGildsMateBuy' }],
    },
    time: {
      // "You and your teammate get a Goldcrafter next turn." Once, at the Start of the turn after the pick.
      offerText: 'You and your teammate get a **Goldcrafter** next turn.',
      powerText: '{base} {ctTime}',
      effects: [{ do: 'nextTurnTeamCard', cardId: 'goldcrafter' }],
    },
    bonds: {
      // "The copies of your cards are Linked. When one gains stats, the other does too." The pair is Golden Gratitude's.
      offerText: 'The copies of your cards are **Linked**. When one gains stats, the other does too.',
      powerText: '{base} The two copies are **Linked**. When one gains stats, the other does too.{cbLinked}',
      effects: [{ do: 'gratitudeLinksCopies' }],
    },
  },
  // ROSSLER (owner pairings 2026-12-03, quoted above each entry; R-ANCROSSLER-01..06). The Light
  // (passive) = a turn-4 Choose One of two of three faces. `{base}` is the live power text (the countdown or the face).
  rossler: {
    death: {
      // "When an enemy minion dies, a random friendly minion gains its Attack for this combat. (twice per combat)"; owner
      // balance 2026-12-06: "Ancient of death - 3 times per combat".
      offerText: 'When an enemy minion dies, a random friendly minion gains its Attack for this combat. 3 times per combat.',
      powerText: '{base} When an enemy minion dies, a random friendly minion gains its Attack for this combat. 3 times per combat (**{rsFoeLeft}** left this combat).',
      effects: [{ do: 'foeDeathGivesAttack', perCombat: 3 }],
    },
    fortune: {
      // "The first minion you buy each turn also gives a spell from its tier."; owner balance 2026-12-06: "Fortune - first 2
      // minions".
      offerText: 'The first **2** minions you buy each turn also give you a Shop spell of their Tier.',
      powerText: '{base} The first **2** minions you buy each turn also give you a Shop spell of their Tier.{rsFirstNow}',
      effects: [{ do: 'firstBuyTierSpell', count: 2 }],
    },
    war: {
      // "Start of Combat: Your left-most minion gains Immune while attacking. (Twice per combat)"
      offerText: '**Start of Combat:** your left-most minion gains **Immune while attacking**. Twice per combat.',
      powerText: '{base} **Start of Combat:** your left-most minion gains **Immune while attacking** for its first **2** attacks.',
      effects: [{ do: 'socLeftmostImmune', charges: 2 }],
    },
    genesis: {
      // "End of Turn: Get an exact copy of the highest health minion in the shop. This keeps any stats/effects etc."
      offerText: '**End of Turn:** get an exact copy of the highest Health minion in the Shop.',
      powerText: '{base} **End of Turn:** get an exact copy of the highest Health minion in the Shop.{rsGenesisNow}',
      effects: [{ do: 'eotCopyTopHealthShop' }],
    },
    time: {
      // "Your End of Turn effects trigger an additional time." Added to Chronos (judgement call, flagged in the PR).
      offerText: 'Your End of Turn effects trigger an additional time.',
      powerText: '{base} Your End of Turn effects trigger an additional time (**{rsEotX}** times this turn).',
      effects: [{ do: 'eotRepeatsExtra', extra: 1 }],
    },
    bonds: {
      // "Start of Combat: Destroy your lowest health minion and grant its stats to 2 friendly minions."
      offerText: '**Start of Combat:** destroy your lowest Health minion and give its stats to **2** friendly minions.',
      powerText: '{base} **Start of Combat:** destroy your lowest Health minion and give its stats to **2** friendly minions.',
      effects: [{ do: 'socDestroyLowestGiveStats', recipients: 2 }],
    },
  },
  // CINDARA (re-activated with her Ancients, owner 2026-12-05). Hoard (passive) = "Avenge (4): summon a 1/1 Whelp that
  // attacks immediately. Improve your Whelps +2/+2." `{cdWhelp}` = the size her next Whelp arrives at.
  cindara: {
    death: {
      // "Your first Whelp that dies each combat rises and attacks immediately." Owner 2026-12-05: it returns at the
      // current Hoard size with full Health.
      offerText: 'Your first Whelp that dies each combat rises and attacks immediately.',
      powerText: '{base} Your first Whelp that dies each combat rises at full size and attacks immediately.',
      effects: [{ do: 'hoardWhelpRises' }],
    },
    fortune: {
      // "Whenever you summon a Whelp, gain 1 Gold next turn." Owner 2026-12-05: Shop and combat (a Whelp played from hand counts).
      offerText: 'Whenever you summon a Whelp, gain **1 Gold** next turn.',
      powerText: '{base} Whenever you summon a Whelp, gain **1 Gold** next turn.',
      effects: [{ do: 'whelpSummonGold', gold: 1 }],
    },
    war: {
      // "Hoard's +2/+2 goes to all your Dragons, not just Whelps."
      offerText: "Hoard's **+2/+2** goes to all your Dragons, not just Whelps.",
      powerText: '**Avenge (4):** summon a **{cdWhelp}** Whelp that attacks immediately. Give your Dragons **+2/+2** for this combat, and improve your Whelps **+2/+2**.',
      effects: [{ do: 'hoardBuffsDragons' }],
    },
    genesis: {
      // "The first time Hoard triggers each combat, get a Cindara Whelp in your hand. It keeps growing with Hoard."
      offerText: 'The first time Hoard triggers each combat, get a Cindara Whelp in your hand. It keeps growing with Hoard.',
      powerText: '{base} The first time it triggers each combat, get a Cindara Whelp in your hand. It keeps growing with Hoard.',
      effects: [{ do: 'hoardFirstGetsWhelp' }],
    },
    time: {
      // "Start of Combat: Trigger Hoard."
      offerText: '**Start of Combat:** trigger Hoard.',
      powerText: '{base} **Start of Combat:** trigger Hoard.',
      effects: [{ do: 'socTriggerHoard' }],
    },
    bonds: {
      // "Hoard's buff is increased to +4/+4." The level it raises grows +4/+4 too, so every Whelp stays the same size.
      offerText: "Hoard's buff is increased to **+4/+4**.",
      powerText: '**Avenge (4):** summon a **{cdWhelp}** Whelp that attacks immediately. Improve your Whelps **+4/+4**.',
      effects: [{ do: 'hoardStep', amount: 4 }],
    },
  },
};

export function ancientPairingFor(heroId: string, id: AncientId): AncientPairing | undefined {
  return ANCIENT_PAIRINGS[heroId]?.[id];
}

/** The text an Ancient shows for a hero (the offer card / the hover preview). */
export function ancientOfferText(heroId: string, id: AncientId): string {
  return ancientPairingFor(heroId, id)?.offerText ?? ANCIENT_NOT_WRITTEN;
}

/**
 * The cards an Ancient's pairing NAMES for a hero (Kindness × Death: the Grave Invitation), for the offer's hover
 * preview (R-ANCIENT-OFFER-PREVIEW-01). Read off the pairing's own effects (every `cardId` / `spellId` they carry), so a
 * pairing that hands over or casts a card previews it with no second list to keep in step. De-duped, in effect order;
 * an id that is not a real card is dropped.
 */
export function ancientOfferCardIds(heroId: string, id: AncientId): string[] {
  const out: string[] = [];
  for (const e of ancientPairingFor(heroId, id)?.effects ?? []) {
    const named = e as { cardId?: unknown; spellId?: unknown };
    for (const c of [named.cardId, named.spellId]) {
      if (typeof c === 'string' && CARD_INDEX[c] && !out.includes(c)) out.push(c);
    }
  }
  return out;
}

// ── The meter ────────────────────────────────────────────────────────────────────────────────────────────────
export interface AncientMeterTuning {
  /** Points the meter needs to awaken (full). */
  cost: number;
  /** Points one Shop refresh adds. */
  refresh: number;
  /** Points one combat adds. */
  combat: number;
}
export const ANCIENT_METER_DEFAULTS: AncientMeterTuning = { cost: 16, refresh: 1, combat: 2 };
/** PER-HERO overrides (owner: "per-hero balance later"). Empty today; a hero entry wins over the defaults, and a
 *  tuner override wins over both. */
export const ANCIENT_METER_BY_HERO: Record<string, Partial<AncientMeterTuning>> = {};

export function ancientMeterFor(heroId: string, override?: Partial<AncientMeterTuning>): AncientMeterTuning {
  return { ...ANCIENT_METER_DEFAULTS, ...(ANCIENT_METER_BY_HERO[heroId] ?? {}), ...(override ?? {}) };
}

/** The run's Ancient state. Present only when `ancientsEnabled`. */
export interface AncientsState {
  /** Points FILLED so far (counts up to `cost`, which awakens it). */
  points: number;
  cost: number;
  refresh: number;
  combat: number;
  /** The open offer (3 distinct Ancients) — the Shop is paused while set. */
  offer?: AncientId[];
  /** The Ancient locked in for the run. */
  picked?: AncientId;
  /** The wave it awakened (the offer opened). */
  awakenedWave?: number;
  /** Monotonic UI cues: a gain (with its size + why), the offer opening, the pick. */
  gainSeq?: number;
  lastGain?: { amount: number; why: 'refresh' | 'combat' | 'set' };
  offerSeq?: number;
  pickSeq?: number;
  /** ANCIENT TRIGGER PROCS (R-FX-ANCIENT-PROC-01): cumulative count of SHOP-phase fires of the picked Ancient's
   *  event-fired effect (`procAncient`). Display only: the hero-power button plays the rune-trigger burst once per rise.
   *  Nothing in the sim branches on it. */
  procs?: number;
  /** Minions that became Gilded this run (Bonds' count): +1 per `gildMinion` call that gilds a minion (Masterwork,
   *  Golden Touch, gilded Discovers and payouts, every other gild effect) and +1 per triple. Ticks from the run's
   *  start whichever Ancient is picked, so Bonds counts gilds made before it awakened. */
  gilds?: number;
  /** WARDEN × GENESIS: friendly Ward breaks counted since the pick (carries across combats), and the cardIds of the
   *  minions whose Ward broke in the CURRENT window (cleared each time a copy is paid). */
  wardBreaks?: number;
  wardWindow?: string[];
  /** WARDEN × BONDS: board uids whose gain (or Bonds grant) the End-of-Turn pass already handled this action, so the
   *  reducer's per-action diff does not handle them again. Transient: cleared by the diff. */
  bondsHandled?: string[];
  /** The picked pairing's hero-power shape override (`AncientPairing.power`), stamped at the pick. Read by
   *  `activePowers` (heroes.ts), which cannot import this module without a cycle. */
  powerOverride?: AncientPowerOverride;
  /** The hero id whose POWER the pairing (and `powerOverride`) was picked for: the slot-0 power at the pick. Absent on
   *  saves from before 2026-11-01, read as the run's own hero (R-HERO-POWER-REPLACED-02). */
  powerOverrideFor?: string;
  /** The hero ids whose pairing's starting stamps have run this run (the pick's power, then any power gained later):
   *  `ancientSyncPower` stamps each once. Absent on older saves = only `powerOverrideFor` was stamped. */
  pairedFor?: string[];
  /** AUCTIONEER × FORTUNE: Gold banked by Shop Shouts on `wave` (the live power text prints it). */
  shoutGold?: { wave: number; gold: number };
  /** AUCTIONEER × FORTUNE: Shop Shouts since the last Gold (the running count, carried across turns). */
  shoutTick?: number;
  /** RISEN × FORTUNE: Gold the last combat's Rises banked for this turn (the live power text prints it). */
  riseGold?: number;
  /** RISEN × TIME: friendly minions summoned in the last combat (paid at the next Start of Turn; printed live). */
  lastSummons?: number;
  /** ALBUS × WAR: the hero-Pummel LIFETIME tally (friendly damage dealt), carried across combats like the keyword. */
  pummelDealt?: number;
  /** HUNCH × DEATH: the total spell improvement its Avenges have granted (banked at settle; printed live). */
  spellImproved?: { attack: number; health: number };
  /** HUNCH × DEATH: friendly deaths since the last Avenge (4), ONE running count across Shop and combat (R-ANCFIX-10). */
  hunchDeaths?: number;
  /** HUNCH × FORTUNE: max Gold Rounded Spellbook has granted this run (printed live). */
  bookMaxGold?: number;
  /** HUNCH × GENESIS: spells cast since the pick (every phase), the running count toward the next recharge. */
  genesisSpells?: number;
  /** HUNCH presentation cues (monotonic; the UI plays one beat per bump): Fortune's +max Gold on the Gold pill, and
   *  Genesis' recharge on the hero-power button. Never read by gameplay. */
  bookGoldFxSeq?: number;
  rechargeFxSeq?: number;
  /** FRANK × WAR: banked Clearance stacks (each = one more Clearance use). Kept across turns until used. */
  clearanceStacks?: number;
  /** FRANK × TIME: minions bought on `wave` (the first `count` each turn are capped at the Time price). */
  timeBuys?: { wave: number; n: number };
  /** FRANK × GENESIS: the type Clearance's refresh is narrowed to, set ONLY while that refresh rolls (read by
   *  `rollShopRow`). Transient: cleared the moment the roll is done. */
  rollTribe?: Tribe;
  /** XEROX × DEATH: friendly deaths since the last copy (Shop + combat), the running Avenge (5) count. */
  xeroxDeaths?: number;
  /** XEROX × FORTUNE: Gold the board's pairs banked at End of Turn on `wave`. */
  xeroxPairGold?: { wave: number; gold: number };
  /** XEROX × GENESIS: banked extra Copy Machine uses (spent once the once-per-game use is gone). */
  xeroxCharges?: number;
  /** XEROX × GENESIS: the turn (`wave`) Copy Machine was last used. Only one use each turn (owner 2026-11-16). */
  xeroxUsedWave?: number;
  /** The turn (`wave`) the slot-0 hero power was last USED (any hero, picked or not; `ancientNotePowerUse`). Read only at
   *  the pick, so a use made earlier on the pick turn still counts against the pairing's per-turn limits (R-ANCFIX-03). */
  powerUsedWave?: number;
  /** XEROX × BONDS: the bound pair (run uids of the original and Copy Machine's copy). Cleared for good when it breaks
   *  (`xeroxBondBroken` then stays true for the power text). */
  xeroxBond?: { a: string; b: string };
  xeroxBondBroken?: boolean;
  /** TRADESMAN × DEATH: friendly deaths since the last free Refresh (Shop + combat), the running Avenge (3) count. */
  tradesDeaths?: number;
  /** TRADESMAN × GENESIS: Refreshes since the pick (free ones included), the running count toward the next Lasso. */
  tradesRefreshes?: number;
  /** TRADESMAN × WAR: Gold the Rally graft banked for next turn on `wave` (Shop rallies + that wave's fight, at settle). */
  tradesRallyGold?: { wave: number; gold: number };
  /** TRADESMAN × TIME / BONDS: the share of Frugal's upgrade surcharge the discounts have eaten at `tier` (owner ruling
   *  2026-10-02: "Yes, down to 0"). Banked once the running cost is already at its floor; ignored at any other tier, so
   *  every tier-up path clears it by construction. */
  tradesSurchargeOff?: { tier: number; gold: number };
  /** SOREN × WAR: the live +X/+X a Reclaimed copy gains on its return (set at the pick, improved each Start of Turn). */
  sorenWarGain?: number;
  /** ROBIN × DEATH: Spoils counts (sales) on `wave`. Ticked by every Spoils sale while Ancients are on (whatever is
   *  picked), so sales made before the pick count this turn. A new wave reads 0. */
  robinSpoils?: { wave: number; n: number };
  /** ROBIN × FORTUNE: sales since the last free Refresh (the running count, since the pick). */
  robinSales?: number;
  /** ROBIN × GENESIS: the cardIds sold since the last copy (the window the copy is drawn from). */
  robinWindow?: string[];
  /** ROBIN × TIME: max Gold the End-of-Turn grant has given this run (printed live). */
  robinMaxGold?: number;
  /** ROBIN × BONDS: the marked types, in the order they were marked (one each; `'all'` = an All-types sale, which
   *  matches any typed minion). A buy of a matching minion spends the first match. Kept until used, across turns. */
  robinBonds?: (Tribe | 'all')[];
  /** TRADESMAN × FORTUNE, LEGACY (2026-10-02 to 2026-12-02): the old pending "next Refresh costs 0". No longer set; a
   *  save that still carries it spends it on its next Refresh. */
  tradesNextRefreshFree?: boolean;
  /** TRADESMAN × FORTUNE (owner 2026-12-02): this Shop already banked its free Refresh from a minion buy. Every new Shop
   *  roll (a Refresh or the turn-start roll) clears it, so it is at most one per Shop. */
  tradesBuyBankedThisShop?: boolean;
  /** RE-PETE × FORTUNE: the cardIds bought since the last Discover (every card, spells included; the running count). */
  repeteBuys?: string[];
  /** RE-PETE × WAR: the live +X/+X Second Hand's minion copies gain (set at the pick, improved after each trigger). */
  /** RE-PETE × BONDS: the spell power its Discovers have given this run (printed live). */
  repeteBondsGain?: { attack: number; health: number };
  /** GORR: the BODIED minions bought per turn (cardIds), the current and the previous turn only. Death reads `wave - 1`,
   *  Time reads `wave`. Ticked while Ancients are on, whatever is picked. */
  gorrBuys?: { wave: number; ids: string[] }[];
  /** GORR × FORTUNE / GENESIS: minions bought on `wave` (the Starform included): 0 = the next one is "the first". */
  gorrMinionBuys?: { wave: number; n: number };
  /** GORR × DEATH: friendly deaths since the last copy (Shop + combat), the running Avenge (6) count. */
  gorrDeaths?: number;
  /** GORR × BONDS: the cards bought since the last payout, one entry per buy: the bought body's uid, or null (a spell,
   *  the Starform). */
  gorrBondsWindow?: (string | null)[];
  /** GORR × BONDS: the live +X/+X the next payout gives (set at the pick, improved after each payout). */
  gorrBondsGain?: number;
  /** BRAUM × DEATH: friendly deaths since the last payout (Shop + combat), the running count toward 16. */
  bramDeaths?: number;
  /** BRAUM × FORTUNE: Gold Triple Rewards have given this run (printed live). */
  bramTripleGold?: number;
  /** BRAUM × WAR: Gilded minions PLAYED from hand this game. Ticked while Ancients are on, whatever is picked, so plays
   *  made before the pick count. */
  bramGildedPlays?: number;
  /** BRAUM × TIME: Investment's Discover is open and its pick is not taken yet (the next pick is Time's). */
  bramTimePending?: boolean;
  /** BRAUM × TIME: the minion Investment Discovered (copied every Start of Turn). */
  bramTimeCardId?: string;
  /** AYSE × TIME: Enchanted cards bought on `wave` (every card: spells and the Starform too). Ticked while Ancients are
   *  on, whatever is picked, so buys made before the pick count this turn. A new wave reads 0. */
  ayseBuys?: { wave: number; n: number };
  /** AYSE × GENESIS: the cardIds of the Enchanted cards bought in the current Lucky Seat cycle (cleared when it
   *  completes). Ticked while Ancients are on, whatever is picked. */
  ayseWindow?: string[];
  /** AYSE × WAR: the live +X/+X the next Enchanted minion bought gains (set at the pick, improved after each trigger). */
  ayseWarGain?: number;
  /** DARAH × WAR: banked Swap charges (each = one more Swap once the turn's own is spent). Kept across turns until used. */
  darahCharges?: number;
  /** DARAH × TIME: the LAST friendly minion Swap sent to the Shop on `wave` (its cardId). Ticked while Ancients are on,
   *  whatever is picked, so a Swap made before the pick that turn counts. A new wave reads nothing. */
  darahSwapped?: { wave: number; cardId: string };
  /** NADJA × DEATH: friendly deaths since the last max Gold (Shop + combat), the running Avenge (6) count. */
  nadjaDeaths?: number;
  /** NADJA × DEATH: max Gold its Avenge has given this run (printed live). */
  nadjaDeathGold?: number;
  /** BRACKUS × DEATH: friendly deaths since the last fire (Shop + combat), the running Avenge (3) count. */
  brackusDeaths?: number;
  /** BRACKUS × FORTUNE: Gold spent since the last Discover (the running count, since the pick). */
  brackusGold?: number;
  /** BRACKUS × GENESIS: the Summit pick (run uid + card) found at the pick, the lock it stands at, the cumulative
   *  `goldSpent` the Gild lands at (cleared once it has), and that it has landed. */
  brackusSummitUid?: string;
  brackusSummitCardId?: string;
  brackusLock?: number;
  brackusGildAt?: number;
  brackusGilded?: boolean;
  /** BRACKUS × TIME: the wave whose Start of Turn opens the Tier 7 Discover (cleared once it has: `brackusTimeDone`). */
  brackusTimeWave?: number;
  brackusTimeDone?: boolean;
  /** BRACKUS × BONDS: the per-Tier 7 gain Bonds has given so far (printed live). */
  brackusBondsTotal?: number;
  /** RAYSE × DEATH: friendly deaths since the last Sprout (Shop + combat), the running Avenge (4) count. */
  rayseDeaths?: number;
  /** RAYSE × DEATH: the size (N/N) the next Sprout is summoned at (starts 1, +1 per fire). */
  rayseSproutSize?: number;
  /** RAYSE × TIME: what End of Turn has added to Empowering Vines' +2/+3 so far (permanent, the run's lifetime). */
  rayseVinesBonus?: { attack: number; health: number };
  /** CASSEN × DEATH: friendly deaths since the last advance (Shop + combat), the running Avenge (7) count. */
  cassenDeaths?: number;
  /** DRAKKO × GENESIS: Drumline completions so far (each later one needs one Shout buy fewer). */
  drakkoCompletions?: number;
  /** GILDMASTER × DEATH: friendly deaths since the last Goldcrafter (Shop + combat), the running Avenge (14) count. */
  gildDeaths?: number;
  /** KESHI × DEATH: friendly deaths since the last advance (Shop + combat), the running Avenge (4) count. */
  keshiDeaths?: number;
  /** The OPEN Discover's Ancient origin, stamped by `openDiscover` from its spec (`DiscoverSpec.ancientTag`) or by
   *  Archive's own payout, and consumed by the pick (`ancientOnDiscoverPick`). 'triple' = a Triple Reward, 'crown' =
   *  a Triple Reward from Keshi's Crown, 'archive' = an Archive payout, 'discoDeath' / 'discoGenesis' = Disco Dan × Death's / Genesis' Discover. */
  discoverTag?: AncientDiscoverTag;
  /** TOBIN: the hero Quest's count since the pick, the types already played (Bonds), and whether it has paid for good. */
  heroQuest?: { n: number; types?: Tribe[]; done?: true };
  /** KESHI × WAR: the keyword each option of the OPEN Crown Triple Reward will gain, rolled as the offer opens (seeded),
   *  so the Discover shows it and the pick gets exactly that one (`ids` = the offer it was rolled for; null = no keyword
   *  left to give). Cleared with the pick. */
  crownPickKeywords?: { ids: string[]; kw: (Keyword | null)[] };
  /** DISCO DAN: the Setlist cards (card ids, in pick order), recorded as each Setlist Discover is taken while Ancients
   *  are on, whatever is picked (Fortune / War / Bonds read them). */
  discoSetlist?: string[];
  /** DISCO DAN × BONDS: the card ids that Gild at 2 copies (stamped at the pick; read by `gildCopiesNeeded`). */
  gildAt2?: string[];
  /** QUILLEN × FORTUNE: max Gold Archive has given this run (printed live). */
  quillenMaxGold?: number;
  /** KINDNESS × GENESIS: picks still owed from the open Great Presence Discover (set by the first pick, cleared by the
   *  last). Absent = none open. */
  kindnessPicksLeft?: number;
  /** MERRIN / EMISSARY / EMERALD WARDEN × DEATH: friendly deaths since the last fire (Shop + combat), the running hero
   *  Avenge count (3 / 4 / 6). One field: only one of the three can be the held power's pairing. */
  batchBDeaths?: number;
  /** EMERALD WARDEN × DEATH (ancient pass 1): the wave whose one Avenge payout has been spent (Shop or its combat). */
  ewAvengeWave?: number;
  /** CASSEN × TIME (ancient pass 1): the SECOND commission slot (the first is `RunState.commission`). */
  cassenSecond?: Commission;
  /** DRAKKO × BONDS (ancient pass 1): the live +X/+X (starts at the effect's +a) and the Shouts fired since the pick. */
  drakkoBondsX?: number;
  drakkoBondsShouts?: number;
  /** DISCO DAN × GENESIS (ancient pass 1): the uid of the locked Tier 7 pick, whose Tier lock turns into a next-turn lock. */
  discoGenesisUid?: string;
  /** MERRIN × TIME, EMISSARY × GENESIS: spells cast since the pick (every phase), the running count toward the next
   *  recharge / Shop spell. */
  batchBSpells?: number;
  /** RASCAL × DEATH: friendly deaths since the last fire (Shop + combat), the running Avenge (4) count, and the Gold its
   *  Avenges have added to All In's NEXT payout (cleared when All In pays it). */
  rascalDeaths?: number;
  rascalPot?: number;
  /** RASCAL × BONDS: the turn (`wave`) All In's discount was last switched on (once per turn). */
  rascalDiscountWave?: number;
  /** GAMBLER × DEATH: friendly deaths since the last fire (Shop + combat), the running Avenge (4) count. */
  gamblerDeaths?: number;
  /** GAMBLER: the dice the last Dice use rolled on `wave` (printed live this turn). Ticked while Ancients are on. */
  gamblerRoll?: { wave: number; dice: number[] };
  /** GAMBLER × GENESIS: the die face the Gamble being cast right now must use. Transient: cleared when the cast is done. */
  forcedGambleRoll?: number;
  /** FLINT × DEATH: friendly deaths since the last Dwarf (Shop + combat), the running Avenge (4) count. */
  flintDeaths?: number;
  /** FLINT: Dwarves bought on `wave` (Fortune's "first", Time's count) and this game (War). Ticked while Ancients are on,
   *  whatever is picked, so buys made before the pick count. */
  flintDwarfBuys?: { wave: number; n: number };
  flintDwarvesBought?: number;
  /** FLINT × GENESIS: the wave whose Dwarf Refresh is spent (any other wave: the next Refresh is the Dwarf one). */
  flintGenesisWave?: number;
  /** JUGGLER × WAR: the improvement Carnival Coin casts have banked onto later Coins' buff. */
  jugglerCoinBonus?: { attack: number; health: number };
  /** UNDERDWELLER × BONDS: the live +X/+X both copies gain (set at the pick, improved after each trigger). */
  underBondsGain?: number;
  /** UNDERDWELLER × BONDS, per-action scratch: triples combined this action, before the action boundary could see their
   *  copies (`ancientNoteTriple`). `twin` = the left-most matching board minion as the copies went in. */
  underBondsTriples?: { cardId: string; golden: string; copies: string[]; twin?: string }[];
  /** MEMBRANCE × GENESIS: Memory minions bought on `wave` (0 = the next one is "the first"). Ticked while Ancients are
   *  on, whatever is picked. A new wave reads 0. */
  memoryBuys?: { wave: number; n: number };
  /** TIFF: Dragons played this game (War's count). Ticked while Ancients are on, whatever is picked, so plays made before
   *  the pick count. */
  dragonsPlayed?: number;
  /** GUARDIAN / HARLAN × DEATH: friendly deaths toward the next Avenge (per phase, R-AVENGE-PER-COMBAT-01). */
  batchDDeaths?: number;
  /** RUNESMITH × GENESIS: the Gilded Discover has been given (once a game). */
  runesmithGildPaid?: true;
  /** HARLAN × DEATH: the Gold its Avenges took off Buyout since its last use. */
  buyoutCut?: number;
  /** ODELLE × FORTUNE: Gold its Exhibitions gave on `wave`. */
  exhibitionGold?: { wave: number; n: number };
  /** ODELLE × GENESIS: the turn whose first Exhibition has happened. */
  exhibitionFirstWave?: number;
  /** GORUN × FORTUNE / FIBBSY × WAR: friendly attacks since the last payout (the running count, since the pick). */
  gorunAttacks?: number;
  /** ANCIENT PASS 2 × Gorun × Death: Attack gifts made in the Shop on `wave` ("twice per turn"; the fight gets the rest). */
  gorunGives?: { wave: number; n: number };
  /** ANCIENT PASS 2 × Hunch × Bonds: targeted spells cast from hand on `wave` that took the double cast. */
  hunchTargeted?: { wave: number; n: number };
  /** ANCIENT PASS 2 × Keshi × Fortune: the Gold opened Triple Rewards have given (the live text). */
  keshiOpenGold?: number;
  /** ANCIENT PASS 2 × Mimic × War: Shop spells cast this game (R-SHOPSPELL-01), counted from the run's start on any
   *  Ancients run so a pick made later already sees the casts before it. */
  shopSpellsCast?: number;
  /** MIMIC × FORTUNE: Gold its passive Spoils banked on `wave` (printed live). */
  mimicSpoilGold?: { wave: number; gold: number };
  /** CINDY × DEATH: friendly deaths toward the next teammate Goldcrafter (the running count, Shop and combat). */
  cindyDeaths?: number;
  /** CINDY × FORTUNE: Gold spent toward the next refresh (the running count since the pick); `cindyRefreshBanked` = a
   *  refresh earned while Golden Gratitude was still waiting on the teammate's buy (it pays the moment the copy lands). */
  cindyGold?: number;
  cindyRefreshBanked?: number;
  /** CINDY × TIME: the wave whose Start of Turn pays the two Goldcrafters (set at the pick), and whether it has. */
  cindyTimeWave?: number;
  cindyTimeDone?: true;
  /** FRESH START (owner 2026-11-20, R-ANCFIX-11): the per-turn counts as they stood the moment the held power's
   *  pairing was gained, on `wave` (stamped by `syncPower`: the pick, or a power gained later). A ONE-SHOT "first X each
   *  turn" bonus reads its count SINCE then on that wave (`sincePairing`), so a pairing gained mid-turn pays on the NEXT
   *  X, never "Used this turn" off buys made before it existed. Counts and multi-use "first N" limits keep the look-back
   *  (R-ANCFIX-03) and read the raw count. */
  pairedAt?: { wave: number; minionBuys: number; dwarfBuys: number; memoryBuys: number; shopSpells: number };
}

/** Where an open Discover came from, for the Ancients that treat its pick specially. */
export type AncientDiscoverTag = DiscoverAncientTag;

/** Turn Ancients on for a run. Pure: returns a new run. */
export function enableAncients(run: RunState, override?: Partial<AncientMeterTuning>): RunState {
  const t = ancientMeterFor(run.heroId, override);
  return { ...run, ancientsEnabled: true, ancients: { points: 0, cost: t.cost, refresh: t.refresh, combat: t.combat } };
}

/** The Ancient state when this run plays with Ancients, else undefined (the single gate every hook reads). */
function live(state: RunState): AncientsState | undefined {
  return state.ancientsEnabled ? state.ancients : undefined;
}

/** FRESH START (R-ANCFIX-11): `raw` (a this-turn count) minus what it already was when the pairing was gained this
 *  same turn. Read ONLY by the one-shot "first X each turn" bonuses: 0 means the next X is "the first". */
function sincePairing(state: RunState, key: Exclude<keyof NonNullable<AncientsState['pairedAt']>, 'wave'>, raw: number): number {
  const b = live(state)?.pairedAt;
  return b && b.wave === state.wave ? Math.max(0, raw - b[key]) : raw;
}

/** Salt for the offer's own seeded stream (distinct from the TAG table in state.ts). */
const ANCIENT_SALT = 0x41;

/** The awakening offer a run with `seed` is shown when its meter fills on `wave`: 3 distinct Ancients from their own
 *  seeded stream (never the run cursor). Pure, so the Balance Report can rebuild the offer of a telemetry row that
 *  predates offer capture from its seed + pick wave (R-TELEMETRY-ANCIENT-01). */
export function ancientOfferFor(seed: number, wave: number): AncientId[] {
  const rng = makeRng(mixSeed(seed, ANCIENT_SALT, wave));
  const pool = [...ANCIENT_IDS];
  const offer: AncientId[] = [];
  while (offer.length < 3 && pool.length > 0) offer.push(pool.splice(rng.int(pool.length), 1)[0]!);
  return offer;
}

/** Open the awakening offer: 3 distinct Ancients, seeded off the run seed + wave (never the run cursor). */
function awaken(state: RunState, a: AncientsState): void {
  if (a.picked || a.offer) return;
  a.offer = ancientOfferFor(state.seed, state.wave);
  a.awakenedWave = state.wave;
  a.offerSeq = (a.offerSeq ?? 0) + 1;
}

/** Add `amount` points (capped at full); awakens EXACTLY once, the moment it first fills. */
function fill(state: RunState, amount: number, why: 'refresh' | 'combat'): void {
  const a = live(state);
  if (!a || a.picked || a.offer || a.points >= a.cost || amount <= 0) return;
  const before = a.points;
  a.points = Math.min(a.cost, a.points + amount);
  a.lastGain = { amount: a.points - before, why };
  a.gainSeq = (a.gainSeq ?? 0) + 1;
  if (a.points >= a.cost) awaken(state, a);
}

/** A Shop refresh happened (any refresh, paid or free): the meter fills by `refresh`. */
export function ancientsRefreshTick(state: RunState): void {
  const a = live(state);
  if (a) fill(state, a.refresh, 'refresh');
}

/**
 * An effect whose TEXT says "Refresh" re-rolled the Shop OUTSIDE the reducer's `refreshTavern` (Grand Larceny, Sigil of
 * Kinship, Spell Cart, Membrance's power, Gorr × Time's End of Turn): it is a Refresh all the same (owner rule
 * 2026-11-16, R-ANCSYS-03), so it fills the meter and runs the Refresh pairings (Tradesman × Bonds / Genesis), exactly
 * as `refreshTavern` does. Call it AFTER the new row is in. A no-op without Ancients.
 */
export function ancientOnEffectRefresh(state: RunState): void {
  if (!live(state)) return;
  ancientsRefreshTick(state);
  ancientAfterRefresh(state);
}

/** A combat was fought (called as the next Shop opens): the meter fills by `combat`. */
export function ancientsCombatTick(state: RunState): void {
  const a = live(state);
  if (a) fill(state, a.combat, 'combat');
}

/** DEV (Scene Builder "Fill meter" / set-meter): set the points filled. Full awakens it. */
export function ancientsSetMeter(state: RunState, points: number): void {
  const a = live(state);
  if (!a || a.picked || a.offer) return;
  a.points = Math.max(0, Math.min(a.cost, Math.floor(points)));
  a.lastGain = { amount: 0, why: 'set' };
  a.gainSeq = (a.gainSeq ?? 0) + 1;
  if (a.points >= a.cost) awaken(state, a);
}

/** Lock an offered Ancient in. Returns false (a refused action) when `id` was not offered. */
export function pickAncient(state: RunState, id: AncientId): boolean {
  const a = live(state);
  if (!a?.offer?.includes(id)) return false;
  a.picked = id;
  a.offer = undefined;
  a.pickSeq = (a.pickSeq ?? 0) + 1;
  a.pairedFor = [];
  syncPower(state, a, true);
  pickLookBack(state, a); // THE LOOK-BACK (R-ANCFIX-03): what already happened this turn counts at the pick
  return true;
}

/** THE LOOK-BACK at the pick (owner 2026-11-16, R-ANCFIX-03): a pairing accounts for what already happened this turn or
 *  cycle. Pick-time only (a power gained later through `ancientSyncPower` starts fresh). */
function pickLookBack(state: RunState, a: AncientsState): void {
  pickTurnPowerUse(state, a); // a hero-power use made earlier THIS turn counts against the pairing's per-turn limits
  // JUGGLER × GENESIS (R-ANCFIX-07): the Coin needs 2 buys now; a count already there is clamped one short, so the
  // next buy pays and the armed glow shows it.
  const coinNeed = ancientCoinNeed(state);
  if (effectOf(state, 'coinEvery') && (state.jugglerBuys ?? 0) >= coinNeed) state.jugglerBuys = Math.max(0, coinNeed - 1);
  // FRANK × TIME: "the first 3 minions you buy each turn": the minions already bought this turn are among them.
  if (effectOf(state, 'firstBuysCost') && !effectOf(state, 'firstBuysCost')?.perRune && a.timeBuys?.wave !== state.wave) {
    const bought = gorrMinionBuysThisTurn(state);
    if (bought > 0) a.timeBuys = { wave: state.wave, n: bought };
  }
}

/**
 * Keep the picked pairing's POWER SHAPE and its STARTING STAMPS in step with the power in slot 0 (R-ANCSYS-01). The
 * pairing follows the held power (R-HERO-POWER-REPLACED-02), so a power gained AFTER the pick (Power Shifter, Void's
 * turn-4 picks) gets that power's pairing in full: its cost / uses / passive shape, and the per-pairing start values the
 * pick stamps (Xerox's extra charge, Soren's and Gorr's printed gain, Midas' Pouch value, ...). Called by the pick, by
 * `pickPower`, and at the reducer's every-action boundary (whatever changed slot 0). Idempotent: a no-op while the
 * stamped power is still the one held. Each power's starting stamps run ONCE per run (`pairedFor`), so swapping back
 * never pays a second extra charge.
 */
export function ancientSyncPower(state: RunState): void {
  const a = live(state);
  if (a?.picked) syncPower(state, a, false);
}

function syncPower(state: RunState, a: AncientsState, force: boolean): void {
  const forId = ancientPairingHeroId(state);
  const was = a.powerOverrideFor ?? state.heroId;
  if (!force && was === forId) return;
  // A save from before `pairedFor` existed already stamped the power it picked for.
  const done = a.pairedFor ?? [was];
  a.powerOverrideFor = forId; // the pairing belongs to the power held right now
  // FRESH START (R-ANCFIX-11): a one-shot "first X each turn" bonus counts from here, not from the turn's start.
  a.pairedAt = { wave: state.wave, minionBuys: gorrMinionBuysThisTurn(state), dwarfBuys: flintDwarfBuysThisTurn(state), memoryBuys: memoryBuysThisTurn(state), shopSpells: shopSpellsBoughtThisTurn(state) };
  const shape = activeAncientPairing(state)?.power;
  a.powerOverride = shape ? { ...shape } : undefined;
  if (!done.includes(forId)) {
    a.pairedFor = [...done, forId];
    pairingStamps(state, a);
  } else a.pairedFor = done;
  ancientSyncVanguard(state); // EMERALD WARDEN × WAR / GENESIS / BONDS: Vanguard's button, when the Shop is already Tier 6
}

/** The per-pairing start values and grants a pairing gets the moment it becomes active (the pick, or a later power). */
function pairingStamps(state: RunState, a: AncientsState): void {
  const extra = effectOf(state, 'copyMachineExtraCharge');
  if (extra) a.xeroxCharges = (a.xeroxCharges ?? 0) + extra.charges; // XEROX × GENESIS: banked at the pick
  const war = effectOf(state, 'reclaimGainImproves');
  if (war) a.sorenWarGain = war.amount; // SOREN × WAR: starts at the printed amount
  const gBonds = effectOf(state, 'buysBuffImproves');
  if (gBonds) a.gorrBondsGain = gBonds.amount; // GORR × BONDS: starts at the printed amount
  const aWar = effectOf(state, 'enchantedBuyBuffImproves');
  if (aWar) a.ayseWarGain = aWar.amount; // AYSE × WAR: starts at the printed amount
  brackusOnPick(state, a); // BRACKUS × GENESIS / TIME: the Summit lock grows, the countdown starts
  batch5OnPick(state, a); // RAYSE / CASSEN / DRAKKO / GILDMASTER: the pick-time stamps
  batch6OnPick(state, a); // MIDAS / QUILLEN / DISCO DAN: the pick-time grants and stamps
  batchCOnPick(state, a); // UNDERDWELLER × BONDS: starts at the printed amount
  cindyOnPick(state, a); // CINDY × TIME / GENESIS / BONDS: the turn, and the riders for an arm already sent
}

/** The reducer's `heroPower` just spent a use of the power in `slot` (Ancients on; picked or not). Stamps the turn. */
export function ancientNotePowerUse(state: RunState, slot: number): void {
  const a = live(state);
  if (a && slot === 0) a.powerUsedWave = state.wave;
}

/**
 * THE PICK TURN (R-ANCFIX-03, one shared boundary for every pairing): the hero power was already used this turn,
 * before the Ancient was picked. The pairing must see that use, the same as a use made after the pick:
 *  - a pairing that makes the power usable N times a turn (`usesPerTurn`: Nadja / Merrin × Fortune, Cassen × Time)
 *    counts it as this turn's first use (the old shape spent `heroReady`, not `heroUsesThisTurn`);
 *  - XEROX × GENESIS (one Copy Machine use each turn) marks this turn used;
 *  - RASCAL × BONDS ("the turn you use All In") gives this turn's discount now.
 */
function pickTurnPowerUse(state: RunState, a: AncientsState): void {
  if (a.powerUsedWave !== state.wave) return;
  const per = activePowers(state)[0]?.usesPerTurn;
  if (per && (state.heroUsesThisTurn ?? 0) === 0) {
    state.heroUsesThisTurn = 1;
    state.heroReady = 1 < per;
  }
  if (effectOf(state, 'copyMachineExtraCharge')) a.xeroxUsedWave = state.wave;
  rascalBondsDiscount(state, a); // a no-op unless the pairing is Rascal × Bonds (slot 0 holds All In)
}

/** The Shop is paused behind the awakening offer. */
export function ancientOfferOpen(state: RunState): boolean {
  return !!live(state)?.offer?.length;
}

/**
 * THE AWAKENING LEADS THE RUNEFORGE (owner 2026-11-19, R-ANCIENT-ORDER-01): a meter filled by the fight that opens a
 * rune turn awakens BEFORE the rune select. True while that offer is unanswered and the forge is the only other
 * decision up (a quest, a hero-power pick or a Discover still goes first). The reducer lets the pick through the
 * open forge on it, and the UI holds the forge behind the awakening on it.
 */
export function ancientLeadsRuneforge(state: RunState): boolean {
  const a = live(state);
  if (!a?.offer?.length || a.lastGain?.why !== 'combat' || !state.runeforgeOffer) return false;
  return !(state.discover || state.chooseOne || state.pendingTarget || state.questOffer || state.powerOffer || state.scoutedNextOpponent?.length);
}

/**
 * The hero id whose pairing is in play: the hero whose POWER sits in slot 0 right now (owner ruling 2026-11-01,
 * R-HERO-POWER-REPLACED-02: pairings follow the held power). Native heroes read their own id, as before. A Gildmaster
 * who Power Shifts Gildcrafter away loses Gildmaster × War; a hero who gains Gildcrafter in slot 0 has it.
 */
export function ancientPairingHeroId(state: Pick<RunState, 'heroId' | 'adoptedPowerId' | 'mimicPowerId' | 'voidPowerIds'>): string {
  // MIMIC (owner pairings 2026-11-10): Mimic's own pairings are always on, whatever power it wields this turn. Its
  // disguise changes every turn, so the pairing belongs to Mimicry itself, never to the power of the day.
  if (getHero(state.heroId).power.kind === 'mimic') return state.heroId;
  return wieldedPowerId(state, 0) ?? state.heroId;
}

/** The picked Ancient's pairing for the power the run holds now (undefined = none picked, or "Not written yet"). */
export function activeAncientPairing(state: RunState): AncientPairing | undefined {
  const a = live(state);
  return a?.picked ? ancientPairingFor(ancientPairingHeroId(state), a.picked) : undefined;
}

function effectOf<K extends AncientEffect['do']>(state: RunState, kind: K): Extract<AncientEffect, { do: K }> | undefined {
  return activeAncientPairing(state)?.effects.find((e): e is Extract<AncientEffect, { do: K }> => e.do === kind);
}

/** Live combat values the Ancient power text folds in (undefined outside a fight being replayed). */
export interface AncientPowerLive {
  /** Your minions' attacks so far in the fight on screen (TOBIN × WAR's count). */
  attacks?: number;
  /** The fight's latest `shopSpellTally` count, this turn's Shop casts included (TOBIN × FORTUNE's count). */
  shopSpellTally?: number;
  /** ALBUS × WAR: friendly damage LANDED so far in the fight on screen (the replay's `dmg` events whose dealer is a
   *  player body, Heavy Hand folded), added to the carried-in tally so the Pummel readout ticks with each hit. */
  friendlyDamage?: number;
  /** Friendly minions summoned SO FAR in the fight on screen (the replay's step-tagged `summonCombat` tally, the same
   *  summon-entry chokepoint `ancientCountSummons` counts), so Time's printed count follows the replay beat. */
  combatSummons?: number;
  /** FRANK × WAR: Clearance stacks gained SO FAR in the fight on screen (the replay's `questTrigger` events for
   *  `ANCIENT_CLEARANCE_STACK_FLAG`), added to the banked count so the readout ticks with each Avenge. */
  clearanceStacks?: number;
  /** XEROX × DEATH: friendly deaths SO FAR in the fight on screen (the replay's tally), added to the carried-in running
   *  count so the Avenge (5) readout ticks with each death. */
  friendlyDeaths?: number;
  /** TRADESMAN × DEATH: free Refreshes the fight on screen has gained SO FAR (the replay's `questTrigger` events for
   *  `ANCIENT_REFRESH_AVENGE_FLAG`), added to the banked count so the readout ticks with each Avenge. */
  freeRefreshes?: number;
  /** TRADESMAN × WAR: the Rally graft's fires SO FAR in the fight on screen (the replay's `questTrigger` events for
   *  `ANCIENT_RALLY_GOLD_FLAG`, one per fire); the text multiplies by the pairing's Gold. */
  rallyFires?: number;
  /** DARAH × WAR: Swap charges the fight on screen has gained SO FAR (the replay's `questTrigger` events for
   *  `ANCIENT_SWAP_CHARGE_FLAG`), added to the banked count so the readout ticks with the payout. */
  swapCharges?: number;
  /** DRAKKO × BONDS: friendly Shout fires SO FAR in the fight on screen (the replay's `questTrigger` events for
   *  `ANCIENT_DRAKKO_SHOUT_FLAG`), so the live +X/+X and "more to go" move with each Shout (R-ANCSYS-04). */
  shoutFires?: number;
  /** EMERALD WARDEN × DEATH: the turn's one Avenge payout has fired in the fight on screen (the replay's `questTrigger`
   *  events for `ANCIENT_EW_AVENGE_FLAG`), so "Used this turn." shows the moment it pays (R-ANCSYS-04). */
  ewAvengeFired?: number;
  /** GORUN × DEATH: Attack gifts made SO FAR in the fight on screen (the replay's `questTrigger` events for
   *  `ANCIENT_GORUN_GIFT_FLAG`), so "left this turn" counts down with each gift (R-ANCSYS-04). */
  attackGifts?: number;
  /** A per-combat budget spent SO FAR in the fight on screen (the replay's `questTrigger` events for
   *  `ANCIENT_CAP_SPENT_FLAG`): Rayse × War / Genesis and Lord of the Risen × Death / Genesis count their "left" down. */
  capSpent?: number;
}

/**
 * THE PER-COMBAT CAPS SHOW A COUNTER (owner 2026-11-16, R-ANCFIX-09: "anything with a max count per combat or per phase
 * must show a counter"). `{capLeft}`: a summon / Rise budget, counted down live by the fight's `ANCIENT_CAP_SPENT_FLAG`
 * pulses (`combat.capSpent`). `{pummelLeft}`: a capped Pummel's payouts left, from the crossings the fight on screen has
 * made (the carried tally plus `combat.friendlyDamage`, the way Flash × War prints its own). A fresh budget every combat.
 */
function capLeftText(state: RunState, text: string, combat: AncientPowerLive): string {
  if (!text.includes('{capLeft}') && !text.includes('{pummelLeft}')) return text;
  // The same numbers the medallion's counters read (`ancientCapCounts`, R-HUD-POWER-COUNTERS-01).
  const { capLeft, pummelLeft } = ancientCapCounts(state, combat);
  return text.replace('{capLeft}', String(capLeft)).replace('{pummelLeft}', String(pummelLeft));
}

/** Every Ancient End-of-Turn entry is a recurring End-of-Turn effect, so Chronos (and Chrono Staff, Parliament) repeat
 *  it. A readout that already folds the repeats into its number (Xerox × Fortune, Ayse / Flint × Time) says nothing more;
 *  every other End-of-Turn pairing says how many times it triggers this turn when that is more than once (R-ANCFIX-08). */
const EOT_FOLDED = ['{pairGold}', '{ayTimeA}', '{flTimeA}', '{rsEotX}'];
function eotRepeatsText(state: RunState, template: string, text: string): string {
  if (!template.includes('**End of Turn') || EOT_FOLDED.some((t) => template.includes(t))) return text;
  const n = eotRepeatsOf(state);
  return n > 1 ? `${text} It triggers **${n}** times this turn.` : text;
}

/** How many times End of Turn fires this turn (Chronos, Chrono Staff, Parliament; at least 1). */
function eotRepeatsOf(state: RunState): number {
  return Math.max(1, endOfTurnRepeats(state));
}

/** The resolved hero-power text, or undefined when no pairing is active (the caller keeps its base text). */
// ── Tobin (Tagalong): a hero Quest ───────────────────────────────────────────────────────────
/** The Quest as it stands: how many are done and how many it needs. Bonds never asks for more types than the game has.
 *  `combat` = the fight on screen so far, so War's attacks and Fortune's Shop spells tick live. */
export function ancientHeroQuest(state: RunState, combat: AncientPowerLive = {}): { have: number; need: number; done: boolean } | undefined {
  const a = live(state);
  const e = effectOf(state, 'heroQuest');
  if (!a || !e) return undefined;
  const need = e.goal === 'playTypes' ? Math.max(1, Math.min(e.count, state.tribes.filter((t) => t !== 'neutral').length)) : e.count;
  const done = !!a.heroQuest?.done;
  const have = done ? need : Math.min(need, (a.heroQuest?.n ?? 0) + (e.goal === 'attacks' ? combat.attacks ?? 0 : e.goal === 'castShopSpells' ? combatShopSpells(state, combat.shopSpellTally) : 0));
  return { have, need, done };
}

/** Shop spells cast in a fight: the fight's running tally starts from this turn's Shop casts (`shopSpellTally`). */
const combatShopSpells = (state: RunState, tally: number | undefined): number => Math.max(0, (tally ?? 0) - (state.shopSpellsThisTurn ?? 0));

/** The standing reward `kind`, once its Quest is complete. */
function heroQuestReward<K extends HeroQuestReward['kind']>(state: RunState, kind: K): Extract<HeroQuestReward, { kind: K }> | undefined {
  const r = live(state)?.heroQuest?.done ? effectOf(state, 'heroQuest')?.reward : undefined;
  return r?.kind === kind ? r as Extract<HeroQuestReward, { kind: K }> : undefined;
}

/** FORTUNE: Gold off every Shop spell (`spellCostReduction`). */
export function ancientShopSpellDiscount(state: RunState): number {
  return heroQuestReward(state, 'shopSpellDiscount')?.gold ?? 0;
}

/** NEXUS: is this Ancient of hers on? */
export const ancientCoreIs = (state: RunState, kind: Extract<AncientEffect, { do: 'core' }>['kind']): boolean => !!live(state) && effectOf(state, 'core')?.kind === kind;

/** Count `n` of `goal`. Pays the reward each time the count is met; past the goal a `repeat` Quest keeps the remainder. */
function countHeroQuest(state: RunState, goal: HeroQuestGoal, n: number): void {
  const a = live(state);
  const e = effectOf(state, 'heroQuest');
  if (!a || !e || e.goal !== goal || n <= 0 || a.heroQuest?.done) return;
  const q = (a.heroQuest ??= { n: 0 });
  q.n += n;
  const need = ancientHeroQuest(state)!.need;
  while (q.n >= need && !q.done) {
    if (e.repeat) q.n -= need; else q.done = true;
    procAncient(state);
    payHeroQuest(state, e.reward);
  }
}

function payHeroQuest(state: RunState, r: HeroQuestReward): void {
  if (r.kind === 'discover') {
    for (let i = 0; i < r.count; i++) queueDiscover(state, { kind: 'minion', tier: r.tier, exactTier: r.tier, ...(r.setStats ? { setStats: r.setStats } : {}) });
  } else if (r.kind === 'discoverGildedTopType') {
    const tribe = dominantBoardTribe(state);
    queueDiscover(state, { kind: 'minion', tier: state.tier, golden: true, ...(tribe ? { tribe } : {}) });
  } else if (r.kind === 'discoverExactBoardCopy') {
    const ids = [...new Set(state.board.map((c) => c.cardId))].filter(canCopy);
    if (ids.length > 0) queueDiscover(state, { kind: 'pool', ids, ancientTag: 'boardCopy' });
  } else if (r.kind === 'allTypes') markHeroQuestAllTypes(state);
}

/** BONDS, paid: every minion on your board and in your hand counts as every type (`allTypes` bodies in combat too). Idempotent. */
function markHeroQuestAllTypes(state: RunState): void {
  if (!heroQuestReward(state, 'allTypes')) return;
  for (const c of [...state.board, ...state.hand]) if (!c.allTribes && CARD_INDEX[c.cardId]?.spell !== true && !CARD_INDEX[c.cardId]?.ruby) c.allTribes = true;
}

/** BONDS: the played minion adds each of its types not seen yet; an every-type minion adds one the Quest still misses. */
function countHeroQuestTypes(state: RunState, played: BoardCard): void {
  const a = live(state);
  if (!a || effectOf(state, 'heroQuest')?.goal !== 'playTypes' || a.heroQuest?.done) return;
  const q = (a.heroQuest ??= { n: 0 });
  const seen = (q.types ??= []);
  const missing = state.tribes.filter((t) => t !== 'neutral' && !seen.includes(t) && isTribe(played, t));
  const every = CARD_INDEX[played.cardId]?.universalTribe || played.allTribes;
  const add = every ? missing.slice(0, 1) : missing;
  seen.push(...add);
  countHeroQuest(state, 'playTypes', add.length);
}

/** TIME's Discover: the option becomes an exact copy of that minion on your board (stats, buffs, keywords, Gilded), the
 *  strongest one when you hold several of it. The minion left before the pick: a plain copy. */
function shapeBoardCopy(state: RunState, taken: BoardCard): void {
  const twins = state.board.filter((c) => c.cardId === taken.cardId);
  if (twins.length === 0) return;
  const src = twins.reduce((x, y) => (y.attack + y.health > x.attack + x.health ? y : x));
  const { uid } = taken;
  for (const k of Object.keys(taken)) delete (taken as unknown as Record<string, unknown>)[k];
  Object.assign(taken, exactBoardCopyFields(src), { uid });
}

export function ancientPowerText(state: RunState, base: string, combat: AncientPowerLive = {}, template?: string): string | undefined {
  const p = activeAncientPairing(state);
  if (!p) return undefined;
  // `template` (internal, `ancientPowerParts`): the pairing's own text with its live readouts marked, resolved by the
  // SAME chain, so the two-section tip can never print a different number than the combined text.
  const powerText = template ?? p.powerText;
  const per = effectOf(state, 'powerBuffPerGild');
  const a = live(state);
  const gilds = a?.gilds ?? 0;
  let text = powerText;
  const g = aegisGrantOf(state);
  const aegis = g.health > 0 ? `+${g.attack}/+${g.health}` : `+${g.attack} Attack`;
  const copy = effectOf(state, 'wardBreaksGetCopy');
  const wardLeft = copy ? copy.every - ((a?.wardWindow?.length ?? 0) % copy.every) : 0;
  const shoutGold = a?.shoutGold?.wave === state.wave ? a.shoutGold.gold : 0;
  const sg = effectOf(state, 'shopShoutGold');
  const shoutLeft = sg ? Math.max(1, sg.every ?? 1) - ((a?.shoutTick ?? 0) % Math.max(1, sg.every ?? 1)) : 0;
  const time = effectOf(state, 'sotBuffPerCombatSummon');
  // RISEN × TIME, REAL TIME (R-REALTIME-01 / R-ANCRISEN-07): during a fight the count is the replay's running tally of
  // friendly summons up to the beat on screen, so it ticks with each summon instead of jumping at resolution.
  const liveSummons = !!time && combat.combatSummons !== undefined;
  const summons = liveSummons ? combat.combatSummons! : a?.lastSummons ?? 0;
  const pummel = effectOf(state, 'pummelGrantsCards');
  const pummelNow = pummel ? ((a?.pummelDealt ?? 0) + (combat.friendlyDamage ?? 0)) % Math.max(1, pummel.every) : 0;
  const hunch = hunchLive(state);
  const stacks = (a?.clearanceStacks ?? 0) + (combat.clearanceStacks ?? 0);
  const deathFree = effectOf(state, 'clearanceDestroyFirstFree') && state.shop.some((o) => o.clearanceFree) ? ' Free buy ready.' : '';
  const top = effectOf(state, 'clearanceTopTribe') ? dominantBoardTribe(state) : null;
  const genesisTribe = top ? ` (**${top.charAt(0).toUpperCase()}${top.slice(1)}**)` : '';
  // XEROX: Death's countdown (live through a fight), Fortune's pairs + Gold, Genesis' uses, Bonds' bond.
  const xDeathLeft = ancientXeroxAvengeLeft(state, combat.friendlyDeaths ?? 0) ?? 0;
  const pairs = boardPairs(state);
  // The End-of-Turn payouts print what End of Turn will really give: Chronos (and Chrono Staff, Parliament) repeat the
  // entry, so the readout folds those repeats in (R-ANCFIX-08; Xerox × Fortune, Ayse × Time, Flint × Time).
  const eotX = eotRepeatsOf(state);
  const pairGold = (effectOf(state, 'pairsGoldNextTurn')?.gold ?? 0) * pairs * eotX;
  text = capLeftText(state, text, combat);
  const hq = ancientHeroQuest(state, combat); // TOBIN: the Quest's live count
  if (hq) text = text.replace('{hqNeed}', String(hq.need)).replace('{hq}', hq.done ? 'complete' : `${hq.have}/${hq.need}`);
  text = text.replace('{xDeathLeft}', String(xDeathLeft)).replace('{pairs}', String(pairs)).replace('{pairGold}', String(pairGold))
    .replace('{charges}', String(ancientCopyUsesLeft(state))).replace('{bond}', xeroxBondText(state))
    .replace('{xUsedNow}', live(state)?.xeroxUsedWave === state.wave && ancientCopyUsesLeft(state) > 0 ? ' Used this turn.' : '');
  // TRADESMAN: Death's countdown (live through a fight) + the banked free Refreshes (plus the fight's so far),
  // Genesis' Refreshes to the next Lasso, War's Gold banked for next turn, Time / Bonds' live upgrade price.
  text = text.replace('{tDeathLeft}', String(ancientTradesAvengeLeft(state, combat.friendlyDeaths ?? 0) ?? 0))
    .replace('{freeRolls}', String(Math.max(0, state.freeRolls ?? 0) + (combat.freeRefreshes ?? 0)))
    .replace('{lassoLeft}', String(tradesLassoLeft(state))).replace('{rallyGold}', String(tradesRallyGoldNow(state) + (effectOf(state, 'minionsRallyGold')?.gold ?? 0) * (combat.rallyFires ?? 0)))
    .replace('{upgradeNow}', tradesUpgradeText(state)).replace('{tNextFree}', ancientTradesRefreshFree(state) ? 'Yes' : 'No')
    .replace('{tShopBuy}', live(state)?.tradesBuyBankedThisShop ? 'used' : 'ready');
  // SOREN × WAR: the live +X/+X (it improves every Start of Turn). Printed twice, so every occurrence.
  text = text.split('{reclaimGain}').join(String(ancientReclaimGain(state)));
  // ROBIN: Death's live per-summon gain, Fortune / Genesis countdowns, Time's total, Bonds' marked types.
  const fr = effectOf(state, 'sellsGrantFreeRefresh');
  const gc = effectOf(state, 'sellsGetCopy');
  text = text.replace('{refreshLeft}', String(fr ? Math.max(1, fr.every) - ((a?.robinSales ?? 0) % Math.max(1, fr.every)) : 0))
    .replace('{copyLeft}', String(gc ? Math.max(1, gc.every) - ((a?.robinWindow?.length ?? 0) % Math.max(1, gc.every)) : 0))
    .replace('{maxGold}', String(a?.robinMaxGold ?? 0)).replace('{bondsTypes}', robinBondsText(state));
  // RE-PETE: Fortune's countdown, War's live +X/+X (printed twice), Time's next trigger turn.
  const rd = effectOf(state, 'buysDiscoverLocked');
  text = text.replace('{rBuysLeft}', String(rd ? Math.max(1, rd.every) - ((a?.repeteBuys?.length ?? 0) % Math.max(1, rd.every)) : 0))
    .replace('{rBondsA}', String(live(state)?.repeteBondsGain?.attack ?? 0)).replace('{rBondsH}', String(live(state)?.repeteBondsGain?.health ?? 0))
    .replace('{shNext}', ancientSecondHandNextText(state));
  // GORR: Death's countdown (live through a fight), Fortune / Genesis "this turn" state, War's Pummel progress (live
  // through a fight), Time's buys this turn, Bonds' live +X/+X (printed twice) and countdown.
  const gp = effectOf(state, 'pummelCopyWarband');
  const gpEvery = Math.max(1, gp?.every ?? 1);
  const gb = effectOf(state, 'buysBuffImproves');
  const firstOpen = gorrFirstOpen(state); // Fortune / Genesis: counted since the pairing was gained (R-ANCFIX-11)
  text = text.replace('{gDeathLeft}', String(ancientGorrAvengeLeft(state, combat.friendlyDeaths ?? 0) ?? 0))
    .replace('{gFreeNow}', firstOpen && !state.freeBuyUsedThisTurn ? ' Ready this turn.' : ' Used this turn.')
    .replace('{gFirstNow}', firstOpen ? ' Ready this turn.' : ' Used this turn.')
    .replace('{gPummelNow}', String(gp ? ((a?.pummelDealt ?? 0) + (combat.friendlyDamage ?? 0)) % gpEvery : 0)).replace('{gPummelEvery}', String(gp?.every ?? 0))
    .replace('{gBoughtNow}', String(gorrBuysOn(state, state.wave).length))
    .split('{gBondsGain}').join(String(gb ? a?.gorrBondsGain ?? gb.amount : 0))
    .replace('{gBondsLeft}', String(gb ? Math.max(1, gb.every) - ((a?.gorrBondsWindow?.length ?? 0) % Math.max(1, gb.every)) : 0));
  text = bramPowerText(state, text, combat);
  // AYSE: War's live +X/+X (printed twice), Time's Enchanted buys this turn and the grant they give right now.
  const ayN = ayseBuysThisTurn(state);
  const ayT = effectOf(state, 'eotBuffPerEnchantedBuy');
  text = text.split('{ayWarGain}').join(String(ancientAyseWarGain(state)))
    .replace('{ayTimeN}', String(ayN)).replace('{ayTimeA}', String((ayT?.attack ?? 0) * ayN * eotX)).replace('{ayTimeH}', String((ayT?.health ?? 0) * ayN * eotX));
  // DARAH: War's Pummel progress (live through a fight) + banked charges (plus the fight's so far), Time's swapped minion.
  const dp = effectOf(state, 'pummelSwapCharge');
  text = text.replace('{dPummelNow}', String(dp ? ((a?.pummelDealt ?? 0) + (combat.friendlyDamage ?? 0)) % Math.max(1, dp.every) : 0))
    .replace('{dPummelEvery}', String(dp?.every ?? 0))
    .replace('{dCharges}', String(ancientSwapCharges(state) + Math.max(0, combat.swapCharges ?? 0)))
    .replace('{dSwapped}', darahSwappedText(state));
  // NADJA: Death's countdown + max Gold so far (both live through a fight), Fortune's uses left, War's live Rally.
  text = text.replace('{nDeathLeft}', String(ancientNadjaAvengeLeft(state, combat.friendlyDeaths ?? 0) ?? 0))
    .replace('{nDeathGold}', String(nadjaDeathGoldLive(state, combat.friendlyDeaths ?? 0)))
    .replace('{nUsesLeft}', String(Math.max(0, (a?.powerOverride?.usesPerTurn ?? 1) - (state.heroUsesThisTurn ?? 0))))
    .replace('{nSpent}', String(countedGoldSpentThisTurn(state))).replace('{nRally}', String(ancientNadjaRallyAttack(state)));
  // BRACKUS: Death's countdown (live through a fight), Fortune's Gold to go, War's copy source, Genesis' lock + Gild
  // state, Time's countdown, Bonds' total so far.
  text = text.replace('{smDeathLeft}', String(ancientBrackusAvengeLeft(state, combat.friendlyDeaths ?? 0) ?? 0))
    .replace('{smGoldLeft}', String(brackusGoldLeft(state))).replace('{smWarCopy}', brackusWarText(state))
    .replace('{smLock}', String(a?.brackusLock ?? SUMMIT_LOCK_GOLD)).replace('{smGenesis}', brackusGenesisText(state))
    .replace('{smTimeLeft}', brackusTimeText(state)).split('{smBondsTotal}').join(String(a?.brackusBondsTotal ?? 0));
  text = batch5PowerText(state, text, base, combat);
  text = batch6PowerText(state, text, combat);
  text = batchBPowerText(state, text, combat);
  text = batchAPowerText(state, text, combat); // RASCAL / GAMBLER / PETE / FLINT / JUGGLER
  text = batchDPowerText(state, text, combat); // RUNESMITH / GUARDIAN / HARLAN / ODELLE
  text = batchCPowerText(state, text, base);
  text = pass2PowerText(state, text, combat); // ANCIENT PASS 2
  text = duosPowerText(state, text); // PRIESTESS / MAGICIAN
  text = cindyPowerText(state, text, combat); // CINDY
  text = rosslerAncientPowerText(state, text, combat); // ROSSLER
  text = cindaraPowerText(state, text); // CINDARA
  text = eotRepeatsText(state, powerText, text);
  return text.replace('{base}', base).replace('{avengeNow}', String(hunch.avengeNow)).replace('{deathA}', String(hunch.deathA)).replace('{deathH}', String(hunch.deathH))
    .replace('{bookGold}', String(a?.bookMaxGold ?? 0)).replace('{genesisLeft}', String(hunch.genesisLeft)).replace('{timeTier}', String(albusTimeTier(state)))
    .replace('{stacks}', String(stacks)).replace('{deathFree}', deathFree).replace('{genesisTribe}', genesisTribe).replace('{timeLeft}', String(ancientTimeBuysLeft(state)))
    .replace('{pummelNow}', String(pummelNow)).replace('{pummelEvery}', String(pummel?.every ?? 0)).replace('{timeWhen}', liveSummons ? 'This combat' : 'Last combat').replace('{shoutGold}', String(shoutGold)).replace('{shoutLeft}', String(shoutLeft))
    .replace('{riseGold}', String(a?.riseGold ?? 0)).replace('{summons}', String(summons))
    .replace('{timeA}', String((time?.attack ?? 0) * summons)).replace('{timeH}', String((time?.health ?? 0) * summons)).replace('{aegis}', aegis).replace('{wardLeft}', String(wardLeft)).replace('{recharge}', String(INDY_GILD_RECHARGE_GOLD))
    .replace('{gilds}', String(gilds)).replace('{gildA}', String((per?.attack ?? 0) * gilds)).replace('{gildH}', String((per?.health ?? 0) * gilds));
}

/**
 * THE TWO-SECTION POWER TIP (owner 2026-12-09, "2 sections is the cleanest for sure"; R-TEXT-POWER-TIP-SECTIONS-01). The
 * same words as `ancientPowerText`, cut into what the hover shows:
 *  - `power`: the hero power's rule. For a pairing that ADDS an effect (its text opens with `{base}`) that is the base
 *    power's own live text; for one that REWRITES the power it is the power as it now works.
 *  - `ancient`: the Ancient's section. What it adds, or (a rewrite) the Ancient's own offer words saying what changed.
 *  - `limit`: a standalone "Twice per combat." / "Once per turn." sentence, lifted beside the Ancient's name.
 *  - `live`: the live readouts the combined text prints in brackets ("2 left this combat", "Pummel 0/400"), for the
 *    footer. A bracket that also states a RATE ("+20/+20 for every Gilded minion this game: 3 so far") stays in its
 *    sentence, and so does every live value printed outside brackets (the card-text rule: the current number shows).
 * Derived from the pairing's one text, never authored twice, so every pairing (and every future one) splits itself.
 */
export interface AncientPowerParts { power: string; ancient: string; limit: string | null; live: string[]; rewrites: boolean }

const LIVE_OPEN = '\uE000';
const LIVE_CLOSE = '\uE001';
const LIVE_BRACKET = /\(([^()]*\{[A-Za-z0-9]+\}[^()]*)\)/g;
const KEEPS_ITS_SENTENCE = /for (every|each)\b/;
const LIMIT_SENTENCE = /(^|[.!] )((?:Once|Twice|\*\*\d+\*\* times|\d+ times) per (?:combat|turn|game))\.(?= |$)/;

export function ancientPowerParts(state: RunState, base: string, combat: AncientPowerLive = {}): AncientPowerParts | undefined {
  const p = activeAncientPairing(state);
  if (!p) return undefined;
  const rewrites = !p.powerText.startsWith('{base}');
  const own = rewrites ? p.powerText : p.powerText.slice('{base}'.length);
  const marked = own.replace(LIVE_BRACKET, (m, inner: string) => (KEEPS_ITS_SENTENCE.test(inner) ? m : `${LIVE_OPEN}${inner}${LIVE_CLOSE}`));
  const resolved = ancientPowerText(state, base, combat, marked) ?? '';
  const live: string[] = [];
  const cut = new RegExp(` ?${LIVE_OPEN}([^${LIVE_CLOSE}]*)${LIVE_CLOSE}`, 'g');
  let sentence = resolved.replace(cut, (_m, inner: string, at: number) => {
    let item = inner.replace(/\*\*/g, '').replace(/\.$/, '').trim();
    // A bare "0/400" says what it counts: the nearest Pummel / Avenge named before it.
    if (/^\d+\/\d+$/.test(item)) {
      const before = resolved.slice(0, at).match(/\*\*(Pummel|Avenge)\b/g);
      const word = before?.[before.length - 1]?.slice(2);
      if (word) item = `${word} ${item}`;
    }
    if (item) live.push(item.charAt(0).toUpperCase() + item.slice(1));
    return '';
  }).replace(/ {2,}/g, ' ').trim();
  let limit: string | null = null;
  const lim = LIMIT_SENTENCE.exec(sentence);
  if (lim && !rewrites) {
    limit = lim[2]!.replace(/\*\*/g, '');
    sentence = (sentence.slice(0, lim.index) + lim[1] + sentence.slice(lim.index + lim[0].length)).replace(/ {2,}/g, ' ').trim();
  }
  return rewrites
    ? { power: sentence, ancient: p.offerText, limit, live, rewrites }
    : { power: base, ancient: sentence || p.offerText, limit, live, rewrites }; // a bare `{base}` pairing (the base text already folds it in) says its offer words
}

/**
 * HUNCH's live readouts (R-REALTIME-01): during a fight being replayed they fold the replay's display-only previews
 * (`fxFriendlyDeathPreview`, `fxSpellsCastPreview`, the same folds Cindara and Yirin print from), so the numbers tick
 * with each death / cast and land exactly where settle banks them.
 *  - DEATH: `avengeNow` = friendly deaths this fight toward the next Avenge (0 outside a fight); `deathA` / `deathH` =
 *    the improvement banked so far plus what this fight's Avenges have already granted (Rune of Fury's extra fire
 *    and Rune of Mastery's improve reps, the simulator's own rule).
 *  - GENESIS: `genesisLeft` = spells still to cast before the next recharge.
 */
function hunchLive(state: RunState): { avengeNow: number; deathA: number; deathH: number; genesisLeft: number } {
  const a = live(state);
  const death = effectOf(state, 'avengeImproveSpells');
  const deaths = state.fxFriendlyDeathPreview ?? 0;
  const carried = a?.hunchDeaths ?? 0; // the running count's Shop half (and earlier fights)
  let avengeNow = 0, deathA = a?.spellImproved?.attack ?? 0, deathH = a?.spellImproved?.health ?? 0;
  if (death) {
    const every = Math.max(1, death.every);
    avengeNow = (carried + deaths) % every;
    const fury = state.questFlags?.runeFury ? Math.max(1, state.flagCopies?.runeFury ?? 1) : 0;
    const steps = Math.floor((carried + deaths) / every) * (1 + fury) * improveReps(state);
    deathA += steps * death.attack;
    deathH += steps * death.health;
  }
  const gen = effectOf(state, 'spellsRechargeSpellbook');
  const genesisLeft = gen ? gen.every - (((a?.genesisSpells ?? 0) + (state.fxSpellsCastPreview ?? 0)) % Math.max(1, gen.every)) : 0;
  return { avengeNow, deathA, deathH, genesisLeft };
}

/**
 * HUNCH × DEATH: friendly deaths still needed for the next Avenge (4) in the fight on screen (the replay's
 * `fxFriendlyDeathPreview`, live; the full 4 outside a fight, since the Avenge count is per combat). Null when Death is
 * not the picked pairing. The hero power prints it in its centre (owner 2026-09-30).
 */
export function ancientSpellbookAvengeLeft(state: RunState, deaths = state.fxFriendlyDeathPreview ?? 0): number | null {
  const e = live(state) ? effectOf(state, 'avengeImproveSpells') : undefined;
  if (!e) return null;
  const every = Math.max(1, e.every);
  return every - (((live(state)?.hunchDeaths ?? 0) + Math.max(0, deaths)) % every);
}

/** HUNCH × DEATH, Shop half (owner 2026-11-16, R-ANCFIX-10; supersedes the combat-only R-ANCHUNCH-01): a friendly minion
 *  died in the Shop (`fireOnFriendDeath`, every Shop death path once; a sale never). The running count ticks; every
 *  `every`th death improves your spells by +a/+h right then (Rune of Mastery's improve reps, as in combat). */
export function ancientHunchShopDeath(state: RunState): void {
  const a = live(state);
  const e = a ? effectOf(state, 'avengeImproveSpells') : undefined;
  if (!a || !e) return;
  a.hunchDeaths = ((a.hunchDeaths ?? 0) + 1) % Math.max(1, e.every);
  if (a.hunchDeaths !== 0) return;
  procAncient(state); // HUNCH × DEATH fires (R-FX-ANCIENT-PROC-01)
  const r = improveReps(state);
  const at = e.attack * r, hp = e.health * r;
  state.spellBonus = { attack: (state.spellBonus?.attack ?? 0) + at, health: (state.spellBonus?.health ?? 0) + hp };
  spellPowerBy(state, HERO_FX_ANCHOR);
  a.spellImproved = { attack: (a.spellImproved?.attack ?? 0) + at, health: (a.spellImproved?.health ?? 0) + hp };
}

/**
 * THE ONE AVENGE COUNTDOWN the hero power prints in its centre, on the shared disc (`.hpb-avenge`), for whichever hero
 * Ancient runs a hero-level Avenge: Frantic Frank × War (Avenge (3), a Clearance stack) or Hunch × Death (Avenge (4),
 * +1/+1 spells). `deaths` = friendly deaths so far in the fight on screen (0 outside one: the count is per combat).
 * Null = no hero Avenge is live.
 */
export function ancientAvengeCountdown(state: RunState, deaths = 0): number | null {
  return ancientClearanceAvengeLeft(state, deaths) ?? ancientSpellbookAvengeLeft(state, deaths) ?? ancientXeroxAvengeLeft(state, deaths)
    ?? ancientTradesAvengeLeft(state, deaths) ?? ancientGorrAvengeLeft(state, deaths) ?? ancientNadjaAvengeLeft(state, deaths) ?? ancientBrackusAvengeLeft(state, deaths)
    ?? ancientHeroAvengeLeft(state, deaths);
}

/**
 * THE HERO PUMMEL readout (owner 2026-12-03, R-TEXT-HERO-PUMMEL-01: "pummel needs an x/y text added for it on hero
 * powers"): the damage your minions have dealt toward the next payout (`now`) of the Pummel (N) (`every`). The same
 * lifetime tally every hero-Pummel pairing pays from (`pummelDealt`), plus `friendlyDamage` = damage dealt so far in the
 * fight on screen, so it climbs hit by hit. `now` is the progress toward the NEXT payout (the badge rule, `total mod N`).
 * Null = no hero Pummel is live.
 */
export function ancientPummelTally(state: RunState, friendlyDamage = 0): { now: number; every: number } | null {
  const a = live(state);
  if (!a) return null;
  const e = effectOf(state, 'pummelGrantsCards') ?? effectOf(state, 'pummelCopyWarband') ?? effectOf(state, 'pummelSwapCharge')
    ?? effectOf(state, 'pummelEnemyCopy') ?? effectOf(state, 'pummelPowerUse') ?? effectOf(state, 'pummelClearanceStack');
  if (!e) return null;
  const every = Math.max(1, e.every);
  return { now: ((a.pummelDealt ?? 0) + Math.max(0, friendlyDamage)) % every, every };
}

/** One live counter the picked ANCIENT adds to the hero power (R-HUD-POWER-COUNTERS-01). */
export type AncientCounter =
  | { id: 'avenge'; kind: 'tally'; have: number; need: number }
  | { id: 'pummel'; kind: 'xy'; now: number; of: number }
  | { id: 'heroQuest'; kind: 'xy'; now: number; of: number }
  | { id: 'pummelLeft' | 'capLeft'; kind: 'uses'; left: number; max: number; per: 'combat' | 'turn' };

/**
 * The PER-FIGHT budgets an Ancient prints as `{capLeft}` / `{pummelLeft}` (R-ANCFIX-09), as numbers: ONE reading for the
 * power text and the medallion's counters, so the two can never disagree. `cap` 0 / `pummelMax` 0 = no such budget.
 */
export function ancientCapCounts(state: RunState, combat: AncientPowerLive = {}): { capLeft: number; cap: number; pummelLeft: number; pummelMax: number } {
  const cap = effectOf(state, 'summonsSummonExtra')?.limit ?? effectOf(state, 'firstSummonsAttack')?.count ?? (effectOf(state, 'undyingRegainsRise') ? 1 : 0);
  const capLeft = Math.max(0, cap - Math.max(0, combat.capSpent ?? 0));
  const pc = effectOf(state, 'pummelGrantsCards') ?? effectOf(state, 'pummelCopyWarband') ?? effectOf(state, 'pummelSwapCharge') ?? effectOf(state, 'pummelPowerUse') ?? effectOf(state, 'pummelEnemyCopy');
  const pummelMax = !pc ? 0 : 'perCombat' in pc ? Math.max(1, pc.perCombat ?? 1) : 1;
  const every = Math.max(1, pc?.every ?? 1);
  const dealt0 = live(state)?.pummelDealt ?? 0;
  const crossed = Math.floor((dealt0 + Math.max(0, combat.friendlyDamage ?? 0)) / every) - Math.floor(dealt0 / every);
  return { capLeft, cap, pummelLeft: Math.max(0, pummelMax - crossed), pummelMax };
}

/**
 * EVERY LIVE COUNTER THE PICKED ANCIENT ADDS to the hero power, in order (R-HUD-POWER-COUNTERS-01, owner 2026-12-03:
 * "rossler's hero power will get separate counter/tally based on the hero power and ancient right?"). The medallion's
 * header stack draws these AFTER the power's own counters, in the Ancient's colour, so the two sources never share a
 * slot or a value. Each reads its own engine state: the hero Avenge (`ancientAvengeTally`), the hero Pummel's progress
 * (`ancientPummelTally`) and its per-fight payouts left, and a summon / Rise budget (`ancientCapCounts`). `combat` is the
 * fight on screen's live folds (`friendlyDeaths`, `friendlyDamage`, `capSpent`), empty in the Shop.
 */
export function ancientCounters(state: RunState, combat: AncientPowerLive = {}): AncientCounter[] {
  if (!live(state)) return [];
  const out: AncientCounter[] = [];
  const av = ancientAvengeTally(state, combat.friendlyDeaths ?? 0);
  if (av) out.push({ id: 'avenge', kind: 'tally', have: av.have, need: av.need });
  const pm = ancientPummelTally(state, combat.friendlyDamage ?? 0);
  if (pm) out.push({ id: 'pummel', kind: 'xy', now: pm.now, of: pm.every });
  const hq = ancientHeroQuest(state, combat);
  if (hq && !hq.done) out.push({ id: 'heroQuest', kind: 'xy', now: hq.have, of: hq.need });
  const caps = ancientCapCounts(state, combat);
  // A per-combat Pummel cap of ONE reads off the x/y already (it pays once); only a bigger budget earns its own counter.
  if (caps.pummelMax > 1) out.push({ id: 'pummelLeft', kind: 'uses', left: caps.pummelLeft, max: caps.pummelMax, per: 'combat' });
  if (caps.cap > 0) out.push({ id: 'capLeft', kind: 'uses', left: caps.capLeft, max: caps.cap, per: 'combat' });
  return out;
}

/**
 * THE HERO AVENGE as a TALLY (owner 2026-12-03, R-TEXT-AVENGE-TALLY-01): deaths counted toward the next fire (`have`) of
 * the Avenge (N) (`need`), read off `ancientAvengeCountdown` itself so the two can never disagree. Every hero Avenge
 * counts down N, N-1, ... 1 and jumps back to N as it fires, so N is the value the countdown jumps to after its 1.
 * Null = no hero Avenge is live.
 */
export function ancientAvengeTally(state: RunState, deaths = 0): { have: number; need: number } | null {
  const left = ancientAvengeCountdown(state, deaths);
  if (left == null) return null;
  let prev = left;
  for (let k = 1; k <= 64; k++) {
    const next = ancientAvengeCountdown(state, deaths + k);
    if (next == null) break;
    if (next > prev) return { have: Math.max(0, next - left), need: next };
    prev = next;
  }
  return { have: 0, need: left };
}

// ── Hooks ────────────────────────────────────────────────────────────────────────────────────────────────────
/**
 * The `gild` hero power resolving on `card`. Returns true when the Ancient REPLACED the gild (Genesis), so the
 * caller skips its own gild; false = gild as normal (and `ancientAfterPowerGild` runs after).
 */
export function ancientReplacesPowerGild(state: RunState, card: BoardCard): boolean {
  const e = effectOf(state, 'powerGivesCopiesInstead');
  if (!e) return false;
  const def = CARD_INDEX[card.cardId];
  if (!def) return true;
  // Plain copies (printed card, never gilded) — the same grant the Rune of Last Rites uses: hand first, the
  // board when the hand is full. The reducer's `checkTriples` after the power completes a triple with the original.
  for (let i = 0; i < e.count; i++) grantMinionToHandOrBoard(state, def, false);
  return true;
}

/** The `gild` hero power may take an already-Gilded target (Bonds). */
export function ancientPowerTargetsGilded(state: RunState): boolean {
  return !!effectOf(state, 'powerTargetsGilded');
}

/** After the `gild` hero power resolved on `card` (Death: it also gains Rebirth + Taunt, permanently; Bonds: it gains
 *  +a/+h for every minion Gilded this run, the gild just made included). */
export function ancientAfterPowerGild(state: RunState, card: BoardCard): void {
  const e = effectOf(state, 'powerTargetGainsKeywords');
  if (e) for (const k of e.keywords) if (!card.keywords.includes(k)) card.keywords.push(k);
  const per = effectOf(state, 'powerBuffPerGild');
  const gilds = live(state)?.gilds ?? 0;
  if (per && gilds > 0) {
    captureBuffFx(state, undefined, 'spell', () => addBuff(card, ANCIENTS.bonds.name, per.attack * gilds, per.health * gilds));
  }
}

/** A minion was sold (Indy's Fortune: a gilded one gets a plain copy to hand; Frank's Bonds: a Clearance minion's
 *  stats go to a random friendly minion). */
export function ancientOnSale(state: RunState, sold: BoardCard): void {
  ancientClearanceSale(state, sold);
  xeroxBreakIfEnd(state, sold.uid); // XEROX × BONDS: selling either end breaks the bond
  countHeroQuest(state, 'sellMinions', 1); // TOBIN × FORTUNE
  const e = effectOf(state, 'sellGildedGetsPlainCopy');
  if (!e || !sold.golden) return;
  const def = CARD_INDEX[sold.cardId];
  if (!def || def.spell) return;
  procAncient(state); // INDY × FORTUNE fires (R-FX-ANCIENT-PROC-01)
  for (let i = 0; i < e.count; i++) grantMinionToHandOrBoard(state, def, false);
}

/** A friendly minion died in the Shop (War: every OTHER gilded board minion gains, permanently). */
export function ancientOnShopDeath(state: RunState, died: BoardCard): void {
  gorunShopDeath(state, died); // GORUN × DEATH: the dead minion's Attack goes to a random friendly minion
  const e = effectOf(state, 'friendlyDeathBuffsGilded');
  if (!e) return;
  const gilded = state.board.filter((c) => c.golden && c.uid !== died.uid);
  if (gilded.length === 0) return;
  procAncient(state); // INDY × WAR fires (R-FX-ANCIENT-PROC-01)
  captureBuffFx(state, undefined, 'spell', () => {
    for (const c of gilded) addBuff(c, ANCIENTS.war.name, e.attack, e.health);
  });
}

/** R-FX-ANCIENT-ORIGIN-01: the combat half of `ANCIENT_GRANT_ORIGIN`. A non-`hero` origin rides the grant's mod so the
 *  simulator stamps the body the tendril starts from (`buff.from`); `hero` adds nothing (the event keeps its shape). */
function grantOriginMod(state: RunState): { origin?: 'trigger' | 'self' } {
  const o = ancientGrantOriginOf(state);
  return o === 'hero' ? {} : { origin: o };
}

/** The combat modifiers the picked Ancient threads into this run's fight. They ride the run's side state, so a
 *  snapshot of this board captures them (`snapshot.ts` `questMods`) and a served seat fights with its Ancient. */
/**
 * ANCIENT TRIGGER PROC (owner 2026-11-17, R-FX-ANCIENT-PROC-01, verbatim: "can you do a quick pass at ancients that fire
 * from events, like warden's fortune for example. this should play the same animation that runes do when they trigger in
 * combat or in recruit so that the player knows it triggered.").
 *
 * Mark the picked Ancient as having fired in the SHOP, `times` times: call it at the point an event-fired pairing's effect
 * resolves (a sale, a buy, a spell cast, a Shout, a shop death's Avenge paying, every Nth Refresh, a Triple Reward, ...),
 * once per fire, never for a mere counter tick. The hero-power button bursts once per fire (`ancientProcFx.ts`), exactly
 * like `procRuneId` drives a rune badge. Not for the paths that already present the Ancient as its own beat: a Start of
 * Turn source (`recordSotBeat` with a hero source) and a virtual End-of-Turn entry (`recurringBeatSpec`'s hero source)
 * play the same burst off that beat, and settle (`ancientAfterCombat`) is the combat proc's payout, not a new fire.
 * COMBAT fires pulse `ANCIENT_PROC_FLAG` in `simulate` instead. A no-op outside an Ancients run or before the pick.
 */
/**
 * A hero power's OWN Start-of-Turn beat that the picked Ancient adds to (R-FX-ANCIENT-PROC-01): Cassen's Commission
 * payout (Fortune / War / Genesis / Bonds pay extras inside it) and Kindness's Great Presence (Death / War send a Gift on
 * it). The beat is named for the Ancient while one of `primitives` is live, so the Shop plays the Ancient's proc when the
 * beat pulses (a hero source named for an Ancient, `Recruit.tsx`). Otherwise `src` unchanged. The label is presentation
 * only: the beat's source, timing and gains are the same either way.
 */
export function ancientSotSource<T extends { label: string }>(state: RunState, src: T, primitives: readonly AncientEffect['do'][]): T {
  const picked = live(state)?.picked;
  if (!picked || !primitives.some((d) => effectOf(state, d))) return src;
  return { ...src, label: ANCIENTS[picked].name };
}

/**
 * AN AVENGE (N) IS PER PHASE, NEVER CARRIED (owner 2026-11-18, R-AVENGE-PER-COMBAT-01): "avenge (x): do not carry over
 * combat to combat. if it were 'when x minions die' that carries over, but avenge means it needs to happen in combat."
 * Every hero-level Ancient Avenge keeps its Shop-phase count in one of these fields (Shop deaths still count, the
 * 2026-11-16 ruling R-ANCFIX-10, and fire at N within that Shop). `ancientAvengeReset` zeroes them all at the two phase
 * boundaries: as the fight starts (`preparePlayerCombatSide`) and as it settles (`ancientAfterCombat`). Inside the fight
 * `simulate` counts from 0 on its own (`avengeDue`), and the live text adds the replay's deaths to the (zero) count.
 * `bramDeaths` is NOT here: Braum × Death reads "When 16 friendly minions die", the carry-over kind.
 */
const AVENGE_COUNT_FIELDS = [
  'hunchDeaths', 'xeroxDeaths', 'tradesDeaths', 'gorrDeaths', 'nadjaDeaths', 'brackusDeaths', 'rayseDeaths', 'cassenDeaths',
  'gildDeaths', 'keshiDeaths', 'batchBDeaths', 'rascalDeaths', 'gamblerDeaths', 'flintDeaths', 'cindyDeaths', 'batchDDeaths',
] as const satisfies readonly (keyof AncientsState)[];

/** Discard every hero Avenge's partial progress (see `AVENGE_COUNT_FIELDS`). A no-op without Ancients. A count whose
 *  pairing is the CARRY-OVER kind (`carry`: "When N friendly minions die", Gildmaster / Cindy × Death since the owner's
 *  2026-11-19 ruling R-ANCIENT-CARRYOVER-01) is kept, like Braum's `bramDeaths`. */
export function ancientAvengeReset(state: RunState): void {
  const a = state.ancientsEnabled ? state.ancients : undefined;
  if (!a) return;
  const kept = new Set<string>();
  if (effectOf(state, 'avengeGrantCard')?.carry) kept.add('gildDeaths');
  if (effectOf(state, 'avengeTeammateGetsCard')?.carry) kept.add('cindyDeaths');
  for (const f of AVENGE_COUNT_FIELDS) if (a[f] && !kept.has(f)) a[f] = 0;
}

/**
 * GAMBLER: the turns the Dice lock still runs, LIVE through the fight on screen (`deaths` = its friendly deaths so far):
 * with the Ancient of Death each Avenge (4) the fight has fired so far (Rune of Fury's repeats included) takes its turn
 * off right then, the number settle then banks (`batchAAfterCombat`). The hero-power pill, the "locked Nt" line and the
 * power text's `{gaLock}` all read this one number (R-AVENGE-PER-COMBAT-01). Without the pairing: the plain lock.
 */
export function ancientDiceLockTurns(state: RunState, deaths = 0): number {
  const base = Math.max(0, (state.heroDiceLockUntil ?? 0) - state.wave);
  const g = live(state) ? effectOf(state, 'avengeReduceDiceLock') : undefined;
  if (!g || deaths <= 0) return base;
  const fires = Math.floor(((live(state)?.gamblerDeaths ?? 0) + deaths) / Math.max(1, g.every)) * (1 + furyExtra(state));
  return Math.max(0, base - fires * g.turns);
}

export function procAncient(state: RunState, times = 1): void {
  const a = state.ancientsEnabled ? state.ancients : undefined;
  if (!a?.picked || times <= 0) return;
  a.procs = (a.procs ?? 0) + times;
}

/** THE STORYTELLER × DEATH: "your first Echo each turn triggers 2 additional times." 0 once this turn's first Echo has fired in the Shop. */
export const ancientFirstEchoExtra = (state: RunState): number => (state.storyEchoWave === state.wave ? 0 : heroQuestReward(state, 'firstEchoExtra')?.extra ?? 0);

export function ancientCombatMods(state: RunState): Partial<QuestCombatMods> {
  const out: Partial<QuestCombatMods> = {};
  const fe = ancientFirstEchoExtra(state); // TOBIN × DEATH, paid, and no Echo in the Shop this turn
  if (fe > 0) out.ancientFirstEcho = { extra: fe };
  if (heroQuestReward(state, 'allTypes')) out.ancientAllTypes = true; // TOBIN × BONDS, paid: bodies summoned mid-fight too
  const war = effectOf(state, 'friendlyDeathBuffsGilded');
  if (war) out.ancientWar = { attack: war.attack, health: war.health, label: ANCIENTS.war.name };
  if (effectOf(state, 'socGildRightmost')) out.ancientTimeGild = { label: ANCIENTS.time.name };
  const bonds = effectOf(state, 'wardedGainBuffsWarded');
  // Labelled with the POWER's name so the combat replay draws its tendril from Warden's hero-power button
  // (`heroPowerBuffLabelFor('Aegis')`), the same route as Warden × Time.
  if (bonds) out.ancientBonds = { attack: bonds.attack, label: WARDEN_TIME_COMBAT_LABEL, ...grantOriginMod(state) };
  if (effectOf(state, 'wardBreakGold') || effectOf(state, 'wardBreaksGetCopy')) out.ancientTrackWardBreaks = true;
  if (effectOf(state, 'wardBreakGold')) out.ancientProcOn = { ...out.ancientProcOn, wardBreak: true }; // the proc at the break (R-FX-ANCIENT-PROC-01)
  { const wg = effectOf(state, 'wardBreakGold'); if (wg && wg.gold > 0) out.ancientWardBreakGold = wg.gold; } // logged per break (R-COMBAT-GOLD-EVENT-01)
  const copy = effectOf(state, 'wardBreaksGetCopy');
  if (copy) out.ancientWardCopy = { every: copy.every, window: [...(live(state)?.wardWindow ?? [])] };
  const wt = effectOf(state, 'spellsGiveWardAttack'); // WARDEN × TIME: every combat cast
  if (wt) out.ancientSpellWardAttack = { attack: wt.attack, label: WARDEN_TIME_COMBAT_LABEL };
  if (effectOf(state, 'socTriggerEdgeShouts')) out.ancientEdgeShouts = { label: ANCIENTS.time.name };
  const adj = effectOf(state, 'shoutBuffsAdjacent');
  if (adj) out.ancientShoutAdjacent = { attack: adj.attack, health: adj.health, label: ANCIENTS.bonds.name };
  // LORD OF THE RISEN: the Undying body is the board card Undying marked (`tempReborn`) this turn.
  const regain = effectOf(state, 'undyingRegainsRise');
  const riseWar = effectOf(state, 'undyingReturnsDoubleAndAttacks');
  if (regain || riseWar) {
    const uids = state.board.filter((c) => c.tempReborn && c.keywords.includes('R')).map((c) => c.uid);
    if (uids.length > 0) {
      out.ancientUndying = { uids, label: (riseWar ? ANCIENTS.war : ANCIENTS.death).name, ...(regain ? { regainRise: true } : {}), ...(riseWar ? { war: true } : {}) };
    }
  }
  if (effectOf(state, 'riseGold')) { out.ancientCountRises = true; out.ancientProcOn = { ...out.ancientProcOn, rise: true }; } // the proc at each Rise (R-FX-ANCIENT-PROC-01)
  { const rg = effectOf(state, 'riseGold'); if (rg && rg.gold > 0) out.ancientRiseGold = rg.gold; } // logged per Rise (R-COMBAT-GOLD-EVENT-01)
  const extra = effectOf(state, 'summonsSummonExtra');
  if (extra) {
    out.ancientSummonExtra = extra.extra;
    if (extra.limit !== undefined) out.ancientSummonExtraLimit = extra.limit; // RAYSE × GENESIS: the first N summons only
    if (extra.needsRoom) out.ancientSummonExtraNeedsRoom = true; // RAYSE × GENESIS: only when there is room (owner 2026-11-16)
  }
  if (effectOf(state, 'sotBuffPerCombatSummon')) out.ancientCountSummons = true;
  if (effectOf(state, 'riseTriggersAdjacentEcho')) out.ancientRiseEcho = { label: ANCIENTS.bonds.name };
  const pummel = effectOf(state, 'pummelGrantsCards');
  if (pummel) {
    out.ancientPummel = { every: pummel.every, count: pummel.count, cardId: pummel.cardId, dealt: live(state)?.pummelDealt ?? 0, label: ANCIENTS.war.name };
  }
  const avenge = effectOf(state, 'avengeImproveSpells');
  if (avenge) out.ancientAvengeSpells = { every: avenge.every, attack: avenge.attack, health: avenge.health, label: ANCIENTS.death.name, tick: live(state)?.hunchDeaths ?? 0 };
  const hGen = effectOf(state, 'spellsRechargeSpellbook'); // HUNCH × GENESIS: the proc at the crossing cast (recharge paid at settle, R-FX-ANCIENT-PROC-01)
  if (hGen) out.ancientProcOn = { ...out.ancientProcOn, spellEvery: { every: Math.max(1, hGen.every), tick: (live(state)?.genesisSpells ?? 0) % Math.max(1, hGen.every) } };
  const castExtra = effectOf(state, 'shopSpellsCastExtraInCombat');
  if (castExtra) out.ancientSpellCastExtra = castExtra.extra;
  const edges = effectOf(state, 'spellCastBuffsEdges');
  // Labelled with the POWER's name: a label-sourced combat grant named in `HERO_POWER_BUFF_LABELS` (ui bindings) plays
  // the generic tendril from the hero-power button, the way Emissary's United Front does.
  if (edges) out.ancientSpellEdges = { attack: edges.attack, health: edges.health, label: HUNCH_BONDS_COMBAT_LABEL };
  const stack = effectOf(state, 'avengeClearanceStack');
  if (stack) out.ancientClearanceStacks = { every: stack.every, flag: ANCIENT_CLEARANCE_STACK_FLAG, label: ANCIENTS.war.name };
  // XEROX: Death's running Avenge carried in; War's Start-of-Combat copy; the Bonds pair (matched on `sourceUid`).
  const xd = effectOf(state, 'avengeCopyTopAttack');
  if (xd) out.ancientXeroxAvenge = { every: xd.every, tick: live(state)?.xeroxDeaths ?? 0, label: ANCIENTS.death.name };
  if (effectOf(state, 'socCopyTopHealth')) out.ancientXeroxSoc = { label: ANCIENTS.war.name };
  const bond = ancientXeroxBondOf(state);
  if (bond) out.ancientXeroxBond = { a: bond.a, b: bond.b, label: ANCIENTS.bonds.name };
  // TRADESMAN: Death's running Avenge carried in (each fire a free Refresh, through the free-roll carry-back); War's
  // Rally graft for bodies SUMMONED mid-fight (the board's bodies already carry it from the Shop sweep).
  const td = effectOf(state, 'avengeFreeRefresh');
  if (td) out.ancientRefreshAvenge = { every: td.every, tick: live(state)?.tradesDeaths ?? 0, flag: ANCIENT_REFRESH_AVENGE_FLAG, label: ANCIENTS.death.name };
  const rally = ancientRallyGoldGraft(state);
  if (rally) out.ancientRallyGold = rally;
  // SOREN: Reclaim's Start-of-Combat destroy + return, reshaped (Death / War / Time / Bonds). One field, one label.
  const rEcho = effectOf(state, 'reclaimEchoExtra');
  const rTime = effectOf(state, 'reclaimSummonsTwice');
  const rWar = effectOf(state, 'reclaimGainImproves');
  const rBonds = effectOf(state, 'reclaimBondsAdjacent');
  if (rEcho || rTime || rWar || rBonds) {
    const id: AncientId = rEcho ? 'death' : rTime ? 'time' : rWar ? 'war' : 'bonds';
    out.ancientReclaim = {
      label: ANCIENTS[id].name,
      ...(rEcho ? { echoExtra: rEcho.extra } : {}),
      ...(rTime ? { copies: rTime.copies } : {}),
      ...(rWar ? { gain: ancientReclaimGain(state) } : {}),
      ...(rBonds ? { bonds: true } : {}),
    };
  }
  // RE-PETE × DEATH: the fight's last friendly death comes home as a plain copy (paid as the fight ends).
  if (effectOf(state, 'combatLastDeathCopy')) out.ancientLastDeathCopy = { label: ANCIENTS.death.name };
  // GORR: Death's running Avenge (carried in) with last turn's buys; War's repeating hero Pummel on the lifetime tally.
  const gd = effectOf(state, 'avengeCopyLastTurnBuy');
  if (gd) out.ancientGorrAvenge = { every: gd.every, tick: live(state)?.gorrDeaths ?? 0, ids: [...gorrBuysOn(state, state.wave - 1)], label: ANCIENTS.death.name };
  const gw = effectOf(state, 'pummelCopyWarband');
  if (gw) out.ancientPummelCopy = { every: gw.every, dealt: live(state)?.pummelDealt ?? 0, label: ANCIENTS.war.name, ...(gw.perCombat !== undefined ? { max: gw.perCombat } : {}) };
  Object.assign(out, bramCombatMods(state));
  // DARAH × WAR: a once-per-combat hero Pummel on the same lifetime tally; each payout is a Swap charge (a flagged
  // `questTrigger`, banked at settle).
  const dw = effectOf(state, 'pummelSwapCharge');
  if (dw) out.ancientPummelCharge = { every: dw.every, dealt: live(state)?.pummelDealt ?? 0, flag: ANCIENT_SWAP_CHARGE_FLAG, label: ANCIENTS.war.name, ...(dw.perCombat && dw.perCombat > 1 ? { perCombat: dw.perCombat } : {}) };
  // NADJA: Death's running Avenge (carried in; each fire +max Gold, paid at settle); War's Start-of-Combat Rally, its
  // Attack fixed for the fight (the Shop turn that just ended is over: nothing more is spent mid-combat).
  const nd = effectOf(state, 'avengeMaxGold');
  if (nd) out.ancientMaxGoldAvenge = { every: nd.every, tick: live(state)?.nadjaDeaths ?? 0, gold: nd.gold, flag: ANCIENT_MAX_GOLD_AVENGE_FLAG, label: ANCIENTS.death.name };
  const rallyAtk = ancientNadjaRallyAttack(state);
  if (rallyAtk > 0) out.ancientSocRally = { attack: rallyAtk, label: ANCIENTS.war.name };
  // BRACKUS: Death's running Avenge (carried in; each fire buffs the living Tier 7 bodies and pulses the settle flag);
  // War's Start-of-Combat copy of the left-most Tier 7.
  const bd = effectOf(state, 'avengeBuffTier7');
  if (bd) out.ancientBrackusAvenge = { every: bd.every, tick: live(state)?.brackusDeaths ?? 0, attack: bd.attack, health: bd.health, flag: ANCIENT_SUMMIT_AVENGE_FLAG, label: ANCIENTS.death.name, ...(bd.tiers ? { tiers: [...bd.tiers] } : {}) };
  // BRACKUS × WAR (ancient pass 1): the copy also comes to hand.
  const bw = effectOf(state, 'socCopyTier7');
  if (bw) out.ancientSummitCopy = { label: ANCIENTS.war.name, ...(bw.toHand ? { toHand: true } : {}) };
  Object.assign(out, batch5CombatMods(state));
  Object.assign(out, batch6CombatMods(state));
  Object.assign(out, batchBCombatMods(state));
  Object.assign(out, batchACombatMods(state)); // RASCAL / GAMBLER / FLINT
  Object.assign(out, batchDCombatMods(state)); // RUNESMITH / GUARDIAN / HARLAN
  Object.assign(out, batchCCombatMods(state));
  Object.assign(out, pass2CombatMods(state)); // ANCIENT PASS 2: Frank × War, Midas × War
  Object.assign(out, duosCombatMods(state)); // PRIESTESS × WAR, MAGICIAN × WAR
  Object.assign(out, cindyCombatMods(state)); // CINDY × DEATH / WAR
  Object.assign(out, rosslerCombatMods(state)); // ROSSLER × DEATH / WAR / BONDS
  Object.assign(out, cindaraCombatMods(state)); // CINDARA × all six (the Hoard body)
  return out;
}

// ── Warden (Aegis) hooks ─────────────────────────────────────────────────────────────────────────────────────
/** DEATH: the Aegis destroys its target and gives the Attack + Ward to a random other friendly minion. */
export function ancientAegisDestroys(state: RunState): boolean {
  return !!effectOf(state, 'aegisDestroyGivesAttackAndWard');
}

/** DEATH: the recipient, picked BEFORE the destroy (so a Rebirth / Rise return or an Echo summon is never it): a
 *  random other friendly board minion WITHOUT Ward, or a random Warded one when every other minion has Ward. */
export function ancientAegisRecipient(state: RunState, victim: BoardCard): BoardCard | undefined {
  const others = state.board.filter((c) => c !== victim);
  if (others.length === 0) return undefined;
  const bare = others.filter((c) => !c.keywords.includes('DS'));
  const pool = bare.length > 0 ? bare : others;
  const rng = makeRng(state.rngCursor);
  const pick = pool[rng.int(pool.length)]!;
  state.rngCursor = rng.state();
  return pick;
}

/** DEATH: destroy `victim` (a real shop death: its Echo, the death watchers, a Rebirth / Rise return) and give
 *  `recipient` the Attack it had (permanent) and Ward. A Resilient Ward on the victim travels as a Resilient Ward. */
export function ancientAegisDestroyAndGive(state: RunState, victim: BoardCard, recipient: BoardCard): void {
  const attack = victim.attack;
  const resilient = victim.keywords.includes('RW');
  destroyMinionInShop(makeContext(state), victim);
  if (!state.board.includes(recipient)) return;
  captureBuffFx(state, undefined, 'spell', () => {
    if (attack > 0) addBuff(recipient, ANCIENTS.death.name, attack, 0);
    if (!recipient.keywords.includes('DS')) recipient.keywords.push('DS');
    if (resilient && !recipient.keywords.includes('RW')) recipient.keywords.push('RW');
  });
}

/** WAR: an Aegis on a minion that ALREADY has Ward upgrades it to Resilient Ward (every Aegis; owner 2026-09-26).
 *  `hadWard` = the target's Ward BEFORE this Aegis. */
export function ancientAegisResilient(state: RunState, hadWard: boolean): boolean {
  return hadWard && !!live(state) && !!effectOf(state, 'aegisUpgradesWardToResilient');
}

/** The combat buff label for Warden × Time (the POWER's name: the key the UI's hero-power tendril route matches). */
export const WARDEN_TIME_COMBAT_LABEL = 'Aegis';

/** WARDEN × TIME, Shop half: a spell was just cast. Every board minion with Ward gains +attack Attack, permanently, from
 *  the hero-power button (the Hunch shape). */
function wardenOnSpellCast(state: RunState): void {
  const e = effectOf(state, 'spellsGiveWardAttack');
  const warded = e ? state.board.filter((c) => c.keywords.includes('DS')) : [];
  if (!e || warded.length === 0) return;
  procAncient(state); // WARDEN × TIME fires (R-FX-ANCIENT-PROC-01)
  const from = state.recruitBuffFx.length;
  captureBuffFx(state, undefined, 'spell', () => { for (const c of warded) addBuff(c, ANCIENTS.time.name, e.attack, 0); });
  markHeroPowerGrants(state, from);
}

/**
 * BONDS, Shop half: every BOARD minion with Ward whose stats rose since `before` gives a random OTHER board minion
 * with Ward +attack Attack. Gainers are resolved before any grant, and the grants are never re-diffed, so a Bonds
 * grant cannot trigger Bonds (the owner's "this doesnt re-trigger itself"). With `mark` (the End-of-Turn pass) every
 * uid it handled (gainers and recipients) is recorded, so the reducer's per-action diff skips them.
 */
export function ancientBondsReact(state: RunState, before: Map<string, { attack: number; health: number; golden?: boolean }>, mark = false): void {
  midasBondsReact(state, before, mark); // MIDAS × BONDS: the same boundary, for Gilded minions
  const a = live(state);
  const e = effectOf(state, 'wardedGainBuffsWarded');
  if (!a || !e) return;
  const handled = new Set(a.bondsHandled ?? []);
  if (!mark) a.bondsHandled = undefined; // the per-action diff is the last reader
  const warded = (c: BoardCard): boolean => c.keywords.includes('DS');
  const gainers = state.board.filter((c) => {
    if (!warded(c) || handled.has(c.uid)) return false;
    const p = before.get(c.uid);
    return !!p && (c.attack > p.attack || c.health > p.health);
  });
  if (gainers.length === 0) return;
  const touched: string[] = [];
  for (const g of gainers) {
    const others = state.board.filter((c) => c !== g && warded(c));
    if (others.length === 0) continue;
    const rng = makeRng(state.rngCursor);
    const pick = others[rng.int(others.length)]!;
    state.rngCursor = rng.state();
    procAncient(state); // WARDEN × BONDS fires (R-FX-ANCIENT-PROC-01)
    // The tendril leaves the Ward minion that gained stats (owner 2026-11-17, R-FX-ANCIENT-ORIGIN-01: "warden should go
    // from the minion as well"): `g` is the capture's source, and `ANCIENT_GRANT_ORIGIN` keeps `addBuff` from tagging it.
    captureBuffFx(state, g, 'minion', () => addBuff(pick, ANCIENTS.bonds.name, e.attack, 0));
    touched.push(g.uid, pick.uid);
  }
  if (mark) a.bondsHandled = [...handled, ...touched];
}

/** FORTUNE / GENESIS: the fight is settled. Fortune banks Gold for next turn per friendly Ward break (its text says
 *  "next turn"). Genesis already paid its copies DURING the fight (real-time, see `ancientWardCopy`); here it only
 *  keeps the running count and the window the fight handed back. */
export function ancientAfterCombat(state: RunState, result: CombatResult): void {
  const a = live(state);
  if (!a) return;
  const breaks = result.playerWardBreaks ?? [];
  const gold = effectOf(state, 'wardBreakGold');
  if (gold && breaks.length > 0) state.bonusEmbersNextTurn = (state.bonusEmbersNextTurn ?? 0) + gold.gold * breaks.length;
  // RISEN × FORTUNE: +gold next turn per friendly Rise (counted the moment each happened, in the fight).
  const riseGold = effectOf(state, 'riseGold');
  if (riseGold) {
    a.riseGold = riseGold.gold * (result.playerRises ?? 0);
    if (a.riseGold > 0) state.bonusEmbersNextTurn = (state.bonusEmbersNextTurn ?? 0) + a.riseGold;
  }
  // RISEN × TIME: the count the next Start of Turn pays on.
  if (effectOf(state, 'sotBuffPerCombatSummon')) a.lastSummons = result.playerSummonsMade ?? 0;
  // ALBUS × WAR: the lifetime Pummel tally the fight hands back (the payout already happened mid-fight).
  if ((effectOf(state, 'pummelGrantsCards') || effectOf(state, 'pummelCopyWarband') || effectOf(state, 'pummelSwapCharge') || effectOf(state, 'pummelEnemyCopy') || effectOf(state, 'pummelPowerUse') || effectOf(state, 'pummelClearanceStack')) && result.playerAncientPummelDealt !== undefined) a.pummelDealt = result.playerAncientPummelDealt;
  // FRANK × WAR (ancient pass 2): the stacks the fight's Pummel crossings pulsed (each already shown live) join the bank.
  if (effectOf(state, 'pummelClearanceStack')) {
    const got = (result.events ?? []).filter((e) => e.type === 'questTrigger' && e.side === 'player' && e.flag === ANCIENT_CLEARANCE_STACK_FLAG).length;
    if (got > 0) a.clearanceStacks = (a.clearanceStacks ?? 0) + got;
  }
  countHeroQuest(state, 'attacks', result.playerQuestTally?.attack ?? 0); // TOBIN × WAR
  countHeroQuest(state, 'summonMinions', result.playerSummonsMade ?? 0); // TOBIN × GENESIS
  if (effectOf(state, 'heroQuest')?.goal === 'castShopSpells') { // TOBIN × FORTUNE: casts in the fight count too (R-PHASE-01)
    let tally: number | undefined;
    for (const e of result.events ?? []) if (e.type === 'shopSpellTally' && e.side === 'player') tally = e.count;
    countHeroQuest(state, 'castShopSpells', combatShopSpells(state, tally));
  }
  batch5AfterCombat(state, a, result); // RAYSE / CASSEN / GILDMASTER: the running Avenge counts + the fight's pulses
  batch6AfterCombat(state, a, result); // KESHI × DEATH: the running Avenge count + the fight's Crown advances
  batchBAfterCombat(state, a, result); // MERRIN / EMISSARY / EMERALD WARDEN: the running Avenge + spell counts
  batchAAfterCombat(state, a, result); // RASCAL / GAMBLER / FLINT × DEATH: the running Avenge counts + the fight's pulses
  batchDAfterCombat(state, a, result); // HARLAN × DEATH: the fight's Buyout discounts
  batchCAfterCombat(state, a, result); // GORUN × FORTUNE: the running attack count
  cindyAfterCombat(state, a, result); // CINDY × DEATH: the running Avenge count; WAR: an Engraved gild stays
  // INDY × TIME (R-ANCFIX-05): an Engraved right-most body the Start of Combat gild reached stays Gilded (the Cindy × War
  // ruling: its doubled stats came home through the Engraved rule; this keeps the flag).
  if (effectOf(state, 'socGildRightmost')) {
    for (const uid of result.playerAncientGildKept ?? []) {
      const c = state.board.find((x) => x.uid === uid);
      if (c && markGilded(c)) a.gilds = (a.gilds ?? 0) + 1; // behind the one Gild guard (`noGild`)
    }
  }
  // DARAH × WAR: the Swap charge the fight's Pummel paid (one flag per payout, already shown live) joins the bank.
  if (effectOf(state, 'pummelSwapCharge')) {
    const got = (result.events ?? []).filter((e) => e.type === 'questTrigger' && e.side === 'player' && e.flag === ANCIENT_SWAP_CHARGE_FLAG).length;
    if (got > 0) a.darahCharges = (a.darahCharges ?? 0) + got;
  }
  // GORR × DEATH: its copies already flew to hand mid-fight (the Avenge count is per combat, R-AVENGE-PER-COMBAT-01).
  // NADJA × DEATH: its fires (each shown live as a `maxGold` event) pay their max Gold now, for next turn's Gold.
  const nd = effectOf(state, 'avengeMaxGold');
  if (nd) {
    const fires = result.playerAncientMaxGoldFires ?? 0;
    if (fires > 0 && nd.gold > 0) nadjaGainMaxGold(state, a, fires * nd.gold, false);
  }
  // HUNCH x DEATH: bank the improvement this fight's Avenges granted (the spell power itself settles through
  // `playerSpellPower`, like every combat spell-power gain).
  const imp = result.playerAncientSpellImproved;
  const hd = effectOf(state, 'avengeImproveSpells');
  if (hd && imp && (imp.attack > 0 || imp.health > 0)) {
    a.spellImproved = { attack: (a.spellImproved?.attack ?? 0) + imp.attack, health: (a.spellImproved?.health ?? 0) + imp.health };
  }
  // HUNCH x GENESIS: combat casts count toward the running total. A recharge earned in combat lands on the NEXT Shop
  // (at settle the run is still on the fight's wave; the power recharges at the new turn anyway), at 1 Gold.
  if (effectOf(state, 'spellsRechargeSpellbook')) {
    for (let i = 0; i < (result.playerSpellsCast ?? 0); i++) hunchGenesisTick(state, 1);
  }
  // FRANK × WAR: the stacks the fight's Avenges gained (each already shown live, mid-fight) join the bank.
  if (effectOf(state, 'avengeClearanceStack') && (result.playerAncientClearanceStacks ?? 0) > 0) {
    a.clearanceStacks = (a.clearanceStacks ?? 0) + result.playerAncientClearanceStacks!;
  }
  // XEROX × DEATH: its copies already landed mid-fight (the Avenge count is per combat).
  // BRAUM × DEATH: the fight's friendly deaths join the running count (its payouts already flew to hand mid-fight).
  const bd = effectOf(state, 'deathsGetGildedMinion');
  if (bd) a.bramDeaths = ((a.bramDeaths ?? 0) + (result.playerDeaths ?? 0)) % Math.max(1, bd.every);
  // TRADESMAN × DEATH: its free Refreshes already came home through `playerFreeRolls`, the Gryphon carry-back (the
  // Avenge count is per combat). WAR: the Gold the fight's Rallies banked (one flag per fire) is recorded for the live
  // text; the Gold itself came home through `playerBonusGold`.
  const rg = effectOf(state, 'minionsRallyGold');
  if (rg) {
    const fires = (result.events ?? []).filter((e) => e.type === 'questTrigger' && e.side === 'player' && e.flag === ANCIENT_RALLY_GOLD_FLAG).length;
    if (fires > 0) noteTradesRallyGold(state, fires * rg.gold);
  }
  brackusAfterCombat(state, a, result); // BRACKUS × DEATH: the hand / Shop share of the fight's fires
  ancientAvengeReset(state); // every hero Avenge starts the next phase at 0 (R-AVENGE-PER-COMBAT-01)
  if (!effectOf(state, 'wardBreaksGetCopy')) return;
  a.wardBreaks = (a.wardBreaks ?? 0) + breaks.length;
  if (result.playerWardWindow) a.wardWindow = [...result.playerWardWindow];
}

// ── Auctioneer (Pulse) hooks ─────────────────────────────────────────────────────────────────────────────────
/** DEATH: how many EXTRA times Pulse fires the Shout before destroying the target (0 = the pairing is not live). */
export function ancientPulseExtraThenDestroy(state: RunState): number {
  return effectOf(state, 'pulseRepeatThenDestroy')?.extra ?? 0;
}

/** GENESIS: Pulse is a Discover of a Shout minion instead of a replay. */
export function ancientPulseDiscovers(state: RunState): boolean {
  return !!effectOf(state, 'pulseDiscoverShout');
}

/** TIME: Pulse is passive (its Start-of-Combat half rides `ancientCombatMods`). */
export function ancientPulsePassive(state: RunState): boolean {
  return !!effectOf(state, 'socTriggerEdgeShouts');
}

/** The grafted Rally War's Pulse gives (`grantedEffects`): "Rally: trigger this minion's Shout." */
export const ANCIENT_RALLY_SHOUT: EffectDef = { on: 'onAttack', do: 'rallyTriggerOwnShout', params: {} };

/** WAR: after Pulse fired `card`'s Shout, it gains the Rally keyword and "Rally: trigger this minion's Shout" (once;
 *  a second Pulse on the same minion does not stack it). Permanent: a per-instance graft on the run card. */
export function ancientAfterPulse(state: RunState, card: BoardCard): void {
  if (!effectOf(state, 'pulseGrantsRallyShout')) return;
  if (!card.grantedEffects?.some((e) => e.do === ANCIENT_RALLY_SHOUT.do)) {
    (card.grantedEffects ??= []).push({ ...ANCIENT_RALLY_SHOUT, params: {} });
  }
  if (!card.keywords.includes('RL')) card.keywords.push('RL');
}

/**
 * ONE SHOP Shout fire (called from `fireBattlecryTriggered`, once per fire, so a Drakko-doubled Shout counts twice).
 * FORTUNE banks Gold for next turn; BONDS gives the minions next to `source` +a/+h, permanently, in real time.
 * `source` is the minion whose Shout fired (absent / off the board = no neighbours, e.g. a borrowed play).
 */
export function ancientOnShopShout(state: RunState, source: BoardCard | undefined): void {
  const a = live(state);
  if (!a) return;
  // DRAKKO × BONDS: every Shout fire gives your board Drakkos +a/+h, permanently, in real time.
  const dk = effectOf(state, 'shoutBuffsDrakkos');
  if (dk) procAncient(state); // DRAKKO × BONDS fires on every Shout fire (R-FX-ANCIENT-PROC-01)
  if (dk?.improveEvery) {
    // Ancient pass 1 (owner 2026-11-16): board, hand AND Shop Drakkos gain the live +X/+X, then every `improveEvery`th
    // Shout improves X by the effect's +a.
    const x = drakkoBondsX(state, a);
    const drakkos = [...state.board, ...state.hand].filter((c) => c.cardId === DRAKKO_CARD_ID);
    if (drakkos.length > 0) captureBuffFx(state, source, source ? 'minion' : 'spell', () => { for (const c of drakkos) addBuff(c, ANCIENTS.bonds.name, x, x); });
    captureHeroStir(state, () => { for (const o of state.shop) if (!o.held && o.cardId === DRAKKO_CARD_ID) addOfferBuff(o, ANCIENTS.bonds.name, x, x); });
    drakkoBondsTick(a, dk, 1);
  } else if (dk) {
    const drakkos = state.board.filter((c) => c.cardId === DRAKKO_CARD_ID);
    if (drakkos.length > 0) captureBuffFx(state, source, source ? 'minion' : 'spell', () => { for (const c of drakkos) addBuff(c, ANCIENTS.bonds.name, dk.attack, dk.health); });
  }
  const gold = effectOf(state, 'shopShoutGold');
  if (gold) {
    // Owner 2026-11-17: every `every`th Shout pays (one running count, carried across turns).
    const every = Math.max(1, gold.every ?? 1);
    a.shoutTick = ((a.shoutTick ?? 0) + 1) % every;
    if (a.shoutTick === 0) {
      procAncient(state); // AUCTIONEER × FORTUNE fires (R-FX-ANCIENT-PROC-01)
      state.bonusEmbersNextTurn = (state.bonusEmbersNextTurn ?? 0) + gold.gold;
      const cur = a.shoutGold?.wave === state.wave ? a.shoutGold.gold : 0;
      a.shoutGold = { wave: state.wave, gold: cur + gold.gold };
    }
  }
  const adj = effectOf(state, 'shoutBuffsAdjacent');
  if (adj && source) {
    const i = state.board.indexOf(source);
    if (i < 0) return;
    const near = [state.board[i - 1], state.board[i + 1]].filter((c): c is BoardCard => !!c);
    if (near.length === 0) return;
    captureBuffFx(state, source, 'minion', () => { for (const c of near) addBuff(c, ANCIENTS.bonds.name, adj.attack, adj.health); });
  }
}

// ── Lord of the Risen (Undying) hooks ─────────────────────────────────────────────────────────────────────────
/** WAR: the Undying target's Rise wears the RED look in the Shop too (the combat body reads `riseTint` off its
 *  snapshot). Undefined = the ordinary Rise look. */
export function ancientRiseTint(state: RunState, card: BoardCard): RiseTint | undefined {
  // Owner 2026-09-26 ("they look identical"): the Undying target wears its pairing's colour from the moment Undying
  // lands, not only once it has risen: War RED, Death BLUE.
  if (!card.tempReborn || !card.keywords.includes('R')) return undefined;
  if (effectOf(state, 'undyingReturnsDoubleAndAttacks')) return 'red';
  if (effectOf(state, 'undyingRegainsRise')) return 'blue';
  return undefined;
}

/** TIME: Start of Turn, every board minion gains +a/+h for each friendly minion summoned in the last combat,
 *  permanently (owner 2026-09-26: the previous combat only). */
export function ancientStartOfTurn(state: RunState): void {
  albusStartOfTurn(state);
  xeroxStartOfTurn(state);
  sorenStartOfTurn(state);
  bramStartOfTurn(state);
  brackusStartOfTurn(state);
  gildmasterStartOfTurn(state);
  batch6StartOfTurn(state); // MIDAS × WAR, KESHI × TIME, QUILLEN × TIME
  batchAStartOfTurn(state); // RASCAL × TIME
  batchCStartOfTurn(state); // MEMBRANCE × TIME, MIMIC × TIME
  tiffStartOfTurn(state); // TIFF × TIME
  batchDStartOfTurn(state); // RUNESMITH × TIME, GUARDIAN × TIME
  duosStartOfTurn(state); // MAGICIAN × TIME
  cindyStartOfTurn(state); // CINDY × TIME
  darahStartOfTurn(state); // DARAH × TIME
  const a = live(state);
  const e = effectOf(state, 'sotBuffPerCombatSummon');
  const n = a?.lastSummons ?? 0;
  if (!a || !e || n <= 0 || state.board.length === 0) return;
  // ITS OWN START-OF-TURN BEAT (owner 2026-09-26, R-SOT-BEAT-01): the grant is recorded on the Start-of-Turn beat
  // channel (the power button pulses, then each minion's gain lands, after the return wipe), NOT the per-action
  // buff-FX channel, whose replay fired under the return-to-shop curtain where nobody saw it. Gains are the real
  // per-minion deltas (a buff multiplier or mirror can change them), measured around the grant.
  const before = new Map(state.board.map((c) => [c.uid, { attack: c.attack, health: c.health }]));
  const fxFrom = state.recruitBuffFx.length; // the hero-power records the tag pushes ride THIS beat (R-FX-ANCIENT-TENDRIL-01)
  for (const c of state.board) addBuff(c, ANCIENTS.time.name, e.attack * n, e.health * n);
  const gains: SotBeatFx['gains'] = [];
  for (const c of state.board) {
    const p = before.get(c.uid);
    if (!p) continue;
    const da = c.attack - p.attack, dh = c.health - p.health;
    if (da > 0 || dh > 0) gains.push({ uid: c.uid, attack: da, health: dh });
  }
  if (gains.length === 0) return;
  const buffFx = state.recruitBuffFx.slice(fxFrom);
  pushSotBeat(state, { source: { kind: 'hero', id: state.heroId, label: ANCIENTS.time.name }, gains, ...(buffFx.length ? { buffFx } : {}) });
}

/** BONDS, Shop half: a friendly minion Rose in the Shop (a shop destroy's Rise return). Trigger the Echo of a
 *  minion next to it, a random one when both neighbours have an Echo, through the shop's own Echo ritual (the
 *  Echo multipliers and the Echo tally apply). Nothing when neither neighbour has one. */
export function ancientOnShopRise(state: RunState, risen: BoardCard): void {
  if (!effectOf(state, 'riseTriggersAdjacentEcho')) return;
  const i = state.board.indexOf(risen);
  if (i < 0) return;
  const near = [state.board[i - 1], state.board[i + 1]].filter((c): c is BoardCard => !!c && instanceEffects(c).some(isEchoEffect));
  if (near.length === 0) return;
  let target = near[0]!;
  if (near.length > 1) {
    const rng = makeRng(state.rngCursor);
    target = near[rng.int(near.length)]!;
    state.rngCursor = rng.state();
  }
  procAncient(state); // RISEN × BONDS fires (R-FX-ANCIENT-PROC-01)
  captureBuffFx(state, risen, 'minion', () => fireShopEchoOf(state, target));
}

// ── Albus (Empowerment) hooks ────────────────────────────────────────────────────────────────────────────────
/** TIME: Empowerment is passive (its Start of Turn half is `albusStartOfTurn`). */
export function ancientEmpowerPassive(state: RunState): boolean {
  return !!effectOf(state, 'sotDiscoverTierAbove');
}

/** TIME: the tier the Start of Turn Discover draws from: one above your Shop tier, clamped at the random ceiling the
 *  way Empowerment itself clamps (Tier 6, or Tier 7 only from a Tier 7 Shop: R-RANDOM-TIER7-01), so at the top it
 *  Discovers from your own top tier. */
export function albusTimeTier(state: RunState): number {
  return Math.min(state.tier + 1, randomTierCeiling(state));
}

/** TIME: Start of Turn, queue a Discover of a minion from the tier above your Shop tier, as its own beat (R-SOT-BEAT-01). */
function albusStartOfTurn(state: RunState): void {
  if (!live(state) || !effectOf(state, 'sotDiscoverTierAbove')) return;
  const tier = albusTimeTier(state);
  recordSotBeat(state, { kind: 'hero', id: state.heroId, label: ANCIENTS.time.name }, () => {
    queueDiscover(state, { kind: 'minion', tier, exactTier: tier });
  });
}

/** ALBUS × DEATH: does an Empowerment pick of `def` gain Rise (an Echo minion)? The one predicate for the pick
 *  (`ancientOnEmpowerPick`) and the Discover's preview of it (`discoverOfferCard`). */
export function ancientEmpowerPickGainsRise(state: RunState, def: CardDef): boolean {
  return !!live(state) && !!effectOf(state, 'empowerEchoGainsRise') && def.effects.some(isEchoEffect);
}

/**
 * A minion Empowerment discovered has just arrived: `offer` is the Shop offer it became (the usual case), or `card`
 * the hand card it became when the targeted offer was already gone. DEATH: it gains Rise when it has an Echo. FORTUNE:
 * the offer costs 0 Gold. GENESIS: a plain copy of it goes to hand (hand first, the board when the hand is full).
 */
export function ancientOnEmpowerPick(state: RunState, def: CardDef, offer?: ShopCard, card?: BoardCard): void {
  if (!live(state)) return;
  if (ancientEmpowerPickGainsRise(state, def)) {
    if (offer && !def.keywords.includes('R') && !(offer.keywords ?? []).includes('R')) (offer.keywords ??= []).push('R');
    if (card && !card.keywords.includes('R')) card.keywords.push('R');
  }
  if (offer && effectOf(state, 'empowerFree')) offer.cost = 0;
  if (effectOf(state, 'empowerCopyToHand')) grantMinionToHandOrBoard(state, def, false);
}

/** BONDS, Shop: a minion was PLAYED from hand. Every OTHER board minion of the same tier parity (odd / even) gains
 *  +a/+h, permanently, in real time. The played minion is not included. */
export function ancientOnPlay(state: RunState, played: BoardCard): void {
  countHeroQuestTypes(state, played); // TOBIN × BONDS
  bramOnPlay(state, played); // BRAUM: War's Gilded-play count, Bonds' grant
  gildmasterOnPlay(state, played); // GILDMASTER × BONDS: a Gilded play buffs your Gilded minions, repeated per gild
  repeteOnPlay(state, played); // RE-PETE × WAR: a duplicate play buffs your other minions
  tiffOnPlay(state, played); // TIFF: War's Dragon count, Bonds' grant
  runesmithOnPlay(state, played); // RUNESMITH × BONDS
  cindaraOnPlay(state, played); // CINDARA × FORTUNE: a Whelp played from hand banks Gold next turn
  const e = effectOf(state, 'playParityBuff');
  if (!e) return;
  const tier = CARD_INDEX[played.cardId]?.tier;
  if (tier === undefined) return;
  const parity = tier % 2;
  const mates = state.board.filter((c) => c !== played && (CARD_INDEX[c.cardId]?.tier ?? -1) % 2 === parity);
  if (mates.length === 0) return;
  procAncient(state); // ALBUS × BONDS fires (R-FX-ANCIENT-PROC-01)
  captureBuffFx(state, played, 'minion', () => { for (const c of mates) addBuff(c, ANCIENTS.bonds.name, e.attack, e.health); });
}

/** The combat buff label for Hunch × Bonds (the key the UI's hero-power tendril route matches). */
export const HUNCH_BONDS_COMBAT_LABEL = 'Rounded Spellbook';

// ── Hunch (Rounded Spellbook) hooks ──────────────────────────────────────────────────────────────────────────
/**
 * GENESIS: one spell was cast. Every `every`th (a running count since the pick) recharges Rounded Spellbook (usable
 * again if already used this turn) and sets its price to `price` Gold, never RAISING it (a Spellbook already down to
 * 0 stays at 0). The price rides Hunch's own clock (`hunchResetWave`): re-basing it `SPELLBOOK_START_COST - price` turns back makes the
 * coin read `price` now and keep shrinking 1 per turn from there, exactly like the native countdown. `waveAhead` = 1
 * for a combat cast counted at settle, so the price is set for the next Shop.
 */
function hunchGenesisTick(state: RunState, waveAhead: 0 | 1): void {
  const a = live(state);
  const e = effectOf(state, 'spellsRechargeSpellbook');
  if (!a || !e) return;
  a.genesisSpells = (a.genesisSpells ?? 0) + 1;
  if (a.genesisSpells % Math.max(1, e.every) !== 0) return;
  const wave = state.wave + waveAhead;
  const priceThen = Math.max(0, SPELLBOOK_START_COST - Math.max(0, wave - (state.hunchResetWave ?? 1)));
  if (priceThen > e.price) state.hunchResetWave = wave - (SPELLBOOK_START_COST - e.price);
  if (!waveAhead) { state.heroReady = true; procAncient(state); } // HUNCH × GENESIS fires (a settle tick already procced in the fight, R-FX-ANCIENT-PROC-01)
  a.rechargeFxSeq = (a.rechargeFxSeq ?? 0) + 1; // the hero-power pulse (presentation only)
}

/**
 * A SPELL WAS CAST in the Shop (Shop spell, Gift / Clue or Ruby; never a reward token): called once per cast
 * resolution from `noteSpellForCountRunes`, the Shop's every-spell chokepoint. GENESIS counts it; BONDS gives the
 * left-most and right-most board minions +a/+h, permanently, in real time (once when they are the same minion).
 */
export function ancientOnSpellCast(state: RunState): void {
  if (!live(state)) return;
  hunchGenesisTick(state, 0);
  batchBOnSpellCast(state); // MERRIN × TIME / BONDS, EMISSARY × GENESIS: every Shop cast counts
  wardenOnSpellCast(state); // WARDEN × TIME: your minions with Ward gain Attack
  const e = effectOf(state, 'spellCastBuffsEdges');
  if (!e || state.board.length === 0) return;
  const ends = state.board.length === 1 ? [state.board[0]!] : [state.board[0]!, state.board[state.board.length - 1]!];
  // The grants leave the HERO-POWER button (the generic tendril, `fromHeroPower`), the shop twin of the combat
  // replay's `HERO_POWER_BUFF_LABELS` route: stamp the records this capture pushed.
  const from = state.recruitBuffFx.length;
  captureBuffFx(state, undefined, 'spell', () => { for (const c of ends) addBuff(c, ANCIENTS.bonds.name, e.attack, e.health); });
  markHeroPowerGrants(state, from);
}

/**
 * Rounded Spellbook just resolved and handed `copies` to hand. FORTUNE: +gold max Gold, permanently (the Gold Font
 * channel `maxGoldBonus`: above the natural cap, no Gold this turn). TIME: each copy casts twice (`castMult`).
 */
export function ancientOnSpellbook(state: RunState, copies: BoardCard[]): void {
  const a = live(state);
  if (!a) return;
  const gold = effectOf(state, 'spellbookMaxGold');
  if (gold) {
    state.maxGoldBonus = (state.maxGoldBonus ?? 0) + gold.gold;
    a.bookMaxGold = (a.bookMaxGold ?? 0) + gold.gold;
    a.bookGoldFxSeq = (a.bookGoldFxSeq ?? 0) + 1; // the Gold pill's coin burst (presentation only)
  }
  const twice = effectOf(state, 'spellbookCastsTwice');
  if (twice) for (const c of copies) c.castMult = Math.max(c.castMult ?? 1, twice.mult);
}

// ── Frantic Frank (Clearance) hooks ──────────────────────────────────────────────────────────────────────────
/** The `questTrigger` flag War's combat Avenge emits once per stack gained (the replay counts them for the live text). */
export const ANCIENT_CLEARANCE_STACK_FLAG = 'ancientClearanceStack';

/** TIME: Clearance is passive (its half is the first-buys price, `ancientTimePrice`). */
export function ancientClearancePassive(state: RunState): boolean {
  return !!effectOf(state, 'firstBuysCost');
}

/** WAR: banked Clearance stacks (0 unless the pairing is live). */
export function ancientClearanceStacks(state: Pick<RunState, 'ancientsEnabled' | 'ancients' | 'heroId'>): number {
  const s = state as RunState;
  return effectOf(s, 'avengeClearanceStack') || effectOf(s, 'pummelClearanceStack') ? Math.max(0, live(s)?.clearanceStacks ?? 0) : 0;
}

/**
 * WAR: the Clearance uses available right now = the turn's own use (while unspent) + the banked stacks + `gained`
 * (stacks gained so far in the fight on screen). The power's red uses badge shows it ONLY when it is 2 or more (owner
 * 2026-09-30: "when there are multiple stacks of clearance, show the # in Red in the center top of the hero power");
 * null = no badge (War not picked, or a single use needs none).
 */
export function ancientClearanceUsesBadge(state: Pick<RunState, 'ancientsEnabled' | 'ancients' | 'heroId' | 'heroReady'>, gained = 0): number | null {
  const s = state as RunState;
  if (!effectOf(s, 'avengeClearanceStack') && !effectOf(s, 'pummelClearanceStack')) return null;
  const uses = (state.heroReady ? 1 : 0) + ancientClearanceStacks(state) + Math.max(0, gained);
  return uses >= 2 ? uses : null;
}

/**
 * WAR: the Avenge (N) countdown shown in the CENTRE of the power (owner 2026-09-30: "show it in the center of the hero
 * power when war is active"): friendly deaths still needed for the next stack. Avenge counts deaths within ONE fight
 * (the avenge bus's `count`), so outside a fight it reads the full N; `deaths` = friendly deaths so far in the fight on
 * screen. null = War not picked.
 */
export function ancientClearanceAvengeLeft(state: Pick<RunState, 'ancientsEnabled' | 'ancients' | 'heroId'>, deaths = 0): number | null {
  const e = effectOf(state as RunState, 'avengeClearanceStack');
  if (!e) return null;
  const every = Math.max(1, e.every);
  return every - (Math.max(0, deaths) % every);
}

/** WAR: a Clearance use past the turn's own charge spends one stack. */
export function ancientSpendClearanceStack(state: RunState): void {
  const a = live(state);
  if (a && (a.clearanceStacks ?? 0) > 0) a.clearanceStacks = a.clearanceStacks! - 1;
}

/**
 * Run Clearance's refresh (`refresh` = the reducer's `refreshTavern` + `applyShopRefreshed`). GENESIS narrows it to
 * your most common type (`dominantBoardTribe`, the Reinforcing Ale tie-break: first seen on the board wins): the
 * type is parked on `AncientsState.rollTribe` for exactly this roll. No type on the board = an ordinary refresh.
 */
export function ancientClearanceRefresh(state: RunState, refresh: () => void): void {
  const a = live(state);
  const tribe = a && effectOf(state, 'clearanceTopTribe') ? dominantBoardTribe(state) : null;
  if (!a || !tribe) { refresh(); return; }
  a.rollTribe = tribe;
  try { refresh(); } finally { a.rollTribe = undefined; }
}

/** A Clearance offer was just stamped at 2 Gold: mark it as a Clearance offer (Ancients runs only, so every other run's
 *  state is byte-identical). DEATH: the whole set starts at 0 Gold, "the first one you buy is free". */
export function ancientMarkClearanceOffer(state: RunState, offer: ShopCard): void {
  if (!live(state)) return;
  offer.clearance = true;
  if (effectOf(state, 'clearanceDestroyFirstFree')) { offer.cost = 0; offer.clearanceFree = true; }
}

/** DEATH: after Clearance refreshed, destroy the left-most board minion (a real shop death: its Echo, the death
 *  watchers, a Rebirth / Rise return). An empty board skips it. */
export function ancientAfterClearance(state: RunState): void {
  if (!effectOf(state, 'clearanceDestroyFirstFree')) return;
  const left = state.board[0];
  if (left) destroyMinionInShop(makeContext(state), left);
}

/** A Shop offer is being bought. DEATH: buying one of the free Clearance offers spends the free buy, so the rest go
 *  back to the Clearance 2 Gold. Returns whether the bought minion is a Clearance minion (`BoardCard.clearanceBuy`). */
export function ancientOnClearanceBuy(state: RunState, offer: ShopCard): boolean {
  if (!live(state)) return false;
  if (offer.clearanceFree) {
    if (effectOf(state, 'clearanceDestroyFirstFree')) procAncient(state); // FRANK × DEATH fires: the free buy (R-FX-ANCIENT-PROC-01)
    for (const o of state.shop) if (o.clearanceFree && o !== offer) { o.cost = 2; o.clearanceFree = undefined; }
  }
  return !!offer.clearance;
}

/** TIME: discounted buys left this turn (0 unless the pairing is live). */
export function ancientTimeBuysLeft(state: RunState): number {
  const e = effectOf(state, 'firstBuysCost');
  if (!e) return 0;
  const tb = live(state)?.timeBuys;
  return Math.max(0, e.count * (e.perRune ? runesOwned(state) : 1) - (tb?.wave === state.wave ? tb.n : 0));
}

/** TIME: the price cap on the next minion buy (the Time price while buys are left this turn), else undefined. */
export function ancientTimePrice(state: RunState): number | undefined {
  const e = effectOf(state, 'firstBuysCost');
  return e && ancientTimeBuysLeft(state) > 0 ? e.price : undefined;
}

/** TIME: a minion was bought (every buy counts toward "the first 3", discounted or not). */
export function ancientNoteMinionBuy(state: RunState): void {
  const a = live(state);
  if (!a || !effectOf(state, 'firstBuysCost')) return;
  if (effectOf(state, 'firstBuysCost')?.perRune && ancientTimeBuysLeft(state) <= 0) return; // GUARDIAN: a rune bought later this turn still opens its buy
  const n = a.timeBuys?.wave === state.wave ? a.timeBuys.n : 0;
  a.timeBuys = { wave: state.wave, n: n + 1 };
}

/** FORTUNE: what a Clearance minion sells for (undefined = not a Clearance minion, or the pairing is not live). */
export function ancientClearanceSellValue(card: BoardCard, state: Pick<RunState, 'ancientsEnabled' | 'ancients' | 'heroId'>): number | undefined {
  if (!card.clearanceBuy) return undefined;
  return effectOf(state as RunState, 'clearanceSellValue')?.gold;
}

/** BONDS: a sold Clearance minion's CURRENT stats go to a random friendly board minion, permanently, right then. The
 *  sold minion has already left, so it is never its own recipient. No other minion = nothing. */
function ancientClearanceSale(state: RunState, sold: BoardCard): void {
  if (!sold.clearanceBuy || !effectOf(state, 'clearanceSaleGivesStats')) return;
  if (state.board.length === 0 || (sold.attack <= 0 && sold.health <= 0)) return;
  const rng = makeRng(state.rngCursor);
  const pick = state.board[rng.int(state.board.length)]!;
  state.rngCursor = rng.state();
  procAncient(state); // FRANK × BONDS fires (R-FX-ANCIENT-PROC-01)
  // A `deathrattle`-kind capture keeps the sold body as its source: the UI streams the buff tendril from the slot it
  // just left (its last-known position) to the recipient, with the recipient's stat pop.
  captureBuffFx(state, sold, 'deathrattle', () => addBuff(pick, ANCIENTS.bonds.name, Math.max(0, sold.attack), Math.max(0, sold.health)));
}

// ── Xerox (Copy Machine) hooks ───────────────────────────────────────────────────────────────────────────────
/** The friendly minion a Xerox copy is made of: the highest `stat` among `board` (ties: the left-most). */
function topBy(board: readonly BoardCard[], stat: 'attack' | 'health'): BoardCard | undefined {
  let best: BoardCard | undefined;
  for (const c of board) if (canCopy(c.cardId) && (!best || c[stat] > best[stat])) best = c;
  return best;
}

/**
 * XEROX × FORTUNE: the PAIRS on the board right now: minions sharing a card (a Gilded and a plain copy of one card are
 * the same card), floor(n / 2) per card.
 */
export function boardPairs(state: Pick<RunState, 'board'>): number {
  const n = new Map<string, number>();
  for (const c of state.board) n.set(c.cardId, (n.get(c.cardId) ?? 0) + 1);
  let pairs = 0;
  for (const k of n.values()) pairs += Math.floor(k / 2);
  return pairs;
}

/** XEROX × FORTUNE: is the End-of-Turn pair payout live (the `ancientXeroxPairs` recurring entry)? */
export function ancientXeroxPairsLive(state: RunState): boolean {
  return !!live(state) && !!effectOf(state, 'pairsGoldNextTurn');
}

/** XEROX × FORTUNE: End of Turn, bank `gold` per pair for next turn (the `ancientXeroxPairs` recurring entry). */
export function ancientRunXeroxPairs(state: RunState): void {
  const a = live(state);
  const e = effectOf(state, 'pairsGoldNextTurn');
  if (!a || !e) return;
  const gold = e.gold * boardPairs(state);
  if (gold <= 0) return;
  state.bonusEmbersNextTurn = (state.bonusEmbersNextTurn ?? 0) + gold;
  const cur = a.xeroxPairGold?.wave === state.wave ? a.xeroxPairGold.gold : 0;
  a.xeroxPairGold = { wave: state.wave, gold: cur + gold };
}

/**
 * XEROX × DEATH: friendly deaths still needed for the next copy. ONE running count across the Shop and combat (the
 * carried `xeroxDeaths` plus `deaths`, the deaths so far in the fight on screen). Null when Death is not picked.
 */
export function ancientXeroxAvengeLeft(state: RunState, deaths = 0): number | null {
  const e = live(state) ? effectOf(state, 'avengeCopyTopAttack') : undefined;
  if (!e) return null;
  const every = Math.max(1, e.every);
  return every - (((live(state)?.xeroxDeaths ?? 0) + Math.max(0, deaths)) % every);
}

/**
 * A friendly minion died in the Shop (`fireOnFriendDeath`: every Shop death path, once; a sale never). BONDS: a bound
 * end dying breaks the bond. DEATH: the running Avenge count ticks; each `every`th death summons a copy of your
 * highest-Attack minion beside it (the dying body, still in its slot while it vacates, is never the source and never
 * holds a slot). No minion to copy, or no room: nothing happens (the count still resets).
 */
export function ancientXeroxShopDeath(state: RunState, dead: BoardCard): void {
  const a = live(state);
  if (!a) return;
  xeroxBreakIfEnd(state, dead.uid);
  const e = effectOf(state, 'avengeCopyTopAttack');
  if (!e) return;
  a.xeroxDeaths = ((a.xeroxDeaths ?? 0) + 1) % Math.max(1, e.every);
  if (a.xeroxDeaths !== 0) return;
  const others = state.board.filter((c) => c.uid !== dead.uid && c.uid !== state.vacatingUid);
  const src = topBy(others, 'attack');
  if (!src || others.length >= CONFIG.boardMax) return;
  procAncient(state); // XEROX × DEATH fires (R-FX-ANCIENT-PROC-01)
  const copy = exactBoardCopy(state, src);
  state.board.splice(state.board.indexOf(src) + 1, 0, copy);
}

/** TIME: Start of Turn, a PLAIN copy of a random board minion to hand (the printed card, none of its buffs, never
 *  Gilded: owner 2026-12-11, R-ANCXEROX-07), as its own beat (R-SOT-BEAT-01). */
function xeroxStartOfTurn(state: RunState): void {
  if (!live(state) || !effectOf(state, 'sotCopyToHand')) return;
  if (!state.board.some((c) => canCopy(c.cardId)) || state.hand.length >= handCap(state)) return;
  recordSotBeat(state, { kind: 'hero', id: state.heroId, label: ANCIENTS.time.name }, () => {
    const rng = makeRng(state.rngCursor);
    const pool = state.board.filter((c) => canCopy(c.cardId));
    const src = pool[rng.int(pool.length)]!;
    state.rngCursor = rng.state();
    const def = CARD_INDEX[src.cardId];
    if (def && !def.spell) grantMinionToHandOrBoard(state, def, false);
  });
}

/** GENESIS: Copy Machine uses banked beyond the once-per-game one (0 unless the pairing is live). */
export function ancientCopyCharges(state: Pick<RunState, 'ancientsEnabled' | 'ancients' | 'heroId'>): number {
  const s = state as RunState;
  return live(s) && effectOf(s, 'copyMachineExtraCharge') ? Math.max(0, live(s)?.xeroxCharges ?? 0) : 0;
}

/** GENESIS: Copy Machine uses left right now (the once-per-game use while unspent + the banked charges). */
export function ancientCopyUsesLeft(state: Pick<RunState, 'ancientsEnabled' | 'ancients' | 'heroId' | 'heroPowerSpent'>): number {
  return (state.heroPowerSpent ? 0 : 1) + ancientCopyCharges(state);
}

/** GENESIS: can a banked charge be spent right now? Only one Copy Machine use each turn (owner 2026-11-16: "only 1 can be
 *  used per turn"), so a charge waits for the next turn when Copy Machine was already used this one. */
export function ancientCopyChargeReady(state: Pick<RunState, 'ancientsEnabled' | 'ancients' | 'heroId' | 'wave'>): boolean {
  return ancientCopyCharges(state) > 0 && live(state as RunState)?.xeroxUsedWave !== state.wave;
}

/** GENESIS: a use past the once-per-game one spends a banked charge. */
export function ancientSpendCopyCharge(state: RunState): void {
  const a = live(state);
  if (a && (a.xeroxCharges ?? 0) > 0) a.xeroxCharges = a.xeroxCharges! - 1;
}

/** BONDS: Copy Machine just made `copy` of `original`: bind them (a later Copy Machine re-binds to its own pair). */
export function ancientOnCopyMachine(state: RunState, original: BoardCard, copy: BoardCard): void {
  const a = live(state);
  if (a && effectOf(state, 'copyMachineExtraCharge')) a.xeroxUsedWave = state.wave; // GENESIS: one use each turn
  if (!a || !effectOf(state, 'copyMachineBonds')) return;
  a.xeroxBond = { a: original.uid, b: copy.uid };
  a.xeroxBondBroken = undefined;
  stampXeroxBond(state); // live for the rest of THIS dispatch too
}

/** BONDS: the live bond, or undefined (none, broken, or Bonds not picked). Pure read. */
export function ancientXeroxBondOf(state: RunState): { a: string; b: string } | undefined {
  const a = live(state);
  return a?.xeroxBond && effectOf(state, 'copyMachineBonds') ? a.xeroxBond : undefined;
}

/** BONDS: the bond, after checking both ends still exist on the run (board or hand). An end that is gone (sold,
 *  consumed, eaten, destroyed) breaks it for good. Called by `stampXeroxBond`, so every action re-checks it. */
export function ancientXeroxBondValidate(state: RunState): { a: string; b: string } | undefined {
  const bond = ancientXeroxBondOf(state);
  if (!bond) return undefined;
  const has = (uid: string): boolean => state.board.some((c) => c.uid === uid) || state.hand.some((c) => c.uid === uid);
  if (has(bond.a) && has(bond.b)) return bond;
  xeroxBreak(state, false);
  return undefined;
}

/** BONDS: "if this triples, the effect breaks": either end consumed into a triple ends the bond for good. */
export function ancientXeroxBondTripled(state: RunState, consumed: readonly BoardCard[]): void {
  for (const c of consumed) xeroxBreakIfEnd(state, c.uid);
}

function xeroxBreakIfEnd(state: RunState, uid: string): void {
  const bond = live(state)?.xeroxBond;
  if (bond && (bond.a === uid || bond.b === uid)) xeroxBreak(state, true);
}

function xeroxBreak(state: RunState, restamp: boolean): void {
  const a = live(state);
  if (!a?.xeroxBond) return;
  a.xeroxBond = undefined;
  a.xeroxBondBroken = true;
  if (restamp) stampXeroxBond(state); // stop mirroring for the rest of THIS dispatch
}

/** BONDS: the live bond line the power prints (who is bound right now, or that the bond is broken). */
function xeroxBondText(state: RunState): string {
  const a = live(state);
  if (!a || !effectOf(state, 'copyMachineBonds')) return '';
  const bond = a.xeroxBond;
  if (bond) {
    const c = state.board.find((x) => x.uid === bond.a) ?? state.hand.find((x) => x.uid === bond.a);
    const name = c ? CARD_INDEX[c.cardId]?.name ?? c.cardId : 'a minion';
    return ` Bound now: **${name}** and its copy.`;
  }
  return a.xeroxBondBroken ? ' The bond is broken.' : '';
}

// ── Tradesman (Frugal) hooks ─────────────────────────────────────────────────────────────────────────────────
/** The `questTrigger` flag Death's combat Avenge emits once per free Refresh (the replay counts them for the text). */
export const ANCIENT_REFRESH_AVENGE_FLAG = 'ancientRefreshAvenge';
/** The `questTrigger` flag War's Rally graft emits once per fire in combat (the replay + settle count them). */
export const ANCIENT_RALLY_GOLD_FLAG = 'ancientRallyGold';

/**
 * TRADESMAN × DEATH: friendly deaths still needed for the next free Refresh. ONE running count across the Shop and
 * combat (the carried `tradesDeaths` plus `deaths`, the deaths so far in the fight on screen), the Xerox Death shape.
 * Null when Death is not the picked pairing.
 */
export function ancientTradesAvengeLeft(state: RunState, deaths = 0): number | null {
  const e = live(state) ? effectOf(state, 'avengeFreeRefresh') : undefined;
  if (!e) return null;
  const every = Math.max(1, e.every);
  return every - (((live(state)?.tradesDeaths ?? 0) + Math.max(0, deaths)) % every);
}

/** TRADESMAN × DEATH, Shop half: a friendly minion died in the Shop (`fireOnFriendDeath`, every Shop death path once;
 *  a sale never). The running count ticks; every `every`th death banks a free Refresh, right then. */
export function ancientTradesShopDeath(state: RunState): void {
  const a = live(state);
  const e = a ? effectOf(state, 'avengeFreeRefresh') : undefined;
  if (!a || !e) return;
  a.tradesDeaths = ((a.tradesDeaths ?? 0) + 1) % Math.max(1, e.every);
  if (a.tradesDeaths === 0) { state.freeRolls = (state.freeRolls ?? 0) + 1; procAncient(state); } // TRADESMAN / PETE × DEATH fires (R-FX-ANCIENT-PROC-01)
}

/** TRADESMAN × FORTUNE: a minion was BOUGHT from the Shop (a normal buy, the Starform, a displaced body re-bought).
 *  Owner 2026-12-02: the FIRST such buy from each Shop banks one free Refresh into `freeRolls` (the count the Refresh
 *  button shows), right then; later buys from the same Shop add nothing. Spells, Discovers and generated cards never
 *  reach this. R-ANCTRADES-02. */
export function ancientTradesBuy(state: RunState): void {
  const a = live(state);
  if (!a || !effectOf(state, 'buyNextRefreshFree') || a.tradesBuyBankedThisShop) return;
  a.tradesBuyBankedThisShop = true;
  state.freeRolls = (state.freeRolls ?? 0) + 1;
  procAncient(state); // TRADESMAN × FORTUNE fires (R-FX-ANCIENT-PROC-01)
}

/** TRADESMAN × FORTUNE: a new Shop was rolled (a Refresh of any kind, or the turn-start roll): its buy may bank again. */
export function ancientTradesNewShop(state: RunState): void {
  const a = live(state);
  if (a?.tradesBuyBankedThisShop) a.tradesBuyBankedThisShop = false;
}

/** TRADESMAN × FORTUNE, LEGACY: a save from before 2026-12-02 may still carry the old pending 0-cost Refresh. */
export function ancientTradesRefreshFree(state: RunState): boolean {
  return !!live(state)?.tradesNextRefreshFree && !!effectOf(state, 'buyNextRefreshFree');
}

/** TRADESMAN × FORTUNE: the `roll` branch spends the pending 0-cost Refresh FIRST (before the `freeRolls` bank, so a
 *  banked free Refresh is kept). Returns true when it paid for this Refresh. */
export function ancientTradesSpendFreeRefresh(state: RunState): boolean {
  if (!ancientTradesRefreshFree(state)) return false;
  state.ancients!.tradesNextRefreshFree = false;
  return true;
}

/** TRADESMAN × WAR: the graft every friendly minion carries ("Rally: gain N Gold next turn"), or undefined when War is
 *  not the picked pairing. `fixed`: a Gilded minion gives the same Gold (a hero-granted Rally, the rune-graft rule). */
export function ancientRallyGoldGraft(state: RunState): { gold: number } | undefined {
  const e = live(state) ? effectOf(state, 'minionsRallyGold') : undefined;
  return e ? { gold: e.gold } : undefined;
}

/** The effect War grafts (`grantedEffects`), shared by the Shop sweep and the combat summon graft. */
export function rallyGoldGraftEffect(gold: number): EffectDef {
  return { on: 'onAttack', do: 'rallyGoldNextTurn', params: { gold, fixed: true } };
}

/** TRADESMAN × WAR: record Gold the graft banked for next turn (the live text; the Gold itself is already banked). */
export function noteTradesRallyGold(state: RunState, gold: number): void {
  const a = live(state);
  if (!a || gold <= 0) return;
  const cur = a.tradesRallyGold?.wave === state.wave ? a.tradesRallyGold.gold : 0;
  a.tradesRallyGold = { wave: state.wave, gold: cur + gold };
}

/** TRADESMAN × WAR: Gold banked for next turn by the graft this turn (0 once the next Shop has paid it out). */
function tradesRallyGoldNow(state: RunState): number {
  const g = live(state)?.tradesRallyGold;
  return g && g.wave === state.wave ? g.gold : 0;
}

/** TRADESMAN × GENESIS: Refreshes still needed for the next Lasso. 0 when Genesis is not picked. */
function tradesLassoLeft(state: RunState): number {
  const e = effectOf(state, 'refreshesCastSpell');
  if (!e) return 0;
  const every = Math.max(1, e.every);
  return every - ((live(state)?.tradesRefreshes ?? 0) % every);
}

/** Frugal's surcharge on a Shop upgrade ("Shop upgrades cost 1 more"). The reducer's `upgradeCostOf` reads it too. */
export const FRUGAL_UPGRADE_SURCHARGE = 1; // owner balance 2026-11-01: 2 -> 1

/** TRADESMAN × TIME / BONDS: Gold of Frugal's surcharge the discounts have eaten at the CURRENT tier (0 otherwise). */
export function ancientUpgradeSurchargeOff(state: Pick<RunState, 'ancientsEnabled' | 'ancients' | 'tier'>): number {
  const off = (state.ancientsEnabled ? state.ancients : undefined)?.tradesSurchargeOff;
  return off && off.tier === state.tier ? off.gold : 0;
}

/** The price an upgrade charges right now: the reducer's `upgradeCostOf` (running cost + Frugal's surcharge, less what
 *  the Time / Bonds discounts ate of that surcharge and Ayse's banked discount, floored at 0). Restated here because
 *  ancients.ts cannot import the reducer (a cycle); a test pins the two equal. */
export function tradesUpgradeCost(state: RunState): number {
  const base = state.upgradeCost + (hasPower(state, 'cheapMinions') ? FRUGAL_UPGRADE_SURCHARGE : 0);
  return Math.max(0, base - ancientUpgradeSurchargeOff(state) - (state.aceTierDiscount ?? 0));
}

/** TIME / BONDS: the live upgrade line (the price right now, or nothing at the top tier). */
function tradesUpgradeText(state: RunState): string {
  const ceiling = hasTier7Access(state) ? 7 : maxTierFor(state.rift);
  return state.tier >= ceiling ? '' : ` Upgrading costs **${tradesUpgradeCost(state)} Gold** now.`;
}

/**
 * TIME / BONDS: knock `amount` off the upgrade price (owner ruling 2026-10-02: "Yes, down to 0"). The running cost goes
 * first (the Rune of Shopkeep mechanism, floored at `CONFIG.upgradeCostFloor`); whatever is left over then eats into
 * Frugal's surcharge, banked for this tier (`tradesSurchargeOff`, capped at the surcharge), so the FINAL price floors
 * at 0, never at Frugal's surcharge.
 */
function cutUpgradeCost(state: RunState, amount: number): void {
  const want = state.upgradeCost - amount;
  state.upgradeCost = Math.max(CONFIG.upgradeCostFloor, want);
  const overflow = state.upgradeCost - want;
  const a = live(state);
  if (!a || overflow <= 0 || !hasPower(state, 'cheapMinions')) return;
  const cur = ancientUpgradeSurchargeOff(state);
  a.tradesSurchargeOff = { tier: state.tier, gold: Math.min(FRUGAL_UPGRADE_SURCHARGE, cur + overflow) };
}

/** TRADESMAN × TIME: is the End-of-Turn upgrade cut live (the `ancientTradesUpgrade` recurring entry)? */
export function ancientTradesUpgradeLive(state: RunState): boolean {
  return !!live(state) && !!effectOf(state, 'eotUpgradeDiscount');
}

/** TRADESMAN × TIME: End of Turn, the upgrade costs `amount` less (the `ancientTradesUpgrade` recurring entry). */
export function ancientRunTradesUpgrade(state: RunState): void {
  const e = live(state) ? effectOf(state, 'eotUpgradeDiscount') : undefined;
  if (e) cutUpgradeCost(state, e.amount);
}

/**
 * A Shop REFRESH just rolled (the reducer's `refreshTavern`, never the turn-start roll): the same "refresh" the meter
 * counts, paid or free. BONDS: the upgrade costs `amount` less. GENESIS: the running count ticks, and every `every`th
 * casts the spell through `castSpell`, the real Shop cast pipeline (spell watchers, cast counters, Rune of Lassoing),
 * AFTER the new row is in, so Lasso steals from the fresh Shop. The beam leaves the hero power (`origin: 'hero'`).
 */
export function ancientAfterRefresh(state: RunState): void {
  const a = live(state);
  if (!a) return;
  const bonds = effectOf(state, 'refreshUpgradeDiscount');
  if (bonds) {
    const was = tradesUpgradeCost(state);
    cutUpgradeCost(state, bonds.amount);
    if (tradesUpgradeCost(state) < was) procAncient(state); // TRADESMAN × BONDS fires: the upgrade got cheaper (R-FX-ANCIENT-PROC-01)
  }
  const gen = effectOf(state, 'refreshesCastSpell');
  if (!gen) return;
  a.tradesRefreshes = (a.tradesRefreshes ?? 0) + 1;
  if (a.tradesRefreshes % Math.max(1, gen.every) !== 0) return;
  const spell = CARD_INDEX[gen.spellId];
  if (spell?.spell) { procAncient(state); castSpell(state, spell, undefined, 'hero'); } // TRADESMAN × GENESIS fires (R-FX-ANCIENT-PROC-01)
}

// ── Soren (Reclaim) hooks ────────────────────────────────────────────────────────────────────────────────────
/** WAR: the +X/+X a Reclaimed copy gains on its return right now (0 unless the pairing is live). */
export function ancientReclaimGain(state: RunState): number {
  const e = live(state) ? effectOf(state, 'reclaimGainImproves') : undefined;
  return e ? live(state)?.sorenWarGain ?? e.amount : 0;
}

/** WAR: "Start of Turn: Improve this." The amount grows by its printed base each Start of Turn (the "Improve this"
 *  convention: grow by the base amount). No board change, so no beat: the power text reads the new number. */
function sorenStartOfTurn(state: RunState): void {
  const a = live(state);
  const e = effectOf(state, 'reclaimGainImproves');
  if (!a || !e) return;
  a.sorenWarGain = (a.sorenWarGain ?? e.amount) + e.amount;
}

/** FORTUNE: Reclaim resolves in the Shop phase instead of marking the minion for Start of Combat. */
export function ancientReclaimInShop(state: RunState): boolean {
  return !!effectOf(state, 'reclaimInShop');
}

/**
 * FORTUNE (owner 2026-11-17): "Target a friendly minion to destroy it and gain 1 Gold." (owner 2026-11-18, was 4) `card` is destroyed right now
 * through the shared Shop destroy (`destroyMinionInShop`, default options): a real death, so its Echo fires and every
 * death watcher hears it, and a Rise / Rebirth / Open Grave brings it back exactly as any other Shop destroy would. No
 * copy is resummoned. The use gains `gold` immediately.
 */
export function ancientShopReclaim(state: RunState, card: BoardCard): void {
  const e = effectOf(state, 'reclaimInShop');
  if (!e) return;
  if (!state.board.includes(card)) return;
  destroyMinionInShop(makeContext(state), card);
  gainGold(state, e.gold);
}

/** GENESIS: after Reclaim marks `card`, a plain copy (the printed card, never gilded) goes to hand, locked for `turns`
 *  turns (`lockedUntilWave`: unplayable this turn and the next `turns - 1`). Hand full: no copy (never onto the board). */
export function ancientAfterReclaimMark(state: RunState, card: BoardCard): void {
  const e = effectOf(state, 'reclaimCopyLocked');
  if (!e) return;
  const def = CARD_INDEX[card.cardId];
  if (!def || def.spell || !canCopy(def.id) || state.hand.length >= handCap(state)) return;
  const copy = grantMinionToHandOrBoard(state, def, false);
  if (state.hand.includes(copy)) copy.lockedUntilWave = state.wave + e.turns;
}

// ── Robin (Spoils) hooks ─────────────────────────────────────────────────────────────────────────────────────
/** ROBIN × DEATH: Spoils counts (sales) this turn. */
export function robinSpoilsThisTurn(state: Pick<RunState, 'ancientsEnabled' | 'ancients' | 'wave'>): number {
  const sp = state.ancientsEnabled ? state.ancients?.robinSpoils : undefined;
  return sp && sp.wave === state.wave ? sp.n : 0;
}

/** ROBIN × DEATH, Shop half: a friendly minion was summoned (`fire`'s `onSummon`: a play from hand, a token summon). It
 *  gains +a/+h for every Spoils count this turn, permanently. */
export function ancientOnShopSummon(state: RunState, minion: BoardCard): void {
  countHeroQuest(state, 'summonMinions', 1); // TOBIN × GENESIS
  // RAYSE × FORTUNE: +attack per Gold spent this turn, permanently (a Shop summon).
  const rf = live(state) ? effectOf(state, 'summonGainPerGoldSpent') : undefined;
  const spent = countedGoldSpentThisTurn(state); // counted Gold (Big Spender)
  if (rf && spent > 0 && state.board.includes(minion)) { procAncient(state); captureBuffFx(state, undefined, 'spell', () => addBuff(minion, ANCIENTS.fortune.name, rf.attack * spent, 0)); } // RAYSE × FORTUNE fires (R-FX-ANCIENT-PROC-01)
}

/**
 * ROBIN: a minion was sold (recruit's `bankSpoils`, called by EVERY sale path: the manual sale and the spell sales). The
 * caller has already removed `sold`. `spoils`: the seller has the Spoils power (a Spoils count was banked). Ticks the
 * per-turn Spoils count, then runs the picked sale pairing (Fortune / War / Genesis / Bonds), in real time.
 */
export function ancientOnRobinSale(state: RunState, sold: BoardCard, spoils: boolean): void {
  const a = live(state);
  if (!a) return;
  if (spoils) a.robinSpoils = { wave: state.wave, n: robinSpoilsThisTurn(state) + 1 };
  const fr = effectOf(state, 'sellsGrantFreeRefresh');
  if (fr) {
    a.robinSales = (a.robinSales ?? 0) + 1;
    if (a.robinSales >= Math.max(1, fr.every)) { a.robinSales = 0; state.freeRolls += 1; procAncient(state); } // ROBIN × FORTUNE fires (R-FX-ANCIENT-PROC-01)
  }
  const war = effectOf(state, 'saleBuffsLeftmost');
  const left = state.board[0];
  if (war && left) procAncient(state); // ROBIN × WAR fires (R-FX-ANCIENT-PROC-01)
  if (war && left) captureBuffFx(state, undefined, 'spell', () => addBuff(left, ANCIENTS.war.name, war.attack, war.health));
  const gc = effectOf(state, 'sellsGetCopy');
  if (gc) {
    const win = [...(a.robinWindow ?? []), sold.cardId];
    const copyable = win.filter(canCopy);
    if (win.length >= Math.max(1, gc.every)) {
      const rng = makeRng(state.rngCursor);
      const pick = copyable[rng.int(Math.max(1, copyable.length))] ?? '';
      state.rngCursor = rng.state();
      a.robinWindow = [];
      const def = CARD_INDEX[pick];
      if (def && !def.spell) { procAncient(state); grantMinionToHandOrBoard(state, def, false); } // ROBIN × GENESIS fires (R-FX-ANCIENT-PROC-01)
    } else a.robinWindow = win;
  }
  if (effectOf(state, 'saleDiscountsTribe')) {
    const cur = a.robinBonds ?? [];
    const add = robinTribesOf(CARD_INDEX[sold.cardId]).filter((m) => !cur.includes(m));
    if (add.length > 0) { a.robinBonds = [...cur, ...add]; procAncient(state); } // ROBIN × BONDS fires: a new type is marked (R-FX-ANCIENT-PROC-01)
  }
}

/** ROBIN × BONDS: the marks a sold minion makes: `'all'` for an All-types minion, else its real type(s); a minion with
 *  no type (neutral) marks nothing. */
function robinTribesOf(def: CardDef | undefined): (Tribe | 'all')[] {
  if (!def) return [];
  if (def.universalTribe) return ['all'];
  return [def.tribe, def.tribe2].filter((t): t is Tribe => !!t && t !== 'neutral');
}

/** ROBIN × BONDS: the index of the first mark a minion of `def` would spend (-1 = none). An All-types minion matches any
 *  mark; an `'all'` mark matches any typed minion. A neutral minion matches nothing. */
function robinBondsMatch(state: Pick<RunState, 'ancientsEnabled' | 'ancients'>, def: CardDef | undefined): number {
  const marks = state.ancientsEnabled ? state.ancients?.robinBonds : undefined;
  if (!marks?.length || !def || def.spell || def.ruby) return -1;
  const typed = !!def.universalTribe || (!!def.tribe && def.tribe !== 'neutral') || (!!def.tribe2 && def.tribe2 !== 'neutral');
  if (!typed) return -1;
  return marks.findIndex((m) => m === 'all' || !!def.universalTribe || def.tribe === m || def.tribe2 === m);
}

/** ROBIN × BONDS: the set price a Shop minion buys at right now (undefined = no matching mark, or Bonds is not live). */
export function ancientRobinBondsPrice(state: RunState, cardId: string): number | undefined {
  const e = live(state) ? effectOf(state, 'saleDiscountsTribe') : undefined;
  if (!e || robinBondsMatch(state, CARD_INDEX[cardId]) < 0) return undefined;
  return e.price;
}

/** ROBIN × BONDS: a minion was bought; spend the mark it matched (nothing when none matched). */
export function ancientSpendRobinBonds(state: RunState, cardId: string): void {
  const a = live(state);
  if (!a?.robinBonds || !effectOf(state, 'saleDiscountsTribe')) return;
  const i = robinBondsMatch(state, CARD_INDEX[cardId]);
  if (i < 0) return;
  const next = [...a.robinBonds];
  next.splice(i, 1);
  a.robinBonds = next;
}

function robinBondsText(state: RunState): string {
  const marks = live(state)?.robinBonds ?? [];
  if (marks.length === 0) return '';
  const name = (m: Tribe | 'all'): string => (m === 'all' ? 'Any type' : `${m.charAt(0).toUpperCase()}${m.slice(1)}`);
  return ` Ready: **${marks.map(name).join(', ')}**.`;
}

/** ROBIN × TIME: is the End-of-Turn max Gold grant live (the `ancientRobinMaxGold` recurring entry)? */
export function ancientRobinMaxGoldLive(state: RunState): boolean {
  return !!live(state) && !!effectOf(state, 'eotMaxGold');
}

/** ROBIN × TIME: End of Turn, +gold max Gold, permanently (`maxGoldBonus`: above the natural cap, no ceiling). */
export function ancientRunRobinMaxGold(state: RunState): void {
  const a = live(state);
  const e = effectOf(state, 'eotMaxGold');
  if (!a || !e || e.gold <= 0) return;
  state.maxGoldBonus = (state.maxGoldBonus ?? 0) + e.gold;
  a.robinMaxGold = (a.robinMaxGold ?? 0) + e.gold;
}

// ── Re-Pete (Second Hand) hooks ──────────────────────────────────────────────────────────────────────────────
/** The Second Hand cadence: it triggers at the end of every Nth turn (3 natively; Time makes it 2). */
export function ancientSecondHandEvery(state: RunState): number {
  const e = live(state) ? effectOf(state, 'secondHandEvery') : undefined;
  return e ? Math.max(1, e.turns) : 3;
}

/** Does Second Hand fire at the End of THIS turn (`state.wave`)? The reducer's End-of-Turn tail reads exactly this. */
export function ancientSecondHandDue(state: RunState): boolean {
  return state.wave % ancientSecondHandEvery(state) === 0;
}

/**
 * THE ONE Second Hand countdown (R-ANCREPETE-07). Every surface reads it: the portrait badge ("now" / "Nt"), the Time
 * tooltip's "Next: ...", and the armed glow. In the Shop the turn's End of Turn is still ahead, so a due turn is "now".
 * Once the turn has ended (the fight, its replay, the end screen; `wave` only advances when you leave the fight) this
 * turn's trigger is spent, so the count runs from the next turn.
 */
export function ancientSecondHandCountdown(state: RunState): { every: number; nextTurn: number; turnsLeft: number; dueThisTurn: boolean; badge: string } {
  const every = ancientSecondHandEvery(state);
  const wave = Math.max(1, state.wave);
  const from = state.phase === 'recruit' ? wave : wave + 1;
  const nextTurn = Math.ceil(from / every) * every;
  const turnsLeft = nextTurn - wave;
  const dueThisTurn = turnsLeft === 0;
  return { every, nextTurn, turnsLeft, dueThisTurn, badge: dueThisTurn ? 'now' : `${turnsLeft}t` };
}

/** RE-PETE × TIME: the tooltip's "Next: ..." off the same countdown as the badge ("this turn" exactly when it reads "now"). */
function ancientSecondHandNextText(state: RunState): string {
  const c = ancientSecondHandCountdown(state);
  return c.dueThisTurn ? 'end of **this** turn' : `turn **${c.nextTurn}**`;
}

/** What Second Hand copies: the left-most HAND card (a spell included). Empty = nothing to copy. */
export function ancientSecondHandSources(state: RunState): BoardCard[] {
  return state.hand[0] ? [state.hand[0]] : [];
}

/** RE-PETE × GENESIS: is Second Hand making EXACT copies (the caller uses `ancientSecondHandExactCopy`)? */
export function ancientSecondHandIsExact(state: RunState): boolean {
  return !!live(state) && !!effectOf(state, 'secondHandExact');
}

/** RE-PETE × GENESIS: an EXACT copy (current stats, buffs, keywords, gilding) of `src` to hand. Hand full: none. */
export function ancientSecondHandExactCopy(state: RunState, src: BoardCard): BoardCard | undefined {
  if (!canCopy(src.cardId) || state.hand.length >= handCap(state)) return undefined;
  const copy = exactBoardCopy(state, src);
  state.hand.push(copy);
  return copy;
}

/**
 * RE-PETE × BONDS (owner 2026-11-16): a Discover pick was just TAKEN (the reducer's `takeDiscoverPick`, every Discover:
 * Shop, End of Turn, the after-combat grant). Your spells improve by +a/+h (`spellBonus`, the spell-power channel).
 */
export function ancientOnDiscoverAny(state: RunState): void {
  const a = live(state);
  const e = a ? effectOf(state, 'discoverImprovesSpells') : undefined;
  if (!a || !e) return;
  procAncient(state); // RE-PETE × BONDS fires (R-FX-ANCIENT-PROC-01)
  state.spellBonus ??= { attack: 0, health: 0 };
  state.spellBonus.attack += e.attack;
  state.spellBonus.health += e.health;
  spellPowerBy(state, HERO_FX_ANCHOR);
  const g = a.repeteBondsGain ?? { attack: 0, health: 0 };
  a.repeteBondsGain = { attack: g.attack + e.attack, health: g.health + e.health };
}

/** RE-PETE × WAR (owner 2026-11-16): `played` was just played from hand. When you control ANOTHER minion of the same card
 *  (board only), your other minions gain +a/+h, permanently, one lump from the hero-power button. */
function repeteOnPlay(state: RunState, played: BoardCard): void {
  const e = live(state) ? effectOf(state, 'duplicatePlayBuffsOthers') : undefined;
  if (!e || !state.board.some((c) => c !== played && c.cardId === played.cardId)) return;
  const others = state.board.filter((c) => c !== played);
  procAncient(state); // RE-PETE × WAR fires (R-FX-ANCIENT-PROC-01)
  powerBuff(state, () => { for (const c of others) addBuff(c, ANCIENTS.war.name, e.attack, e.health); });
}

/**
 * A card was bought: the reducer's post-buy block, which every successful buy walks (a Shop minion, a held minion, the
 * spell slot, a spell in the minion row, the Starform). `cardId` = what was bought; `starform` = it was the Starform
 * (no body); `body` = the bought minion as it stands now (undefined for a spell, the Starform, or a body a triple
 * already consumed).
 * RE-PETE × FORTUNE: the running count; every `every`th buy opens a Discover of those cards (spells offered too, owner
 * 2026-10-02; up to 3 distinct ids, the pool Discover's draw), the pick locked in hand for `turns` turns.
 */
export function ancientOnBuy(state: RunState, cardId: string, starform: boolean, body: BoardCard | undefined, from: AncientBuyFrom = {}): void {
  const a = live(state);
  if (!a) return;
  countHeroQuest(state, 'buyCards', 1); // TOBIN × DEATH: every buy, spells included
  { const d = CARD_INDEX[cardId]; if (d && !starform && !d.spell && !d.ruby) countHeroQuest(state, 'buyMinions', 1); } // TOBIN × TIME
  batchCOnBuy(state, a, cardId, from); // MEMBRANCE × GENESIS / BONDS
  const rd = effectOf(state, 'buysDiscoverLocked');
  if (rd) {
    const win = [...(a.repeteBuys ?? []), cardId];
    if (win.length >= Math.max(1, rd.every)) {
      a.repeteBuys = [];
      // The Starform is a buy (it counts) but no card: it is never offered.
      const ids = [...new Set(win)].filter((id) => id !== STARFORM_ID);
      procAncient(state); // RE-PETE × FORTUNE fires (R-FX-ANCIENT-PROC-01)
      queueDiscover(state, { kind: 'pool', ids, spells: true, lockWave: state.wave + Math.max(1, rd.turns) });
    } else a.repeteBuys = win;
  }
  batchAOnBuy(state, a, cardId, starform, body); // FLINT / JUGGLER (before Gorr's tick: it reads the buys BEFORE this one)
  rosslerOnBuy(state, cardId, starform); // ROSSLER × FORTUNE (before Gorr's tick: it reads "first this turn" BEFORE this buy)
  gorrOnBuy(state, a, cardId, starform, body);
}

// ── Gorr (Four Peat) hooks ───────────────────────────────────────────────────────────────────────────────────
/** GORR: the bodied minions bought on `wave` (cardIds, in buy order). */
export function gorrBuysOn(state: RunState, wave: number): string[] {
  return live(state)?.gorrBuys?.find((b) => b.wave === wave)?.ids ?? [];
}

/** GORR: minions bought this turn (the Starform included). */
function gorrMinionBuysThisTurn(state: RunState): number {
  const m = live(state)?.gorrMinionBuys;
  return m && m.wave === state.wave ? m.n : 0;
}

/** GORR × FORTUNE / GENESIS: is the next minion buy "the first this turn"? Counted since the pairing was gained, so a
 *  mid-turn pick pays on the next buy (R-ANCFIX-11). */
function gorrFirstOpen(state: RunState): boolean {
  return sincePairing(state, 'minionBuys', gorrMinionBuysThisTurn(state)) === 0;
}

/** GORR: a plain copy of `cardId` to hand (the pool body with run-wide card buffs). Hand full, or not a minion: none. */
function gorrCopyToHand(state: RunState, cardId: string): BoardCard | undefined {
  const def = CARD_INDEX[cardId];
  if (!def || def.spell || !canCopy(cardId) || state.hand.length >= handCap(state)) return undefined;
  return grantMinionToHandOrBoard(state, def, false);
}

/** A random element of `ids` off the run cursor (undefined when empty). */
function pickId(state: RunState, ids: readonly string[]): string | undefined {
  if (ids.length === 0) return undefined;
  const rng = makeRng(state.rngCursor);
  const id = ids[rng.int(ids.length)];
  state.rngCursor = rng.state();
  return id;
}

/** GORR: the per-buy bookkeeping (always, while Ancients are on) and the buy-keyed pairings (Genesis, Bonds). */
function gorrOnBuy(state: RunState, a: AncientsState, cardId: string, starform: boolean, body: BoardCard | undefined): void {
  const def = CARD_INDEX[cardId];
  const minion = !!def && !def.spell && !def.ruby;
  if (minion) {
    const first = gorrFirstOpen(state);
    a.gorrMinionBuys = { wave: state.wave, n: gorrMinionBuysThisTurn(state) + 1 };
    if (!starform) {
      const cur = gorrBuysOn(state, state.wave);
      a.gorrBuys = [...(a.gorrBuys ?? []).filter((b) => b.wave === state.wave - 1), { wave: state.wave, ids: [...cur, cardId] }];
    }
    // GENESIS: the first minion bought each turn also gives a plain copy (the Starform has no body to copy).
    if (first && !starform && effectOf(state, 'firstBuyExtraCopy') && gorrCopyToHand(state, cardId)) procAncient(state); // GORR × GENESIS fires (R-FX-ANCIENT-PROC-01)
  }
  // BONDS: every `every`th card bought (any card) pays the minions among them, wherever they are now.
  const gb = effectOf(state, 'buysBuffImproves');
  if (gb) {
    const win = [...(a.gorrBondsWindow ?? []), body ? body.uid : null];
    if (win.length < Math.max(1, gb.every)) { a.gorrBondsWindow = win; return; }
    a.gorrBondsWindow = [];
    procAncient(state); // GORR × BONDS fires (R-FX-ANCIENT-PROC-01)
    const x = a.gorrBondsGain ?? gb.amount;
    const targets = win.map((uid) => (uid ? state.board.find((c) => c.uid === uid) ?? state.hand.find((c) => c.uid === uid) : undefined))
      .filter((c): c is BoardCard => !!c);
    if (targets.length > 0 && x > 0) captureBuffFx(state, undefined, 'spell', () => { for (const c of targets) addBuff(c, ANCIENTS.bonds.name, x, x); });
    a.gorrBondsGain = x + gb.amount;
  }
}

/** GORR × FORTUNE: is the next minion buy free (Fortune picked, no minion bought yet this turn)? `offerBuyPrice` folds it
 *  into its `freeBuy` (still subject to the shared one-freebie-per-turn marker). */
export function ancientGorrFirstFree(state: RunState): boolean {
  return !!live(state) && !!effectOf(state, 'firstMinionFree') && gorrFirstOpen(state);
}

/** GORR × DEATH: friendly deaths still needed for the next copy (the carried count plus `deaths` so far in the fight on
 *  screen). Null when Death is not picked. */
export function ancientGorrAvengeLeft(state: RunState, deaths = 0): number | null {
  const e = live(state) ? effectOf(state, 'avengeCopyLastTurnBuy') : undefined;
  if (!e) return null;
  const every = Math.max(1, e.every);
  return every - (((live(state)?.gorrDeaths ?? 0) + Math.max(0, deaths)) % every);
}

/** GORR × DEATH, Shop half: a friendly minion died in the Shop (`fireOnFriendDeath`, every Shop death path once). The
 *  running count ticks; each `every`th death gets a plain copy of a random minion bought last turn. */
export function ancientGorrShopDeath(state: RunState): void {
  const a = live(state);
  const e = a ? effectOf(state, 'avengeCopyLastTurnBuy') : undefined;
  if (!a || !e) return;
  a.gorrDeaths = ((a.gorrDeaths ?? 0) + 1) % Math.max(1, e.every);
  if (a.gorrDeaths !== 0) return;
  const id = pickId(state, gorrBuysOn(state, state.wave - 1));
  if (id && gorrCopyToHand(state, id)) procAncient(state); // GORR × DEATH fires (R-FX-ANCIENT-PROC-01)
}

/** GORR × TIME: is the End-of-Turn copy live (the `ancientGorrEotCopy` recurring entry)? */
export function ancientGorrEotCopyLive(state: RunState): boolean {
  return !!live(state) && (!!effectOf(state, 'eotCopyThisTurnBuy') || !!effectOf(state, 'eotRefreshTopTribeFreeze'));
}

/** GORR × TIME: End of Turn, a plain copy of a random minion bought this turn (none bought: nothing). */
export function ancientRunGorrEotCopy(state: RunState): void {
  if (!ancientGorrEotCopyLive(state)) return;
  // ANCIENT PASS 2 × Gorr × Time (owner 2026-11-16): "End of Turn, refresh the Shop with your most common type and freeze
  // it." The Grand Larceny refresh tail (the roll, the Enchanted roll, the refresh watchers), narrowed through Frank ×
  // Genesis' `rollTribe` channel (no type on the board: an ordinary refresh), then the Shop is frozen for next turn.
  if (effectOf(state, 'eotRefreshTopTribeFreeze')) {
    const a = live(state)!;
    const tribe = dominantBoardTribe(state);
    a.rollTribe = tribe ?? undefined;
    try { rollShop(state); } finally { a.rollTribe = undefined; }
    rollCiaEnchants(state);
    applyShopRefreshed(state);
    ancientOnEffectRefresh(state); // "refresh the Shop": a Refresh (R-ANCSYS-03)
    state.frozen = true;
    return;
  }
  const id = pickId(state, gorrBuysOn(state, state.wave));
  if (id) gorrCopyToHand(state, id);
}

// ── Braum (Investment) hooks ─────────────────────────────────────────────────────────────────────────────────
/**
 * BRAUM: "a random Gilded minion", Investment's own payout: a random buyable minion up to your Shop tier (seeded off the
 * run cursor), conjured to hand and gilded. Returns false when nothing landed (a full hand, an empty pool).
 */
export function bramGildedPayout(state: RunState): boolean {
  if (state.hand.length >= handCap(state)) return false;
  const pool = poolOf(state).buyable.filter((c) => !c.spell && !c.ruby && c.tier <= state.tier);
  if (pool.length === 0) return false;
  const rng = makeRng(state.rngCursor);
  const pick = pool[rng.int(pool.length)]!;
  state.rngCursor = rng.state();
  const before = state.hand.length;
  conjureToHand(state, [pick], 1);
  if (state.hand.length === before) return false;
  gildMinion(state.hand[state.hand.length - 1]!, state);
  return true;
}

/** BRAUM × DEATH: Investment is passive (its half is the death count). */
export function ancientInvestmentPassive(state: RunState): boolean {
  return !!live(state) && !!effectOf(state, 'deathsGetGildedMinion');
}

/** BRAUM × DEATH: friendly deaths still needed for the next payout (the carried count plus `deaths` so far in the fight
 *  on screen). Null when Death is not picked. */
export function ancientBramDeathsLeft(state: RunState, deaths = 0): number | null {
  const e = live(state) ? effectOf(state, 'deathsGetGildedMinion') : undefined;
  if (!e) return null;
  const every = Math.max(1, e.every);
  return every - (((live(state)?.bramDeaths ?? 0) + Math.max(0, deaths)) % every);
}

/** BRAUM × DEATH, Shop half: a friendly minion died in the Shop (`fireOnFriendDeath`, every Shop death path once). The
 *  running count ticks; every `every`th death pays a random Gilded minion (a full hand: none, the count still resets). */
export function ancientBramShopDeath(state: RunState): void {
  const a = live(state);
  const e = a ? effectOf(state, 'deathsGetGildedMinion') : undefined;
  if (!a || !e) return;
  a.bramDeaths = ((a.bramDeaths ?? 0) + 1) % Math.max(1, e.every);
  if (a.bramDeaths === 0) { procAncient(state); bramGildedPayout(state); }
}

/** BRAUM × FORTUNE: a Triple Reward was just GOT (`grantGoldenDiscover`, after the card landed): gain the Gold now. */
export function ancientOnTripleReward(state: RunState): void {
  const a = live(state);
  const e = a ? effectOf(state, 'tripleRewardGold') : undefined;
  if (!a || !e || e.gold <= 0) return;
  procAncient(state); // Braum / Gildmaster × Fortune fired (R-FX-ANCIENT-PROC-01)
  gainGold(state, e.gold);
  a.bramTripleGold = (a.bramTripleGold ?? 0) + e.gold;
}

/** BRAUM × GENESIS: Investment's payout is a Discover instead. */
export function ancientInvestmentDiscovers(state: RunState): boolean {
  return !!live(state) && !!effectOf(state, 'investmentDiscoverCurrentTier');
}

/** BRAUM × GENESIS: open the payout Discover: a Gilded minion of exactly your Shop tier. False when it could not open. */
export function ancientRunInvestmentGenesis(state: RunState): boolean {
  queueDiscover(state, { kind: 'minion', tier: state.tier, exactTier: state.tier, golden: true });
  return !!state.discover;
}

/** BRAUM × TIME: Investment is replaced by its Discover. */
export function ancientInvestmentTime(state: RunState): boolean {
  return !!live(state) && !!effectOf(state, 'investmentDiscoverTierCopies');
}

/**
 * BRAUM × TIME: the replaced Investment: Discover a minion of the pairing's tier and remember that the next pick is
 * Time's (the hero power never fires while a modal is open, so the Discover opens at once and its pick is the next one).
 * False (no charge) on a full hand or when the Discover could not open.
 */
export function ancientRunInvestmentTime(state: RunState): boolean {
  const a = live(state);
  const e = a ? effectOf(state, 'investmentDiscoverTierCopies') : undefined;
  if (!a || !e || state.hand.length >= handCap(state)) return false;
  queueDiscover(state, { kind: 'minion', tier: e.tier, exactTier: e.tier });
  if (!state.discover) return false;
  a.bramTimePending = true;
  return true;
}

/** A Discover pick resolved (`takeDiscoverPick`). BRAUM × TIME: Investment's pick becomes the minion copied each Start
 *  of Turn (recorded even when a full hand forfeits the pick itself). */
export function ancientOnDiscoverPick(state: RunState, cardId: string): AncientDiscoverTag | undefined {
  const a = live(state);
  if (!a) return undefined;
  // The open Discover's Ancient origin is CONSUMED by this pick (a forfeit to a full hand included), and handed to the
  // caller for `ancientOnDiscoverTaken`.
  const tag = a.discoverTag;
  a.discoverTag = undefined;
  // DISCO DAN: a Setlist pick (a tier-locked Discover of his own power, never an Ancient's) is recorded by card.
  if (!tag && state.discoverLockTier && hasPower(state, 'discoLock')) {
    (a.discoSetlist ??= []).push(cardId);
    discoAfterSetlistPick(state, a, cardId);
  }
  if (a.bramTimePending) {
    a.bramTimePending = undefined;
    a.bramTimeCardId = cardId;
  }
  return tag;
}

/** BRAUM × TIME: Start of Turn, a plain copy of Investment's Discovered minion to hand, its own beat (R-SOT-BEAT-01). */
function bramStartOfTurn(state: RunState): void {
  const a = live(state);
  if (!a || !effectOf(state, 'investmentDiscoverTierCopies') || !a.bramTimeCardId) return;
  const def = CARD_INDEX[a.bramTimeCardId];
  if (!def || def.spell || state.hand.length >= handCap(state)) return;
  recordSotBeat(state, { kind: 'hero', id: state.heroId, label: ANCIENTS.time.name }, () => {
    grantMinionToHandOrBoard(state, def, false);
  });
}

/** A minion was PLAYED from hand (`ancientOnPlay`). BRAUM: a Gilded play ticks War's count (always, while Ancients are
 *  on); BONDS gives every board minion, the played one included, +a/+h, permanently, from the hero-power button. */
function bramOnPlay(state: RunState, played: BoardCard): void {
  const a = live(state);
  if (!a || !played.golden) return;
  a.bramGildedPlays = (a.bramGildedPlays ?? 0) + 1;
  const e = effectOf(state, 'gildedPlayBuffsAll');
  if (!e || state.board.length === 0) return;
  const all = [...state.board];
  const from = state.recruitBuffFx.length;
  captureBuffFx(state, undefined, 'spell', () => { for (const c of all) addBuff(c, ANCIENTS.bonds.name, e.attack, e.health); });
  markHeroPowerGrants(state, from);
}

/** BRAUM: the combat halves (Death's running count, War's Start-of-Combat grant, frozen for the fight). */
function bramCombatMods(state: RunState): Partial<QuestCombatMods> {
  const out: Partial<QuestCombatMods> = {};
  const a = live(state);
  const d = effectOf(state, 'deathsGetGildedMinion');
  if (d) out.ancientBramDeaths = { every: d.every, tick: a?.bramDeaths ?? 0, label: ANCIENTS.death.name };
  const w = effectOf(state, 'socBuffPerGildedPlayed');
  const n = a?.bramGildedPlays ?? 0;
  if (w && n > 0) out.ancientSocBuffAll = { attack: w.attack * n, health: w.health * n, label: ANCIENTS.war.name, ...(w.permanent ? { permanent: true } : {}) };
  // BRAUM × BONDS (ancient pass 1): Start of Combat, the Neutral minions triple their stats for that combat.
  if (effectOf(state, 'socTripleNeutrals')) out.ancientTripleNeutrals = { label: ANCIENTS.bonds.name };
  return out;
}

/** BRAUM: fold the live values into the power text (see `AncientPairing.powerText`). */
function bramPowerText(state: RunState, text: string, combat: AncientPowerLive): string {
  const a = live(state);
  const w = effectOf(state, 'socBuffPerGildedPlayed');
  const n = a?.bramGildedPlays ?? 0;
  const timeName = a?.bramTimeCardId ? CARD_INDEX[a.bramTimeCardId]?.name : undefined;
  return text.replace('{bDeathLeft}', String(ancientBramDeathsLeft(state, combat.friendlyDeaths ?? 0) ?? 0))
    .replace('{bTripleGold}', String(a?.bramTripleGold ?? 0))
    .replace('{bGildPlays}', String(n)).replace('{bWarA}', String((w?.attack ?? 0) * n)).replace('{bWarH}', String((w?.health ?? 0) * n))
    .replace('{bTier}', String(state.tier))
    .replace('{bTimeCard}', timeName ? ` Copying: **${timeName}**.` : '');
}

/** BRAUM: the hero-power tally (StatusBar) while a pairing reshapes Investment: Death's count toward 16 (`deaths` = so far
 *  in the fight on screen), null for Time (no bank). Undefined = keep Investment's own `n/4` bank. */
export function ancientInvestmentTally(state: RunState, deaths = 0): string | null | undefined {
  if (!live(state)) return undefined;
  const d = effectOf(state, 'deathsGetGildedMinion');
  if (d) return `${Math.max(1, d.every) - (ancientBramDeathsLeft(state, deaths) ?? 0)}/${d.every}`;
  if (effectOf(state, 'investmentDiscoverTierCopies')) return null;
  return undefined;
}

// ── Ayse (Lucky Seat) hooks ──────────────────────────────────────────────────────────────────────────────────
/** AYSE × TIME: Enchanted cards bought this turn (0 on a new turn, or without Ancients). */
export function ayseBuysThisTurn(state: Pick<RunState, 'ancientsEnabled' | 'ancients' | 'wave'>): number {
  const b = state.ancientsEnabled ? state.ancients?.ayseBuys : undefined;
  return b && b.wave === state.wave ? b.n : 0;
}

/** AYSE × WAR: the live +X/+X the next Enchanted minion bought gains (0 unless War is picked). */
export function ancientAyseWarGain(state: RunState): number {
  const e = live(state) ? effectOf(state, 'enchantedBuyBuffImproves') : undefined;
  return e ? live(state)?.ayseWarGain ?? e.amount : 0;
}

/** AYSE × DEATH: does this card print an Echo? A Deathrattle factory (the shared `hasDeathrattle`, which skips the
 *  friend-death watchers that also sit on `onDeath`), or an Echo whose factory is named otherwise (Runesnout Archivist,
 *  Mossmemory Colossus, the Brewer, the Anvilshade): their printed `**Echo:**` is the rule. Spells never have one. */
function printsEcho(cardId: string): boolean {
  const def = CARD_INDEX[cardId];
  return !!def && !def.spell && !def.ruby && (hasDeathrattle(def) || /\*\*Echo:\*\*/.test(def.text ?? ''));
}

/**
 * AYSE × DEATH: every Shop offer with an Echo wears the Enchanted mark. Called at the reducer's every-action boundary
 * (the `sync*` block), so an offer that reaches the Shop by ANY path (a refresh, a Discover into the Shop, a Restock, a
 * frozen carry-over, the pick itself) is marked before the next action can buy it. Never touches the RNG: the per-card
 * enchant roll (`rollCiaEnchants`) still draws once per offer, so the stream is unchanged.
 */
export function ancientSyncEchoEnchants(state: RunState): void {
  if (!live(state) || !effectOf(state, 'echoAlwaysEnchanted')) return;
  for (const o of state.shop) if (!o.enchanted && !o.starform && printsEcho(o.cardId)) o.enchanted = true;
}

/** AYSE × FORTUNE: the set price an Enchanted MINION offer buys at (undefined = not Enchanted, or Fortune is not live).
 *  Folded into `offerBuyPrice`'s caps, so it never raises a price that is already lower. */
export function ancientEnchantedPrice(state: RunState, offer: { enchanted?: boolean }): number | undefined {
  if (!offer.enchanted || !live(state)) return undefined;
  return effectOf(state, 'enchantedCost')?.price;
}

/** AYSE × FORTUNE, spells: the EXTRA Gold cut an Enchanted spell offer takes so its printed cost is capped at the
 *  Fortune price before the regular spell discounts (`spellCostReduction`) come off. 0 when nothing applies. */
export function ancientEnchantedSpellCut(state: RunState, offer: { cardId: string; enchanted?: boolean } | null | undefined): number {
  // EMISSARY × FORTUNE: "Your first Shop Spell each turn is free." The whole printed cost comes off, through this same
  // cut, so both spell buy paths, the coins and the bots agree without another call site.
  if (offer && ancientFirstSpellFree(state, offer.cardId)) return CARD_INDEX[offer.cardId]?.cost ?? 0;
  const price = offer ? ancientEnchantedPrice(state, offer) : undefined;
  if (!offer || price === undefined) return 0;
  return Math.max(0, (CARD_INDEX[offer.cardId]?.cost ?? 0) - price);
}

/**
 * AYSE: an Enchanted card was bought (the reducer's post-buy block, every buy path once, after the bought card landed).
 * `cardId` = what was bought; `body` = the bought minion as it stands now (undefined for a spell, the Starform, or a
 * body that already left); `completed` = this buy was Lucky Seat's 3rd (its prize just paid); `reps` = how many times
 * Lucky Seat triggered on it (Rune of Wishbone: "Your Hero Power triggers twice").
 * Bookkeeping (always, while Ancients are on): the per-turn count (Time) and the cycle's purchases (Genesis).
 * WAR: the body gains the current +X/+X, then X improves. GENESIS / BONDS: on completion, once per trigger.
 */
export function ancientOnEnchantedBuy(state: RunState, cardId: string, body: BoardCard | undefined, completed: boolean, reps = 1): void {
  const a = live(state);
  if (!a) return;
  a.ayseBuys = { wave: state.wave, n: ayseBuysThisTurn(state) + 1 };
  const win = [...(a.ayseWindow ?? []), cardId];
  a.ayseWindow = completed ? [] : win;
  const war = effectOf(state, 'enchantedBuyBuffImproves');
  if (war && body) {
    const x = a.ayseWarGain ?? war.amount;
    if (x > 0) { procAncient(state); captureBuffFx(state, undefined, 'spell', () => addBuff(body, ANCIENTS.war.name, x, x)); } // Ayse × War fired (R-FX-ANCIENT-PROC-01)
    a.ayseWarGain = x + war.amount;
  }
  if (!completed) return;
  const triggers = Math.max(1, reps);
  if (effectOf(state, 'luckySeatCopyPurchased')) {
    // Minions only: a spell or the Starform has no body to copy. A random pick per trigger (seeded off the run cursor).
    const minions = win.filter((id) => { const d = CARD_INDEX[id]; return !!d && !d.spell && !d.ruby && id !== STARFORM_ID; });
    for (let r = 0; r < triggers && minions.length > 0; r++) {
      const def = CARD_INDEX[pickId(state, minions)!];
      if (def) { procAncient(state); grantMinionToHandOrBoard(state, def, false); } // Ayse × Genesis fired (R-FX-ANCIENT-PROC-01)
    }
  }
  const edges = effectOf(state, 'luckySeatBuffsEdges');
  if (edges) {
    for (let r = 0; r < triggers; r++) {
      const first = state.board[0];
      const last = state.board[state.board.length - 1];
      if (!first || !last) break;
      const targets = first === last ? [first] : [first, last];
      procAncient(state); // Ayse × Bonds fired (R-FX-ANCIENT-PROC-01)
      captureBuffFx(state, undefined, 'spell', () => { for (const c of targets) addBuff(c, ANCIENTS.bonds.name, edges.attack, edges.health); });
    }
  }
}

/** AYSE × TIME: is the End-of-Turn grant live (the `ancientAyseTime` recurring entry)? */
export function ancientAyseTimeLive(state: RunState): boolean {
  // FLINT × TIME rides the same virtual End-of-Turn entry (one itemized grant per counted buy, the same beat).
  return !!live(state) && (!!effectOf(state, 'eotBuffPerEnchantedBuy') || !!effectOf(state, 'eotBuffPerTribeBuy'));
}

/** AYSE × TIME: End of Turn, every board minion gains +a/+h per Enchanted card bought this turn, permanently. One
 *  `apply` step per card (the recurring runner's itemized "+x/+y per z" beat, owner ruling 2026-07-17). */
export function ancientRunAyseTime(state: RunState, apply: (run: () => void) => void): void {
  const flint = ancientAyseTimeLive(state) ? effectOf(state, 'eotBuffPerTribeBuy') : undefined;
  const e = flint ?? (ancientAyseTimeLive(state) ? effectOf(state, 'eotBuffPerEnchantedBuy') : undefined);
  const n = flint ? flintDwarfBuysThisTurn(state) : ayseBuysThisTurn(state);
  if (!e || n <= 0 || state.board.length === 0) return;
  const minions = [...state.board];
  for (let i = 0; i < n; i++) apply(() => { for (const c of minions) addBuff(c, ANCIENTS.time.name, e.attack, e.health); });
}

// ── Darah (Swap) hooks ───────────────────────────────────────────────────────────────────────────────────────
/** The `questTrigger` flag War's combat Pummel emits once per Swap charge (the replay + settle count them). */
export const ANCIENT_SWAP_CHARGE_FLAG = 'ancientSwapCharge';

/** DARAH × WAR: banked Swap charges (0 unless the pairing is live). */
export function ancientSwapCharges(state: Pick<RunState, 'ancientsEnabled' | 'ancients' | 'heroId'>): number {
  const s = state as RunState;
  return live(s) && effectOf(s, 'pummelSwapCharge') ? Math.max(0, live(s)?.darahCharges ?? 0) : 0;
}

/** DARAH × WAR: a Swap past the turn's own use spends one banked charge. */
export function ancientSpendSwapCharge(state: RunState): void {
  const a = live(state);
  if (a && (a.darahCharges ?? 0) > 0) a.darahCharges = a.darahCharges! - 1;
}

/**
 * DARAH × WAR: the Swaps available right now = the turn's own (while unspent) + the banked charges + `gained` (charges
 * gained so far in the fight on screen). Shown in the power's red uses badge (Frank's) only when it is 2 or more; null =
 * no badge (War not picked, or a single use needs none).
 */
export function ancientSwapUsesBadge(state: Pick<RunState, 'ancientsEnabled' | 'ancients' | 'heroId' | 'heroReady'>, gained = 0): number | null {
  if (!effectOf(state as RunState, 'pummelSwapCharge')) return null;
  const uses = (state.heroReady ? 1 : 0) + ancientSwapCharges(state) + Math.max(0, gained);
  return uses >= 2 ? uses : null;
}

/** DARAH × FORTUNE: the set buy-back price of this held offer (a minion Swap sent to the Shop), or undefined when the
 *  pairing does not reach it (the flat held price applies). Owner 2026-11-19: 2 Gold; back to 0 (free) 2026-12-06. */
export function ancientSwapBuyBackPrice(state: Pick<RunState, 'ancientsEnabled' | 'ancients' | 'heroId'>, offer: Pick<ShopCard, 'swapFree' | 'held'>): number | undefined {
  if (!offer.held || !offer.swapFree || !live(state as RunState)) return undefined;
  const e = effectOf(state as RunState, 'swapFree');
  return e ? Math.max(0, e.price) : undefined;
}

/**
 * Swap is about to resolve on `card` (the reducer's `displace` branch, before `swapWithTavern`). DEATH: a minion with an
 * Echo fires it now, through the Shop Echo ritual (multipliers, the Echo tally), while it is still on the board, so its
 * summons land beside it. A swap that then fails discards the whole action.
 */
export function ancientBeforeSwap(state: RunState, card: BoardCard): void {
  if (!live(state) || !effectOf(state, 'swapEchoFirst')) return;
  if (!state.board.includes(card) || !instanceEffects(card).some(isEchoEffect)) return;
  captureBuffFx(state, card, 'minion', () => fireShopEchoOf(state, card));
}

/**
 * Swap just resolved (`swapWithTavern` returned true): `swapFxBoardUid` is the minion it brought in, `swapFxShopUid` the
 * held offer carrying the friendly minion it sent away. TIME records the minion sent away (always, while Ancients are on);
 * BONDS gives each the other's stats (read before either gain); FORTUNE stamps the held offer free; GENESIS gives a plain
 * copy of the minion brought in.
 */
export function ancientAfterSwap(state: RunState): void {
  const a = live(state);
  if (!a) return;
  const incoming = state.board.find((c) => c.uid === state.swapFxBoardUid);
  const offer = state.shop.find((o) => o.uid === state.swapFxShopUid);
  const held = offer?.held;
  if (held) a.darahSwapped = { wave: state.wave, cardId: held.cardId };
  if (effectOf(state, 'swapExchangeStats') && incoming && held) {
    const inA = Math.max(0, incoming.attack), inH = Math.max(0, incoming.health);
    const outA = Math.max(0, held.attack), outH = Math.max(0, held.health);
    if (outA > 0 || outH > 0) captureBuffFx(state, undefined, 'spell', () => addBuff(incoming, ANCIENTS.bonds.name, outA, outH));
    if (inA > 0 || inH > 0) addBuff(held, ANCIENTS.bonds.name, inA, inH);
  }
  if (offer && held && effectOf(state, 'swapFree')) offer.swapFree = true;
  if (incoming && effectOf(state, 'swapCopyIncoming')) {
    const def = CARD_INDEX[incoming.cardId];
    if (def && !def.spell) grantMinionToHandOrBoard(state, def, false);
  }
}

/** DARAH × TIME: the minion Swap sent away this turn (its cardId), else undefined. */
function darahSwappedThisTurn(state: RunState): string | undefined {
  const sw = live(state)?.darahSwapped;
  return sw && sw.wave === state.wave ? sw.cardId : undefined;
}

/** DARAH × TIME: the live line the power prints (which minion End of Turn will copy). */
function darahSwappedText(state: RunState): string {
  if (!live(state) || !effectOf(state, 'eotCopySwapped')) return '';
  const id = darahSwappedThisTurn(state);
  return id ? ` This turn: **${CARD_INDEX[id]?.name ?? id}**.` : ' Nothing swapped this turn.';
}

/** DARAH × TIME: is the End-of-Turn entry live (the `ancientDarahEotCopy` recurring entry)? Since ancient pass 1 (owner
 *  2026-11-16) it casts Lasso (`eotCastSpell`); the older copy primitive (`eotCopySwapped`) still runs the same entry. */
export function ancientDarahEotCopyLive(state: RunState): boolean {
  return !!live(state) && (!!effectOf(state, 'eotCopySwapped') || !!effectOf(state, 'eotCastSpell'));
}

/** DARAH × TIME: Start of Turn (owner 2026-11-19). `sotCastSpell`: the same Lasso cast as End of Turn, from the hero
 *  power, recorded as its own Start-of-Turn beat (R-SOT-BEAT-01; the Ancient's label gives the proc burst). A full hand
 *  or an empty Shop: Lasso's own rule (nothing stolen, no beat). */
function darahStartOfTurn(state: RunState): void {
  const e = live(state) ? effectOf(state, 'sotCastSpell') : undefined;
  const spell = e ? CARD_INDEX[e.spellId] : undefined;
  if (!spell?.spell) return;
  recordSotBeat(state, { kind: 'hero', id: state.heroId, label: ANCIENTS.time.name }, () => castSpell(state, spell, undefined, 'hero'));
}

/** DARAH × TIME: End of Turn. `eotCastSpell`: cast the spell (Lasso) through the real Shop cast pipeline, from the hero
 *  power (an empty Shop: Lasso steals nothing). `eotCopySwapped`: a plain copy of the minion Swap sent away this turn. */
export function ancientRunDarahEotCopy(state: RunState): void {
  if (!ancientDarahEotCopyLive(state)) return;
  const cast = effectOf(state, 'eotCastSpell');
  if (cast) {
    const spell = CARD_INDEX[cast.spellId];
    if (spell?.spell) castSpell(state, spell, undefined, 'hero');
    return;
  }
  const id = darahSwappedThisTurn(state);
  if (id) gorrCopyToHand(state, id);
}

// ── Nadja (Goldspring) hooks ─────────────────────────────────────────────────────────────────────────────────
/** The `questTrigger` flag Death's combat Avenge emits once per fire (beside its `maxGold` event). */
export const ANCIENT_MAX_GOLD_AVENGE_FLAG = 'ancientMaxGoldAvenge';

/** NADJA: +`gold` max Gold, permanently (`maxGoldBonus`, Goldspring's own channel: above the natural 10, no cap), and the
 *  Death tally the power prints. `shopFx`: a Shop gain bumps the Gold pill's coin burst (Hunch Fortune's presentation
 *  counter; a combat gain already floated its `maxGold` event mid-fight). */
function nadjaGainMaxGold(state: RunState, a: AncientsState, gold: number, shopFx: boolean): void {
  if (gold <= 0) return;
  state.maxGoldBonus = (state.maxGoldBonus ?? 0) + gold;
  a.nadjaDeathGold = (a.nadjaDeathGold ?? 0) + gold;
  if (shopFx) a.bookGoldFxSeq = (a.bookGoldFxSeq ?? 0) + 1;
}

/** NADJA × DEATH: friendly deaths still needed for the next max Gold (the carried count plus `deaths` so far in the fight
 *  on screen). Null when Death is not picked. */
export function ancientNadjaAvengeLeft(state: RunState, deaths = 0): number | null {
  const e = live(state) ? effectOf(state, 'avengeMaxGold') : undefined;
  if (!e) return null;
  const every = Math.max(1, e.every);
  return every - (((live(state)?.nadjaDeaths ?? 0) + Math.max(0, deaths)) % every);
}

/** NADJA × DEATH: max Gold the Avenge has given, LIVE through a fight (R-REALTIME-01): the banked total plus what this
 *  fight's fires have already earned (`deaths` so far on screen, Rune of Fury's extra fires, the simulator's own rule). */
function nadjaDeathGoldLive(state: RunState, deaths: number): number {
  const a = live(state);
  const e = a ? effectOf(state, 'avengeMaxGold') : undefined;
  if (!a || !e) return 0;
  const every = Math.max(1, e.every);
  const crossed = Math.floor(((a.nadjaDeaths ?? 0) + Math.max(0, deaths)) / every);
  const fury = state.questFlags?.runeFury ? Math.max(1, state.flagCopies?.runeFury ?? 1) : 0;
  return (a.nadjaDeathGold ?? 0) + crossed * (1 + fury) * e.gold;
}

/** NADJA × DEATH, Shop half: a friendly minion died in the Shop (`fireOnFriendDeath`, every Shop death path once; a sale
 *  never). The running count ticks; every `every`th death gives +gold max Gold right then. */
export function ancientNadjaShopDeath(state: RunState): void {
  const a = live(state);
  const e = a ? effectOf(state, 'avengeMaxGold') : undefined;
  if (!a || !e) return;
  a.nadjaDeaths = ((a.nadjaDeaths ?? 0) + 1) % Math.max(1, e.every);
  if (a.nadjaDeaths === 0) { procAncient(state); nadjaGainMaxGold(state, a, e.gold, true); } // Nadja × Death fired (R-FX-ANCIENT-PROC-01)
}

/** NADJA × WAR: the Attack the Start-of-Combat Rally gives right now (+attack per Gold spent this turn; 0 when War is not
 *  picked or nothing was spent). In combat this is the Shop turn that just ended (the per-turn reset runs after it). */
export function ancientNadjaRallyAttack(state: RunState): number {
  const e = live(state) ? effectOf(state, 'socRallyPerGoldSpent') : undefined;
  return e ? e.attack * countedGoldSpentThisTurn(state) : 0;
}

/** NADJA × GENESIS: Goldspring fired `reps` times (the reducer's `gainMaxMana` branch, after the max Gold). Each fire also
 *  gets `count` random minions to hand: the run's pool, your Shop tier or lower, your types (Haven Drake's pick), through
 *  `conjureToHand` (the run cursor, the pool take, the `onGainCard` watchers). Hand full: none. */
export function ancientAfterGoldspring(state: RunState, reps: number): void {
  // ANCIENT PASS 2 × Nadja × Genesis (owner 2026-11-16): "Goldspring also gives a random Shop spell from any Tier." The
  // run's Shop-spell pool at every tier (`runSpells`), through `conjureToHand` (the run cursor, the `onGainCard` watchers).
  const sp = live(state) ? effectOf(state, 'goldspringGrantsSpell') : undefined;
  if (sp && sp.count > 0) {
    const spells = runSpells(state);
    if (spells.length > 0) conjureToHand(state, spells, sp.count * Math.max(1, reps));
  }
  const e = live(state) ? effectOf(state, 'goldspringGrantsMinion') : undefined;
  if (!e || e.count <= 0) return;
  const pool = poolOf(state).buyable.filter((c) => !c.spell && !c.ruby && c.tier <= state.tier && inRunTribes(c, state.tribes));
  conjureToHand(state, pool, e.count * Math.max(1, reps));
}

/** NADJA × BONDS: Gold was spent (the reducer's `spendGold`, every spend path once). One spend of 1+ Gold (never per Gold)
 *  gives `count` distinct random board minions +a/+h, permanently, seeded off the run cursor. Empty board: nothing. */
export function ancientOnSpendGold(state: RunState, amount: number): void {
  const e = live(state) && amount > 0 ? effectOf(state, 'spendGoldBuffsRandom') : undefined;
  if (!e || state.board.length === 0) return;
  const rng = makeRng(state.rngCursor);
  const picks = [...state.board];
  const chosen: BoardCard[] = [];
  for (let i = 0; i < e.count && picks.length > 0; i++) chosen.push(picks.splice(rng.int(picks.length), 1)[0]!);
  state.rngCursor = rng.state();
  procAncient(state); // Nadja × Bonds fired (R-FX-ANCIENT-PROC-01)
  captureBuffFx(state, undefined, 'spell', () => { for (const c of chosen) addBuff(c, ANCIENTS.bonds.name, e.attack, e.health); });
}

// ── Brackus (Summit) hooks ───────────────────────────────────────────────────────────────────────────────────
/** The `questTrigger` flag Death's combat Avenge emits once per fire (settle counts them to pay the hand and the Shop). */
export const ANCIENT_SUMMIT_AVENGE_FLAG = 'ancientSummitAvenge';

/** A Tier 7 MINION card (Gilded or not; never a spell or a Ruby). */
function isTier7(cardId: string): boolean {
  const d = CARD_INDEX[cardId];
  return !!d && !d.spell && !d.ruby && d.tier === 7;
}

/** BRACKUS × GENESIS: the Summit pick: a Tier 7 card carrying Summit's Gold lock, the hand first, then the board. */
function summitCard(state: RunState): BoardCard | undefined {
  return [...state.hand, ...state.board].find((c) => c.lockedUntilGoldSpent !== undefined && isTier7(c.cardId));
}

/** BRACKUS: the pick. GENESIS: a Summit pick still locked gains `addLock` on its lock and Gilds when it unlocks;
 *  otherwise the Gild lands after `after` more Gold. TIME: the countdown starts. */
function brackusOnPick(state: RunState, a: AncientsState): void {
  const gen = effectOf(state, 'summitGildTier7');
  if (gen) {
    const card = summitCard(state);
    const spent = countedGoldSpent(state); // counted Gold (Big Spender)
    if (card) { a.brackusSummitUid = card.uid; a.brackusSummitCardId = card.cardId; }
    if (card && state.hand.includes(card) && spent < card.lockedUntilGoldSpent!) {
      card.lockedUntilGoldSpent = card.lockedUntilGoldSpent! + gen.addLock;
      a.brackusLock = card.lockedUntilGoldSpent;
      a.brackusGildAt = card.lockedUntilGoldSpent;
    } else {
      a.brackusLock = card?.lockedUntilGoldSpent ?? SUMMIT_LOCK_GOLD;
      a.brackusGildAt = spent + gen.after;
    }
  }
  const time = effectOf(state, 'discoverTier7InTurns');
  if (time) a.brackusTimeWave = state.wave + Math.max(1, time.turns);
}

/** BRACKUS × DEATH: every minion of the effect's tiers (Tier 7 by default; Tiers 5 and 6 since ancient pass 1) on the
 *  board, in hand and in the Shop gains +a/+h, permanently. `skip` = board uids that are leaving (the dying body, the
 *  vacating slot); `board: false` leaves the board out (combat already paid it). */
function brackusBuffTier7(state: RunState, attack: number, health: number, opts: { board?: boolean; skip?: readonly (string | undefined)[] } = {}): void {
  const label = ANCIENTS.death.name;
  const tiers = effectOf(state, 'avengeBuffTier7')?.tiers ?? [7];
  const inTiers = (cardId: string): boolean => { const d = CARD_INDEX[cardId]; return !!d && !d.spell && !d.ruby && tiers.includes(d.tier); };
  const skip = new Set(opts.skip ?? []);
  const board = opts.board === false ? [] : state.board.filter((c) => !skip.has(c.uid));
  const bodies = [...board, ...state.hand].filter((c) => inTiers(c.cardId));
  if (bodies.length > 0) captureBuffFx(state, undefined, 'spell', () => { for (const c of bodies) addBuff(c, label, attack, health); });
  captureHeroStir(state, () => { for (const o of state.shop) if (!o.held && inTiers(o.cardId)) addOfferBuff(o, label, attack, health); });
}

/** BRACKUS × DEATH: friendly deaths still needed for the next fire (the carried count plus `deaths` so far in the fight
 *  on screen). Null when Death is not picked. */
export function ancientBrackusAvengeLeft(state: RunState, deaths = 0): number | null {
  const e = live(state) ? effectOf(state, 'avengeBuffTier7') : undefined;
  if (!e) return null;
  const every = Math.max(1, e.every);
  return every - (((live(state)?.brackusDeaths ?? 0) + Math.max(0, deaths)) % every);
}

/** BRACKUS × DEATH, Shop half: a friendly minion died in the Shop (`fireOnFriendDeath`, every Shop death path once; a
 *  sale never). The running count ticks; every `every`th death buffs every Tier 7 minion, right then. */
export function ancientBrackusShopDeath(state: RunState, dead: BoardCard): void {
  const a = live(state);
  const e = a ? effectOf(state, 'avengeBuffTier7') : undefined;
  if (!a || !e) return;
  a.brackusDeaths = ((a.brackusDeaths ?? 0) + 1) % Math.max(1, e.every);
  if (a.brackusDeaths === 0) { procAncient(state); brackusBuffTier7(state, e.attack, e.health, { skip: [dead.uid, state.vacatingUid] }); } // Brackus × Death fired (R-FX-ANCIENT-PROC-01)
}

/** BRACKUS × DEATH, settle: the fight's deaths join the running count. Its fires already buffed the living Tier 7
 *  bodies (carried home by `permaGain`); each one (a `questTrigger`) now pays the hand and the Shop. */
function brackusAfterCombat(state: RunState, a: AncientsState, result: CombatResult): void {
  const e = effectOf(state, 'avengeBuffTier7');
  if (!e) return;
  const fires = (result.events ?? []).filter((ev) => ev.type === 'questTrigger' && ev.side === 'player' && ev.flag === ANCIENT_SUMMIT_AVENGE_FLAG).length;
  if (fires > 0) brackusBuffTier7(state, e.attack * fires, e.health * fires, { board: false });
}

/** BRACKUS × FORTUNE: Gold still to spend for the next Discover. */
function brackusGoldLeft(state: RunState): number {
  const e = live(state) ? effectOf(state, 'goldSpentDiscoverTier7') : undefined;
  if (!e) return 0;
  const every = Math.max(1, e.every);
  return every - ((live(state)?.brackusGold ?? 0) % every);
}

/**
 * Gold was spent (the reducer's `spendGold`, the one chokepoint that moves `goldSpent`, so Summit's own lock reads the
 * same total). FORTUNE: the running count; every `every` Gold opens a Tier 7 Discover (a big spend can open several).
 * GENESIS: the Gild lands once `goldSpent` reaches `brackusGildAt`.
 */
export function ancientOnGoldSpent(state: RunState, amount: number): void {
  const a = live(state);
  if (!a || amount <= 0) return;
  cindyOnGoldSpent(state, a, amount); // CINDY × FORTUNE: every 40 Gold refreshes Golden Gratitude
  const f = effectOf(state, 'goldSpentDiscoverTier7');
  if (f) {
    const every = Math.max(1, f.every);
    let n = (a.brackusGold ?? 0) + amount;
    while (n >= every) { n -= every; procAncient(state); queueDiscover(state, { kind: 'minion', tier: 7, exactTier: 7 }); } // Brackus × Fortune fired, once per Discover (R-FX-ANCIENT-PROC-01)
    a.brackusGold = n;
  }
  if (a.brackusGildAt !== undefined && effectOf(state, 'summitGildTier7') && countedGoldSpent(state) >= a.brackusGildAt) {
    a.brackusGildAt = undefined;
    a.brackusGilded = true;
    procAncient(state); // Brackus × Genesis fired (R-FX-ANCIENT-PROC-01)
    brackusGild(state, a);
  }
}

/** BRACKUS × GENESIS: Gild "your Tier 7": the Summit pick when it is still yours and not Gilded, else your left-most
 *  non-Gilded Tier 7 (board, then hand). Holding no Tier 7 at all, a Gilded copy of the Summit pick (hand first, then
 *  the board). Holding only Gilded ones: nothing more. */
function brackusGild(state: RunState, a: AncientsState): void {
  const mine = [...state.board, ...state.hand];
  const target = mine.find((c) => c.uid === a.brackusSummitUid && !c.golden && isTier7(c.cardId))
    ?? mine.find((c) => !c.golden && isTier7(c.cardId));
  if (target) {
    captureBuffFx(state, undefined, 'spell', () => gildMinion(target, state));
    return;
  }
  const def = a.brackusSummitCardId ? CARD_INDEX[a.brackusSummitCardId] : undefined;
  if (def && !mine.some((c) => isTier7(c.cardId))) grantMinionToHandOrBoard(state, def, true);
}

/** BRACKUS × GENESIS: the live Gild sentence for the power text. */
function brackusGenesisText(state: RunState): string {
  const a = live(state);
  if (a?.brackusGilded) return 'Your Tier 7 is **Gilded**.';
  if (a?.brackusGildAt === undefined) return '';
  const left = Math.max(0, a.brackusGildAt - countedGoldSpent(state));
  const summit = summitCard(state);
  const pending = !!summit && summit.uid === a.brackusSummitUid && countedGoldSpent(state) < (summit.lockedUntilGoldSpent ?? 0);
  return pending
    ? `When it unlocks, it becomes **Gilded** (**${left}** Gold to go).`
    : `Your Tier 7 becomes **Gilded** after you spend **${left}** more Gold.`;
}

/** BRACKUS × WAR: the Tier 7 the Start-of-Combat copy would be made of right now (the left-most on the board). */
function brackusWarText(state: RunState): string {
  if (!live(state) || !effectOf(state, 'socCopyTier7')) return '';
  const src = state.board.find((c) => isTier7(c.cardId));
  return src ? ` Copies **${CARD_INDEX[src.cardId]?.name ?? src.cardId}**.` : ' No Tier 7 in your warband.';
}

/** BRACKUS × TIME: Start of Turn, the Tier 7 Discover opens on its own beat once its wave arrives (R-SOT-BEAT-01). */
function brackusStartOfTurn(state: RunState): void {
  const a = live(state);
  if (!a || a.brackusTimeWave === undefined || state.wave < a.brackusTimeWave || !effectOf(state, 'discoverTier7InTurns')) return;
  a.brackusTimeWave = undefined;
  a.brackusTimeDone = true;
  recordSotBeat(state, { kind: 'hero', id: state.heroId, label: ANCIENTS.time.name }, () => {
    queueDiscover(state, { kind: 'minion', tier: 7, exactTier: 7 });
  });
}

/** BRACKUS × TIME: the live countdown ("2 turns to go", "next turn", "done"). */
function brackusTimeText(state: RunState): string {
  const a = live(state);
  if (a?.brackusTimeDone) return 'done';
  if (a?.brackusTimeWave === undefined) return '';
  const left = Math.max(0, a.brackusTimeWave - state.wave);
  return left <= 1 ? '**next turn**' : `**${left}** turns to go`;
}

/** BRACKUS × BONDS: a card was PLAYED from hand (the reducer's `play` case, right after the cards-played meter: once per
 *  real play, minions, spells and Rubies alike). Your OTHER Tier 7 minions, board and hand, gain +a/+h per tier of the
 *  played card, permanently, in real time. */
export function ancientOnCardPlayed(state: RunState, played: BoardCard): void {
  const a = live(state);
  const e = a ? effectOf(state, 'playBuffsTier7PerTier') : undefined;
  const tier = CARD_INDEX[played.cardId]?.tier ?? 0;
  if (!a || !e || tier <= 0) return;
  const mates = [...state.board, ...state.hand].filter((c) => c.uid !== played.uid && isTier7(c.cardId));
  a.brackusBondsTotal = (a.brackusBondsTotal ?? 0) + tier * e.attack;
  if (mates.length === 0) return;
  captureBuffFx(state, undefined, 'spell', () => { for (const c of mates) addBuff(c, ANCIENTS.bonds.name, e.attack * tier, e.health * tier); });
}


// ── The 2026-10-09 batch: Rayse / Cassen / Drakko / Flash / Gildmaster ───────────────────────────────────────
/** RAYSE × DEATH: the Sprout token (a NEW 1/1 neutral minion; not the `sprout` spell). Its size comes from the run. */
export const RAYSE_SPROUT_ID = 'raysesprout';
/** DRAKKO: the card his Drumline grants ("Drakko"). */
export const DRAKKO_CARD_ID = 'drummer';
/** The `questTrigger` flags this batch's combat halves pulse (settle and the replay count them). */
export const ANCIENT_SPROUT_FLAG = 'ancientSprout';
export const ANCIENT_COMMISSION_FLAG = 'ancientCommissionAdvance';
export const ANCIENT_GILD_CHARGE_FLAG = 'ancientGildCharge';

/** Rune of Fury's extra combat fires of a hero Avenge (0 without the rune), the simulator's own rule. */
function furyExtra(state: RunState): number {
  return state.questFlags?.runeFury ? Math.max(1, state.flagCopies?.runeFury ?? 1) : 0;
}

/** This batch's hero Avenge, when one is picked: its N and the carried running count (Rayse 4, Cassen 7, Gildmaster 14). */
function heroAvengeOf(state: RunState): { every: number; tick: number } | undefined {
  const a = live(state);
  if (!a) return undefined;
  const r = effectOf(state, 'avengeSummonSprout');
  if (r) return { every: Math.max(1, r.every), tick: a.rayseDeaths ?? 0 };
  const c = effectOf(state, 'avengeAdvanceCommission');
  if (c) return { every: Math.max(1, c.every), tick: a.cassenDeaths ?? 0 };
  const g = effectOf(state, 'avengeGrantCard');
  if (g) return { every: Math.max(1, g.every), tick: a.gildDeaths ?? 0 };
  const k = effectOf(state, 'avengeAdvanceCrown');
  if (k) return { every: Math.max(1, k.every), tick: a.keshiDeaths ?? 0 };
  const b = batchBAvenge(state); // MERRIN / EMISSARY / EMERALD WARDEN × DEATH
  if (b) return { every: b, tick: a.batchBDeaths ?? 0 };
  return batchAAvengeOf(state); // RASCAL / GAMBLER / FLINT × DEATH
}

/** RAYSE / CASSEN / GILDMASTER × DEATH: friendly deaths still needed for the next fire (the carried count plus `deaths` so
 *  far in the fight on screen). Null when none of them is picked. Shares the hero power's Avenge disc. */
export function ancientHeroAvengeLeft(state: RunState, deaths = 0): number | null {
  const h = heroAvengeOf(state);
  if (!h) return null;
  return h.every - ((h.tick + Math.max(0, deaths)) % h.every);
}

/** The fires this batch's hero Avenge has made SO FAR in the fight on screen (Rune of Fury's extra fires included). */
function heroAvengeLiveFires(state: RunState, deaths: number): number {
  const h = heroAvengeOf(state);
  if (!h || deaths <= 0) return 0;
  return Math.floor((h.tick + deaths) / h.every) * (1 + (effectOf(state, 'avengeGrantCard')?.carry ? 0 : furyExtra(state)));
}

/**
 * A friendly minion died in the Shop (`fireOnFriendDeath`: every Shop death path once; a sale never). The running count
 * of whichever hero Avenge is picked ticks; every Nth death fires it right then.
 * RAYSE: a Sprout at the current size (then +1/+1). CASSEN: the commission lands a turn sooner (a now-due one pays at the
 * reducer's action boundary). GILDMASTER: a Goldcrafter to hand.
 */
export function ancientHeroAvengeShopDeath(state: RunState, dead: BoardCard): void {
  const a = live(state);
  if (!a) return;
  const r = effectOf(state, 'avengeSummonSprout');
  if (r) {
    a.rayseDeaths = ((a.rayseDeaths ?? 0) + 1) % Math.max(1, r.every);
    if (a.rayseDeaths === 0) { procAncient(state); rayseShopSprout(state, a, dead); } // RAYSE × DEATH fires (R-FX-ANCIENT-PROC-01)
  }
  const c = effectOf(state, 'avengeAdvanceCommission');
  if (c) {
    a.cassenDeaths = ((a.cassenDeaths ?? 0) + 1) % Math.max(1, c.every);
    if (a.cassenDeaths === 0) { procAncient(state); advanceCommission(state, 1); } // CASSEN × DEATH fires (R-FX-ANCIENT-PROC-01)
  }
  const g = effectOf(state, 'avengeGrantCard');
  if (g) {
    a.gildDeaths = ((a.gildDeaths ?? 0) + 1) % Math.max(1, g.every);
    const def = CARD_INDEX[g.cardId];
    // GILDMASTER / ROBIN / JUGGLER / FIBBSY × DEATH fires on the paying death (the combat half procs on pay too) (R-FX-ANCIENT-PROC-01)
    if (a.gildDeaths === 0 && def) procAncient(state);
    if (a.gildDeaths === 0 && def?.ruby) mintRubies(state, g.count ?? 1, def.id); // FIBBSY: Rubies are minted, never conjured (hand cap inside)
    else if (a.gildDeaths === 0 && def && state.hand.length < handCap(state)) conjureToHand(state, [def], g.count ?? 1);
  }
  // KESHI × DEATH: the Crown advances right then; a Crown that is now full pays at the reducer's action boundary
  // (`ancientCrownDueNow`), the Cassen shape.
  const k = effectOf(state, 'avengeAdvanceCrown');
  if (k) {
    a.keshiDeaths = ((a.keshiDeaths ?? 0) + 1) % Math.max(1, k.every);
    if (a.keshiDeaths === 0) { advanceCrown(state, k.points); procAncient(state); } // KESHI × DEATH fires (R-FX-ANCIENT-PROC-01)
  }
  batchBShopDeath(state, a); // MERRIN / EMISSARY / EMERALD WARDEN × DEATH: the Shop half of their running Avenge
  batchAShopDeath(state, a); // RASCAL / GAMBLER / FLINT × DEATH
  batchDShopDeath(state, a); // GUARDIAN / HARLAN × DEATH
  cindyShopDeath(state, a); // CINDY × DEATH: the Shop half of the running Avenge (15), the teammate's Goldcrafter
}

/** RAYSE × DEATH, Shop half: summon a Sprout at the current size onto the board (a Shop summon: `fireSummonBuffs`), then
 *  grow the size. No room (the dying body never holds a slot): an overflow, and the size still grows. */
function rayseShopSprout(state: RunState, a: AncientsState, dead: BoardCard): void {
  const n = Math.max(1, a.rayseSproutSize ?? 1);
  a.rayseSproutSize = n + 1;
  const def = CARD_INDEX[RAYSE_SPROUT_ID];
  if (!def) return;
  const standing = state.board.filter((c) => c.uid !== dead.uid && c.uid !== state.vacatingUid).length;
  if (standing >= CONFIG.boardMax) { fireSummonOverflow(state, { cardId: def.id }); return; }
  const card: BoardCard = { uid: `b${state.uidSeq++}`, cardId: def.id, tribe: def.tribe, attack: n, health: n, keywords: [...def.keywords], golden: false };
  state.board.push(card);
  fireSummonBuffs(state, card);
}

/** CASSEN × DEATH: the running commission lands `turns` sooner (nothing running: nothing). */
function advanceCommission(state: RunState, turns: number): void {
  if (!state.commission || turns <= 0) return;
  state.commission = { ...state.commission, dueWave: state.commission.dueWave - turns };
}

/** CASSEN × DEATH: a Shop Avenge has brought the running commission due NOW (the reducer's action boundary pays it at
 *  once). Only in the Shop: a combat advance lands at the next Shop's opening payout. */
export function ancientCommissionDueNow(state: RunState): boolean {
  return !!live(state) && !!effectOf(state, 'avengeAdvanceCommission') && state.phase === 'recruit'
    && !!state.commission && state.wave >= state.commission.dueWave;
}

/** CASSEN: how many turns a commission of `kind` takes (Time: next turn, every kind). */
export function commissionDelayOf(state: RunState, kind: CommissionKind): number {
  const t = live(state) ? effectOf(state, 'commissionDelay') : undefined;
  return t ? Math.max(1, t.turns) : COMMISSION_DELAY[kind];
}

/** CASSEN: a commission's printed line, with its LIVE delay (Time's "next turn" included). */
export function commissionLineOf(state: RunState, kind: CommissionKind): string {
  const d = commissionDelayOf(state, kind);
  if (d === COMMISSION_DELAY[kind]) return COMMISSION_TEXT[kind];
  return COMMISSION_TEXT[kind].replace(/In \*\*\d+ turns?\*\*/, `In **${d} turn${d === 1 ? '' : 's'}**`);
}

/** CASSEN × TIME (ancient pass 1, owner 2026-11-16): "Choose two commissions to be live at once." `open` = a first one
 *  is running and the second slot is free (Commission can be used again); `running` = the second slot's commission. */
export function ancientCommissionSecond(state: Pick<RunState, 'ancientsEnabled' | 'ancients' | 'heroId' | 'commission'>): { open: boolean; running?: Commission } {
  const a = live(state as RunState);
  if (!a || !effectOf(state as RunState, 'twoCommissions')) return { open: false };
  return { open: !!state.commission && !a.cassenSecond, ...(a.cassenSecond ? { running: a.cassenSecond } : {}) };
}

/** CASSEN × TIME: start `c` in the second slot (the reducer's Commission branch, when the first is running). */
export function ancientStartSecondCommission(state: RunState, c: Commission): boolean {
  const a = live(state);
  if (!a || !ancientCommissionSecond(state).open) return false;
  a.cassenSecond = c;
  return true;
}

/** CASSEN × TIME: the turn opens (after the first slot's own payout). A due second commission is handed back (cleared)
 *  for the caller to pay; one not yet due moves into the first slot when that one is free, so the slots never sit
 *  out of order. */
export function ancientTakeDueSecondCommission(state: RunState): Commission | undefined {
  const a = live(state);
  const c = a?.cassenSecond;
  if (!a || !c) return undefined;
  if (state.wave >= c.dueWave) { a.cassenSecond = undefined; return c; }
  if (!state.commission) { state.commission = c; a.cassenSecond = undefined; }
  return undefined;
}

/** CASSEN × BONDS: how many times a commission pays out. */
export function ancientCommissionReps(state: RunState): number {
  return live(state) && effectOf(state, 'commissionPaysTwice') ? 2 : 1;
}

/** CASSEN: one commission payout just resolved (`payCommission`). FORTUNE: free Refreshes; WAR: the board gains, permanently;
 *  GENESIS: a random minion of your current Shop tier to hand (hand full: none). */
export function ancientAfterCommission(state: RunState): void {
  if (!live(state)) return;
  const f = effectOf(state, 'commissionFreeRefreshes');
  if (f) state.freeRolls = (state.freeRolls ?? 0) + f.count;
  const w = effectOf(state, 'commissionBuffsBoard');
  if (w && state.board.length > 0) {
    const all = [...state.board];
    captureBuffFx(state, undefined, 'spell', () => { for (const c of all) addBuff(c, ANCIENTS.war.name, w.attack, w.health); });
  }
  if (effectOf(state, 'commissionGrantsTierMinion') && state.hand.length < handCap(state)) {
    const pool = poolOf(state).buyable.filter((c) => !c.spell && !c.ruby && c.tier === state.tier);
    if (pool.length > 0) conjureToHand(state, pool, 1);
  }
}

/** DRAKKO: the Shout buys the current Drumline needs (5; Genesis: one fewer per completion so far). */
/** Drakko's Drumline: Shout minion buys needed natively (owner balance 2026-11-30: 5 -> 6). */
export const DRUMLINE_SHOUT_BUYS = 6;
export function ancientDrumlineNeed(state: RunState): number {
  const g = live(state) ? effectOf(state, 'drumlineRepeats') : undefined;
  return Math.max(1, DRUMLINE_SHOUT_BUYS - (g ? live(state)?.drakkoCompletions ?? 0 : 0));
}

/** DRAKKO × GENESIS: Drumline just completed. True = it resets for another run (completions left), false = it is done
 *  for the game (the native rule, and Genesis' last completion). */
export function ancientDrumlineComplete(state: RunState): boolean {
  const a = live(state);
  const g = a ? effectOf(state, 'drumlineRepeats') : undefined;
  if (!a || !g) return false;
  a.drakkoCompletions = (a.drakkoCompletions ?? 0) + 1;
  return a.drakkoCompletions < Math.max(1, g.times);
}

/** DRAKKO × FORTUNE: the Gold a Shop minion's price drops by (a Shout minion: `gold`; else 0). */
export function ancientShoutDiscount(state: RunState, cardId: string): number {
  const e = live(state) ? effectOf(state, 'shoutMinionsDiscount') : undefined;
  const def = e ? CARD_INDEX[cardId] : undefined;
  return e && def && !def.spell && !def.ruby && hasBattlecry(def) ? Math.max(0, e.gold) : 0;
}

/** The grafted Rally Brackus × Bonds gives every Tier 7 (ancient pass 1): "Rally: give a minion of each type +a/+h
 *  permanently." Paragon's own factory, self-only, `fixed` (a hero grant: never doubled by a Gilded body). */
const BRACKUS_BONDS_MARK = 'ancientBrackusBonds';
function brackusBondsGraft(attack: number, health: number): EffectDef {
  return { on: 'onAttack', do: 'onRallyBuffOnePerTribe', params: { attack, health, selfOnly: true, fixed: true, [BRACKUS_BONDS_MARK]: true } };
}

/**
 * ANCIENT PASS 1 (owner 2026-11-16): the per-instance stamps, re-run at every action boundary (the reducer, beside
 * `syncRunTribes`) so every copy that arrives (a buy, a Discover, a triple's Golden, a summon) carries them before the
 * next action reads it. Idempotent; a cheap no-op unless one of these pairings is picked.
 *  · DRAKKO × DEATH: every Drakko on the board and in hand is all types (`allTribes`; combat seeds `universalTribe`).
 *  · BRACKUS × BONDS: every Tier 7 minion on the board and in hand is all types and carries the Rally graft + `RL`.
 *  · DISCO DAN × GENESIS: once the locked Tier 7 pick's Tier is reached, it stays locked until the NEXT turn.
 */
export function ancientSyncPass1(state: RunState): void {
  const a = live(state);
  if (!a?.picked) return;
  markHeroQuestAllTypes(state); // TOBIN × BONDS, paid: every arrival on the board and in hand
  if (effectOf(state, 'drakkoAllTypes')) {
    for (const c of [...state.board, ...state.hand]) if (c.cardId === DRAKKO_CARD_ID && !c.allTribes) c.allTribes = true;
  }
  const bb = effectOf(state, 'tier7AllTypesRally');
  if (bb) {
    for (const c of [...state.board, ...state.hand]) {
      if (!isTier7(c.cardId)) continue;
      if (!c.allTribes) c.allTribes = true;
      if (!c.keywords.includes('RL')) c.keywords.push('RL');
      if (!c.grantedEffects?.some((e) => e.params?.[BRACKUS_BONDS_MARK])) (c.grantedEffects ??= []).push(brackusBondsGraft(bb.attack, bb.health));
    }
  }
  batchDSync(state, a); // RUNESMITH × GENESIS, GUARDIAN × GENESIS
  if (a.discoGenesisUid) {
    const card = state.hand.find((c) => c.uid === a.discoGenesisUid);
    if (!card) a.discoGenesisUid = undefined;
    else if (card.lockedUntilTier && state.tier >= card.lockedUntilTier) {
      card.lockedUntilTier = undefined;
      card.lockedUntilWave = state.wave + 1;
      a.discoGenesisUid = undefined;
    }
  }
}

/** DRAKKO × TIME / AUCTIONEER × BONDS: how many left-most Shout minions the End-of-Turn entry triggers (0 = not live). */
export function ancientEotShoutCount(state: RunState): number {
  const e = live(state) ? effectOf(state, 'eotTriggerLeftmostShout') : undefined;
  return e ? Math.max(1, e.count ?? 1) : 0;
}

/** DRAKKO × TIME: is the End-of-Turn Shout trigger live (the `ancientDrakkoEotShout` recurring entry)? */
export function ancientDrakkoEotShoutLive(state: RunState): boolean {
  return !!live(state) && !!effectOf(state, 'eotTriggerLeftmostShout');
}

/** RAYSE × TIME: is the End-of-Turn Vines improvement live (the recurring entry, keyed `ancientRayseEotRise` since the
 *  pairing's first version, so the saved recurring-entry vocabulary is unchanged)? */
export function ancientRayseEotRiseLive(state: RunState): boolean {
  return !!live(state) && !!effectOf(state, 'eotVinesImproves');
}

/** RAYSE × TIME (owner 2026-11-16): End of Turn, Empowering Vines' grant improves +a/+h, permanently. `apply` is the
 *  recurring runner's `step` (its own End-of-Turn beat). */
export function ancientRunRayseEotRise(state: RunState, apply: (run: () => void) => void): void {
  const a = live(state);
  const e = a ? effectOf(state, 'eotVinesImproves') : undefined;
  if (!a || !e) return;
  apply(() => {
    const b = a.rayseVinesBonus ?? { attack: 0, health: 0 };
    a.rayseVinesBonus = { attack: b.attack + e.attack, health: b.health + e.health };
  });
}

/** RAYSE × TIME: what End of Turn has added to Empowering Vines (0/0 unless picked). The reducer folds it into the
 *  Hatchery channel Vines rides; the power text prints the total. */
export function ancientVinesBonus(state: RunState): { attack: number; health: number } {
  const b = live(state) && effectOf(state, 'eotVinesImproves') ? live(state)?.rayseVinesBonus : undefined;
  return { attack: b?.attack ?? 0, health: b?.health ?? 0 };
}

/** FLASH × GENESIS: how many copies First or Last's claim grants (before Rune of Wishbone's repeats). */
export function ancientFlashCopies(state: RunState): number {
  const e = live(state) ? effectOf(state, 'flashCopies') : undefined;
  return e ? Math.max(1, e.count) : 1;
}

/** GILDMASTER × GENESIS: does every Triple Reward trigger twice? (`grantGoldenDiscover` guards the repeat.) */
export function ancientTripleRewardTwice(state: RunState): boolean {
  return !!live(state) && !!effectOf(state, 'tripleRewardTwice');
}

/** GILDMASTER × WAR: the hero power's whole-game use budget right now (the base `maxUses` plus Pummel's banked uses). */
function powerMaxUses(state: RunState, a: AncientsState): number {
  return a.powerOverride?.maxUses ?? getHero(ancientPairingHeroId(state)).power.maxUses ?? 0;
}

/** GILDMASTER × TIME: Start of Turn, a random non-Gilded friendly minion becomes Gilded, on its own beat (R-SOT-BEAT-01). */
function gildmasterStartOfTurn(state: RunState): void {
  if (!live(state) || !effectOf(state, 'sotGildRandom')) return;
  const plain = state.board.filter((c) => { const d = CARD_INDEX[c.cardId]; return !c.golden && !!d && !d.spell && !d.ruby; });
  if (plain.length === 0) return;
  const rng = makeRng(state.rngCursor);
  const pick = plain[rng.int(plain.length)]!;
  state.rngCursor = rng.state();
  recordSotBeat(state, { kind: 'hero', id: state.heroId, label: ANCIENTS.time.name }, () => gildMinion(pick, state));
}

/** GILDMASTER × BONDS: a Gilded minion was PLAYED. Your Gilded board minions (the played one included) gain +a/+h, then
 *  again once per Gilded minion this game (`AncientsState.gilds`, counted from the run's start): the repeat-vs-lump rule,
 *  each step its own tick, from the hero-power button. */
function gildmasterOnPlay(state: RunState, played: BoardCard): void {
  const a = live(state);
  const e = a ? effectOf(state, 'gildedPlayBuffsGilded') : undefined;
  if (!a || !e || !played.golden) return;
  if (state.board.some((c) => c.golden)) procAncient(state); // GILDMASTER × BONDS fires, once per Gilded play (its repeats are the magnitude) (R-FX-ANCIENT-PROC-01)
  const reps = 1 + Math.max(0, a.gilds ?? 0);
  for (let r = 0; r < reps; r++) {
    const gilded = state.board.filter((c) => c.golden);
    if (gilded.length === 0) return;
    const from = state.recruitBuffFx.length;
    captureBuffFx(state, undefined, 'spell', () => { for (const c of gilded) addBuff(c, ANCIENTS.bonds.name, e.attack, e.health); });
    markHeroPowerGrants(state, from);
  }
}

/** The pick-time stamps. DRAKKO × DEATH: the run's Drakkos take their new types; × GENESIS: a Drumline already completed
 *  before the pick counts as the first completion and reopens. CASSEN × TIME: a commission already running is due next
 *  turn at the latest. */
function batch5OnPick(state: RunState, a: AncientsState): void {
  const rt = effectOf(state, 'drakkoRetype');
  if (rt) {
    const cur = state.cardTribes?.[DRAKKO_CARD_ID] ?? [];
    state.cardTribes = { ...(state.cardTribes ?? {}), [DRAKKO_CARD_ID]: [...cur, ...rt.tribes.filter((t) => !cur.includes(t))] };
    syncRunTribes(state);
  }
  const dg = effectOf(state, 'drumlineRepeats');
  if (dg && state.heroPowerSpent && hasPower(state, 'quest')) {
    a.drakkoCompletions = 1;
    if (a.drakkoCompletions < Math.max(1, dg.times)) { state.heroPowerSpent = false; state.drakkoBuys = 0; }
  }
  const ct = effectOf(state, 'commissionDelay');
  if (ct && state.commission) state.commission = { ...state.commission, dueWave: Math.min(state.commission.dueWave, state.wave + Math.max(1, ct.turns)) };
}

/** This batch's combat halves (read per side; they ride a snapshot like every Ancient mod). */
function batch5CombatMods(state: RunState): Partial<QuestCombatMods> {
  const out: Partial<QuestCombatMods> = {};
  const a = live(state);
  if (!a?.picked) return out;
  const rd = effectOf(state, 'avengeSummonSprout');
  if (rd) out.ancientSproutAvenge = { every: rd.every, tick: a.rayseDeaths ?? 0, cardId: RAYSE_SPROUT_ID, size: Math.max(1, a.rayseSproutSize ?? 1), flag: ANCIENT_SPROUT_FLAG, label: ANCIENTS.death.name };
  const rf = effectOf(state, 'summonGainPerGoldSpent');
  const spent = countedGoldSpentThisTurn(state); // counted Gold (Big Spender)
  if (rf && spent > 0) out.ancientSummonGain = { attack: rf.attack * spent, health: 0, label: ANCIENTS.fortune.name };
  const rw = effectOf(state, 'firstSummonsAttack');
  if (rw) out.ancientSummonsAttack = { count: rw.count, label: ANCIENTS.war.name };
  const rb = effectOf(state, 'summonBuffsOthers');
  if (rb) out.ancientSummonBuffOthers = { count: rb.count, attack: rb.attack, health: rb.health, label: ANCIENTS.bonds.name };
  const cd = effectOf(state, 'avengeAdvanceCommission');
  if (cd) out.ancientAvengePulse = { every: cd.every, tick: a.cassenDeaths ?? 0, flag: ANCIENT_COMMISSION_FLAG, label: ANCIENTS.death.name };
  const dw = effectOf(state, 'socBuffPerShout');
  if (dw) out.ancientSocRandomBuffs = { reps: 1 + Math.max(0, state.shoutFiresThisTurn ?? 0), attack: dw.attack, health: dw.health, label: ANCIENTS.war.name };
  const db = effectOf(state, 'shoutBuffsDrakkos');
  if (db?.improveEvery) {
    const x = drakkoBondsX(state, a);
    out.ancientShoutBuffsCard = { cardId: DRAKKO_CARD_ID, attack: x, health: x, label: ANCIENTS.bonds.name, improveEvery: db.improveEvery, step: db.attack, shouts: a.drakkoBondsShouts ?? 0, flag: ANCIENT_DRAKKO_SHOUT_FLAG, ...grantOriginMod(state) };
  } else if (db) out.ancientShoutBuffsCard = { cardId: DRAKKO_CARD_ID, attack: db.attack, health: db.health, label: ANCIENTS.bonds.name, ...grantOriginMod(state) };
  // DRAKKO × TIME (ancient pass 1): Start of Combat also triggers the left-most Shout minion.
  if (effectOf(state, 'eotTriggerLeftmostShout')?.alsoSoc) out.ancientEdgeShouts = { label: ANCIENTS.time.name, leftOnly: true };
  const fs = effectOf(state, 'flashSecondKill');
  const fp = effectOf(state, 'pummelEnemyCopy');
  const ft = effectOf(state, 'socEnemyCopy');
  const fx = effectOf(state, 'flashExactCopies');
  const fg = effectOf(state, 'flashGildOnLoss'); // ancient pass 2 × Fortune
  const fc = effectOf(state, 'flashClaimGivesStats'); // ancient pass 2 × Time
  if (fs || fp || ft || fx || fg || fc) {
    out.ancientFlash = {
      label: ANCIENTS[a.picked].name,
      ...(fs ? { second: true } : {}),
      ...(fp ? { pummel: { every: fp.every, dealt: a.pummelDealt ?? 0, ...(fp.perCombat !== undefined ? { max: fp.perCombat } : {}) } } : {}),
      ...(ft ? { soc: true } : {}),
      ...(fx ? { exact: true } : {}),
      ...(fg ? { gildOnLoss: true } : {}),
      ...(fc ? { claimStats: true } : {}),
    };
  }
  const gd = effectOf(state, 'avengeGrantCard');
  if (gd) out.ancientGorrAvenge = { every: gd.every, tick: a.gildDeaths ?? 0, ids: [gd.cardId], label: ANCIENTS.death.name, ...(gd.carry ? { carry: true as const } : {}), ...(CARD_INDEX[gd.cardId]?.ruby ? { rubies: gd.count ?? 1 } : {}) };
  const gw = effectOf(state, 'pummelPowerUse');
  if (gw) out.ancientPummelCharge = { every: gw.every, dealt: a.pummelDealt ?? 0, flag: ANCIENT_GILD_CHARGE_FLAG, label: ANCIENTS.war.name };
  return out;
}

/** Settle: the fight's deaths join this batch's running Avenge count, and its flagged pulses pay. RAYSE: each Sprout grew
 *  the size (the bodies already fought). CASSEN: each pulse moves the commission a turn sooner. GILDMASTER × WAR: each
 *  Pummel payout is one more Gildcrafter use. */
function batch5AfterCombat(state: RunState, a: AncientsState, result: CombatResult): void {
  const pulses = (flag: string): number => (result.events ?? []).filter((e) => e.type === 'questTrigger' && e.side === 'player' && e.flag === flag).length;
  const rd = effectOf(state, 'avengeSummonSprout');
  if (rd) {
    const grew = pulses(ANCIENT_SPROUT_FLAG);
    if (grew > 0) a.rayseSproutSize = Math.max(1, a.rayseSproutSize ?? 1) + grew;
  }
  const cd = effectOf(state, 'avengeAdvanceCommission');
  if (cd) advanceCommission(state, pulses(ANCIENT_COMMISSION_FLAG));
  // GILDMASTER × DEATH, the carry-over kind (R-ANCIENT-CARRYOVER-01): the fight's friendly deaths join the running count,
  // Braum × Death's settle (its Goldcrafters already flew to hand mid-fight).
  const gd = effectOf(state, 'avengeGrantCard');
  if (gd?.carry) a.gildDeaths = ((a.gildDeaths ?? 0) + Math.max(0, result.playerDeaths ?? 0)) % Math.max(1, gd.every);
  if (effectOf(state, 'pummelPowerUse')) {
    const got = pulses(ANCIENT_GILD_CHARGE_FLAG);
    if (got > 0) a.powerOverride = { ...(a.powerOverride ?? {}), maxUses: powerMaxUses(state, a) + got };
  }
  // DRAKKO × BONDS (ancient pass 1): the fight's Shouts already buffed the board Drakkos (`permaGain`); the hand and Shop
  // Drakkos gain the same sequence now, and the live X and count move on.
  const db = effectOf(state, 'shoutBuffsDrakkos');
  const fires = result.playerShoutFires ?? 0;
  if (db?.improveEvery && fires > 0) {
    let total = 0;
    for (let i = 0; i < fires; i++) { total += drakkoBondsX(state, a); drakkoBondsTick(a, db, 1); }
    const held = state.hand.filter((c) => c.cardId === DRAKKO_CARD_ID);
    if (held.length > 0) captureBuffFx(state, undefined, 'spell', () => { for (const c of held) addBuff(c, ANCIENTS.bonds.name, total, total); });
    captureHeroStir(state, () => { for (const o of state.shop) if (!o.held && o.cardId === DRAKKO_CARD_ID) addOfferBuff(o, ANCIENTS.bonds.name, total, total); });
  }
}

/** The `questTrigger` flag Drakko × Bonds' combat Shout listener pulses on every fire (the replay's live count). */
export const ANCIENT_DRAKKO_SHOUT_FLAG = 'ancientDrakkoShout';

/** DRAKKO × BONDS: Shouts still to fire before the next improve. `live` = fires the fight on screen has made so far. */
function drakkoBondsLeft(state: RunState, a: AncientsState, live = 0): number {
  const every = Math.max(1, effectOf(state, 'shoutBuffsDrakkos')?.improveEvery ?? 1);
  return every - (((a.drakkoBondsShouts ?? 0) + Math.max(0, live)) % every);
}

/** DRAKKO × BONDS (ancient pass 1): the live +X/+X each Shout gives your Drakkos right now. `live` = fires the fight on
 *  screen has made so far, each `improveEvery`th of them growing X by the effect's +a exactly as settle will. */
function drakkoBondsX(state: RunState, a: AncientsState, live = 0): number {
  const e = effectOf(state, 'shoutBuffsDrakkos');
  const x = a.drakkoBondsX ?? e?.attack ?? 0;
  if (!e?.improveEvery || live <= 0) return x;
  const every = Math.max(1, e.improveEvery);
  const n = a.drakkoBondsShouts ?? 0;
  return x + e.attack * (Math.floor((n + live) / every) - Math.floor(n / every));
}

/** DRAKKO × BONDS: `n` Shouts fired; every `improveEvery`th improves X by the effect's +a. */
function drakkoBondsTick(a: AncientsState, e: Extract<AncientEffect, { do: 'shoutBuffsDrakkos' }>, n: number): void {
  const every = Math.max(1, e.improveEvery ?? 1);
  for (let i = 0; i < n; i++) {
    a.drakkoBondsShouts = (a.drakkoBondsShouts ?? 0) + 1;
    if (a.drakkoBondsShouts % every === 0) a.drakkoBondsX = (a.drakkoBondsX ?? e.attack) + e.attack;
  }
}

/** This batch's live power-text values (see `AncientPairing.powerText`). Live through a fight off the replay's friendly
 *  deaths / damage so far (R-REALTIME-01), the Nadja / Hunch shape. */
function batch5PowerText(state: RunState, text: string, base: string, combat: AncientPowerLive): string {
  const a = live(state);
  if (!a) return text;
  const deaths = combat.friendlyDeaths ?? 0;
  const fires = heroAvengeLiveFires(state, deaths);
  const left = String(ancientHeroAvengeLeft(state, deaths) ?? 0);
  const spent = countedGoldSpentThisTurn(state); // counted Gold (Big Spender)
  const rf = effectOf(state, 'summonGainPerGoldSpent');
  const shouts = Math.max(0, state.shoutFiresThisTurn ?? 0);
  const dg = effectOf(state, 'drumlineRepeats');
  const fp = effectOf(state, 'pummelEnemyCopy');
  const gw = effectOf(state, 'pummelPowerUse');
  const dealt = (a.pummelDealt ?? 0) + Math.max(0, combat.friendlyDamage ?? 0);
  // GILDMASTER × WAR: a Pummel crossing the fight on screen has made already counts as a use, live.
  const gwLive = gw && Math.floor(dealt / Math.max(1, gw.every)) > Math.floor((a.pummelDealt ?? 0) / Math.max(1, gw.every)) ? 1 : 0;
  const gilds = Math.max(0, a.gilds ?? 0);
  const vines = ancientVinesBonus(state);
  // DRAKKO × GENESIS: once every completion is used, the Drumline line is done (no promise of another Drakko).
  const src = dg && (a.drakkoCompletions ?? 0) >= Math.max(1, dg.times)
    ? text.replace('After you buy **{dkNeed}** **Shout** minions, get **Drakko**. Completions left: **{dkLeft}**.', 'Drumline is done for this game.')
    : text;
  let out = src.replace('{rVinesA}', String(2 + vines.attack)).replace('{rVinesH}', String(3 + vines.health))
    .split('{rSprout}').join(String(Math.max(1, a.rayseSproutSize ?? 1) + (effectOf(state, 'avengeSummonSprout') ? fires : 0)))
    .replace('{rDeathLeft}', left).replace('{cDeathLeft}', left).replace('{gmDeathLeft}', left)
    .replace('{rSpent}', String(spent)).replace('{rGain}', String((rf?.attack ?? 0) * spent))
    .replace('{cTier}', String(state.tier))
    .replace('{dkShouts}', String(shouts)).replace('{dkReps}', String(1 + shouts)).replace('{dkTimes}', 1 + shouts === 1 ? 'time' : 'times')
    .split('{dkBondsX}').join(String(drakkoBondsX(state, a, combat.shoutFires ?? 0)))
    .replace('{dkBondsLeft}', String(drakkoBondsLeft(state, a, combat.shoutFires ?? 0)))
    .replace('{dkNeed}', String(ancientDrumlineNeed(state))).replace('{dkLeft}', String(dg ? Math.max(0, dg.times - (a.drakkoCompletions ?? 0)) : 0))
    .replace('{fPummelNow}', String(fp ? dealt % Math.max(1, fp.every) : 0)).replace('{fPummelEvery}', String(fp?.every ?? 0))
    .replace('{gmPummelNow}', String(gw ? dealt % Math.max(1, gw.every) : 0)).replace('{gmPummelEvery}', String(gw?.every ?? 0))
    .replace('{gmUses}', String(Math.max(0, powerMaxUses(state, a) + gwLive - (state.heroPowerUses ?? 0))))
    .replace('{gmGilds}', String(gilds)).replace('{gmReps}', String(1 + gilds)).replace('{gmTimes}', 1 + gilds === 1 ? 'time' : 'times');
  // CASSEN × DEATH: the commission's printed due turn moves with each Avenge the fight on screen has made, live.
  if (effectOf(state, 'avengeAdvanceCommission') && fires > 0 && state.commission) {
    const turnsLeft = Math.max(state.wave + 1, state.commission.dueWave - fires) - state.wave;
    out = out.replace('{base}', base.replace(/pays out (?:next turn|in \d+ turns)/, `pays out ${turnsLeft === 1 ? 'next turn' : `in ${turnsLeft} turns`}`));
  }
  return out;
}

// ── The 2026-10-27 batch: Midas / Keshi / Quillen / Disco Dan ────────────────────────────────────────────────
/** KESHI × DEATH: the `questTrigger` flag each combat Avenge pulses (settle advances the Crown once per pulse). */
export const ANCIENT_CROWN_FLAG = 'ancientCrownAdvance';
/** MIDAS × DEATH: the marker on the grafted Echo, so the graft is found (and never confused with a copied Echo of the
 *  same factory, e.g. an Echo Mimic's copy of Pillager's). */
export const MIDAS_ECHO_MARK = 'ancientMidasEcho';

/** KESHI × DEATH: advance Keshi's Crown by `points` (a Crown now full pays at the reducer's action boundary). */
function advanceCrown(state: RunState, points: number): void {
  if (points > 0) state.keshiTierPoints = (state.keshiTierPoints ?? 0) + points;
}

/** KESHI × DEATH: an Avenge has filled Keshi's Crown, so it pays NOW (the reducer's action boundary runs the Crown's
 *  own payout loop). Only in the Shop: a combat advance pays at the next Shop's boundary, after settle. */
export function ancientCrownDueNow(state: RunState): boolean {
  return !!live(state) && !!effectOf(state, 'avengeAdvanceCrown') && state.phase === 'recruit'
    && hasPower(state, 'crownTally') && (state.keshiTierPoints ?? 0) >= KESHI_CROWN_THRESHOLD;
}

/** MIDAS × DEATH: the Echo graft every Gilded minion carries, or undefined when Death is not the picked pairing. */
export function ancientGildedEchoGraft(state: RunState): { cardId: string } | undefined {
  const e = live(state) ? effectOf(state, 'gildedEchoGetCard') : undefined;
  return e ? { cardId: e.cardId } : undefined;
}

/** MIDAS × DEATH: the grafted Echo ("Echo: get a Gold Pouch"). `fixed`: one card, a Gilded body does not double it. */
export function gildedEchoGraftEffect(cardId: string): EffectDef {
  return { on: 'onDeath', do: 'deathrattleGrantCardToHand', params: { cardId, count: 1, fixed: true, [MIDAS_ECHO_MARK]: true } };
}

/** MIDAS × GENESIS: does a Gild's reward grant a Triple Reward as well as the Gold Pouch? */
export function ancientMidasTripleToo(state: RunState): boolean {
  return !!live(state) && !!effectOf(state, 'gildAlsoTripleReward');
}

/** MIDAS × BONDS, Shop half: every board minion that was ALREADY Gilded and gained stats since `before` gives your OTHER
 *  Gilded board minions +a/+h. Gainers are resolved before any grant and the grants are never re-diffed, so its own
 *  grant never triggers it again (the Warden Bonds shape, the same `bondsHandled` marks). */
function midasBondsReact(state: RunState, before: Map<string, { attack: number; health: number; golden?: boolean }>, mark: boolean): void {
  const a = live(state);
  const e = a ? effectOf(state, 'gildedGainBuffsGilded') : undefined;
  if (!a || !e) return;
  const handled = new Set(a.bondsHandled ?? []);
  if (!mark) a.bondsHandled = undefined; // the per-action diff is the last reader
  const gainers = state.board.filter((c) => {
    if (!c.golden || handled.has(c.uid)) return false;
    const p = before.get(c.uid);
    return !!p && !!p.golden && (c.attack > p.attack || c.health > p.health);
  });
  if (gainers.length === 0) return;
  const touched: string[] = [];
  for (const g of gainers) {
    const others = state.board.filter((c) => c !== g && c.golden);
    if (others.length === 0) continue;
    procAncient(state); // MIDAS × BONDS fires, once per Gilded gainer (R-FX-ANCIENT-PROC-01)
    captureBuffFx(state, g, 'minion', () => { for (const o of others) addBuff(o, ANCIENTS.bonds.name, e.attack, e.health); });
    touched.push(g.uid, ...others.map((o) => o.uid));
  }
  if (mark) a.bondsHandled = [...handled, ...touched];
}

/** KESHI × FORTUNE: the Gold a Shop minion's price drops by (a minion of your current Shop tier: `gold`; else 0). */
export function ancientTierDiscount(state: RunState, offer: { cardId: string; starform?: true }): number {
  const e = live(state) ? effectOf(state, 'tierMinionsDiscount') : undefined;
  const def = e && !offer.starform ? CARD_INDEX[offer.cardId] : undefined;
  return e && def && !def.spell && !def.ruby && def.tier === state.tier ? Math.max(0, e.gold) : 0;
}

/** KESHI × BONDS: how many times a bought card's tier is banked on Keshi's Crown (a minion of your Shop tier: `times`). */
export function ancientCrownBuyTimes(state: RunState, def: CardDef): number {
  const e = live(state) ? effectOf(state, 'crownTierBuyTimes') : undefined;
  return e && !def.spell && !def.ruby && def.tier === state.tier ? Math.max(1, e.times) : 1;
}

/** The `ancientTag` a Triple Reward's Discover carries (Keshi × War / Genesis read it at the pick / the offer). Empty
 *  outside an Ancients run, so every other run's Discover specs are byte-identical. */
export function ancientTripleRewardTag(state: RunState, card: BoardCard): { ancientTag?: AncientDiscoverTag } {
  if (!live(state) || card.cardId !== 'discoverspell') return {};
  return { ancientTag: card.crownReward ? 'crown' : 'triple' };
}

/** A Discover just opened from a spec (`openDiscover`): stamp its Ancient origin (cleared when it carries none). */
export function ancientNoteDiscoverOpened(state: RunState, tag: AncientDiscoverTag | undefined): void {
  const a = live(state);
  if (!a) return;
  a.discoverTag = state.discover?.length ? tag : undefined;
  if (a.discoverTag === 'crown') ancientCrownTier7(state);
  rollCrownPickKeywords(state, a); // after Genesis' Tier 7 swap, so each roll belongs to the option actually offered
}

/** KESHI × WAR (owner 2026-11-16: "this should also SHOW in the discover"): roll the keyword each option of an open
 *  Crown Triple Reward will gain, AS THE OFFER OPENS (seeded off the run cursor, one roll per minion option, in order).
 *  The Discover prints it (`discoverOfferCard`) and the pick gets exactly it, so what you see is what you get. One the
 *  card does not already have (nor a keyword the open Discover already grants every pick). Any other offer: cleared. */
function rollCrownPickKeywords(state: RunState, a: AncientsState): void {
  a.crownPickKeywords = undefined;
  const w = effectOf(state, 'tripleRewardPickKeyword');
  const offer = state.discover;
  if (!w || a.discoverTag !== 'crown' || !offer?.length) return;
  const rng = makeRng(state.rngCursor);
  const kw = offer.map((id): Keyword | null => {
    const def = CARD_INDEX[id];
    if (!def || def.spell || def.ruby) return null;
    const open = w.keywords.filter((k) => !def.keywords.includes(k) && !(state.discoverKeywords ?? []).includes(k));
    return open.length > 0 ? open[rng.int(open.length)]! : null;
  });
  state.rngCursor = rng.state();
  a.crownPickKeywords = { ids: [...offer], kw };
}

/** KESHI × WAR: the keyword option `index` of the open Crown Triple Reward gains (rolled at open), or undefined. */
function crownPickKeyword(state: RunState, index: number, cardId: string): Keyword | undefined {
  const r = live(state)?.crownPickKeywords;
  if (!r || !effectOf(state, 'tripleRewardPickKeyword') || r.ids[index] !== cardId) return undefined;
  // The offer must be the one rolled for (a stale roll never leaks onto a later Discover).
  const offer = state.discover;
  if (!offer || offer.length !== r.ids.length || offer.some((id, i) => id !== r.ids[i])) return undefined;
  return r.kw[index] ?? undefined;
}

/** KESHI × GENESIS: at Shop tier 6+, each option of the open Crown Triple Reward has a `chance` to become a Tier 7
 *  minion (a distinct one with copies left, not already offered; seeded off the run cursor). No Tier 7 left: unchanged. */
function ancientCrownTier7(state: RunState): void {
  const e = effectOf(state, 'crownTier7');
  const offer = state.discover;
  if (!e || !offer?.length || state.tier < e.minTier) return;
  const pool = poolOf(state).buyable.filter((c) => !c.spell && !c.ruby && c.tier === 7 && inRunTribes(c, state.tribes)
    && (state.pool[c.id] ?? 0) > 0 && !offer.includes(c.id));
  const rng = makeRng(state.rngCursor);
  const next = [...offer];
  for (let i = 0; i < next.length && pool.length > 0; i++) {
    if (rng.next() < e.chance) next[i] = pool.splice(rng.int(pool.length), 1)[0]!.id;
  }
  state.rngCursor = rng.state();
  state.discover = next;
}

/**
 * The Ancient grants that SHAPE a Discover pick (`tag` = its Discover's origin, `index` = the option). The ONE body for
 * both the pick itself (`takeDiscoverPick`, `commit`) and the Discover's preview of each option (`discoverOfferCard`,
 * `!commit`: no state is touched, so the offer shows exactly what the pick will be). KESHI × WAR: a Crown Triple Reward
 * pick gains the keyword rolled for it as the offer opened. QUILLEN × DEATH: an Archive pick with an Echo arrives
 * Gilded. DISCO DAN × DEATH: its Discover's pick gains Rise. UNDERDWELLER × DEATH / WAR: the Soulkeeper pick's Rise /
 * kept grave stats.
 */
export function ancientShapeDiscoverPick(state: RunState, tag: AncientDiscoverTag | undefined, taken: BoardCard, index: number, commit: boolean): void {
  if (!tag || !live(state)) return;
  const kw = (k: Keyword): void => { if (!taken.keywords.includes(k)) taken.keywords.push(k); };
  if (tag === 'crown') {
    const k = crownPickKeyword(state, index, taken.cardId);
    if (k) { kw(k); if (commit) procAncient(state); } // KESHI × WAR fires on the real pick (R-FX-ANCIENT-PROC-01)
  }
  const def = CARD_INDEX[taken.cardId];
  // QUILLEN × DEATH (owner 2026-11-16): an Echo pick arrives Gilded (the triple's own transform, counted as a gild); playing
  // it gives its Triple Reward like every Gilded play. A preview gilds the card only (no gild is counted).
  if (tag === 'archive' && effectOf(state, 'archiveEchoGilded') && def && hasDeathrattle(def) && !taken.golden) gildMinion(taken, commit ? state : undefined, state);
  if (tag === 'discoDeath' && effectOf(state, 'pickDiscoverEchoLocked')) kw('R');
  if (tag === 'boardCopy') shapeBoardCopy(state, taken); // TOBIN × TIME
  if (tag === 'guardianGenesis' && !ownsEpicRune(state)) taken.lockedUntilEpicRune = true; // GUARDIAN × GENESIS
  if (tag === 'soulkeeper') soulkeeperOnTaken(state, taken); // UNDERDWELLER × DEATH / WAR (shapes the card only)
}

/** A Discover pick was TAKEN into the hand (`takeDiscoverPick`), `tag` = its Ancient origin, AFTER the pick body
 *  (`buildDiscoverPick`, which already ran `ancientShapeDiscoverPick` on it): what only a real pick records. */
export function ancientOnDiscoverTaken(state: RunState, tag: AncientDiscoverTag | undefined, taken: BoardCard): void {
  if (!tag || !live(state)) return;
  // DISCO DAN × GENESIS (ancient pass 1): remember the locked pick; `ancientSyncPass1` turns its Tier lock into a
  // next-turn lock the moment the Tier is reached.
  const a = live(state);
  if (a && tag === 'discoGenesis' && effectOf(state, 'pickDiscoverTier7Locked')?.nextTurn && taken.lockedUntilTier) a.discoGenesisUid = taken.uid;
}

/** QUILLEN: how many archived minions fill Archive (Genesis: 2; else 3). */
export function ancientArchiveNeed(state: RunState): number {
  const e = live(state) ? effectOf(state, 'archiveNeed') : undefined;
  return e ? Math.max(1, e.count) : 3;
}

/** QUILLEN: one Archive use resolved. FORTUNE: +`gold` max Gold, permanently (`maxGoldBonus`). */
export function ancientOnArchive(state: RunState): void {
  const a = live(state);
  const e = a ? effectOf(state, 'archiveMaxGold') : undefined;
  if (!a || !e) return;
  state.maxGoldBonus = (state.maxGoldBonus ?? 0) + e.gold;
  a.quillenMaxGold = (a.quillenMaxGold ?? 0) + e.gold;
}

/** QUILLEN × BONDS: how many Discovers an Archive payout over `tribes` opens (`discovers` when 3 or more types paid out
 *  and they are all different; else 1). */
export function ancientArchiveDiscovers(state: RunState, tribes: readonly Tribe[]): number {
  const t = live(state) ? effectOf(state, 'archiveDiscovers') : undefined; // QUILLEN × TIME: every payout
  if (t) return Math.max(1, t.discovers);
  const e = live(state) ? effectOf(state, 'archiveDistinctDiscovers') : undefined;
  return e && tribes.length >= 3 && new Set(tribes).size === tribes.length ? Math.max(1, e.discovers) : 1;
}

/** QUILLEN: Archive just opened its payout Discover directly (`s.discover = picks`): mark it as an Archive pick. */
export function ancientMarkArchiveDiscover(state: RunState): void {
  const a = live(state);
  if (a && state.discover?.length) a.discoverTag = 'archive';
}

/** DISCO DAN: the Setlist cards (card ids): every recorded Setlist pick, plus any still-locked Setlist card held (a
 *  run whose Setlist was taken before the record existed). */
function discoSetlist(state: RunState): string[] {
  const out = [...(live(state)?.discoSetlist ?? [])];
  if (!hasPower(state, 'discoLock')) return out;
  for (const c of [...state.board, ...state.hand]) if (c.lockedUntilTier && !out.includes(c.cardId)) out.push(c.cardId);
  return out;
}

/** DISCO DAN × FORTUNE: the price cap of a Shop minion that is a copy of a Setlist card (undefined = no cap). */
export function ancientSetlistPrice(state: RunState, cardId: string): number | undefined {
  const e = live(state) ? effectOf(state, 'setlistPrice') : undefined;
  return e && discoSetlist(state).includes(cardId) ? e.price : undefined;
}

/** DISCO DAN: a Setlist pick was just recorded. BONDS: it Gilds at 2 too. */
function discoAfterSetlistPick(state: RunState, a: AncientsState, cardId: string): void {
  if (effectOf(state, 'setlistGildAt') && !(a.gildAt2 ??= []).includes(cardId)) a.gildAt2.push(cardId);
}

/** The pick-time grants. MIDAS × FORTUNE: Gold Pouches are worth the Fortune value (never lowered). QUILLEN × WAR: the
 *  card. DISCO DAN × DEATH / GENESIS: the locked Discover; × WAR: the Setlist cards held gain the keywords; × BONDS: the
 *  Setlist cards Gild at 2. */
function batch6OnPick(state: RunState, a: AncientsState): void {
  const mf = effectOf(state, 'goldPouchValue');
  if (mf) state.goldPouchValue = Math.max(state.goldPouchValue ?? 1, mf.value);
  const qw = effectOf(state, 'pickGetCard');
  const qwDef = qw ? CARD_INDEX[forkedCardId(setIdOf(state), qw.cardId)] : undefined; // the run's own season's version (R-ANCQUILL-03)
  // KINDNESS × FORTUNE: `count` copies; a spell goes to hand only (a promised card: it may over-cap the hand).
  if (qwDef?.spell) conjureToHand(state, [qwDef], Math.max(1, qw?.count ?? 1), true);
  else if (qwDef) for (let i = 0; i < Math.max(1, qw?.count ?? 1); i++) grantMinionToHandOrBoard(state, qwDef, false);
  // PETE × GENESIS: an Indy already here keeps its Refreshes, one short of 4 at most, so the next one counts as the text says.
  const ie = effectOf(state, 'indyEvery');
  if (ie) for (const c of [...state.board, ...state.hand]) {
    if (c.cardId === INDY_MINION_ID && c.eotTick) c.eotTick = Math.min(c.eotTick % INDY_MINION_EVERY, Math.max(1, ie.every) - 1);
  }
  if (effectOf(state, 'pickDiscoverEchoLocked')) {
    const lockTier = state.tier >= 6 ? undefined : state.tier + 1;
    queueDiscover(state, { kind: 'minion', tier: state.tier, filter: 'deathrattle', ...(lockTier ? { lockTier } : {}), ancientTag: 'discoDeath' });
  }
  const dg = effectOf(state, 'pickDiscoverTier7Locked');
  if (dg) queueDiscover(state, { kind: 'minion', tier: 7, exactTier: 7, ...(state.tier < dg.lockTier ? { lockTier: dg.lockTier } : {}), ancientTag: 'discoGenesis' });
  if (effectOf(state, 'pickDiscoverTier7EpicLock')) queueDiscover(state, { kind: 'minion', tier: 7, exactTier: 7, ancientTag: 'guardianGenesis' });
  const ds = effectOf(state, 'pickSetlistStats');
  if (ds) {
    // DISCO DAN × WAR (ancient pass 1): the Setlist cards you hold gain +a/+h, permanently, once.
    const ids = discoSetlist(state);
    const held = [...state.board, ...state.hand].filter((c) => ids.includes(c.cardId));
    if (held.length > 0) captureBuffFx(state, undefined, 'spell', () => { for (const c of held) addBuff(c, ANCIENTS.war.name, ds.attack, ds.health); });
  }
  const dw = effectOf(state, 'pickSetlistKeywords');
  if (dw) {
    const ids = discoSetlist(state);
    for (const c of [...state.board, ...state.hand]) {
      if (!ids.includes(c.cardId)) continue;
      for (const k of dw.keywords) if (!c.keywords.includes(k)) c.keywords.push(k);
    }
  }
  if (effectOf(state, 'setlistGildAt')) a.gildAt2 = discoSetlist(state);
}

/** Start of Turn, each its own beat (R-SOT-BEAT-01). MIDAS × WAR: a random Gilded board minion without Ward gains Ward.
 *  KESHI × TIME: the card to hand (hand full: none). QUILLEN × TIME: a random minion of your most common type (the run's
 *  pool, your Shop tier or lower; no typed minion or a full hand: none). */
function batch6StartOfTurn(state: RunState): void {
  if (!live(state)) return;
  const src = (label: string) => ({ kind: 'hero' as const, id: state.heroId, label });
  if (effectOf(state, 'sotWardRandomGilded')) {
    const bare = state.board.filter((c) => c.golden && !c.keywords.includes('DS'));
    if (bare.length > 0) {
      const rng = makeRng(state.rngCursor);
      const pick = bare[rng.int(bare.length)]!;
      state.rngCursor = rng.state();
      recordSotBeat(state, src(ANCIENTS.war.name), () => { if (!pick.keywords.includes('DS')) pick.keywords.push('DS'); }, { always: true });
    }
  }
  const kt = effectOf(state, 'sotGetCard');
  const ktDef = kt ? CARD_INDEX[kt.cardId] : undefined;
  if (ktDef && state.hand.length < handCap(state)) recordSotBeat(state, src(ANCIENTS.time.name), () => conjureToHand(state, [ktDef], 1));
}

/** This batch's combat halves (read per side; they ride a snapshot like every Ancient mod). */
function batch6CombatMods(state: RunState): Partial<QuestCombatMods> {
  const out: Partial<QuestCombatMods> = {};
  const a = live(state);
  if (!a?.picked) return out;
  const kd = effectOf(state, 'avengeAdvanceCrown');
  if (kd) out.ancientAvengePulse = { every: kd.every, tick: a.keshiDeaths ?? 0, flag: ANCIENT_CROWN_FLAG, label: ANCIENTS.death.name };
  const md = effectOf(state, 'gildedEchoGetCard');
  if (md) out.ancientGildedEcho = { cardId: md.cardId };
  const mb = effectOf(state, 'gildedGainBuffsGilded');
  if (mb) out.ancientGildedBonds = { attack: mb.attack, health: mb.health, label: ANCIENTS.bonds.name, ...grantOriginMod(state) };
  return out;
}

/** Settle. KESHI × DEATH: the fight's deaths join the running count, and each pulse advances the Crown. */
function batch6AfterCombat(state: RunState, a: AncientsState, result: CombatResult): void {
  const kd = effectOf(state, 'avengeAdvanceCrown');
  if (!kd) return;
  const pulses = (result.events ?? []).filter((e) => e.type === 'questTrigger' && e.side === 'player' && e.flag === ANCIENT_CROWN_FLAG).length;
  advanceCrown(state, kd.points * pulses);
}

/** This batch's live power-text values (see `AncientPairing.powerText`). */
function batch6PowerText(state: RunState, text: string, combat: AncientPowerLive): string {
  const a = live(state);
  if (!a) return text;
  const t7 = effectOf(state, 'crownTier7');
  const setlist = discoSetlist(state).map((id) => CARD_INDEX[id]?.name).filter((n): n is string => !!n);
  return text.replace('{mPouch}', String(Math.max(1, state.goldPouchValue ?? 1)))
    .replace('{kDeathLeft}', String(ancientHeroAvengeLeft(state, combat.friendlyDeaths ?? 0) ?? 0))
    .split('{kTier}').join(String(state.tier))
    .replace('{kT7Now}', t7 ? (state.tier >= t7.minTier ? ' **Active now.**' : ` You are Tier **${state.tier}**.`) : '')
    .replace('{qGold}', String(a.quillenMaxGold ?? 0))
    .split('{dSetlist}').join(setlist.length ? ` (${setlist.map((n) => `**${n}**`).join(', ')})` : '');
}

// ── The 2026-11-10 batch B: Kindness / Merrin / Emissary / Emerald Warden ────────────────────────────────────
/** MERRIN × BONDS: the combat buff label (the POWER's name: the key the UI's hero-power tendril route matches). */
export const MERRIN_BONDS_COMBAT_LABEL = 'Pocket Magic';
/** KINDNESS × GENESIS: the tag Great Presence's Discover carries while more than one pick is owed. */
const KINDNESS_GENESIS_TAG: AncientDiscoverTag = 'kindnessGenesis';

/** A Shop spell: a spell that is not a Ruby (what the Shop's spell slot or a Spell Cart sells). */
function isShopSpell(def: CardDef | undefined): boolean {
  return !!def && !!def.spell && !def.ruby;
}

/** "A random Shop spell": Pocket Magic's own pool (the run's Shop spells, your Shop tier or lower). */
function shopSpellPool(state: RunState): CardDef[] {
  return runSpells(state).filter((c) => c.tier <= state.tier);
}

/** EMISSARY × GENESIS (ancient pass 1, owner 2026-11-16): "the spell comes from Tier 3 or higher". The run's Shop spells
 *  of Tier `minTier` up to your Shop tier; below Tier `minTier` the ceiling is `minTier` itself, so the grant is never
 *  empty early (judgement call). Without `minTier`: the plain Shop spell pool. */
function vgSpellPool(state: RunState): CardDef[] {
  const min = effectOf(state, 'spellsGrantShopSpell')?.minTier;
  if (!min) return shopSpellPool(state);
  const cap = Math.max(min, state.tier);
  return runSpells(state).filter((c) => c.tier >= min && c.tier <= cap);
}

/** "A random minion of your Tier": Vanguard's own pool (the run's buyable minions of EXACTLY your Shop tier). */
function tierMinionPool(state: RunState): CardDef[] {
  return poolOf(state).buyable.filter((c) => !c.spell && !c.ruby && c.tier === state.tier);
}

/** Mark the Shop buff records pushed since `from` as the picked Ancient's HERO-POWER grants: they leave the button
 *  (R-FX-ANCIENT-TENDRIL-01) and play that Ancient's own tendril (`ancient`, R-FX-ANCIENT-TENDRIL-02). Display only. */
function markHeroPowerGrants(state: RunState, from: number): void {
  const ancient = state.ancients?.picked;
  for (let i = from; i < state.recruitBuffFx.length; i++) {
    const r = state.recruitBuffFx[i]!;
    r.fromHeroPower = true;
    if (ancient) r.ancient = ancient;
  }
}

/** Run a Shop grant whose buff records leave the HERO-POWER button (Hunch × Bonds' route). */
function fromHeroPower(state: RunState, run: () => void): void {
  const from = state.recruitBuffFx.length;
  captureBuffFx(state, undefined, 'spell', run);
  markHeroPowerGrants(state, from);
}

// KINDNESS
/** KINDNESS × GENESIS: what Great Presence's Discover spec carries (empty unless Genesis is picked, so every other run's
 *  spec is byte-identical). */
export function ancientGreatPresenceSpec(state: RunState): { ancientTag?: AncientDiscoverTag } {
  const e = live(state) ? effectOf(state, 'greatPresencePicks') : undefined;
  return e && e.picks > 1 ? { ancientTag: KINDNESS_GENESIS_TAG } : {};
}

/** KINDNESS × DEATH / WAR: Great Presence just fired (inside its Start-of-Turn beat): the named Gift goes to hand too.
 *  The queued Discover keeps its hand slot (`conjureToHand`); a full hand gets none. */
export function ancientAfterGreatPresence(state: RunState): void {
  const e = live(state) ? effectOf(state, 'greatPresenceGrantsCard') : undefined;
  const def = e ? CARD_INDEX[e.cardId] : undefined;
  if (e && def) conjureToHand(state, [def], Math.max(1, e.count));
}

/**
 * KINDNESS × GENESIS: the open Discover is Great Presence's and `index` is about to be taken. Returns the options that
 * stay on offer for the next pick (the rest of the same offer), or undefined when this pick is the last one. Called by
 * the reducer's `discover` case BEFORE the pick; it reopens the offer with `ancientReopenDiscover` after.
 */
export function ancientDiscoverPicksAgain(state: RunState, index: number): string[] | undefined {
  const a = live(state);
  const e = a ? effectOf(state, 'greatPresencePicks') : undefined;
  if (!a || !e || a.discoverTag !== KINDNESS_GENESIS_TAG || !state.discover?.length) return undefined;
  const left = (a.kindnessPicksLeft ?? Math.max(1, e.picks)) - 1;
  const rest = state.discover.filter((_, i) => i !== index);
  if (left <= 0 || rest.length === 0) { a.kindnessPicksLeft = undefined; return undefined; }
  a.kindnessPicksLeft = left;
  return rest;
}

/** KINDNESS × GENESIS: put the rest of Great Presence's offer back up for the next pick. */
export function ancientReopenDiscover(state: RunState, rest: readonly string[]): void {
  const a = live(state);
  if (!a || rest.length === 0) return;
  state.discover = [...rest];
  a.discoverTag = KINDNESS_GENESIS_TAG;
}

/**
 * KINDNESS × BONDS: a Gift is about to be cast from hand on the board minion `target`. Returns the minion next to it
 * that the Gift is also cast on (a random neighbour when it has two, seeded off the run cursor), or undefined. Chosen
 * BEFORE the cast, because a Gift may remove its target (Parting Gifts).
 */
export function ancientGiftAdjacent(state: RunState, def: CardDef, target: BoardCard, casts = 1): BoardCard | undefined {
  if (!live(state) || !def.gift || !effectOf(state, 'giftsCastOnAdjacent')) return undefined;
  const i = state.board.indexOf(target);
  if (i < 0) return undefined;
  const near = [state.board[i - 1], state.board[i + 1]].filter((c): c is BoardCard => !!c);
  if (near.length === 0) return undefined;
  procAncient(state, casts); // KINDNESS × BONDS fires: one per extra cast on the neighbour (R-FX-ANCIENT-PROC-01)
  if (near.length === 1) return near[0];
  const rng = makeRng(state.rngCursor);
  const pick = near[rng.int(near.length)]!;
  state.rngCursor = rng.state();
  return pick;
}

/**
 * FIBBSY × BONDS: a Ruby is about to be cast from hand on `target`, a board minion or a Shop minion. Returns the minion next
 * to it in the same row that the Ruby is also cast on (a random neighbour when it has two, seeded off the run cursor), or
 * undefined. Chosen BEFORE the cast, because a Dark Ruby may consume a neighbour. `casts` = the casts of this one play.
 */
export function ancientRubyAdjacent<T extends BoardCard | ShopCard>(state: RunState, row: readonly T[], target: T, casts: number): T | undefined {
  if (!live(state) || !effectOf(state, 'rubiesCastOnAdjacent')) return undefined;
  const i = row.indexOf(target);
  const near = i < 0 ? [] : [row[i - 1], row[i + 1]].filter((c): c is T => !!c && isMinionId(c.cardId));
  if (near.length === 0) return undefined;
  procAncient(state, casts); // FIBBSY × BONDS fires: one per extra cast on the neighbour (R-FX-ANCIENT-PROC-01)
  if (near.length === 1) return near[0];
  const rng = makeRng(state.rngCursor);
  const pick = near[rng.int(near.length)]!;
  state.rngCursor = rng.state();
  return pick;
}

/** FIBBSY: what one use of Ruby Wealth gets. GENESIS: 1 Special Ruby and 1 Ruby instead of 2 Rubies. */
export function ancientRubyWealthGets(state: RunState): { special: number; plain: number } {
  const e = live(state) ? effectOf(state, 'rubyWealthGets') : undefined;
  return e ? { special: e.special, plain: e.plain } : { special: 0, plain: 2 };
}

// MERRIN
/** MERRIN × GENESIS: Pocket Magic is a Discover of a Shop spell. */
export function ancientPocketMagicDiscovers(state: RunState): boolean {
  return !!live(state) && !!effectOf(state, 'pocketMagicDiscovers');
}

/** MERRIN × WAR: Pocket Magic just handed `spells` to hand. Each casts `mult` times (`castMult`, never lowered). */
export function ancientAfterPocketMagic(state: RunState, spells: readonly BoardCard[]): void {
  const e = live(state) ? effectOf(state, 'pocketMagicCastMult') : undefined;
  if (e) for (const c of spells) c.castMult = Math.max(c.castMult ?? 1, e.mult);
}

/** One spell was cast (`waveAhead` = 1 for a combat cast counted at settle). Returns true on every `every`th. MERRIN ×
 *  TIME: that cast recharges the hero power. EMISSARY × GENESIS: the count only (its Shop spell is paid by the caller;
 *  combat pays its own, live). */
function batchBSpellTick(state: RunState, waveAhead: 0 | 1): boolean {
  const a = live(state);
  const time = effectOf(state, 'spellsRechargePower');
  const count = time ?? effectOf(state, 'spellsGrantShopSpell');
  if (!a || !count) return false;
  a.batchBSpells = (a.batchBSpells ?? 0) + 1;
  const hit = a.batchBSpells % Math.max(1, count.every) === 0;
  // A recharge earned in combat is the new turn's own recharge. In the Shop the button comes back right then.
  if (hit && time && !waveAhead) { state.heroReady = true; a.rechargeFxSeq = (a.rechargeFxSeq ?? 0) + 1; }
  return hit;
}

/** A SPELL WAS CAST in the Shop (`ancientOnSpellCast`, the every-spell chokepoint). MERRIN × TIME: the recharge count.
 *  EMISSARY × GENESIS: every `every`th gets a random Shop spell. MERRIN × BONDS: one minion of each type +a/+h, permanent. */
function batchBOnSpellCast(state: RunState): void {
  const hit = batchBSpellTick(state, 0);
  if (hit) procAncient(state); // MERRIN × TIME / EMISSARY × GENESIS fires (R-FX-ANCIENT-PROC-01)
  if (hit && effectOf(state, 'spellsGrantShopSpell')) conjureToHand(state, vgSpellPool(state), 1);
  const bonds = effectOf(state, 'spellCastBuffsEachType');
  if (!bonds) return;
  const each = bannerRecipientsOf(state);
  if (each.length > 0) procAncient(state); // MERRIN × BONDS fires (R-FX-ANCIENT-PROC-01)
  if (each.length > 0) fromHeroPower(state, () => { for (const c of each) addBuff(c, ANCIENTS.bonds.name, bonds.attack, bonds.health); });
}

// EMISSARY
/** EMISSARY × WAR / BONDS: United Front's shape (read by `fireShopUnitedFront`; combat reads its own mod). */
/**
 * EVERY ANCIENT START OF COMBAT UNDER COMBAT PROWESS (owner bug report 2026-11-27: "combat prowess didnt trigger"; owner
 * ruling, same day: "All of them", R-PROWESS-ANCIENT-SOC-01). Rune of Combat Prowess replays your Start of Combat effects
 * at End of Turn (`socRuneReplaysOf`), and an Ancient pairing's Start of Combat is one of them. Each replay mirrors its
 * combat block in `simulate.ts` (the `ancient*` Start-of-Combat section of `socRunLevel`) with the family's SHOP
 * semantics: every grant is PERMANENT (stats, keywords, the gild, the Rally graft), a copy is a real card (a summoned copy
 * goes to hand when the board is full), a membership no-op leaves nothing, and random picks draw the run's `rngCursor`.
 * Each `fire` reads ONLY the state it is handed (the projection fires a clone).
 *
 * Deliberately NOT replayed (no Shop meaning, so absent from the list):
 *  · `socMateCopiesShareStats` (Magician × War, Duos): it needs the teammate's board, which a run never holds in the Shop
 *    (only its type counts, `DuosRunState.mateTribes`), and its other half lands on the teammate's run.
 *  · `socEnemyCopy`: no pairing uses the primitive any more (Flash × Time became `flashClaimGivesStats` in ancient pass 2).
 */
export interface AncientSocShopReplay {
  label: string;
  /** None opens its own nested recruit trigger (a Shout replay diffs inside the caller's scope, Double Bill's shape). */
  fire: (state: RunState) => void;
}

/** GILD an end of the board for good (Indy × Time: right-most; Cindy × War: left-most). Already Gilded: nothing. */
function shopSocGildEnd(st: RunState, end: 'left' | 'right'): void {
  const m = end === 'left' ? st.board[0] : st.board[st.board.length - 1];
  const d = m ? CARD_INDEX[m.cardId] : undefined;
  if (!m || !d || m.golden || d.spell || d.ruby) return;
  procAncient(st);
  gildMinion(m, st);
}

/** An EXACT copy of `src` beside it; a full board sends it to hand instead (hand full too: nothing). */
function shopSocCopy(st: RunState, src: BoardCard): void {
  if (st.board.length < CONFIG.boardMax) st.board.splice(st.board.indexOf(src) + 1, 0, exactBoardCopy(st, src));
  else if (st.hand.length < handCap(st)) st.hand.push(exactBoardCopy(st, src));
}

/** Braum's `ancientSocBuffAll` shape (Braum / Flint / Priestess × War): every friendly minion, or every one of `tribe`. */
function shopSocBuffAll(st: RunState, attack: number, health: number, tribe?: Tribe): void {
  if (attack <= 0 && health <= 0) return;
  const band = st.board.filter((m) => !tribe || isTribe(m, tribe));
  if (band.length === 0) return;
  procAncient(st);
  for (const m of band) addBuff(m, ANCIENTS.war.name, attack, health);
}

/** The grafted Rally Nadja × War gives, marked so a later End of Turn grows the one graft instead of stacking another. */
const NADJA_SOC_RALLY = 'ancientSocRally';

export function ancientSocShopReplays(state: RunState): AncientSocShopReplay[] {
  const out: AncientSocShopReplay[] = [];
  if (!live(state)?.picked) return out;
  const label = getHero(state.heroId).power.name;
  const add = (fire: (st: RunState) => void): void => { out.push({ label, fire }); };
  batchDSocShopReplays(state, add); // RUNESMITH × DEATH / WAR, GUARDIAN × WAR
  // INDY × TIME: the right-most minion becomes Gilded. CINDY × WAR (Duos): the left-most.
  if (effectOf(state, 'socGildRightmost')) add((st) => shopSocGildEnd(st, 'right'));
  if (effectOf(state, 'socGildLeftmost')) add((st) => shopSocGildEnd(st, 'left'));
  // XEROX × WAR: a copy of your highest-Health minion (ties: left-most).
  if (effectOf(state, 'socCopyTopHealth')) add((st) => {
    const src = topBy(st.board, 'health');
    if (!src) return;
    procAncient(st);
    shopSocCopy(st, src);
  });
  // BRAUM × WAR: +a/+h x the Gilded minions played this game. FLINT × WAR: Dwarves, x Dwarves bought this game.
  // PRIESTESS × WAR (Duos): x the cards passed this game.
  if (effectOf(state, 'socBuffPerGildedPlayed')) add((st) => {
    const w = effectOf(st, 'socBuffPerGildedPlayed');
    const n = live(st)?.bramGildedPlays ?? 0;
    if (w && n > 0) shopSocBuffAll(st, w.attack * n, w.health * n);
  });
  if (effectOf(state, 'socBuffTribePerBought')) add((st) => {
    const w = effectOf(st, 'socBuffTribePerBought');
    const n = Math.max(0, live(st)?.flintDwarvesBought ?? 0);
    if (w && n > 0) shopSocBuffAll(st, w.attack * n, w.health * n, w.tribe);
  });
  if (effectOf(state, 'socBuffTribePerPlayed')) add((st) => { // TIFF × WAR: Dragons, x Dragons played this game
    const w = effectOf(st, 'socBuffTribePerPlayed');
    const n = Math.max(0, live(st)?.dragonsPlayed ?? 0);
    if (w && n > 0) shopSocBuffAll(st, w.attack * n, w.health * n, w.tribe);
  });
  if (effectOf(state, 'socBuffPerPass')) add((st) => {
    const w = effectOf(st, 'socBuffPerPass');
    const n = w ? ancientPassesThisGame(st) : 0;
    if (w && n > 0) shopSocBuffAll(st, w.attack * n, w.health * n);
  });
  // BRAUM × BONDS: your Neutral minions triple their stats (each gains twice its current Attack and Health).
  if (effectOf(state, 'socTripleNeutrals')) add((st) => {
    const band = st.board.filter((m) => {
      const d = CARD_INDEX[m.cardId];
      return isTribe(m, 'neutral') && !d?.tribe2 && !d?.universalTribe && !m.allTribes && !(m.addedTribes?.length) && !m.unityTribes;
    });
    if (band.length === 0) return;
    procAncient(st);
    const before = band.map((m) => ({ m, a: Math.max(0, m.attack), h: Math.max(0, m.health) }));
    for (const { m, a, h } of before) if (a > 0 || h > 0) addBuff(m, ANCIENTS.bonds.name, a * 2, h * 2);
  });
  // GORUN × GENESIS: the two left-most minions gain Ward and Flurry.
  if (effectOf(state, 'socWardFlurry')) add((st) => { ancientShopSocWardFlurry(st); });
  // MIDAS × WAR: a random minion without Ward gains it, once for every Gilded minion you control.
  if (effectOf(state, 'socWardPerGilded')) add((st) => {
    let n = st.board.filter((m) => m.golden).length;
    const open = st.board.filter((m) => !m.keywords.includes('DS'));
    if (n <= 0 || open.length === 0) return;
    procAncient(st);
    const rng = makeRng(st.rngCursor);
    while (n > 0 && open.length > 0) {
      const m = open.splice(rng.int(open.length), 1)[0]!;
      m.keywords = [...m.keywords, 'DS'];
      n--;
    }
    st.rngCursor = rng.state();
  });
  // GORUN × TIME: each of your minions gains Blade Mastery once (its current grant; no attack is counted).
  if (effectOf(state, 'socBladeMastery')) add((st) => {
    if (!hasPower(st, 'bladeMastery') || st.board.length === 0) return;
    const grant = bladeMasteryGrantOf(st);
    procAncient(st);
    for (const m of st.board) addBuff(m, 'Blade Mastery', grant, 0);
  });
  // DRAKKO × WAR: a random minion +a/+h, repeated for every Shout triggered this turn (each step re-drawn).
  if (effectOf(state, 'socBuffPerShout')) add((st) => {
    const w = effectOf(st, 'socBuffPerShout');
    if (!w || (w.attack <= 0 && w.health <= 0) || st.board.length === 0) return;
    procAncient(st);
    const reps = 1 + Math.max(0, st.shoutFiresThisTurn ?? 0);
    const rng = makeRng(st.rngCursor);
    for (let r = 0; r < reps && st.board.length > 0; r++) addBuff(st.board[rng.int(st.board.length)]!, ANCIENTS.war.name, w.attack, w.health);
    st.rngCursor = rng.state();
  });
  // BRACKUS × WAR: a copy of your left-most Tier 7 minion (and a plain copy to hand, when the pairing says so).
  if (effectOf(state, 'socCopyTier7')) add((st) => {
    const src = st.board.find((m) => { const d = CARD_INDEX[m.cardId]; return d?.tier === 7 && !d.spell; });
    const def = src ? CARD_INDEX[src.cardId] : undefined;
    if (!src || !def) return;
    procAncient(st);
    if (effectOf(st, 'socCopyTier7')?.toHand) conjureToHand(st, [def], 1);
    shopSocCopy(st, src);
  });
  // AUCTIONEER × TIME: your left-most and right-most Shouts trigger (one Shout minion: once). DRAKKO × TIME (`alsoSoc`):
  // the left-most alone. Through `replayBattlecry`, so every Shout multiplier and tally hears it (Double Bill's rule).
  const edgeLeftOnly = !!effectOf(state, 'eotTriggerLeftmostShout')?.alsoSoc;
  if (effectOf(state, 'socTriggerEdgeShouts') || edgeLeftOnly) add((st) => {
    const shouters = st.board.filter((c) => { const d = CARD_INDEX[c.cardId]; return !!d && hasBattlecry(d); });
    if (shouters.length === 0) return;
    const edges = edgeLeftOnly ? [shouters[0]!] : [...new Set([shouters[0]!, shouters[shouters.length - 1]!])];
    procAncient(st);
    for (const c of edges) if (st.board.includes(c)) replayBattlecry(st, c);
  });
  // NADJA × WAR: the left-most minion gains Rally: give your minions +attack x the Gold spent this turn (itself included;
  // `fixed`, so a Gilded body gives the same). Kept for good: a later End of Turn grows the same graft.
  if (effectOf(state, 'socRallyPerGoldSpent')) add((st) => {
    const lead = st.board[0];
    const atk = ancientNadjaRallyAttack(st);
    if (!lead || atk <= 0) return;
    procAncient(st);
    const had = lead.grantedEffects?.find((e) => e.do === 'rallyBuff' && e.params?.[NADJA_SOC_RALLY] === true);
    if (had) had.params = { ...had.params, attack: (typeof had.params?.attack === 'number' ? had.params.attack : 0) + atk };
    else (lead.grantedEffects ??= []).push({ on: 'onAttack', do: 'rallyBuff', params: { attack: atk, health: 0, self: true, fixed: true, [NADJA_SOC_RALLY]: true } });
    if (!lead.keywords.includes('RL')) lead.keywords = [...lead.keywords, 'RL'];
  });
  // ROSSLER × BONDS: destroy the lowest-Health board minion (a real Shop death) and give its stats to 2 others, for good.
  if (effectOf(state, 'socDestroyLowestGiveStats')) add((st) => { rosslerShopBonds(st); });
  return out;
}

/** GORUN × GENESIS under Combat Prowess: the two left-most board minions gain Ward and Flurry, for good. Returns whether
 *  anyone gained. */
export function ancientShopSocWardFlurry(state: RunState): boolean {
  const wf = effectOf(state, 'socWardFlurry');
  if (!wf) return false;
  const front = state.board.slice(0, Math.max(0, wf.count));
  let hit = false;
  for (const m of front) {
    for (const kw of ['W', 'DS'] as const) if (!m.keywords.includes(kw)) { m.keywords = [...m.keywords, kw]; hit = true; }
  }
  if (hit) procAncient(state);
  return hit;
}

export function ancientUnitedFrontShape(state: RunState): { reps: number; all: boolean } {
  if (!live(state)) return { reps: 1, all: false };
  return { reps: Math.max(1, effectOf(state, 'unitedFrontReps')?.times ?? 1), all: !!effectOf(state, 'unitedFrontHitsAll') };
}

/** EMISSARY × TIME: United Front fires at End of Turn, so it has no Start of Combat fire. */
export function ancientUnitedFrontAtEot(state: RunState): boolean {
  return !!live(state) && !!effectOf(state, 'unitedFrontAtEndOfTurn');
}

/** EMISSARY × FORTUNE: is this Shop spell free right now (the first Shop spell bought this turn)? */
export function ancientFirstSpellFree(state: RunState, cardId: string): boolean {
  const a = live(state);
  if (!a || !effectOf(state, 'firstShopSpellFree') || !isShopSpell(CARD_INDEX[cardId])) return false;
  return sincePairing(state, 'shopSpells', shopSpellsBoughtThisTurn(state)) === 0; // the run-wide count (`applySpellBought`): Scrollz reads the same one
}

// EMERALD WARDEN
/** EMERALD WARDEN × FORTUNE: the price cap of a Shop minion of your current Shop tier (undefined = no cap). */
export function ancientTierPrice(state: RunState, offer: { cardId: string; starform?: true }): number | undefined {
  const e = live(state) ? effectOf(state, 'tierMinionsCost') : undefined;
  const def = e && !offer.starform ? CARD_INDEX[offer.cardId] : undefined;
  return e && def && !def.spell && !def.ruby && def.tier === state.tier ? Math.max(0, e.price) : undefined;
}

/**
 * EMERALD WARDEN × WAR / GENESIS / BONDS: keep Vanguard's button in step with the Shop tier. At `tier`+ the power is
 * also a button (untargeted, `cost` Gold, the plain once-per-turn charge); below it Vanguard stays the passive it is,
 * so the button, the coin and the reducer's gates never promise a use that is not there. Called at the pick and at the
 * reducer's every-action boundary (whatever raised the tier). Touches only its own pairing's shape.
 */
export function ancientSyncVanguard(state: RunState): void {
  const a = live(state);
  const e = a?.picked ? effectOf(state, 'vanguardActive') : undefined;
  if (!a || !e) return;
  const on = state.tier >= e.tier;
  if (on === (a.powerOverride?.passive === false)) return;
  a.powerOverride = on ? { passive: false, untargeted: true, cost: e.cost } : undefined;
}

/** EMERALD WARDEN × WAR: the spell Vanguard casts (Waking Rift), so the power's hover can preview it the way Hunch's
 *  does (owner ask 2026-11-22). Undefined for any other pairing. */
export function ancientVanguardSpellId(state: RunState): string | undefined {
  const e = live(state) ? effectOf(state, 'vanguardActive') : undefined;
  return e?.act === 'castSpell' ? e.spellId : undefined;
}

/**
 * EMERALD WARDEN × WAR / GENESIS / BONDS: Vanguard was pressed (the reducer's `vanguard` branch; the Gold and the turn's
 * charge are the shared block's). Returns false when it could do nothing, so the press is refused and costs nothing.
 * WAR: cast the spell through `castSpell`, from the hero power. GENESIS: Discover a Tier 7 minion. BONDS: a random minion
 * of your most common type (your Shop tier or lower) to hand. `reps` = the power's repeats (Rune of Wishbone).
 */
export function ancientVanguardActivate(state: RunState, reps: number): boolean {
  const e = live(state) ? effectOf(state, 'vanguardActive') : undefined;
  if (!e || state.tier < e.tier) return false;
  if (e.act === 'castSpell') {
    const spell = e.spellId ? CARD_INDEX[e.spellId] : undefined;
    if (!spell?.spell || state.board.length === 0) return false;
    for (let r = 0; r < reps; r++) castSpell(state, spell, undefined, 'hero');
    return true;
  }
  if (e.act === 'discoverTier7') {
    if (state.hand.length >= handCap(state) || !poolOf(state).buyable.some((c) => !c.spell && !c.ruby && c.tier === 7)) return false;
    for (let r = 0; r < reps; r++) queueDiscover(state, { kind: 'minion', tier: 7, exactTier: 7 });
    return true;
  }
  const tribe = dominantBoardTribe(state);
  const pool = tribe ? poolOf(state).buyable.filter((c) => !c.spell && !c.ruby && c.tier <= state.tier && defIsTribe(c, tribe, state)) : [];
  if (pool.length === 0 || state.hand.length >= handCap(state)) return false;
  conjureToHand(state, pool, reps);
  return true;
}

// SHARED: the End-of-Turn entry, the hero Avenge, the pick, combat, settle, the live text.
/** Is one of this batch's End-of-Turn pairings live (the `ancientBatchBEot` recurring entry)? */
export function ancientBatchBEotLive(state: RunState): boolean {
  return !!live(state) && (!!effectOf(state, 'eotRandomShopSpells') || !!effectOf(state, 'unitedFrontAtEndOfTurn') || !!effectOf(state, 'eotTierMinion') || !!effectOf(state, 'eotRubyEachMinion')
    || !!effectOf(state, 'eotGoldPerRune') || !!effectOf(state, 'eotBannersPerRune') || !!effectOf(state, 'eotTakeTopTierOffer') || !!effectOf(state, 'eotExhibition'));
}

/** This batch's End of Turn (the Ancient of Time's). KINDNESS: `count` random Shop spells to hand. EMISSARY: United
 *  Front, a permanent Shop buff. EMERALD WARDEN: a random minion of your Tier to hand. `apply` is the recurring
 *  runner's `step` (one itemized wave). A full hand gets no card. */
export function ancientRunBatchBEot(state: RunState, apply: (run: () => void) => void): void {
  if (!live(state)) return;
  const spells = effectOf(state, 'eotRandomShopSpells');
  if (spells) conjureToHand(state, shopSpellPool(state), Math.max(1, spells.count));
  if (effectOf(state, 'unitedFrontAtEndOfTurn')) apply(() => { fireShopUnitedFront(state); });
  if (effectOf(state, 'eotTierMinion')) conjureToHand(state, tierMinionPool(state), 1);
  batchDEot(state, apply); // RUNESMITH × FORTUNE, GUARDIAN × BONDS, HARLAN × TIME, ODELLE × TIME
  // FIBBSY × TIME: a real Ruby cast on each board minion, left to right, all in one wave (the Lapidary rune's Ruby path, so
  // Ruby strength and every "when you cast a Ruby" watcher count).
  if (effectOf(state, 'eotRubyEachMinion')) apply(() => {
    const rb = rubyStatBonus(state);
    for (const c of [...state.board]) if (state.board.includes(c)) { addBuff(c, 'Ruby', 1 + rb.attack, 1 + rb.health); fireOnRubyPlayed(state, c, 1 + rb.attack, 1 + rb.health); }
  });
}

/** The `questTrigger` flag Emerald Warden × Death's combat payout pulses (settle marks the turn's one spent). */
export const ANCIENT_EW_AVENGE_FLAG = 'ancientEwAvenge';

/** EMERALD WARDEN × DEATH: " Used this turn." once the turn's one payout has happened (a combat payout shows the moment
 *  the replay reaches it, R-ANCSYS-04), else nothing. */
function ewAvengeUsedText(state: RunState, combat: AncientPowerLive): string {
  const e = effectOf(state, 'avengeTierMinion');
  if (!e?.oncePerTurn) return '';
  return live(state)?.ewAvengeWave === state.wave || (combat.ewAvengeFired ?? 0) > 0 ? ' Used this turn.' : '';
}

/** This batch's hero Avenge N (Merrin 3, Emissary 4, Emerald Warden 6), or undefined when none is picked. */
function batchBAvenge(state: RunState): number | undefined {
  const e = effectOf(state, 'avengeRandomShopSpell') ?? effectOf(state, 'avengeUnitedFront') ?? effectOf(state, 'avengeTierMinion');
  return e ? Math.max(1, e.every) : undefined;
}

/** A friendly minion died in the Shop: the running count ticks, and every Nth death fires the Avenge right then.
 *  MERRIN: a random Shop spell to hand. EMISSARY: United Front (permanent). EMERALD WARDEN: a random minion of your Tier. */
function batchBShopDeath(state: RunState, a: AncientsState): void {
  const every = batchBAvenge(state);
  if (!every) return;
  a.batchBDeaths = ((a.batchBDeaths ?? 0) + 1) % every;
  if (a.batchBDeaths !== 0) return;
  // Each pays as one Ancient fire (R-FX-ANCIENT-PROC-01); Emerald Warden's spent once-per-turn fire is not one.
  if (effectOf(state, 'avengeRandomShopSpell')) { procAncient(state); conjureToHand(state, shopSpellPool(state), 1); }
  const ew = effectOf(state, 'avengeTierMinion');
  // EMERALD WARDEN × DEATH (ancient pass 1): once per turn. A fire past the turn's one is spent (the count still moves).
  if (ew && !(ew.oncePerTurn && a.ewAvengeWave === state.wave)) {
    if (ew.oncePerTurn) a.ewAvengeWave = state.wave;
    procAncient(state);
    conjureToHand(state, tierMinionPool(state), 1);
  }
  if (effectOf(state, 'avengeUnitedFront')) { procAncient(state); fromHeroPower(state, () => { fireShopUnitedFront(state); }); }
}

/** The pick-time stamp. EMERALD WARDEN: a Shop already at Tier 6 has Vanguard's button from the pick. */
/** This batch's combat halves (read per side; they ride a snapshot like every Ancient mod). */
function batchBCombatMods(state: RunState): Partial<QuestCombatMods> {
  const out: Partial<QuestCombatMods> = {};
  const a = live(state);
  if (!a?.picked) return out;
  const tick = a.batchBDeaths ?? 0;
  // MERRIN / EMERALD WARDEN × DEATH: Gorr's Avenge channel over the pool's ids (a live random `toHand` per fire).
  const md = effectOf(state, 'avengeRandomShopSpell');
  if (md) out.ancientGorrAvenge = { every: md.every, tick, ids: shopSpellPool(state).map((c) => c.id), label: ANCIENTS.death.name };
  const ed = effectOf(state, 'avengeTierMinion');
  if (ed) {
    // Once per turn (ancient pass 1): the fight may pay only when the Shop has not already, and flags its payout so
    // settle marks the turn spent.
    const limit = ed.oncePerTurn ? { limit: a.ewAvengeWave === state.wave ? 0 : 1, flag: ANCIENT_EW_AVENGE_FLAG } : {};
    out.ancientGorrAvenge = { every: ed.every, tick, ids: tierMinionPool(state).map((c) => c.id), label: ANCIENTS.death.name, ...limit };
  }
  const mb = effectOf(state, 'spellCastBuffsEachType');
  if (mb) out.ancientSpellBanners = { attack: mb.attack, health: mb.health, label: MERRIN_BONDS_COMBAT_LABEL };
  // EMISSARY: Death's Avenge, War's repeat, Bonds' reach, one field. Time has no combat half at all.
  const vd = effectOf(state, 'avengeUnitedFront');
  const vw = effectOf(state, 'unitedFrontReps');
  const vb = effectOf(state, 'unitedFrontHitsAll');
  if (vd || vw || vb) {
    out.ancientFrontShape = {
      label: ANCIENTS[a.picked].name,
      ...(vd ? { avenge: { every: vd.every, tick, mult: unitedFrontMult(state) } } : {}),
      ...(vw ? { reps: Math.max(1, vw.times) } : {}),
      ...(vb ? { all: true } : {}),
    };
  }
  const mt = effectOf(state, 'spellsRechargePower');
  if (mt) out.ancientProcOn = { ...out.ancientProcOn, spellEvery: { every: Math.max(1, mt.every), tick: (a.batchBSpells ?? 0) % Math.max(1, mt.every) } }; // MERRIN × TIME's proc at the crossing cast (R-FX-ANCIENT-PROC-01)
  const vg = effectOf(state, 'spellsGrantShopSpell');
  if (vg) out.ancientSpellCountGrant = { every: vg.every, tick: (a.batchBSpells ?? 0) % Math.max(1, vg.every), label: ANCIENTS.genesis.name, ...(vg.minTier ? { ids: vgSpellPool(state).map((c) => c.id) } : {}) };
  return out;
}

/** Settle. The fight's deaths join the running Avenge count (its fires already resolved mid-fight), and its casts join
 *  the running spell count (Emissary's Shop spells already flew to hand mid-fight; Merrin's recharge is the new turn's). */
function batchBAfterCombat(state: RunState, a: AncientsState, result: CombatResult): void {
  // EMERALD WARDEN × DEATH: the fight's payout spends this turn's one.
  if (effectOf(state, 'avengeTierMinion')?.oncePerTurn && (result.events ?? []).some((e) => e.type === 'questTrigger' && e.side === 'player' && e.flag === ANCIENT_EW_AVENGE_FLAG)) a.ewAvengeWave = state.wave;
  for (let i = 0; i < (result.playerSpellsCast ?? 0); i++) batchBSpellTick(state, 1);
}

/** This batch's live power-text values (see `AncientPairing.powerText`). Live through a fight off the replay's friendly
 *  deaths and spell casts so far (R-REALTIME-01), the Hunch / Nadja shape. */
function batchBPowerText(state: RunState, text: string, combat: AncientPowerLive): string {
  const a = live(state);
  if (!a) return text;
  const left = String(ancientHeroAvengeLeft(state, combat.friendlyDeaths ?? 0) ?? 0);
  const count = effectOf(state, 'spellsRechargePower') ?? effectOf(state, 'spellsGrantShopSpell');
  const every = Math.max(1, count?.every ?? 1);
  const spellsLeft = String(count ? every - (((a.batchBSpells ?? 0) + (state.fxSpellsCastPreview ?? 0)) % every) : 0);
  const free = effectOf(state, 'firstShopSpellFree') ? (sincePairing(state, 'shopSpells', shopSpellsBoughtThisTurn(state)) === 0 ? ' Ready this turn.' : ' Used this turn.') : '';
  const va = effectOf(state, 'vanguardActive');
  const top = va?.act === 'topTribeMinion' ? dominantBoardTribe(state) : null;
  return text.replace('{mrDeathLeft}', left).replace('{vDeathLeft}', left).replace('{ewDeathLeft}', left)
    .replace('{mrCharge}', pocketChargeText(state, combat.friendlyDeaths ?? 0)).replace('{mrUsesLeft}', String(Math.max(0, (a.powerOverride?.usesPerTurn ?? 1) - (state.heroUsesThisTurn ?? 0))))
    .replace('{mrTimeLeft}', spellsLeft).replace('{vGenesisLeft}', spellsLeft)
    .replace('{vFreeNow}', free)
    .split('{vN}').join(String(state.spellsCast * unitedFrontMult(state)))
    .split('{ewTier}').join(String(state.tier))
    .replace('{ewNow}', va ? (state.tier >= va.tier ? ' **Active now.**' : ` You are Tier **${state.tier}**.`) : '')
    .replace('{ewDeathUsed}', ewAvengeUsedText(state, combat))
    .replace('{ewTribe}', top ? ` (**${top.charAt(0).toUpperCase()}${top.slice(1)}**)` : '');
}

// ── The 2026-11-10 batch A: Rascal / Gambler / Pete / Foreman Flint / Juggler ────────────────────────────────
/** The `questTrigger` flags this batch's combat Avenges pulse (settle and the replay count them). */
export const ANCIENT_ALLIN_FLAG = 'ancientAllInGold';
export const ANCIENT_DICE_LOCK_FLAG = 'ancientDiceLock';
/** JUGGLER: the card his power grants. */
export const CARNIVAL_COIN_ID = 'carnivalcoin';

const tribeName = (t: Tribe | null | undefined): string => (t ? ` (**${t.charAt(0).toUpperCase()}${t.slice(1)}**)` : '');

/** A Shop grant from the hero power: one buff-FX step, sourced at the hero-power button (the Gildmaster × Bonds shape),
 *  so each trigger reads as its own beat from the power that caused it. */
function powerBuff(state: RunState, run: () => void): void {
  const from = state.recruitBuffFx.length;
  captureBuffFx(state, undefined, 'spell', run);
  markHeroPowerGrants(state, from);
}

/** The run's buyable `tribe` minions at your Shop tier or lower ("a random Dwarf": the Rune of Body Counting pick). */
function tribePool(state: RunState, tribe: Tribe): CardDef[] {
  return poolOf(state).buyable.filter((c) => !c.spell && !c.ruby && c.tier <= state.tier && defIsTribe(c, tribe, state));
}

/** This batch's hero Avenge, when one is picked: its N and the carried running count (Rascal 4, Gambler 4, Flint 4).
 *  Juggler's and Pete's ride Gildmaster's / Tradesman's primitives. */
function batchAAvengeOf(state: RunState): { every: number; tick: number } | undefined {
  const a = live(state);
  if (!a) return undefined;
  const r = effectOf(state, 'avengeAllInGold');
  if (r) return { every: Math.max(1, r.every), tick: a.rascalDeaths ?? 0 };
  const g = effectOf(state, 'avengeReduceDiceLock');
  if (g) return { every: Math.max(1, g.every), tick: a.gamblerDeaths ?? 0 };
  const f = effectOf(state, 'avengeGrantTribeMinion');
  if (f) return { every: Math.max(1, f.every), tick: a.flintDeaths ?? 0 };
  const d = effectOf(state, 'avengeGiveWard') ?? effectOf(state, 'avengeBuyoutDiscount'); // GUARDIAN / HARLAN × DEATH
  if (d) return { every: Math.max(1, d.every), tick: a.batchDDeaths ?? 0 };
  return undefined;
}

/** GAMBLER × DEATH: the Dice lock ends `turns` sooner (never before the current turn). Not locked: nothing. */
function reduceDiceLock(state: RunState, turns: number): void {
  const until = state.heroDiceLockUntil ?? 0;
  if (turns <= 0 || until <= state.wave) return;
  state.heroDiceLockUntil = Math.max(state.wave, until - turns);
}

/** A friendly minion died in the Shop (called from `ancientHeroAvengeShopDeath`, so every Shop death path once). The
 *  running count of whichever Avenge is picked ticks; every Nth death fires it right then. RASCAL: All In's next payout
 *  gains the Gold. GAMBLER: the Dice lock ends a turn sooner. FLINT: a random Dwarf to hand (hand full: none). */
function batchAShopDeath(state: RunState, a: AncientsState): void {
  const r = effectOf(state, 'avengeAllInGold');
  if (r) {
    a.rascalDeaths = ((a.rascalDeaths ?? 0) + 1) % Math.max(1, r.every);
    if (a.rascalDeaths === 0) { a.rascalPot = (a.rascalPot ?? 0) + r.gold; procAncient(state); } // RASCAL × DEATH fires (R-FX-ANCIENT-PROC-01)
  }
  const g = effectOf(state, 'avengeReduceDiceLock');
  if (g) {
    a.gamblerDeaths = ((a.gamblerDeaths ?? 0) + 1) % Math.max(1, g.every);
    if (a.gamblerDeaths === 0) { reduceDiceLock(state, g.turns); procAncient(state); } // GAMBLER × DEATH fires (R-FX-ANCIENT-PROC-01)
  }
  const f = effectOf(state, 'avengeGrantTribeMinion');
  if (f) {
    a.flintDeaths = ((a.flintDeaths ?? 0) + 1) % Math.max(1, f.every);
    if (a.flintDeaths === 0) procAncient(state); // FLINT × DEATH fires (R-FX-ANCIENT-PROC-01)
    if (a.flintDeaths === 0 && state.hand.length < handCap(state)) conjureToHand(state, tribePool(state, f.tribe), 1);
  }
}

/** This batch's combat halves (read per side; they ride a snapshot like every Ancient mod). RASCAL / GAMBLER × DEATH: Cassen's
 *  pulse (counted at settle). FLINT × DEATH: Gorr's live hand grant over the Dwarf pool; × WAR: Braum's Start-of-Combat
 *  grant, narrowed to Dwarves, pre-multiplied by the Dwarves bought this game (nothing is bought mid-fight). */
function batchACombatMods(state: RunState): Partial<QuestCombatMods> {
  const out: Partial<QuestCombatMods> = {};
  const a = live(state);
  if (!a?.picked) return out;
  const r = effectOf(state, 'avengeAllInGold');
  if (r) out.ancientAvengePulse = { every: r.every, tick: a.rascalDeaths ?? 0, flag: ANCIENT_ALLIN_FLAG, label: ANCIENTS.death.name };
  const g = effectOf(state, 'avengeReduceDiceLock');
  if (g) out.ancientAvengePulse = { every: g.every, tick: a.gamblerDeaths ?? 0, flag: ANCIENT_DICE_LOCK_FLAG, label: ANCIENTS.death.name };
  const f = effectOf(state, 'avengeGrantTribeMinion');
  if (f) out.ancientGorrAvenge = { every: f.every, tick: a.flintDeaths ?? 0, ids: tribePool(state, f.tribe).map((c) => c.id), label: ANCIENTS.death.name };
  const w = effectOf(state, 'socBuffTribePerBought');
  const bought = Math.max(0, a.flintDwarvesBought ?? 0);
  if (w && bought > 0) out.ancientSocBuffAll = { attack: w.attack * bought, health: w.health * bought, label: ANCIENTS.war.name, tribe: w.tribe };
  const wp = effectOf(state, 'socBuffTribePerPlayed'); // TIFF × WAR: the same grant, x the Dragons played this game
  const played = Math.max(0, a.dragonsPlayed ?? 0);
  if (wp && played > 0) out.ancientSocBuffAll = { attack: wp.attack * played, health: wp.health * played, label: ANCIENTS.war.name, tribe: wp.tribe };
  return out;
}

/** Settle: the fight's deaths join this batch's running Avenge count, and its flagged pulses pay. RASCAL: each pulse adds
 *  the Gold to All In's next payout. GAMBLER: each pulse ends the Dice lock a turn sooner. FLINT: its Dwarves already
 *  flew to hand mid-fight. */
function batchAAfterCombat(state: RunState, a: AncientsState, result: CombatResult): void {
  const pulses = (flag: string): number => (result.events ?? []).filter((e) => e.type === 'questTrigger' && e.side === 'player' && e.flag === flag).length;
  const r = effectOf(state, 'avengeAllInGold');
  if (r) {
    const got = pulses(ANCIENT_ALLIN_FLAG);
    if (got > 0) a.rascalPot = (a.rascalPot ?? 0) + got * r.gold;
  }
  const g = effectOf(state, 'avengeReduceDiceLock');
  if (g) reduceDiceLock(state, pulses(ANCIENT_DICE_LOCK_FLAG) * g.turns);
}

/** RASCAL × TIME: Start of Turn, gain the Gold, on its own beat (R-SOT-BEAT-01). */
function batchAStartOfTurn(state: RunState): void {
  const e = live(state) ? effectOf(state, 'sotGainGold') : undefined;
  if (e && e.gold > 0) recordSotBeat(state, { kind: 'hero', id: state.heroId, label: ANCIENTS.time.name }, () => gainGold(state, e.gold));
}

// ── Rascal (All In) hooks ────────────────────────────────────────────────────────────────────────────────────
/** RASCAL: the Gold an Ancient adds to All In's payout, `turns` turns after its last use (`allInPayoutOf`, so the button
 *  tally, the text and the reducer read one number). FORTUNE: `perTurn` more per turn. DEATH: the Gold its Avenges added. */
export function ancientAllInExtra(state: RunState, turns: number): number {
  const a = live(state);
  if (!a) return 0;
  const f = effectOf(state, 'allInGrowth');
  const d = effectOf(state, 'avengeAllInGold');
  return (f ? f.perTurn * Math.max(0, turns) : 0) + (d ? Math.max(0, a.rascalPot ?? 0) : 0);
}

/** RASCAL × TIME: All In is passive (its work is the Start-of-Turn Gold). */
export function ancientAllInPassive(state: RunState): boolean {
  return !!live(state) && !!effectOf(state, 'sotGainGold');
}

/** RASCAL: All In just paid `paid` Gold (the reducer's `allIn` branch, Rune of Wishbone / Empowerment's repeat included).
 *  DEATH: the Avenge Gold it carried is spent. WAR: your minions gain +a/+h per Gold paid, permanently (one lump, from
 *  the hero-power button). BONDS: the rest of this turn, Shop minions and spells cost less (once per turn). */
export function ancientAfterAllIn(state: RunState, paid: number): void {
  const a = live(state);
  if (!a) return;
  if (effectOf(state, 'avengeAllInGold')) a.rascalPot = 0;
  const w = effectOf(state, 'allInBuffPerGold');
  if (w && paid > 0 && state.board.length > 0) {
    const all = [...state.board];
    powerBuff(state, () => { for (const c of all) addBuff(c, ANCIENTS.war.name, w.attack * paid, w.health * paid); });
  }
  rascalBondsDiscount(state, a);
}

/** RASCAL × BONDS: this turn's discount (once per turn). From All In, or from the pick when All In was used earlier
 *  that turn (`pickTurnPowerUse`). */
function rascalBondsDiscount(state: RunState, a: AncientsState): void {
  const b = effectOf(state, 'allInTurnDiscount');
  if (b && a.rascalDiscountWave !== state.wave) {
    a.rascalDiscountWave = state.wave;
    state.minionCostOffTurn = (state.minionCostOffTurn ?? 0) + Math.max(0, b.minion);
    state.spellCostOffTurn = (state.spellCostOffTurn ?? 0) + Math.max(0, b.spell);
  }
}

/** RASCAL × GENESIS: how many times a "when you spend Gold" minion fires per threshold it crosses (1 unless picked). */
export function ancientSpendRepeats(state: RunState): number {
  const e = live(state) ? effectOf(state, 'spendTriggersTwice') : undefined;
  return e ? Math.max(1, e.reps) : 1;
}

// ── Gambler (Dice) hooks ─────────────────────────────────────────────────────────────────────────────────────
/** GAMBLER × FORTUNE: does Dice roll a second die (gain both, lock for the lower)? */
export function ancientDiceRollsTwo(state: RunState): boolean {
  return !!live(state) && !!effectOf(state, 'diceRollTwo');
}

/** GAMBLER × GENESIS: the die face the Gamble being cast right now must use (undefined = Gamble rolls its own). */
export function ancientForcedGambleRoll(state: Pick<RunState, 'ancientsEnabled' | 'ancients'>): number | undefined {
  return state.ancientsEnabled ? state.ancients?.forcedGambleRoll : undefined;
}

/** GAMBLER: Dice just rolled `dice` (the reducer's `dice` branch, after the Gold and the lock). WAR: your minions gain
 *  +a/+h per pip, permanently. GENESIS: Gamble is cast with the same roll (a real cast: every spell watcher hears it).
 *  BONDS: a Discover of a minion of exactly the rolled Tier. */
export function ancientAfterDice(state: RunState, dice: readonly number[]): void {
  const a = live(state);
  const roll = dice[0];
  if (!a || roll === undefined) return;
  a.gamblerRoll = { wave: state.wave, dice: [...dice] };
  const pips = dice.reduce((n, d) => n + d, 0);
  const w = effectOf(state, 'diceBuffPerPip');
  if (w && state.board.length > 0) {
    const all = [...state.board];
    powerBuff(state, () => { for (const c of all) addBuff(c, ANCIENTS.war.name, w.attack * pips, w.health * pips); });
  }
  const g = effectOf(state, 'diceCastsGamble');
  const spell = g ? CARD_INDEX[g.spellId] : undefined;
  if (spell) {
    a.forcedGambleRoll = roll;
    try { castSpell(state, spell); } finally { a.forcedGambleRoll = undefined; }
  }
  const gb = effectOf(state, 'diceDiscoverTier');
  if (gb) for (let i = 0; i < Math.max(1, gb.count ?? 1); i++) queueDiscover(state, { kind: 'minion', tier: roll, exactTier: roll });
  if (effectOf(state, 'diceRollGrants')) gamblerTimeGrant(state, roll);
}

/** GAMBLER × TIME (ancient pass 2, owner 2026-11-16): "Roll 1: random Tier 6 spell. Roll 2: random Tier 6 minion. Roll 3:
 *  Discover a Gift." "4-6 just give gold" (the Dice's own Gold, already paid). The spell is the run's Shop-spell pool at
 *  Tier 6, the minion the run's buyable pool at Tier 6 in your types, both through `conjureToHand` (hand full: none). */
function gamblerTimeGrant(state: RunState, roll: number): void {
  if (roll === 1) {
    const pool = runSpells(state).filter((c) => c.tier === 6);
    if (pool.length > 0) conjureToHand(state, pool, 1);
  } else if (roll === 2) {
    const pool = poolOf(state).buyable.filter((c) => !c.spell && !c.ruby && c.tier === 6 && inRunTribes(c, state.tribes));
    if (pool.length > 0) conjureToHand(state, pool, 1);
  } else if (roll === 3) {
    queueDiscover(state, { kind: 'pool', ids: [...GIFT_IDS] });
  }
}

/** GAMBLER × TIME: the Gold a Shop minion's price drops by: `gold` while Dice is locked and no minion has been bought
 *  yet this turn (the Starform is a minion bought); else 0. */
export function ancientLockedFirstDiscount(state: RunState, offer: { cardId: string; starform?: true }): number {
  const e = live(state) ? effectOf(state, 'lockedFirstMinionDiscount') : undefined;
  if (!e || state.wave >= (state.heroDiceLockUntil ?? 0) || !gorrFirstOpen(state)) return 0;
  const def = CARD_INDEX[offer.cardId];
  return offer.starform || (def && !def.spell && !def.ruby) ? Math.max(0, e.gold) : 0;
}

// ── Pete (Contrabanana) hooks ────────────────────────────────────────────────────────────────────────────────
/** PETE × GENESIS: the Refreshes an Indy (the Neutral minion) needs: 4, else its printed number. One read for the meter
 *  (`onShopRefreshAddToShop`), the card text and the counter. Every other card keeps `printed`. */
export function ancientIndyEvery(state: RunState, cardId: string, printed: number): number {
  const e = cardId === INDY_MINION_ID && live(state) ? effectOf(state, 'indyEvery') : undefined;
  return e ? Math.min(printed, Math.max(1, e.every)) : printed;
}

/** PETE × TIME: is the End-of-Turn upgrade live (the `ancientPeteElevate` recurring entry)? A frozen Shop only. */
export function ancientPeteElevateLive(state: RunState): boolean {
  return !!live(state) && !!effectOf(state, 'eotElevateFrozenShop') && state.frozen;
}

/** PETE × TIME: End of Turn, each minion in the frozen Shop becomes a random minion a tier higher; it stays frozen. */
export function ancientRunPeteElevate(state: RunState): void {
  if (ancientPeteElevateLive(state)) elevateShop(state, { minionsOnly: true, keepAtCap: true });
}

/** PETE × BONDS: the tier-above pool narrowed to your most common type (no type on the board, or none of it at that
 *  tier: the ordinary pool). */
export function ancientContrabandPool(state: RunState, pool: CardDef[]): CardDef[] {
  const tribe = live(state) && effectOf(state, 'contrabandTopTribe') ? dominantBoardTribe(state) : null;
  const narrowed = tribe ? pool.filter((c) => defIsTribe(c, tribe, state)) : [];
  return narrowed.length > 0 ? narrowed : pool;
}

/** PETE: Contrabanana just put `offer` in the Shop. It is marked a Contrabanana minion (Ancients runs only, so every other
 *  run's state is byte-identical). WAR: it gains one random keyword it lacks (seeded off the run cursor), baked in when
 *  it is bought (`ShopCard.keywords`). */
export function ancientOnContraband(state: RunState, offer: ShopCard): void {
  if (!live(state)) return;
  offer.banana = true;
  const w = effectOf(state, 'contrabandKeyword');
  if (!w) return;
  const has = new Set<Keyword>([...(CARD_INDEX[offer.cardId]?.keywords ?? []), ...(offer.keywords ?? [])]);
  const open = w.keywords.filter((k) => !has.has(k));
  if (open.length === 0) return;
  const rng = makeRng(state.rngCursor);
  offer.keywords = [...(offer.keywords ?? []), open[rng.int(open.length)]!];
  state.rngCursor = rng.state();
  procAncient(state); // PETE × WAR fires (R-FX-ANCIENT-PROC-01)
}

/** PETE × FORTUNE: a Shop offer was bought (the reducer's post-buy block). A Contrabanana minion banks the free Refreshes. */
export function ancientOnBananaBuy(state: RunState, offer: Pick<ShopCard, 'banana'> | null | undefined): void {
  const e = live(state) && offer?.banana ? effectOf(state, 'contrabandBuyFreeRefresh') : undefined;
  if (e) { state.freeRolls = (state.freeRolls ?? 0) + e.count; procAncient(state); } // PETE × FORTUNE fires (R-FX-ANCIENT-PROC-01)
}

// ── Foreman Flint (Company Rate) hooks ───────────────────────────────────────────────────────────────────────
/** FLINT: Dwarves bought this turn. */
function flintDwarfBuysThisTurn(state: RunState): number {
  const m = live(state)?.flintDwarfBuys;
  return m && m.wave === state.wave ? m.n : 0;
}

/** FLINT × FORTUNE: is this offer the turn's free Dwarf (Fortune picked, a Dwarf minion, none bought yet this turn)?
 *  `offerBuyPrice` folds it into its `freeBuy` (still subject to the shared one-freebie-per-turn marker). */
export function ancientTribeFirstFree(state: RunState, cardId: string): boolean {
  const e = live(state) ? effectOf(state, 'firstTribeBuyFree') : undefined;
  const def = e ? CARD_INDEX[cardId] : undefined;
  return !!e && !!def && !def.spell && !def.ruby && defIsTribe(def, e.tribe, state) && sincePairing(state, 'dwarfBuys', flintDwarfBuysThisTurn(state)) === 0;
}

/** FLINT × GENESIS: run a player Refresh (`refresh` = the reducer's `refreshTavern`). The first one each turn draws only
 *  Dwarves (parked on `AncientsState.rollTribe` for exactly this roll, Frank × Genesis' channel: a tier with no Dwarf
 *  stock falls back to the ordinary draw). Picked mid-turn, the next Refresh that turn is "the first". */
export function ancientFirstRefreshTribe(state: RunState, refresh: () => void): void {
  const a = live(state);
  const e = a ? effectOf(state, 'firstRefreshTribe') : undefined;
  if (!a || !e || a.flintGenesisWave === state.wave) { refresh(); return; }
  a.flintGenesisWave = state.wave;
  a.rollTribe = e.tribe;
  try { refresh(); } finally { a.rollTribe = undefined; }
}

// ── Tiff (Dragon Tamer) hooks ────────────────────────────────────────────────────────────────────────────────
/** TIFF: a minion was PLAYED from hand. A Dragon ticks War's count (always, while Ancients are on); BONDS gives your OTHER
 *  board Dragons +a/+h, permanently, from the hero-power button. */
function tiffOnPlay(state: RunState, played: BoardCard): void {
  const a = live(state);
  if (!a || !isTribe(played, 'dragon')) return;
  a.dragonsPlayed = (a.dragonsPlayed ?? 0) + 1;
  const e = effectOf(state, 'tribePlayBuffsOthers');
  const others = e ? state.board.filter((c) => c !== played && isTribe(c, e.tribe)) : [];
  if (!e || others.length === 0) return;
  procAncient(state); // TIFF × BONDS fires (R-FX-ANCIENT-PROC-01)
  powerBuff(state, () => { for (const c of others) addBuff(c, ANCIENTS.bonds.name, e.attack, e.health); });
}

/** TIFF: the Gold Dragon Tamer starts at, before the discounts (5; FORTUNE: 2). Read by `dragonTamerCostOf` alone. */
export function ancientTamerStart(state: RunState): number {
  return (live(state) ? effectOf(state, 'tamerStartsAt')?.gold : undefined) ?? 5;
}

/** TIFF × GENESIS: the origin a Dragon Tamer Discover carries, so its pick also gives the locked copy. */
export function ancientTamerSpec(state: RunState): { ancientTag?: AncientDiscoverTag } {
  return live(state) && effectOf(state, 'tamerExtraCopyLocked') ? { ancientTag: 'dragonTamer' } : {};
}

/** TIFF × TIME: Start of Turn, queue a Discover of a Dragon of exactly your Shop tier, as its own beat (R-SOT-BEAT-01). */
function tiffStartOfTurn(state: RunState): void {
  const e = live(state) ? effectOf(state, 'sotDiscoverTribeOfTier') : undefined;
  if (!e) return;
  recordSotBeat(state, { kind: 'hero', id: state.heroId, label: ANCIENTS.time.name }, () => {
    queueDiscover(state, { kind: 'minion', tier: state.tier, exactTier: state.tier, tribe: e.tribe });
  });
}

// ── BATCH D (owner 2026-12-29): Runesmith, Guardian, Harlan, Odelle ──────────────────────────────────────────────────
/** HARLAN × DEATH: the `questTrigger` flag each combat Avenge fire pulses (settle takes the Gold off Buyout). */
export const ANCIENT_BUYOUT_FLAG = 'ancientBuyoutCut';

const EPIC_RUNE_IDS: ReadonlySet<string> = new Set(EPIC_RUNES.map((r) => r.id));
/** "For each rune you own": every rune held, a doubled rune counting twice. */
export function runesOwned(state: RunState): number {
  return state.ownedRunes?.length ?? 0;
}
function ownsEpicRune(state: RunState): boolean {
  return !!state.ownedRunes?.some((id) => EPIC_RUNE_IDS.has(id));
}

/** A friendly minion died in the Shop. GUARDIAN: a random board minion without Ward gains it (it stays). HARLAN: Buyout is
 *  cheaper until its next use. */
function batchDShopDeath(state: RunState, a: AncientsState): void {
  const w = effectOf(state, 'avengeGiveWard');
  const h = effectOf(state, 'avengeBuyoutDiscount');
  const every = Math.max(1, (w ?? h)?.every ?? 1);
  if (!w && !h) return;
  a.batchDDeaths = ((a.batchDDeaths ?? 0) + 1) % every;
  if (a.batchDDeaths !== 0) return;
  procAncient(state); // GUARDIAN / HARLAN × DEATH fires (R-FX-ANCIENT-PROC-01)
  if (h) { a.buyoutCut = (a.buyoutCut ?? 0) + h.gold; return; }
  const uid = pickId(state, state.board.filter((c) => !c.keywords.includes('DS') && c.uid !== state.vacatingUid).map((c) => c.uid));
  const c = uid ? state.board.find((x) => x.uid === uid) : undefined;
  if (c) c.keywords = [...c.keywords, 'DS'];
}

function batchDCombatMods(state: RunState): Partial<QuestCombatMods> {
  const out: Partial<QuestCombatMods> = {};
  const a = live(state);
  if (!a?.picked) return out;
  const n = runesOwned(state);
  const echo = effectOf(state, 'socTriggerLeftmostEcho');
  if (echo) out.ancientSocEcho = { reps: n >= echo.twiceAt ? 2 : 1, label: ANCIENTS.death.name };
  const all = effectOf(state, 'socBuffPerRune');
  if (all && n > 0) out.ancientSocBuffAll = { attack: all.attack * n, health: all.health * n, label: ANCIENTS.war.name };
  const lead = effectOf(state, 'socBuffLeftmostPerRune');
  if (lead) out.ancientSocLeftmost = { attack: lead.attack * n, health: lead.health * n, label: ANCIENTS.war.name };
  const ward = effectOf(state, 'avengeGiveWard');
  if (ward) out.ancientWardAvenge = { every: ward.every, label: ANCIENTS.death.name };
  const cut = effectOf(state, 'avengeBuyoutDiscount');
  if (cut) out.ancientAvengePulse = { every: cut.every, tick: a.batchDDeaths ?? 0, flag: ANCIENT_BUYOUT_FLAG, label: ANCIENTS.death.name };
  return out;
}

function batchDAfterCombat(state: RunState, a: AncientsState, result: CombatResult): void {
  const h = effectOf(state, 'avengeBuyoutDiscount');
  if (!h) return;
  const fires = (result.events ?? []).filter((e) => e.type === 'questTrigger' && e.side === 'player' && e.flag === ANCIENT_BUYOUT_FLAG).length;
  if (fires > 0) a.buyoutCut = (a.buyoutCut ?? 0) + fires * h.gold;
}

/** The Combat Prowess (Shop) replays of this batch's Starts of Combat. What they give here stays. */
function batchDSocShopReplays(state: RunState, add: (fire: (st: RunState) => void) => void): void {
  if (effectOf(state, 'socTriggerLeftmostEcho')) add((st) => {
    const e = effectOf(st, 'socTriggerLeftmostEcho');
    const m = st.board.find((c) => instanceEffects(c).some(isEchoEffect));
    if (!e || !m) return;
    procAncient(st);
    for (let r = 0; r < (runesOwned(st) >= e.twiceAt ? 2 : 1) && st.board.includes(m); r++) fireShopEchoOf(st, m);
  });
  if (effectOf(state, 'socBuffPerRune')) add((st) => {
    const e = effectOf(st, 'socBuffPerRune');
    if (e) shopSocBuffAll(st, e.attack * runesOwned(st), e.health * runesOwned(st));
  });
  if (effectOf(state, 'socBuffLeftmostPerRune')) add((st) => {
    const e = effectOf(st, 'socBuffLeftmostPerRune');
    const m = st.board[0];
    if (!e || !m) return;
    procAncient(st);
    if (!m.keywords.includes('T')) m.keywords = [...m.keywords, 'T'];
    const n = runesOwned(st);
    if (n > 0) addBuff(m, ANCIENTS.war.name, e.attack * n, e.health * n);
  });
}

/** RUNESMITH × TIME: a random Shop spell per rune. GUARDIAN × TIME: free Refreshes per rune. Each its own beat. */
function batchDStartOfTurn(state: RunState): void {
  const n = live(state) ? runesOwned(state) : 0;
  if (n <= 0) return;
  const beat = (run: () => void, opts?: { always: boolean }): void => recordSotBeat(state, { kind: 'hero', id: state.heroId, label: ANCIENTS.time.name }, run, opts);
  if (effectOf(state, 'sotShopSpellPerRune')) beat(() => conjureToHand(state, shopSpellPool(state), n));
  const r = effectOf(state, 'sotFreeRefreshPerRune');
  if (r) beat(() => { state.freeRolls = (state.freeRolls ?? 0) + r.count * n; }, { always: true }); // free Refreshes are not a payout the beat reads
}

/** RUNESMITH × BONDS: a minion was PLAYED. Your other board minions that share a type with it gain +a/+h per rune. A Neutral
 *  minion has no type; an All-types body shares every type. */
function runesmithOnPlay(state: RunState, played: BoardCard): void {
  const e = live(state) ? effectOf(state, 'playBuffsTypePerRune') : undefined;
  const n = runesOwned(state);
  if (!e || n <= 0) return;
  const d = CARD_INDEX[played.cardId];
  const types = [...new Set([...state.tribes, d?.tribe, d?.tribe2])].filter((t): t is Tribe => !!t && t !== 'neutral' && isTribe(played, t));
  const mates = state.board.filter((c) => c !== played && types.some((t) => isTribe(c, t)));
  if (mates.length === 0) return;
  procAncient(state); // RUNESMITH × BONDS fires (R-FX-ANCIENT-PROC-01)
  powerBuff(state, () => { for (const c of mates) addBuff(c, ANCIENTS.bonds.name, e.attack * n, e.health * n); });
}

/** The action-boundary half. RUNESMITH × GENESIS: the moment you own the third rune (whatever gave it; at once when you
 *  already own three at the pick), Discover a Gilded minion, once a game. GUARDIAN × GENESIS: an Epic rune opens the lock. */
function batchDSync(state: RunState, a: AncientsState): void {
  const g = effectOf(state, 'thirdRuneDiscoverGilded');
  if (g && !a.runesmithGildPaid && state.phase === 'recruit' && runesOwned(state) >= g.runes) {
    a.runesmithGildPaid = true;
    procAncient(state); // RUNESMITH × GENESIS fires (R-FX-ANCIENT-PROC-01)
    queueDiscover(state, { kind: 'minion', tier: state.tier, golden: true });
  }
  if (!ownsEpicRune(state)) return;
  for (const c of [...state.hand, ...state.board]) if (c.lockedUntilEpicRune) c.lockedUntilEpicRune = undefined;
}

/** This batch's End of Turn, inside the `ancientBatchBEot` entry (Chronos repeats it). */
function batchDEot(state: RunState, apply: (run: () => void) => void): void {
  const n = runesOwned(state);
  const gold = effectOf(state, 'eotGoldPerRune');
  if (gold && n > 0) state.bonusEmbersNextTurn = (state.bonusEmbersNextTurn ?? 0) + gold.gold * n;
  const ban = effectOf(state, 'eotBannersPerRune');
  if (ban && n > 0) apply(() => { for (const c of bannerRecipientsOf(state)) addBuff(c, ANCIENTS.bonds.name, ban.attack * n, ban.health * n); });
  if (effectOf(state, 'eotTakeTopTierOffer')) harlanTakeTopTier(state);
  if (effectOf(state, 'eotExhibition')) for (const trio of exhibitionSpots(state)) apply(() => runExhibition(state, trio));
}

// ── Harlan (Buyout) hooks ────────────────────────────────────────────────────────────────────────────────────────────
/** HARLAN: Buyout's starting Gold (11; FORTUNE: 8) less what DEATH's Avenges took off. Read by `buyoutCostOf` alone. */
export function ancientBuyoutStart(state: RunState): number {
  if (!live(state)) return 11;
  return (effectOf(state, 'buyoutStartsAt')?.gold ?? 11) - (effectOf(state, 'avengeBuyoutDiscount') ? live(state)?.buyoutCut ?? 0 : 0);
}

/** HARLAN × BONDS: run the refresh a Buyout makes; the new Shop draws only your most common type (Frank × Genesis' channel). */
export function ancientBuyoutRefresh(state: RunState, refresh: () => void): void {
  const a = live(state);
  const tribe = a && effectOf(state, 'buyoutTopTribeShop') ? dominantBoardTribe(state) : null;
  if (!a || !tribe || !state.tribes.includes(tribe)) { refresh(); return; } // a type not in this game has no Shop to fill
  procAncient(state); // HARLAN × BONDS fires (R-FX-ANCIENT-PROC-01)
  a.rollTribe = tribe;
  try { refresh(); } finally { a.rollTribe = undefined; }
}

const minionTier = (cardId: string): number => { const d = CARD_INDEX[cardId]; return d && !d.spell && !d.ruby ? d.tier : 0; };

/** HARLAN: a Buyout has taken `taken` into hand (Shop order). DEATH: its price starts over. WAR: your minions gain +a/+h per
 *  card taken. GENESIS: a plain copy of the highest-Tier minion taken (ties: the left-most), to hand, or the board when the
 *  hand is full. */
export function ancientAfterBuyout(state: RunState, taken: readonly BoardCard[]): void {
  const a = live(state);
  if (!a) return;
  a.buyoutCut = undefined;
  const w = effectOf(state, 'buyoutBuffsPerCard');
  if (w && taken.length > 0 && state.board.length > 0) {
    procAncient(state); // HARLAN × WAR fires (R-FX-ANCIENT-PROC-01)
    powerBuff(state, () => { for (const c of state.board) addBuff(c, ANCIENTS.war.name, w.attack * taken.length, w.health * taken.length); });
  }
  if (!effectOf(state, 'buyoutCopiesTopTier')) return;
  const top = taken.reduce<BoardCard | undefined>((best, c) => (minionTier(c.cardId) > (best ? minionTier(best.cardId) : 0) ? c : best), undefined);
  const def = top ? CARD_INDEX[top.cardId] : undefined;
  if (!def) return;
  procAncient(state); // HARLAN × GENESIS fires (R-FX-ANCIENT-PROC-01)
  grantMinionToHandOrBoard(state, def, false);
}

/** HARLAN × TIME, one fire: the highest-Tier Shop minion (ties: the left-most) comes to hand, free, the way a Buyout takes
 *  it. No minion in the Shop, or no room in hand: nothing. Never the Starform, never a spell. */
function harlanTakeTopTier(state: RunState): void {
  if (state.hand.length >= handCap(state)) return;
  const top = state.shop.reduce<ShopCard | undefined>((best, o) => (!o.starform && minionTier(o.cardId) > (best ? minionTier(best.cardId) : 0) ? o : best), undefined);
  if (!top || !takeOfferToHand(state, top)) return;
  state.shop = state.shop.filter((o) => o !== top);
}

// ── Odelle (Exhibition) hooks ────────────────────────────────────────────────────────────────────────────────────────
/** Every board minion that sits between two others where the three are three different types, as [left, middle, right]. */
function exhibitionSpots(state: RunState): BoardCard[][] {
  const out: BoardCard[][] = [];
  for (let i = 1; i < state.board.length - 1; i++) {
    const trio = state.board.slice(i - 1, i + 2);
    if (threeDistinctTypes(trio)) out.push(trio);
  }
  return out;
}

/** ONE EXHIBITION (Odelle's power): the trio gains the live +X/+X (Wishbone repeats it). The one body both a play and Time's
 *  End of Turn run, with whatever the picked Ancient adds. */
export function runExhibition(state: RunState, trio: readonly BoardCard[]): void {
  const amt = exhibitionGrantOf(state) * unitedFrontMult(state); // Wishbone: the Exhibition pays twice
  const a = live(state);
  const middle = trio[1]!;
  if (a && effectOf(state, 'exhibitionHitsAll')) {
    procAncient(state); // ODELLE × BONDS fires (R-FX-ANCIENT-PROC-01)
    powerBuff(state, () => { for (const m of state.board) addBuff(m, 'Exhibition', amt, amt); });
  } else for (const m of trio) addBuff(m, 'Exhibition', amt, amt);
  if (!a?.picked) return;
  if (effectOf(state, 'exhibitionMiddleWard') && !middle.keywords.includes('DS')) {
    procAncient(state); // ODELLE × WAR fires
    middle.keywords = [...middle.keywords, 'DS'];
  }
  const g = effectOf(state, 'exhibitionGold');
  if (g && exhibitionGoldLeft(state) > 0) {
    a.exhibitionGold = { wave: state.wave, n: (a.exhibitionGold?.wave === state.wave ? a.exhibitionGold.n : 0) + g.gold };
    procAncient(state); // ODELLE × FORTUNE fires
    gainGold(state, g.gold);
  }
  if (effectOf(state, 'exhibitionFirstNewType') && a.exhibitionFirstWave !== state.wave) {
    a.exhibitionFirstWave = state.wave;
    const types = uncontrolledTribes(state);
    const pool = poolOf(state).buyable.filter((c) => !c.spell && !c.ruby && c.tier <= state.tier && types.some((t) => defIsTribe(c, t, state)));
    if (pool.length > 0 && state.hand.length < handCap(state)) {
      procAncient(state); // ODELLE × GENESIS fires
      conjureToHand(state, pool, 1);
    }
  }
  if (effectOf(state, 'exhibitionMiddleEcho') && instanceEffects(middle).some(isEchoEffect)) {
    procAncient(state); // ODELLE × DEATH fires
    fireShopEchoOf(state, middle);
  }
}

/** ODELLE × FORTUNE: the Gold Exhibition can still give this turn. */
function exhibitionGoldLeft(state: RunState): number {
  const e = effectOf(state, 'exhibitionGold');
  const g = live(state)?.exhibitionGold;
  return e ? Math.max(0, e.perTurn - (g?.wave === state.wave ? g.n : 0)) : 0;
}

/** This batch's live readouts. */
function batchDPowerText(state: RunState, text: string, combat: AncientPowerLive): string {
  const a = live(state);
  if (!a) return text;
  const n = runesOwned(state);
  const deaths = combat.friendlyDeaths ?? 0;
  const av = effectOf(state, 'avengeGiveWard') ?? effectOf(state, 'avengeBuyoutDiscount');
  const cut = effectOf(state, 'avengeBuyoutDiscount');
  const per = effectOf(state, 'socBuffPerRune') ?? effectOf(state, 'socBuffLeftmostPerRune') ?? effectOf(state, 'eotBannersPerRune') ?? effectOf(state, 'playBuffsTypePerRune');
  const pa = String((per?.attack ?? 0) * n), ph = String((per?.health ?? 0) * n);
  const third = effectOf(state, 'thirdRuneDiscoverGilded');
  const wb = effectOf(state, 'buyoutBuffsPerCard');
  // WAR: what a Buyout would give right now (the cards that still fit in hand; nothing while a fight runs).
  const takes = wb && state.phase === 'recruit' ? Math.min(state.shop.filter((o) => !o.starform).length, Math.max(0, handCap(state) - state.hand.length)) : 0;
  const every = Math.max(1, av?.every ?? 1);
  return text.replace('{runes}', String(n))
    .replace('{rnGold}', String((effectOf(state, 'eotGoldPerRune')?.gold ?? 0) * n))
    .replace('{rnWarA}', pa).replace('{rnWarH}', ph).replace('{rnBondsA}', pa).replace('{rnBondsH}', ph)
    .replace('{gdWarA}', pa).replace('{gdWarH}', ph).replace('{gdBondsA}', pa).replace('{gdBondsH}', ph)
    .replace('{rnGen}', !third ? '' : a.runesmithGildPaid ? 'done' : `**${Math.min(n, third.runes)}** of **${third.runes}** runes`)
    .replace('{gdRolls}', String((effectOf(state, 'sotFreeRefreshPerRune')?.count ?? 0) * n))
    .replace('{gdLock}', ownsEpicRune(state) ? 'unlocked' : 'locked')
    .replace('{bdDeathLeft}', String(av ? every - (((a.batchDDeaths ?? 0) + deaths) % every) : 0))
    .replace('{haCost}', String(cut ? Math.max(0, buyoutCostOf(state) - (deaths > 0 ? Math.floor(((a.batchDDeaths ?? 0) + deaths) / every) * (1 + furyExtra(state)) * cut.gold : 0)) : 0))
    .replace('{haWar}', takes > 0 && wb ? ` (**+${wb.attack * takes}/+${wb.health * takes}** right now)` : '')
    .replace('{haTribe}', effectOf(state, 'buyoutTopTribeShop') ? tribeName(dominantBoardTribe(state)) : '')
    .replace('{odGoldLeft}', String(exhibitionGoldLeft(state)))
    .replace('{odGenNow}', a.exhibitionFirstWave === state.wave ? ' Used this turn.' : ' Ready this turn.')
    .replace('{odSpots}', String(effectOf(state, 'eotExhibition') ? exhibitionSpots(state).length : 0));
}

// ── Juggler (Carnival Coin) hooks ────────────────────────────────────────────────────────────────────────────
/** JUGGLER: the minion buys one Carnival Coin takes (Genesis: 2; else 3). The reducer's `jugglerBuy` and the button tally. */
export function ancientCoinNeed(state: RunState): number {
  const e = live(state) ? effectOf(state, 'coinEvery') : undefined;
  return e ? Math.max(1, e.buys) : 3;
}

/** JUGGLER × BONDS: how many counts a bought minion is worth (`times` for a minion of your most common type; else 1). */
export function ancientCoinBuyCount(state: RunState, cardId: string | undefined): number {
  const e = live(state) ? effectOf(state, 'topTribeBuyCountsTwice') : undefined;
  const tribe = e ? dominantBoardTribe(state) : null;
  const def = cardId ? CARD_INDEX[cardId] : undefined;
  return e && tribe && def && !def.spell && !def.ruby && defIsTribe(def, tribe, state) ? Math.max(1, e.times) : 1;
}

/** JUGGLER × FORTUNE: the Gold a Carnival Coin gives (undefined = its printed Gold). */
export function ancientCoinGold(state: RunState): number | undefined {
  const e = live(state) ? effectOf(state, 'coinGold') : undefined;
  return e ? e.gold : undefined;
}

/** JUGGLER × WAR: the improvement banked onto a Carnival Coin's buff right now (0/0 when War is not picked). */
export function ancientCoinBonus(state: RunState): { attack: number; health: number } {
  const a = live(state);
  return a && (effectOf(state, 'coinCastImproves') || effectOf(state, 'eotCoinsImprove')) ? { attack: a.jugglerCoinBonus?.attack ?? 0, health: a.jugglerCoinBonus?.health ?? 0 } : { attack: 0, health: 0 };
}

/** A spell was cast in the Shop (`castSpell`, once per cast). JUGGLER × WAR: a Carnival Coin improves LATER Coins by
 *  +a/+h (Rune of Mastery repeats the improvement, like every Improve). */
export function ancientOnCoinCast(state: RunState, spellId: string): void {
  const a = live(state);
  const e = a && spellId === CARNIVAL_COIN_ID ? effectOf(state, 'coinCastImproves') : undefined;
  if (!a || !e) return;
  const reps = improveReps(state);
  a.jugglerCoinBonus = { attack: (a.jugglerCoinBonus?.attack ?? 0) + e.attack * reps, health: (a.jugglerCoinBonus?.health ?? 0) + e.health * reps };
  procAncient(state); // JUGGLER × WAR fires (R-FX-ANCIENT-PROC-01)
}

/** JUGGLER: what a Carnival Coin's text must print right now (Fortune's Gold, War's banked improvement), or undefined
 *  when neither changes it. The one read for every text surface (`spellDisplayText`'s `carnivalCoin`). */
export function carnivalCoinLive(state: RunState): { gold: number; attack: number; health: number } | undefined {
  if (!live(state)) return undefined;
  const gold = ancientCoinGold(state);
  const b = ancientCoinBonus(state);
  return gold !== undefined || b.attack > 0 || b.health > 0 ? { gold: gold ?? 1, attack: b.attack, health: b.health } : undefined;
}

/** This batch's buy hook (`ancientOnBuy`, every successful buy once, BEFORE Gorr's per-turn tick). FLINT: the Dwarf
 *  tallies (always, while Ancients are on) and Bonds' grant to your OTHER board Dwarves. JUGGLER × TIME: the first
 *  `count` minions bought each turn (the Starform is one) also give a Carnival Coin (hand full: none). */
function batchAOnBuy(state: RunState, a: AncientsState, cardId: string, starform: boolean, body: BoardCard | undefined): void {
  const def = CARD_INDEX[cardId];
  const minion = !!def && !def.spell && !def.ruby;
  if (!minion) return;
  if (!starform && defIsTribe(def, 'dwarf', state)) {
    a.flintDwarfBuys = { wave: state.wave, n: flintDwarfBuysThisTurn(state) + 1 };
    a.flintDwarvesBought = (a.flintDwarvesBought ?? 0) + 1;
  }
  const fb = effectOf(state, 'tribeBuyBuffsOthers');
  if (fb && !starform && defIsTribe(def, fb.tribe, state)) {
    const others = state.board.filter((c) => c !== body && (isTribe(c, fb.tribe) || defIsTribe(CARD_INDEX[c.cardId], fb.tribe, state)));
    if (others.length > 0) { procAncient(state); powerBuff(state, () => { for (const c of others) addBuff(c, ANCIENTS.bonds.name, fb.attack, fb.health); }); } // FLINT × BONDS fires (R-FX-ANCIENT-PROC-01)
  }
  const jt = effectOf(state, 'firstBuysGrantCoin');
  const coin = jt ? CARD_INDEX[CARNIVAL_COIN_ID] : undefined;
  if (jt && coin && gorrMinionBuysThisTurn(state) < jt.count && state.hand.length < handCap(state)) conjureToHand(state, [coin], 1);
}

/** This batch's live power-text values (see `AncientPairing.powerText`). Live through a fight off the replay's friendly
 *  deaths so far (R-REALTIME-01), the batch-5 shape. Rascal: `{raDeathLeft}`, `{raPay}` (what All In pays right now, the
 *  fight's Avenge Gold so far included), `{raUses}`, `{raWarA}` / `{raWarH}`, `{raDiscovers}`. Gambler: `{gaDeathLeft}`,
 *  `{gaLock}` (the live lock), `{gaRolled}` / `{gaWarNow}` (this turn's roll), `{gaTimeNow}`. Pete: `{peLeft}` (Refreshes
 *  to the next Contrabanana), `{peTribe}`. Flint: `{flDeathLeft}`, `{flFreeNow}`, `{flBought}` / `{flWarA}` / `{flWarH}`,
 *  `{flGenNow}`, `{flTimeN}` / `{flTimeA}` / `{flTimeH}`. Juggler: `{juBonusA}` / `{juBonusH}`, `{juLeft}`, `{juTimeLeft}`,
 *  `{juTribe}`. */
function batchAPowerText(state: RunState, text: string, combat: AncientPowerLive): string {
  const a = live(state);
  if (!a) return text;
  const deaths = combat.friendlyDeaths ?? 0;
  const mine = batchAAvengeOf(state);
  const left = String(mine ? mine.every - ((mine.tick + Math.max(0, deaths)) % mine.every) : 0);
  const fires = mine && deaths > 0 ? Math.floor((mine.tick + deaths) / mine.every) * (1 + furyExtra(state)) : 0;
  // RASCAL
  const rd = effectOf(state, 'avengeAllInGold');
  const pay = allInPayoutOf(state) + (rd ? fires * rd.gold : 0);
  const rw = effectOf(state, 'allInBuffPerGold');
  const rb = effectOf(state, 'allInTurnDiscount');
  // GAMBLER
  const lock = ancientDiceLockTurns(state, deaths);
  const rolled = a.gamblerRoll?.wave === state.wave ? a.gamblerRoll.dice : undefined;
  const gw = effectOf(state, 'diceBuffPerPip');
  const pips = rolled ? rolled.reduce((n, d) => n + d, 0) : 0;
  const gt = effectOf(state, 'lockedFirstMinionDiscount');
  const gtNow = !gt ? '' : state.wave >= (state.heroDiceLockUntil ?? 0) ? ' Not locked.' : gorrFirstOpen(state) ? ' Ready this turn.' : ' Used this turn.';
  // PETE
  const every = CONTRABANANA_EVERY;
  // FLINT
  const dwarfBuys = flintDwarfBuysThisTurn(state);
  const bought = Math.max(0, a.flintDwarvesBought ?? 0);
  const fw = effectOf(state, 'socBuffTribePerBought');
  const ft = effectOf(state, 'eotBuffPerTribeBuy');
  const ff = effectOf(state, 'firstTribeBuyFree');
  const fg = effectOf(state, 'firstRefreshTribe');
  // TIFF
  const tw = effectOf(state, 'socBuffTribePerPlayed');
  const dragons = Math.max(0, a.dragonsPlayed ?? 0);
  // JUGGLER
  const coin = ancientCoinBonus(state);
  const jt = effectOf(state, 'firstBuysGrantCoin');
  return text.replace('{raDeathLeft}', left).replace('{gaDeathLeft}', left).replace('{flDeathLeft}', left)
    .replace('{raPay}', String(pay)).replace('{raUses}', String(Math.max(0, powerMaxUses(state, a) - (state.heroPowerUses ?? 0))))
    .replace('{raWarA}', String((rw?.attack ?? 0) * pay)).replace('{raWarH}', String((rw?.health ?? 0) * pay))
    .replace('{raBondsNow}', rb && a.rascalDiscountWave === state.wave ? ' **Active this turn.**' : '')
    .replace('{gaLock}', lock > 0 ? ` Locked for **${lock}** more turn${lock === 1 ? '' : 's'}.` : ' Not locked.')
    .replace('{gaRolled}', rolled && rolled.length > 1 ? ` Rolled **${rolled[0]}** and **${rolled[1]}**.` : '')
    .replace('{gaWarNow}', gw && rolled ? ` This turn: **+${gw.attack * pips}/+${gw.health * pips}**.` : '')
    .replace('{gaTimeNow}', gtNow)
    .replace('{peLeft}', String(every - ((state.refreshCount ?? 0) % every)))
    .replace('{peTribe}', effectOf(state, 'contrabandTopTribe') ? tribeName(dominantBoardTribe(state)) : '')
    .replace('{flFreeNow}', !ff ? '' : sincePairing(state, 'dwarfBuys', dwarfBuys) === 0 && !state.freeBuyUsedThisTurn ? ' Ready this turn.' : ' Used this turn.')
    .replace('{flBought}', String(bought)).replace('{flWarA}', String((fw?.attack ?? 0) * bought)).replace('{flWarH}', String((fw?.health ?? 0) * bought))
    .replace('{flGenNow}', !fg ? '' : a.flintGenesisWave === state.wave ? ' Used this turn.' : ' Ready this turn.')
    .replace('{flTimeN}', String(dwarfBuys)).replace('{flTimeA}', String((ft?.attack ?? 0) * dwarfBuys * eotRepeatsOf(state))).replace('{flTimeH}', String((ft?.health ?? 0) * dwarfBuys * eotRepeatsOf(state)))
    .replace('{tfPlayed}', String(dragons)).replace('{tfWarA}', String((tw?.attack ?? 0) * dragons)).replace('{tfWarH}', String((tw?.health ?? 0) * dragons))
    .replace('{tfTier}', String(state.tier))
    .replace('{juBonusA}', String(coin.attack)).replace('{juBonusH}', String(coin.health))
    .replace('{juLeft}', String(Math.max(1, ancientCoinNeed(state) - (state.jugglerBuys ?? 0))))
    .replace('{juTimeLeft}', String(jt ? Math.max(0, jt.count - gorrMinionBuysThisTurn(state)) : 0))
    .replace('{juTribe}', effectOf(state, 'topTribeBuyCountsTwice') ? tribeName(dominantBoardTribe(state)) : '');
}

// ── THE 2026-11-10 BATCH C: Underdweller, Membrance, Gorun, Mimic ────────────────────────────────────────────
/** GORUN × FORTUNE: the `questTrigger` flag each Gold payout pulses mid-fight. */
export const ANCIENT_ATTACK_GOLD_FLAG = 'ancientAttackGold';
/** FIBBSY × WAR: the `questTrigger` flag each Ruby payout pulses mid-fight. */
export const ANCIENT_ATTACK_RUBY_FLAG = 'ancientAttackRuby';

/** What a buy came from, for the buy-keyed pairings: `memory` = the offer was a Memory offer; `controlled` = a minion
 *  of the bought card stood on the board BEFORE the buy. */
export interface AncientBuyFrom { memory?: boolean; controlled?: boolean }

/** A minion as the last combat's log records it. */
export interface LastCombatDeath { cardId: string; side: 'player' | 'enemy' }

/**
 * Every minion that TRULY died in the last combat, both sides, in death order (a Rise / Rebirth first death is skipped:
 * that body came back). Read off `lastCombat`'s event log: uid -> card from the two opening boards plus every mid-fight
 * `summon`. `includeRise` keeps the Rise / Rebirth deaths too: Soulkeeper's pool (`diedLastCombat` in the reducer)
 * counts EVERY death, one entry per death (owner 2026-11-14, R-SOULKEEPER-POOL-01).
 */
export function lastCombatDeaths(state: Pick<RunState, 'lastCombat'>, opts: { includeRise?: boolean } = {}): LastCombatDeath[] {
  const lc = state.lastCombat;
  if (!lc) return [];
  const byUid = new Map<string, string>();
  for (const m of [...lc.initial.player, ...lc.initial.enemy]) byUid.set(m.uid, m.cardId);
  for (const e of lc.events) if (e.type === 'summon') byUid.set(e.minion.uid, e.minion.cardId);
  const out: LastCombatDeath[] = [];
  for (const e of lc.events) {
    if (e.type !== 'death' || (e.rise && !opts.includeRise)) continue;
    const id = byUid.get(e.target);
    if (id && CARD_INDEX[id]) out.push({ cardId: id, side: e.side });
  }
  return out;
}

const isMinionId = (id: string): boolean => { const d = CARD_INDEX[id]; return !!d && !d.spell && !d.ruby; };

/** The pick-time stamp. UNDERDWELLER × BONDS: X starts at the printed amount. */
function batchCOnPick(state: RunState, a: AncientsState): void {
  const ub = effectOf(state, 'copyOfControlledBuffImproves');
  if (ub) a.underBondsGain = ub.amount;
}

// ── Underdweller (Soulkeeper) hooks ──
/** Soulkeeper just opened its Discover directly (`s.discover = picks`): mark it as a Soulkeeper pick. */
export function ancientMarkSoulkeeperDiscover(state: RunState): void {
  const a = live(state);
  if (a && state.discover?.length) a.discoverTag = 'soulkeeper';
}

/** UNDERDWELLER, the Soulkeeper pick as it is taken. DEATH: a pick with an Echo gains Rise. WAR: the pick keeps the
 *  Attack, Health and keywords the first body of that card to die last combat died with (`playerAncientGraves`, recorded
 *  only in a fight fought with War picked; none recorded = the plain card). A Rise / Rebirth the body had already
 *  spent is not handed back. */
function soulkeeperOnTaken(state: RunState, taken: BoardCard): void {
  const def = CARD_INDEX[taken.cardId];
  if (!def) return;
  if (effectOf(state, 'soulkeeperEchoGainsRise') && def.effects.some(isEchoEffect) && !taken.keywords.includes('R')) taken.keywords.push('R');
  if (!effectOf(state, 'soulkeeperKeepsStats')) return;
  const grave = state.lastCombat?.playerAncientGraves?.find((g) => g.cardId === taken.cardId);
  if (!grave) return;
  const da = grave.attack - taken.attack;
  const dh = Math.max(1, grave.health) - taken.health;
  if (da !== 0 || dh !== 0) addBuff(taken, ANCIENTS.war.name, da, dh);
  for (const k of grave.keywords) {
    if ((k === 'R' || k === 'RB') && !def.keywords.includes(k)) continue;
    if (!taken.keywords.includes(k)) taken.keywords.push(k);
  }
}

/** A Discover pick has LANDED in the hand (`takeDiscoverPick`, after the push). UNDERDWELLER × GENESIS: Soulkeeper also
 *  gives a plain copy of a random one of the options not picked (seeded; hand first, the board when the hand is
 *  full). A single option: nothing. */
export function ancientAfterDiscoverTaken(state: RunState, tag: AncientDiscoverTag | undefined, taken: BoardCard): void {
  // TIFF × GENESIS: a plain copy of a random Dragon not picked, locked (`lockedUntilWave`). Hand full: none, so it can never
  // land on the board unlocked (Soren × Genesis' rule).
  const locked = tag === 'dragonTamer' && live(state) ? effectOf(state, 'tamerExtraCopyLocked') : undefined;
  if (locked) {
    if (state.hand.length >= handCap(state)) return;
    const other = pickId(state, (state.discover ?? []).filter((id) => id !== taken.cardId && isMinionId(id)));
    const odef = other ? CARD_INDEX[other] : undefined;
    if (!odef) return;
    grantMinionToHandOrBoard(state, odef, false).lockedUntilWave = state.wave + locked.turns;
    return;
  }
  if (tag !== 'soulkeeper' || !live(state) || !effectOf(state, 'soulkeeperExtraCopy')) return;
  const rest = (state.discover ?? []).filter((id) => id !== taken.cardId && isMinionId(id));
  const id = pickId(state, rest);
  const def = id ? CARD_INDEX[id] : undefined;
  if (def) grantMinionToHandOrBoard(state, def, false);
}

/** UNDERDWELLER × BONDS: `cardId` is about to combine. The left-most matching board minion, read before the copies go in. */
export function ancientTripleTwin(state: RunState, cardId: string): string | undefined {
  if (!live(state) || !effectOf(state, 'copyOfControlledBuffImproves')) return undefined;
  return state.board.find((b) => b.cardId === cardId)?.uid;
}

/** UNDERDWELLER × BONDS: copies just combined into `golden`. A copy that arrived this action is gone from the hand by the
 *  action boundary, so the combine is noted for `ancientOnCardsGained`. */
export function ancientNoteTriple(state: RunState, cardId: string, golden: string, copies: readonly string[], twin: string | undefined): void {
  const a = live(state);
  if (!a || !effectOf(state, 'copyOfControlledBuffImproves')) return;
  (a.underBondsTriples ??= []).push({ cardId, golden, copies: [...copies], twin });
}

/**
 * UNDERDWELLER × BONDS: the reducer's action boundary (every action, the combat settle included). Each minion that
 * ARRIVED in the hand this action (a buy, a Discover, a grant, a combat copy) and shares its card with a minion on the
 * board is "a copy of a minion you control": it and that board minion (the left-most match; Gilded or not) each gain
 * +X/+X, permanently, then X improves by the printed amount. An arriving copy that completes a triple counts too: a copy
 * that went into the Gilded minion hands its gain on to it, so a triple keeps both (R-ANCUNDER-07). The Gilded result is
 * not itself an arrival. Summons are not "getting" a card and never count.
 */
export function ancientOnCardsGained(next: RunState, before: Pick<RunState, 'hand' | 'board'>): void {
  const a = live(next);
  const e = a ? effectOf(next, 'copyOfControlledBuffImproves') : undefined;
  if (!a || !e) return;
  const prior = [...before.hand, ...before.board];
  const had = new Set(prior.map((c) => c.uid));
  const triples = (a.underBondsTriples ?? []).filter((t) => !had.has(t.golden)); // only this action's
  delete a.underBondsTriples;
  const held = [...next.hand, ...next.board];
  const now = new Set(held.map((c) => c.uid));
  const gone = prior.filter((c) => !now.has(c.uid)).map((c) => c.cardId);
  const gain = (copy: BoardCard, twin: BoardCard): void => {
    const x = a.underBondsGain ?? e.amount;
    procAncient(next); // UNDERDWELLER × BONDS fires (R-FX-ANCIENT-PROC-01)
    if (x > 0) captureBuffFx(next, undefined, 'spell', () => { addBuff(copy, ANCIENTS.bonds.name, x, x); addBuff(twin, ANCIENTS.bonds.name, x, x); });
    a.underBondsGain = x + e.amount;
  };
  for (const t of triples) {
    const golden = held.find((c) => c.uid === t.golden);
    const twin = t.twin === undefined ? undefined : held.find((c) => c.uid === t.twin) ?? golden; // the twin went in as well
    if (!golden || !twin) continue;
    for (const uid of t.copies) if (!had.has(uid)) gain(golden, twin);
  }
  for (const c of [...next.hand]) {
    if (had.has(c.uid) || !isMinionId(c.cardId) || triples.some((t) => t.golden === c.uid)) continue;
    if (c.golden && gone.filter((id) => id === c.cardId).length >= 2) continue; // a hero power's Gild of two held copies
    // The board match, or the Gilded minion it went into when this same action also completed a triple.
    const twin = next.board.find((b) => b.cardId === c.cardId && b.uid !== c.uid && !triples.some((t) => t.golden === b.uid))
      ?? held.find((h) => triples.some((t) => t.golden === h.uid && t.cardId === c.cardId && t.twin !== undefined && !now.has(t.twin)));
    if (twin) gain(c, twin);
  }
}

// ── Membrance (Memory) hooks ──
/** MEMBRANCE: Memory minions bought this turn. */
function memoryBuysThisTurn(state: RunState): number {
  const m = live(state)?.memoryBuys;
  return m && m.wave === state.wave ? m.n : 0;
}

/**
 * MEMBRANCE: Memory just built its offers (`offers`, in the order of the opponent's minions `foe` it copied, before the
 * Starform is put back). Each is marked a Memory offer (Ancients runs only). DEATH: one with an Echo gains Rise (baked
 * in when bought). FORTUNE: it costs `price`. WAR: it is an EXACT copy of the opponent's minion as it stood at the start
 * of that combat (stats, keywords, Gilded), and costs `price`.
 */
export function ancientOnMemoryOffers(state: RunState, offers: ShopCard[], foe: readonly { cardId: string; attack: number; health: number; keywords: readonly Keyword[]; golden?: boolean }[]): void {
  if (!live(state)) return;
  const src = foe.filter((m) => isMinionId(m.cardId) && canCopy(m.cardId));
  const rise = effectOf(state, 'memoryEchoGainsRise');
  const price = effectOf(state, 'memoryPrice');
  const exact = effectOf(state, 'memoryExact');
  offers.forEach((o, i) => {
    const def = CARD_INDEX[o.cardId];
    if (!def || def.spell || def.ruby || o.starform) return;
    o.memory = true;
    const kw = (k: Keyword): void => { if (!def.keywords.includes(k) && !(o.keywords ?? []).includes(k)) (o.keywords ??= []).push(k); };
    if (rise && def.effects.some(isEchoEffect)) kw('R');
    if (price) o.cost = price.price;
    if (!exact) return;
    o.cost = exact.price;
    const m = src[i];
    if (!m || m.cardId !== o.cardId) return;
    const mult = m.golden ? 2 : 1; // a Gilded offer buys in with its printed stats doubled (`Golden Touch`)
    if (m.golden) o.golden = true;
    addOfferBuff(o, 'Memory', m.attack - def.attack * mult, Math.max(1, m.health) - def.health * mult);
    for (const k of m.keywords) kw(k);
  });
}

/** MEMBRANCE, a card was bought. GENESIS: the first Memory minion bought each turn also gives a plain copy to hand
 *  (hand full: none). BONDS: buying a copy of a minion that stood on your board gives every Gilded board minion +a/+h,
 *  permanently. */
function batchCOnBuy(state: RunState, a: AncientsState, cardId: string, from: AncientBuyFrom): void {
  if (!isMinionId(cardId)) return;
  if (from.memory) {
    const first = sincePairing(state, 'memoryBuys', memoryBuysThisTurn(state)) === 0;
    a.memoryBuys = { wave: state.wave, n: memoryBuysThisTurn(state) + 1 };
    if (first && effectOf(state, 'memoryFirstBuyCopy')) { procAncient(state); gorrCopyToHand(state, cardId); } // MEMBRANCE × GENESIS fires (R-FX-ANCIENT-PROC-01)
  }
  const mb = effectOf(state, 'buyControlledBuffsGilded');
  if (mb && from.controlled) {
    const gilded = state.board.filter((c) => c.golden);
    if (gilded.length > 0) captureBuffFx(state, undefined, 'spell', () => { for (const c of gilded) addBuff(c, ANCIENTS.bonds.name, mb.attack, mb.health); });
  }
}

// ── Gorun (Blade Mastery) hooks ──
/** GORUN × DEATH, Shop half: a friendly minion died in the Shop. A random OTHER board minion gains the Attack it had,
 *  permanently (a Shop gain). Nobody else on the board: nothing. */
function gorunShopDeath(state: RunState, died: BoardCard): void {
  const a = live(state);
  const e = a ? effectOf(state, 'deathGivesAttack') : undefined;
  if (!a || !e || died.attack <= 0) return;
  if (e.perTurn !== undefined && gorunGivesThisTurn(state) >= e.perTurn) return; // ancient pass 2: "twice per turn"
  const others = state.board.filter((c) => c.uid !== died.uid);
  if (others.length === 0) return;
  a.gorunGives = { wave: state.wave, n: gorunGivesThisTurn(state) + 1 };
  procAncient(state); // GORUN × DEATH fires (R-FX-ANCIENT-PROC-01)
  const rng = makeRng(state.rngCursor);
  const heir = others[rng.int(others.length)]!;
  state.rngCursor = rng.state();
  captureBuffFx(state, undefined, 'spell', () => addBuff(heir, ANCIENTS.death.name, died.attack, 0));
}

/** GORUN × FORTUNE / FIBBSY × WAR: attacks still needed for the next payout (the carried count plus `attacks` so far in the fight on
 *  screen). Null when Fortune is not picked. */
export function ancientGorunAttacksLeft(state: RunState, attacks = 0): number | null {
  const e = live(state) ? effectOf(state, 'attacksGold') ?? effectOf(state, 'attacksCastRuby') : undefined;
  if (!e) return null;
  const every = Math.max(1, e.every);
  return every - (((live(state)?.gorunAttacks ?? 0) + Math.max(0, attacks)) % every);
}

// ── Mimic (Mimicry) hooks ──
/** MIMIC × FORTUNE: Spoils again, as a passive. Called by recruit's `bankSpoils` (THE sale hook) for every sale: returns
 *  the extra Gold to bank for next turn (0 unless the pairing is live) and keeps this turn's total for the live text. */
export function ancientSpoilsPassive(state: RunState): number {
  const a = live(state);
  const e = a ? effectOf(state, 'spoilsPassive') : undefined;
  if (!a || !e || e.gold <= 0) return 0;
  a.mimicSpoilGold = { wave: state.wave, gold: (a.mimicSpoilGold?.wave === state.wave ? a.mimicSpoilGold.gold : 0) + e.gold };
  procAncient(state); // MIMIC × FORTUNE fires (R-FX-ANCIENT-PROC-01)
  return e.gold;
}

/** MIMIC × BONDS: Four Peat again, as a passive (read by the reducer's `gorrQuestBuy`, Four Peat's own code). */
export function ancientFourPeatPassive(state: RunState, fired = false): boolean {
  const on = !!live(state) && !!effectOf(state, 'fourPeatPassive');
  if (on && fired) procAncient(state); // `fired`: the passive's copy just paid, MIMIC × BONDS fires (R-FX-ANCIENT-PROC-01)
  return on;
}

/** MIMIC × GENESIS: how many powers a pressed Mimicry offers (0 = Mimicry opens by itself at Start of Turn, as native). */
export function ancientMimicManual(state: RunState): number {
  const e = live(state) ? effectOf(state, 'mimicryManual') : undefined;
  return e ? Math.max(1, e.options) : 0;
}

/** Start of Turn, each its own beat (R-SOT-BEAT-01). MEMBRANCE × TIME: a plain copy of a random minion from the last
 *  opponent's board. MIMIC × TIME: a plain copy of a random minion that died last combat (either side, Soulkeeper's
 *  pool). Both seeded off the run cursor. No combat yet, nothing died, or a full hand: nothing. */
function batchCStartOfTurn(state: RunState): void {
  if (!live(state) || state.hand.length >= handCap(state)) return;
  const src = { kind: 'hero' as const, id: state.heroId, label: ANCIENTS.time.name };
  if (effectOf(state, 'sotCopyLastFoe')) {
    const id = pickId(state, (state.lastCombat?.initial.enemy ?? []).map((m) => m.cardId).filter((c) => isMinionId(c) && canCopy(c)));
    if (id) recordSotBeat(state, src, () => { gorrCopyToHand(state, id); });
  }
  if (effectOf(state, 'sotCopyLastCombatDeath')) {
    const id = pickId(state, [...new Set(lastCombatDeaths(state).map((d) => d.cardId))].filter((c) => isMinionId(c) && canCopy(c)));
    if (id) recordSotBeat(state, src, () => { gorrCopyToHand(state, id); });
  }
}

/** This batch's combat halves (read per side; they ride a snapshot like every Ancient mod). */
function batchCCombatMods(state: RunState): Partial<QuestCombatMods> {
  const out: Partial<QuestCombatMods> = {};
  const a = live(state);
  if (!a?.picked) return out;
  if (effectOf(state, 'soulkeeperKeepsStats')) out.ancientGraves = true;
  if (effectOf(state, 'afterCombatFirstFoeCopy')) out.ancientFirstFoeDeathCopy = { label: ANCIENTS.time.name };
  const dga = effectOf(state, 'deathGivesAttack');
  if (dga) out.ancientDeathGivesAttack = { label: ANCIENTS.death.name, ...(dga.perTurn !== undefined ? { left: Math.max(0, dga.perTurn - gorunGivesThisTurn(state)), flag: ANCIENT_GORUN_GIFT_FLAG } : {}) };
  const ag = effectOf(state, 'attacksGold');
  if (ag) out.ancientAttackGold = { every: ag.every, tick: a.gorunAttacks ?? 0, gold: ag.gold, flag: ANCIENT_ATTACK_GOLD_FLAG, label: ANCIENTS.fortune.name };
  const ar = effectOf(state, 'attacksCastRuby'); // FIBBSY × WAR: the same meter, paying a permanent Ruby on the attacker
  if (ar) out.ancientAttackGold = { every: ar.every, tick: a.gorunAttacks ?? 0, gold: 0, ruby: true, flag: ANCIENT_ATTACK_RUBY_FLAG, label: ANCIENTS.war.name };
  if (effectOf(state, 'bladeMasteryHealth')) out.ancientBladeHealth = true;
  const wf = effectOf(state, 'socWardFlurry');
  if (wf) out.ancientSocWardFlurry = { count: wf.count, label: ANCIENTS.genesis.name };
  if (effectOf(state, 'socBladeMastery')) out.ancientSocBlade = { label: ANCIENTS.time.name };
  if (effectOf(state, 'bladeMasteryBonds')) out.ancientBladeBonds = { label: ANCIENTS.bonds.name };
  if (effectOf(state, 'autoReclaimLeftmostEcho')) out.ancientAutoReclaim = { label: ANCIENTS.death.name };
  // MIMIC × WAR: every spell cast this GAME (`spellsCast` counts from the run's start, so casts made before the pick
  // are already in it).
  if (effectOf(state, 'unitedFrontPassive') && (state.spellsCast ?? 0) > 0) out.ancientUnitedFront = state.spellsCast;
  return out;
}

/** The `questTrigger` flag Gorun × Death's capped combat gift pulses on every give (the replay's live "left this turn"). */
export const ANCIENT_GORUN_GIFT_FLAG = 'ancientGorunGift';

/** Settle. GORUN × FORTUNE: the running attack count the fight hands back (its Gold came home through `playerBonusGold`). */
function batchCAfterCombat(state: RunState, a: AncientsState, result: CombatResult): void {
  if ((effectOf(state, 'attacksGold') || effectOf(state, 'attacksCastRuby')) && result.playerAncientAttackGoldTick !== undefined) a.gorunAttacks = result.playerAncientAttackGoldTick;
}

/** This batch's live power-text values. `{uBonds}` = Underdweller × Bonds' live +X/+X; `{mbFirst}` = Membrance × Genesis'
 *  "this turn" state; `{goLeft}` = attacks still needed for Gorun × Fortune's next Gold (live through a fight, off the
 *  replay's Blade Mastery tally `fxBladeAttacksPreview`); `{mSpoilGold}` = Gold Mimic × Fortune banked this turn;
 *  `{mSpells}` = spells cast this game (Mimic × War's grant); `{mBuys}` = minions bought this turn toward Mimic × Bonds;
 *  `{mimicBase}` = Mimic × Genesis: the pressed Mimicry's own text while no power is wielded, else the wielded power's. */
function batchCPowerText(state: RunState, text: string, base: string): string {
  const a = live(state);
  if (!a) return text;
  const ub = effectOf(state, 'copyOfControlledBuffImproves');
  const mg = effectOf(state, 'mimicryManual');
  const native = (wieldedPowerId(state, 0) ?? state.heroId) === state.heroId;
  return text.split('{uBonds}').join(String(ub ? a.underBondsGain ?? ub.amount : 0))
    .replace('{mbFirst}', sincePairing(state, 'memoryBuys', memoryBuysThisTurn(state)) === 0 ? ' Ready this turn.' : ' Used this turn.')
    .replace('{goLeft}', String(ancientGorunAttacksLeft(state, state.fxBladeAttacksPreview ?? 0) ?? 0))
    .replace('{mSpoilGold}', String(a.mimicSpoilGold?.wave === state.wave ? a.mimicSpoilGold.gold : 0))
    .split('{mSpells}').join(String(state.spellsCast ?? 0))
    .replace('{mBuys}', String(Math.min(3, state.gorrBuys?.length ?? 0)))
    .replace('{mimicBase}', mg && native ? `**Discover** a hero power to wield this turn, from **${mg.options}** options. Once per turn.` : base);
}

// ══ ANCIENT PASS 2 (owner 2026-11-16) ═════════════════════════════════════════════════════════════════════════════
// Reworks to Flash, Frank, Gambler, Gildmaster, Gorr, Gorun, Hunch, Indy, Juggler, Keshi, Risen, Membrance, Midas, Mimic
// and Nadja pairings. The data lives in `ANCIENT_PAIRINGS`; the hooks that need their own home are here.

/** GORUN × DEATH: Attack gifts already made in the Shop this turn (a new wave reads 0). */
function gorunGivesThisTurn(state: RunState): number {
  const g = live(state)?.gorunGives;
  return g && g.wave === state.wave ? g.n : 0;
}

/** HUNCH × BONDS: targeted spells cast from hand this turn that took the double cast. */
function hunchTargetedThisTurn(state: RunState): number {
  const h = live(state)?.hunchTargeted;
  return h && h.wave === state.wave ? h.n : 0;
}

/** HUNCH × BONDS (owner 2026-11-16): "Your first 3 targeted spells each turn cast twice." READ-ONLY (the hand badge
 *  previews it through `spellCasts`): 2 while `def` is targeted and the turn's budget is open, else 1. Only the from-hand
 *  cast sites spend it (`ancientNoteHandSpellCast`). */
export function ancientTargetedSpellMult(state: RunState, def: CardDef): number {
  return ancientTargetedCastMult(state, !!def.target);
}

/** HUNCH × BONDS, the shared read for every targeted cast from hand (R-ANCFIX-04): a Shop spell (above), and the casts
 *  Yazzus also counts as targeted spells, which never reach `spellCasts`: a Ruby (`rubyCastCount`) and an aimed
 *  card-minted Gift or Whisper (`giftCastCount`: a Clue, Tower Shield). 2 while `targeted` and the budget is open. */
export function ancientTargetedCastMult(state: RunState, targeted: boolean): number {
  const e = live(state) && targeted ? effectOf(state, 'firstTargetedSpellsTwice') : undefined;
  return e && hunchTargetedThisTurn(state) < e.count ? 2 : 1;
}

/** HUNCH × BONDS: a spell was just cast from hand (after its whole cast loop): a targeted one spends one of the turn's
 *  doubles. Called beside the Spell Thesis spend at every from-hand cast site. */
export function ancientNoteHandSpellCast(state: RunState, def: CardDef): void {
  if (def.target && !def.singleCast) ancientNoteTargetedCast(state);
}

/** HUNCH × BONDS: a targeted cast from hand (a Shop spell, a Ruby, an aimed Clue / Tower Shield / Whisper) spends one of
 *  the turn's doubles. A no-op unless picked or once the budget is spent. */
export function ancientNoteTargetedCast(state: RunState): void {
  // Counted on every run with Ancients on, picked or not (the look-back, R-ANCFIX-03): targeted spells cast earlier on
  // the pick turn are among "your first 3 this turn". Only Hunch × Bonds reads it.
  const a = live(state);
  if (!a) return;
  const hb = effectOf(state, 'firstTargetedSpellsTwice');
  if (hb && hunchTargetedThisTurn(state) < hb.count) procAncient(state); // HUNCH × BONDS fires: this cast was doubled (R-FX-ANCIENT-PROC-01)
  a.hunchTargeted = { wave: state.wave, n: hunchTargetedThisTurn(state) + 1 };
}

/** KESHI × FORTUNE (owner 2026-11-16): "opening a Triple Reward gives 3 extra Gold." A Triple Reward card was just played
 *  (its Discover opened): gain the Gold now. */
export function ancientOnTripleRewardOpen(state: RunState): void {
  const a = live(state);
  const e = a ? effectOf(state, 'tripleRewardOpenGold') : undefined;
  if (!a || !e || e.gold <= 0) return;
  gainGold(state, e.gold);
  a.keshiOpenGold = (a.keshiOpenGold ?? 0) + e.gold;
  procAncient(state); // KESHI × FORTUNE fires (R-FX-ANCIENT-PROC-01)
}

/** MEMBRANCE × BONDS (owner 2026-11-16): "Playing a Gilded minion gives you 2 Triple Rewards." How many MORE Triple
 *  Rewards a Gilded play grants beyond its usual one (0 unless picked). */
export function ancientGildedPlayExtraRewards(state: RunState, fire = false): number {
  const e = live(state) ? effectOf(state, 'gildedPlayExtraRewards') : undefined;
  const n = e ? Math.max(0, e.extra) : 0;
  if (fire && n > 0) procAncient(state); // `fire`: a Gilded play is paying them now, MEMBRANCE × BONDS fires (R-FX-ANCIENT-PROC-01)
  return n;
}

/** MIMIC × WAR: a Shop spell was cast (`castSpell`'s R-SHOPSPELL-01 tally). Counted on every Ancients run from its start,
 *  so a War picked later already reads the game so far. */
export function ancientNoteShopSpell(state: RunState): void {
  const a = live(state);
  if (a) a.shopSpellsCast = (a.shopSpellsCast ?? 0) + 1;
  countHeroQuest(state, 'castShopSpells', 1); // TOBIN × FORTUNE
}

/** MIMIC × WAR: the +X/+X the End-of-Turn grant gives right now (+1/+1 per `every` Shop spells cast this game). */
function mimicWarGrant(state: RunState): number {
  const e = effectOf(state, 'eotUnitedFrontPerShopSpells');
  return e ? Math.floor(Math.max(0, live(state)?.shopSpellsCast ?? 0) / Math.max(1, e.every)) : 0;
}

/** Carnival Coins in hand (Juggler × Time reads it at End of Turn and in its live text). */
function coinsInHand(state: RunState): number {
  return state.hand.filter((c) => c.cardId === CARNIVAL_COIN_ID).length;
}

/** Is one of this pass's End-of-Turn pairings live (the `ancientPass2Eot` recurring entry)? JUGGLER × TIME and MIMIC × WAR. */
export function ancientPass2EotLive(state: RunState): boolean {
  if (!live(state)) return false;
  return (!!effectOf(state, 'eotCoinsImprove') && coinsInHand(state) > 0) || (!!effectOf(state, 'eotUnitedFrontPerShopSpells') && mimicWarGrant(state) > 0);
}

/** The label the `ancientPass2Eot` beat carries: the picked Ancient's name. */
export function ancientPass2EotLabel(state: RunState): string {
  const id = live(state)?.picked;
  return id ? ANCIENTS[id].name : 'Ancient';
}

/** Run this pass's End-of-Turn pairings (`step` = the recurring loop's per-wave capture). JUGGLER × TIME: the Coins improve
 *  +a/+h per Coin in hand (Rune of Mastery repeats the improvement, like War's). MIMIC × WAR: one friendly minion of each
 *  type (United Front's banner pick) gains +X/+X, a Shop buff, so permanent. */
export function ancientRunPass2Eot(state: RunState, step: (run: () => void) => void): void {
  const a = live(state);
  if (!a) return;
  const ju = effectOf(state, 'eotCoinsImprove');
  const n = coinsInHand(state);
  if (ju && n > 0) {
    const reps = improveReps(state);
    a.jugglerCoinBonus = { attack: (a.jugglerCoinBonus?.attack ?? 0) + ju.attack * n * reps, health: (a.jugglerCoinBonus?.health ?? 0) + ju.health * n * reps };
  }
  const x = mimicWarGrant(state);
  if (x > 0) {
    const banner = bannerRecipientsOf(state);
    if (banner.length > 0) step(() => { for (const m of banner) addBuff(m, ANCIENTS.war.name, x, x); });
  }
}

/** This pass's combat halves (read per side; they ride a snapshot like every Ancient mod). FRANK × WAR: the repeating hero Pummel (each crossing one
 *  Clearance stack, pulsed live on the stacks flag the replay already counts). MIDAS × WAR: the Start-of-Combat Ward. */
function pass2CombatMods(state: RunState): Partial<QuestCombatMods> {
  const out: Partial<QuestCombatMods> = {};
  const a = live(state);
  if (!a?.picked) return out;
  const fk = effectOf(state, 'pummelClearanceStack');
  if (fk) out.ancientPummelCharge = { every: fk.every, dealt: a.pummelDealt ?? 0, flag: ANCIENT_CLEARANCE_STACK_FLAG, label: ANCIENTS.war.name, repeat: true };
  if (effectOf(state, 'socWardPerGilded')) out.ancientMidasWard = { label: ANCIENTS.war.name };
  return out;
}

/** This pass's live power-text values. `{fPummelLeft}` = Flash × War's payouts left this combat (live through a fight);
 *  `{fkPummelNow}` / `{fkPummelEvery}` = Frank × War's Pummel progress (live); `{gTimeTribe}` = the type Gorr × Time would
 *  refresh into right now; `{goDeathLeft}` = Gorun × Death's gifts left this turn; `{hTargetLeft}` = Hunch × Bonds'
 *  doubles left this turn; `{juCoins}` = Coins in hand; `{kOpenGold}` = Keshi × Fortune's Gold so far; `{mShopX}` /
 *  `{mShopSpells}` = Mimic × War's grant and its Shop-spell count. */
function pass2PowerText(state: RunState, text: string, combat: AncientPowerLive): string {
  const a = live(state);
  if (!a) return text;
  const dealt0 = a.pummelDealt ?? 0;
  const dealt = dealt0 + Math.max(0, combat.friendlyDamage ?? 0);
  const fp = effectOf(state, 'pummelEnemyCopy');
  const fpEvery = Math.max(1, fp?.every ?? 1);
  const fpPaid = Math.floor(dealt / fpEvery) - Math.floor(dealt0 / fpEvery);
  const fk = effectOf(state, 'pummelClearanceStack');
  const gd = effectOf(state, 'deathGivesAttack');
  const hb = effectOf(state, 'firstTargetedSpellsTwice');
  return text.replace('{fPummelLeft}', String(fp ? Math.max(0, Math.max(1, fp.perCombat ?? 1) - fpPaid) : 0))
    .replace('{fkPummelNow}', String(fk ? dealt % Math.max(1, fk.every) : 0)).replace('{fkPummelEvery}', String(fk?.every ?? 0))
    .replace('{gTimeTribe}', effectOf(state, 'eotRefreshTopTribeFreeze') ? tribeName(dominantBoardTribe(state)) : '')
    .replace('{goDeathLeft}', String(gd?.perTurn !== undefined ? Math.max(0, gd.perTurn - gorunGivesThisTurn(state) - Math.max(0, combat.attackGifts ?? 0)) : 0))
    .replace('{hTargetLeft}', String(hb ? Math.max(0, hb.count - hunchTargetedThisTurn(state)) : 0))
    .replace('{juCoins}', String(coinsInHand(state)))
    .replace('{kOpenGold}', String(a.keshiOpenGold ?? 0))
    .split('{mShopX}').join(String(mimicWarGrant(state)))
    .replace('{mShopSpells}', String(Math.max(0, a.shopSpellsCast ?? 0)));
}

// ══ DUOS HEROES: Priestess and Magician (owner pairings 2026-11-10, R-ANCDUOS-01) ═══════════════════════════════════
//
// Both heroes are Duos only. Everything here is a no-op unless the run has Ancients on AND one of their pairings is
// picked; Ancients are not on in any Duos game players can reach (the header's "Duos heroes" note).
//
//  PRIESTESS (Passaria, `passaria`, 2 Gold, targeted, once per turn: "Pass a non-Gilded minion in the Shop or on your
//  board."). "A pass" is every pass THIS run makes (`ancientOnPassMade`, called from the two places a pass is recorded:
//  the reducer's `passCard` and recruit's `effectPassCard`). A team effect and a Magic Hat copy are not passes.
//  · `passEchoGainsRise`          the passed minion (its outbox copy: what the teammate receives) gains Rise when it
//                                 has an Echo, permanently. A refund takes it off again. (Death)
//  · (Fortune)                    no primitive: the pairing's `power` override (`cost: 0`).
//  · `socBuffPerPass`             COMBAT: Braum's `ancientSocBuffAll`, x the cards this run passed this GAME
//                                 (`ancientPassesThisGame`, read off the outbox; owner 2026-11-16). A combat buff. (War)
//  · `passariaCopyToHand`         a Passaria pass also puts a plain copy of the minion in your hand (hand full: none);
//                                 Passaria costs 4 (`power`). A refund takes the copy back while it is in hand. (Genesis)
//  · `passSpellResetsPassaria`    Passaria costs 0 (`power`); every Shop spell this run passes resets it (usable again
//                                 this turn; the entry's `ancReset`, so a refund takes the reset back). (Time)
//  · `passBuffsLeftmosts`         every pass: your left-most board minion gains +a/+h now (after the card left), and
//                                 the outbox entry carries the teammate's half (`bonds` -> `passBonds` on the wire),
//                                 which their run applies to ITS left-most board minion the moment the card is
//                                 received (`ancientReceivePassBonds`, from the reducer's `receivePass`). (Bonds)
//  MAGICIAN (Magic Hat, `magicHat`, passive; `magicHat.ts`). The hat's shape is `ancientHatShape` (read by
//  `magicHatView`); a fired hat calls `ancientOnHatFired` (the copy) and `ancientOnHatTrigger` (the trigger).
//  · `hatEchoGainsRiseOrTaunt`    the copy of a minion with an Echo gains Rise or Taunt, a seeded coin flip off the run
//                                 cursor; a keyword it already has is never the one rolled (both: nothing). (Death)
//  · `hatUpgradeDiscount`         each trigger: the Shop upgrade costs `amount` less (`cutUpgradeCost`, floor 0), for
//                                 the current upgrade only (every tier-up resets the price, as for any discount). (Fortune)
//  · `socMateCopiesShareStats`    COMBAT: `QuestCombatMods.ancientMateSwap`, a tag-team fight's opening Start of
//                                 Combat. (War)
//  · `hatGenesis`                 the hat needs `buys` buys; a minion copy is Gilded, a spell copy is `spellCopies`
//                                 copies (one pass row, `passCopies`). The per-turn cap is unchanged. (Genesis)
//  · `sotCopyPassedCard`          Start of Turn, its own beat: a plain copy of a random card this run has passed this
//                                 game (every outbox card that was not refunded: Magic Hat copies and ordinary
//                                 passes), off the run cursor. Hand full: nothing. (Time)
//  · `hatNoCap`                   no per-turn cap. (Bonds)

/** Cards THIS run passed this turn (every pass it made: the hand pass, Passaria, a pass spell, a sold minion a rune
 *  passed). Never a team effect, a Magic Hat copy, or a pass that came back. */
export function ancientPassesThisTurn(state: Pick<RunState, 'duos' | 'wave'>): number {
  return (state.duos?.outbox ?? []).filter((e) => e.wave === state.wave && !e.team && !e.hat && !e.refunded).length;
}

/** Cards THIS run passed this GAME (every pass it made, any turn; never a team effect, a Magic Hat copy, or a pass that
 *  came back). PRIESTESS × WAR's count (owner 2026-11-16). */
export function ancientPassesThisGame(state: Pick<RunState, 'duos'>): number {
  return (state.duos?.outbox ?? []).filter((e) => !e.team && !e.hat && !e.refunded).length;
}

/**
 * THIS RUN JUST PASSED A CARD: the last outbox entry is that pass (call it right after the entry is recorded, before the
 * pass watchers run). PRIESTESS × DEATH / GENESIS / BONDS. A restore's replayed pass runs it too: what it gives THIS run
 * was dropped with the turn, and what rides the entry is already on the teammate's run under the same pass key.
 */
export function ancientOnPassMade(state: RunState): void {
  const a = live(state);
  const out = state.duos?.outbox;
  const e = out?.[out.length - 1];
  if (!a?.picked || !e || e.team || e.hat) return;
  const def = CARD_INDEX[e.card.cardId];
  const minion = !!def && !def.spell && !def.ruby;
  // DEATH: the minion the teammate receives has Rise.
  if (minion && effectOf(state, 'passEchoGainsRise') && instanceEffects(e.card).some(isEchoEffect) && !e.card.keywords.includes('R')) {
    e.card.keywords.push('R');
    e.ancRise = true;
    procAncient(state); // PRIESTESS × DEATH fires (R-FX-ANCIENT-PROC-01)
  }
  // GENESIS: a Passaria pass also gets you a plain copy (the printed card). Hand full: none.
  if (minion && def && canCopy(def.id) && e.power != null && effectOf(state, 'passariaCopyToHand') && state.hand.length < handCap(state)) {
    e.copyUid = grantMinionToHandOrBoard(state, def, false).uid;
  }
  // TIME: a Shop spell passed (never a reward token or a Ruby) resets a spent Passaria. Marked on the entry, so a refund
  // takes the reset back.
  if (def?.spell && !def.token && !def.ruby && effectOf(state, 'passSpellResetsPassaria')) {
    const slot = activePowers(state).findIndex((p) => p.kind === 'passaria');
    if (slot === 0 && !state.heroReady) { state.heroReady = true; e.ancReset = true; }
    else if (slot === 1 && state.heroReady2 === false) { state.heroReady2 = true; e.ancReset = true; }
    if (e.ancReset) procAncient(state); // PRIESTESS × TIME fires: the spell reset Passaria (R-FX-ANCIENT-PROC-01)
  }
  // BONDS: your left-most minion now; the teammate's rides the card.
  const b = effectOf(state, 'passBuffsLeftmosts');
  if (b) {
    procAncient(state); // PRIESTESS × BONDS fires on every pass (R-FX-ANCIENT-PROC-01)
    e.bonds = { attack: b.attack, health: b.health };
    const mine = state.board[0];
    if (mine) { e.bondsUid = mine.uid; fromHeroPower(state, () => { addBuff(mine, ANCIENTS.bonds.name, b.attack, b.health); }); } // a refund takes it off (R-DUOS-PASS-WAITS-01)
  }
}

/** The most a pass may give the receiver's left-most minion (the printed pairing: the payload comes from another client). */
function passBondsCap(): { attack: number; health: number } {
  const e = ANCIENT_PAIRINGS.priestess?.bonds?.effects.find((x): x is Extract<AncientEffect, { do: 'passBuffsLeftmosts' }> => x.do === 'passBuffsLeftmosts');
  return { attack: e?.attack ?? 0, health: e?.health ?? 0 };
}

/**
 * PRIESTESS × BONDS, the TEAMMATE's half: a pass carrying `passBonds` was just received by this run (landed in the hand
 * or waiting for room; never a refused one). Its left-most board minion gains the stats, permanently. An empty board:
 * nothing. Exactly once: the caller runs it only on the action that recorded the pass key. Needs no Ancient on THIS run
 * (the pairing is the sender's); amounts are clamped to the printed pairing.
 */
export function ancientReceivePassBonds(state: RunState, card: unknown): void {
  const pb = (card as { passBonds?: { attack?: unknown; health?: unknown } } | null)?.passBonds;
  if (!pb || typeof pb !== 'object' || !state.duos) return;
  const cap = passBondsCap();
  const num = (v: unknown, max: number): number => Math.min(max, Math.max(0, Math.floor(typeof v === 'number' && Number.isFinite(v) ? v : 0)));
  const attack = num(pb.attack, cap.attack), health = num(pb.health, cap.health);
  const target = state.board[0];
  if (!target || (attack <= 0 && health <= 0)) return;
  addBuff(target, ANCIENTS.bonds.name, attack, health);
}

/** The Magic Hat's shape under the picked pairing (empty without one): Genesis' buys, Bonds' no cap. Takes the slim run
 *  `magicHatView` is given, so the text, the badge and the ready glow can call it from any screen. */
export function ancientHatShape(run: Partial<Pick<RunState, 'heroId' | 'adoptedPowerId' | 'mimicPowerId' | 'voidPowerIds' | 'ancientsEnabled' | 'ancients'>>): { need?: number; noCap?: true } {
  const a = run.ancientsEnabled ? run.ancients : undefined;
  if (!a?.picked || !run.heroId) return {};
  const fx = ancientPairingFor(ancientPairingHeroId({ heroId: run.heroId, adoptedPowerId: run.adoptedPowerId, mimicPowerId: run.mimicPowerId, voidPowerIds: run.voidPowerIds }), a.picked)?.effects ?? [];
  const g = fx.find((x): x is Extract<AncientEffect, { do: 'hatGenesis' }> => x.do === 'hatGenesis');
  return { ...(g ? { need: Math.max(1, g.buys) } : {}), ...(fx.some((x) => x.do === 'hatNoCap') ? { noCap: true as const } : {}) };
}

/**
 * THE HAT FIRED: `copy` is the card about to be sent (already its own instance, never the card the Magician keeps).
 * GENESIS Gilds a minion copy (a spell is sent as several: the return value, 1 otherwise); DEATH gives a copy with an
 * Echo Rise or Taunt.
 */
export function ancientOnHatFired(state: RunState, copy: BoardCard): number {
  if (!live(state)?.picked) return 1;
  const def = CARD_INDEX[copy.cardId];
  const minion = !!def && !def.spell && !def.ruby;
  let copies = 1;
  const g = effectOf(state, 'hatGenesis');
  if (g) {
    if (minion) gildMinion(copy, undefined, state); // no run passed: the Gild is the teammate's card, not one of this run's gilds
    else copies = Math.max(1, Math.floor(g.spellCopies));
  }
  if (minion && effectOf(state, 'hatEchoGainsRiseOrTaunt') && instanceEffects(copy).some(isEchoEffect)) {
    const lacks = (['R', 'T'] as Keyword[]).filter((k) => !copy.keywords.includes(k));
    const k = lacks.length === 2 ? pickId(state, lacks) : lacks[0];
    if (k) copy.keywords.push(k as Keyword);
  }
  return copies;
}

/** THE HAT TRIGGERED (a copy was sent, or would have been with a teammate). FORTUNE: the Shop upgrade costs less. */
export function ancientOnHatTrigger(state: RunState): void {
  const e = live(state) ? effectOf(state, 'hatUpgradeDiscount') : undefined;
  if (e) { procAncient(state); cutUpgradeCost(state, e.amount); } // MAGICIAN × FORTUNE fires (R-FX-ANCIENT-PROC-01)
}

/** The card ids this run has passed this game (Magic Hat copies and its own passes; a refunded pass never left). */
function passedCardIds(state: RunState): string[] {
  return (state.duos?.outbox ?? []).filter((e) => !e.team && !e.refunded && !!CARD_INDEX[e.card.cardId] && canCopy(e.card.cardId)).map((e) => e.card.cardId);
}

/** MAGICIAN × TIME: Start of Turn, a plain copy of a random card passed this game, its own beat (R-SOT-BEAT-01). */
function duosStartOfTurn(state: RunState): void {
  if (!live(state) || !effectOf(state, 'sotCopyPassedCard') || state.hand.length >= handCap(state)) return;
  const id = pickId(state, passedCardIds(state));
  const def = id ? CARD_INDEX[id] : undefined;
  if (!def) return;
  recordSotBeat(state, { kind: 'hero', id: state.heroId, label: ANCIENTS.time.name }, () => {
    if (def.spell || def.ruby) conjureToHand(state, [def], 1);
    else gorrCopyToHand(state, def.id);
  });
}

/** The Duos heroes' combat halves (the simulator reads each per side). */
function duosCombatMods(state: RunState): Partial<QuestCombatMods> {
  const out: Partial<QuestCombatMods> = {};
  if (!live(state)?.picked) return out;
  const w = effectOf(state, 'socBuffPerPass');
  const n = w ? ancientPassesThisGame(state) : 0;
  if (w && n > 0) out.ancientSocBuffAll = { attack: w.attack * n, health: w.health * n, label: ANCIENTS.war.name };
  if (effectOf(state, 'socMateCopiesShareStats')) out.ancientMateSwap = { label: ANCIENTS.war.name };
  return out;
}

/** The Duos heroes' live power-text values. `{prPassed}` / `{prWarA}` / `{prWarH}` = cards Priestess passed this game
 *  and War's Start-of-Combat grant right now; `{prUsesLeft}` = Passaria uses left this turn; `{prReady}` = Time's live
 *  state (" Ready." / " Used this turn."); `{mgPassed}` = cards the Magician has passed this game (Time's pool). */
function duosPowerText(state: RunState, text: string): string {
  const a = live(state);
  if (!a) return text;
  const w = effectOf(state, 'socBuffPerPass');
  const n = ancientPassesThisGame(state);
  return text.replace('{prPassed}', String(n)).replace('{prWarA}', String((w?.attack ?? 0) * n)).replace('{prWarH}', String((w?.health ?? 0) * n))
    .replace('{prUsesLeft}', String(Math.max(0, (a.powerOverride?.usesPerTurn ?? 1) - (state.heroUsesThisTurn ?? 0))))
    .replace('{prReady}', state.heroReady ? ' **Ready.**' : ' Used this turn.')
    .replace('{mgPassed}', String(passedCardIds(state).length));
}

// ══ DUOS HERO: Cindy (owner pairings 2026-11-14, R-ANCCINDY-01..06) ═══════════════════════════════════════════════════
//
// Cindy is Duos only. Everything here is a no-op unless the run has Ancients on AND one of her pairings is picked;
// Ancients are not on in any Duos game players can reach (the header's "Duos heroes" note, R-ANCDUOS-01).
//
//  CINDY (Golden Gratitude, `gratitude`, 0 Gold, once per game: "The next minion your teammate buys gives you a Gilded
//  copy of it."; `goldenGratitude.ts`). What a pairing gives the TEAMMATE rides the pass channel: a `gift` team effect
//  (Death, Time), or a rider on the arm (`gratitude` with `gild` / `link`: Genesis, Bonds), so it lands once, in order.
//  · `avengeTeammateGetsCard`     a hero Avenge (15) on ONE running count of friendly deaths across BOTH phases
//                                 (`cindyDeaths`, the 2026-10-09 shape): SHOP at `fireOnFriendDeath` (every Shop death
//                                 path: a destroy, a pending destroy, a devour; never a sale or a consume), the gift
//                                 queued right then; COMBAT through `QuestCombatMods.ancientMateGiftAvenge` (`sendTeam`,
//                                 real time), settle adding the fight's deaths. Rune of Fury repeats the combat half. (Death)
//  · `goldSpentRefreshesPower`    `ancientOnGoldSpent` (the reducer's `spendGold`): every 40 Gold (one running count)
//                                 gives Golden Gratitude its use back. While the power WAITS on the teammate's buy, the
//                                 refresh is banked and pays the moment the copy lands; one earned while it is unused
//                                 has nothing to refresh. (Fortune)
//  · `socGildLeftmost`            COMBAT: `QuestCombatMods.ancientSocGildLeftmost`, Start of Combat (Time's gild, left-most).
//                                 An Engraved body keeps the stats (the Engraved rule) and `ancientGildKept` keeps the
//                                 Gilded flag at settle (`cindyAfterCombat`). (War)
//  · `gratitudeGildsMateBuy`      the arm carries `gild`; the teammate's `gratitudeBuy` Gilds the minion bought. (Genesis)
//  · `nextTurnTeamCard`           the pick stamps `cindyTimeWave = wave + 1`; that Start of Turn (its own beat) gives
//                                 Cindy a Goldcrafter (hand room permitting) and her teammate one (a `gift`). Once. (Time)
//  · `gratitudeLinksCopies`       the arm carries `link`; the teammate's `gratitudeBuy` stamps both copies with one link
//                                 id (`BoardCard.duosLink`). The mirroring itself is `duosLinks.ts`. (Bonds)
//  An Ancient picked AFTER the press (the power already waiting) sends its rider as an `update` arm (`cindyOnPick`).

/** CINDY × GENESIS / BONDS: the riders Golden Gratitude's arm carries to the teammate's run (none without them). */
export function ancientGratitudeRiders(state: RunState): { gild?: true; link?: true } {
  if (!live(state)?.picked) return {};
  return {
    ...(effectOf(state, 'gratitudeGildsMateBuy') ? { gild: true as const } : {}),
    ...(effectOf(state, 'gratitudeLinksCopies') ? { link: true as const } : {}),
  };
}

/** THE PICK. TIME: the next turn pays. GENESIS / BONDS with Golden Gratitude already waiting: its rider follows the arm. */
function cindyOnPick(state: RunState, a: AncientsState): void {
  const t = effectOf(state, 'nextTurnTeamCard');
  if (t) { a.cindyTimeWave = state.wave + 1; a.cindyTimeDone = undefined; }
  const riders = ancientGratitudeRiders(state);
  if (state.cindyGratitude === 'armed' && (riders.gild || riders.link)) queueTeamEffect(state, { kind: 'gratitude', update: true, ...riders });
}

/** Give the teammate one `cardId` (a `gift` team effect: their hand, or it waits for room). No teammate: nothing. */
function giftMate(state: RunState, cardId: string): void {
  if (state.duos && CARD_INDEX[cardId]) queueTeamEffect(state, { kind: 'gift', cardId });
}

/** DEATH, Shop half: a friendly minion died in the Shop. Every 15th, the teammate gets a Goldcrafter right then. */
function cindyShopDeath(state: RunState, a: AncientsState): void {
  const e = effectOf(state, 'avengeTeammateGetsCard');
  if (!e) return;
  a.cindyDeaths = ((a.cindyDeaths ?? 0) + 1) % Math.max(1, e.every);
  if (a.cindyDeaths === 0) { procAncient(state); giftMate(state, e.cardId); } // CINDY × DEATH fires (R-FX-ANCIENT-PROC-01)
}

/** The combat halves (DEATH: the running Avenge, carried in; WAR: the left-most gild). */
function cindyCombatMods(state: RunState): Partial<QuestCombatMods> {
  const out: Partial<QuestCombatMods> = {};
  const a = live(state);
  if (!a?.picked) return out;
  const d = effectOf(state, 'avengeTeammateGetsCard');
  if (d) out.ancientMateGiftAvenge = { every: d.every, tick: a.cindyDeaths ?? 0, gift: { kind: 'gift', cardId: d.cardId }, label: ANCIENTS.death.name, ...(d.carry ? { carry: true as const } : {}) };
  if (effectOf(state, 'socGildLeftmost')) out.ancientSocGildLeftmost = { label: ANCIENTS.war.name };
  return out;
}

/** Settle. DEATH: the fight's friendly deaths join the running count (its gifts already went, live). WAR: an Engraved
 *  body the gild reached stays Gilded (its doubled stats came home through the Engraved rule; this keeps the flag). */
function cindyAfterCombat(state: RunState, a: AncientsState, result: CombatResult): void {
  // DEATH, the carry-over kind (R-ANCIENT-CARRYOVER-01): the fight's friendly deaths join the running count (Braum's settle).
  const d = effectOf(state, 'avengeTeammateGetsCard');
  if (d?.carry) a.cindyDeaths = ((a.cindyDeaths ?? 0) + Math.max(0, result.playerDeaths ?? 0)) % Math.max(1, d.every);
  if (effectOf(state, 'socGildLeftmost')) {
    for (const uid of result.playerAncientGildKept ?? []) {
      const c = state.board.find((x) => x.uid === uid);
      if (c && markGilded(c)) a.gilds = (a.gilds ?? 0) + 1; // behind the one Gild guard (`noGild`)
    }
  }
}

/** FORTUNE: Gold was spent. Every 40 (one running count) refreshes Golden Gratitude. */
function cindyOnGoldSpent(state: RunState, a: AncientsState, amount: number): void {
  const e = effectOf(state, 'goldSpentRefreshesPower');
  if (!e) return;
  const every = Math.max(1, e.every);
  let n = (a.cindyGold ?? 0) + amount;
  while (n >= every) { n -= every; procAncient(state); refreshGratitude(state, a); } // CINDY × FORTUNE fires per 40 (R-FX-ANCIENT-PROC-01)
  a.cindyGold = n;
}

/** Give Golden Gratitude its once-per-game use back. Waiting on the teammate's buy: banked until the copy lands.
 *  Still UNUSED (R-ANCSYS-05): banked too, so the refresh is never lost; it pays once the next use is spent (the copy
 *  lands, `ancientOnGratitudePaid`). */
function refreshGratitude(state: RunState, a: AncientsState): void {
  if (state.cindyGratitude === 'armed') { a.cindyRefreshBanked = (a.cindyRefreshBanked ?? 0) + 1; return; }
  const slot = activePowers(state).findIndex((p) => p.kind === 'gratitude');
  const spent = slot === 1 ? state.heroPowerSpent2 : state.heroPowerSpent;
  if (slot < 0) return;
  if (!spent && state.cindyGratitude !== 'paid') { a.cindyRefreshBanked = (a.cindyRefreshBanked ?? 0) + 1; return; }
  if (slot === 1) state.heroPowerSpent2 = false; else state.heroPowerSpent = false;
  state.cindyGratitude = undefined;
  state.cindyGratitudeCard = undefined;
  a.rechargeFxSeq = (a.rechargeFxSeq ?? 0) + 1; // the hero-power pulse (presentation only)
}

/** CINDY'S RUN: the Gratitude copy landed. FORTUNE: a refresh banked while it waited pays now. */
export function ancientOnGratitudePaid(state: RunState): void {
  const a = live(state);
  if (!a || !effectOf(state, 'goldSpentRefreshesPower') || (a.cindyRefreshBanked ?? 0) <= 0) return;
  const left = a.cindyRefreshBanked! - 1;
  a.cindyRefreshBanked = left > 0 ? left : undefined;
  refreshGratitude(state, a);
}

/** TIME: the Start of the turn after the pick, once, on its own beat (R-SOT-BEAT-01): a Goldcrafter for Cindy (hand
 *  room permitting) and one for her teammate. */
function cindyStartOfTurn(state: RunState): void {
  const a = live(state);
  const e = a ? effectOf(state, 'nextTurnTeamCard') : undefined;
  if (!a || !e || a.cindyTimeDone || a.cindyTimeWave === undefined || state.wave < a.cindyTimeWave) return;
  a.cindyTimeDone = true;
  a.cindyTimeWave = undefined;
  const def = CARD_INDEX[e.cardId];
  if (!def) return;
  recordSotBeat(state, { kind: 'hero', id: state.heroId, label: ANCIENTS.time.name }, () => {
    if (state.hand.length < handCap(state)) conjureToHand(state, [def], 1);
    giftMate(state, def.id);
  });
}

/** Cindy's live power-text values. `{cdNow}` = friendly deaths toward the next Goldcrafter (live through a fight);
 *  `{cfGold}` = Gold spent toward the next refresh, `{cfBanked}` = a banked refresh (waiting on the copy, or on the next use); `{cwLeft}` = who the
 *  gild will reach now; `{ctTime}` = Time's sentence (still to come, or done); `{cbLinked}` = the Linked pair now. */
function cindyPowerText(state: RunState, text: string, combat: AncientPowerLive): string {
  const a = live(state);
  if (!a || !text.includes('{c')) return text;
  const d = effectOf(state, 'avengeTeammateGetsCard');
  const cdNow = d ? ((a.cindyDeaths ?? 0) + Math.max(0, combat.friendlyDeaths ?? 0)) % Math.max(1, d.every) : 0;
  const cdLeft = d ? Math.max(1, d.every) - cdNow : 0;
  const head = state.board[0];
  const cwLeft = head ? ` (now **${CARD_INDEX[head.cardId]?.name ?? head.cardId}**)` : '';
  const t = effectOf(state, 'nextTurnTeamCard');
  const tName = t ? CARD_INDEX[t.cardId]?.name ?? t.cardId : '';
  const ctTime = a.cindyTimeDone
    ? `You and your teammate each got a **${tName}**.`
    : `You and your teammate get a **${tName}** next turn.`;
  const linked = [...state.board, ...state.hand].find((c) => c.duosLink);
  const cbLinked = linked ? ` Linked now: **${CARD_INDEX[linked.cardId]?.name ?? linked.cardId}**.` : '';
  const banked = a.cindyRefreshBanked ?? 0;
  return text.replace('{cdNow}', String(cdNow)).replace('{cdLeft}', String(cdLeft)).replace('{cfGold}', String(a.cindyGold ?? 0))
    .replace('{cfBanked}', banked <= 0 ? '' : state.cindyGratitude === 'armed' ? ' A refresh is waiting for your copy.'
      : banked > 1 ? ` **${banked}** refreshes are banked for after your next use.` : ' A refresh is banked for after your next use.')
    .replace('{cwLeft}', cwLeft).replace('{ctTime}', ctTime).replace('{cbLinked}', cbLinked);
}

// ══ ROSSLER (owner pairings 2026-12-03, R-ANCROSSLER-01..06) ══════════════════════════════════════════════════════
// The Light = a turn-4 Choose One of two of three faces (`rossler.ts`). Where each fires:
//  · `foeDeathGivesAttack`        COMBAT: `QuestCombatMods.ancientRosslerFoeDeath` in `deathWatchers` (an ENEMY death, a
//                                 Rise death included); 3 times per combat (owner 2026-12-06; was twice), each give pulses `ANCIENT_CAP_SPENT_FLAG`. (Death)
//  · `firstBuyTierSpell`          SHOP: `ancientOnBuy` (`rosslerOnBuy`): the first minion bought each turn (Gorr's shared
//                                 "first this turn" count) also gives a random Shop spell of its tier. (Fortune)
//  · `socLeftmostImmune`          COMBAT: `QuestCombatMods.ancientRosslerImmune`, Start of Combat: Bounty Bot's
//                                 `attackImmuneLeft` charges on the left-most body. No Shop meaning (Prowess skips it). (War)
//  · `eotCopyTopHealthShop`       SHOP: `applyEndOfTurnBody` (recruit.ts), one beat per End-of-Turn repeat. (Genesis)
//  · `eotRepeatsExtra`            `endOfTurnRepeats` (recruit.ts): added to Chronos, the one End-of-Turn boundary. (Time)
//  · `socDestroyLowestGiveStats`  COMBAT: `QuestCombatMods.ancientRosslerBonds`, Start of Combat; SHOP: Combat Prowess'
//                                 End-of-Turn replay (`rosslerShopBonds`), permanent. (Bonds)

/** ROSSLER × TIME: the extra End-of-Turn repeats this pairing adds (0 unless picked). Read by `endOfTurnRepeats`. */
export function ancientRosslerEotExtra(state: RunState): number {
  const e = live(state) ? effectOf(state, 'eotRepeatsExtra') : undefined;
  return e ? Math.max(0, e.extra) : 0;
}

/** ROSSLER × GENESIS: is the End-of-Turn copy live? */
export function ancientRosslerGenesisLive(state: RunState): boolean {
  return !!live(state) && !!effectOf(state, 'eotCopyTopHealthShop');
}

/** The Shop minion with the most Health (as the offer would buy in; ties: the left-most). Never a spell, a Ruby or the
 *  Starform token. */
export function rosslerTopHealthOffer(state: RunState): ShopCard | undefined {
  let best: ShopCard | undefined;
  let bestH = -Infinity;
  for (const o of state.shop) {
    const d = CARD_INDEX[o.held?.cardId ?? o.cardId];
    if (!d || d.spell || d.ruby || o.starform) continue;
    const h = offerBuyStats(state, o).health;
    if (h > bestH) { best = o; bestH = h; }
  }
  return best;
}

/** ROSSLER × GENESIS, one fire: an EXACT copy of the highest-Health Shop minion to hand ("This keeps any stats/effects
 *  etc."): the body a buy would produce (its Shop buffs under their own names, keywords, Gilded), with the stats the Shop
 *  card shows. A held (swapped-away) offer copies its preserved body. Hand full or no minion in the Shop: nothing. */
export function ancientRunRosslerGenesis(state: RunState): void {
  if (state.hand.length >= handCap(state)) return;
  const offer = rosslerTopHealthOffer(state);
  if (!offer) return;
  let copy: BoardCard;
  if (offer.held) copy = restoreHeldOffer(state, offer);
  else {
    const def = CARD_INDEX[offer.cardId];
    if (!def) return;
    const cb = cardBuff(state, def.id);
    copy = {
      uid: `b${state.uidSeq++}`, cardId: def.id, tribe: def.tribe,
      attack: def.attack + cb.attack, health: def.health + cb.health,
      keywords: [...def.keywords, ...(offer.keywords ?? []).filter((k) => !def.keywords.includes(k))],
      golden: false,
    };
    foldOfferBuffs(copy, offer);
    if (offer.golden) gildMinion(copy, state);
    // Whatever else the Shop card shows (the run-wide buy channels) lands as one line, so the copy is the card you saw.
    const want = offerBuyStats(state, offer);
    if (want.attack !== copy.attack || want.health !== copy.health) addBuff(copy, 'Shop Stats', want.attack - copy.attack, want.health - copy.health);
  }
  procAncient(state); // ROSSLER × GENESIS fires (R-FX-ANCIENT-PROC-01)
  state.hand.push(copy);
  takeFromPool(state, copy.cardId);
}

/** ROSSLER × FORTUNE: the first `count` minions bought each turn (2, owner 2026-12-06) each also give a random Shop spell of
 *  THEIR tier (the run's Shop spells; a tier with none falls back to the nearest lower tier that has some). The Starform
 *  has no tier of its own to give, so it pays nothing (it still counts as one of the turn's buys). Hand full: none. */
function rosslerOnBuy(state: RunState, cardId: string, starform: boolean): void {
  const e = effectOf(state, 'firstBuyTierSpell');
  if (!e) return;
  const def = CARD_INDEX[cardId];
  if (!def || def.spell || def.ruby || starform || rosslerFortuneLeft(state, e.count) <= 0) return;
  if (state.hand.length >= handCap(state)) return;
  const spells = runSpells(state);
  let pool: CardDef[] = [];
  for (let t = def.tier; t >= 1 && pool.length === 0; t--) pool = spells.filter((c) => c.tier === t);
  if (pool.length === 0) return;
  procAncient(state); // ROSSLER × FORTUNE fires (R-FX-ANCIENT-PROC-01)
  conjureToHand(state, pool, 1);
}

/** ROSSLER × FORTUNE: paying buys left this turn (read BEFORE the buy being made is counted). */
function rosslerFortuneLeft(state: RunState, count: number): number {
  return Math.max(0, count - sincePairing(state, 'minionBuys', gorrMinionBuysThisTurn(state)));
}

/** ROSSLER × BONDS under Combat Prowess: the lowest-Health board minion (ties: left-most) is destroyed (a real Shop death)
 *  and 2 random other board minions each gain the Attack and Health it had, permanently. A lone minion: nothing. */
export function rosslerShopBonds(state: RunState): void {
  const e = effectOf(state, 'socDestroyLowestGiveStats');
  if (!e || state.board.length < 2) return;
  const victim = state.board.reduce((lo, m) => (m.health < lo.health ? m : lo));
  const a = Math.max(0, victim.attack), h = Math.max(0, victim.health);
  const others = state.board.filter((m) => m !== victim);
  const rng = makeRng(state.rngCursor);
  const heirs: BoardCard[] = [];
  while (heirs.length < Math.max(0, e.recipients) && others.length > 0) heirs.push(others.splice(rng.int(others.length), 1)[0]!);
  state.rngCursor = rng.state();
  procAncient(state);
  destroyMinionInShop(makeContext(state), victim);
  if (a > 0 || h > 0) captureBuffFx(state, undefined, 'spell', () => { for (const m of heirs) if (state.board.includes(m)) addBuff(m, ANCIENTS.bonds.name, a, h); });
}

/** Rossler's combat halves (Death / War / Bonds), read per side so a served seat brings its own. */
function rosslerCombatMods(state: RunState): Partial<QuestCombatMods> {
  const out: Partial<QuestCombatMods> = {};
  if (!live(state)?.picked) return out;
  const fd = effectOf(state, 'foeDeathGivesAttack');
  if (fd) out.ancientRosslerFoeDeath = { perCombat: fd.perCombat, label: ANCIENTS.death.name };
  const im = effectOf(state, 'socLeftmostImmune');
  if (im) out.ancientRosslerImmune = { charges: im.charges, label: ANCIENTS.war.name };
  const bo = effectOf(state, 'socDestroyLowestGiveStats');
  if (bo) out.ancientRosslerBonds = { recipients: bo.recipients, label: ANCIENTS.bonds.name };
  return out;
}

/** Rossler's live power-text values. `{rsFoeLeft}` = Death's gifts left this combat (live through a fight, off
 *  `ANCIENT_CAP_SPENT_FLAG`); `{rsFirstNow}` = Fortune's "this turn" state; `{rsGenesisNow}` = the minion Genesis would
 *  copy right now; `{rsEotX}` = how many times End of Turn fires this turn (Chronos and the rest, Time included). */
/** Fortune's "this turn" state, live: how many of the turn's paying buys are left. */
function rosslerFortuneNow(state: RunState): string {
  const e = effectOf(state, 'firstBuyTierSpell');
  const left = e ? rosslerFortuneLeft(state, e.count) : 0;
  return left > 0 ? ` (**${left}** left this turn)` : ' Used this turn.';
}

function rosslerAncientPowerText(state: RunState, text: string, combat: AncientPowerLive): string {
  if (!text.includes('{rs')) return text;
  const fd = effectOf(state, 'foeDeathGivesAttack');
  const top = rosslerTopHealthOffer(state);
  const topName = top ? CARD_INDEX[top.held?.cardId ?? top.cardId]?.name : undefined;
  return text.replace('{rsFoeLeft}', String(Math.max(0, (fd?.perCombat ?? 0) - Math.max(0, combat.capSpent ?? 0))))
    .replace('{rsFirstNow}', rosslerFortuneNow(state))
    .replace('{rsGenesisNow}', topName ? ` Now: **${topName}**.` : ' No minion in the Shop.')
    .replace('{rsEotX}', String(eotRepeatsOf(state)));
}

// ── Cindara (Hoard) ─────────────────────────────────────────────────────────────────────────────────────────────
/** Cindara's combat half: every pairing is one field of `QuestCombatMods.ancientHoard`, read by the Hoard body. */
function cindaraCombatMods(state: RunState): Partial<QuestCombatMods> {
  if (!live(state)?.picked) return {};
  const step = effectOf(state, 'hoardStep');
  if (step) return { ancientHoard: { step: step.amount, label: ANCIENTS.bonds.name } };
  if (effectOf(state, 'hoardBuffsDragons')) return { ancientHoard: { allDragons: true, label: ANCIENTS.war.name } };
  if (effectOf(state, 'hoardFirstGetsWhelp')) return { ancientHoard: { genesis: true, label: ANCIENTS.genesis.name } };
  if (effectOf(state, 'socTriggerHoard')) return { ancientHoard: { soc: true, label: ANCIENTS.time.name } };
  if (effectOf(state, 'hoardWhelpRises')) return { ancientHoard: { rise: true, label: ANCIENTS.death.name } };
  const gold = effectOf(state, 'whelpSummonGold');
  if (gold) return { ancientHoard: { whelpGold: gold.gold, label: ANCIENTS.fortune.name } };
  return {};
}

/** CINDARA × FORTUNE, Shop: a Cindara Whelp played from hand is a Whelp summoned, so it banks Gold next turn too. */
function cindaraOnPlay(state: RunState, played: BoardCard): void {
  const e = effectOf(state, 'whelpSummonGold');
  if (!e || played.cardId !== 'cindarawhelp') return;
  procAncient(state);
  state.bonusEmbersNextTurn = (state.bonusEmbersNextTurn ?? 0) + e.gold;
}

/** `{cdWhelp}` = the size Cindara's next Whelp arrives at (the token base plus the banked Hoard level). */
function cindaraPowerText(state: RunState, text: string): string {
  if (!text.includes('{cdWhelp}')) return text;
  const w = hoardWhelpStatsOf(state);
  return text.split('{cdWhelp}').join(`${w.attack}/${w.health}`);
}
