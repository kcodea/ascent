/**
 * APPROVED RULES — domain `economy`.
 *
 * One file per `RuleDomain` so concurrent PRs stop colliding on one tail: a new rule is APPENDED to the end
 * of THIS array (`R-<TOPIC>-<NN>`, ids stable and never recycled, the owner's words as evidence, the
 * regression test as `enforcement.refs` — recipe in CLAUDE.md, "Bug fixes become rules"). The index
 * (`./index.ts`) concatenates every domain file in a fixed order into `APPROVED_RULES`; `approved.test.ts`
 * fails a rule filed under the wrong domain. Never hand-edit the array's shape; never move a rule between
 * files without an owner ruling that its domain changed.
 */
import type { GameRule } from '../../schema';

export const ECONOMY_RULES: GameRule[] = [
  {
    id: 'R-SHOP-01',
    title: 'The Shop never overflows its capacity',
    statement:
      'The Shop row is sized by its tier and nothing grows it past that: an effect that adds an offer ('
      + 'Open Enrollment, Pete\'s dominant-type offer, any future "add a minion to the Shop") fills a FREE slot '
      + 'when the row is short and otherwise REPLACES an existing offer, returning the displaced card to the pool. '
      + 'A seventh card at Tier 6 is a defect. The Shard Weaver\'s Shards share the row: a Shard sits beside your Tier\'s minions '
      + 'while the row has six cards or fewer, and past that it takes a minion\'s place. Freezing the Shop, a Shop Upgrade, '
      + 'a Scroll Drake spell or a Starform never makes it seven.',
    domain: 'economy',
    status: 'approved',
    evidence: [{
      kind: 'owner-chat', ref: 'Bug Board 5c5b50a0 (round 1, 2026-08-31, #1325)',
      quote: 'the shop should never overflow beyond its capacity, it should only ever replace available slots with affected minions or spells etc.',
    }, {
      kind: 'owner-chat', ref: 'Kevin, project thread 2027-01-02, passing on a player\'s picture of a Tier 6 Shop with seven cards and a spell',
      quote: 'this seems like a bug return to shop and now theres 8 slots',
    }, {
      kind: 'code', ref: 'packages/sim/src/shop.ts topUpTavern; packages/sim/src/nexusOffer.ts placeShard (FULL_ROW)',
    }],
    contentIds: ['rune_open_enrollment', 'nexuscore'],
    example: 'The Shard Weaver freezes a Tier 6 Shop of five minions and a Shard: next turn it is the same six cards, not six minions and a Shard.',
    currentBehaviour:
      'Conforms — #1325: `appendDominantTypeOffer` fills a free slot or replaces the right-most minion offer (Pete\'s '
      + '2026-08-14 shape); the shopCapacity lane sweeps every Shop-growing effect against `tierSlots(tier)`. Shards conform from 2027-01-02: until then a frozen Shop was filled up as if its '
      + 'Shards took no place. Rune of Shop Madness keeps its six minions, so there a Shard is still a seventh card.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/docbot/shopCapacity.test.ts', 'packages/sim/src/shardShopRow.test.ts'], lastVerifiedAt: '2027-01-02' },
  },
  {
    id: 'R-ARMOR-01',
    title: 'Armor gained in the shop lasts until damage removes it',
    statement:
      'Armor is a persistent pool that only damage reduces. Anything that raises it during the shop — Mend\'s "set '
      + 'Armor to 5" (a floor, never a shave) or any other grant — stays until combat damage spends it. There is no '
      + 'per-turn expiry, and in lobby-family runs the player\'s SEAT must fight with the run\'s current pools, not '
      + 'a stale copy taken at creation.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-10 (bug report)', quote: 'mend\'s armor falls off after a turn - please fix this as the setting 5 armor effect should last until the armor is damaged/removed from damage.' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts settleCombat (seat 0 re-seeded from the run before the hit) + settleLobbyRound (seat → run write-back); packages/sim/src/recruit.ts setArmor' },
    ],
    contentIds: ['mend'],
    currentBehaviour:
      'Conforms — 2026-09-10 (PR #1400). The seat was seeded from the run once at creation and only ever lost; '
      + '`settleLobbyRound` then wrote the stale seat value back over the run, so Mend\'s Armor vanished one round later. '
      + 'The seat is now re-seeded from the run at combat settle, before either side is charged.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/lobby/runLobby.test.ts', 'packages/sim/src/run.test.ts'], lastVerifiedAt: '2026-09-10' },
  },
  {
    id: 'R-SHOP-03',
    title: 'A card granted by a sale can complete a Gild',
    statement:
      'Selling is an action that can GIVE you a card: the copy of the first Dragon sold, a rune\'s payout, a '
      + 'Shout replayed as the body leaves. A card granted that way is an ordinary card in your hand. If it is '
      + 'your third copy it combines into the Gilded version immediately, and that Gilded card pays its Triple '
      + 'Reward when played, exactly as a bought or conjured third copy would. No route that adds a card to hand '
      + 'is exempt from the combine check.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-22 (Voicekeeper report)', quote: 'also voicekeeper selling needs a triple check' },
      { kind: 'fix-pr', ref: 'Live spell text + Voicekeeper fix — packages/sim/src/reducer.ts, the sell case now runs checkTriples when the sale grew the hand' },
    ],
    currentBehaviour:
      'Conforms — 2026-09-22. The reducer uses an explicit-call convention: each case that can grow the hand calls '
      + 'checkTriples itself, and the sell case was the one that never did. It returns early, and the shared '
      + 'post-action hand-growth check in reduce() cannot help because its baseline is captured after reduceCore '
      + 'has already landed the grant. Three plain copies simply sat in hand. The fix is gated on the hand '
      + 'actually growing, so a sale that grants nothing leaves loose copies alone. The gate decides whether the '
      + 'check RUNS, not what it may combine: checkTriples is board-wide, exactly as it is on every other '
      + 'hand-growth path, so a sale that does grant something also combines any other id already sitting at the '
      + 'threshold. Every other sale route (Dissipate, Parting Gifts, Altar) already ran the check '
      + 'through the spell-play or rune-buy path, and checkTriples is idempotent, so nothing combines twice.',
    cardText: 'Voicekeeper: "Get a **plain copy** of the first Dragon you sell each turn."',
    example:
      'Two plain Scalefeathers in hand, a Voicekeeper and a third Scalefeather on board. Sell the Scalefeather: '
      + 'the granted copy is a plain third copy, so you end with one Gilded Scalefeather, and playing it opens the '
      + 'Triple Reward Discover. "Plain" is load-bearing: the granted copy carries no buffs and is never itself '
      + 'Gilded, and it still counts toward the combine.',
    contentIds: ['d2_voicekeeper', 'd2_chronicler'],
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/set2Dragons.test.ts'],
      lastVerifiedAt: '2026-09-22',
    },
  },
  {
    id: 'R-EQUIP-01',
    title: 'Thymepiece: Amplified doubles the window; the readout sits above the slot',
    statement:
      'An Amplified Thymepiece activation opens one window of twice the printed seconds (8 to 16, gilded 16 to 32); an '
      + 'extra trigger from any other source does not lengthen it, and the sell bonus amount is never multiplied. '
      + 'While the Equipment will fire twice, the rule the slot prints shows the doubled window. The countdown '
      + 'readout sits above the slot, out of layout flow, and moves nothing.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-22 (Thymepiece)', quote: 'an amplified timepiece should double the duration' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-22 (Thymepiece)', quote: "make timepiece's buff show above the equipment instead of below, and dont let it nudge anything on the screen at all" },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-21 (Thymepiece sell bonus)', quote: 'Amplified doubles the duration (confirmed)' },
      { kind: 'fix-pr', ref: 'Thymepiece Amplified + readout — packages/sim/src/recruit.ts equipmentSellBonusWindow (Amplified doubles the window), fireEquipmentTriggers (the amplified flag in the payload), packages/sim/src/equipment.ts equipmentText (amplified), packages/ui/src/styles.css .sellwin' },
    ],
    currentBehaviour:
      'Conforms — 2026-09-22. Before this the factory replaced a window with the fresher, larger one, so the second '
      + 'trigger of an Amplified activation re-opened the same 8-second window and Amplified did nothing for the '
      + 'Thymepiece; and the readout was a flow child under the name pill, so its appearance grew the '
      + 'translate-centred slot and shifted the button and the name by half its height. Re-verified 2026-10-21 '
      + 'after the rework to a sell bonus (R-EQUIP-THYME-SELL-01): the doubling and the readout carried over unchanged.',
    cardText: 'Thymepiece: "Cards sell for **+1** Gold for the next **8 seconds**." (Amplified: "**16 seconds**"; gilded "**16 seconds**", Amplified "**32 seconds**").',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/thymepiece.test.ts'],
      lastVerifiedAt: '2026-10-21',
    },
  },
  {
    id: 'R-EQUIP-THYME-SELL-01',
    title: 'Thymepiece: cards sell for +1 Gold for the next 8 seconds (16 gilded); it no longer discounts anything',
    statement:
      'Using the Thymepiece opens a window on the turn clock: every card sold while it is open (a board minion, a '
      + 'minion in hand, and every effect that sells one) pays +1 Gold on top of every other sell value. The window '
      + 'lasts 8 seconds, 16 when gilded, doubled when Amplified. The bonus is read at the moment of the sale and '
      + 'stacks with every other sell bonus. The window pauses with the clock and ends on its expiry, at combat entry '
      + 'or at the turn flip. This SUPERSEDES the 2026-09-12 design ("All cards cost 1 less Gold for the next 8 '
      + 'seconds"): no price is discounted any more, and an old save holding an open discount window loads with it '
      + 'dropped.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-21 (Thymepiece rework)', quote: "change thyme's equipment to be: cards sell for +1 gold for the next 10 seconds" },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-21 (Thymepiece rework, correction)', quote: 'the window is 8 SECONDS (not 10), and 16 seconds when GILDED' },
      { kind: 'fix-pr', ref: 'feat/thymepiece-sell-bonus — packages/sim/src/recruit.ts sellValueOf (the +1 at the one sell-price boundary) and equipmentSellBonusWindow; packages/sim/src/state.ts deserialize drops cardDiscountWindow; packages/sim/src/reducer.ts offerBuyPrice loses the window discount' },
    ],
    currentBehaviour:
      'Conforms — 2026-10-21. The bonus lives in sellValueOf, the helper every sale path calls (the sell action, '
      + 'Dissipate, Parting Gifts, Fodder Treatment, Feed the Alpha, Altar) and the sell float reads, so '
      + 'the Gold shown is the Gold paid. It adds on top of an overridden sell value too (a Bargain Bin minion sells '
      + 'for 1 while the window is open).',
    cardText: 'Thymepiece: "Cards sell for **+1** Gold for the next **8 seconds**." Gilded: "…for the next **16 seconds**."',
    example:
      'You use the Thymepiece with 40 seconds on the clock, then sell a Keg Runner at 33 seconds: 1 base + 2 from '
      + 'its Sell + 1 from the Thymepiece = 4 Gold. At 32 seconds the window closes, and a sale after that pays the '
      + 'normal amount.',
    contentIds: ['dw3_thymes'],
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/thymepiece.test.ts'],
      lastVerifiedAt: '2026-10-21',
    },
  },
  {
    id: 'R-EQUIP-02',
    title: 'Gold paid to use an Equipment counts as Gold spent',
    statement:
      'Gold the player pays to activate an Equipment is Gold spent, exactly like Gold paid to buy, refresh or tier '
      + 'up: it advances the run and per-turn Gold-spent tallies and every Spend consumer (a card\'s "when you '
      + 'spend N Gold" meter, Gold-spent runes, "Spend N Gold" quests, "Gold spent this turn" scalers). A use that '
      + 'costs 0 spends nothing.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-09-29 (Equipment Gold)', quote: 'this should count as gold spent' },
      { kind: 'code', ref: "packages/sim/src/reducer.ts — the 'activateEquipment' case now pays through `spendGold` (the single Gold-spend chokepoint) instead of a bare `s.embers -= cost`" },
    ],
    contentIds: ['e3_frank', 'dw_coinfire'],
    currentBehaviour:
      'Conforms — 2026-09-29. Before this the activation deducted Gold directly (`s.embers -= cost`), so no Gold-spent '
      + 'tally, meter, rune or quest ever saw an Equipment payment. Equipment can only be paid for in the recruit '
      + 'phase; the other Equipment fires (Dismantling, Counterrotation, Overcharge) are free.',
    enforcement: {
      kind: 'scenario',
      refs: ['packages/sim/src/equipmentGoldSpent.test.ts'],
      lastVerifiedAt: '2026-09-29',
    },
  },
  {
    id: 'R-SHOP-EOT-REFRESH-01',
    title: 'An End-of-Turn refresh replaces the Shop in one step on its own beat, then freezes it if it does that too',
    statement:
      'When an End-of-Turn trigger refreshes the Shop (Gorr with the Ancient of Time), the new row takes the place of the old '
      + 'one in a single step on that beat, spell slot included: the Shop never shows old and new offers together. The new '
      + 'offers deal in as the Refresh button deals them. If the Shop is frozen, the ice grows over the new row once it has '
      + 'landed, with a pale blue light along the edge of the Shop, and the beat holds until both have been seen. The commit '
      + 'changes nothing on screen. A sped-up replay swaps the row with no deal.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-24 (screenshot of Four Peat with the Ancient of Time)', quote: 'the way this ancient triggers is janky, it like overflows the shop then corrects. please fix it and add a nice clean animation for it too' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts withRecruitTrigger (refreshed / frozen diff); packages/sim/src/shop.ts shopRollsMade; packages/ui/src/choreographer/projection.ts shopRefresh; packages/ui/src/choreographer/shopRefillRow.ts SHOP_REFRESH; packages/ui/src/Recruit.tsx (eotShopRow / eotShopFrozen)' },
    ],
    currentBehaviour: 'Conforms, FIXED 2026-12-24. Before: each new offer was announced as a Shop Madness refill and drawn beside the old one, so the row held twice its cards until the commit, and the spell and the freeze only changed at the commit.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/choreographer/shopEotRefresh.test.ts'], lastVerifiedAt: '2026-12-24' },
  },
  {
    id: 'R-EOT-ECON-01',
    title: 'An End-of-Turn trigger that moves a Shop number gets its own beat, the self buff burst on that control, and the number moves on the beat',
    statement:
      'Every End-of-Turn trigger that changes a Shop resource (the upgrade price, free Refreshes, Gold banked for next '
      + 'turn, max Gold) carries a resourceChanged consequence on its OWN beat, whatever the source: a minion, a rune '
      + 'recurrence, an Ancient pairing. The consequence carries the number the HUD prints (the upgrade PRICE, '
      + 'surcharges and cuts folded in, never the raw running cost). On that beat the authored self-buff-burst def plays '
      + 'on the control that owns the number (the Tier button for the upgrade price, the Refresh button for free '
      + 'Refreshes, the Gold pill for Gold), and the printed number changes at that moment, not at the commit. '
      + 'Replays play the same beats from the recorded batch.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      {
        kind: 'owner-chat',
        ref: 'Owner ask 2026-10-02, relayed verbatim by the coordinator',
        quote: 'make sure when we have end of turn things that they have beats and modify what they need to. for example rune of shopkeep and frugal with the ancient of time modifier - nothing plays or shows that that is happening at all. please make sure these triggers have a beat. use the self buff burst fx on the shop tier button when this effect triggers',
      },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts (withRecruitTrigger econ diff: econSnapshot / emitEconDiff; Rune of Shopkeep emits the printed price); packages/ui/src/choreographer/resourceFx.ts (resource -> HUD control + self-buff-burst); packages/ui/src/Recruit.tsx (resourceChanged presenter, eotResources on the Tier / Refresh / Gold props)' },
    ],
    contentIds: ['rune_shopkeep', 'rune_coffers', 'scrapvendor', 'c3_nym'],
    currentBehaviour:
      'Conforms as of 2026-10-02. Before it Shopkeep compiled a beat whose resourceChanged presenter was a no-op '
      + 'and the Tier button read the committed run, so the price only changed after the Shop had left the screen; '
      + 'Tradesman x Time, Robin x Time and Xerox x Fortune compiled EMPTY beats (the End-of-Turn scope diff never '
      + 'looked at the economy); Scrap Vendor and Starbroker Nym banked next-turn Gold with no consequence.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/choreographer/eotEconomyBeats.test.ts'], lastVerifiedAt: '2026-10-02' },
  },
  {
    id: 'R-EOT-AMPLIFY-01',
    title: 'Amplification gets its own End-of-Turn beat on the Equipment slot, and the slot turns Amplified on that beat',
    statement:
      'When Amplification Amplifies Equipment at End of Turn, it plays its OWN beat: the authored self-buff-burst '
      + 'def plays on the Equipment slot, and the slot\'s charge turns to its Amplified (blue) state at that moment, not '
      + 'before and not only at the commit. One counterChanged consequence (equipmentAmplified:<id>) rides the beat per '
      + 'Equipment Amplified. When nothing is Amplified (every Equipment was used, or already at the maximum) no beat '
      + 'plays. Replays play the same beat from the recorded batch.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner decision 2026-10-03 (the follow-up the R-EOT-ECON-01 audit listed)', quote: 'Where should Rune of Amplification\'s End of Turn effect play? i think it should get an end of turn beat' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts (the rune_amplification End-of-Turn scope, discardIfEmpty, EQUIPMENT_AMPLIFIED_COUNTER); packages/core/src/presentation/policies.ts rune:rune_amplification:endOfTurn; packages/ui/src/choreographer/equipmentFx.ts; packages/ui/src/Recruit.tsx (counterChanged presenter, setEotAmplified); packages/ui/src/StatusBar.tsx (equipAmplified folds the delivered ids while the End-of-Turn lock holds)' },
    ],
    contentIds: ['rune_amplification'],
    currentBehaviour:
      'Conforms as of 2026-10-03. Before it the rune Amplified unused Equipment at End of Turn with no beat and no '
      + 'consequence, so the slot only turned blue after the commit with nothing played.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/choreographer/eotAmplificationBeat.test.ts'], lastVerifiedAt: '2026-10-03' },
  },
  {
    id: 'R-ALE-TIER-01',
    title: 'Doubletap Brewer: an End of Turn Ale, and another at Shop Tier 5 or higher, one count in both phases',
    statement:
      'Doubletap Brewer reads "End of Turn: Get a Dwarven Ale. Get another if you are Shop Tier 5+." The condition is '
      + 'the side\'s CURRENT Shop Tier when the effect fires: below Tier 5 it hands over one random Dwarven Ale, at Tier 5 '
      + 'or higher two. Gilded doubles the whole grant (2, or 4 at Tier 5+). The count is ONE shared function '
      + '(`aleGrantCount`: `count`, plus `bonusCount` at or above `bonusAtTier`) read by the shop (`state.tier`), by '
      + 'combat (`tierFor(side)`) and by the live card text, which adds a green "(N Ales now)" once the tier is met. A '
      + 'set without the Ales grants nothing, as before.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner balance batch 2026-10-10 (Doubletap Brewer; the owner chose the wording)', quote: 'End of Turn: Get a Dwarven Ale. Get another if you are Shop Tier 5+.' },
      { kind: 'code', ref: 'packages/core/src/types.ts aleGrantCount; packages/sim/src/recruit.ts grantRandomAle; packages/core/src/effects/factories.ts grantRandomAle; packages/ui/src/cardText.ts aleTierText; packages/content/src/cards/set2/dwarves.ts dw_brewer' },
    ],
    contentIds: ['dw_brewer'],
    cardText: '**End of Turn:** get a **Dwarven Ale**. Get another if you are **Shop Tier 5+**.',
    currentBehaviour: 'Conforms (2026-10-10). Was a T5 4/3 with "Shout: get a Dwarven Ale. Echo: get a Dwarven Ale."',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/balanceBatch1010.test.ts'], lastVerifiedAt: '2026-10-10' },
  },
  {
    id: 'R-SHOP-04',
    title: 'Every new Shop offer carries the Shop buffs, whatever served it',
    statement:
      'A minion that enters the Shop carries the same Shop buffs whichever path put it there: an ordinary or turn-start '
      + 'refresh, a frozen top-up, Sigil of Kinship, Elevation Ritual, Spell Cart, Grand Larceny, Muster, '
      + 'Membrance, the Bargain Bin, Open Enrollment, Pete, Restocking, Albus, or an "add a card to the Shop" '
      + 'effect such as the Golden Monkey from Indy. Per-offer stamps (the Veinstorm Rubies, the Attachment Issues price, the '
      + 'Enchanted roll) run through ONE function, `stampNewShopOffers`. A new offer that REPLACES the enchanted '
      + 'right-most or left-most offer takes the enchant of that slot (Market Tormentor, Picnic, Display Case). A spell '
      + 'that says "Refresh" (Sigil of Kinship, Spell Cart, Grand Larceny) is a refresh: it runs the same refresh tail '
      + '(slot enchants, Embers, Endless Inventory, refresh watchers) and keeps Layaway offers. Run-wide '
      + 'Shop buffs are read live by every offer, so they need no stamp.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-10-14 (bug report)', quote: 'sigil of kinship refreshes dont have minions with shop buffs - this must be fixed as well' },
      { kind: 'code', ref: 'packages/sim/src/shop.ts stampNewShopOffers (called by every Shop-populating path in shop.ts, recruit.ts and reducer.ts)' },
    ],
    contentIds: ['sigilkinship', 'elevationritual', 'spellcart', 'veinstorm', 'sp_picnic', 'rune_display_case'],
    currentBehaviour:
      'Conforms as of 2026-10-14. Before it the stamps lived inline in the ordinary roll, so a Sigil of Kinship row '
      + '(and Elevation, a frozen top-up, the Golden Monkey, Pete, Open Enrollment) served bare offers with no Veinstorm '
      + 'Rubies and no slot enchant.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/shopOfferStamp.test.ts'], lastVerifiedAt: '2026-10-14' },
  },
  {
    id: 'R-SCROLL-DRAKE-01',
    title: 'Scrollz: every Shop roll trades one minion for a spell (its price half is now R-SCROLL-DRAKE-02)',
    statement:
      'PRICE (history, 2026-10-30 to 2026-11-10): every Shop spell cost 1 less per Scrollz on your board (2 less Gilded). '
      + 'The owner narrowed that on 2026-11-10 to the first Shop spell bought each turn: see R-SCROLL-DRAKE-02, which is '
      + 'the price rule now. OFFERS (unchanged): while a Scrollz (Set 3, Tier 3 Dragon/Spirit) is on your board, every Shop roll (turn start, every refresh, a frozen top-up) serves ONE '
      + 'spell in the minion row in place of a minion, at every tier, so the total offer count never grows. Any '
      + 'number of copies (or a Gilded one) still adds only one extra spell. A kept or frozen spell in the row already '
      + 'counts, the Starform keeps its pinned slot, and a run without the Drake rolls exactly as before.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner design 2026-10-30 (via the lead session)', quote: "This will replace a minion at highest shop tiers so that the shop doesn't have more total offers" },
      { kind: 'owner-chat', ref: 'Owner follow-up 2026-10-30', quote: 'Actually make it a dragon spirit. Golden is 2 less' },
      { kind: 'code', ref: 'packages/sim/src/shop.ts extraRowSpells / rollShopRow / topUpTavern; packages/sim/src/recruit.ts spellCostReduction; packages/content/src/cards/set3/dragons.ts d3_scrolldrake' },
    ],
    contentIds: ['d3_scrolldrake'],
    cardText: 'The first **Shop spell** you buy each turn costs **1** less. Each Shop has an extra spell in place of a minion.',
    currentBehaviour: 'Conforms. The offers half is unchanged since 2026-10-30; the price half follows R-SCROLL-DRAKE-02 since 2026-11-10. Name and stats are placeholders.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/scrollDrake.test.ts'], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: 'R-SCROLL-DRAKE-02',
    title: 'Scrollz: only the first Shop spell you buy each turn is discounted',
    statement:
      'While a Scrollz is on your board, the FIRST Shop spell you buy each turn costs 1 less per copy (2 less Gilded). '
      + 'Copies stack on that one spell, with every other spell discount, floored at 0. "First" is counted for the TURN, '
      + 'not per Scrollz: the run counts the Shop spells bought this turn on both buy paths (the spell slot and a spell in '
      + 'the minion row), whatever is on the board, so a spell bought earlier that turn, before Scrollz was played, has '
      + 'already used it up, and so has a first spell that cost 0 for another reason. A Ruby is not a Shop spell and never '
      + 'counts. The count reads 0 on a new turn, so a frozen or kept spell offer is discounted again next turn. Every '
      + 'price surface reads the same function (`spellCostReduction`): each spell offer shows the discounted price until '
      + 'the first spell is bought, then all show the normal price. The card says "Ready this turn." or "Used this turn." on '
      + 'every Shop-phase surface; in combat it prints its plain text. Emissary with the Ancient of Fortune (R-ANCVALE-02) '
      + 'reads the SAME count, so one first buy is both free and the Scrollz buy. The extra spell in the Shop is unchanged '
      + '(R-SCROLL-DRAKE-01).',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Owner ask 2026-11-10 (via the lead session)', quote: 'change scrollz -> the first spell you buy each turn is 1 less instead of every spell' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts spellCostReduction / shopSpellsBoughtThisTurn / applySpellBought (RunState.shopSpellBuys); packages/ui/src/cardText.ts firstShopSpellDiscountText; packages/content/src/cards/set3/dragons.ts d3_scrolldrake' },
    ],
    contentIds: ['d3_scrolldrake'],
    cardText: 'The first **Shop spell** you buy each turn costs **1** less. Each Shop has an extra spell in place of a minion.',
    example: 'Scrollz on board, two 3 Gold spells in the Shop: the first buy costs 2 Gold and the next costs 3. Next turn the first buy costs 2 again.',
    currentBehaviour: 'Conforms (2026-11-10).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/scrollDrake.test.ts', 'packages/ui/src/scrollzText.test.ts'], lastVerifiedAt: '2026-11-10' },
  },
  {
    id: 'R-DERENOR-01',
    title: 'Derenor: every 4 minions bought get a random Beast',
    statement:
      'Derenor (Set 2 Beast, Tier 6, 9/9, in the Shop pool): while it is on the board, every 4 minions you buy get a random '
      + 'buyable Beast at or below your Shop Tier, to hand (Gilded: 2). Only minions count, never a Shop spell. The count is kept on the '
      + 'body, crosses turns, and repeats. Its own purchase never counts for it. Each copy keeps its own count. A full hand '
      + 'gets nothing.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-23', quote: 'Derenor - T6 Beast 9/9 - When you buy 4 minions, get a random Beast.' },
      { kind: 'code', ref: 'packages/content/src/cards/set2/beasts.ts b2_derenor; packages/sim/src/recruit.ts applyCardsBought (minionsOnly)' },
    ],
    contentIds: ['b2_derenor'],
    currentBehaviour: 'SUPERSEDED 2026-12-15 by R-BALANCE-1215-03: Derenor now counts minions PLAYED, not bought (every 5). PARTLY SUPERSEDED 2026-11-29 by R-CARDNOTES-1129-03: every 5 minions. Conforms as of 2026-11-23 (new card). The Shop Tier ceiling, the count crossing turns and the Gilded payout follow King Brill and the other buy meters; the owner text does not say.',
    example: 'Derenor on the board, buy three minions and a spell: nothing. Buy a fourth minion: a random Beast.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/derenor.test.ts'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-ENIGMA-TURN-01',
    title: 'Enigma buffs the Shop +4/+5 for the turn, not permanently',
    statement:
      'Enigma (Set 2 Demon, Tier 5): whenever you consume a minion (any friendly consume), minions in the Shop get +4/+5 for this turn (owner 2026-12-10; +6/+7 before) '
      + '(Gilded +12/+14), each Enigma paying once per consume, stacking within the turn. Refreshes keep it, a minion bought that turn '
      + 'keeps the stats, and the turn rollover clears it. Nothing reaches the permanent Shop buff. The Shop-wide effect still plays, '
      + 'named to Enigma.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-23', quote: "actually make enigma's buff +6/+7, but it buffs the shop that round not permanently." },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-23', quote: 'When you consume a minion, give minions in the shop +6/+7 for this turn.' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts onConsumeBuffShop / addTurnShopBuff / shopWideDelta' },
    ],
    contentIds: ['dm_jumbo'],
    currentBehaviour: 'Conforms as of 2026-11-23. Before: +3/+3 permanently (2026-11-22), +4/+5 permanently before that.',
    example: 'Enigma on the board, a Demon eats a Shop minion: every Shop minion this turn is +4/+5, after a Refresh too. Next turn: back to normal.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/set2NewMinionsAug18.test.ts'], lastVerifiedAt: '2026-11-23' },
  },
  {
    id: 'R-ALEUS-01',
    title: 'Aleus: every Ale you cast permanently gives minions in the Shop +4/+4',
    statement:
      'Aleus (Set 2, Dwarf and Demon, Tier 4, 1/7): each Dwarven Ale cast on your side, from your hand or by a card or rune, and each '
      + 'repetition of a cast that repeats, gives minions in the Shop +4/+4 (Gilded +8/+8; +2/+2 and +4/+4 before 2026-12-10, R-BALANCE-1210-01), permanently: the minions there now and every '
      + 'one after. An Ale cast in a fight pays it too, while Aleus lives. No other spell does. Two of them both pay.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-25 (Aleus)', quote: 'Aleus - 1/7 - When you cast an Ale, give minions in the shop +2/+2.' },
      { kind: 'code', ref: 'packages/content/src/cards/set2/dwarves.ts (dw_aleus); packages/sim/src/recruit.ts aleCastBuffShop; packages/core/src/effects/factories.ts aleCastBuffShop' },
    ],
    cardText: 'When you cast an **Ale**, give minions in the Shop **+2/+2**.',
    contentIds: ['dw_aleus'],
    currentBehaviour: 'Conforms, built 2026-11-25. Permanent by the standing reading of "give minions in the Shop" (Contract Butcher).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/aleus.test.ts'], lastVerifiedAt: '2026-11-25' },
  },
  {
    id: 'R-DRUNKDANIEL-01',
    title: 'Drunk Daniel is Tier 5',
    statement: 'Drunk Daniel (Set 2 Dwarf) is a Tier 5 6/6. Its End of Turn gives your Shop spells +1/+1 (Gilded +2/+2), as before.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-25', quote: 'move drunk daniel to T5' },
      { kind: 'code', ref: 'packages/content/src/cards/set2/dwarves.ts (dw_drunkdaniel)' },
    ],
    contentIds: ['dw_drunkdaniel'],
    currentBehaviour: 'Conforms, moved from Tier 6 on 2026-11-25; stats and text unchanged.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/koboldBalance1013.test.ts'], lastVerifiedAt: '2026-11-25' },
  },
  {
    id: 'R-BALANCE-1202-02',
    title: 'Conductor (2026-12-02): the Shout gives adjacent minions +2/+2 and improves all Conductors by +2/+2; Gilded doubles both',
    statement: 'Conductor\x27s Shout gives its adjacent minions +2/+2 plus the run-wide Conductor improvement, then improves all '
      + 'Conductors by +2/+2 this game. Gilded doubles BOTH: the grant (+4/+4 at zero) and the improve step (+4/+4). Rune of '
      + 'Mastery multiplies the step on top. The printed text shows the step the card really applies.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-02 (read as the adjacent grant; the improve step stays +3/+3)', quote: "reduce conductor's buff to 2/2 from 3/3" },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-02 (follow-up)', quote: 'Gilded conductor isn\x27t improving the improve text. Please fix. Should be 4/4 under the new values' },
      { kind: 'code', ref: 'packages/content/src/cards/set2/neutral.ts (n2_conductor attack/health/step 2); packages/core/src/effects/arena.ts battlecryConductorAdjacent (step x golden); packages/ui/src/cardText.ts conductorText' },
    ],
    contentIds: ['n2_conductor'],
    currentBehaviour: 'The +2/+2 grant (Gilded +4/+4) still conforms. The improve step and its printed "+2/+2" were replaced on 2026-12-05 by R-CONDUCTOR-PER-PLAYED-01 (it now grows per Conductor played; the text names no step).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/conductorCombat.test.ts'], lastVerifiedAt: '2026-12-05' },
  },
  {
    id: 'R-CONDUCTOR-PER-PLAYED-01',
    title: 'Conductor (2026-12-05): Shout gives adjacent minions +2/+2 and improves for every Conductor played this game',
    statement: 'Conductor reads "Shout: give adjacent minions +2/+2. Improves for every Conductor played this game." (Gilded '
      + '+4/+4.) Every Conductor PLAYED from hand, plain or Gilded, raises the shared improvement by +2 (x Rune of Mastery) after '
      + 'its own Shout pays. A Shout trigger that is not a play (Moira, Ryme, Dawnclaw, a hero power, Drakko, any combat '
      + 're-fire) pays the current grant and improves nothing. Gilded doubles the whole grant, so a Gilded Conductor gives '
      + '+4/+4 more for each Conductor played. The printed grant is always the live one.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-05 (Balance)', quote: 'Conductor: Shout: Give adjacent minions +2/+2. Improves for every Conductor played this game. gilded = +4/+4. this changes it so that it does not improve on trigger, but on each conductor played.' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts conductorOnPlayed (playCard); packages/core/src/effects/arena.ts battlecryConductorAdjacent (grant only); packages/content/src/cards/set2/neutral.ts n2_conductor; packages/ui/src/cardText.ts conductorText' },
    ],
    contentIds: ['n2_conductor'],
    currentBehaviour: 'Conforms since 2026-12-05 (balance/conductor-per-played). Before it every Shout trigger improved all Conductors by +2/+2 (Gilded +4/+4).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/conductorCombat.test.ts', 'packages/sim/src/run.test.ts'], lastVerifiedAt: '2026-12-05' },
  },
  {
    id: 'R-BALANCE-1202-01',
    title: 'Portsmith (2026-12-02): Avenge (3) gives your Rubies +2/+1; a 3/8',
    statement: 'Portsmith (Kobold, Tier 5, Ward) is a 3/8 with "Avenge (3): give your Rubies +2/+1" (Gilded +4/+2). Every third '
      + 'friendly death raises your Ruby strength for the rest of the run (the same channel as Crownvein\x27s Rally). It no longer '
      + 'casts a Ruby when a Kobold attacks. Sold in The Outskirts only (Cascades does not carry it).',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-02 (balance plan from the location planner)', quote: "Text: '**Ward.** When a **Kobold** attacks, cast a permanent **Ruby** on it.' -> '**Ward.** **Avenge (3):** give your Rubies +2/+1.'" },
      { kind: 'code', ref: 'packages/content/src/cards/set2/kobolds.ts (k_portsmith, avengeRubyStatGain); packages/core/src/presentation/policies.ts' },
    ],
    contentIds: ['k_portsmith'],
    currentBehaviour: 'Conforms since 2026-12-02 (was a 6/7 that cast a permanent Ruby on every attacking Kobold, R-BALANCE-1106-01).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/balance1106.test.ts'], lastVerifiedAt: '2026-12-02' },
  },
  {
    id: 'R-BALANCE-1125-01',
    title: 'The 2026-11-25 stat changes: Demon Horse, Contract Butcher, Gasket, Raven',
    statement: 'Demon Horse is a 4/5, Contract Butcher a 3/2, Gasket a 6/3 and Raven a 3/4. Tiers and text are unchanged.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-25 ("contract demon" read as Contract Butcher, the only Contract minion in Set 2)', quote: 'demon horse stats to 4/5' },
      { kind: 'code', ref: 'packages/content/src/cards/set2/demons.ts (dm_hungerling, dm_butcher, dm_gasket); packages/content/src/cards/set2/beasts.ts (b2_raven)' },
    ],
    contentIds: ['dm_hungerling', 'dm_butcher', 'dm_gasket', 'b2_raven'],
    currentBehaviour: 'Conforms since 2026-11-25 (were 3/3, 4/3, 7/3 and 4/6).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/aleus.test.ts'], lastVerifiedAt: '2026-11-25' },
  },
  {
    id: 'R-PICKLES-SET2-01',
    title: 'Pickles is in both The Outskirts and The Underbelly',
    statement: 'Pickles (Kobold, Tier 2, 3/3) is sold in Set 2 and in Set 3, one shared card.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-25', quote: 'add pickles to the outskirts. (keep in the underbelly too)' },
      { kind: 'code', ref: 'packages/content/src/sets.ts SET3_PICKLES_IN_SET2' },
    ],
    contentIds: ['k3_splitpick'],
    currentBehaviour: 'PARTLY SUPERSEDED 2026-11-29 by R-CARDNOTES-1129-04: Pickles is now Tier 3 and a 3/4. Conforms since 2026-11-25.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/aleus.test.ts'], lastVerifiedAt: '2026-11-25' },
  },
  {
    id: 'R-SET2-NEUTRALS-1125-01',
    title: 'Alchemist Frank, Defender and Indy are in both The Outskirts and The Underbelly',
    statement:
      'Alchemist Frank (Tier 1), Defender (Tier 2) and Indy (Tier 4) are sold in Set 2 and in Set 3, one shared card each, and work the same in '
      + 'both: the Bloodpot can be equipped and used, Defender gets its Tower Shields, Indy adds its Golden Monkey.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-25', quote: 'add alchemist frank, defender, and indy to the outskirts' },
      { kind: 'code', ref: 'packages/content/src/sets.ts SET3_NEUTRALS_IN_SET2' },
    ],
    contentIds: ['e3_frank', 'n3_defender', 'n3_indy'],
    currentBehaviour: 'Conforms since 2026-11-25. Read as staying in The Underbelly, as the owner said of Pickles the same day.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/aleus.test.ts'], lastVerifiedAt: '2026-11-25' },
  },
  // ── Cascades, 2026-11-29: Equipment charges and cost ──
  {
    id: "R-EQUIP-COPIES-01",
    title: "Every copy of an Equip minion adds a charge to its Equipment",
    statement: "Playing an Equip minion whose Equipment you already hold adds 1 own charge to that Equipment at once, whether or not its other charges are spent. Two Alchemist Franks give 2 Bloodpot charges; a Gilded Frank played after them gives 3, all of a Gilded Bloodpot. A Gilded copy adds 1 like any other. A copy that leaves takes nothing back this turn. At Start of Turn the Equipment has 1 own charge per copy on your board. Tool Belt, Grand Architect and the shared bonus pool add on top, and Tune-Up gives every own charge back. Any effect that fires a minion's Equip counts as a play. The Leash can never be aimed at a minion that granted it, so a Houndmaster cannot return and replay itself, or a second Houndmaster, for endless charges.",
    domain: "economy",
    status: "approved",
    evidence: [
      { kind: "owner-chat", ref: "Claude Code session, 2026-12-15", quote: "playing more equipment minions of equipment already equipped adds a charge to it. so if i have a blood pot and play another alchemist frank, i should have 2 charges. if i then gild it and play it, i would have 3 charges of a gilded blood pot" },
      { kind: "owner-chat", ref: "Claude Code session, 2026-12-15 (the two follow-up choices)", quote: "1 per copy on board; Leash can't pick its own minion" },
      { kind: "code", ref: "packages/sim/src/equipment.ts grantEquipment (grants), equipmentCapacityOf; packages/sim/src/equipmentAim.ts neverItsGranter; packages/content/src/equipment.ts LEASH" },
    ],
    currentBehaviour: "Conforms from 2026-12-15. Before, copies collapsed into one entry with one charge. Builder readings the owner has not confirmed: two Houndmasters cannot Leash each other; a body put on the board by a Swap adds a charge, since its Equip fires. The equip effect plays for every copy since 2026-12-30 (R-FX-EQUIP-COPY-01).",
    contentIds: ["e3_frank", "b2_houndmaster", "sp_tuneup"],
    enforcement: { kind: "scenario", refs: ["packages/sim/src/equipment.test.ts", "packages/sim/src/cascadesBeasts.test.ts"], lastVerifiedAt: "2026-12-15" },
  },
  {
    id: "R-EQUIP-CHARGES-01",
    title: "An Equipment's own charges each turn: 1, plus Tool Belt, plus Grand Architect",
    statement: "Each Equipment has its own charges each turn: 1 (a Gilded Loupe, Poop or Deathfibrillator has 2), plus 1 for every Tool Belt you hold, plus Grand Architect's aura while it is on your board (1 more, Gilded 2 more; several Architects do not add up, the best one applies). It is read live: an Architect played mid-turn adds its charge at once, and one that leaves takes its unused charge with it. The shared bonus pool and Overcharge's free first activation sit on top, unchanged. Tune-Up gives the selected Equipment all its own charges back. Own charges come back at Start of Turn.",
    domain: "economy",
    status: "approved",
    evidence: [
      { kind: "card-text", ref: "n2_grandarchitect", quote: "Your **Equipment** can be used **twice** per turn and costs **(1)** less." },
      { kind: "card-text", ref: "rune_tool_belt", quote: "Each of your **Equipment** can be used **1** more time each turn." },
      { kind: "card-text", ref: "sp_tuneup", quote: "Refresh your **Equipment** charge. Its next use costs **1** less." },
      { kind: "owner-chat", ref: "Owner, 2026-12-17, on the Gilded Loupe", quote: "give gilded loupe 2 charges too" },
      { kind: "owner-chat", ref: "Claude Code session, 2026-12-24, on the Gilded Deathfibrillator", quote: "Defib should get 2 uses and be discounted 1 gold when the minion is gilded" },
      { kind: "code", ref: "packages/sim/src/equipment.ts equipmentOwnCapacity, equipmentCapacityOf (the one charge rule), equipmentAuraOf" },
    ],
    currentBehaviour: "Built 2026-11-29 for Cascades (Set 5, not live): no set a player can reach has a card that uses it. Builder readings the owner has not confirmed: two Grand Architects do not stack; a Gilded Architect is three uses and (2) less; Tune-Up gives back every own charge, not one.",
    contentIds: ["n2_grandarchitect", "rune_tool_belt", "sp_tuneup", "rune_overcharge", "k_lapidary", "u3_ems", "s6_u3_ems"],
    enforcement: { kind: "scenario", refs: ["packages/sim/src/equipment.test.ts", "packages/sim/src/cascadesNeutrals.test.ts", "packages/sim/src/cascadesDwarvesKobolds.test.ts"], lastVerifiedAt: "2026-12-24" },
  },
  {
    id: "R-EQUIP-COST-01",
    title: "What an Equipment costs: the flat cuts add up, then a \"costs 0\" rule wins, never below 0",
    statement: "One rule prices an Equipment use. The printed cost is the one on the version you hold: a Gilded Loupe costs 1, a plain one 2; a Gilded Deathfibrillator costs 1 less than the plain one (Season 1: 1, not 2). The flat cuts add: the printed cost, less Grand Architect's aura (1, Gilded 2), less Tune-Up's 1 on that Equipment's next use only (gone at the end of the turn), less Efficient Tooling (2 for each copy, on the first activation each turn). Then a rule that makes the use cost 0 wins (Quick Release, Overcharge's free first activation, Empty Hands, the Last Tool). The cost is never below 0. Efficient Tooling is not used up on a use that was already free.",
    domain: "economy",
    status: "approved",
    evidence: [
      { kind: "card-text", ref: "n2_grandarchitect", quote: "Your **Equipment** can be used **twice** per turn and costs **(1)** less." },
      { kind: "card-text", ref: "sp_tuneup", quote: "Refresh your **Equipment** charge. Its next use costs **1** less." },
      { kind: "card-text", ref: "rune_efficient_tooling", quote: "Your first **Equipment** activation each turn costs **2** less." },
      { kind: "code", ref: "packages/sim/src/equipment.ts equipmentCostOf (the one cost rule)" },
      { kind: "owner-chat", ref: "Claude Code session, 2026-12-24, on the Gilded Deathfibrillator", quote: "Defib should get 2 uses and be discounted 1 gold when the minion is gilded" },
      { kind: "card-text", ref: "k_lapidary", quote: "**Equip Loupe (1):** the **Rubies** in your hand become **Special Rubies**. Get a **Special Ruby**. Can be used **twice** per turn." },
    ],
    currentBehaviour: "Built 2026-11-29 for Cascades (Set 5, not live): no set a player can reach has a card that uses it. Efficient Tooling, Overcharge and Empty Hands already priced Set 3 Equipment this way; the Architect and Tune-Up terms are new. Builder reading the owner has not confirmed: the order (flat cuts first, then the costs-0 rules).",
    contentIds: ["n2_grandarchitect", "sp_tuneup", "k_lapidary", "rune_efficient_tooling", "rune_overcharge", "rune_empty_hands", "u3_ems", "s6_u3_ems"],
    enforcement: { kind: "scenario", refs: ["packages/sim/src/equipment.test.ts", "packages/sim/src/cascadesNeutrals.test.ts", "packages/sim/src/cascadesRoster.test.ts", "packages/sim/src/cascadesDwarvesKobolds.test.ts"], lastVerifiedAt: "2026-12-24" },
  },
  {
    id: 'R-SHOP-FREEZE-SLOT-01',
    title: 'A frozen Shop lands the right-most and left-most slot buffs after it refills',
    statement:
      'When a frozen Shop carries into the next turn, the frozen offers are kept and the empty slots are refilled first. '
      + 'Only then do the right-most and left-most SLOT buffs land (Right Hand Hank, Market Tormentor, Picnic, Showcase, '
      + 'Display Case), on whatever sits in that slot. A refilled minion in the right-most slot takes the full '
      + 'running total of the slot, exactly as the right-most of a fresh roll does. A frozen minion that is still the right-most (a '
      + 'full frozen row) already wore the total, so it takes only what the slot grew by since: the buff from any '
      + 'Right Hand Hank Echo in the combat just fought. A frozen minion that is no longer in the slot is never paid. A later Refresh '
      + 'lands the total on the new right-most, as always: the buff belongs to the slot, not the minion.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-30', quote: 'branch off and fix this - the minion that fills the empty slot on right-most should have the buff' },
      { kind: 'code', ref: 'packages/sim/src/shop.ts topUpTavern (slotGain + inPlace stamp); packages/sim/src/reducer.ts advanceCombat frozen branches' },
    ],
    contentIds: ['dm_hank', 'dm_tormentor', 'sp_picnic', 'rune_showcase', 'rune_display_case'],
    currentBehaviour:
      'Conforms since 2026-11-30. Context: a Discord report (2026-11-30) froze the Shop with 2 minions left; Right Hand '
      + 'Hank died in combat and the new Shop had no buff on its right-most minion (a tester confirmed: "the refreshed '
      + 'minion in that slot should have the buff"). Before the fix the frozen top-up never landed the slot buffs at '
      + 'all: Hank grew the run total but nothing in the new Shop wore it until the next Refresh or unfrozen turn.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/hankFrozenShop.test.ts', 'packages/sim/src/shopOfferStamp.test.ts'], lastVerifiedAt: '2026-11-30' },
  },
  {
    id: 'R-EQUIP-SWAP-01',
    title: 'A swapped-in Equip minion equips its Equipment at once, exactly as playing it would',
    statement:
      "When a Swap puts an Equip minion on your board (Darah's Swap, the Displacement spell), you get its Equipment right "
      + 'away, exactly as if you had played it: the same grant, selected when nothing else is, a Gilded minion granting '
      + 'the Gilded Equipment (and upgrading a held plain one), and the equip animation when what you hold changes. A '
      + 'second source of an Equipment you already hold collapses into the one entry, silently. Only the Equip fires: '
      + "the minion's Shout does not, because a swap is a placement, not a play. Swapping an Equip minion back OUT "
      + 'behaves like selling it: the Equipment stays for the rest of the turn, and the Start-of-Turn rebuild drops it '
      + 'when no source is left on the board.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-11-30', quote: 'swapping in an equip minion should equip the equipment' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts fireEquip (shared by playCard and swapWithTavern)' },
    ],
    contentIds: ['e3_frank', 'displacement'],
    currentBehaviour:
      'Conforms since 2026-11-30. Before the fix only a play from hand ran the Equip, so a swapped-in Alchemist Frank '
      + 'left the Equipment slot empty until the next Start-of-Turn rebuild picked him up from the board.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/swapEquips.test.ts'], lastVerifiedAt: '2026-11-30' },
  },
  {
    id: 'R-SWAP-SHOP-BUFFS-01',
    title: 'A minion Swap brings in from the Shop keeps the run-wide Shop buffs it showed there',
    statement:
      'A fresh Shop minion that a Swap (Darah\x27s Swap, the Displacement spell) brings onto your board arrives with the same '
      + 'stats the Shop showed on it: its own offer buffs, plus every run-wide Shop stat channel a buy would bake in (the '
      + 'permanent "minions in the Shop" bonus such as Demon Horse\x27s Rally or Staff of Guel, one line per source; the '
      + 'this-turn Shop enchant; the tribe auras; the per-card run buff) and a Golden Touch gild on the base. These are stats '
      + 'only: it is still not a buy (R-SWAP-BUY-01), so no on-buy trigger fires. The minion a Swap sends INTO the Shop waits '
      + 'there as a held body. It does not get the run-wide bonus already in place when it arrived, but every PERMANENT Shop '
      + 'buff that lands while it sits there (Staff of Guel, Demon Horse\x27s Rally, a combat carry-back) is stamped onto it '
      + 'under its source name, like Veinstorm, and it keeps that when bought back or swapped back. The this-turn Shop '
      + 'enchant does not stamp it.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-04 (Discord report, Mike confirmed)', quote: 'bug for swap + shop buffs' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-04 (held minion + Staff of Guel)', quote: 'Only buffs after swap' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts bakeShopStatChannels (buy + swap-in) and heldFollowShopBuff (the permanent-channel writers)' },
    ],
    contentIds: ['displacement', 'dm_hungerling'],
    currentBehaviour:
      'Conforms since 2026-12-04. Before the fix Swap built the incoming body from its base stats and the offer\x27s own buffs '
      + 'only, so a minion swapped in under Demon Horse\x27s Rally landed smaller than the Shop showed it.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/swapKeepsShopBuffs.test.ts'], lastVerifiedAt: '2026-12-04' },
  },
  {
    id: 'R-SWAP-GILDED-01',
    title: "Darah's Swap can take a Gilded minion; buying it back pays no second Triple Reward",
    statement:
      "Darah's Swap may target a Gilded minion. It goes to the Shop whole, still Gilded, like any swapped-out minion. "
      + 'It already paid its Triple Reward when it was played, so buying it back and playing it again gives NO Triple '
      + 'Reward (nor anything that rides one); its card prints that in the Shop and in hand. The Displacement spell still '
      + 'refuses a Gilded minion (targetNoGolden).',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-18', quote: 'let her swap gilded minions into the shop, but not get a triple reward when a swapped minion is bought and played' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-18', quote: 'darah only for now not displacement. this will go live for everyone' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts swapWithTavern (allowGolden, the noTripleReward stamp on the held body); reducer.ts displace branch; grantGildedPlayRewards' },
    ],
    contentIds: ['displacement'],
    currentBehaviour: 'Conforms since 2026-12-18. Before, Swap refused a Gilded minion outright (as Displacement still does).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/darahSwapGilded.test.ts'], lastVerifiedAt: '2026-12-18' },
  },
  {
    id: 'R-SWAP-BUY-01',
    title: 'Buying back a minion you swapped into the Shop is a normal buy; a swapped-in minion is not bought',
    statement:
      "A minion a Swap brings onto your board (Darah's Swap, the Displacement spell) is NOT a minion you bought: no on-buy "
      + 'trigger fires for it, and it costs only the Swap. The minion a Swap sends from your board into the Shop waits '
      + 'there, and BUYING IT BACK is a full, normal buy: Transcription\'s free extra copy, the "first minion you buy each '
      + 'turn" effects (the first-buy copy, Restocking, Banquet Hall, Shallow Graves), your board\'s "when you buy a '
      + 'minion" watchers, every buy counter, buy quest and hero buy counter, and the triple check. It comes back whole '
      + '(its own stats and buffs, plus what it gained in the Shop), so the buy-time stat channels are not baked onto it a '
      + 'second time. ITS PRICE starts from the flat buy-back base (the normal minion price, or 2 with Darah and the '
      + 'Ancient of Fortune) and then takes every RULE-BASED discount you hold that its card meets at that moment: a '
      + 'rune, Ancient, hero power or quest reward that discounts Shop minions generally or by a condition (the first '
      + 'minion each turn, every Nth minion, a type, a tier, a Shout minion, an armed Cadence or Trade-In). A one-shot '
      + 'rule discount is spent by it exactly as by a normal buy. A rule that SETS a price applies only when it would '
      + 'lower the base, never raise it. It never takes an OFFER-STAMPED discount, one written onto a particular Shop offer '
      + 'when it appeared (a set price on that offer, an Enchanted mark, an End of Quarter cut), because the minion you '
      + 'swapped out never had it. The Shop shows the price it will actually cost.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      {
        kind: 'owner-chat',
        ref: 'Claude Code session, 2026-12-03',
        quote: "I don't want a swapped in minion to count as bought. I want a minion on my board I swap out and then buy to count though",
      },
      {
        kind: 'owner-chat',
        ref: 'Claude Code session, 2026-12-03 (buy-back price)',
        quote: "Swapping a minion into shop shouldn't let it get discounted from a pre discounted shop trigger etc but if there's a rule you have from a rune or ancient or something that all shop minions or something like after x purchases or first purchase and it meets those rules then it should work",
      },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts case buy (held branch) + the shared minion buy chain (minionBuyHead / payMinionPrice / restockAfterBuy / minionBuyMeters / buyTriggers / boughtMinionTail); offerBuyPrice (held: heldBuyBackBase through rulePrice)' },
    ],
    contentIds: ['displacement', 'rune_transcription'],
    currentBehaviour:
      'Conforms since 2026-12-03. Before the fix buying back a swapped-out minion ticked the hero counters and the buy '
      + 'tallies but skipped applyOnBuy, the first-buy copy, Transcription, Restocking, Cadence, Loyal Customer and Fried '
      + 'Circuits, on purpose since 2026-07-04 ("a restoration, not a fresh purchase, so Broker & co. don\'t re-bake"), '
      + 'and its price was the flat buy-back with no discount at all.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/swapCountsAsBuy.test.ts'], lastVerifiedAt: '2026-12-03' },
  },
  {
    id: 'R-BALANCE-1210-01',
    title: 'The 2026-12-10 Outskirts balance pass: card values, hero Armor',
    statement: 'Aleus gives +4/+4. Demon Horse gives +4/+4. Coinfire gives +3/+1. Kegheart Dwarf gives +6/+3. Ruinous Lord gives +2/+2. Ancient Wanderer gives +2/+2. Knocked is a 2/1. Broodfire is "Shout: give your other Dragons +3/+3." Roarcollector is "Rally: get a Help Wanted." (Shop and combat). Muckslinger Discovers a Shout minion. Muster General summons a 4/4 Trooper and improves Troopers by +4/+4. Stonehorn Archivist is Tier 3, 3/4. Skybound Ascendant is renamed Skybounder, Tier 3, 2/6 (id unchanged). Tauntbreaker is an 8/2 with Flurry and Ward, "Rally: Remove Taunt and Rise from the target.", no Pummel. Lazarus is an All-types minion and reads "Shop spells cost 1 less." Gilded doubles each printed grant. Starting Armor: Robin 12, Tradesman 16, Foreman Flint 18, Drakko 19, Darah 21, Nadja 21, Braum 22, Hunch 25. Later the same day: Soul Defiler is "End of Turn: cast Staff of Guel." (Gilded twice; the Picnic is gone). Big Huggies is "Echo: get a Staff of Guel." (Gilded 2). Enigma gives the Shop +4/+5 for the turn (Gilded +8/+10). Rune of Blart shares the meal with ONE adjacent minion: the only neighbour, or one picked by the seeded run cursor when there are two.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-10 (balance batch 2)', quote: 'tauntbreaker -> 8/2 stats. Flurry. Rally: Remove Taunt and Rise from the target.' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-10 (question answers)', quote: 'Drop Pummel, keep Ward' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-10 (later the same day)', quote: 'make soul defiler end of turn cast staff of guel. Make big buggies echo get a staff of guel Make the blart rune "an adjacent" instead of both adjacent Reduce enigmas buff by 1/1' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-10 (follow-up)', quote: 'Drop enigma to 4/5' },
      { kind: 'code', ref: 'packages/content/src/cards/set2/*.ts, set1/neutral.ts (Lazarus, Tauntbreaker); packages/sim/src/heroes.ts armor' },
    ],
    contentIds: ['dw_aleus', 'tauntbreaker'],
    currentBehaviour: 'Conforms since 2026-12-10.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/balance1210.test.ts'], lastVerifiedAt: '2026-12-10' },
  },
  {
    id: 'R-BALANCE-1211-01',
    title: 'The 2026-12-11 balance pass: Cascades, and five cards changed in every set',
    statement: 'In every set: Orivax makes your Shouts trigger 1 additional time (Gilded 2). Recaller is an Equip minion: Equip Recollection (1), get a copy of the last Shop spell you cast this turn, never Tune-Up. Queen Morro makes your Shop spells cast an additional time in combat (Gilded 2): Shop spells only, never a Ruby, a Whisper or a Gift, and nothing in the Shop. Vellum\'s Royal Edict improves your Shop spells by +2/+2 and makes your next Shop spell this turn cast twice (Gilded: +4/+4 and 3 times); a Ruby or a Whisper neither reads nor spends that charge. Pourman is Tier 2. '
      + 'In Cascades: Cluck is a 1/1. Pack Mother counts 12 Beasts, Hibernator 7, Silverback 8 Rallies, Earphones 4 Shouts, Sparky 250 damage, Pluck 35 Gold. Leash costs 3. Bloodmoon gives +5/+6. War Colt is "Rally: give a Beast in your hand +2/+2 permanently for every Beast you played this turn" (one random Beast in hand takes the whole amount, in the Shop and in a fight). Small Print Discovers a Demon from Tier 3 or 4. Moshmellows is Tier 4, 5/5. Fine Dining is Tier 2, 2/1; its Napkin is aimed at a friendly Demon, who Consumes one random Shop minion, and cannot be used with no minion in the Shop. Sparkscale\'s Rally casts Growth. Keeper Crumb\'s Equipment is Textbook (2): Discover a Shop spell at or below your Shop tier. Piggy\'s reward is +1 max Gold. Little Batty (Tier 5, 4/9) is "Quest: cast 12 Rubies on this. Reward: Evolve into Bastion": every Ruby cast on it counts, from any source, in the Shop and in a fight. Bastion (the renamed Gem Bastion, reached only by that Quest) is "Taunt. When a Ruby is cast on this, give it Ward." Stopwatch is "Start of Turn: get a random minion of your most common type". Tune-Up only refreshes the Equipment\'s charge. Leech, Foamguard and Picnic are not in Cascades; Beer Gut Bud is.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-11 (Cascades Balance list)', quote: 'war colt -> rally: give a Beast in hand +2/+2 for every Beast you played this turn. note - this buff is permanent' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-11 (Cascades Balance list)', quote: 'Little Batty ->Quest: cast 12 Rubies on this. Reward: Evolve into Bastion. (this should work from any source, just 12 rubies hitting it)' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-11 (Cascades Balance list)', quote: 'recaller -> equip Recollection (1): Get a copy of the last shop spell you cast this turn. (Except Tune up)' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-11 (Cascades Balance list)', quote: 'queen morro -> your shop spells cast an additional time in combat' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-11 (question answers)', quote: 'Everywhere; T5 4/9, takes Bastion\'s slot; Remove from Cascades only; Reward form changes' },
      { kind: 'code', ref: 'packages/content/src/cards/set5/*.ts, set2/dragons.ts (Orivax, Recaller), set3/dragons.ts (Morro, Vellum), set3/dwarves.ts (Pourman); packages/content/src/equipment.ts (NAPKIN, HOARD, ROYAL_EDICT, RECOLLECTION, LEASH); packages/content/src/sets.ts (Cascades lists); packages/core/src/effects/factories.ts castInCombat, playRubyOn; packages/core/src/effects/cascadesBeasts.ts; packages/sim/src/recruit.ts nextSpellExtra, battlecryGainRandomMinion; packages/sim/src/minionQuest.ts tickMinionQuestRubyOnSelf' },
    ],
    contentIds: ['d2_orivax', 'd2_recaller', 'd3_morro', 'd3_vellum', 'b2_warcolt', 'k_littlebatty', 'k_gembastion', 'n2_stopwatch_done'],
    currentBehaviour: 'Conforms since 2026-12-11. Cascades is not live (developer builds only); Orivax and Recaller are live in The Outskirts. Supersedes R-BALANCE-1210-01 where the two differ (Queen Morro).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/balance1211.test.ts', 'packages/content/src/cascadesRoster.test.ts'], lastVerifiedAt: '2026-12-11' },
  },
  {
    id: 'R-BALANCE-1223-01',
    title: 'The 2026-12-23 Season 1 balance pass',
    statement: 'Doubletap Brewer is a 4/3. Coinfire is a 3/6: every 6 Gold spent, your Dwarves gain +2/+2 (Gilded +4/+4). Gangplank is a 4/5: a card added to your hand gives a random friendly Dwarf +3/+2 (Gilded +6/+4). Recruiter is a 4/6. Young Thane is a 5/5. In Season 1: Pourman is a 3/4, Sailsey a 2/5, Piggy a 2/3, and Demon Horse is a Demon and a Beast. '
      + 'Soulminer is an aimed Shout: cast 2 Rubies (Gilded 4) on the friendly minion you pick, then every Ruby buff on that minion\'s neighbours moves onto it. Never itself. A Shout replayed with no pick takes a random other friendly minion. In a fight only the Rubies are cast.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-23', quote: 'look at the planner - i just commited season 1 changes. please bake them' },
      { kind: 'owner-chat', ref: 'The season planner, Soulminer card note, 2026-12-23', quote: 'this should be a target minion, so it targets a minion when played' },
      { kind: 'code', ref: 'packages/content/src/cards/set2/dwarves.ts, set5/dwarves.ts, set6/dwarves.ts, set6/demons.ts, set6/kobolds.ts; packages/sim/src/recruit.ts battlecryRubiesTargetStealAdjacent; packages/core/src/effects/factories.ts battlecryRubiesTargetStealAdjacent' },
    ],
    contentIds: ['dw_brewer', 'dw_coinfire', 'dw_gangplank', 'dw_recruiter', 'dw_youngthane', 's6_dw3_pourman', 's6_dw3_salezarsails', 's6_dw_piggy', 's6_dm_hungerling', 's6_k_soulminer'],
    currentBehaviour: 'Conforms since 2026-12-23. The planner card for Gangplank and Coinfire still printed the old Gilded numbers; the game doubles the new ones. Demon Horse keeps Gilded +6/+6 (double its +3/+3): the planner text +8/+8 was the number from its old +4/+4.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/season1Kobolds.test.ts', 'packages/sim/src/season1Dwarves.test.ts', 'packages/sim/src/season1Demons.test.ts', 'packages/sim/src/set2Dwarves.test.ts', 'packages/sim/src/gangplankAnyCard.test.ts'], lastVerifiedAt: '2026-12-23' },
  },
  {
    id: 'R-BALANCE-1228-01',
    title: 'The 2026-12-28 Season 1 Undead pass',
    statement: 'Bicycle Bob\'s Overflow gives a random other Undead +2/+2 permanently and improves by +2/+2 for every Undead played this turn (Gilded doubles both), in every set that sells it. In Season 1: Squatimus\'s Overflow gives your minions +4/+4 (Gilded +8/+8). '
      + 'Loxley\'s Overflow gives your 2 highest-health minions +10/+10 (Gilded +20/+20): two different minions, both chosen before either gains, itself included, a tie to the left-most; alone it pays itself once. Gipsie gives your minions +4/+5 (Gilded +8/+10). '
      + 'Gulaag is a 4/3, Keeper Rodrick a 7/3 and Gallows a 7/4.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-28', quote: 'look at the location planner - ive committed changes.' },
      { kind: 'code', ref: 'packages/content/src/cards/set6/undead.ts, set3/undead.ts; packages/core/src/effects/arena.ts overflowBuffAllPermanent (pickCount)' },
    ],
    contentIds: ['s6_u3_rodrick', 's6_u3_squatimus', 's6_u_gallows', 's6_u_gipsie', 's6_u_gulaag', 's6_u_loxley', 'u3_bicyclebob'],
    currentBehaviour: 'Conforms since 2026-12-28. The planner carries no Gilded text, so Gilded numbers follow the new base. The base Squatimus (+3/+4) and Warden Rodrick (4/7) of older sets are unchanged.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/season1Undead.test.ts', 'packages/sim/src/set3Undead.test.ts'], lastVerifiedAt: '2026-12-28' },
  },
  {
    id: 'R-BALANCE-1228-02',
    title: 'Season 1 Paragon and Fatecarver trade tiers',
    statement: 'In Season 1, Paragon is a Tier 6 8/8 and Fatecarver is a Tier 5 7/6. Their effects are unchanged.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-28', quote: 'i have made balance changes for season 1 commit these cahanges' },
      { kind: 'code', ref: 'packages/content/src/cards/set6/neutral.ts' },
    ],
    contentIds: ['s6_n2_paragon', 's6_n2_fatecarver'],
    currentBehaviour: 'Conforms since 2026-12-28. The base cards of older sets are unchanged (Paragon Tier 5 6/6, Fatecarver Tier 6 8/9).',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/season1Neutrals.test.ts'], lastVerifiedAt: '2026-12-28' },
  },
  {
    id: 'R-BALANCE-1223-02',
    title: 'The second 2026-12-23 Season 1 balance pass',
    statement: 'Fine Dining is a 3/2 and Knocked a 2/2. Small Print is a 2/5, Gem Gambler a 2/1, Harry a 4/1, Pluck a 3/5 and Pupu a 3/4. Jargus is Tier 4. Soul Broker is Tier 3 and Summons costs 1 Gold. In Season 1, Culling Knife costs 2 Gold. '
      + 'Recruiter\'s Enlistment Discovers a Dwarf (Gilded Discovers 2). Scrapper is a Tier 2 4/1: your Rubies gain +1 Attack (Gilded +2). Stanley is a 4/2 with Taunt. Xavier gives +2/+2 (Gilded +4/+4). Gilded Two-Tusk summons one Gilded Grim with Decoy, not two Grims.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-23', quote: 'look at the planner and make committed changes' },
      { kind: 'owner-chat', ref: 'The season planner, Two-Tusk card note, 2026-12-23', quote: 'change gilded to summon a gilded grim instead of 2 grims' },
      { kind: 'code', ref: 'packages/content/src/cards/set2/demons.ts, set2/kobolds.ts, set5/*, set6/*; packages/content/src/equipment.ts SUMMONS, ENLISTMENT, CULLING_KNIFE_S6; packages/core/src/effects/factories.ts whenAttackedSummonDecoy' },
    ],
    contentIds: ['dm_finedining', 'dm_knocked', 'dm_pitwarden', 'dm_smallprint', 'dm_soulbroker', 'dw_recruiter', 'k_faultline', 'k_gemgambler', 's6_b2_packelder', 's6_b_pupu', 's6_b_twotusk', 's6_b_xavier', 's6_dm_stanley', 's6_dw_goldminer', 's6_k_harry'],
    currentBehaviour: 'Conforms since 2026-12-23. Base cards were edited in place. The planner carries no Gilded text, so Gilded numbers follow the new base.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/season1Beasts.test.ts', 'packages/sim/src/cascadesDwarvesKobolds.test.ts'], lastVerifiedAt: '2026-12-23' },
  },
  {
    id: 'R-BALANCE-1211-02',
    title: 'Runic Beetle gives Flurry and +3 Attack again',
    statement: 'In every set that sells it. Runic Beetle: "Choose One: give a friendly Beast Rise and +2/+1, or Flurry and +3 Attack." Gilded: Rise and +4/+2, or Flurry and +6 Attack. The second option no longer adds an Echo.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-11', quote: 'Change the runic beetle second option back to flurry and +attack like it used to be' },
      { kind: 'card-text', ref: 'beetle', quote: '**Choose One:** give a friendly Beast **Rise** and **+2/+1**, or **Flurry** and **+3 Attack**.' },
      { kind: 'code', ref: 'packages/content/src/cards/set1/beasts.ts beetle' },
    ],
    contentIds: ['beetle'],
    currentBehaviour: 'Conforms since 2026-12-11. Live in The Outskirts. Supersedes R-CARDNOTES-1129-13 for the second option. Builder reading the owner has not confirmed: the Rise option keeps +2/+1 (it was +1/+1 when the Flurry option last existed). A Beardsley change asked for in the same message was withdrawn by the owner the same day; Beardsley is unchanged.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/cascadesRoster.test.ts', 'packages/sim/src/run.test.ts'], lastVerifiedAt: '2026-12-11' },
  },
  {
    id: 'R-TRIPLE-REWARD-FIRST-01',
    title: 'A Triple Reward goes into your hand before the cards the minion gives',
    statement:
      'When you play a Gilded minion, its Triple Reward goes into your hand first, before anything the play itself gives (its Shout, '
      + 'Drakko repeating it, a Whisper, Refrain returning it). If the hand fills up, the other cards are the ones lost. Extra Triple '
      + 'Rewards (Corrupted Tome and the Ancients) go in with the first one. It holds for a normal play, an aimed Shout, a '
      + 'Choose One and a welded Magnetic, and each play pays once.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Player report by Suulomade, 2026-12-22, sent to Claude Code by the owner', quote: 'Triple Rewards should go before summoned cards. I played a Defender with a Drakko out and it gobbled the double triple rune reward I took for the triple.' },
      { kind: 'code', ref: "packages/sim/src/reducer.ts case 'play' (grantGildedPlayRewards right after the body lands, and before a weld)" },
    ],
    currentBehaviour: 'Fixed 2026-12-22. Before, the reward was given last, so a Shout that filled the hand pushed it out.',
    example: 'You hold 4 cards and Corrupted Tome, with Drakko on the board, and play a Gilded Defender. You get 2 Triple Rewards, then Tower Shields until your hand is full.',
    contentIds: ['n3_defender', 'drummer', 'rune_corrupted_tome', 'discoverspell'],
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/tripleRewardFirst.test.ts'], lastVerifiedAt: '2026-12-22' },
  },
  {
    id: 'R-FX-GOLDEN-ALE-01',
    title: 'Golden Ale pays out in coins, one for each Gold, whoever casts it and in every phase',
    statement:
      'Golden Ale has its own cast, "The Sign Pays Out": the sign on its mug pops out of a burst of froth, spins like a flipped coin, lands, '
      + 'and splits into one coin for each Gold gained (up to 8), which fly to your Gold counter. The counter reacts as each one lands. '
      + 'The Gold is yours the moment the Ale is cast and nothing waits for the coins: when you cast it from your hand only the number '
      + 'on the counter counts up with them, and it shows the true amount at once if your Gold changes in any other way. Each repeat cast plays it again. '
      + 'With no counter to fly to, and for an enemy, the coins melt where they are. The symbols are magic that has taken a crystal hardness, never solid objects.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-27', quote: 'i love E for gold' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-27, on the look of the symbols', quote: 'note the magic glow on the symbols. almost like magic that took a crystaline hardness from being absorbed into runes to harness it. i want it to still feel like magic, not like a solid object though.' },
      { kind: 'code', ref: 'packages/ui/src/aleSigns/' },
    ],
    contentIds: ['wo_mine', 'dw_edward'],
    example: 'You have 6 Gold and Edward Keg-hands, and cast Golden Ale. You can spend 10 Gold right away; four coins fly over and the counter goes 7, 8, 9, 10.',
    currentBehaviour:
      'Conforms as of 2026-12-27. Only a cast from your hand makes the number count up; from an Equipment, a rune, a minion or End of Turn it changes at once '
      + 'and the counter only reacts. In combat the Gold is for the next Shop, so the number does not move. With reduced motion, or where the coins cannot be drawn, the earlier coin burst plays.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/aleSigns/coins.test.ts', 'packages/ui/src/aleSigns/coinSources.test.ts', 'packages/sim/src/edwardAleMagnitude1114.test.ts', 'packages/sim/src/runeRepeatCastActor.test.ts', 'packages/ui/src/fx/spellFxEverySource2.test.ts'], lastVerifiedAt: '2026-12-27' },
  },
  {
    id: 'R-FX-GOLD-FOUNTAIN-01',
    title: 'Gold from a sale leaps out of the Gold counter as coins that fall with gravity',
    statement:
      'When you sell a minion, coins leap up from behind the Gold counter, tumble, and rain down in front of it past the bottom of the screen, '
      + 'while the counter dips and springs. A sale that pays more throws more coins. Falling coins stay clear of the number. '
      + 'The Gold is yours at once and nothing waits for the coins. The same burst plays when the counter itself pays out in any other way.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-29', quote: 'i want to replace the coin burst effect from the gold counter in the bottom right. can you cook up 8 different ideas of varying types? some coins should fall with gravity' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-29, his pick and dials off the sketch page', quote: 'Gold counter: A (Fountain), Counter gold, coin size 100%, how many 110%, height 80%, gravity 120%, speed 100%' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-29, after seeing it in the game', quote: 'lets reduce the size of the coins in the shower effect by 20%' },
      { kind: 'code', ref: 'packages/ui/src/goldFountain/' },
    ],
    example: 'You sell a minion for 1 Gold: 17 coins leap out of the counter and fall off the bottom of the screen in a little over a second. Three quick sales overlap.',
    currentBehaviour:
      'Conforms as of 2026-12-29 for your sales, a watched player\'s sales, and Hunch\'s max Gold with the Ancient of Fortune. With reduced motion, or where the coins cannot be '
      + 'drawn, the earlier coin burst plays. The Versus room, where a card is sold out of its seat with no counter, keeps the earlier burst.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/goldFountain/fountain.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-GOLD-COUNTER-COIN-01',
    title: 'The Gold counter is a plain gold coin with the number on it',
    statement:
      'The Gold counter is a painted gold coin seen face on: a raised rim and a plain middle, with no star and no pips, so the number has it to itself. '
      + 'The number is plain dark text, not etched or stamped. '
      + 'When it jumps it grows from its middle and stays in its socket, on every screen shape.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Ascent project chat, 2026-12-29', quote: 'i want to replace the yellow gold coin circle itself.' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-29, of four versions (3 is the plain coin)', quote: 'i like 3. can we remove the small pips around the inner edge though?' },
      { kind: 'owner-chat', ref: 'Claude Code session, 2026-12-29', quote: 'looks terrible. lets keep the "Now" for the  number' },
      { kind: 'code', ref: 'packages/ui/src/styles.css' },
    ],
    example: 'With 12 Gold the counter reads 12 on a smooth gold face inside a bright rim.',
    currentBehaviour: 'Conforms as of 2026-12-29. Before, the counter was a flat see-through yellow circle, and on a phone a Golden Ale coin landing on it knocked it out of its place while it jumped.',
    enforcement: { kind: 'scenario', refs: ['packages/ui/src/goldFountain/fountain.test.ts'], lastVerifiedAt: '2026-12-29' },
  },
  {
    id: 'R-S6-WRAITH-01',
    title: 'Rallying Wraith and Haunted join the Season 1 Undead; Corporal Krane and Deathsayer leave',
    statement: 'Rallying Wraith is a Tier 3 Undead, 1/6. Rally: give your Undead Aura +2 Attack (Gilded +4), permanently, on its own Rally only, in the Shop and in combat. '
      + 'Haunted is a Tier 6 Undead, 4/10. Avenge (3): cast Lantern of Souls (Gilded: twice), a real cast that gives what the spell prints. '
      + 'Corporal Krane and Season 1\'s Deathsayer are in no pool of any Season 1 place, and an old save, replay or recorded board that holds one still reads it.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Ascent project chat, 2026-12-30', quote: 'im seeing deathsayer etc in the compendium - did the undead changes not go in?' },
      { kind: 'owner-chat', ref: 'Ascent project chat, 2026-12-30, on building Rallying Wraith and Haunted in, Corporal Krane and Deathsayer out', quote: 'yeah build them now' },
      { kind: 'code', ref: 'packages/content/src/cards/set6/undead.ts; packages/content/src/cards/archive.ts; packages/core/src/effects/factories.ts + packages/sim/src/recruit.ts rallyBuffUndeadAttack' },
    ],
    contentIds: ['s6_u_wraith', 's6_u_haunted', 's6_u_krane', 's6_deathsayer', 'lanternofsouls'],
    currentBehaviour: 'Conforms since 2026-12-30. The planner has no Gilded text, so Gilded doubles each effect. The base Deathsayer of older sets is unchanged.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/season1Undead.test.ts'], lastVerifiedAt: '2026-12-30' },
  },
  {
    id: 'R-SHOP-TAKE-BUFFS-01',
    title: 'A minion taken from the Shop is the minion the Shop showed, however it is taken',
    statement:
      'A fresh Shop minion that reaches you without being bought (Harlan\'s Buyout, Lasso and everything that casts it, Whiplass-o, Deep Delve Writ, Ironclad Requisition, a Swap) arrives with exactly the stats, keywords and Gilded state its Shop card showed: its own Shop buffs under their own names, every run-wide Shop bonus, and a Gild that doubles the base only. It is not a buy, so no on-buy trigger fires. A spell taken this way is a plain card.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Mike, Ascent project thread, 2027-01-01 (the code review page; his picks of what to fix)', quote: 'yes we need to fix that.' },
      { kind: 'code', ref: 'packages/sim/src/recruit.ts buildTakenBody (takeOfferToHand, stealTavernMinion, spellStealShop, swapWithTavern)' },
    ],
    contentIds: ['lasso', 'deepdelvewrit'],
    example: 'The Shop shows 9/13. Buy it, Lasso it or Buyout it: 9/13 in hand.',
    currentBehaviour: 'Conforms since 2027-01-01. Before, a 0/4 offer shown as 9/13 was 0/4 from Buyout and 5/9 from Lasso, and Lasso lost a Gild.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/takenKeepsShopBuffs.test.ts'], lastVerifiedAt: '2027-01-01' },
  },
  {
    id: 'R-FREE-BUY-ONE-01',
    title: 'One purchase spends one free buy, never two',
    statement:
      'When a minion is free for two reasons at once, buying it uses up only one. The once-a-turn free first buy (Freedom, First Pick, Gorr or Foreman Flint with the Ancient of Fortune) pays when it covers that minion, and an armed free card (Festival Wages, Trade-In) stays for the next one. When the free first buy does not cover it, the armed card pays and the free first buy stays.',
    domain: 'economy',
    status: 'approved',
    evidence: [
      { kind: 'owner-chat', ref: 'Mike, Ascent project thread, 2027-01-01 (the code review page; his picks of what to fix)', quote: 'Fix: One purchase spends two free buys' },
      { kind: 'code', ref: 'packages/sim/src/reducer.ts offerBuyPrice firstBuyFree / payMinionPrice (and the Starform buy)' },
    ],
    example: 'Flint with the Ancient of Fortune and an armed free card buys a non-Dwarf free. The first Dwarf is still free.',
    currentBehaviour: 'Conforms since 2027-01-01. Before, one buy spent both, and a Starform bought on an armed free card left the card armed.',
    enforcement: { kind: 'scenario', refs: ['packages/sim/src/ancientsFlint.test.ts'], lastVerifiedAt: '2027-01-01' },
  },
];
