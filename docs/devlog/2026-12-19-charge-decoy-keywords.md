# 2026-12-19 — Charge and Decoy keywords, with their combat animations and sounds

Owner design 2026-12-19 ("Keywords + animations"). Rules: R-CHARGE-01, R-DECOY-01
(`packages/rules/src/registry/approved/keywords.ts`). GAME-RULES has a section for each. No live card carries either
keyword yet, so both are dormant until content opts in (first planned cards: Charlie and Isaac's Imp on the Location
Builder board). No patch note: nothing a player can see changed.

## What changed

- **Keyword codes** `CH` (Charge) and `DY` (Decoy) in core's `Keyword` union, the content schema, the gauntlet schema,
  Doc Bot's lexicon and convention questions, the combat fuzzer, the glossary (generic glyphs, no medallion art yet),
  the rules wiki, the keyword name maps (Echo token text, target prompt, quest text, fight recap, Unit Editor) and
  `ENGRAVE_KEEPS_KEYWORDS`. Charge is NOT the old `charge: true` summon param ("attacks immediately"), which is untouched.
- **Charge** (`simulate.ts`, the retaliation in the clash): the hit back from the defender during the Charge minion's
  own swing is `chargeCounterDamage` = half, rounded down. The halved hit (its `dmg`, or the Ward that took it) is keyed
  `kw:charge:halved`; the swing's `attack` event carries `charge: true` for the presentation. Everything else falls out
  of the existing damage rules: a hit of 0 pops no Ward and carries no Execute.
- **Decoy** (`simulate.ts`): a Decoy enters `pendingDecoys[side]` at the one summon-entry chokepoint
  (`summonEntryEffects`, so tokens, hand summons, Reclaims, Rise and Rebirth returns all count; the opening board never
  does). `performAttack` takes the first live, attackable one (`takeDecoy`) for the next un-aimed swing at that side and
  redirects onto it (Taunt or not). If the swing kills it and the attacker stands, `resolveAttack(..., back, true)` makes
  the follow-up: one swing, never Flurried, never redirected. Log: the redirected swing's `attack.decoyFrom` (the first
  target) and the follow-up's `attack.followUp`. These are optional fields on the existing `attack` event rather than new
  event types, so no beat, hold or policy table had to grow: the redirect and the follow-up are each exactly one swing,
  and the attack beat already owns their timing.
- **Charge "Flare"** (`packages/ui/src/chargeDecoy/`): the normal lunge. `playLunge` reports its release and contact
  marks (`onTimeline`); `playChargeFlare` adds the card squash to the lunge timeline (transform only) and draws, on the
  FX clock, a gold cone of light on the card's leading edge that lights in the last 160 ms of the wind-up, a pulse and
  sparks at the release, and at contact two fans of sparks off to the sides plus a small ring at the Health badge. It
  reads the lunge's own time and GSAP values every frame, never layout. Sprites pooled, textures painted once, warmed
  at boot, cleared by the combat hard stop.
- **Decoy "Warm Outline"**: `playLunge` gets `aimFrom` / `aimTurnDeg` / `aimHoldMs` / `onAimTurn`. The wind-up leans
  back from the FIRST target, turns onto the Decoy between 320 and 500 ms (the concept's face angle x 1.25 on an
  ease-back), holds 160 ms, and the normal strike hits the Decoy. The turn fires `playDecoyOutline`: the Decoy's
  outline warms once and fades over 600 ms. The follow-up is just the next attack beat.
- **Sounds** (`sfx.ts` `CHARGE_DECOY_MIX`): Charge = build (triggerglow) as the cone lights, flare (shieldgain) and a
  metal swish at the release, a clang (lode-clang) as the hit back meets the cone (only if the defender shows Attack).
  Decoy = the trigger glow pitched low and warm, and a light swish, as the wind-up turns (clips already decoded, so the phone audio budget holds). Three candidates each were rendered for
  the owner (A wired: game clips; B: other game clips; C: new ElevenLabs clips, not committed).

## Verification

`packages/core/src/combat/chargeDecoy.test.ts` (16 tests: halving and rounding, when-attacked not halved, Ward, Execute,
Immune, Gilded, Cleave, both sides, determinism; redirect past a Taunt, follow-up after the death, survive = no
follow-up, opening-board Decoy never arms, two Decoys in order, Flurry, Cleave, both sides, determinism). 13 of them
fail with the engine change reverted. `packages/ui/src/chargeDecoy/chargeDecoy.test.ts` (timing table, the cone sits on
the leading side, deflect only on a hit back, the lunge's re-aim/turn/hold/strike and its marks). Existing lunge, engine,
glossary, rules wiki, oracle, symmetry, Ricochet and Doc Bot tests green; typecheck and lint green; harness determinism
green. Not filmed in the live game and not perf-profiled (no live card carries the keywords yet).

## Open / for the owner

- Builder readings in the rules' `currentBehaviour`: Charge halves only the hit back during its own swing, rounded down;
  a Decoy on the opening board never arms; a Rise or Rebirth return re-arms it; Decoy beats Taunt; the follow-up is one
  swing and is never redirected by a second Decoy; a Flurry attacker's second swing still follows; Engraved keeps both.
- The Decoy outline plays at the TURN (the redirect), not at the summon: in the game the Decoy is usually summoned a beat
  or more before the attack it takes, so the concept's "summoned during the wind-up" moment is the summon beat itself.
- Pick a sound mix (A is wired).
