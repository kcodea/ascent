import type { CardDef } from '@game/core';

/**
 * CASCADES, BEASTS (owner design 2026-11-29; built as "the Outskirts 32" and moved to Cascades the same day).
 * Ten new Beasts plus the two cards they hand out (Griff, Kong). A list of its own, APPENDED last in
 * `sets.ts`, so no earlier Cascades position moves. None has art yet. Stats and numbers are the owner's placeholders.
 * The four Equipment are in `content/equipment.ts` (Treat Bag, Leash, Culling Knife, Call of the Wild); the
 * cross-phase effect bodies are in `core/src/effects/cascadesBeasts.ts`.
 */
export const SET5_BEASTS: CardDef[] = [
  {
    // "When you summon a Beast": a Beast played or summoned in the Shop, or summoned in a fight (a hand-summon, a
    // Rise or Rebirth return included). Never its own arrival. Permanent in both phases (the combat gain carries back).
    id: 'b2_cluck',
    name: 'Cluck',
    tribe: 'beast',
    tier: 1,
    attack: 1,
    health: 1, // owner balance 2026-12-11 (was 1/2)
    keywords: [],
    effects: [{ on: 'onSummon', do: 'onSummonTribeGainSelf', params: { tribe: 'beast', attack: 1, health: 1 } }],
    text: 'When you summon a **Beast**, gain **+1/+1** permanently.',
    goldenText: 'When you summon a **Beast**, gain **+2/+2** permanently.',
  },
  {
    // OWNER BALANCE 2026-12-11: "rally: give a Beast in hand +2/+2 for every Beast you played this turn", permanent (it
    // was: the minion to the right, +1/+2 for every Beast played this game). One random Beast in your hand takes the
    // whole lump; its own play counts when it was played this turn. The live lump is folded into the text (`warColtText`).
    id: 'b2_warcolt',
    name: 'War Colt',
    tribe: 'beast',
    tier: 3,
    attack: 3,
    health: 4,
    keywords: ['RL'],
    effects: [{ on: 'onAttack', do: 'rallyBuffHandTribePerTribePlayedTurn', params: { tribe: 'beast', attack: 2, health: 2 } }],
    text: '**Rally:** give a **Beast** in your hand **+2/+2** permanently for every **Beast** you played this turn.',
    goldenText: '**Rally:** give a **Beast** in your hand **+4/+4** permanently for every **Beast** you played this turn.',
  },
  {
    // Equip minion: Treat Bag (1 Gold), aimed at a friendly Beast. One +4/+3, then one more for every Beast played
    // this turn (the "give. Repeat for every" shape: separate instances). The live repeat count rides the text.
    id: 'b2_fetch',
    name: 'Fetch',
    tribe: 'beast',
    tier: 3,
    attack: 3,
    health: 3,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'treat_bag' } }],
    text: '**Equip Treat Bag (1):** give a friendly **Beast** **+4/+3**. Repeat for every **Beast** you played this turn.',
    goldenText: '**Equip Treat Bag (1):** give a friendly **Beast** **+8/+6**. Repeat for every **Beast** you played this turn.',
  },
  {
    // QUEST (minion keyword): Beasts summoned on your side in combat. Reward: a Discover of Tier 5 and Tier 6 Beasts,
    // whatever your Shop tier (owner balance 2026-12-10, was exactly Tier 6). Gilded: two. 12 Beasts since 2026-12-11 (was 15).
    id: 'b2_packmother',
    name: 'Pack Mother',
    tribe: 'beast',
    tier: 3,
    attack: 3,
    health: 4,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'summonCombat', tribe: 'beast', count: 12 }, reward: { kind: 'discover', tier: 6, minTier: 5, tribe: 'beast' } },
    text: '**Quest:** summon **12** Beasts in combat. **Reward:** **Discover** a **Beast** from **Tier 5 or 6**.',
    goldenText: '**Quest:** summon **12** Beasts in combat. **Reward:** **Discover 2 Beasts** from **Tier 5 or 6**.',
  },
  {
    // QUEST: play 7 Beasts (owner balance 2026-12-11, was 6). The reward is a NEW CARD in hand, Griff (below), not a transformation. A Gilded Hibernator
    // gives ONE Gilded Griff (the Quest engine's card rule, owner 2026-11-29).
    id: 'b2_hibernator',
    name: 'Hibernator',
    tribe: 'beast',
    tier: 4,
    attack: 3,
    health: 3,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'play', tribe: 'beast', count: 7 }, reward: { kind: 'card', cardId: 'b2_griff' } },
    text: '**Quest:** play **7** Beasts. **Reward:** get **Griff**.',
    goldenText: '**Quest:** play **7** Beasts. **Reward:** get a **Gilded Griff**.',
  },
  {
    // Equip minion: Leash (3 Gold since 2026-12-11, was 2), aimed at a friendly Beast: it returns to your hand, whole, and gains +3/+3 there.
    id: 'b2_houndmaster',
    name: 'Houndmaster',
    tribe: 'beast',
    tier: 4,
    attack: 4,
    health: 4,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'leash' } }],
    text: '**Equip Leash (1):** return another friendly non-Gilded **Beast** to your hand. It gains **+3/+3**.',
    goldenText: '**Equip Leash (1):** return another friendly non-Gilded **Beast** to your hand. It gains **+6/+6**.',
  },
  {
    // OWNER BALANCE 2026-12-15: a RANDOM other friendly Beast takes the stats (never this Umbra, R-TARGET-03). The lines below are history.
    // Equip minion: Culling Knife (3 Gold), ONE aim: a friendly NON-Beast to destroy. Umbra itself takes its stats
    // (owner balance 2026-12-10; was: destroy a Beast, a random other minion takes the stats). The destroy is a real
    // Shop death (its Echo fires, death watchers hear it, a Rise or Rebirth body returns).
    id: 'b2_packelder',
    name: 'Umbra',
    tribe: 'beast',
    tier: 5,
    attack: 5,
    health: 6,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'culling_knife' } }],
    text: '**Equip Culling Knife (3):** destroy a friendly non-**Beast** and give its stats to a random **Beast**.',
    goldenText: '**Equip Culling Knife (3):** destroy a friendly non-**Beast** and give **double** its stats to a random **Beast**.',
  },
  {
    // Equip minion: Call of the Wild (2 Gold): a Beast Discover at or below your Shop tier (owner balance 2026-12-10;
    // was 3 Gold for exactly Tier 6 Beasts).
    id: 'b2_beastmaster',
    name: 'Beastmaster',
    tribe: 'beast',
    tier: 5, // owner balance 2026-12-15 (was Tier 6)
    attack: 6,
    health: 7,
    keywords: [],
    effects: [{ on: 'equip', do: 'grantEquipment', params: { equipmentId: 'call_of_the_wild' } }],
    text: '**Equip Call of the Wild (2):** **Discover** a **Beast**.',
    goldenText: '**Equip Call of the Wild (2):** **Discover 2 Beasts**.',
  },
  {
    // QUEST: Rally triggers on your side, every fire, Shop and combat. Reward: it becomes Kong (an evolve: the body,
    // its stats, buffs and Gilding stay; Kong's keywords and Rally are added), mid-fight too.
    id: 'b2_silverback',
    name: 'Silverback',
    tribe: 'beast',
    tier: 6,
    attack: 7,
    health: 9,
    keywords: [],
    effects: [],
    quest: { goal: { kind: 'rally', count: 8 }, reward: { kind: 'evolve', into: 'b2_kong' } }, // 8 since 2026-12-11 (was 10)
    text: '**Quest:** trigger **8 Rallies**. **Reward:** **Evolve** into **Kong**.',
    goldenText: '**Quest:** trigger **8 Rallies**. **Reward:** **Evolve** into **Kong**.',
  },
  {
    // "After a friendly Beast attacks" (this one included): once the swing has resolved, every living friendly Beast
    // gains +5/+6 (owner balance 2026-12-11, was +4/+6). Combat-only in a fight; a Shop Rally pays it permanently, like every Shop buff.
    id: 'b2_bloodmoon',
    name: 'Bloodmoon',
    tribe: 'beast',
    tier: 7,
    attack: 10,
    health: 8,
    keywords: [],
    effects: [{ on: 'onAttack', do: 'afterTribeAttackBuffTribe', params: { tribe: 'beast', attack: 5, health: 6 } }],
    text: 'After a friendly **Beast** attacks, give your **Beasts** **+5/+6**.',
    goldenText: 'After a friendly **Beast** attacks, give your **Beasts** **+10/+12**.',
  },

  // ── The cards those hand out. `token: true`: they resolve by id but are never sold, Discovered or rolled. ──
  {
    // GRIFF: Hibernator's Quest reward and the Griff's Nest rune's grant. It works FROM THE HAND: while it is in your
    // hand, a friendly Beast dying in combat summons a copy of it (the Spirit hand-summon: the card stays in hand and
    // keeps its hand buffs; the copy is a real Beast summon). Once per combat; Griff's Nest makes it twice. Played to
    // the board it is a 3/3. `passive`: the marker is read at combat's death site, never dispatched.
    // ENGRAVED (owner 2026-12-04, R-GRIFF-ENGRAVED-01): on the board it keeps its combat gains like any Engraved minion;
    // a copy summoned from the hand carries the gains it kept home to the Griff in hand. The printed "(Once per combat)"
    // reads "(Twice per combat)" under Griff's Nest, from the engine's own cap (`handSummonOnDeathCap`, R-GRIFF-TEXT-01).
    // Gilded changes nothing but the stats: the copy is Gilded, the cap is the same.
    // A DIFFERENT Beast (owner 2026-12-11, R-GRIFF-DIFFERENT-01): `different` makes a dying Griff (a copy from the hand or
    // one played to the board) never summon a Griff, so Griffs do not trigger themselves.
    id: 'b2_griff',
    name: 'Griff',
    tribe: 'beast',
    tier: 4,
    attack: 3,
    health: 3,
    // NOT ENGRAVED since 2026-12-10 (owner: "Remove engraved from Griff"). The keyword it had from 2026-12-04 is gone, so
    // neither a board Griff nor a hand copy keeps its combat gains. The engine's Engraved hand-copy carry-back stays.
    keywords: [],
    token: true,
    effects: [{ on: 'passive', do: 'handSummonOnTribeDeath', params: { tribe: 'beast', perCombat: 1, different: 1, goldenStatMult: 2 } }],
    text: 'When a different friendly **Beast** dies in combat, summon this from hand. (Once per combat)',
    // Owner balance 2026-12-15: "when griff is tripled it should say 'summon this from hand with double stats'".
    goldenText: 'When a different friendly **Beast** dies in combat, summon this from hand with double stats. (Once per combat)',
  },
  {
    // KONG: Silverback's evolved form. Flurry (`W`) and Cleave (`C`) are added to the body by the evolve. The Rally
    // lands on the right-most living friendly Beast, Kong itself when it is the one.
    id: 'b2_kong',
    name: 'Kong',
    tribe: 'beast',
    tier: 6,
    attack: 7,
    health: 9,
    keywords: ['W', 'C', 'RL'],
    token: true,
    effects: [{ on: 'onAttack', do: 'rallyBuffRightmostTribe', params: { tribe: 'beast', attack: 8, health: 8 } }],
    text: '**Flurry. Cleave. Rally:** give your right-most **Beast** **+8/+8**.',
    goldenText: '**Flurry. Cleave. Rally:** give your right-most **Beast** **+16/+16**.',
  },
];
