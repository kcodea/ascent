import type { CardDef } from '@game/core';

/**
 * Undead (set 3) — the owner's set-3 Undead roster, 2026-09-09.
 *
 * Twenty-two cards on the sheet (Ossuary Colossus was pulled by the owner the same day). ELEVEN are set-1 Undead
 * carried over by id (`SET1_UNDEAD_IN_SET3` in `sets.ts` — shared definitions; four were re-specced in place
 * because set 1 is disabled). This file holds the roster's ELEVEN NEW cards, and only those — plus the Skeleton token
 * (batch 2, 2026-09-16) and Bicycle Bob, the roster's TWELFTH new card (owner handoff 2026-09-18), appended last.
 *
 * The tribe's spine is RISE and the things that watch it. Owner rulings that shaped the engine work
 * (2026-09-09):
 *  - "When a minion Rises" means a FRIENDLY minion, and it fires in BOTH phases — a shop Rise (a destroy, a
 *    Deathfibrillator, Cage Breaker) wakes Revenant and Rising Tide too, and a recruit-phase payout is
 *    permanent. The `onRise` trigger is combat's `bus.emit` + the shop's `fireOnRise`, off the same return.
 *  - Rising Tide's board half is a normal combat gain; its hand half is permanent (R-HAND-02) — the first card
 *    on that channel.
 *  - Revenant stacks per Rise; in the shop both the stats and the Ward are permanent.
 *  - Cage Breaker's Discover is any Undead up to the current tavern tier; a combat-triggered fire grants a
 *    random Undead instead (the usual Discover-in-combat rule) and skips the destroy.
 *  - "Nearly everything should be wired to be usable in both phases": every automatic effect here has a body
 *    in both tables except the two Equipment (shop by nature) and the Avenge (combat by nature).
 *
 * NOTE ON ORDER. A set's pool order is load-bearing — shop draws are `rng.int(pool.length)` over it — so new
 * cards are APPENDED here and opted into `SETS.set3.own` in declaration order. Never insert in the middle.
 */
export const SET3_UNDEAD: CardDef[] = [
  {
    // The vanilla body with the tribe's keyword: it returns once.
    id: 'u3_poochy',
    name: 'Rising Pup', // renamed from Poochy (owner 2026-09-09); the id stays
    tribe: 'undead',
    tier: 1,
    attack: 2,
    health: 1,
    keywords: ['T', 'R'],
    effects: [],
    text: '**Taunt. Rise.**',
  },
  {
    // A random friendly Undead, both phases (owner 2026-09-09) — seeded off the phase's own rng.
    id: 'u3_noggin',
    name: 'Noggin',
    tribe: 'undead',
    tier: 2,
    attack: 4,
    health: 1,
    keywords: ['R'], // owner 2026-09-09: Rise in addition to the Echo
    effects: [{ on: 'onDeath', do: 'deathrattleBuffRandomTribe', params: { tribe: 'undead', attack: 2, health: 2 } }],
    text: '**Rise. Echo:** give a random friendly **Undead +2/+2**.',
    goldenText: '**Rise. Echo:** give a random friendly **Undead +4/+4**.',
  },
  {
    // An EQUIP Undead: Coffin Flop is a real Discover from the run's pinned pool at the tavern tier.
    id: 'u3_robinson',
    name: 'Robinson',
    tribe: 'undead',
    tier: 4, // 3 → 4, 3/6 → 5/7 (owner handoff 2026-09-18)
    attack: 5,
    health: 7,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'coffin_flop' } }],
    text: '**Equip Coffin Flop (3):** Discover an **Undead** minion.',
    goldenText: '**Equip Coffin Flop (3):** Discover an **Undead** minion, twice.',
  },
  {
    // Run-wide spell power on an Echo. Combat rides `grantSpellPower` (Skullblade's carry-back); the shop half
    // is Coppercoat's arena body behind an own-death guard.
    id: 'u3_adeptus',
    name: 'Adeptus',
    tribe: 'undead',
    // 3 → 4, and the Echo grants both stats (owner handoff 2026-09-18; was +1 Attack only). Back to 4 → 3 at 5/1 → 4/1
    // (owner balance ask 2026-10-22: "move adeptus and bicycle bob to tier 3, reduce their stats slightly").
    // Owner 2026-10-23 ("Adeptus -> T2, Echo: Give your Shop spells +1 Attack"): T3 -> T2 and the Echo is Attack only
    // (was +1/+1). Stats unchanged (not named in the ask).
    tier: 2,
    attack: 4,
    health: 1,
    keywords: [],
    effects: [{ on: 'onDeath', do: 'deathrattleBuffSpellPower', params: { attack: 1, health: 0 } }],
    text: '**Echo:** Give your **Shop spells +1 Attack**.',
    goldenText: '**Echo:** Give your **Shop spells +2 Attack**.',
  },
  {
    // An EQUIP Undead whose Equipment is a paid, aimed "fire this Echo and keep the body": Rise, then destroy.
    id: 'u3_ems',
    name: 'EMS',
    tribe: 'undead',
    tier: 4,
    attack: 4,
    health: 7,
    keywords: [],
    // Never itself (owner 2026-09-18, the global no-self-target rule): the aim excludes the Equipment's source.
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'deathfibrillator' } }],
    text: '**Equip Deathfibrillator (3):** give a target **Undead** **Rise**, then destroy it.',
    goldenText: '**Equip Deathfibrillator (2):** give a target **Undead** **Rise**, then destroy it. Can be used **twice** per turn.',
  },
  {
    // Aimed Shout: Graverobber's two-step death (the Echo, the departure and any Rise get their beat), then a
    // Discover at the tavern tier. In combat: a random Undead, no destroy (see the header).
    id: 'u3_cagebreaker',
    name: 'Cage Breaker',
    tribe: 'undead',
    tier: 4,
    attack: 4,
    health: 6,
    keywords: [],
    target: 'friendly',
    targetNotSelf: true, // owner 2026-09-18: never itself (now the rule for EVERY aimed Shout — see the reducer)
    effects: [{ on: 'onPlay', do: 'battlecryDestroyForDiscover', params: { tribe: 'undead' } }],
    text: '**Shout:** destroy a friendly **Undead** to Discover an **Undead**.',
    goldenText: '**Shout:** destroy a friendly **Undead** to Discover an **Undead**, twice.',
  },
  {
    // The Rise watcher that grows itself. `onRise` is side-guarded; the riser may be Revenant.
    id: 'u3_revenant',
    name: 'Revenant',
    tribe: 'undead',
    tier: 5,
    attack: 5,
    health: 7,
    keywords: [],
    effects: [{ on: 'onRise', do: 'onRiseBuffSelfWard', params: { attack: 7, health: 7 } }],
    text: 'After a friendly minion **Rises**, gain **Ward** and **+7/+7**.',
    goldenText: 'After a friendly minion **Rises**, gain **Ward** and **+14/+14**.',
  },
  {
    // The Rise watcher that grows everyone — board and HAND (R-HAND-02's first card). Text fixed from the
    // sheet's "a minion" to "a friendly minion" (owner 2026-09-09).
    id: 'u3_risingtide',
    name: 'Rising Tide',
    tribe: 'undead',
    tribe2: 'spirit', // owner 2026-09-09: an Undead / Spirit
    tier: 5,
    attack: 8,
    health: 2,
    keywords: [],
    effects: [{ on: 'onRise', do: 'onRiseBuffBoardAndHand', params: { attack: 3, health: 4 } }],
    text: 'When a friendly minion **Rises**, give your minions on board and in hand **+3/+4**.',
    goldenText: 'When a friendly minion **Rises**, give your minions on board and in hand **+6/+8**.',
  },
  {
    // Cratering Hulk's overflow half, any tribe, permanent in both phases (combat: an Engrave-style carry-back).
    id: 'u3_squatimus',
    name: 'Squatimus',
    tribe: 'undead',
    tier: 5,
    attack: 5,
    health: 8,
    keywords: [],
    effects: [{ on: 'summonOverflow', do: 'overflowBuffAllPermanent', params: { attack: 3, health: 4 } }],
    text: '**Overflow:** give your minions **+3/+4** permanently.',
    goldenText: '**Overflow:** give your minions **+6/+8** permanently.',
  },
  {
    // Summons a real Spear Warden (the set-1 card, base 3/2 + its Aura), Footman Captain's factory.
    id: 'u3_rodrick',
    name: 'Warden Rodrick',
    tribe: 'undead',
    tier: 5,
    attack: 4,
    health: 7,
    keywords: ['R'], // owner 2026-09-09: Rise in addition to the Echo
    effects: [{ on: 'onDeath', do: 'deathrattleSummon', params: { tokenId: 'knit' } }],
    text: '**Rise. Echo:** summon a **Spear Warden**.',
    goldenText: '**Rise. Echo:** summon **2 Spear Wardens**.',
  },
  {
    // Watcher's Lantern body behind the shared Avenge window: every 3 friendly deaths, +3 Undead Aura for the run.
    id: 'u3_hierophant',
    name: 'Wick Mortis', // 'Soul-Lantern Hierophant' until 2026-09-14 (owner rename handoff; id + art unchanged)
    tribe: 'undead',
    tier: 6,
    attack: 6,
    health: 9,
    keywords: [],
    effects: [{ on: 'avenge', do: 'avengeCastTribeAttack', params: { count: 3, tribe: 'undead', amount: 3, spellId: 'lanternofsouls' } }],
    // Names the spell and stops (owner ruling 2026-09-09, R-TEXT-01): the spell's hover preview carries the value.
    text: '**Avenge (3):** cast **Lantern of Souls**.',
    goldenText: '**Avenge (3):** cast **Lantern of Souls** twice.',
  },
  {
    // SKELETON (Set 3 batch 2, 2026-09-16) — the 1/1 Undead token Rune of the Endless March summons after a
    // friendly Undead Rises. `token: true`: never drawn, never pooled; it resolves through `CARD_INDEX` in both
    // phases like every other summoned token.
    id: 'u3_skeleton',
    name: 'Skeleton',
    tribe: 'undead',
    tier: 1,
    attack: 1,
    health: 1,
    keywords: [],
    effects: [],
    token: true,
    text: '',
  },
  {
    // BICYCLE BEN (owner handoff 2026-09-18). Flowing Monk's trigger, Noggin's target: a summon that does not fit →
    // ONE random OTHER friendly Undead +2/+2 (+1/+1 until the owner's planner 2026-12-28), and the grant improves by +2/+2 for every Undead PLAYED this turn (so it
    // pays 2(1+N)/2(1+N); gilded ×2). Both phases off the shared `summonOverflow` watcher; permanent in
    // both (owner 2026-12-24, R-BOB-PERMANENT-01). The turn's Undead-played count reaches combat through the per-tribe
    // `tribesPlayed` side channel. No art yet — falls back to the tribe sprite.
    id: 'u3_bicyclebob',
    name: 'Bicycle Bob',
    tribe: 'undead',
    tier: 3, // 4 → 3 at 3/9 → 3/7 (owner balance ask 2026-10-22)
    attack: 3,
    health: 7,
    keywords: [],
    effects: [{ on: 'summonOverflow', do: 'overflowBuffRandomTribePerPlayed', params: { tribe: 'undead', attack: 2, health: 2 } }],
    text: '**Overflow:** give a random **Undead +2/+2** permanently. Improves for every Undead played this turn.',
    goldenText: '**Overflow:** give a random **Undead +4/+4** permanently. Improves for every Undead played this turn.',
  },
  {
    // ENDING (owner 2026-10-23), T7 Summit Undead 1/1: "When you Overflow a minion, give your Undead Aura +4 Health."
    // Squatimus' / Bicycle Bob's `summonOverflow` watcher, Lantern of Souls' channel (`grantUndeadAura`): the run-wide
    // Undead Aura, raised in BOTH phases. In the shop the aura is the run channel the board already reads; in combat
    // the living Undead feel it now and the gain carries home at settle (the Lantern / Wick Mortis ritual), so the
    // Aura is permanent from either phase. Not a spell, so spell power does not fold in. Gilded: +8 Health.
    id: 'u3_ending',
    name: 'Ending',
    tribe: 'undead',
    tier: 7,
    attack: 1,
    health: 1,
    keywords: [],
    effects: [{ on: 'summonOverflow', do: 'overflowGrowUndeadAura', params: { attack: 0, health: 4 } }],
    text: 'When you **Overflow** a minion, give your **Undead Aura** **+4 Health**.',
    goldenText: 'When you **Overflow** a minion, give your **Undead Aura** **+8 Health**.',
  },
];
