# Fibbsy, Tiff, Runesmith, Guardian, Harlan and Odelle return with Ancients

Owner, 2026-12-29: "made changes - bake these then build the heroes that have 6/6", after marking the Ancient ideas of the archived heroes.

- 36 pairings in `ANCIENT_PAIRINGS`. Effects that count deaths work in the Shop and in combat, and Starts of Combat replay in the Shop where Combat Prowess does.
- Fibbsy, Tiff, Harlan and Odelle lose `wip`; all six leave `HEROES_WITHOUT_ANCIENTS`. No live hero is unpaired now, so `ancientsUnpairedArchive.test.ts` takes two heroes' pairings away for its cases.
- Fibbsy is tied to Kobolds, as Tiff is to Dragons ("tribe specific heroes and can only be offered in locations with those tribes active"). Generated rival seats still ignore this gate, for Flint too.
- Ruling: no Ancient grants a Runeforge visit ("we need to ground these in the laws of the game"). Runesmith and Guardian scale with the runes owned instead.
- `takeOfferToHand` (recruit.ts) is the one way Harlan takes a Shop card: Buyout and his Time Ancient share it. Neither is a buy.
- New combat mods: `ancientSocEcho`, `ancientSocLeftmost`, `ancientWardAvenge`. New hand lock: `lockedUntilEpicRune` (Guardian x Genesis).

## Buyout looks like a Refresh

Owner: "Make sure Harlan's hero power shows a normal shop refresh animation too", and for his Bonds Ancient "copy the helpful refreshes
animation but fire it from his hero power". The button is in the StatusBar and the row in Recruit, so `buyoutRefreshFx.ts` joins them: the
power fires inside `dealRefresh`, and `sendThreads` takes a source element.

## Progression

Four heroes join `ACHIEVEMENT_HEROES` (50 heroes, +24 achievements, +3,800 XP). Title names are placeholders for the owner:
Fibbsy "Gem Dealer", Tiff "Wyrmcaller", Harlan "Hostile Takeover", Odelle "Curator". The live catalog gets them from the code's own sync at the
release; `schema.sql` and the hero titles migration only carry the same rows.

The seeded Versus deals move, as they do for every returning hero. Rooms store their deal, so running matches are unaffected.
