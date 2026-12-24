# Night Watch covers every Spear Warden in the fight (2026-12-24)

Owner: the rune should say "Your Spear Wardens gain Rise in combat", so Wardens summoned from other sources have Rise too.

- It gave Rise once, at Start of Combat, so a Warden summoned later never had it.
- Now `nightWatchRise` (`simulate.ts`) runs where a body lands: `summonMinion` and `landResummon`. The Wardens already standing
  still get theirs on the opening beat. A Rise or Rebirth return uses neither path, so a risen Warden never gets it back.
- "Start of Combat" left the text, so Twilight no longer repeats it and Combat Prowess no longer replays it in the Shop (where it
  gave Rise permanently). That is a builder reading.
- Season 1 only. The Set 3 rune of the same name is a different effect and is unchanged.
