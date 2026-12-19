# 2026-12-06: the seven new hero attacks become crate cosmetics

Owner: "yeah set it for all 7". The seven styles built dev-only in #3069 are now catalog items that drop from chests
and equip from the Collection's Attack Animations tab.

| id | name | rarity | style |
| --- | --- | --- | --- |
| `attack_ink` | Inkstroke | Rare | `ink` |
| `attack_sonic` | Sound Barrier | Rare | `sonic` |
| `attack_prism` | Prismatic | Epic | `prism` |
| `attack_lode` | Lodestone | Epic | `lode` |
| `attack_pong` | Ping Pong | Legendary | `pong` |
| `attack_horizon` | Event Horizon | Legendary | `horizon` |
| `attack_fold` | Fold | Ancient | `fold` |

Owner picks: Ping Pong (a "meme" attack with no rarity) is Legendary like the other sports attacks; Prism is named
Prismatic because the portrait frame `frame_diamond` is already "Prism".

## Wired (the Void / batch-of-eight recipe)

- `packages/progression/src/cosmetics.ts`: seven `heroAttack(...)` entries after Void; the Edge mirror regenerated with
  `npm run progression:shared`.
- `cosmetics.test.ts`: crate counts 212 / 257 / 255 / 159 / 40, per-item chances (Rare 0.121%, Epic 0.086%, Legendary
  0.057%, Ancient 0.075%), a pin for each of the seven; hero attacks are now 3.0% of a first crate.
- Collection tests: Attack Animations `/40`, the album total 975.
- Dev labels, DevMenu hints, runner / tuner / test headers: the "in progress, no cosmetic yet" wording is gone.
- Fold is an Ancient with no Knockout variant of its own, so it falls back to Tier 4 (not added to
  `KNOCKOUT_VARIANT_STYLES`).
- Rules R-PROG-ATTACK-47 to 53; `docs/GAME-RULES.md`; a patch note.

## Deploy

After the merge, deploy `progression-inventory` from `main` (the catalog sync). No SQL. The animations reach players
with the next client release.
