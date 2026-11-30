# 2026-11-30 — Ricochet, a new combat keyword (Pit Lord)

Owner: *"i want a new type of keyword - collateral damage -> half of this minion's damage is also dealt to 2 random
enemy minions. give pitlord collateral damage instead of cleave, adn make an animation for this effect as it'll be
re-used."* Renamed twice the same day: *"call the keyword Quake instead of collateral damage"*, then *"let's try
ricochet"*. Rule **R-RICOCHET-01** (keywords domain); GAME-RULES "Ricochet".

## Rules as built

Badge `RC`, glossary "When this attacks, half its damage is also dealt to 2 random other enemy minions." When the
minion attacks (each swing), half the swing's damage to its target (Attack x Crit), rounded up, also hits 2 distinct
random enemy minions still standing, never the target, never the hero, on the fight's seeded stream (consumed only
when a Ricochet body swings, so every other fight is byte-identical). Ordinary damage dealt by the attacker: Ward
absorbs, no retaliation, Execute rides it like Cleave's splash, kills are the attacker's. Builder readings the owner has
not confirmed are listed on the rule.

## Engine

`simulate.ts`, inside the clash: the hits apply in PHASE 1 after the main hit and the retaliation, under one wave tag
(Demon-damage reactions queued and flushed with it, the `sourcedVolley` shape), each stamped `key: 'kw:ricochet:hit'` +
`srcCard` (`tagRicochetHit`, presentation only). Their deaths are spliced into the clash's victims where Cleave's sit
(splash victims, target, attacker). A body already in the clash (a Cleave neighbour) keeps one death entry.
Registered in: the `Keyword` union, the zod schema, the gauntlet keyword set, the Doc Bot lexicon and keyword
contracts, `ENGRAVE_KEEPS_KEYWORDS`, the fuzz keyword list, bot scoring (valued like Cleave), the glossary, the float /
prompt / editor / quest-text labels, the rules wiki (two answers). Not in any grant pool.

## Name collisions checked

- **Quake** (the intermediate name): the Quake hero attack (`attack_quake`, `heroQuake/`, the `quake` attack-style audio
  key). Nothing of the keyword uses the word now.
- **Ricochet**: the Glass hero attack has a `ricochet` cause (`GLASS_CAUSES`) and the Coin Flick describes ricochets.
  No card, rune, keyword, sfx or art key is named Ricochet, and no card text says it, so the glossary pill (capitalised
  word match) lights only on Pit Lord and Sparky. The keyword's code ids are `RC`, `kw:ricochet:hit`, `ricochetFx/`,
  `ricochetHits`: no overlap with the Glass cause id.

## Presentation

The splash is its own beat right after the impact (the wave tag makes it a moment). `useCombatReplay` launches the
bounce on the beat that carries the main hit (looking ahead past an on-damaged reaction to the splash beat) and holds
the splash beat for what is left of the flight (`ricochetLeadMs`, replacing the base hold), so each number pops as its
fragment lands. The stock hit burst is kept off the splash targets (`score.ts`). Each target is a source-attributed
consequence (`ricochetHitsIn`: source = attacker, origin = the swing's target).

`ricochetFx/` (scene, textures, config, runner): stone chips painted once on a canvas (the Quake rock recipe at chip
size) and the Blast's light textures, tinted with the attacker's tribe light (`questPalette`, Demon violet for Pit
Lord). Layers: the kick (an additive flash and chips knocked off the struck face, 0 to 130 ms); per fragment, a
white-hot glance streak leaving the target, then a ballistic arc (fast off the bounce, a true parabola up the screen)
with a normal-blend chip under a tight additive glow, a motion streak, two smaller chips riding beside it and a glowing
trail; the landing (a small flash in the upper portrait, a faint bloom, a ring under the card, sparks and chips thrown
up and out). Timing at 1x from contact: leave at 40 ms and 70 ms, land at 245 ms and 275 ms, numbers at about 285 ms,
everything gone by 575 ms. Sound: one `sfx.hit` (the smack family) per landing that dealt damage. Pooled scenes built
at boot (`warmRicochetFx`), nothing allocated per frame, no filters, cleared on a seek / Skip / End Combat.

Captures (deterministic 60 fps, every frame): `.local/ricochet/` (outside the repo), scenes `mine-3`, `mine-1`,
`mine-kill`, `enemy`. Two fix rounds: (1) the launch waited for the beat before the splash, which a target's
on-damaged reaction pushed 180 ms late, and the fragments were too small to read; (2) the arc was too tall and the
landing flash too strong.

## Tests

`packages/core/src/combat/ricochet.test.ts` (amount, distinct seeded targets, target and hero excluded, 0 and 1 others,
Ward, splash deaths and their Echo in Cleave order, the wave beat, both sides, with Cleave, Pit Lord's data);
`packages/ui/src/choreo/ricochetBeat.test.ts` (own beat after the impact, each target attributed, the hold);
`cascadesDemonsDragons.test.ts` updated (Pit Lord brings Ricochet, not Cleave).
