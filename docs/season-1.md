# Season 1 (Set 6): what it is and what is left

**Status: developers only.** `set6` has `enabled: false`, so no player game uses it. Cascades (`set5`) stays the live set.
Play it from Practice's dev-only Locations row. Source of the design: the owner's Location Builder board (last baked in 2026-12-22).

## How it is built

- It starts from Cascades (`inherits: 'set5'`), drops 22 minions, brings in 15 cards from other sets, and adds 42 new objects
  (one of them, Black Ice, only comes from Revenant's Evolve). Six tribes; a run draws five.
- **A changed card is a fork.** It is a copy with the id `s6_<base id>` (`cards/set6/fork.ts`), so the shipped card never
  moves. 78 cards and spells and 28 runes are forks; the new runes are in `runes.set6.ts` `NEW_RUNES`. Code that names a card by id must go through
  `forkBaseId` / `isCardOrFork` (core) or `season1ForkBase` (content): R-S6-FORK-BASE-01.
- The rules it adds to the engine are in `docs/GAME-RULES.md`, "Season 1 (Set 6)".

## Three locations (built 2026-12-22, developers only)

| Set | Location | Tribes | Minions |
|---|---|---|---|
| `set7` | Cascades | Beast, Demon, Dragon, Dwarf, Kobold | 202 |
| `set8` | The Sunken Archive | Beast, Demon, Dragon, Kobold, Undead | 200 |
| `set9` | The Emberforge | Demon, Dragon, Dwarf, Kobold, Undead | 200 |

- Each is its own set over `set6`'s card list (`season1Place` in `sets.ts`), so recorded games, strength, reports and stats
  are kept apart by set id with nothing new on the server. `set6` is only the shared list now. Edit cards there.
- **The roll** (R-SEASON-02): `liveSetFor(seed)` in `runTribes.ts`. Anything that asks where a new game is played must ask it
  with the seed, not `activeSet()`, which is only the first live set.
- **Opponents** (R-SEASON-04): own games, then the newest that fit, then generated. Read-only count on 2026-12-22 of the 543
  games in the Ranked pool (156 Cascades, 387 The Outskirts): 543 fit Cascades, 136 fit The Sunken Archive, 171 fit The Emberforge.

### Going live

1. Apply `supabase/migrations/2027-01-10-borrow-newest.sql`. Safe before launch: nothing calls it until a location is live.
2. In ONE change set `enabled: true` on `set7`, `set8` and `set9` and `enabled: false` on `set5`.
3. The announcer lines, art and sounds of the two new locations are in `docs/locations.md`.

### Giving a location its strength reference

Wait for about 75 complete games there, from several players (Cascades had 74 from 7 players and its last rounds are thin).
Then, for each location on its own:

1. Add it to `STRENGTH_SETS` in `boardStrength.ts` with new version names (`set8-v1`, `set8-rounds-v1`), and load its two
   files in `loadStrengthReference` and `loadRoundSets`.
2. `npm run strength -- refs --set set8` draws the frozen boards from that location's own games.
3. A migration that adds the two names to `strength_ref_current(set)` and `rounds_ref_current(set)`
   (`2027-01-09-strength-per-set.sql` is the pattern; it must be applied first).
4. `npm run strength -- rescore` writes the scores of the games already played. An owner applies both files.

From then on the pool asks for that location's games by the player's medal, with no other change (`setTakesBand`).

## Left to do before it can go live

- Mort's "dies twice" wording and counter (owner's final text pending).
- Squatimus's Overflow picture on the Season 1 card needs a look in a real game.
- The Season 1 Culling Knife can still be fired with no Beast on the board to take the stats: it costs 3 Gold and does nothing.
- Balance pass, recorded opponents for the set, and strength reference files (above).
- Move the draft below into `packages/ui/src/patch-notes/` in the release PR. There is no in-game note until then: a note
  now would describe cards no player can see.

## Draft patch notes (not in the game yet)

### New cards

**Beast**

- **Spinetail** (Tier 3, 3/4, Beast / Demon): **Shout:** deal **1** damage to all of your minions, then give them **+1/+1**.
- **Xavier** (Tier 6, 1/1, Beast): When a friendly **Beast** takes damage, give all friendly and summoned **Beasts** **+3/+2**.
- **Glowhorn** (Tier 6, 9/7, Beast): When a friendly **Beast** attacks, give all friendly and summoned **Beasts** **+6 Attack**.
- **Pupu** (Tier 4, 1/1, Beast): **Equip Poop (1):** give a friendly **Beast** **Taunt** and **Rise** next combat.
- **Phil** (Tier 4, 1/10, Beast): When a friendly **Beast** takes damage, give it **+3/+3**.
- **Two-Tusk** (Tier 6, 8/12, Beast): When this is attacked, summon a **Grim** with **Decoy**.

**Demon**

- **Jorge** (Tier 2, 3/3, Demon): **Rally:** summon an **Imp** and give your **Imps +1/+2** this game.
- **Voxus** (Tier 6, 9/9, Demon / Dragon): **Rally:** cast **Quick Study**.
- **Isaac** (Tier 6, 4/9, Demon): When this is attacked, summon an **Imp** with **Decoy**.
- **Livapool** (Tier 4, 2/8, Demon): **Echo:** give this minion's maximum **Health** to **2** friendly minions.
- **Angie** (Tier 6, 6/14, Demon): When a friendly minion takes damage, give your **Imps +3/+4** this game.
- **Guel-rider** (Tier 5, 2/13, Demon): **Avenge (3):** get a **Staff of Guel**.
- **Stanley** (Tier 2, 3/2, Demon): **Echo:** give minions in the Shop **+2/+2**.

**Dragon**

- **Suulomades** (Tier 6, 7/8, Dragon): Your targeted **spells** cast on **Dragons** from hand cast **an additional** time.
- **Eugie** (Tier 1, 3/2, Dragon / Dwarf): **Quest:** add **7 cards** to your hand. **Reward:** get a random **Shout** minion.

**Dwarf**

- **Charlie** (Tier 5, 6/10, Dwarf): **Charge.** After **4** minions attack, this attacks.

**Kobold**

- **Harry** (Tier 2, 3/1, Kobold): **Ward. Rise. Echo:** cast a **Ruby** on a friendly minion.
- **Danny** (Tier 5, 7/7, Kobold): **Rubies** cast on this cast an additional time.
- **David** (Tier 5, 6/8, Kobold): **Avenge (4):** get a **Facetwright**.
- **Theo** (Tier 6, 4/12, Kobold / Beast): When a friendly minion takes damage, cast a **permanent Ruby** on it and this.
- **Soulminer** (Tier 3, 1/1, Kobold): **Shout:** cast **2 Rubies** on this and transfer **Rubies** from adjacent minions.

**Undead**

- **Husk** (Tier 6, 7/6, Undead): **Avenge (4):** get a random **Undead** minion. **Echo:** summon it from hand.
- **Gulaag** (Tier 4, 1/1, Undead): **Echo:** give your **Undead Aura +2 Attack.** Gives **double** in the Shop.
- **Corporal Krane** (Tier 6, 5/9, Undead): **Rally:** give this minion's **Health** to **2** different friendly minions.
- **Gallows** (Tier 5, 9/6, Undead): **Rally:** also deal this minion's damage to the highest-health enemy.
- **Chelsea Grin** (Tier 1, 1/4, Undead): **Quest:** play **5 Undead** minions. **Reward:** summon **3 Skeletons**.
- **Gipsie** (Tier 6, 8/11, Undead): Whenever you summon an **Undead**, give your minions **+3/+4**.
- **Loxley** (Tier 6, 1/1, Undead): **Overflow:** give your highest-health minion **+10/+10** permanently.
- **Mort** (Tier 5, 3/3, Undead): **Echo:** summon **2 Skeletons**.
- **Waster** (Tier 7, 10/6, Undead): Your **Undead** gain **Health** when they gain **Attack**.
- **Quote** (Tier 5, 5/5, Undead): **Rise. Start of Combat:** give a friendly **Undead** **Rise**.
- **Black Ice** (Tier 4, 5/6, Undead): **Avenge (5):** gain **Ward**. This minion has **Taunt** while **Warded**.

**Neutral**

- **Subject 1** (Tier 7, 1/10, Neutral): **Charge.** This minion only gains stats when adjacent minions do.
- **Symphony** (Tier 3, 3/3, Neutral): **Shout:** give **3** minions of different types **+2/+2**. Improves for every **Symphony** played this game.
- **Shelly Shields** (Tier 6, 12/2, Neutral): **Taunt.** When this minion takes damage, deal it to a random enemy. **(Once per combat)**

**Spells**

- **Bloodletting** (Tier 6, 1 Gold): Deal **1** damage to your minions, then give them **+2/+2**.
- **Engrave** (Tier 6, 4 Gold): **Engrave** a friendly minion for the next combat.

**Only from their rune**

- **Everything** (Tier 5, 6/6, All types): **Equip Disperse (3):** give a friendly minion this minion's stats.
- **Elder Shrieker** (Tier 5, 8/8, Dragon): **Equip Shriek (3):** trigger your **End of Turn** effects.
- **Wick** (Tier 5, 1/1, Neutral): **Start of Combat:** become an exact copy of the minion to the left of this.
- **N-Gin 1** (Tier 5, 8/8, Neutral): **Start of Combat:** gain the stats of adjacent minions.
- **Recycler** (Tier 3, 2/3, Dragon / Spirit): When you **Sell** a **Tier 2** minion, get a random minion from **Tier 1**.

### Changed cards

- **Sailsey:** 3/1 to 1/4. Now reads: When you **Sell** a minion, give your **Dwarves +1/+2**.
- **Piggy:** Now reads: **Quest:** **Sell 5** minions. **Reward:** **+1 max Gold**.
- **Pourman:** Now reads: **Equip Pourman's Keg (1):** get a random **Dwarven Ale**.
- **Brunni:** 3/2 to 5/2.
- **Pluck:** Tier 3 to 2. Now reads: **Quest:** spend **30 Gold**. **Reward:** **Discover** a **Tier 5 Dwarf**.
- **Wardkeeper:** 6/4 to 6/2.
- **Blade Thrower:** Tier 4 to 3, 6/5 to 4/4.
- **Rushing Soldier:** Renamed from Charging Soldier.
- **Anvilshade:** Now reads: **Echo:** summon a **Rushing Soldier** that gains this minion's **Attack** and attacks immediately.
- **Champion Inu:** Tier 5 to 4, 6/8 to 6/5. Now reads: After you cast a **Dwarven Ale**, give your **Dwarves +2/+3**.
- **Chef Gary Toast:** Now reads: Whenever you play a **Dwarf**, give your minions **+2/+3**.
- **Dwarf King, Brill:** Tier 6 to 7, 5/8 to 8/10.
- **Valyou:** Now reads: When you **Sell** a minion, gain **+3/+3**. Every **3** triggers also grants **1 Gold**.
- **Tankerchief:** Tier 7 to 6, 8/14 to 5/11.
- **Spark:** 2/1 to 2/2.
- **Sparkscale:** Tier 2 to 3, 1/2 to 2/4.
- **Chorus Drake:** Tier 3 to 2, 3/4 to 2/3.
- **Earthbreaker:** 4/3 to 4/2.
- **Picky Dragon:** Now Dragon / Beast.
- **Flamebeat Drake:** Tier 5 to 4.
- **Sunscale:** Tier 6 to 5.
- **Smolder:** Renamed from Suulo.
- **Vellum:** Now reads: **Equip Royal Edict (1):** Improve your **Shop spells** by **+3/+3**. Your next **Shop spell** this turn casts twice.
- **Bob Blart:** Now reads: **End of Turn:** **Consume** the **highest-Health** minion in the Shop.
- **Brood Matron:** 3/3 to 3/4.
- **Contract Butcher:** Tier 3 to 2. Now reads: **Shout:** give minions in the Shop **+2/+3**.
- **Demon Horse:** Now reads: **Rally:** give minions in the Shop **+3/+3**.
- **Moshmellows:** Now reads: **Quest:** summon **6 Demons**. **Reward:** give minions in the Shop **+7/+7**.
- **Enigma:** Now reads: When you **Consume** a minion, give minions in the Shop **+3/+4** for this turn.
- **Sparky:** 5/6 to 5/7.
- **Gemling:** Now reads: **End of Turn:** give your **Rubies +1/+1** and cast **Veinstorm**.
- **Livewire:** Tier 5 to 6, now Kobold / Dragon. Now reads: Whenever you cast a **Shop spell**, cast a **Ruby** on this and 2 other random minions.
- **Prospector:** Now reads: **Shout:** get **2 Rubies**.
- **Rookie:** 1/3 to 2/3. Now reads: **Quest:** get **4 Rubies**. **Reward:** **Discover** a **Tier 3 Kobold**.
- **Paragon:** Now reads: Whenever you trigger a **Rally**, give a friendly minion of each type **+2/+2** permanently and improve this.
- **Fatecarver:** Now reads: When you cast a **Shop spell**, give a friendly minion of each type **+4/+4**. Improves with **Spell Power**.
- **Grand Architect:** Now reads: Your **Equipment** gains an additional charge, and is **free**.
- **Uron:** Now reads: Your **Rallies** and **Start of Combats** trigger an additional time.
- **Umbra:** Now reads: **Equip Culling Knife (3):** destroy a friendly non-**Beast** and give its stats to your left-most **Beast**.
- **Silverback:** Now reads: When you trigger **5 Rallies**, **Evolve** into **Kong**.
- **Bloodmoon:** Now reads: After a friendly **Beast** attacks, deal **1** damage to your minions and give them **+4/+4**.
- **Kennelmaster:** Now reads: When you summon a **Beast**, give it **+2 Attack**. **Avenge (3):** Improve this.
- **Runic Beetle:** Now reads: **Choose One:** give a friendly **Beast** **Rise** and **+2/+1**, or **Flurry** and **+3 Health**.
- **Dawnclaw:** Tier 4 to 3.
- **Grim:** Tier 4 to 5. Now reads: **Echo:** give all friendly and summoned **Beasts** **+3/+3**. Improves for every **Grim** killed this game.
- **Deathswarmer:** 0/3 to 1/3.
- **Rising Pup:** Now Undead / Beast.
- **Soulsman:** Tier 3 to 4, 2/5 to 3/7.
- **Deathsayer:** Tier 4 to 3, 3/5 to 3/4. Now reads: **Rally:** trigger your left-most **Shout**.
- **EMS:** Tier 4 to 3. Now reads: **Equip Deathfibrillator (2):** give a target **Undead** **Rise**, then destroy it.
- **Robinson:** 5/7 to 5/6. Now reads: **Equip Coffin Flop (2):** **Discover** an **Undead** minion.
- **Squatimus:** Now reads: **Overflow:** give your minions **+3/+3** permanently.
- **Keeper Rodrick:** Renamed from Warden Rodrick.
- **Revenant:** Tier 5 to 4, 5/7 to 5/6. Now reads: When you summon **10 Undead** minions in combat, **Evolve** into **Black Ice**.
- **Overflowing Crypt:** Now reads: **Start of Combat:** summon **3 Skeletons**.
- **Lasso:** Tier 3 to 2. Now reads: Steal a random minion from the Shop.
- **Patch Job:** Now reads: Give a minion **+2/+2**, plus **+2/+2** for every **3 Gold** spent this turn.
- **Rallying Offensive:** Tier 3 to 5.
- **Shatter:** Tier 3 to 2.
- **Tune-Up:** Tier 3 to 2.
- **Front to Back:** Tier 4 to 3.
- **Hoardflame:** Tier 4 to 2. Now reads: Give a minion **+3/+3**, plus **+3/+3** for each **Dragon** you played this turn.
- **Pocket Change:** Tier 4 to 3.
- **Second Draft:** Tier 4 to 5.
- **Corpse Board:** Tier 5 to 4. Now reads: **Discover** an **Echo** minion.
- **Gamble:** Tier 5 to 4.
- **Perfect Vision:** Tier 5 to 4.
- **Sigil of Kinship:** Tier 5 to 6.
- **Strange Revision:** Tier 5 to 4.
- **Elevation Ritual:** Cost 2 to 1 Gold.
- **Facetwright:** Tier 3 to 2.
- **Veinstorm:** Tier 4 to 3.
- **Ruby Transfer:** Tier 5 to 4.
- **Growth:** Tier 2 to 1.
- **Apples:** Now reads: **Choose One:** give minions in the Shop **+2/+3**, or **2** random friendly minions **+1/+2**.
- **Bulwark:** Now reads: Give a minion **+1 Health** and **Taunt**.
- **Mend:** Tier 2 to 3.
- **Refreshing Texts:** Tier 2 to 1.

### Changed runes

- **Display Case:** Get a **Contract Butcher**. Repeat at **Start of Turn**. They buff your minions, too.
- **Seller's Market:** gives **+4/+4** instead of +6/+8.
- **Attacking Gems:** cost 3 to 4 Gold.
- **Conductor:** cost 3 to 4 Gold.
- **Unbroken Vein:** cost 4 to 5 Gold.
- **Food Chain** and **Pack Tactics:** cost 4 to 3 Gold.
- **Shared Pour:** cost 2 to 1 Gold.
- **Overflow:** cost 3 to 5 Gold.
- **Twilight:** cost 3 to 2 Gold.
- **Deep Pockets:** get a random **Dwarf** for every **10 Gold** spent, with no limit per turn.
- **High King:** gives a **Dwarf King, Brill** and nothing else.
- **Echoed Arrival:** the first **Echo** minion you play each turn triggers its **Echo**.
- **Golden Handshake:** when you **Gild** a minion, give your minions **+3/+2** and improve this.
- **Bastion:** your 2 left-most minions gain **Ward** at the start of combat, or **Resilient Ward** if they already have one.
- **Bulwark Line:** when a friendly minion loses **Ward**, give another one **Ward**, up to 3 times a combat.
- **Warm-Up:** your minions have **Rally:** gain **1 Gold** next turn.
- **Grave Tithe:** gain **1 Gold** next turn each time a friendly minion **Rises**.
- **Gravedigger:** gives **+3/+4**.
- **Night Watch:** costs 2 Gold. Your **Spear Wardens** gain **Rise** at the start of combat.
- **Requiem:** no longer has a limit.
- **Second Wind:** each **Rise** gives your minions **+3/+2** permanently.
- **Trade-In:** after you sell 3 minions in a turn, your next card is free.
- **Open Appetite:** 2 Gold.
- **Five Banners:** 2 Gold. Now reads: **End of Turn:** give a minion of **each type +5/+5**.
- **Strange Caravan:** Now reads: **End of Turn:** get a random minion from a type you **do not control**.

### New runes

- **Aggressive** (2 Gold): when a friendly **Beast** attacks, deal **1** damage to it and give it **+3/+3**, twice.
- **Armored Hide** (2 Gold): when a friendly **Beast** takes damage, give it **+2/+2**.
- **Fated** (3 Gold): when you cast a **Shop spell**, give a friendly minion of each type **+2/+3**.
- **Horned Up** (1 Gold, Epic): when a friendly **Beast** attacks, give your **Beasts** **+3 Attack**.
- **Discoverability** (2 Gold, Epic): **Discover** a **Shop spell**. **Shop spells** you **Discover** cast twice.
- **Smart Refreshes** (1 Gold, Epic): your **Refreshes** are occasionally helpful. 1 in 4, and the 6th is certain. A helpful one makes a triple, copies your board, fills the Shop with your main type, minions from the next Tier or **Shout** minions, or gives the whole Shop a bonus. It can also hold a **Tier 7** minion, a minion that only runes give, or a **Gift**.
- **Grim Fate** (3 Gold, Epic): get a **Grim** with **Rise**.
- **Grevlin Incorporated** (5 Gold, Epic): get a **Grevlin & Co.** Yours need **2** sales instead of 3.
- **Insatiability** (6 Gold, Epic): get a **Devour Soul**. Your **Devour Souls** feed one more minion.
- **Everything**, **Elder Shrieker** (Epic, 3 Gold), **Wick**, **N-Gin 1** (Epic, 4 Gold), **Recycler** (Basic, 3 Gold): get that minion.
- **Carved Fate** (Epic, 3 Gold): Get a **Gilded Fatecarver**. It does not grant a **Triple Reward**.
- **S Tier Pot** (Epic, 2 Gold): Get a **Great Pot**. Repeat at **Start of Turn**. They cast **twice** this game.
- **Carnegie Hall** (Epic, 2 Gold): Whenever you buy **3** cards, get a **Symphony**.

### Runes turned on

- Kept from Cascades: Roost, Pawn Ticket, Sharpened, Loose Change, Questie, Sleight of Hand, Bounty Board and Tool Belt.
- 29 Undead runes from The Underbelly (16 Basic, 13 Epic). Its Menagerie, Pallbearer and Haunted Hand stay out: they are Spirit runes.

### Menagerie

- Can be offered in every game, and gives one random minion of each of that game's five tribes. Its text names them. New picture (the owner picked B, the five cards).

### Joining

Gravus, Adeptus, Noggin, Spear Warden, Bicycle Bob, Footman Captain, Mumi, Wolves Den, Cage Breaker, Professor Greg, Sergey, Forsaken Mage, Ending, Kaura L'roft, Lantern of Souls.

### Leaving

Crownvein, Geode Guardian, Storm Chaser, Beggy, Warhorn Captain, Billings, Grimoire, Vicious, Market Tormentor, Soul Defiler, Right Hand Hank, Impossible Todd, Overseer, Derenor, Lapidary, War Colt, Fetch, Houndmaster, Beastmaster, Feast Master, Scrollby, Gilligan.
