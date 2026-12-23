# Runes, Ancients, hero powers and Equipment play the v0.2.38 / v0.2.39 effects

Mike, on Rune of the Crowded Crypt: "this doesnt trigger the squatimus overflow effect, it should imo". Owner, 2026-12-23:
"all runes and otherwise ancients/etc should trigger appropriate effects". An audit listed every source against every new
effect. The effect now starts where the player sees the source: the rune's badge, the hero power button, the Equipment slot.

| Effect | Who joined | Rule |
|---|---|---|
| Overflow wraiths | Crowded Crypt, Overflow | R-RUNE-OVERFLOW-FX-01 |
| Undead Aura blades | Soul Furnace, Grim Toast, runes at End of Turn | R-RUNE-SOUL-EDGE-01 |
| Imp grin | Summoning, Cindergem, Cinder Ledger, threshold runes that buff Imps | R-RUNE-IMP-GRIN-01 |
| Shop mist, fight pop-up | Wheel, Shop Madness, Embers, Liquidation, Aftermarket, any rune inside an End of Turn beat; Brackus x Death, Drakko x Bonds; Reinvestment and Remains in a fight | R-RUNE-SHOP-MIST-01 |
| Keyword given | Bastion's Resilient, Undertow, Shallow Graves, Open Grave, Poop; Warden x War, Gorun x Genesis, Midas x War, Charming | R-RUNE-KEYWORD-GIVEN-01 |
| Red Rake | Aggressive | R-RUNE-RED-RAKE-01 |

## How it is wired

- The engine only names sources. New display-only fields: `overflow.rune`, `questTrigger.shop`, `wardFrom` on `summon` and
  `reborn`, `runes` on the End of Turn Shop change, `auraFx.rune`, `BuffFxEvent.fromRune`, `runeKeywordFx`. No outcome and
  no RNG order changed.
- A rune gift that has its own effect no longer plays the gold trail as well. The rest keep it.
- The Undertow puts its Ward on before the summon event, so there was no `shieldUp` to follow. The arrival names the rune.
- `ancientProc` marks many kinds of fire, so only a keyword in the very same step is credited to the hero power.
- The Open Grave gives Rise as the minion is destroyed, too late to see. The Shop asks `openGravePending` while the minion
  waits, sends the souls, and waits for them (about 440 ms, was 200) before the death.
- An Equipment with its own `useFxId` sends no beam: the Deathfibrillator's bolt already leaves the slot.

## Left as it was

- Tribe looks for runes, Ancients, hero powers and Equipment: the owner has to decide. They keep the gold trail.
- The repeat-spell runes keep the rune-cast look (owner, 2026-09-24).
- Undying x Death keeps its blue look. Dead Weight has no Overflow wraiths. Quest rewards keep their own look.
- Two gameplay gaps, not touched: Rune of Overflow does nothing in the Shop phase, and Cinder Ledger does not buff Imps
  that are already alive.
